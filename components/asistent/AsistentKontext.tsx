'use client'

import { createContext, use, useCallback, useDeferredValue, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useAgentAkJe, useModalnyAgent, type ObsluhaAi } from '@/components/agent/AgentKontext'
import type { ChybaPrikazuAi, SpustiPrikazAi } from '@/components/agent/aiAgenta'
import { useKonfigurator } from '@/components/modul/KonfiguratorKontext'
import { useSkokNaCiel } from '@/components/modul/useSkokNaCiel'
import { useKonfiguratoryZakazky } from '@/components/shell/KonfiguratoryZakazky'
import type { OdpovedKontrolyAsistenta } from '@/app/api/ai/asistent/route'
import { miestaRiadkov } from '@/lib/agent/do-miestnosti'
import { odkazySuvislosti, type OdkazSuvislosti } from '@/lib/agent/odkazy-suvislosti'
import { nazvyNavrhu, vlastnaPolozkaSuvislosti, type VlastnaPolozkaSuvislosti } from '@/lib/agent/vlastna-polozka'
import { HLASKY } from '@/lib/ai/hlasky'
import { citajStreamAi, jePokojnaChyba } from '@/lib/ai/stream-klient'
import { vyhodnotSuvislosti } from '@/lib/ai/suvislosti'
import { UKAZKOVY_PRIKAZ_STAVBY, ukazkovyPrikaz } from '@/lib/ai/ukazka'
import type { CenaMimoRozsahu, ChybaAi, NavrhAi, StavAi, VysledokNavrhovCien, VysledokPrikazu } from '@/lib/ai/typy'
import { odoberajPamat, pamatAsistenta, zmenPamat } from '@/lib/asistent/pamat'
import { praceSuvislosti, suvislostiModulu, suvislostiSpatne, type CinSuvislosti, type SuvislostPrepojenia } from '@/lib/konfigurator/dynamicky/suvislosti'
import {
  KODY_LISTY,
  naOverenie,
  navrhCenyPolozky,
  pocetNaTlacidleAgenta,
  polozkyIbaSKodmi,
  polozkyNaNavrhCien,
  riadkySuvislosti,
  upozorneniaBezNavrhov,
  zoznamNavrhovCien,
  zoznamUpozorneni,
  type CielUpozornenia,
  type PolozkaUpozornenia,
  type RiadokNavrhuCeny,
  type RiadokSuvislosti,
} from '@/lib/asistent/pohlad'
import type { Operacia } from '@/lib/operacie'
import { poziadajModul } from '@/lib/konfigurator/skoky'
import { TRASY } from '@/lib/moduly'
import type { Obchod, RezimUprav } from '@/lib/store'
import { useObchod, useRozpocet } from '@/lib/store/react'
import { zamietniNavrhVsade } from './zamietnutie'

/** Automatická kontrola po zmene modulu – až po pauze, nie pri každej zmene (ms). */
export const ODSTUP_KONTROLY = 700
/** Prvá kontrola po otvorení modulu (ms) – až po prechode z dlaždice a nábehu obsahu. */
export const PRVA_KONTROLA = 600

export type HodnotaAsistenta = {
  kod: string
  /** panel Agent je otvorený */
  otvoreny: boolean
  zavri: (moznosti?: { fokus?: boolean }) => void
  /** panel cez celé okno (pod 768 px) – modálny dialóg */
  modalny: boolean
  /** úpravy sú povolené (nie Len na čítanie ani uzamknutá verzia) */
  upravy: boolean
  rezim: RezimUprav
  /** stav AI (null, kým sa nenačíta) */
  stavAi: StavAi | null
  /** ukážkový príkaz otvoreného modulu (príklad pod prázdnym poľom panela) – R56 */
  ukazka: string
  /** obsluha príkazu poradcu pre panel Agent (cieľové príkazy bez AI, ostatné AI) */
  obsluhaAi: ObsluhaAi

  navrhyCien: RiadokNavrhuCeny[]
  /** priebežný stav hľadania cien (AI) pre tichý riadok; null = nič nebeží */
  hladanieCien: string | null
  chybaCien: string | null
  prijmiCenu: (navrhId: string) => void
  zamietniCenu: (polozkaId: string, navrhId: string | null) => void
  prijmiVsetkyCeny: () => void

  suvislosti: RiadokSuvislostiPanela[]
  /** pravidlo, ktorého položka sa práve pridáva */
  pridava: string | null
  chybaSuvislosti: string | null
  pridajSuvislost: (pravidlo: string) => void
  /** „Pridať prácu“ (dynamický konfigurátor, kolo k12) – zapne dlaždicu ako klik; false = nepodarilo sa */
  pridajPracu: (pravidlo: string) => boolean
  /** otvorený konfigurátor má práce (dynamický, obrazovka konfigurátora) – riadky môžu ponúknuť „Pridať prácu“ */
  sPracami: boolean
  /**
   * „Pridať položku“ v Skladaní konfigurátora s dlaždicami (kolo k23 R6, a-B8): otvorí vlastnú položku kroku
   * s predvyplneným názvom (obrazovka ostane v Skladaní, na telefóne sa panel zavrie); false = nedá sa
   */
  otvorVlastnu: (pravidlo: string) => boolean
  /**
   * súvislosti prepojenia po miestnostiach (kolo k16 – 05 Podlaha a pokládka v 01): „V miestnosti Kuchyňa je nová
   * podlaha, ale …“ (odkaz na krok 01), „V Stavbe – práca sa kladie … v miestnosti Chodba, ale podlaha pre ňu nie je.“
   * (tlačidlo pásu návrhu)
   */
  prepojenia: SuvislostPrepojenia[]
  /** tlačidlo súvislosti prepojenia – ako pás návrhu (panel Agent: jedna dávka, veta s Vrátiť); false = nedá sa */
  pridajPrepojenie: (dlazdica: string) => boolean
  /**
   * čin súvislosti (kolo k17): pás prepojenia, „Odobrať“ dlaždicu bez obsahu zákazky, „Doplniť“ podľa zákazky – cez panel
   * Agent (jedna dávka, veta s Vrátiť); false = nedá sa
   */
  vykonajCin: (cin: CinSuvislosti) => boolean

  upozornenia: PolozkaUpozornenia[]
  /** počet na tlačidle (R30) */
  pocet: number
  skocNa: (ciel: CielUpozornenia) => void
}

/**
 * Riadok Kontroly súvislostí v paneli: kolo k23 – `odkazy` = „Otvoriť <konfigurátor>“ pri súvislosti, ktorá menuje iný
 * konfigurátor zákazky (a-C4); `vlastna` = „Pridať položku“ otvorí vlastnú položku kroku (a-B8), null = doterajšie
 * „Pridať položku“ (Tabuľka, klasický konfigurátor)
 */
export type RiadokSuvislostiPanela = RiadokSuvislosti & { odkazy: OdkazSuvislosti[]; vlastna: VlastnaPolozkaSuvislosti | null }

const KontextAsistenta = createContext<HodnotaAsistenta | null>(null)

export function useAsistent(): HodnotaAsistenta {
  const h = use(KontextAsistenta)
  if (!h) throw new Error('Asistent: komponent musí byť vnútri <AsistentProvider>.')
  return h
}

/** Pridá návrh zo servera do obchodu (čaká na Prijať / Zamietnuť); pri návrhu ceny zapamätá popis zdroja. */
function doObchodu(obchod: Obchod, n: NavrhAi, nazov = n.nazov): boolean {
  return obchod.pridajNavrh({ id: n.id, zdroj: 'ai', nazov, operacie: n.operacie }).ok
}

/**
 * Automatická kontrola na serveri (`POST /api/ai/asistent`); pri chybe siete alebo servera null. `suvislosti` = pravidlá,
 * pre ktoré server pripraví návrh „Pridať položku“ (prázdne = žiadne).
 */
async function kontrolaAsistenta(
  modul: string,
  o: { cakajuce?: boolean; suvislosti?: readonly string[] },
): Promise<OdpovedKontrolyAsistenta | null> {
  try {
    const odpoved = await fetch('/api/ai/asistent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modul, cakajuce: o.cakajuce === true, suvislosti: o.suvislosti && o.suvislosti.length > 0 ? o.suvislosti : false }),
    })
    return odpoved.ok ? ((await odpoved.json()) as OdpovedKontrolyAsistenta) : null
  } catch {
    return null
  }
}

/**
 * Id položiek návrhu „Pridať položku“ v prehliadači (návrh sa tu iba vyhodnotí – uloží ho server so svojimi id): každá
 * položka iné. S jedným id pre všetky by návrh s dvoma chýbajúcimi položkami („Umývadlo nemá batériu a sifón“) neplatil
 * a riadok by nemal tlačidlo (opravené v kole k12).
 */
function idNavrhuSuvislosti(): () => string {
  let n = 0
  return () => `navrh-suvislosti-${++n}`
}

/** Vysvetlenie návrhu ceny do duchového riadka („Zdroj: priemer zo 6 zákaziek za 12 mesiacov.“). */
const nazovNavrhuCeny = (n: NavrhAi) => n.vysvetlenie || n.nazov

/**
 * Stav častí panela Agent v konfigurátore modulu (AI iba navrhuje, čísla počíta engine, zápis až po Prijať):
 *
 * - po otvorení modulu: stav AI, čakajúce návrhy cien zo servera (duchové riadky), hľadanie cien bez AI v katalógu
 *   a histórii (route handler `/api/ai/navrhy-cien`) a automatická kontrola modulu (`/api/ai/asistent`: ceny mimo
 *   rozsahu) – znova vždy po pauze `ODSTUP_KONTROLY` od poslednej zmeny modulu a po uložení zmien;
 * - po otvorení panela: AI hľadá podobné predmety pre položky, pre ktoré sa cena bez AI nenašla (raz za reláciu);
 * - kontrola súvislostí sa vyhodnocuje hneď v prehliadači (tie isté pravidlá ako na serveri); „Pridať položku“
 *   použije návrh zo servera (`skontrolujSuvislosti` v `/api/ai/asistent`), aby sa zapísal ako prijatý AI návrh;
 *   v dynamickom konfigurátore riadok ponúkne „Pridať prácu“, keď zapnutie dlaždice chýbajúcu vec naozaj pridá
 *   (`praceSuvislosti` nasucho, kolo k12) – zapne ju panel Agent ako „pridaj <práca>“, bez servera a bez návrhu AI;
 * - všetko na pozadí ide cez route handlery (fetch), nie server actions – tie klient posiela po jednej a kontrola
 *   by zdržala ukladanie zmien;
 * - príkaz poradcu ide streamom `/api/ai/prikaz` (`citajStreamAi`); cieľové príkazy rieši server bez AI. Pole
 *   a výsledok kreslí panel Agent (`obsluhaAi`), panel otvára a zatvára `AgentProvider`.
 */
export function AsistentProvider({ children }: { children: ReactNode }) {
  const obchod = useObchod()
  const router = useRouter()
  const { kod, nastavPrirazku, pohlad } = useKonfigurator()
  const skocNaCiel = useSkokNaCiel()
  const rezim = useRozpocet((s) => s.rezim)
  const upravy = rezim === 'uprava'
  const rozpocet = useRozpocet((s) => s.rozpocet)
  const modul = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod))
  /** výsledok enginu celej zákazky z obchodu (zapamätaný pre stav rozpočtu – žiadny nový výpočet) */
  const vysledokZakazky = useRozpocet((s) => s.vysledok)
  const vysledok = vysledokZakazky.moduly[kod]
  const navrhy = useRozpocet((s) => s.navrhy)
  const pamat = pamatAsistenta(obchod)
  useSyncExternalStore(
    useCallback((f: () => void) => odoberajPamat(pamat, f), [pamat]),
    () => pamat.verzia,
    () => 0,
  )
  const agent = useAgentAkJe()
  const otvoreny = agent?.otvoreny ?? false
  const modalny = useModalnyAgent()
  const zavriAgenta = agent?.zavri
  // práce otvoreného dynamického konfigurátora (prihlásené jeho obrazovkou – v Tabuľke nie sú) – „Pridať prácu“
  const praceAgenta = agent?.prace?.kod === kod ? agent.prace : null
  const definiciaPrac = praceAgenta?.definicia ?? null
  const definiciaIdPrac = praceAgenta?.definiciaId ?? null
  const pridajPracuAgenta = agent?.pridajPracu
  const pridajPrepojenieAgenta = agent?.pridajPrepojenie
  const cinAgenta = agent?.vykonajCinSuvislosti
  const konfiguratoryZakazky = useKonfiguratoryZakazky()
  const definicieZakazky = konfiguratoryZakazky.definicie
  const zavri = useCallback((m?: { fokus?: boolean }) => zavriAgenta?.(m), [zavriAgenta])

  const [stavAi, setStavAi] = useState<StavAi | null>(null)
  const [cenyMimoRozsahu, setCenyMimoRozsahu] = useState<readonly CenaMimoRozsahu[]>([])
  const [hladanieCien, setHladanieCien] = useState<string | null>(null)
  const [chybaCien, setChybaCien] = useState<string | null>(null)
  const [pridava, setPridava] = useState<string | null>(null)
  const [chybaSuvislosti, setChybaSuvislosti] = useState<string | null>(null)
  /** návrhy „Pridať položku“ zo servera podľa pravidla */
  const navrhySuvislosti = useRef(new Map<string, NavrhAi>())
  const kontrolaBezi = useRef(false)
  const kontrolaZnova = useRef(false)
  const aiBezi = useRef(false)
  const prvaKontrola = useRef(true)
  const odpojeny = useRef(false)

  useEffect(() => {
    odpojeny.current = false
    return () => {
      odpojeny.current = true
    }
  }, [])

  // ------------------------------------------------------------------------------------------------- odvodené

  const polozkyBezCeny = useMemo(() => (modul && vysledok ? polozkyNaNavrhCien(modul, vysledok) : []), [modul, vysledok])
  const aiDostupna = stavAi?.stav === 'ok' && upravy

  const navrhyCien = useMemo(
    () =>
      zoznamNavrhovCien({
        polozky: polozkyBezCeny,
        navrhy,
        zdroje: pamat.zdroje,
        zamietnute: pamat.zamietnute,
        stavBezNavrhu: (id) =>
          !upravy ? 'bezPrava' : pamat.overene.has(id) && (pamat.skusaneAi.has(id) || (stavAi !== null && !aiDostupna)) ? 'bezZdroja' : 'hlada',
      }),
    // pamat.verzia: pamäť sa mení na mieste
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [polozkyBezCeny, navrhy, pamat, pamat.verzia, upravy, stavAi, aiDostupna],
  )

  // výsledok celej zákazky: požiadavky cez dva konfigurátory (dvere → osadenie v Stavbe – práca) sa vyhodnotia ako na
  // serveri (`kontrolaModulu`, nástroj skontroluj_modul) – množstvá položiek iného modulu bez ďalšieho výpočtu
  const kontrolySuvislosti = useMemo(
    () => (modul && vysledok ? vyhodnotSuvislosti(rozpocet, kod, { vysledok, vysledokZakazky, noveId: idNavrhuSuvislosti() }) : []),
    [rozpocet, kod, modul, vysledok, vysledokZakazky],
  )
  // „Pridať prácu“ (kolo k12): iba pravidlá s „Pridať položku“, nasucho nad odloženým stavom (práca s voľbami pri
  // písaní nezdrží) a iba pri otvorenom paneli s právom meniť; pred klikom sa overí znova nad aktuálnym stavom
  const sPolozkou = kontrolySuvislosti
    .filter((k) => k.novyNavrh !== null)
    .map((k) => k.pravidlo)
    .join(',')
  const odlozeny = useDeferredValue(rozpocet)
  const prace = useMemo(
    () =>
      otvoreny && upravy && definiciaPrac && definiciaIdPrac && sPolozkou
        ? praceSuvislosti({ rozpocet: odlozeny, modulKod: kod, definicia: definiciaPrac, definiciaId: definiciaIdPrac, pravidla: sPolozkou.split(',') }).prace
        : null,
    [otvoreny, upravy, definiciaPrac, definiciaIdPrac, sPolozkou, odlozeny, kod],
  )
  const suvislosti = useMemo((): RiadokSuvislostiPanela[] => {
    const riadky = riadkySuvislosti(kontrolySuvislosti.map((k) => ({ ...k, pridat: k.novyNavrh !== null, praca: prace?.get(k.pravidlo) ?? null })))
    return riadky.map((r, i) => {
      const k = kontrolySuvislosti[i] as (typeof kontrolySuvislosti)[number]
      // kolo k23 (a-C4): súvislosť, ktorá menuje iný konfigurátor zákazky – „Otvoriť <konfigurátor>“ so skokom na krok
      const odkazy = r.ok ? [] : odkazySuvislosti(rozpocet, konfiguratoryZakazky, k.ine)
      // kolo k23 (R6, a-B8): „Pridať položku“ v Skladaní konfigurátora s dlaždicami = vlastná položka kroku s názvom
      const vlastna = r.pridat && !r.praca && definiciaPrac && modul && k.novyNavrh ? vlastnaPolozkaSuvislosti(definiciaPrac, modul, k.spustace.map((x) => x.id), nazvyNavrhu(k.novyNavrh.operacie)) : null
      return { ...r, odkazy, vlastna }
    })
  }, [kontrolySuvislosti, prace, rozpocet, konfiguratoryZakazky, definiciaPrac, modul])

  // súvislosti prepojenia po miestnostiach (kolo k16) a kolo k17 celá rodina (veci, plochy, zhoda počtov, zákazka):
  // bez servera a bez AI, nad stavom obchodu
  // doplnenie podľa zákazky (kolo k17 U11) ukazuje obrazovka konfigurátora ako pás nad krokom – v paneli vedľa nej by
  // bolo to isté dvakrát (aj s počtom na tlačidle Agent); v paneli ostáva iba pri Tabuľke a bez práva meniť
  const pasDoplnenia = upravy && pohlad !== 'tabulka'
  // kolo k18 (R2): spätná súvislosť prepojenia – iný konfigurátor má z tohto čo navrhnúť a nič z toho ešte nemá; iba
  // v paneli (Kontrola pred odoslaním ju nemá)
  const spatne = useMemo(() => (modul ? suvislostiSpatne(rozpocet, konfiguratoryZakazky, kod) : []), [modul, rozpocet, konfiguratoryZakazky, kod])
  const prepojenia = useMemo(
    () => (modul ? [...suvislostiModulu(rozpocet, definicieZakazky, kod).filter((x) => !(pasDoplnenia && x.cin.druh === 'doplnit')), ...spatne] : []),
    [modul, rozpocet, definicieZakazky, kod, pasDoplnenia, spatne],
  )
  const upozornenia = useMemo(
    () => (modul && vysledok ? zoznamUpozorneni(modul, vysledok, cenyMimoRozsahu) : []),
    [modul, vysledok, cenyMimoRozsahu],
  )
  // kolo k19 (B7): položky, ktoré ukazuje už spodná lišta (iba bez ceny / bez množstva)
  const ibaZListy = useMemo(() => (vysledok ? polozkyIbaSKodmi(vysledok, KODY_LISTY, cenyMimoRozsahu) : new Set<string>()), [vysledok, cenyMimoRozsahu])
  // v paneli sa upozornenie neopakuje, keď tú istú položku ukazuje návrh ceny (Prijať, Ukázať položku)
  const upozorneniaPanela = useMemo(() => upozorneniaBezNavrhov(upozornenia, navrhyCien), [upozornenia, navrhyCien])
  // spätné súvislosti (R2) sú pripomienky na neskôr – cieľ má vlastný pás návrhu; v zákazke so všetkými 18 by po prvom
  // štarte 01 svietilo „Agent 5“, kým rozpočtár neprejde ďalšie konfigurátory (fáza C kola k18) – v paneli ostávajú,
  // na tlačidle nie. Kolo k19 (B7): ani položky bez ceny / bez množstva – tie ukazuje spodná lišta (v starej zákazke
  // by číslo iba opakovalo lištu – „Agent 46“).
  const pocet = useMemo(
    () => pocetNaTlacidleAgenta({ upozornenia, suvislosti: kontrolySuvislosti, navrhy, ibaZListy }) + prepojenia.length - spatne.length,
    [upozornenia, kontrolySuvislosti, navrhy, ibaZListy, prepojenia.length, spatne.length],
  )

  // ukážkový príkaz zo súčtu otvoreného modulu (R56) – iba pri otvorenom paneli (pole je v ňom)
  const ukazka = useMemo(
    () => (otvoreny ? ukazkovyPrikaz(rozpocet, kod, vysledokZakazky).text : UKAZKOVY_PRIKAZ_STAVBY),
    [otvoreny, rozpocet, kod, vysledokZakazky],
  )

  // ------------------------------------------------------------------------------------------------- návrhy cien

  /** Výsledok hľadania cien: návrhy do obchodu (duchové riadky), položky bez zdroja do pamäte. */
  const spracujCeny = useCallback(
    (v: VysledokNavrhovCien, ziadane: readonly string[], sAi: boolean) => {
      const stav = obchod.stav()
      const m = stav.rozpocet.moduly.find((x) => x.kod === kod)
      const bezCeny = new Set(m?.polozky.filter((p) => p.nakupMj === null).map((p) => p.id))
      const najdene = new Set<string>()
      for (const n of v.navrhy) {
        if (n.stav !== 'navrh' || !n.navrh || pamat.zamietnute.has(n.polozkaId) || !bezCeny.has(n.polozkaId)) continue
        if (navrhCenyPolozky(obchod.stav().navrhy, n.polozkaId)) {
          najdene.add(n.polozkaId)
          continue
        }
        if (doObchodu(obchod, n.navrh, nazovNavrhuCeny(n.navrh))) {
          najdene.add(n.polozkaId)
          pamat.zdroje.set(n.navrh.id, n.zdroj?.popis ?? nazovNavrhuCeny(n.navrh))
        }
      }
      zmenPamat(pamat, (p) => {
        for (const id of ziadane) {
          if (najdene.has(id)) continue
          if (sAi) p.skusaneAi.add(id)
          else p.overene.add(id)
        }
      })
      if (sAi && v.ai.stav !== 'ok' && v.ai.stav !== 'nepouzite') {
        setStavAi((s) => (s ? { ...s, stav: v.ai.stav as StavAi['stav'], sprava: 'sprava' in v.ai ? v.ai.sprava : s.sprava } : s))
      }
    },
    [obchod, kod, pamat],
  )

  /** Hľadanie cien cez route handler (stream); `sAi` = AI páruje podobné predmety. */
  const hladajCeny = useCallback(
    async (ziadane: readonly string[], sAi: boolean) => {
      if (sAi) setHladanieCien('AI hľadá podobné položky v katalógu a histórii zákaziek…')
      try {
        const odpoved = await fetch('/api/ai/navrhy-cien', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ modul: kod, sAi }),
        })
        let vysledokCien: VysledokNavrhovCien | ChybaAi | null = null
        for await (const u of citajStreamAi<VysledokNavrhovCien | ChybaAi>(odpoved)) {
          if (odpojeny.current) return
          if (u.typ === 'nastroj' && sAi) setHladanieCien(u.popis)
          else if (u.typ === 'vysledok') vysledokCien = u.vysledok
          else if (u.typ === 'chyba') vysledokCien = { stav: 'chyba', sprava: u.sprava }
        }
        if (!vysledokCien || 'stav' in vysledokCien) {
          setChybaCien(vysledokCien?.sprava ?? HLASKY.chyba)
          zmenPamat(pamat, (p) => ziadane.forEach((id) => (sAi ? p.skusaneAi : p.overene).add(id)))
          return
        }
        setChybaCien(null)
        spracujCeny(vysledokCien, ziadane, sAi)
      } catch {
        if (odpojeny.current) return
        setChybaCien(HLASKY.chyba)
        zmenPamat(pamat, (p) => ziadane.forEach((id) => (sAi ? p.skusaneAi : p.overene).add(id)))
      } finally {
        if (sAi && !odpojeny.current) setHladanieCien(null)
      }
    },
    [kod, pamat, spracujCeny],
  )

  // návrh ceny položky, ktorej medzitým niekto cenu zadal ručne, už nemá zmysel – z obchodu (duchový riadok) zmizne;
  // na serveri ostane čakať a po Späť (položka znova bez ceny) sa ponúkne znova
  useEffect(() => {
    if (!modul) return
    for (const n of navrhy) {
      if (!pamat.zdroje.has(n.id)) continue
      const p = modul.polozky.find((x) => n.entity.length === 1 && n.entity[0] === `polozka:${x.id}`)
      if (p && p.nakupMj !== null) obchod.zamietniNavrh(n.id)
    }
  }, [navrhy, modul, pamat, obchod])

  // ------------------------------------------------------------------------------------------------- kontrola

  /** Čakajúce návrhy cien zo servera (po otvorení modulu) → duchové riadky, iba pre položky stále bez ceny. */
  const pridajCakajuce = useCallback(
    (cakajuce: readonly NavrhAi[]) => {
      const m = obchod.stav().rozpocet.moduly.find((x) => x.kod === kod)
      for (const n of cakajuce) {
        const id = n.typ === 'cena' && n.operacie[0]?.typ === 'polozka.uprav' ? n.operacie[0].id : null
        const p = id ? m?.polozky.find((x) => x.id === id) : undefined
        if (!p || p.nakupMj !== null || pamat.zamietnute.has(p.id) || navrhCenyPolozky(obchod.stav().navrhy, p.id)) continue
        if (doObchodu(obchod, n, nazovNavrhuCeny(n))) {
          const zdroj = n.zdroje.find((z) => z.typ === 'katalog' || z.typ === 'historia')
          pamat.zdroje.set(n.id, zdroj?.popis ?? nazovNavrhuCeny(n))
        }
      }
    },
    [obchod, kod, pamat],
  )

  /** Automatická kontrola modulu (po uložení zmien): ceny mimo rozsahu, hľadanie cien bez AI, návrhy súvislostí. */
  const kontroluj = useEffectEvent(async () => {
    if (kontrolaBezi.current) {
      kontrolaZnova.current = true
      return
    }
    kontrolaBezi.current = true
    try {
      do {
        kontrolaZnova.current = false
        await obchod.cakajNaUlozenie()
        if (odpojeny.current) return
        const prva = prvaKontrola.current
        prvaKontrola.current = false
        // návrhy „Pridať položku“ treba iba pre nesplnené pravidlá, ktoré ich ešte nemajú (klik je potom okamžitý);
        // pravidlo s „Pridať prácu“ (dynamický konfigurátor, kolo k12) návrh nepotrebuje – server sa naň nevolá
        const pred = obchod.stav()
        const vPred = pred.vysledok.moduly[kod]
        const bezNavrhu =
          upravy && vPred
            ? vyhodnotSuvislosti(pred.rozpocet, kod, { vysledok: vPred, vysledokZakazky: pred.vysledok, noveId: idNavrhuSuvislosti() })
                .filter((x) => x.novyNavrh !== null && !navrhySuvislosti.current.has(x.pravidlo))
                .map((x) => x.pravidlo)
            : []
        const sPracou =
          bezNavrhu.length > 0 && definiciaPrac && definiciaIdPrac
            ? praceSuvislosti({ rozpocet: pred.rozpocet, modulKod: kod, definicia: definiciaPrac, definiciaId: definiciaIdPrac, pravidla: bezNavrhu }).prace
            : null
        const chybaju = bezNavrhu.filter((p) => !sPracou?.has(p))
        const k = await kontrolaAsistenta(kod, { cakajuce: prva, suvislosti: chybaju })
        if (odpojeny.current) return
        if (k) {
          if (k.stavAi) setStavAi(k.stavAi)
          setCenyMimoRozsahu(k.kontrola.cenyMimoRozsahu)
          if (k.cakajuce) pridajCakajuce(k.cakajuce)
          if (k.suvislosti) for (const x of k.suvislosti.kontroly) if (x.navrh) navrhySuvislosti.current.set(x.pravidlo, x.navrh)
        }
        if (!upravy) continue

        const stav = obchod.stav()
        const m = stav.rozpocet.moduly.find((x) => x.kod === kod)
        const v = stav.vysledok.moduly[kod]
        if (!m || !v) continue
        const { deterministicky } = naOverenie({
          polozky: polozkyNaNavrhCien(m, v),
          navrhy: stav.navrhy,
          overene: pamat.overene,
          skusaneAi: pamat.skusaneAi,
          zamietnute: pamat.zamietnute,
        })
        if (deterministicky.length > 0) await hladajCeny(deterministicky, false)
        if (odpojeny.current) return
      } while (kontrolaZnova.current)
    } finally {
      kontrolaBezi.current = false
    }
  })

  // podpis toho, z čoho server počíta (ceny mimo rozsahu, hľadanie cien, návrhy súvislostí): predmet, MJ, nákup,
  // započítanie a režim položiek – zmena množstva, výmery či prirážky kontrolu na serveri nespustí (engine je živý)
  const podpisKontroly = useMemo(
    () => (modul ? JSON.stringify(modul.polozky.map((p) => [p.id, p.predmet, p.mj, p.nakupMj, p.zapocitana, p.rezim])) : null),
    [modul],
  )
  useEffect(() => {
    if (podpisKontroly === null) return
    // prvá kontrola až po otvorení modulu a nábehu (nepretekať sa s prvými úpravami), potom vždy po pauze
    const t = setTimeout(() => void kontroluj(), prvaKontrola.current ? PRVA_KONTROLA : ODSTUP_KONTROLY)
    return () => clearTimeout(t)
  }, [podpisKontroly])

  // AI pre položky bez zdroja – až keď je panel otvorený (šetrí limit), raz za reláciu
  const naAi = useMemo(
    () => (aiDostupna ? naOverenie({ polozky: polozkyBezCeny, navrhy, overene: pamat.overene, skusaneAi: pamat.skusaneAi, zamietnute: pamat.zamietnute }).ai : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [aiDostupna, polozkyBezCeny, navrhy, pamat, pamat.verzia],
  )
  const spustiAi = useEffectEvent(async (ziadane: string[]) => {
    if (aiBezi.current) return
    aiBezi.current = true
    try {
      await obchod.cakajNaUlozenie()
      if (!odpojeny.current) await hladajCeny(ziadane, true)
    } finally {
      aiBezi.current = false
    }
  })
  const klucAi = naAi.join(',')
  useEffect(() => {
    if (otvoreny && klucAi) void spustiAi(klucAi.split(','))
  }, [otvoreny, klucAi])

  const prijmiCenu = useCallback(
    (navrhId: string) => {
      const v = obchod.prijmiNavrh(navrhId)
      setChybaCien(v.ok ? null : v.chyba)
    },
    [obchod],
  )

  const zamietniCenu = useCallback(
    (polozkaId: string, navrhId: string | null) => {
      if (navrhId) zamietniNavrhVsade(obchod, navrhId, polozkaId)
      else zmenPamat(pamat, (p) => p.zamietnute.add(polozkaId))
    },
    [obchod, pamat],
  )

  const prijmiVsetkyCeny = useCallback(() => {
    // jedna značka = jeden krok Späť; každý návrh sa uloží vlastnou dávkou so svojím id
    const znacka = `ceny-${globalThis.crypto.randomUUID()}`
    let chyba: string | null = null
    for (const r of navrhyCien) {
      if (r.stav !== 'navrh' || !r.prijatelny || !r.navrhId) continue
      const v = obchod.prijmiNavrh(r.navrhId, { znacka })
      if (!v.ok) chyba = v.chyba
    }
    setChybaCien(chyba)
  }, [obchod, navrhyCien])

  // ------------------------------------------------------------------------------------------------- súvislosti

  const pridajSuvislost = useCallback(
    async (pravidlo: string) => {
      if (!upravy) return
      setPridava(pravidlo)
      setChybaSuvislosti(null)
      try {
        const ziskaj = async (znova: boolean) => {
          if (!znova && navrhySuvislosti.current.has(pravidlo)) return navrhySuvislosti.current.get(pravidlo) ?? null
          await obchod.cakajNaUlozenie()
          const k = await kontrolaAsistenta(kod, { suvislosti: [pravidlo] })
          if (!k?.suvislosti) throw new Error(HLASKY.chyba)
          for (const x of k.suvislosti.kontroly) if (x.navrh) navrhySuvislosti.current.set(x.pravidlo, x.navrh)
          return navrhySuvislosti.current.get(pravidlo) ?? null
        }
        let n = await ziskaj(false)
        if (n && !doObchodu(obchod, n)) {
          navrhySuvislosti.current.delete(pravidlo)
          n = await ziskaj(true)
          if (n && !doObchodu(obchod, n)) n = null
        }
        if (odpojeny.current) return
        if (!n) {
          setChybaSuvislosti('Položku sa nepodarilo pripraviť. Skúste to znova.')
          return
        }
        navrhySuvislosti.current.delete(pravidlo)
        const v = obchod.prijmiNavrh(n.id)
        if (!v.ok) {
          setChybaSuvislosti(v.chyba)
          return
        }
        // sekcia sa otvorí a nový riadok zvýrazní (addHydro, Main:1714–1716); v dynamickom konfigurátore je nová
        // položka pôvodná – skok do tabuľkového pohľadu (`useSkokNaCiel`, §6.5)
        const nova = n.operacie.find((op) => op.typ === 'polozka.pridaj')
        if (nova?.typ === 'polozka.pridaj') skocNaCiel(nova.polozka.id, { nova: true })
      } catch (e) {
        if (!odpojeny.current) setChybaSuvislosti(e instanceof Error && e.message ? e.message : HLASKY.chyba)
      } finally {
        if (!odpojeny.current) setPridava(null)
      }
    },
    [upravy, obchod, kod, skocNaCiel],
  )

  /**
   * „Pridať prácu“ (dynamický konfigurátor, kolo k12): nič sa nehádá – práca sa znova overí nasucho nad aktuálnym
   * stavom (riadok mohol ukazovať odložený výsledok) a zapne ju panel Agent (jedna dávka, jedno Vrátiť, veta s Vrátiť vo
   * výsledku panela, úloha bez AI). Žiadny návrh AI, ručná položka ani volanie servera. Kolo k23 (R6, a-B3): práca ide do
   * miestností výskytov, ktoré súvislosť spustili (spúšťače pravidla – dlažba v Kúpeľni a WC → nivelizácia tam).
   */
  const pridajPracu = useCallback(
    (pravidlo: string): boolean => {
      if (!upravy || !definiciaPrac || !definiciaIdPrac || !pridajPracuAgenta) return false
      setChybaSuvislosti(null)
      const s = obchod.stav()
      const praca = praceSuvislosti({ rozpocet: s.rozpocet, modulKod: kod, definicia: definiciaPrac, definiciaId: definiciaIdPrac, pravidla: [pravidlo] }).prace.get(pravidlo)
      const m = s.rozpocet.moduly.find((x) => x.kod === kod)
      const v = s.vysledok.moduly[kod]
      const spustace = m && v ? (vyhodnotSuvislosti(s.rozpocet, kod, { vysledok: v, vysledokZakazky: s.vysledok, noveId: idNavrhuSuvislosti() }).find((x) => x.pravidlo === pravidlo)?.spustace ?? []) : []
      const miesta = m ? miestaRiadkov(m, spustace.map((x) => x.id), s.rozpocet.miestnosti) : null
      if (praca && pridajPracuAgenta(praca.dlazdica, miesta)) return true
      setChybaSuvislosti('Prácu sa nepodarilo pridať. Skúste to znova.')
      return false
    },
    [upravy, definiciaPrac, definiciaIdPrac, pridajPracuAgenta, obchod, kod],
  )

  /**
   * „Pridať položku“ v Skladaní konfigurátora s dlaždicami (kolo k23 R6, a-B8): nad aktuálnym stavom znova zistí krok
   * a názov a požiada obrazovku konfigurátora o formulár vlastnej položky (`poziadajModul` – žiadosť `vlastna`); na telefóne
   * panel zavrie, aby bol formulár vidieť. Rozpočet sa nemení – pridá až „Pridať do kroku“ (oznam s Vrátiť).
   */
  const otvorVlastnu = useCallback(
    (pravidlo: string): boolean => {
      if (!upravy || !definiciaPrac) return false
      setChybaSuvislosti(null)
      const s = obchod.stav()
      const m = s.rozpocet.moduly.find((x) => x.kod === kod)
      const vm = s.vysledok.moduly[kod]
      const k = m && vm ? vyhodnotSuvislosti(s.rozpocet, kod, { vysledok: vm, vysledokZakazky: s.vysledok, noveId: idNavrhuSuvislosti() }).find((x) => x.pravidlo === pravidlo) : undefined
      const v = m && k?.novyNavrh ? vlastnaPolozkaSuvislosti(definiciaPrac, m, k.spustace.map((x) => x.id), nazvyNavrhu(k.novyNavrh.operacie)) : null
      if (!v || 'bez' in v) return false
      if (modalny) zavri({ fokus: false })
      poziadajModul(kod, { druh: 'vlastna', krok: v.krok, nazov: v.nazov })
      return true
    },
    [upravy, definiciaPrac, obchod, kod, modalny, zavri],
  )

  /** Tlačidlo súvislosti prepojenia (kolo k16): pás návrhu cez panel Agent – veta s Vrátiť vo výsledku panela. */
  const pridajPrepojenie = useCallback(
    (dlazdica: string): boolean => {
      if (!upravy || !pridajPrepojenieAgenta) return false
      setChybaSuvislosti(null)
      if (pridajPrepojenieAgenta(dlazdica)) return true
      setChybaSuvislosti('Nepodarilo sa to pridať. Skúste to znova.')
      return false
    },
    [upravy, pridajPrepojenieAgenta],
  )

  /** Čin súvislosti (kolo k17): pás, „Odobrať“, „Doplniť“ cez panel Agent – veta s Vrátiť vo výsledku panela. */
  const vykonajCin = useCallback(
    (cin: CinSuvislosti): boolean => {
      if (cin.druh === 'prepojenie') return pridajPrepojenie(cin.dlazdica)
      if (!upravy || !cinAgenta) return false
      setChybaSuvislosti(null)
      if (cinAgenta(cin)) return true
      setChybaSuvislosti('Nepodarilo sa to zmeniť. Skúste to znova.')
      return false
    },
    [upravy, cinAgenta, pridajPrepojenie],
  )

  // ------------------------------------------------------------------------------------------------- príkaz

  /** Príkaz poradcu pre panel Agent: stream `/api/ai/prikaz` nad uloženým stavom (panel pred ním počká na uloženie). */
  const spustiPoradcu = useCallback<SpustiPrikazAi>(
    async (text, { signal, priebeh }) => {
      const odpoved = await fetch('/api/ai/prikaz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modul: kod, text }),
        signal,
      })
      let vysledok: VysledokPrikazu | ChybaPrikazuAi | null = null
      for await (const u of citajStreamAi<VysledokPrikazu>(odpoved)) {
        if (signal.aborted) return null
        if (u.typ === 'vysledok') vysledok = u.vysledok
        else if (u.typ === 'chyba') vysledok = { stav: 'chyba', sprava: u.sprava, pokojna: jePokojnaChyba(u) }
        else priebeh(u)
      }
      const v = vysledok ?? { stav: 'chyba' as const, sprava: HLASKY.chyba }
      // AI medzitým prestala bežať (vypnutá, limit) – stav AI v paneli sa obnoví
      if ((v.stav === 'nedostupne' || v.stav === 'vypnute' || v.stav === 'limit') && !odpojeny.current) {
        void kontrolaAsistenta(kod, {}).then((k) => {
          if (k?.stavAi && !odpojeny.current) setStavAi(k.stavAi)
        })
      }
      return v
    },
    [kod],
  )

  /**
   * Po prijatí návrhu z panela: sekcia novej položky sa otvorí a riadok zvýrazní (dynamický – tabuľkový pohľad, §6.5).
   * Práce dynamického konfigurátora (generovaný riadok, kolo k11): konfigurátor ukáže prvú pridanú prácu v jej kroku –
   * až po prekreslení, keď obrazovka konfigurátora pozná nový výskyt.
   */
  const poPrijati = useCallback(
    (operacie: readonly Operacia[]) => {
      const nova = operacie.find((op) => op.typ === 'polozka.pridaj')
      if (nova?.typ !== 'polozka.pridaj' || nova.modul !== kod) return
      if (nova.polozka.konfigKluc !== null) requestAnimationFrame(() => skocNaCiel(nova.polozka.id))
      else skocNaCiel(nova.polozka.id, { nova: true })
    },
    [kod, skocNaCiel],
  )

  const obsluhaAi = useMemo<ObsluhaAi>(() => ({ spusti: spustiPoradcu, kod, poPrijati }), [spustiPoradcu, kod, poPrijati])

  // ------------------------------------------------------------------------------------------------- skoky

  const skocNa = useCallback(
    (ciel: CielUpozornenia) => {
      // pod 768 px panel prekrýva všetko – najprv sa zavrie (Main:1838)
      if (modalny) zavri({ fokus: false })
      if (ciel.druh === 'polozka') {
        // generovaný riadok → výskyt v konfigurátore (bez ceny do poľa ceny), pôvodná položka dynamického
        // konfigurátora → tabuľkový pohľad, klasický konfigurátor → riadok skladania (`useSkokNaCiel`)
        skocNaCiel(ciel.id, obchod.stav().vysledok.moduly[kod]?.polozky[ciel.id]?.bezCeny ? { pole: 'cena' } : {})
        return
      }
      // prirážka konfigurátora je v malom dialógu (interné údaje); platobné podmienky sú v texte ponuky (krok 4)
      if (ciel.druh === 'prirazka') {
        if (!modalny) zavri({ fokus: false })
        nastavPrirazku(true)
      } else router.push(TRASY.ponuka)
    },
    [modalny, zavri, skocNaCiel, obchod, kod, nastavPrirazku, router],
  )

  const hodnota = useMemo<HodnotaAsistenta>(
    () => ({
      kod,
      otvoreny,
      zavri,
      modalny,
      upravy,
      rezim,
      stavAi,
      ukazka,
      obsluhaAi,
      navrhyCien,
      hladanieCien,
      chybaCien,
      prijmiCenu,
      zamietniCenu,
      prijmiVsetkyCeny,
      suvislosti,
      pridava,
      chybaSuvislosti,
      pridajSuvislost: (p) => void pridajSuvislost(p),
      pridajPracu,
      sPracami: praceAgenta !== null,
      otvorVlastnu,
      prepojenia,
      pridajPrepojenie,
      vykonajCin,
      upozornenia: upozorneniaPanela,
      pocet,
      skocNa,
    }),
    [
      kod,
      otvoreny,
      zavri,
      modalny,
      upravy,
      rezim,
      stavAi,
      ukazka,
      obsluhaAi,
      navrhyCien,
      hladanieCien,
      chybaCien,
      prijmiCenu,
      zamietniCenu,
      prijmiVsetkyCeny,
      suvislosti,
      pridava,
      chybaSuvislosti,
      pridajSuvislost,
      pridajPracu,
      praceAgenta,
      otvorVlastnu,
      prepojenia,
      pridajPrepojenie,
      vykonajCin,
      upozorneniaPanela,
      pocet,
      skocNa,
    ],
  )
  return <KontextAsistenta value={hodnota}>{children}</KontextAsistenta>
}
