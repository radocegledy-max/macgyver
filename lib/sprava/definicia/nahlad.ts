/**
 * Náhľady editora definície v Správe – ako to rozpočtár uvidí v zákazke: cena na dlaždici („od 60,00 € / m²“,
 * „bez ceny“) a počet riadkov a suma rýchleho štartu na šablóne miestností. Všetko počíta engine
 * (`odhadVolieb`, `konfigZRychlehoStartu` z lib/kalkulacia/konfigurator) nad tou istou snímkou cien ako zákazka.
 */
import type { Cislo, Miestnost, Suma, VypocetMiestnosti } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { eur, fcislo, mjL, plural } from '@/lib/kalkulacia/format'
import {
  dlazdiceModulu,
  hodnotyVyskytu,
  kdeVyskytu,
  konfigZRychlehoStartu,
  kusyVyskytu,
  odhadVolieb,
  percentoRezervy,
  predvolenaHodnota,
  sumaNaJednotku,
  VYCHODZI_VYPOCET_MIESTNOSTI,
  velicinyPodlaKodu,
  vypocetSpotreby,
  zakladSpotreby,
  zvycajnyPocet,
  zvolenaVolba,
} from '@/lib/kalkulacia/konfigurator'
import { najdiDlazdicu, vyberMiestnosti, vyskytySPrepojenia } from '@/lib/kalkulacia/konfigurator/volby'
import type {
  DefiniciaKonfiguratora,
  Dlazdica,
  HodnotaParametra,
  Id,
  KonfigModulu,
  Krok,
  NavrhMiestnosti,
  ParameterCeny,
  PravidloSpotreby,
  Prepojenie,
  RychlyStart,
  SablonaMiestnosti,
  SnimkaCeny,
  Sucast,
  TextyDefinicie,
  VelicinyMiestnosti,
  VolbaCeny,
  VypocetSpotreby,
  VyskytPrace,
  VyskytStartu,
  ZdrojPrac,
} from '@/lib/kalkulacia/konfigurator/typy'
import { riadokCeny, textMnozstvaRiadku, textVypoctu, type CastTextu } from '@/lib/konfigurator/dynamicky/pohlad'
import { cenaJednehoKusu, cenaZaKus, predajKatalogu } from '@/lib/konfigurator/dynamicky/pohlad'
import { nazovZdroja, textMm } from './texty'
import { miestoDlazdice, vsetkyDlazdice } from './upravy'
import type { ZdrojDefinicieSpravy } from './zdroje'

const ID_VYSKYTU = 'nahlad'

function prazdnyKonfig(ceny: Record<string, SnimkaCeny>): KonfigModulu {
  return { definiciaId: 'nahlad', dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny }
}

export type CenaNahladu = {
  /** „od 60,00 € / m²“ | „42,00 € / m²“ | „bez ceny“ */
  text: string
  /** cena je príklad (štítok „príklad“) */
  priklad: boolean
  bezCeny: boolean
}

/**
 * Cena dlaždice na karte (ako v zákazke): predaj / MJ hlavného riadku pri predvolených voľbách; ak má cenový parameter
 * viac volieb s rôznou cenou, „od“ najnižšej. Výskyt má vlastné množstvo 1 – na miestnostiach nezáleží.
 */
export function cenaDlazdice(dl: Dlazdica, k: { ceny: Record<string, SnimkaCeny>; prirazka: Cislo; texty: TextyDefinicie; predajZCennika?: boolean }): CenaNahladu {
  // materiál k práci nemá hlavný riadok – cenu majú riadky materiálu, ktoré závisia od práce v zákazke
  if (dl.mnozstvo.druh === 'zPrace') return { text: `Materiál k práci · ${plural(dl.sucasti.length, 'riadok', 'riadky', 'riadkov')}`, priklad: false, bezCeny: false }
  const def: DefiniciaKonfiguratora = {
    format: 1,
    modulKod: 'nahlad',
    texty: k.texty,
    kroky: [{ id: 'k', nazov: 'Náhľad', otazka: 'Náhľad', sekcia: 'Náhľad', dlazdice: [dl], detaily: null, odporucania: [], vlastnaPraca: false }],
    rychleStarty: [],
    // predaj z cenníka (04): položka s vlastnou prirážkou má na karte svoj predaj ako v zákazke
    ...(k.predajZCennika ? { predajZCennika: true } : {}),
  }
  // výrobok na plochy práce (k17 J-N1-1): plochy sú až v zákazke – cena karty za MJ ako pri kartách („od 38,40 € / m²“)
  if (dl.mnozstvo.druh === 'plochyPrace') {
    const p = dl.parametre.find((x): x is ParameterCeny => x.typ === 'cena' && x.id === dl.kartyVolieb?.parameter) ?? dl.parametre.find((x): x is ParameterCeny => x.typ === 'cena')
    const ceny = (p?.volby ?? []).flatMap((v) => {
      const predaj = predajKatalogu(v.katalog, k.ceny, k.prirazka, k.predajZCennika === true)
      return predaj === null ? [] : [{ predaj, priklad: v.katalog !== null && k.ceny[v.katalog]?.priklad === true }]
    })
    if (ceny.length === 0) return { text: 'bez ceny', priklad: false, bezCeny: true }
    const najnizsia = ceny.reduce((a, b) => (d(b.predaj).lt(d(a.predaj)) ? b : a))
    const rozne = ceny.some((c) => !d(c.predaj).eq(d(najnizsia.predaj)))
    return { text: `${rozne ? 'od ' : ''}${eur(najnizsia.predaj)} / ${mjL(dl.mj)}`, priklad: ceny.some((c) => c.priklad), bezCeny: false }
  }
  // karty veci s hlavným riadkom (k17 U10 – svietidlá): cena za kus ako v zákazke
  if (dl.mnozstvo.druh === 'kusyVMiestnostiach' && dl.kartyVolieb !== undefined && !dl.bezHlavnehoRiadku) {
    const z = { definicia: def, konfig: prazdnyKonfig(k.ceny), miestnosti: [], vypocet: VYCHODZI_VYPOCET_MIESTNOSTI, prirazka: k.prirazka, cenyDefinicie: k.ceny }
    const kus = cenaZaKus(z, dl)
    return { text: kus.text, priklad: false, bezCeny: kus.bezCeny }
  }
  // dlaždica bez hlavného riadku: riadky sú súčasti s vlastnými položkami cenníka; vec ukáže to isté ako vypnutá vec
  // v zákazke („od 141,57 € za kus“ – `cenaZaKus` cez kombinácie volieb) a počet riadkov, Rozvody „Áno / nie · 2 riadky“;
  // štítok „príklad“, keď má niektorá súčasť cenu príklad
  if (dl.bezHlavnehoRiadku) {
    const priklad = dl.sucasti.some((x) => x.cena.druh === 'katalog' && k.ceny[x.cena.katalog]?.priklad === true)
    const riadky = plural(dl.sucasti.length, 'riadok', 'riadky', 'riadkov')
    // riadok, ktorý nesie dlaždicu (05 podložka, lišty): cena za jeho jednotku ako v zákazke („49,45 € / bal“)
    const hlavna = dl.mnozstvo.druh !== 'kusyVMiestnostiach' ? dl.sucasti.find((x) => x.hlavna === true) : undefined
    if (hlavna) {
      const katalog = hlavna.cena.druh === 'katalog' ? hlavna.cena.katalog : null
      const predaj = predajKatalogu(katalog, k.ceny, k.prirazka, k.predajZCennika === true)
      if (predaj === null) return { text: 'bez ceny', priklad: false, bezCeny: true }
      return { text: `${eur(predaj)} / ${mjL(hlavna.mj ?? dl.mj)}`, priklad: katalog !== null && k.ceny[katalog]?.priklad === true, bezCeny: false }
    }
    if (dl.mnozstvo.druh !== 'kusyVMiestnostiach') return { text: `${nazovZdroja(dl.mnozstvo.druh)} · ${riadky}`, priklad, bezCeny: false }
    const z = { definicia: def, konfig: prazdnyKonfig(k.ceny), miestnosti: [], vypocet: VYCHODZI_VYPOCET_MIESTNOSTI, prirazka: k.prirazka, cenyDefinicie: k.ceny }
    const kus = cenaZaKus(z, dl)
    return { text: `${kus.text} · ${riadky}`, priklad, bezCeny: kus.bezCeny }
  }
  const predvolene: Record<Id, HodnotaParametra> = {}
  for (const p of dl.parametre) {
    const h = predvolenaHodnota(p)
    if (h !== null) predvolene[p.id] = h
  }
  const cenove = dl.parametre.filter((p): p is ParameterCeny => p.typ === 'cena' && p.volby.length > 0)
  const hlavny = [...cenove].sort((a, b) => b.volby.length - a.volby.length)[0]
  const varianty: (string | null)[] = hlavny ? hlavny.volby.map((v) => v.id) : [null]
  const ceny: Cislo[] = []
  let priklad = false
  for (const v of varianty) {
    const parametre = hlavny && v !== null ? { ...predvolene, [hlavny.id]: v } : predvolene
    const konfig = prazdnyKonfig(k.ceny)
    konfig.dlazdice[dl.id] = { zapnuta: true, vyskyty: [{ id: ID_VYSKYTU, parametre, miestnosti: [], vlastne: '1', kusy: '1', rozmer: { dlzka: '1', vyska: '1' }, sucasti: {} }] }
    // náhľad ceny dlaždice bez prác zákazky (skupiny materiálu: Správa, fáza B)
    const o = odhadVolieb({ definicia: def, konfig, miestnosti: [], vypocet: VYCHODZI_VYPOCET_MIESTNOSTI, zdroje: {}, prirazka: k.prirazka })
    const r = o.modul.polozky[`${ID_VYSKYTU}:hl`]
    if (r && !r.bezCeny && r.predajMj !== null) {
      ceny.push(r.predajMj)
      if (o.generovanie.vyskyty[ID_VYSKYTU]?.cena.zdroj === 'priklad') priklad = true
    }
  }
  if (ceny.length === 0) return { text: 'bez ceny', priklad: false, bezCeny: true }
  const najnizsia = ceny.reduce((a, b) => (d(b).lt(d(a)) ? b : a))
  const rozne = ceny.some((c) => !d(c).eq(d(najnizsia)))
  return { text: `${rozne ? 'od ' : ''}${eur(najnizsia)} / ${mjL(dl.mj)}`, priklad, bezCeny: false }
}

/**
 * Miestnosti náhľadu rýchlych štartov: šablóny „v novej zákazke“, inak všetky s rozmermi (v poradí šablóny). Definícia
 * s vecami bez plôch (03 – kusy po miestnostiach; `def`) ráta aj miestnosti bez rozmerov – pri veciach rozmery
 * nerozhodujú. Šablóna bez názvu (miestnosti z importu vzorového Excelu – iba kód „1.01“) nie je typická miestnosť:
 * do náhľadu nejde, kým má firma aspoň jednu pomenovanú (inak by zvyčajné počty rátali aj tieto zvyšky).
 */
export function miestnostiNahladu(sablona: readonly SablonaMiestnosti[], def?: DefiniciaKonfiguratora): Miestnost[] {
  const zdroje = def ? dlazdiceModulu(def, { vlastneDlazdice: [] }).map((x) => x.dlazdica.mnozstvo.druh) : []
  const bezRozmerov = zdroje.includes('kusyVMiestnostiach') && !zdroje.some((z) => z === 'miestnosti' || z === 'odvodene')
  const pomenovane = sablona.filter((s) => s.nazov.trim() !== '')
  const zaklad = pomenovane.length > 0 ? pomenovane : sablona
  const sRozmerom = bezRozmerov ? zaklad : zaklad.filter((s) => s.dlzka !== null && s.sirka !== null)
  const vNovej = sRozmerom.filter((s) => s.vNovejZakazke)
  return (vNovej.length > 0 ? vNovej : sRozmerom).map((s, i) => ({
    kod: s.kod,
    nazov: s.nazov,
    poradie: i + 1,
    dlzka: s.dlzka,
    sirka: s.sirka,
    vyska: null,
    dvere: s.dvere,
    okna: s.okna,
    znacky: [...s.znacky],
  }))
}

export type NahladStartu = { pocetRiadkov: number; bezCeny: number; predaj: Suma }

/**
 * Počet riadkov a suma bez DPH rýchleho štartu na miestnostiach náhľadu (engine); `ine` = stav iných konfigurátorov
 * pre výskyt „ako v prepojení“ (`ineNahladu` – 05 „Podlaha ako pokládka v Stavbe – práca“).
 */
export function nahladStartu(
  def: DefiniciaKonfiguratora,
  start: RychlyStart,
  k: { ceny: Record<string, SnimkaCeny>; prirazka: Cislo; miestnosti: readonly Miestnost[]; vypocet: VypocetMiestnosti; ine?: Readonly<Record<string, ZdrojPrac>> },
): NahladStartu {
  let i = 0
  const konfig = konfigZRychlehoStartu(def, start, prazdnyKonfig(k.ceny), k.miestnosti, k.vypocet, () => `n${++i}`, undefined, k.ine)
  const o = odhadVolieb({ definicia: def, konfig, miestnosti: k.miestnosti, vypocet: k.vypocet, zdroje: {}, prirazka: k.prirazka })
  return { pocetRiadkov: o.pocetRiadkov, bezCeny: o.bezCeny, predaj: o.predaj }
}

/** Kam a koľko kusov veci by výskyt štartu vložil na miestnostiach náhľadu („4 ks – Obývačka, Kuchyňa a 2 ďalšie“). */
export type NahladVyskytu = { kusy: Cislo; kde: string } | { kusy: null; kde: null }

/**
 * Výskyt veci (kusy po miestnostiach) v rýchlom štarte alebo odporúčaní na miestnostiach náhľadu: koľko kusov a kam
 * – tým istým jadrom ako zákazka (`konfigZRychlehoStartu`, `kusyVyskytu`, `kdeVyskytu`). Výskyt, ktorý by sa
 * nevložil (podľa návrhu bez miestnosti s oknom, vybrané miestnosti, ktoré šablóna nemá), = `{ kusy: null }`.
 * Iná dlaždica než vec = null (náhľad sa neukazuje).
 */
export function nahladVyskytuStartu(def: DefiniciaKonfiguratora, vs: VyskytStartu, k: { miestnosti: readonly Miestnost[]; vypocet: VypocetMiestnosti }): NahladVyskytu | null {
  const dl = miestoDlazdice(def, vs.dlazdica)?.dlazdica
  if (!dl || dl.mnozstvo.druh !== 'kusyVMiestnostiach') return null
  let i = 0
  const konfig = konfigZRychlehoStartu(def, { id: 'nahlad', nazov: 'Náhľad', ikona: 'domov', vyskyty: [vs] }, prazdnyKonfig({}), k.miestnosti, k.vypocet, () => `n${++i}`)
  // výskyt štartu pri veci = jeden výskyt s kusmi po miestnostiach (rozmiestnenie robí jadro)
  const v = konfig.dlazdice[dl.id]?.vyskyty[0]
  if (!v) return { kusy: null, kde: null }
  const x = kusyVyskytu(v, k.miestnosti)
  if (d(x.spolu).isZero()) return { kusy: null, kde: null }
  // miestnosť šablóny bez názvu (import zo vzoru – „1.01“) sa v náhľade volá kódom
  const nazvy = new Map(k.miestnosti.map((m) => [m.kod, m.nazov]))
  const kde = kdeVyskytu({ nazvy: x.podla.map(([kod]) => nazvy.get(kod) || kod), pocty: x.podla.map(([, n]) => Number(n)), inde: Number(x.inde), pocetVsetkych: k.miestnosti.length, vlastne: false }, def.texty)
  return { kusy: x.spolu, kde }
}

// ---------------------------------------------------------------------------------------------------------------
// Zvyčajné počty kroku s mriežkou (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6 bod 2)
// ---------------------------------------------------------------------------------------------------------------

/** Predložka „s“ / „so“ pred číslovkou (so 7, so 4, s 9 – podľa prvej hlásky slova). */
function sSo(n: number): string {
  const SO = new Set([4, 6, 7, 14, 16, 17])
  if (n < 20) return SO.has(n) ? 'so' : 's'
  if (n < 100) return [4, 6, 7].includes(Math.floor(n / 10)) ? 'so' : 's'
  return n < 200 ? 'so' : 's'
}

export type NahladZvycajnych = {
  /** veci so zvyčajnými počtami a ich súčet nad miestnosťami náhľadu */
  veci: { id: Id; nazov: string; kusy: number }[]
  pocetMiestnosti: number
  /** „V novej zákazke so 7 miestnosťami: 25 zásuviek, 12 vypínačov, 16 svetiel a 3 internetové zásuvky.“ */
  text: string
}

/** „25 zásuviek“ podľa tvarov veci (`Dlazdica.tvary`), bez tvarov „Zásuvky 25“. */
function pocetVeci(dl: Pick<Dlazdica, 'nazov' | 'tvary'>, n: number): string {
  return dl.tvary ? plural(n, ...dl.tvary) : `${dl.nazov} ${n}`
}

/**
 * Náhľad zvyčajných počtov kroku nad miestnosťami šablóny (`miestnostiNahladu` – „v novej zákazke“, inak všetky):
 * súčet zvyčajných počtov každej veci kroku (jadro `zvycajnyPocet` – prvý typ, ktorý miestnosť má, inak „Iná
 * miestnosť“) a veta pre Admina. Veci bez zvyčajných počtov sa nerátajú.
 */
export function nahladZvycajnych(krok: Pick<Krok, 'dlazdice'>, sablona: readonly SablonaMiestnosti[], def?: DefiniciaKonfiguratora): NahladZvycajnych {
  const miestnosti = miestnostiNahladu(sablona, def)
  const vNovej = sablona.some((s) => s.vNovejZakazke)
  const veci = krok.dlazdice.flatMap((dl) => {
    const z = dl.mnozstvo.druh === 'kusyVMiestnostiach' ? dl.zvycajne : undefined
    return z ? [{ dl, kusy: miestnosti.reduce((s, m) => s + zvycajnyPocet(z, m), 0) }] : []
  })
  const n = miestnosti.length
  const uvod = vNovej ? `V novej zákazke ${sSo(n)} ${plural(n, 'miestnosťou', 'miestnosťami', 'miestnosťami')}` : `Na ${plural(n, 'miestnosti', 'miestnostiach', 'miestnostiach')} zo šablóny`
  const casti = veci.map((x) => pocetVeci(x.dl, x.kusy))
  const zoznam = casti.length <= 1 ? (casti[0] ?? '') : `${casti.slice(0, -1).join(', ')} a ${casti[casti.length - 1]}`
  const text =
    n === 0
      ? 'Šablóna miestností je prázdna – náhľad sa ukáže, keď v Správe › Jednotky a miestnosti pribudnú miestnosti.'
      : casti.length === 0
        ? `${uvod}: zatiaľ nič – vyplňte počty v tabuľke.`
        : `${uvod}: ${zoznam}.`
  return { veci: veci.map((x) => ({ id: x.dl.id, nazov: x.dl.nazov, kusy: x.kusy })), pocetMiestnosti: n, text }
}

/**
 * Rýchly štart závisí od prác v zákazke („Materiál ku všetkým prácam“ alebo výskyt materiálu k práci) – počet a sumu
 * v Správe nevieme ukázať, karta povie „Závisí od prác v zákazke“.
 */
export function zavisiOdPrac(def: DefiniciaKonfiguratora, start: RychlyStart): boolean {
  // k17: výrobok na plochy práce iného konfigurátora (J-N1-1) tiež – plochy sú až v zákazke
  return start.vsetkyZPrace !== undefined || start.vyskyty.some((v) => {
    const druh = miestoDlazdice(def, v.dlazdica)?.dlazdica.mnozstvo.druh
    return druh === 'zPrace' || druh === 'plochyPrace'
  })
}

/** Rýchly štart „Podľa zákazky“ (k17 J-N6-2): pridá dlaždice podľa obsahu zákazky – v Správe sa neráta. */
export function zavisiOdZakazky(start: RychlyStart): boolean {
  return start.podlaZakazky === true
}

// ---------------------------------------------------------------------------------------------------------------
// Náhľad vety výpočtu spotreby (docs/KONFIGURATOR-MATERIAL.md §7 bod 2)
// ---------------------------------------------------------------------------------------------------------------

/** Časť vety výpočtu (tučné = výsledok) – tá istá veta ako pri riadku v zákazke (`textVypoctu`). */
export type CastVety = CastTextu

/**
 * Riadok náhľadu: variant (pri spotrebe podľa variantu) a veta „Pri 10 m²: … → 3 vrecia po 25 kg“ (tá istá ako v zákazke);
 * s cenami (kolo k25) `vychadza` = „vychádza 14,52 € na m²“ a `cena` = „podľa spotreby 2,64 € na m² pri 1 cm“ – iba
 * položka s cenou a základ v m² alebo m.
 */
export type RiadokNahladuSpotreby = { variant: string | null; casti: CastVety[]; vychadza?: string | null; cena?: string | null }

/** Vzorové množstvo náhľadu: 10 jednotiek práce (m², bm, ks) alebo plochy / obvodu miestností, dĺžka 4 m. */
const VZOR = '10'
const VZOR_DLZKA = '4'

/**
 * Vzorová miestnosť náhľadu rastra (kolo k25 R6 – SDK strop): 5 × 4 m, výška 2,6 m (obývačka z ukážky zadávateľa –
 * 9 radov po 500 mm × 5 m = 45 m → 12 profilov po 4 m). Rozmery do vety, počty dáva jadro (`rasterMiestnosti`).
 */
export const MIESTNOST_NAHLADU: Miestnost = { kod: 'vzor', nazov: 'Miestnosť', poradie: 1, dlzka: '5', sirka: '4', vyska: '2.6', dvere: 1, okna: 1, znacky: [] }

/**
 * Vzorová práca a veličiny jej miestnosti pre `vypocetSpotreby` (násobok podľa voľby = prvá voľba s číslom, číslo pri
 * práci = predvolená hodnota parametra); raster ráta miestnosť 5 × 4 m (`MIESTNOST_NAHLADU`).
 */
function vzorPrace(p: PravidloSpotreby, praca: Dlazdica | null, vypocet: VypocetMiestnosti): { vyskyt: VyskytPrace; veliciny: Map<string, VelicinyMiestnosti>; miestnosti?: Map<string, Miestnost> } {
  const parametre: Record<Id, HodnotaParametra> = {}
  for (const n of p.nasobky) {
    if (n.druh !== 'volbaPrace' || !praca) continue
    const par = praca.parametre.find((x) => x.id === n.parameter)
    const volby = par && 'volby' in par ? par.volby : []
    const s = volby.find((v) => Object.hasOwn(n.hodnoty, v.id)) ?? volby[0]
    if (s) parametre[n.parameter] = s.id
  }
  const z = p.zaklad
  const raster = z.druh === 'raster'
  const miestnosti = z.druh === 'miestnosti' || raster
  const znacky = z.druh === 'miestnosti' && z.vyber?.druh === 'soZnackou' ? z.vyber.znacky.slice(0, 1) : []
  // raster: skutočné veličiny miestnosti náhľadu z jadra; inak vzorových 10 m² / 10 m
  const veliciny = raster ? velicinyPodlaKodu([MIESTNOST_NAHLADU], vypocet) : new Map<string, VelicinyMiestnosti>()
  if (miestnosti && !raster) {
    veliciny.set('vzor', { kod: 'vzor', nazov: 'Vzor', chybaRozmer: false, vyska: '2.6', podlaha: VZOR, strop: VZOR, obvod: VZOR, steny: VZOR, obvodBezDveri: VZOR, dvere: 1, okna: 0, znacky })
  }
  return {
    veliciny,
    ...(raster ? { miestnosti: new Map([[MIESTNOST_NAHLADU.kod, MIESTNOST_NAHLADU]]) } : {}),
    vyskyt: {
      vyskyt: 'vzor',
      mnozstvo: VZOR,
      mj: praca?.mj ?? 'm²',
      kratko: '',
      dlzka: p.zaklad.druh === 'dlzka' ? VZOR_DLZKA : null,
      miestnosti: miestnosti ? ['vzor'] : [],
      vlastne: false,
      hodnoty: praca ? hodnotyVyskytu({ vlastneVolby: {} }, praca, { parametre }) : {},
      sucasti: new Set(),
    },
  }
}

const c2 = (x: Cislo) => fcislo(x, 0, 2)
const c3 = (x: Cislo) => fcislo(x, 0, 3)

/** Ceny pre náhľad „vychádza X € na m²“ (kolo k25): snímka cien editora, prirážka konfigurátora a režim ceny definície. */
export type CenyNahladuSpotreby = { ceny: Readonly<Record<string, SnimkaCeny>>; prirazka: Cislo; definicia: Pick<DefiniciaKonfiguratora, 'predajZCennika' | 'cennikAkoNakup'> }

/**
 * Veta rastra na miestnosti náhľadu (kolo k25 R6) z čísel jadra (`PrispevokSpotreby.raster`, `VypocetSpotreby`):
 * „Miestnosť 5 × 4 m: 9 radov po 500 mm × 5 m = 45 m → **12 ks po 4 m** = 48 bm“, pri bodoch „7 radov po 800 mm, závesy po
 * 800 mm → **42 ks**“, pri počte radov „→ **9 ks**“. Rezerva a spotreba iná ako 1 sa vypíšu ako vo vete zákazky.
 */
function vetaRastra(v: VypocetSpotreby, z: Extract<PravidloSpotreby['zaklad'], { druh: 'raster' }>): CastVety[] {
  const r = v.prispevky[0]?.raster?.[0]
  if (!r || r.bezRozmeru) return [{ text: 'Miestnosť nemá rozmery – raster sa nedá zrátať.', tucne: false }]
  const j = mjL(v.jednotka)
  const uvod = `${r.nazov} ${c2(MIESTNOST_NAHLADU.dlzka as Cislo)} × ${c2(MIESTNOST_NAHLADU.sirka as Cislo)}\u00a0m: `
  const rady = `${plural(Number(r.rady), 'rad', 'rady', 'radov')} po ${textMm(z.rozostup)}`
  const popis = z.meria === 'dlzka' ? `${rady} × ${c2(r.pozdlz)}\u00a0m` : z.meria === 'rady' ? rady : `${rady}, závesy po ${textMm(z.rozostupBodov ?? '0')}`
  const vysledok = textMnozstvaRiadku(v.mnozstvo, v.mj)
  // bez spotreby inej ako 1, rezervy a balenia rovno výsledok: „9 radov po 500 mm × 5 m = 45 m“, „… → 42 ks“
  if (d(v.spotreba).eq(1) && v.rezerva === null && (v.balenie === null || d(v.balenie).eq(1))) {
    return [{ text: `${uvod}${popis}${z.meria === 'dlzka' ? ' = ' : ' → '}`, tucne: false }, { text: vysledok, tucne: true }]
  }
  const zaklad = `${popis} = ${c2(r.hodnota)}\u00a0${z.meria === 'dlzka' ? 'm' : 'ks'}`
  const spotreba = d(v.spotreba).eq(1) ? '' : v.delit ? ` ÷ ${c3(v.spotreba)} = ${c2(v.potreba)}\u00a0${j}` : ` × ${c3(v.spotreba)}\u00a0${j} = ${c2(v.potreba)}\u00a0${j}`
  const rezerva = v.rezerva !== null ? ` + ${c2(v.rezerva)}\u00a0% rezerva` : ''
  const out: CastVety[] = [{ text: `${uvod}${zaklad}${spotreba}${rezerva} → `, tucne: false }]
  if (v.balenie !== null && !d(v.balenie).eq(1)) {
    // riadok v jednotke spotreby (R4): celé balenia a riadok v bm; inak počet balení
    if (v.balenia !== undefined) out.push({ text: `${c2(v.balenia)}\u00a0ks po ${c3(v.balenie)}\u00a0${j}`, tucne: true }, { text: ` = ${c2(v.mnozstvo)}\u00a0${mjL(v.mj)}`, tucne: false })
    else out.push({ text: vysledok, tucne: true }, { text: ` po ${c3(v.balenie)}\u00a0${j}`, tucne: false })
  } else out.push({ text: vysledok, tucne: true })
  return out
}

/**
 * Cena riadku náhľadu (kolo k25): „vychádza 14,52 € na m²“ (suma riadku ÷ základ – jadro `sumaNaJednotku`) a „podľa
 * spotreby 2,64 € na m² pri 1 cm“ (cena spotreby bez zaokrúhlenia na celé balenia); pri položke bez ceny null.
 * Iba základ v m² alebo m – kusy (body, rady) nemajú zmysel „na ks“.
 */
function cenaNahladu(v: VypocetSpotreby, p: PravidloSpotreby, katalog: string | null, k: CenyNahladuSpotreby): { vychadza: string | null; podlaSpotreby: string | null } | null {
  if (katalog === null) return null
  const riadok = (mnozstvo: Cislo) => riadokCeny(katalog, null, k.ceny, k.prirazka, { mnozstvo, predajZCennika: k.definicia })
  const jeden = riadok('1')
  if (jeden.predajMj === null) return null
  const jz = v.prispevky[0]?.jednotkaZakladu ?? ''
  if (jz !== 'm²' && jz !== 'm') return { vychadza: null, podlaSpotreby: null }
  const suma = riadok(v.mnozstvo).predaj
  const naZaklad = suma === null ? null : sumaNaJednotku(suma, zakladSpotreby(v))
  // „podľa spotreby“: spotreba na 1 jednotku základu (pri delení 1 ÷ výdatnosť) v baleniach položky, bez pevných
  // násobkov; s číslom alebo voľbou práce „pri 1 cm“
  const pevne = p.nasobky.some((n) => n.druh === 'cislo')
  const prace = p.nasobky.filter((n) => n.druh !== 'cislo')
  let podla: string | null = null
  if (!pevne && prace.length <= 1) {
    const naJednotku = p.delit ? sumaNaJednotku('1', v.spotreba) : v.spotreba
    // cena položky je za balenie (vrece); pri riadku v jednotke spotreby (R4) za jednotku (bm, kg)
    const vBaleniach = naJednotku === null ? null : v.balenie === null || p.riadokV === 'jednotke' ? naJednotku : sumaNaJednotku(naJednotku, v.balenie)
    const predaj = vBaleniach === null ? null : riadok(vBaleniach).predaj
    const pri = prace[0] && prace[0].jednotka ? ` pri 1 ${prace[0].jednotka}` : ''
    if (predaj !== null) podla = `podľa spotreby ${eur(predaj)} na ${jz}${pri}`
  }
  return { vychadza: naZaklad === null ? null : `vychádza ${eur(naZaklad)} na ${jz}`, podlaSpotreby: podla }
}

/**
 * Náhľad vety výpočtu riadku materiálu na vzorovom množstve („Pri 10 m²: 10 m² × 5,5 kg = 55 kg + 10 % rezerva →
 * 3 vrecia po 25 kg“) – jadro `vypocetSpotreby` s predvolenou rezervou skupiny; pri spotrebe podľa variantu jeden
 * riadok za každý variant. `praca` = dlaždica zdroja (MJ, voľby násobkov); null = práca už nie je. Raster (kolo k25)
 * na miestnosti 5 × 4 m; s cenami (`k`) aj „vychádza 14,52 € na m²“ (`vychadza`) a „podľa spotreby …“ (`cena`).
 */
export function nahladSpotreby(dl: Dlazdica, s: Sucast, praca: Dlazdica | null, vypocet: VypocetMiestnosti = VYCHODZI_VYPOCET_MIESTNOSTI, k?: CenyNahladuSpotreby): RiadokNahladuSpotreby[] {
  if (s.mnozstvo.druh !== 'spotreba') return []
  const p = s.mnozstvo
  const predvolene: Record<Id, HodnotaParametra> = {}
  for (const x of dl.parametre) {
    const h = predvolenaHodnota(x)
    if (h !== null) predvolene[x.id] = h
  }
  const rezerva = percentoRezervy(dl, hodnotyVyskytu({ vlastneVolby: {} }, dl, { parametre: predvolene }))
  const { vyskyt, veliciny, miestnosti } = vzorPrace(p, praca, vypocet)
  const variant = p.variant === null ? undefined : dl.parametre.find((x): x is ParameterCeny => x.id === p.variant && x.typ === 'cena')
  const varianty: (VolbaCeny | null)[] = variant && variant.volby.length > 0 ? variant.volby : [null]
  return varianty.map((volba) => {
    const v = vypocetSpotreby(p, [vyskyt], { veliciny, vypocet, rezerva, variant: volba, prepis: null, mj: s.mj ?? dl.mj, ...(miestnosti ? { miestnosti } : {}) })
    const prvy = v.prispevky[0]
    const uvod = prvy && p.zaklad.druh !== 'raster' ? `Pri ${c2(prvy.zaklad)} ${mjL(prvy.jednotkaZakladu)}: ` : ''
    const veta = p.zaklad.druh === 'raster' ? vetaRastra(v, p.zaklad) : textVypoctu(v, { bezRezervy: false, praca: praca?.nazov ?? 'Práca', zaklad: p.zaklad })
    const out: RiadokNahladuSpotreby = { variant: volba?.nazov ?? null, casti: [{ text: uvod, tucne: false }, ...veta] }
    if (!k) return out
    // položka riadku: pevná, alebo položka variantu (cena podľa voľby toho istého parametra)
    const katalog = s.cena.druh === 'katalog' ? s.cena.katalog : s.cena.druh === 'podlaParametra' && volba !== null && s.cena.parameter === p.variant ? (volba.katalog ?? null) : null
    const c = cenaNahladu(v, p, katalog, k)
    out.vychadza = c?.vychadza ?? null
    out.cena = c?.podlaSpotreby ?? null
    return out
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Podlaha (docs/KONFIGURATOR-PODLAHA.md §6.2, §6.3): karty výrobkov, návrhy „Naraz:“ a prepojenie nad šablónou
// ---------------------------------------------------------------------------------------------------------------

/** „1292x193x10“ → „1292 × 193 × 10 mm“ (rozmer položky cenníka je v mm); iný text ostáva. */
export function textRozmeruPolozky(rozmer: string): string {
  const casti = rozmer.split(/\s*[x×]\s*/i).map((x) => x.trim())
  return casti.length >= 2 && casti.every((x) => /^\d+(?:[.,]\d+)?$/.test(x)) ? `${casti.join(' × ')} mm` : rozmer.trim()
}

/** Druhý riadok karty: výrobca · dekor · rozmer (iba vyplnené; nič = prázdne). */
export function textUdajovKarty(udaje: Readonly<Record<string, string>> | undefined): string {
  if (!udaje) return ''
  return [udaje.vyrobca, udaje.popis, udaje.rozmer ? textRozmeruPolozky(udaje.rozmer) : undefined]
    .map((x) => x?.trim())
    .filter((x): x is string => !!x)
    .join(' · ')
}

/** Karta výrobku v Správe (ako ju uvidí rozpočtár): voľba, názov, položka, druhý riadok, cena a štítok. */
export type KartaNahladu = {
  volba: Id
  nazov: string
  /** položka cenníka voľby (null = bez položky – cena sa doplní v zákazke) */
  katalog: string | null
  /** „EGGER · Dub Lausanne svetlý · 1292 × 193 × 10 mm“ */
  udaje: string
  /** „21,71 € / m²“ | „bez ceny“ */
  cena: string
  priklad: boolean
  bezCeny: boolean
  /** značky, na ktoré sa pýtajú pravidlá, ktoré voľba má („Podložka pod podlahu“ – ráta sa do nej) */
  ratasaDo: string[]
  obrazok: string | null
}

/**
 * Karty výrobkov dlaždice (`kartyVolieb`) nad položkami a snímkou cien editora – cena ako v zákazke (predaj pri
 * prirážke konfigurátora, pri `predajZCennika` položky s vlastnou prirážkou), údaje a obrázok položky. `polozky` =
 * položky cenníka editora (údaje, obrázok), `pravidla` = značky, na ktoré sa pýtajú pravidlá (`znackyPravidiel`).
 */
export function kartyNahladu(
  dl: Dlazdica,
  k: {
    ceny: Readonly<Record<string, SnimkaCeny>>
    prirazka: Cislo
    predajZCennika: boolean
    polozky: Readonly<Record<string, { udaje?: Record<string, string>; obrazok?: string | null }>>
    pravidla: readonly { znacka: string; dlazdica: string }[]
    /** texty definície (karty veci – názvy riadkov kusu); chýba = prázdne */
    texty?: TextyDefinicie
  },
): KartaNahladu[] {
  const p = dl.kartyVolieb ? dl.parametre.find((x): x is ParameterCeny => x.id === dl.kartyVolieb?.parameter && x.typ === 'cena') : undefined
  if (!p) return []
  // karty veci (k17 U10, docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md §3.8 bod 3): cena karty za kus – všetky riadky kusu
  // s touto voľbou (ten istý vzorec ako pohľad zákazky, `cenaJednehoKusu`)
  const vec = dl.mnozstvo.druh === 'kusyVMiestnostiach'
  const z = vec
    ? {
        definicia: { format: 1 as const, modulKod: 'nahlad', texty: k.texty ?? { vsetkyMiestnosti: '', vlastneMnozstvo: '', bezMiestnosti: '' }, kroky: [{ id: 'k', nazov: 'Náhľad', otazka: 'Náhľad', sekcia: 'Náhľad', dlazdice: [dl], detaily: null, odporucania: [], vlastnaPraca: false }], rychleStarty: [], ...(k.predajZCennika ? { predajZCennika: true } : {}) },
        konfig: prazdnyKonfig({ ...k.ceny }),
        miestnosti: [],
        vypocet: VYCHODZI_VYPOCET_MIESTNOSTI,
        prirazka: k.prirazka,
        cenyDefinicie: { ...k.ceny },
      }
    : null
  return p.volby.map((v) => {
    const kus = z ? cenaJednehoKusu(z, dl, { id: ID_VYSKYTU, parametre: { [p.id]: v.id }, sucasti: {} }) : null
    const predaj = z ? (kus?.zaokruhlene ?? null) : predajKatalogu(v.katalog, k.ceny, k.prirazka, k.predajZCennika)
    const polozka = v.katalog ? k.polozky[v.katalog] : undefined
    return {
      volba: v.id,
      nazov: v.nazov,
      katalog: v.katalog,
      udaje: textUdajovKarty(polozka?.udaje),
      cena: predaj === null ? 'bez ceny' : z ? `${eur(predaj)} za kus` : `${eur(predaj)} / ${mjL(dl.mj)}`,
      priklad: v.katalog !== null && k.ceny[v.katalog]?.priklad === true,
      bezCeny: predaj === null,
      ratasaDo: k.pravidla.filter((x) => v.znacky.includes(x.znacka)).map((x) => x.dlazdica),
      obrazok: polozka?.obrazok ?? null,
    }
  })
}

/**
 * Predpoklad náhľadu prepojenia: čo by bolo v inom konfigurátore („plávajúca podlaha Laminát v Obývačke, …“).
 * `dlazdicaId` = dlaždica tam (jeden konfigurátor môže mať viac prepojení – Sprchový kút, Vaňa, WC v 03);
 * `bezMiestnosti` = dlaždica tam sa ráta na kusy bez miestností (vešiak v 01 – návrh ide na miesto prvého kusu tu).
 */
export type PredpokladPrepojenia = { modul: string; nazovModulu: string; dlazdica: string; dlazdicaId: Id; volba: string | null; miestnosti: string[]; bezMiestnosti?: boolean }

/**
 * Stav iných konfigurátorov pre náhľady (`ine` jadra – §6.3): pri každom prepojení dlaždice výskyt dlaždice tam
 * v jej predvolených miestnostiach s predvolenými voľbami nad miestnosťami náhľadu – tým istým jadrom ako rýchly štart
 * v zákazke (`konfigZRychlehoStartu`). Vráti stav a predpoklady (veta „predpokladá pokládku v …“). Konfigurátor, ktorý
 * v Správe nie je, sa vynechá.
 */
export function ineNahladu(
  def: DefiniciaKonfiguratora,
  ine: readonly ZdrojDefinicieSpravy[],
  miestnosti: readonly Miestnost[],
  vypocet: VypocetMiestnosti,
): { ine: Record<string, ZdrojPrac>; predpoklady: PredpokladPrepojenia[] } {
  const out: Record<string, ZdrojPrac> = {}
  const predpoklady: PredpokladPrepojenia[] = []
  let i = 0
  for (const { dlazdica: dl } of vsetkyDlazdice(def)) {
    const pr = dl.prepojenie
    const ina = pr ? ine.find((x) => x.kod === pr.modul) : undefined
    const tam = pr && ina ? najdiDlazdicu(ina.definicia, pr.dlazdica) : null
    if (!pr || !ina || !tam || predpoklady.some((x) => x.modul === pr.modul && x.dlazdicaId === tam.id)) continue
    const start: RychlyStart = { id: 'nahlad', nazov: 'Náhľad', ikona: 'domov', vyskyty: [{ dlazdica: tam.id, miestnosti: null, parametre: {}, mnozstvo: null }] }
    const konfig = konfigZRychlehoStartu(ina.definicia, start, prazdnyKonfig({}), miestnosti, vypocet, () => `p${++i}`)
    const predosly = out[pr.modul]?.konfig
    out[pr.modul] = { zapnuty: true, definicia: ina.definicia, konfig: predosly ? { ...predosly, dlazdice: { ...predosly.dlazdice, ...konfig.dlazdice } } : konfig }
    const v = konfig.dlazdice[tam.id]?.vyskyty[0]
    const nazvy = new Map(miestnosti.map((m) => [m.kod, m.nazov || m.kod]))
    const volba = v && pr.podla !== undefined ? zvolenaVolba(hodnotyVyskytu(konfig, tam, v), pr.podla) : null
    // vec tam má kusy po miestnostiach (rozmiestnenie), nie miestnosti výskytu – miestnosti s kusom (k21 B6)
    const kody = v?.rozmiestnenie ? kusyVyskytu(v, miestnosti).podla.map(([kod]) => kod) : (v?.miestnosti ?? [])
    const bezMiestnosti = tam.mnozstvo.druh !== 'miestnosti' && tam.mnozstvo.druh !== 'kusyVMiestnostiach' && tam.mnozstvo.druh !== 'odvodene'
    predpoklady.push({ modul: pr.modul, nazovModulu: ina.nazov, dlazdica: tam.nazov, dlazdicaId: tam.id, volba: volba?.nazov ?? null, miestnosti: kody.map((kod) => nazvy.get(kod) ?? kod), ...(bezMiestnosti ? { bezMiestnosti } : {}) })
  }
  return { ine: out, predpoklady }
}

/**
 * „predpokladá Plávajúca podlaha (Laminát) v Stavbe – práca v miestnostiach Obývačka, Spálňa …“ – z čoho náhľad
 * vychádza. Dlaždica tam na kusy bez miestností (vešiak) miestnosť nemá – veta to povie bez „žiadnej miestnosti“.
 */
export function textPredpokladu(p: PredpokladPrepojenia): string {
  const co = `${p.dlazdica}${p.volba ? ` (${p.volba})` : ''}`
  if (p.miestnosti.length > 0) return `Predpokladá, že v konfigurátore ${p.nazovModulu} je ${co} v jej predvolených miestnostiach: ${p.miestnosti.join(', ')}.`
  if (p.bezMiestnosti) return `Predpokladá ${co} v konfigurátore ${p.nazovModulu} – tam sa ráta na kusy bez miestností.`
  return `Predpokladá ${co} v konfigurátore ${p.nazovModulu}, na miestnostiach zo šablóny by však nemala žiadnu miestnosť.`
}

/** Predpoklad k prepojeniu dlaždice: ten istý konfigurátor **aj** tá istá dlaždica tam (k21 B6); žiadny = null. */
export function predpokladPrepojenia(predpoklady: readonly PredpokladPrepojenia[], pr: Pick<Prepojenie, 'modul' | 'dlazdica'> | undefined): PredpokladPrepojenia | null {
  return pr ? (predpoklady.find((p) => p.modul === pr.modul && p.dlazdicaId === pr.dlazdica) ?? null) : null
}

/**
 * Predpoklady jedného rýchleho štartu (kolo k24 b-C4): pri každom jeho výskyte „podľa prepojenia“ predpoklad
 * prepojenia tej dlaždice – bez opakovania, v poradí výskytov. Karta štartu ich vymenuje pod sebou celými vetami.
 */
export function predpokladyStartu(def: DefiniciaKonfiguratora, start: Pick<RychlyStart, 'vyskyty'>, predpoklady: readonly PredpokladPrepojenia[]): PredpokladPrepojenia[] {
  const out: PredpokladPrepojenia[] = []
  for (const v of start.vyskyty) {
    if (!v.podlaPrepojenia) continue
    const p = predpokladPrepojenia(predpoklady, miestoDlazdice(def, v.dlazdica)?.dlazdica.prepojenie)
    if (p && !out.includes(p)) out.push(p)
  }
  return out
}

/** Náhľad návrhu „Naraz:“ nad miestnosťami náhľadu: kódy, mená a veta („Izby · 3: Obývačka, Spálňa, Detská izba“). */
export type NahladNavrhu = { kody: string[]; nazvy: string[]; text: string }

export function nahladNavrhu(dl: Dlazdica, n: NavrhMiestnosti, k: { miestnosti: readonly Miestnost[]; ine: Readonly<Record<string, ZdrojPrac>> }): NahladNavrhu {
  const kody =
    n.vyber.druh === 'podlaPrepojenia'
      ? (() => {
          const v = new Set(vyskytySPrepojenia(dl, k.ine, k.miestnosti).flatMap((g) => g.kody))
          return [...k.miestnosti].sort((a, b) => a.poradie - b.poradie).filter((m) => v.has(m.kod)).map((m) => m.kod)
        })()
      : vyberMiestnosti(n.vyber, k.miestnosti)
  const nazvy = new Map(k.miestnosti.map((m) => [m.kod, m.nazov || m.kod]))
  const mena = kody.map((kod) => nazvy.get(kod) ?? kod)
  const text = mena.length > 0 ? `${n.text} · ${mena.length}: ${mena.join(', ')}` : `${n.text} · 0 – na miestnostiach zo šablóny nič nevyberie (v zákazke bez takých miestností sa čip neukáže).`
  return { kody, nazvy: mena, text }
}

/** Úvod vety náhľadov: „V novej zákazke so 7 miestnosťami“ / „Na 9 miestnostiach zo šablóny“ (žiadna nie je „v novej“). */
export function uvodNahladu(sablona: readonly SablonaMiestnosti[], pocet: number): string {
  return sablona.some((s) => s.vNovejZakazke) ? `V novej zákazke ${sSo(pocet)} ${plural(pocet, 'miestnosťou', 'miestnosťami', 'miestnosťami')}` : `Na ${plural(pocet, 'miestnosti', 'miestnostiach', 'miestnostiach')} zo šablóny`
}
