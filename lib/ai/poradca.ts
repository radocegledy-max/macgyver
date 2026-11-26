/**
 * Poradca v konfigurátore (iba server): príkaz v prirodzenom jazyku, návrhy cien pre položky bez ceny, kontrola
 * súvislostí a automatická kontrola modulu. Deterministické časti fungujú bez AI; AI sa volá iba tam, kde treba.
 */
import { pocetNaTlacidle, zoznamUpozorneni } from '@/lib/asistent/pohlad'
import type { Cislo, Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { Operacia } from '@/lib/operacie'
import { doplnCenu, naPresnost, rozdielDavky, upravPolozku } from '@/lib/operacie'

import { novyKontextBehu, type KontextBehu, type ZaznamCeny } from './beh'
import { cenaMimoRozsahu, kandidatiCeny } from './ceny'
import { HLASKY, hlaskaNerozpoznany, hlaskaPrazdnyPrikaz } from './hlasky'
import { kodyPrac, textKonfiguratorovPrac, textKontextu, textPracZakazky, udajePreModel } from './kontext'
import { klucZdrojaCeny, ulozNavrh, zamietnuteCenyDb } from './navrhy'
import { NASTROJE, type NastrojAi } from './nastroje'
import { navrhniMiestnosti, navrhniPrace, type PodkladyPrac } from './prace'
import { navrhCiela, rozoberPrikaz, type NovyNavrh } from './prikaz'
import { POKYNY } from './prompty'
import { spustiSlucku } from './slucka'
import { dataPoziadavky, dnesPoziadavky, jeBezAi, pripravBeh, type KontextPoziadavky } from './spolocne'
import { vyhodnotSuvislosti } from './suvislosti'
import { normalizujMj } from './text'
import { ukazkovyPrikaz } from './ukazka'
import type {
  KontrolaSuvislosti,
  NavrhCeny,
  RiadokZhrnutia,
  StavCastiAi,
  TypNavrhu,
  VysledokKontrolyModulu,
  VysledokNavrhovCien,
  VysledokPrikazu,
  VysledokSuvislosti,
  ZdrojNavrhu,
} from './typy'

function rozpocetPoziadavky(k: KontextPoziadavky): Rozpocet {
  if (!k.rozpocet) throw new Error('Požiadavka nemá rozpočet.')
  return k.rozpocet
}

function maModul(r: Rozpocet, kod: string): boolean {
  return r.moduly.some((m) => m.kod === kod)
}

/** Zdroje bez duplicít (podľa popisu a typu). */
function unikatneZdroje(z: readonly ZdrojNavrhu[]): ZdrojNavrhu[] {
  return [...new Map(z.map((x) => [`${x.typ}|${x.popis}`, x])).values()]
}

function skratText(t: string, max = 600): string {
  const s = t.replace(/\s+/g, ' ').trim()
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

/** Typ AI návrhu podľa operácií (na zobrazenie a štatistiku). */
function typNavrhu(operacie: readonly Operacia[]): TypNavrhu {
  const typy = new Set(operacie.map((o) => o.typ))
  if (typy.size === 1 && typy.has('polozka.uprav')) return 'cena'
  if ([...typy].every((t) => t === 'polozka.pridaj' || t === 'sekcia.pridaj')) return 'polozky'
  if ([...typy].every((t) => t === 'modul.uprav')) return 'prirazka'
  if ([...typy].every((t) => t === 'vymera.uprav' || t === 'vymera.pridaj')) return 'vymery'
  return 'prikaz'
}

/** Riadky „stará → nová“ pre modul z rozdielu enginu (+ počet miestností, keď návrh pridáva miestnosti). */
function riadkyModulu(navrh: NovyNavrh, modulKod: string, pred?: Rozpocet): RiadokZhrnutia[] {
  const m = navrh.rozdiel.moduly.find((x) => x.kod === modulKod)
  if (!m) return []
  const out: RiadokZhrnutia[] = []
  const pridane = navrh.operacie.filter((o) => o.typ === 'miestnost.pridaj').length
  if (pred && pridane > 0) out.push({ popis: 'miestnosti', pred: String(pred.miestnosti.length), po: String(pred.miestnosti.length + pridane), format: 'cislo' })
  if (m.prirazkaModulu.pred !== m.prirazkaModulu.po) out.push({ popis: 'prirážka', pred: m.prirazkaModulu.pred, po: m.prirazkaModulu.po, format: 'percento' })
  out.push({ popis: 'predaj', pred: m.pred.predaj, po: m.po.predaj, format: 'eur' })
  if (m.pred.zisk !== m.po.zisk) out.push({ popis: 'zisk', pred: m.pred.zisk, po: m.po.zisk, format: 'eur' })
  if (m.bezCeny.pred !== m.bezCeny.po) out.push({ popis: 'bez ceny', pred: String(m.bezCeny.pred), po: String(m.bezCeny.po), format: 'cislo' })
  // iný konfigurátor, ktorý návrh prepočítal (materiál z prác 02 pri návrhu prác v 01) – suma návrhu ho zahrnie
  for (const x of navrh.rozdiel.moduly) {
    if (x.kod !== modulKod && x.pred.predaj !== x.po.predaj) out.push({ popis: `predaj ${x.nazov}`, pred: x.pred.predaj, po: x.po.predaj, format: 'eur' })
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Príkaz
// ---------------------------------------------------------------------------------------------------------------

/**
 * Nástroje poradcu v dynamickom konfigurátore (kolo k11): spoločné + miestnosti a práce, v pevnom poradí (cache).
 * Ostatné konfigurátory majú ďalej `NASTROJE` – ich cachovaná predpona sa nemení.
 */
export const NASTROJE_DYNAMICKEHO: readonly NastrojAi[] = [...NASTROJE, navrhniMiestnosti, navrhniPrace]

/**
 * Príkaz poradcu. Cieľové príkazy (predaj, zisk, prirážka) rozoberie deterministicky a spočíta engine – bez AI.
 * Ostatné rieši AI nástrojmi; výsledok je jeden návrh (jedna dávka) alebo odpoveď bez návrhu. `podklady` = práce
 * a miestnosti (`podkladyPracDb`): keď je otvorený konfigurátor dynamický, AI dostane jeho dlaždice a nástroj prác.
 */
export async function vykonajPrikaz(k: KontextPoziadavky, modulKod: string, text: string, podklady: Partial<PodkladyPrac> = {}): Promise<VysledokPrikazu> {
  const r = rozpocetPoziadavky(k)
  if (!maModul(r, modulKod)) return { stav: 'chyba', sprava: HLASKY.modulNeexistuje }
  // ukážka v hláškach podľa otvoreného modulu (R56; v Stavbe text dizajnu) – počíta sa, iba keď ju treba
  const ukazka = () => ukazkovyPrikaz(r, modulKod, vypocitajZakazku(r, { minimalnaPrirazka: k.minimalnaPrirazka }))
  if (text.trim() === '') return { stav: 'nerozpoznany', sprava: hlaskaPrazdnyPrikaz(ukazka().text) }

  const ciel = rozoberPrikaz(text)
  if (ciel) {
    const v = navrhCiela(r, modulKod, ciel, { minimalnaPrirazka: k.minimalnaPrirazka })
    if (!v.ok) return { stav: 'chyba', sprava: v.sprava }
    const navrh = await ulozNavrh(k.db, { verziaId: k.verziaId, modulKod, navrh: v.navrh, ktoId: k.pouzivatelId, rozpocet: r })
    return { stav: 'navrh', navrh, riadky: v.riadky, odovodnenie: v.odovodnenie, ai: false }
  }

  const data = dataPoziadavky(k)
  const beh = await pripravBeh(k, 'poradca', data)
  if (jeBezAi(beh)) {
    // bez AI neponúknuť ukážku, ktorá AI potrebuje (modul bez zdedenej prirážky)
    const u = ukazka()
    return { stav: beh.stav, sprava: `${beh.sprava} ${hlaskaNerozpoznany(u.ai ? null : u.text)}` }
  }

  const kontext = novyKontextBehu({ rozpocet: r, modulKod, data, dnes: dnesPoziadavky(k), minimalnaPrirazka: k.minimalnaPrirazka, platitelDph: k.platitelDph ?? true, noveId: k.noveId })
  // dynamický konfigurátor: dlaždice prác (cachovaný blok), stav prác a miestností zákazky, nástroje prác a miestností
  const dyn = podklady.dynamicke?.[modulKod]
  const prace = dyn ? [{ kod: dyn.kod, nazov: dyn.nazov, definicia: dyn.definicia, definiciaId: dyn.definiciaId }] : []
  if (dyn) {
    kontext.definicie = { ...(podklady.definicie ?? {}), [dyn.definiciaId]: dyn.definicia }
    kontext.dynamicke = { [modulKod]: dyn }
    kontext.sablonyMiestnosti = podklady.sablonyMiestnosti ?? []
  } else if (podklady.definicie) {
    // aj v inom konfigurátore: navrhni_moduly (zapnutie 01) prepočíta materiál z prác 02 v tej istej dávke
    kontext.definicie = podklady.definicie
  }
  const vysledok = await spustiSlucku({
    ...beh,
    nastroje: dyn ? NASTROJE_DYNAMICKEHO : NASTROJE,
    kontext,
    ...(dyn ? { konfiguratory: textKonfiguratorovPrac(prace), kody: kodyPrac(prace) } : {}),
    sprava: `${POKYNY.poradca(modulKod)}${dyn ? ` ${POKYNY.prace}` : ''}\n\n${textKontextu(r, modulKod, k.platitelDph ?? true)}${dyn ? `\n${textPracZakazky(r, prace)}` : ''}\n\n<prikaz>${text.trim().slice(0, 2000)}</prikaz>`,
  })
  if (vysledok.stav === 'odmietnute') return { stav: 'chyba', sprava: vysledok.sprava }
  if (jeBezAi(vysledok) && kontext.operacie.length === 0) return { stav: vysledok.stav, sprava: vysledok.sprava }

  const textModelu = 'text' in vysledok ? vysledok.text : ''
  if (kontext.operacie.length === 0) {
    return textModelu ? { stav: 'odpoved', text: skratText(textModelu, 1200) } : { stav: 'nerozpoznany', sprava: hlaskaNerozpoznany(ukazka().text) }
  }
  const rozdiel = rozdielDavky(r, kontext.operacie, { minimalnaPrirazka: k.minimalnaPrirazka })
  if (!rozdiel.ok) return { stav: 'chyba', sprava: rozdiel.chyba.dovod }
  const zdroje = unikatneZdroje(kontext.zdroje)
  const vysvetlenie = skratText(textModelu || 'Návrh pripravila AI nástrojmi aplikácie.')
  const novy: NovyNavrh = {
    typ: typNavrhu(kontext.operacie),
    nazov: skratText(text, 80),
    modul: modulKod,
    operacie: kontext.operacie,
    rozdiel: rozdiel.rozdiel,
    vysvetlenie,
    zdroje,
    povod: 'ai',
  }
  const navrh = await ulozNavrh(k.db, { verziaId: k.verziaId, modulKod, navrh: novy, ktoId: k.pouzivatelId, rozpocet: r })
  await beh.priradNavrh(vysledok.spotrebaIds, navrh.id)
  const zdrojText = zdroje.length > 0 ? ` Zdroj: ${zdroje.map((z) => z.popis).join('; ')}.` : ''
  // pravdivé vety enginu k cieľu prirážky (napr. „28 položiek s pevnou cenou sa nemení.“) – nie text modelu
  const enginu = [...new Set(kontext.odovodneniaEnginu.map((t) => t.replace(/\s*Zdroj: výpočtový engine\.$/, '')))]
  const odovodnenie = [vysvetlenie, ...enginu].join(' ')
  return { stav: 'navrh', navrh, riadky: riadkyModulu(novy, modulKod, r), odovodnenie: `${odovodnenie}${zdrojText}`, ai: true }
}

// ---------------------------------------------------------------------------------------------------------------
// Návrhy cien
// ---------------------------------------------------------------------------------------------------------------

type PolozkaBezCeny = {
  id: string
  predmet: string
  mj: string
  sekcia: string
  /** efektívne množstvo (engine) – položka bez množstva je „bez množstva“, nie dôvod na cenu ani prekážka */
  mnozstvo: Cislo | null
  /** technické údaje pre model (výrobca, kód produktu, rozmer …) */
  udaje: Record<string, string> | undefined
}

/**
 * Položky modulu bez nákupnej ceny (nie cenník − rabat) v poradí modulu. Položka bez množstva sem nepatrí sama osebe,
 * generovaný riadok dynamického konfigurátora tiež nie – jeho cenu určuje voľba (pole Cena v konfigurátore, §5.4).
 */
function polozkyBezCeny(r: Rozpocet, modulKod: string): PolozkaBezCeny[] {
  const m = r.moduly.find((x) => x.kod === modulKod)
  const v = vypocitajZakazku(r).moduly[modulKod]
  if (!m || !v) return []
  const podlaId = new Map(m.polozky.map((p) => [p.id, p]))
  return v.poradiePoloziek
    .map((id) => podlaId.get(id))
    .filter((p): p is NonNullable<typeof p> => p !== undefined && p.nakupMj === null && p.rezim !== 'list' && p.konfigKluc === null)
    .map((p) => ({
      id: p.id,
      predmet: p.predmet,
      mj: p.mj,
      sekcia: m.sekcie.find((s) => s.id === p.sekciaId)?.nazov ?? '',
      mnozstvo: v.polozky[p.id]?.mnozstvo ?? null,
      udaje: udajePreModel(p),
    }))
}

/**
 * Položka bez MJ, ktorá má množstvo, nemá istú jednotku (Stavba – materiál: 45 riadkov s množstvom v stĺpci „ks/kg“
 * alebo „m2/bm“ bez MJ) – cena v inej MJ by násobila neznámu jednotku. Takú cenu nenavrhne ani engine, ani AI.
 */
export function mjNesedi(p: { mj: string; mnozstvo: Cislo | null }, zdroj: { mj: string }): boolean {
  const mj = normalizujMj(p.mj)
  if (mj !== '') return mj !== normalizujMj(zdroj.mj)
  return p.mnozstvo !== null && normalizujMj(zdroj.mj) !== ''
}

/** Návrh ceny pre položku zo záznamu (ceny zo zdroja, nie od modelu) s rozdielom enginu. */
function navrhZoZaznamu(r: Rozpocet, modulKod: string, p: PolozkaBezCeny, zdroj: ZaznamCeny, povod: 'engine' | 'ai'): NovyNavrh | null {
  if (mjNesedi(p, zdroj)) return null
  const operacie =
    normalizujMj(p.mj) === ''
      ? upravPolozku(r, modulKod, p.id, { mj: zdroj.mj, nakupMj: naPresnost(zdroj.nakupMj, 'cena') })
      : doplnCenu(r, modulKod, p.id, zdroj.nakupMj)
  if (operacie.length === 0) return null
  const rozdiel = rozdielDavky(r, operacie)
  if (!rozdiel.ok) return null
  return {
    typ: 'cena',
    nazov: `Cena „${p.predmet}“`,
    modul: modulKod,
    operacie,
    rozdiel: rozdiel.rozdiel,
    vysvetlenie: `Zdroj: ${zdroj.popis}.`,
    zdroje: [zdroj],
    povod,
  }
}

function navrhCenyZ(p: PolozkaBezCeny, navrh: NovyNavrh | null, ulozeny: NavrhCeny['navrh'], zdroj: ZaznamCeny | null, alternativy: ZdrojNavrhu[]): NavrhCeny {
  const zmena = navrh?.rozdiel.polozky.find((x) => x.id === p.id)
  return {
    polozkaId: p.id,
    predmet: p.predmet,
    mj: p.mj,
    stav: ulozeny ? 'navrh' : 'bezZdroja',
    navrh: ulozeny,
    nakupMj: zdroj?.nakupMj ?? null,
    predajMj: zmena?.po?.predajMj ?? null,
    rozdielPredaja: zmena ? zmena.rozdiel.predaj : null,
    zdroj,
    alternativy,
  }
}

/**
 * Návrhy cien pre všetky položky modulu bez ceny. Deterministicky: presná alebo približná zhoda predmetu a MJ
 * v katalógu a histórii zákaziek. S `sAi` AI pomôže spárovať podobné predmety, cenu však vezme iba zo záznamu,
 * ktorý vrátil nástroj. Bez zdroja ostane položka „bez ceny“ (`stav: 'bezZdroja'`).
 *
 * Dvojica položka + zdroj, ktorej návrh rozpočtár zamietol, sa znova neponúkne (ani ako alternatíva, ani od AI);
 * iný zdroj (nová cena v katalógu, iný priemer histórie) áno.
 */
export async function navrhyCien(k: KontextPoziadavky, modulKod: string, moznosti: { sAi?: boolean } = {}): Promise<VysledokNavrhovCien> {
  const r = rozpocetPoziadavky(k)
  const polozky = polozkyBezCeny(r, modulKod)
  const data = dataPoziadavky(k)
  const dnes = dnesPoziadavky(k)
  const [katalog, historia, zamietnute] =
    polozky.length > 0
      ? await Promise.all([data.katalog(), data.historiaCien(), k.verziaId ? zamietnuteCenyDb(k.db, k.verziaId) : new Set<string>()])
      : [[], [], new Set<string>()]
  const zamietnuty = (polozkaId: string, z: ZdrojNavrhu) => {
    const kluc = klucZdrojaCeny(polozkaId, z)
    return kluc !== null && zamietnute.has(kluc)
  }

  const vysledky = new Map<string, NavrhCeny>()
  const bezZdroja: PolozkaBezCeny[] = []
  for (const p of polozky) {
    const kandidati = kandidatiCeny(p.predmet, p.mj || '', katalog, historia, dnes, undefined, p.udaje?.kodProduktu ?? null).filter(
      (x) => !zamietnuty(p.id, x.zdroj),
    )
    const najlepsi = kandidati[0]?.zdroj ?? null
    const novy = najlepsi ? navrhZoZaznamu(r, modulKod, p, najlepsi, 'engine') : null
    const ulozeny = novy ? await ulozNavrh(k.db, { verziaId: k.verziaId, modulKod, navrh: novy, ktoId: k.pouzivatelId, rozpocet: r }) : null
    if (!ulozeny) bezZdroja.push(p)
    vysledky.set(p.id, navrhCenyZ(p, novy, ulozeny, ulozeny ? najlepsi : null, kandidati.slice(1, 4).map((x) => x.zdroj)))
  }

  let ai: StavCastiAi = { stav: 'nepouzite' }
  if (moznosti.sAi && bezZdroja.length > 0) {
    const beh = await pripravBeh(k, 'navrh_ceny', data)
    if (jeBezAi(beh)) ai = beh
    else {
      const kontext: KontextBehu = novyKontextBehu({ rozpocet: r, modulKod, data, dnes, minimalnaPrirazka: k.minimalnaPrirazka, platitelDph: k.platitelDph ?? true, noveId: k.noveId })
      // id a predmet prvé (zástupné id mocku „{{id:predmet}}“, lib/ai/mock.ts)
      const zoznam = bezZdroja.map((p) => ({ id: p.id, predmet: p.predmet, mj: p.mj, mnozstvo: p.mnozstvo, sekcia: p.sekcia, ...(p.udaje ? { udaje: p.udaje } : {}) }))
      const v = await spustiSlucku({
        ...beh,
        nastroje: NASTROJE,
        kontext,
        sprava: `${POKYNY.navrh_ceny(modulKod)}\n\n<polozky_bez_ceny>${JSON.stringify(zoznam)}</polozky_bez_ceny>`,
      })
      ai = jeBezAi(v) ? { stav: v.stav, sprava: v.sprava } : v.stav === 'odmietnute' ? { stav: 'nedostupne', sprava: v.sprava } : { stav: 'ok' }
      // cena vždy zo záznamu registra (vráteného nástrojom), nikdy z textu modelu
      for (const p of bezZdroja) {
        const zdrojId = kontext.navrhnuteCeny.get(p.id)
        const zaznam = zdrojId ? kontext.zaznamy.get(zdrojId) : undefined
        if (!zaznam || zamietnuty(p.id, zaznam)) continue
        const novy = navrhZoZaznamu(r, modulKod, p, zaznam, 'ai')
        if (!novy) continue
        const ulozeny = await ulozNavrh(k.db, { verziaId: k.verziaId, modulKod, navrh: novy, ktoId: k.pouzivatelId, rozpocet: r })
        await beh.priradNavrh(v.spotrebaIds, ulozeny.id)
        vysledky.set(p.id, navrhCenyZ(p, novy, ulozeny, zaznam, []))
      }
    }
  }
  return { modul: modulKod, navrhy: polozky.map((p) => vysledky.get(p.id) as NavrhCeny), ai }
}

// ---------------------------------------------------------------------------------------------------------------
// Kontrola súvislostí a kontrola modulu
// ---------------------------------------------------------------------------------------------------------------

/**
 * Kontrola súvislostí (pravidlá v kóde) s návrhmi „Pridať položku“ uloženými ako čakajúce AI návrhy. S `sAi`
 * AI doplní ďalšie chýbajúce súvisiace položky (ako návrh) a vysvetlí ich – pravidlá nenahrádza. `pravidla` = návrh
 * sa uloží iba pre tieto pravidlá (kolo k12: pravidlo, ktoré v dynamickom konfigurátore ponúkne „Pridať prácu“, návrh
 * nepotrebuje); vynechané = pre všetky nesplnené.
 */
export async function skontrolujSuvislosti(
  k: KontextPoziadavky,
  modulKod: string,
  moznosti: { sAi?: boolean; pravidla?: readonly string[] } = {},
): Promise<VysledokSuvislosti> {
  const r = rozpocetPoziadavky(k)
  const kontroly: KontrolaSuvislosti[] = []
  for (const s of vyhodnotSuvislosti(r, modulKod, { noveId: k.noveId })) {
    const { novyNavrh, ...kontrola } = s
    const navrh =
      novyNavrh && (!moznosti.pravidla || moznosti.pravidla.includes(s.pravidlo))
        ? await ulozNavrh(k.db, { verziaId: k.verziaId, modulKod, navrh: novyNavrh, ktoId: k.pouzivatelId, kluc: `suvislost:${s.pravidlo}`, rozpocet: r })
        : null
    kontroly.push({ ...kontrola, navrh })
  }
  if (!moznosti.sAi) return { modul: modulKod, kontroly, ai: { stav: 'nepouzite' }, vysvetlenie: null }

  const data = dataPoziadavky(k)
  const beh = await pripravBeh(k, 'suvislosti', data, false)
  if (jeBezAi(beh)) return { modul: modulKod, kontroly, ai: beh, vysvetlenie: null }
  const kontext = novyKontextBehu({ rozpocet: r, modulKod, data, dnes: dnesPoziadavky(k), minimalnaPrirazka: k.minimalnaPrirazka, platitelDph: k.platitelDph ?? true, noveId: k.noveId })
  const pravidla = kontroly.map((x) => ({ text: x.text, stav: x.stav, poznamka: x.poznamka }))
  const v = await spustiSlucku({
    ...beh,
    nastroje: NASTROJE,
    kontext,
    sprava: `${POKYNY.suvislosti(modulKod)}\n\n<vysledky_pravidiel>${JSON.stringify(pravidla)}</vysledky_pravidiel>\n\n${textKontextu(r, modulKod, k.platitelDph ?? true)}`,
  })
  if (jeBezAi(v) || v.stav === 'odmietnute') {
    return { modul: modulKod, kontroly, ai: jeBezAi(v) ? { stav: v.stav, sprava: v.sprava } : { stav: 'nedostupne', sprava: v.sprava }, vysvetlenie: null }
  }
  const pridane = kontext.operacie.filter((o): o is Extract<Operacia, { typ: 'polozka.pridaj' }> => o.typ === 'polozka.pridaj')
  if (pridane.length > 0) {
    const rozdiel = rozdielDavky(r, kontext.operacie)
    if (rozdiel.ok) {
      const nazvy = pridane.map((o) => `„${o.polozka.predmet}“`).join(', ')
      const navrh = await ulozNavrh(k.db, {
        verziaId: k.verziaId,
        modulKod,
        ktoId: k.pouzivatelId,
        rozpocet: r,
        navrh: {
          typ: 'suvislost',
          nazov: `Pridať ${nazvy}`,
          modul: modulKod,
          operacie: kontext.operacie,
          rozdiel: rozdiel.rozdiel,
          vysvetlenie: skratText(v.text || `AI navrhuje doplniť ${nazvy}.`),
          zdroje: [{ typ: 'odhad', popis: 'návrh AI – overte' }],
          povod: 'ai',
        },
      })
      await beh.priradNavrh(v.spotrebaIds, navrh.id)
      kontroly.push({
        pravidlo: 'ai-doplnenie',
        stav: 'chyba',
        text: `AI navrhuje doplniť ${nazvy}`,
        poznamka: null,
        spustace: [],
        splnajuce: [],
        navrh,
        povod: 'ai',
      })
    }
  }
  return { modul: modulKod, kontroly, ai: { stav: 'ok' }, vysvetlenie: v.text ? skratText(v.text) : null }
}

/**
 * Automatická kontrola po zmene modulu (UI volá s debounce): upozornenia enginu, súvislosti a ceny mimo rozsahu
 * katalógu a histórie. Bez AI a bez zápisu do DB (návrh „Pridať položku“ dá `skontrolujSuvislosti`).
 */
export async function kontrolaModulu(k: KontextPoziadavky, modulKod: string): Promise<VysledokKontrolyModulu> {
  const r = rozpocetPoziadavky(k)
  const m = r.moduly.find((x) => x.kod === modulKod)
  if (!m) return { modul: modulKod, upozornenia: [], suvislosti: [], cenyMimoRozsahu: [], pocet: 0 }
  const vysledokZakazky = vypocitajZakazku(r, { minimalnaPrirazka: k.minimalnaPrirazka })
  const vysledok = vysledokZakazky.moduly[modulKod]!
  const suvislosti = vyhodnotSuvislosti(r, modulKod, { noveId: k.noveId, vysledok, vysledokZakazky }).map((s): KontrolaSuvislosti => ({
    pravidlo: s.pravidlo,
    stav: s.stav,
    text: s.text,
    poznamka: s.poznamka,
    spustace: s.spustace,
    splnajuce: s.splnajuce,
    navrh: null,
    povod: s.povod,
  }))
  const data = dataPoziadavky(k)
  const dnes = dnesPoziadavky(k)
  const nacenene = m.polozky.filter((p) => p.nakupMj !== null && p.zapocitana)
  const [katalog, historia] = nacenene.length > 0 ? await Promise.all([data.katalog(), data.historiaCien()]) : [[], []]
  const cenyMimoRozsahu = nacenene
    .map((p) => cenaMimoRozsahu({ id: p.id, predmet: p.predmet, mj: p.mj, nakupMj: p.nakupMj as Cislo }, katalog, historia, dnes))
    .filter((x) => x !== null)
  // jedno pravidlo s tlačidlom asistenta (lib/asistent/pohlad.ts): položka raz, súvislosti „!“; čakajúce návrhy
  // prehliadača server nevidí
  const pocet = pocetNaTlacidle({ upozornenia: zoznamUpozorneni(m, vysledok, cenyMimoRozsahu), suvislosti, navrhy: [] })
  return { modul: modulKod, upozornenia: vysledok.upozornenia, suvislosti, cenyMimoRozsahu, pocet }
}
