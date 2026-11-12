/**
 * Deterministický rozbor cieľových príkazov poradcu (bez AI, funguje aj bez kľúča):
 *   „zaokrúhli predaj na 9 000 €“, „predaj modulu 9000“, „zisk 1 700 €“, „zvýš prirážku na 25 %“,
 *   „zvýš predaj o 500 €“, „zníž prirážku o 2 %“.
 * Tolerantný k diakritike, veľkosti písmen, „€“ / „eur“, „%“, medzerám (aj pevným a v tisícoch) a slovu „modulu“.
 * Číslo sa číta ako `parseNum` v dizajne: čiarka aj bodka je desatinná („9.000“ = 9).
 *
 * Výsledok počíta engine: cieľový predaj a zisk spätným výpočtom prirážky (`cielovaPrirazka`), prirážka priamo.
 */
import type { Cislo, Rozpocet } from '@/lib/kalkulacia'
import { eur, norm, parseNum, pct2, plural, vypocitajZakazku } from '@/lib/kalkulacia'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import type { Operacia } from '@/lib/operacie'
import { cielovaPrirazka, naPresnost, rozdielDavky, upravModul } from '@/lib/operacie'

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

/** Cieľový príkaz → návrh `modul.uprav` (prirážka) s rozdielom od enginu. */
export function navrhCiela(
  rozpocet: Rozpocet,
  modulKod: string,
  ciel: CielPrikazu,
  moznosti: { minimalnaPrirazka?: Cislo | null } = {},
): VysledokCiela {
  const modul = rozpocet.moduly.find((m) => m.kod === modulKod)
  if (!modul) return { ok: false, sprava: 'Konfigurátor neexistuje.' }
  const vysledokPred = vypocitajZakazku(rozpocet, { minimalnaPrirazka: moznosti.minimalnaPrirazka ?? null }).moduly[modulKod]
  if (!vysledokPred) return { ok: false, sprava: 'Konfigurátor neexistuje.' }

  let operacie: Operacia[]
  let odovodnenie: string
  let cielovyText: string
  if (ciel.druh === 'prirazka') {
    const aktualna = d(modul.prirazka).times(100)
    const percenta = ciel.zmena === 'na' ? d(ciel.hodnota) : ciel.zmena === 'plus' ? aktualna.plus(ciel.hodnota) : aktualna.minus(ciel.hodnota)
    if (percenta.isNeg()) return { ok: false, sprava: 'Prirážka nemôže byť záporná.' }
    if (percenta.gt(10_000)) return { ok: false, sprava: 'Prirážka smie byť najviac 10 000 %.' }
    const nova = naPresnost(cislo(percenta.div(100)), 'prirazka')
    operacie = upravModul(rozpocet, modulKod, { prirazka: nova })
    cielovyText = `Prirážka modulu ${pct2(nova)}`
    const vlastne = modul.polozky.filter((p) => p.rezim !== 'inherit').length
    odovodnenie =
      `${vlastne === 0 ? 'Všetky položky dedia prirážku modulu.' : `${plural(vlastne, 'položka s vlastnou cenou sa nemení', 'položky s vlastnou cenou sa nemenia', 'položiek s vlastnou cenou sa nemení')}.`} ` +
      'Zmení sa iba prirážka položiek, ktoré ju dedia z modulu. Zdroj: výpočtový engine.'
  } else {
    const aktualny = ciel.druh === 'predaj' ? vysledokPred.predaj.zaokruhlene : vysledokPred.zisk.zaokruhlene
    const cielova = ciel.zmena === 'na' ? d(ciel.hodnota) : ciel.zmena === 'plus' ? d(aktualny).plus(ciel.hodnota) : d(aktualny).minus(ciel.hodnota)
    if (cielova.isNeg()) return { ok: false, sprava: `Cieľový ${POPIS[ciel.druh]} nemôže byť záporný.` }
    const hodnota = cislo(cielova)
    const v = cielovaPrirazka(rozpocet, modulKod, { typ: ciel.druh, hodnota })
    if (!v.ok) return { ok: false, sprava: v.chyba }
    operacie = v.operacie
    cielovyText = `Cieľ ${ciel.druh === 'predaj' ? 'predaja' : 'zisku'} ${eur(hodnota)}`
    const n = v.vysledok.pocetOstatnych
    const nemenia =
      n === 0
        ? 'Všetky nacenené položky dedia prirážku modulu.'
        : `${plural(n, 'položka s vlastnou cenou sa nemení', 'položky s vlastnou cenou sa nemenia', 'položiek s vlastnou cenou sa nemení')}.`
    odovodnenie =
      `${nemenia} Prirážka zdedených položiek sa prepočíta tak, aby ${ciel.druh === 'predaj' ? 'predaj' : 'zisk'} modulu ` +
      `vyšiel presne na ${eur(hodnota)}. Zdroj: výpočtový engine.`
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
