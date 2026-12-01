/**
 * Formátovanie sk-SK presne podľa dizajnu (docs/analyza/dizajn.md §5.1, Main.dc.html NF1/NF2/NF4/NF02, eur, pct,
 * fq, fpr, mjL, fd, plural, parseNum, norm).
 *
 * Bez `Intl`: výsledok nezávisí od verzie ICU (niektoré prostredia dávajú ako oddeľovač tisícov U+202F).
 * Oddeľovač tisícov aj medzera pred „€“ a „%“ je vždy pevná medzera U+00A0, desatinná čiarka, mínus „-“.
 * Zaokrúhľuje sa ROUND_HALF_UP z presnej desatinnej hodnoty (Intl by zaokrúhľoval binárny float).
 * Jediný vedomý rozdiel oproti `Intl`: hodnota, ktorá sa zaokrúhli na nulu, sa zobrazí bez mínusu („0,00“, nie „-0,00“).
 */
import type { CisloVstup } from './desatinne'
import { cislo, d, D, STO } from './desatinne'
import type { Cislo } from './typy'

/** pevná medzera */
export const NB = '\u00A0'

const POMLCKA = '—'

/** Číslo s `minDes` až `maxDes` desatinnými miestami („1 234,5“). */
export function fcislo(x: CisloVstup, minDes: number, maxDes: number): string {
  const v = d(x).toDecimalPlaces(maxDes, D.ROUND_HALF_UP)
  const text = v.abs().toFixed(maxDes)
  const bodka = text.indexOf('.')
  const cele = bodka < 0 ? text : text.slice(0, bodka)
  const desatinne = (bodka < 0 ? '' : text.slice(bodka + 1)).replace(/0+$/, '').padEnd(minDes, '0')
  const znamienko = v.isNeg() && !v.isZero() ? '-' : ''
  return znamienko + cele.replace(/\B(?=(\d{3})+(?!\d))/g, NB) + (desatinne ? ',' + desatinne : '')
}

/** Suma v eurách: „8 893,58 €“. null → „—“. */
export function eur(x: CisloVstup | null): string {
  return x === null ? POMLCKA : fcislo(x, 2, 2) + NB + '€'
}

/** Náklad AI v USD: 2 – 4 desatinné miesta („0,0123 USD“, „1,50 USD“) – tabuľka Spotreba aj veta štatistiky agenta. */
export function usd(x: CisloVstup): string {
  return `${fcislo(x, 2, 4)}${NB}USD`
}

/** Percentá s 1 desatinným miestom: 0.2 → „20,0 %“. null (napr. prirážka pri nulovom náklade) → „—“. */
export function pct(x: CisloVstup | null): string {
  return x === null ? POMLCKA : fcislo(d(x).times(STO), 1, 1) + NB + '%'
}

/** Percentá s 2 desatinnými miestami (výsledok príkazu): 0.2143586807 → „21,44 %“. null → „—“. */
export function pct2(x: CisloVstup | null): string {
  return x === null ? POMLCKA : fcislo(d(x).times(STO), 2, 2) + NB + '%'
}

/**
 * Percentá s 0 – 2 desatinnými miestami: 0.1 → „10 %“, 0.090909… → „9,09 %“ (prirážka a marža vedľa seba – kolo k25,
 * R2). null (marža pri prirážke −100 %) → „—“.
 */
export function pctKratko(x: CisloVstup | null): string {
  return x === null ? POMLCKA : fcislo(d(x).times(STO), 0, 2) + NB + '%'
}

/** Prirážka v editovateľnom poli (0–2 desatinné miesta, bez znaku %): 0.2 → „20“, 0.266 → „26,6“. */
export function prirazkaVPoli(x: CisloVstup): string {
  return fcislo(d(x).times(STO), 0, 2)
}

/** Množstvo podľa MJ: m2, bm, m → 2 desatinné miesta; inak 0–2. null → „“. */
export function fq(q: CisloVstup | null, mj: string): string {
  if (q === null) return ''
  return mj === 'm2' || mj === 'bm' || mj === 'm' ? fcislo(q, 2, 2) : fcislo(q, 0, 2)
}

/**
 * Cena za MJ: 2 desatinné miesta, ak ich má viac → 4 („6,4930“, „0,80“). null → „“.
 * Tolerancia 1e-6 centu ako v prototype (Main:1738): vypočítaný nákup v režime cenník − rabat (18,6 × (1 − 0,1666666667)
 * = 15,49999999938) sa zobrazí „15,50“, nie „15,5000“.
 */
export function fpr(x: CisloVstup | null): string {
  if (x === null) return ''
  const centy = d(x).times(STO)
  return centy.minus(centy.round()).abs().lte(TOLERANCIA_CENTOV) ? fcislo(x, 2, 2) : fcislo(x, 4, 4)
}

const TOLERANCIA_CENTOV = '0.000001'

/** Zobrazenie MJ: „m2“ → „m²“, prázdne → „—“. */
export function mjL(mj: string): string {
  if (mj === 'm2') return 'm²'
  return mj === '' ? POMLCKA : mj
}

/**
 * Dátum z textu → „YYYY-MM-DD“; null = nie je platný dátum. Pripúšťa „1. 3. 2026“, „1.3.2026“, „01.03.2026“ aj
 * „2026-03-01“ (okrajové medzery nevadia); deň musí v kalendári existovať (31. 2. nie). Pole dátumu, import cenníka
 * a vstupy Správy.
 */
export function parseDatum(text: string | null | undefined): string | null {
  const casti = castiDatumu(text)
  if (!casti) return null
  const [r, m, d] = casti
  const datum = new Date(Date.UTC(r, m - 1, d))
  if (datum.getUTCFullYear() !== r || datum.getUTCMonth() !== m - 1 || datum.getUTCDate() !== d) return null
  return datum.toISOString().slice(0, 10)
}

/** Rok, mesiac a deň z textu v tvare „RRRR-MM-DD“ alebo „D. M. RRRR“ (bez kontroly kalendára); iný tvar → null. */
function castiDatumu(text: string | null | undefined): [number, number, number] | null {
  const t = String(text ?? '').trim()
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t)
  const sk = iso ? null : /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/.exec(t)
  const casti = iso ? [iso[1], iso[2], iso[3]] : sk ? [sk[3], sk[2], sk[1]] : null
  return casti ? (casti.map(Number) as [number, number, number]) : null
}

/**
 * Text má tvar dátumu („1. 3. 2027“, „2027-03-01“), aj keď taký deň v kalendári nie je („31. 2. 2027“) – hláška poľa
 * potom povie „Taký dátum neexistuje.“, nie že je zlý tvar.
 */
export function jeTvarDatumu(text: string | null | undefined): boolean {
  return castiDatumu(text) !== null
}

/** Dátum „YYYY-MM-DD“ → „D. M. YYYY“; iný text → „“. */
export function fd(datum: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datum ?? '')
  return m ? `${Number(m[3])}. ${Number(m[2])}. ${m[1]}` : ''
}

/** Číslo a slovo v správnom tvare: plural(4, 'položka', 'položky', 'položiek') → „4 položky“. */
export function plural(n: number, jeden: string, dvaAzStyri: string, inak: string): string {
  return n + NB + (n === 1 ? jeden : n >= 2 && n <= 4 ? dvaAzStyri : inak)
}

/**
 * Číslo z textu poľa: odstráni medzery (aj pevné), „€“, „%“, „m²“, prvú čiarku zmení na bodku.
 * „9 000“ → „9000“, „12,5 %“ → „12.5“, „1.234,5“ → null, „“ → null, nečíslo → null.
 * Vracia desatinný reťazec (nie `number`), aby sa hodnota nestratila vo float.
 */
export function parseNum(text: string | null | undefined): Cislo | null {
  const c = String(text ?? '')
    .replace(/[\s€%]/g, '')
    .replace('m²', '')
    .replace(',', '.')
    .replace('−', '-')
  return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(c) ? cislo(d(c)) : null
}

/** Normalizácia na vyhľadávanie: malé písmená bez diakritiky („Zaokrúhli“ → „zaokruhli“). */
export function norm(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

/** Tvary merných jednotiek balení: 1 · 2 – 4 · 5 a viac (gramatika, nie dáta firmy). */
const TVARY_BALENI: Readonly<Record<string, readonly [string, string, string]>> = {
  ks: ['ks', 'ks', 'ks'],
  set: ['set', 'sety', 'setov'],
  sada: ['sada', 'sady', 'sád'],
  vrece: ['vrece', 'vrecia', 'vriec'],
  kanister: ['kanister', 'kanistre', 'kanistrov'],
  vedro: ['vedro', 'vedrá', 'vedier'],
  plechovka: ['plechovka', 'plechovky', 'plechoviek'],
  kartuša: ['kartuša', 'kartuše', 'kartuší'],
  platňa: ['platňa', 'platne', 'platní'],
  rol: ['rolka', 'rolky', 'roliek'],
}

/** MJ v množnom čísle bez počtu („riadok počíta vrecia“, „kanistre“); neznáma MJ ako značka („kg“, „m²“). */
export function mjMnozne(mj: string): string {
  return TVARY_BALENI[mj]?.[1] ?? mjL(mj)
}

/**
 * Počet balení slovom (docs/KONFIGURATOR-MATERIAL.md §3.4): „1 vrece“, „2 vrecia“, „10 vriec“, „3 kartuše“.
 * Neznáma MJ a necelý počet ostanú bez skloňovania („2,5 m²“). Medzi číslom a slovom pevná medzera.
 */
export function tvarBalenia(mj: string, n: CisloVstup): string {
  const v = d(n)
  const tvary = TVARY_BALENI[mj]
  if (!tvary || !v.isInteger()) return `${fcislo(v, 0, 2)}${NB}${mjL(mj)}`
  const pocet = v.abs()
  const tvar = pocet.eq(1) ? tvary[0] : pocet.gte(2) && pocet.lte(4) ? tvary[1] : tvary[2]
  return `${fcislo(v, 0, 0)}${NB}${tvar}`
}
