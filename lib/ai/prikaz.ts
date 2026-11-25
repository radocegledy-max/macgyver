/**
 * Deterministický rozbor cieľových príkazov poradcu (bez AI, funguje aj bez kľúča):
 *   „zaokrúhli predaj na 9 000 €“, „predaj modulu 9000“, „zisk 1 700 €“, „zvýš prirážku na 25 %“,
 *   „zvýš predaj o 500 €“, „zníž prirážku o 2 %“.
 * Tolerantný k diakritike, veľkosti písmen, „€“ / „eur“, „%“, medzerám (aj pevným a v tisícoch) a slovu „modulu“.
 * Číslo sa číta ako `parseNum` v dizajne: čiarka aj bodka je desatinná („9.000“ = 9).
 *
 * Výsledok počíta engine: cieľový predaj a zisk spätným výpočtom prirážky (`cielovaPrirazka`), prirážka priamo.
 */
import type { Cislo, MinimalnaPrirazka, Modul, Rozpocet, VysledokModulu } from '@/lib/kalkulacia'
import { eur, norm, parseNum, pct2, plural, vypocitajZakazku } from '@/lib/kalkulacia'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import type { Operacia } from '@/lib/operacie'
import { cielovaPrirazka, naPresnost, PRAVIDLA_CISEL, rozdielDavky, upravModul } from '@/lib/operacie'

import { predlozkaZ } from './ceny'
import type { NavrhAi, RiadokZhrnutia } from './typy'

export type CielPrikazu = {
  druh: 'predaj' | 'zisk' | 'prirazka'
  /** € pri predaji a zisku, percentá pri prirážke („25“ = 25 %) */
  hodnota: Cislo
  /** „o“: relatívna zmena voči aktuálnej hodnote */
  zmena: 'na' | 'plus' | 'minus'
}

/** Číslo: tisíce oddelené medzerou alebo pevnou medzerou, desatinná čiarka alebo bodka. */
const CISLO = String.raw`(\d{1,3}(?:[   ]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)`
const SLOVESO = String.raw`(?:(zaokruhli|nastav|zmen|uprav|daj|chcem|zvys|zvysit|zniz|znizit|pridaj|uber)\s+)?`
const MODULU = String.raw`(?:\s+(?:celeho\s+)?modulu)?`
const PREDLOZKA = String.raw`\s*(?:(na|o|=|:)\s*)?`

const VZORY: { druh: CielPrikazu['druh']; re: RegExp }[] = [
  { druh: 'predaj', re: new RegExp(`^${SLOVESO}(?:celkovy\\s+)?(?:predaj|predajnu\\s+cenu|cenu)${MODULU}${PREDLOZKA}${CISLO}\\s*(?:€|eur|eura|eur\\.)?$`) },
  { druh: 'zisk', re: new RegExp(`^${SLOVESO}zisk${MODULU}${PREDLOZKA}${CISLO}\\s*(?:€|eur|eura)?$`) },
  { druh: 'prirazka', re: new RegExp(`^${SLOVESO}prirazk[auy]${MODULU}${PREDLOZKA}${CISLO}\\s*(?:%|percent\\w*)?$`) },
]

const ZVYSENIE = new Set(['zvys', 'zvysit', 'pridaj'])
const ZNIZENIE = new Set(['zniz', 'znizit', 'uber'])

/** Rozbor príkazu; null = nie je to cieľový príkaz (rieši AI alebo hláška R27). */
export function rozoberPrikaz(text: string): CielPrikazu | null {
  const t = norm(text)
    .replace(/[  ]/g, ' ')
    .replace(/[.!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
  for (const { druh, re } of VZORY) {
    const m = re.exec(t)
    if (!m) continue
    const sloveso = m[1] ?? ''
    const predlozka = m[2] ?? 'na'
    const hodnota = parseNum((m[3] as string).replace(/[   ]/g, ''))
    if (hodnota === null) return null
    const zmena: CielPrikazu['zmena'] =
      predlozka === 'o' ? (ZNIZENIE.has(sloveso) ? 'minus' : ZVYSENIE.has(sloveso) ? 'plus' : 'plus') : 'na'
    return { druh, hodnota, zmena }
  }
  return null
}

/** Návrh bez id (id pridelí server pri uložení do `ai_navrh`). */
export type NovyNavrh = Omit<NavrhAi, 'id'>

export type VysledokCiela =
  | { ok: true; navrh: NovyNavrh; riadky: RiadokZhrnutia[]; odovodnenie: string }
  | { ok: false; sprava: string }

const POPIS = { predaj: 'predaj', zisk: 'zisk', prirazka: 'prirážka' } as const

type RezimVlastnejCeny = 'fixed' | 'own' | 'list'
const REZIMY: readonly RezimVlastnejCeny[] = ['fixed', 'own', 'list']
const S_REZIMOM: Record<RezimVlastnejCeny, string> = { fixed: 's pevnou cenou', own: 's vlastnou prirážkou', list: 's cenníkovou cenou' }
const CENA_REZIMU: Record<RezimVlastnejCeny, string> = { fixed: 'pevnú cenu', own: 'vlastnú prirážku', list: 'cenníkovú cenu' }

/**
 * Počty položiek modulu podľa toho, či ich zmena prirážky modulu mení (iba počty – sumy počíta engine).
 * „V súčte“ = položka vstupuje do súčtov (má cenu aj množstvo a je započítaná, `vSucte` enginu).
 */
export type PoctyModulu = {
  /** položky „inherit“ v súčte – tie jediné zmena prirážky modulu mení */
  zdedene: number
  /** položky s vlastnou cenou v súčte podľa režimu */
  vlastne: Record<RezimVlastnejCeny, number>
  /** všetky položky s vlastnou cenou (aj bez ceny, bez množstva, mimo súčtu) podľa režimu */
  vlastneVsetky: Record<RezimVlastnejCeny, number>
  /** všetky položky „inherit“ (aj mimo súčtu) */
  zdedeneVsetky: number
  /** položky „inherit“ započítané, ale mimo súčtov enginu: bez ceny / bez množstva (môžu sa prekrývať) */
  zdedeneBezCeny: number
  zdedeneBezMnozstva: number
  /** položky mimo súčtu (ANALYZA E1) */
  mimoSuctu: number
}

export function poctyModulu(modul: Modul, vysledok: VysledokModulu): PoctyModulu {
  const p: PoctyModulu = {
    zdedene: 0,
    vlastne: { fixed: 0, own: 0, list: 0 },
    vlastneVsetky: { fixed: 0, own: 0, list: 0 },
    zdedeneVsetky: 0,
    zdedeneBezCeny: 0,
    zdedeneBezMnozstva: 0,
    mimoSuctu: 0,
  }
  for (const x of modul.polozky) {
    const v = vysledok.polozky[x.id]
    if (!x.zapocitana) p.mimoSuctu++
    if (x.rezim === 'inherit') {
      p.zdedeneVsetky++
      if (v?.vSucte) p.zdedene++
      else if (x.zapocitana) {
        if (v?.bezCeny) p.zdedeneBezCeny++
        if (v?.bezMnozstva) p.zdedeneBezMnozstva++
      }
    } else {
      p.vlastneVsetky[x.rezim]++
      if (v?.vSucte) p.vlastne[x.rezim]++
    }
  }
  return p
}

const sucet = (r: Record<RezimVlastnejCeny, number>) => r.fixed + r.own + r.list

/** „(5 s pevnou cenou, 4 s vlastnou prirážkou a 1 s cenníkovou cenou)“ */
function rozpisRezimov(r: Record<RezimVlastnejCeny, number>): string {
  const casti = REZIMY.filter((x) => r[x] > 0).map((x) => `${r[x]} ${S_REZIMOM[x]}`)
  return casti.length <= 1 ? (casti[0] ?? '') : `${casti.slice(0, -1).join(', ')} a ${casti.at(-1)}`
}

/**
 * „28 položiek s pevnou cenou sa nemení.“ · „10 položiek s vlastnou cenou sa nemení (5 s pevnou cenou, …).“ ·
 * null = žiadna položka s vlastnou cenou v súčte. (Dizajn: „N položky s vlastnou cenou sa nemenia.“, Main:1841.)
 */
function vetaNemenia(r: Record<RezimVlastnejCeny, number>): string | null {
  const n = sucet(r)
  if (n === 0) return null
  const jediny = REZIMY.filter((x) => r[x] > 0)
  const s = jediny.length === 1 ? S_REZIMOM[jediny[0] as RezimVlastnejCeny] : 's vlastnou cenou'
  const veta = plural(n, `položka ${s} sa nemení`, `položky ${s} sa nemenia`, `položiek ${s} sa nemení`)
  return jediny.length === 1 ? `${veta}.` : `${veta} (${rozpisRezimov(r)}).`
}

function vetaMimoSuctu(p: PoctyModulu): string | null {
  return p.mimoSuctu === 0
    ? null
    : `${plural(p.mimoSuctu, 'položka mimo súčtu sa nezapočítava', 'položky mimo súčtu sa nezapočítavajú', 'položiek mimo súčtu sa nezapočítava')}.`
}

/** Zdedenú prirážku má menšina nacenených položiek – celý rozdiel ponesú tie (Batérie a sanita: 1 z 29). */
function vetaSustredenia(p: PoctyModulu, ciel: boolean): string | null {
  const vlastne = sucet(p.vlastne)
  if (p.zdedene === 0 || p.zdedene >= vlastne) return null
  const n = p.zdedene + vlastne
  const dedi = p.zdedene === 1 || p.zdedene >= 5 ? 'dedí' : 'dedia'
  const veta = `Prirážku modulu ${dedi} iba ${p.zdedene} ${predlozkaZ(n)} ${n} nacenených položiek`
  return ciel ? `${veta} – celý rozdiel sa premietne do ${p.zdedene === 1 ? 'jej ceny' : 'ich cien'}.` : `${veta}.`
}

/** Prečo prirážka modulu nič nezmení: žiadna položka ju nededí, alebo žiadna zdedená nie je v súčte. */
function dovodBezZdedenych(p: PoctyModulu): string {
  if (p.zdedeneVsetky === 0) {
    const vsetky = sucet(p.vlastneVsetky)
    const rezimy = REZIMY.filter((x) => p.vlastneVsetky[x] > 0)
    const co = rezimy.length === 1 ? CENA_REZIMU[rezimy[0] as RezimVlastnejCeny] : `vlastnú cenu (${rozpisRezimov(p.vlastneVsetky)})`
    return `žiadna položka ju nededí – ${plural(vsetky, 'položka má', 'položky majú', 'položiek má')} ${co}`
  }
  const casti = [
    p.zdedeneBezMnozstva > 0 ? `${p.zdedeneBezMnozstva} bez množstva` : null,
    p.zdedeneBezCeny > 0 ? `${p.zdedeneBezCeny} bez ceny` : null,
  ].filter((x) => x !== null)
  return `žiadna položka so zdedenou prirážkou nie je v súčte${casti.length > 0 ? ` (${casti.join(', ')})` : ''}`
}

const vety = (...v: (string | null)[]) => v.filter((x) => x !== null && x !== '').join(' ')

/**
 * Cieľový príkaz → návrh `modul.uprav` (prirážka) s rozdielom od enginu. Odôvodnenie je pravdivé aj v moduloch,
 * kde väčšina položiek prirážku modulu nededí (pevná cena, vlastná prirážka, cenník − rabat): povie, koľko položiek
 * a v akom režime sa nemení, koľko je mimo súčtu a či celý rozdiel neponesie iba zopár zdedených položiek.
 */
export function navrhCiela(
  rozpocet: Rozpocet,
  modulKod: string,
  ciel: CielPrikazu,
  moznosti: { minimalnaPrirazka?: MinimalnaPrirazka } = {},
): VysledokCiela {
  const modul = rozpocet.moduly.find((m) => m.kod === modulKod)
  if (!modul) return { ok: false, sprava: 'Konfigurátor neexistuje.' }
  const vysledokPred = vypocitajZakazku(rozpocet, { minimalnaPrirazka: moznosti.minimalnaPrirazka ?? null }).moduly[modulKod]
  if (!vysledokPred) return { ok: false, sprava: 'Konfigurátor neexistuje.' }
  // prázdny konfigurátor: nie je čo prepočítať (inak by veta hovorila o „0 položkách s vlastnou cenou“)
  if (modul.polozky.length === 0) return { ok: false, sprava: 'Konfigurátor zatiaľ nemá položky – cieľ nastavíte, keď ich pridáte.' }
  const pocty = poctyModulu(modul, vysledokPred)
  const nemenia = vetaNemenia(pocty.vlastne)

  let operacie: Operacia[]
  let odovodnenie: string
  let cielovyText: string
  if (ciel.druh === 'prirazka') {
    const aktualna = d(modul.prirazka).times(100)
    const percenta = ciel.zmena === 'na' ? d(ciel.hodnota) : ciel.zmena === 'plus' ? aktualna.plus(ciel.hodnota) : aktualna.minus(ciel.hodnota)
    if (percenta.isNeg()) return { ok: false, sprava: 'Prirážka nemôže byť záporná.' }
    if (percenta.gt(10_000)) return { ok: false, sprava: 'Prirážka smie byť najviac 10 000 %.' }
    if (pocty.zdedeneVsetky === 0) {
      return { ok: false, sprava: `Zmena prirážky modulu predaj ani zisk nezmení: ${dovodBezZdedenych(pocty)}. Ceny upravte v detaile položiek.` }
    }
    const nova = naPresnost(cislo(percenta.div(100)), 'prirazka')
    operacie = upravModul(rozpocet, modulKod, { prirazka: nova })
    cielovyText = `Prirážka modulu ${pct2(nova)}`
    odovodnenie =
      pocty.zdedene === 0
        ? vety(
            nemenia,
            vetaMimoSuctu(pocty),
            `Predaj sa teraz nezmení: ${dovodBezZdedenych(pocty)}. Nová prirážka sa prejaví na položkách, ktoré ju dedia, keď budú mať cenu aj množstvo. Zdroj: výpočtový engine.`,
          )
        : vety(
            nemenia ?? 'Všetky položky dedia prirážku modulu.',
            vetaMimoSuctu(pocty),
            vetaSustredenia(pocty, false),
            'Zmení sa iba prirážka položiek, ktoré ju dedia z modulu. Zdroj: výpočtový engine.',
          )
  } else {
    const aktualny = ciel.druh === 'predaj' ? vysledokPred.predaj.zaokruhlene : vysledokPred.zisk.zaokruhlene
    const cielova = ciel.zmena === 'na' ? d(ciel.hodnota) : ciel.zmena === 'plus' ? d(aktualny).plus(ciel.hodnota) : d(aktualny).minus(ciel.hodnota)
    if (cielova.isNeg()) return { ok: false, sprava: `Cieľový ${POPIS[ciel.druh]} nemôže byť záporný.` }
    const hodnota = cislo(cielova)
    if (pocty.zdedene === 0) {
      return { ok: false, sprava: `Cieľ sa nedá dosiahnuť zmenou prirážky modulu: ${dovodBezZdedenych(pocty)}.${pocty.zdedeneVsetky === 0 ? ' Ceny upravte v detaile položiek.' : ' Doplňte najprv ceny a množstvá.'}` }
    }
    const v = cielovaPrirazka(rozpocet, modulKod, { typ: ciel.druh, hodnota })
    if (!v.ok) return { ok: false, sprava: vety(v.chyba, nemenia) }
    if (d(v.vysledok.prirazka).gt(PRAVIDLA_CISEL.prirazka.max)) {
      return {
        ok: false,
        sprava: vety(`Cieľ by vyžadoval prirážku ${pct2(v.vysledok.prirazka)} – najviac sa dá 10 000 %.`, vetaSustredenia(pocty, true), nemenia),
      }
    }
    operacie = v.operacie
    cielovyText = `Cieľ ${ciel.druh === 'predaj' ? 'predaja' : 'zisku'} ${eur(hodnota)}`
    odovodnenie = vety(
      nemenia ?? 'Všetky nacenené položky dedia prirážku modulu.',
      vetaMimoSuctu(pocty),
      vetaSustredenia(pocty, true),
      `Prirážka zdedených položiek sa prepočíta tak, aby ${ciel.druh === 'predaj' ? 'predaj' : 'zisk'} modulu vyšiel presne na ${eur(hodnota)}. Zdroj: výpočtový engine.`,
    )
  }

  if (operacie.length === 0) return { ok: false, sprava: 'Modul už má túto hodnotu – nie je čo meniť.' }
  const r = rozdielDavky(rozpocet, operacie, { minimalnaPrirazka: moznosti.minimalnaPrirazka ?? null })
  if (!r.ok) return { ok: false, sprava: r.chyba.dovod }
  const rm = r.rozdiel.moduly.find((m) => m.kod === modulKod)
  const riadky: RiadokZhrnutia[] = [
    { popis: 'prirážka', pred: rm?.prirazkaModulu.pred ?? modul.prirazka, po: rm?.prirazkaModulu.po ?? modul.prirazka, format: 'percento' },
    { popis: 'predaj', pred: rm?.pred.predaj ?? null, po: rm?.po.predaj ?? null, format: 'eur' },
  ]
  if (ciel.druh === 'zisk') riadky.push({ popis: 'zisk', pred: rm?.pred.zisk ?? null, po: rm?.po.zisk ?? null, format: 'eur' })
  return {
    ok: true,
    riadky,
    odovodnenie,
    navrh: {
      typ: 'prikaz',
      nazov: cielovyText,
      modul: modulKod,
      operacie,
      rozdiel: r.rozdiel,
      vysvetlenie: odovodnenie,
      zdroje: [{ typ: 'engine', popis: 'výpočtový engine' }],
      povod: 'engine',
    },
  }
}
