'use server'

/**
 * Server Actions pre Archív rozsiahlych projektov a rozpočtárskeho agenta Milana.
 *
 * Bezpečnosť (kolo k24 a-A3, `lib/auth/server-akcie.db.test.ts`):
 * - Každá exportovaná funkcia volá ako úplne prvý krok `pouzivatelAkcie()` (žiadny dotaz do DB pred strážou
 *   a žiadna nevyriešená výnimka pri vypršanej relácii).
 * - Úpravy rozpočtov, zakladanie projektov a príkazy agenta smie robiť `admin` a `rozpoctar`.
 */
import { revalidatePath } from 'next/cache'
import { modelZProstredia } from '@/lib/ai/konfiguracia'
import { ziskajTransport } from '@/lib/ai/klient'
import type { Rola } from '@/lib/auth/role'
import type { PrihlasenyPouzivatel } from '@/lib/auth/straz'
import { jeUuid } from '@/lib/data/jadro/prevod'
import { chyba, jeVynimkaNext, odpovedZChyby, type Odpoved } from '@/lib/data/odpovede'
import {
  detailRozsiahlehoProjektuDb,
  nacitajZiveCenyCennikaMacGyverDb,
  ulozRozpocetProjektuDb,
  upravMetaProjektuDb,
  zabezpechPredvoleneProjektyDb,
  zalozRozsiahlyProjektDb,
} from '@/lib/data/projekty'
import { pouzivatelAkcie } from '@/lib/data/spolocne'
import { centy, D, d } from '@/lib/kalkulacia/desatinne'
import {
  analyzujPriestoroveVymery,
  novyProjektVstupSchema,
  rozpocetProjektuSchema,
  STAVY_PROJEKTU,
  vykonajPrikazMilanaBezAi,
  vypocitajRozpocetProjektu,
  zosuladRozpocetSoZivymCennikom,
  type NovyProjektVstup,
  type PodkladProjektu,
  type RozpocetProjektu,
  type RozsiahlyProjekt,
  type StavProjektu,
  type ZaznamAgentaProjektu,
} from './index'

const ROLY_UPRAV: readonly Rola[] = ['admin', 'rozpoctar']
const BEZ_OPRAVNENIA = chyba('pristup', 'Rozsiahle projekty a rozpočty smie upravovať iba správca alebo rozpočtár.')

async function sPravomUprav<T extends object>(
  kde: string,
  akcia: (p: PrihlasenyPouzivatel) => Promise<Odpoved<T>>,
): Promise<Odpoved<T>> {
  const p = await pouzivatelAkcie()
  if ('ok' in p) return p
  if (!ROLY_UPRAV.includes(p.rola)) return BEZ_OPRAVNENIA
  try {
    return await akcia(p)
  } catch (e) {
    if (jeVynimkaNext(e)) throw e
    return odpovedZChyby(e, kde)
  }
}

/** Založí nový rozsiahly projekt v archíve a okamžite vygeneruje jeho výkaz výmer a položkový rozpočet. */
export async function zalozNovyRozsiahlyProjekt(
  vstup: NovyProjektVstup,
): Promise<Odpoved<{ projekt: RozsiahlyProjekt }>> {
  return sPravomUprav('zalozNovyRozsiahlyProjekt', async (pouzivatel) => {
    const overenie = novyProjektVstupSchema.safeParse(vstup)
    if (!overenie.success) {
      return chyba('neplatne', overenie.error.issues[0]?.message ?? 'Údaje nového projektu nie sú platné.')
    }
    const projekt = await zalozRozsiahlyProjektDb(overenie.data, pouzivatel.id)
    revalidatePath('/projekty')
    revalidatePath('/')
    return { ok: true, projekt }
  })
}

/** Uloží upravený rozpočet rozsiahleho projektu. */
export async function ulozRozpocetRozsiahlehoProjektu(
  projektId: string,
  vstupRozpocet: RozpocetProjektu,
): Promise<Odpoved<{ projekt: RozsiahlyProjekt }>> {
  return sPravomUprav('ulozRozpocetRozsiahlehoProjektu', async (pouzivatel) => {
    if (!jeUuid(projektId)) return chyba('neplatne', 'Neplatný identifikátor projektu.')
    const overenie = rozpocetProjektuSchema.safeParse(vstupRozpocet)
    if (!overenie.success) {
      return chyba('neplatne', overenie.error.issues[0]?.message ?? 'Položky rozpočtu nie sú platné.')
    }
    const projekt = await ulozRozpocetProjektuDb(projektId, overenie.data, pouzivatel.id)
    if (!projekt) return chyba('neexistuje', 'Projekt sa v archíve nenašiel.')
    revalidatePath('/projekty')
    revalidatePath(`/projekty/${projekt.slug}`)
    revalidatePath('/')
    return { ok: true, projekt }
  })
}

/** Upraví stav projektu, poznámku, URL 3D prehliadky alebo zaeviduje nový zdrojový podklad. */
export async function upravUdajeRozsiahlehoProjektu(
  projektId: string,
  zmeny: {
    stav?: StavProjektu
    poznamka?: string
    prehliadkaUrl?: string | null
    novyPodklad?: {
      druh: PodkladProjektu['druh']
      nazov: string
      suborAleboCesta: string
      url?: string | null
      rola?: string
    }
  },
): Promise<Odpoved<{ projekt: RozsiahlyProjekt }>> {
  return sPravomUprav('upravUdajeRozsiahlehoProjektu', async (pouzivatel) => {
    if (!jeUuid(projektId)) return chyba('neplatne', 'Neplatný identifikátor projektu.')
    if (!zmeny || typeof zmeny !== 'object') return chyba('neplatne', 'Chýbajú údaje zmeny.')
    if (zmeny.stav !== undefined && !STAVY_PROJEKTU.includes(zmeny.stav)) {
      return chyba('neplatne', 'Neplatný stav projektu.')
    }

    let novyPodklad: PodkladProjektu | undefined
    if (zmeny.novyPodklad) {
      const nazov = zmeny.novyPodklad.nazov?.trim() ?? ''
      if (nazov.length < 2) return chyba('neplatne', 'Zadaj názov podkladu (aspoň 2 znaky).')
      novyPodklad = {
        id: `podkl-${Date.now()}`,
        druh: zmeny.novyPodklad.druh,
        nazov: nazov.slice(0, 200),
        suborAleboCesta: (zmeny.novyPodklad.suborAleboCesta?.trim() || nazov).slice(0, 260),
        url: zmeny.novyPodklad.url?.trim() || null,
        velkostBajtov: null,
        sha256: null,
        rola: (zmeny.novyPodklad.rola?.trim() || 'Doplnený podklad rozpočtára').slice(0, 200),
        overene: true,
        pridaneKedy: new Date().toISOString().slice(0, 10),
      }
    }

    const projekt = await upravMetaProjektuDb(
      projektId,
      {
        stav: zmeny.stav,
        poznamka: zmeny.poznamka?.slice(0, 4000),
        prehliadkaUrl: zmeny.prehliadkaUrl,
        novyPodklad,
      },
      pouzivatel.id,
    )
    if (!projekt) return chyba('neexistuje', 'Projekt sa v archíve nenašiel.')
    revalidatePath('/projekty')
    revalidatePath(`/projekty/${projekt.slug}`)
    return { ok: true, projekt }
  })
}

/** Zosúladí cenníkové položky projektu s najnovšími cenami v živom cenníku MacGyvera (`katalog_polozka` + `katalog_cena`). */
export async function zosuladProjektSCennikomMacGyver(
  projektId: string,
): Promise<Odpoved<{ projekt: RozsiahlyProjekt; sparovane: number; zmeneneCeny: number }>> {
  return sPravomUprav('zosuladProjektSCennikomMacGyver', async (pouzivatel) => {
    if (!jeUuid(projektId)) return chyba('neplatne', 'Neplatný identifikátor projektu.')
    const existujuci = await detailRozsiahlehoProjektuDb(projektId)
    if (!existujuci) return chyba('neexistuje', 'Projekt sa v archíve nenašiel.')

    const ziveCeny = await nacitajZiveCenyCennikaMacGyverDb()
    const { rozpocet, sparovane, zmeneneCeny } = zosuladRozpocetSoZivymCennikom(existujuci.rozpocet, ziveCeny)

    const zaznam: ZaznamAgentaProjektu = {
      id: `hist-${Date.now()}`,
      kedy: new Date().toISOString(),
      rezim: 'bez_ai',
      prikaz: 'Zosúladenie cien so živým cenníkom MacGyvera',
      odpoved: `Skontrolovaných ${ziveCeny.length} aktívnych položiek v cenníku MacGyvera: ${sparovane} spárovaných riadkov, ${zmeneneCeny} aktualizovaných cien.`,
      zmenaPredajaBezDph: null,
    }

    const projekt = await ulozRozpocetProjektuDb(projektId, rozpocet, pouzivatel.id, zaznam)
    if (!projekt) return chyba('neexistuje', 'Projekt sa nepodarilo uložiť.')
    revalidatePath(`/projekty/${projekt.slug}`)
    revalidatePath('/projekty')
    return { ok: true, projekt, sparovane, zmeneneCeny }
  })
}

/** Zabezpečí / obnoví natiahnuté repozitárové projekty (Heksov roh a Poliklinika Lučenec) v archíve. */
export async function synchronizujRepozitaroveProjekty(): Promise<Odpoved<{ sprava: string }>> {
  return sPravomUprav('synchronizujRepozitaroveProjekty', async (pouzivatel) => {
    await zabezpechPredvoleneProjektyDb(pouzivatel.id)
    revalidatePath('/projekty')
    revalidatePath('/')
    return {
      ok: true,
      sprava: 'Projekty Heksov roh a Poliklinika Lučenec sú v archíve synchronizované s podkladmi z repozitárov.',
    }
  })
}

/**
 * Spustí príkaz rozpočtárskeho agenta Milana nad konkrétnym rozsiahlym projektom:
 * 1. Najprv deterministicky bez AI (`vykonajPrikazMilanaBezAi`) — 0 € náklad, okamžitý prepočet.
 * 2. Ak ide o voľnú konverzačnú požiadavku alebo rozbor textu subdodávateľskej ponuky a je dostupný Claude API,
 *    zavolá model so štruktúrovaným kontextom budovy a rozpočtu.
 * 3. Bez AI kľúča vráti zrozumiteľnú odpoveď s prehľadom okamžitých príkazov bez AI.
 */
export async function vykonajPrikazAgentaProjektu(
  projektId: string,
  prikaz: string,
): Promise<Odpoved<{ projekt: RozsiahlyProjekt; odpoved: string; rezim: 'bez_ai' | 'ai' }>> {
  return sPravomUprav('vykonajPrikazAgentaProjektu', async (pouzivatel) => {
    if (!jeUuid(projektId)) return chyba('neplatne', 'Neplatný identifikátor projektu.')
    const cistyPrikaz = (typeof prikaz === 'string' ? prikaz : '').trim()
    if (cistyPrikaz.length < 2 || cistyPrikaz.length > 8_000) {
      return chyba('neplatne', 'Zadaj príkaz pre agenta Milana (2 až 8 000 znakov).')
    }

    const existujuci = await detailRozsiahlehoProjektuDb(projektId)
    if (!existujuci) return chyba('neexistuje', 'Projekt sa v archíve nenašiel.')

    // 1. Deterministický engine bez AI
    const bezAi = vykonajPrikazMilanaBezAi(existujuci, cistyPrikaz)
    if (bezAi) {
      const zaznam: ZaznamAgentaProjektu = {
        id: `hist-${Date.now()}`,
        kedy: new Date().toISOString(),
        rezim: 'bez_ai',
        prikaz: cistyPrikaz,
        odpoved: bezAi.odpoved,
        zmenaPredajaBezDph: bezAi.zmenaPredajaBezDph,
      }
      const ulozeny = await ulozRozpocetProjektuDb(
        projektId,
        bezAi.rozpocet,
        pouzivatel.id,
        zaznam,
      )
      if (!ulozeny) return chyba('neexistuje', 'Projekt sa nepodarilo uložiť.')
      revalidatePath(`/projekty/${ulozeny.slug}`)
      revalidatePath('/projekty')
      return { ok: true, projekt: ulozeny, odpoved: bezAi.odpoved, rezim: 'bez_ai' }
    }

    // 2. Voliteľná Claude AI nadstavba (ak je dostupný transport)
    const transport = ziskajTransport()
    if (transport) {
      const plocha = analyzujPriestoroveVymery(existujuci.struktura).celkovaPlochaM2
      const vysPred = vypocitajRozpocetProjektu(existujuci.rozpocet, plocha)
      const zhrnutieEtap = existujuci.rozpocet.etapy
        .map((e) => {
          const ve = vysPred.etapy[e.id]
          return `${e.cislo} ${e.nazov} (${e.zapnuta ? 'zapnutá' : 'vypnutá'}, predaj ${ve?.predajBezDph ?? '0.00'} €)`
        })
        .join('\n')

      const systemPrompt =
        'Si Milan, senior stavebný rozpočtár a analytik výkazu výmer pre Ceca v aplikácii MacGyver. ' +
        'Odpovedaj stručne, vecne po slovensky a tykaj. Ak používateľ žiada pridať položky z textu/ponuky, ' +
        'vráť na konci odpovede JSON blok ```json {"pridatPolozky":[{"predmet":"...","mj":"m2","mnozstvo":"10","nakupMj":"25","prirazka":"0.15","zdrojCeny":"subdodavatel","dodavatel":"..."}]} ```. ' +
        'Ak sa pýta na analýzu alebo porovnanie, odpovedz čisto v slovenčine.'

      const prud = transport.spusti(
        {
          model: modelZProstredia(),
          max_tokens: 2_000,
          system: systemPrompt,
          messages: [
            {
              role: 'user',
              content:
                `Projekt: ${existujuci.nazov} (${plocha} m², ${existujuci.struktura.podlazia.length} podlažia, ${existujuci.struktura.miestnosti.length} priestorov)\n` +
                `Aktuálny náklad bez DPH: ${vysPred.celkomNakladBezDph} € | Predaj bez DPH: ${vysPred.celkomPredajBezDph} € (${vysPred.predajNaM2BezDph} €/m²)\n` +
                `Etapy:\n${zhrnutieEtap}\n\nPožiadavka: ${cistyPrikaz}`,
            },
          ],
        },
        { ucel: 'agent' },
      )

      const spravaModelu = await prud.finalMessage()
      const textOdpovede = spravaModelu.content
        .filter((b): b is Extract<(typeof spravaModelu.content)[number], { type: 'text' }> => b.type === 'text')
        .map((b) => b.text)
        .join('\n')
        .trim()

      let novyRozpocet = existujuci.rozpocet
      let zmenaPredaja: string | null = null
      const jsonMatch = textOdpovede.match(/```json\s*([\s\S]*?)```/)
      if (jsonMatch?.[1]) {
        try {
          const parsed = JSON.parse(jsonMatch[1]) as {
            pridatPolozky?: {
              predmet?: string
              mj?: string
              mnozstvo?: string
              nakupMj?: string
              prirazka?: string
              zdrojCeny?: 'macgyver_cennik' | 'subdodavatel' | 'trhovy_odhad'
              dodavatel?: string
            }[]
          }
          if (Array.isArray(parsed.pridatPolozky) && parsed.pridatPolozky.length > 0) {
            const pridane = parsed.pridatPolozky
              .filter((x) => x.predmet && Number(x.mnozstvo) > 0 && Number(x.nakupMj) >= 0)
              .map((x, idx) => ({
                id: `pol-ai-${Date.now()}-${idx}`,
                kod: `AI-${idx + 1}`,
                predmet: String(x.predmet).slice(0, 260),
                popis: 'Pridané agentom Milanom z textového zadania / ponuky',
                podlazieId: null,
                mj: String(x.mj || 'kpl').slice(0, 20),
                mnozstvo: String(Number(x.mnozstvo)),
                vzorecVymery: 'Extrahované z dodaného podkladu',
                istotaVymery: 'odhad_podla_typu' as const,
                nakupMj: d(String(x.nakupMj)).toDecimalPlaces(2, D.ROUND_HALF_UP).toFixed(2),
                prirazka: String(Number(x.prirazka ?? 0.15)),
                zdrojCeny: x.zdrojCeny ?? 'subdodavatel',
                zdrojPopis: 'Doplnené agentom Milanom (AI rozbor)',
                dodavatel: String(x.dodavatel ?? '').slice(0, 120),
                katalogPolozkaId: null,
                modulKodMacGyver: null,
                internaPoznamka: '',
                zapocitana: true,
              }))
            if (pridane.length > 0) {
              const etapy = novyRozpocet.etapy.map((e, i) =>
                i === novyRozpocet.etapy.length - 1 ? { ...e, zapnuta: true, polozky: [...e.polozky, ...pridane] } : e,
              )
              novyRozpocet = { ...novyRozpocet, verzia: novyRozpocet.verzia + 1, etapy }
              const vysPo = vypocitajRozpocetProjektu(novyRozpocet, plocha)
              zmenaPredaja = centy(d(vysPo.celkomPredajBezDph).minus(d(vysPred.celkomPredajBezDph)))
            }
          }
        } catch {
          // Neplatný JSON blok v odpovedi AI ignorujeme a ponecháme textové odporúčanie
        }
      }

      const cistyText = textOdpovede.replace(/```json[\s\S]*?```/g, '').trim() || 'Rozpočet som upravil podľa zadania.'
      const zaznam: ZaznamAgentaProjektu = {
        id: `hist-${Date.now()}`,
        kedy: new Date().toISOString(),
        rezim: 'ai',
        prikaz: cistyPrikaz,
        odpoved: cistyText,
        zmenaPredajaBezDph: zmenaPredaja,
      }
      const ulozeny = await ulozRozpocetProjektuDb(projektId, novyRozpocet, pouzivatel.id, zaznam)
      if (!ulozeny) return chyba('neexistuje', 'Projekt sa nepodarilo uložiť.')
      revalidatePath(`/projekty/${ulozeny.slug}`)
      revalidatePath('/projekty')
      return { ok: true, projekt: ulozeny, odpoved: cistyText, rezim: 'ai' }
    }

    // 3. Bez AI kľúča — návod na okamžité deterministické príkazy
    const pomoc =
      'Pravidlový engine Milana beží bez AI (kľúč ANTHROPIC_API_KEY nie je na serveri aktívny). Použi niektorý z okamžitých príkazov:\n' +
      '• „audit podkladov a rizík“\n' +
      '• „prepočítaj na nadštandard“ / „základný štandard“ / „len interiér“ / „kompletná rekonštrukcia“\n' +
      '• „rezerva 10 %“ alebo „zruš rezervu“\n' +
      '• „prirážka elektro 18 %“ alebo „prirážka všetko 20 %“\n' +
      '• „vypni výťahy“ / „zapni vzduchotechniku“\n' +
      '• „pridaj položku: Statický posudok | 1 kpl | 2400 €“'

    return { ok: true, projekt: existujuci, odpoved: pomoc, rezim: 'bez_ai' }
  })
}
