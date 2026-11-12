/**
 * Texty čísel pre náhľad pre klienta aj PDF (jedno miesto, aby oba výstupy ukazovali to isté).
 * Formát podľa dizajnu (Main:1763, docs/analyza/dizajn.md §5.1). Iba formátovanie – nič sa tu nepočíta.
 * Bez závislosti na serveri (používa ho aj komponent ClientPreview).
 */
import { eur, fcislo, fd, fpr, fq, mjL, NB } from '@/lib/kalkulacia'
import type { Cislo } from '@/lib/kalkulacia'
import { d, STO } from '@/lib/kalkulacia/desatinne'
import type { PolozkaPreKlienta } from './typy'

const POMLCKA = '—'

/** Zástupné texty (Handoff §6, PROMPT bod 0.4 a 3.11) – ostávajú viditeľné, kým údaj chýba. */
export const ZASTUPNE = {
  logo: '[LOGO FIRMY]',
  nazovFirmy: '[NÁZOV FIRMY]',
  adresaFirmy: '[ADRESA FIRMY]',
  ico: '[IČO]',
  dic: '[DIČ]',
  icDph: '[IČ DPH]',
  cisloPonuky: '[ČÍSLO PONUKY]',
  klient: '[KLIENT]',
  adresa: '[ADRESA]',
  zaciatok: '[ZAČIATOK]',
  ukoncenie: '[UKONČENIE]',
} as const

/** Množstvo s MJ: „72,80 m²“, „2 ks“; bez množstva „— ks“. */
export function textMnozstva(p: Pick<PolozkaPreKlienta, 'mnozstvo' | 'mj'>): string {
  return `${fq(p.mnozstvo, p.mj) || POMLCKA}${NB}${mjL(p.mj)}`
}

/** Cena za MJ: „4,80 €“, „27,5760 €“; bez ceny „—“. */
export function textCenyMj(cena: Cislo | null): string {
  return cena === null ? POMLCKA : `${fpr(cena)}${NB}€`
}

/** Suma: „8 893,58 €“; bez sumy „—“. */
export function textSumy(suma: Cislo | null): string {
  return eur(suma)
}

/** Percentá s 0–2 desatinnými miestami z podielu: 0.23 → „23 %“, 0.045 → „4,5 %“. */
export function textPercent(podiel: Cislo): string {
  return `${fcislo(d(podiel).times(STO), 0, 2)}${NB}%`
}

/** Popis riadku DPH: „DPH 23 %“ (R21 – podľa sadzby zákazky). */
export function textDph(sadzba: Cislo): string {
  return `DPH ${textPercent(sadzba)}`
}

/** Dátum „YYYY-MM-DD“ → „12. 11. 2026“. */
export function textDatumu(datum: string): string {
  return fd(datum) || datum
}

/** Doložka pri prenesení daňovej povinnosti (§ 74 ods. 1 písm. m) zákona o DPH vyžaduje slová „prenesenie daňovej povinnosti“). */
export const DOLOZKA_PRENESENIA =
  'Prenesenie daňovej povinnosti podľa § 69 ods. 12 písm. j) zákona č. 222/2004 Z. z. o dani z pridanej hodnoty ' +
  'v znení neskorších predpisov – daň je povinný zaplatiť príjemca plnenia.'

/** Začiatok interného upozornenia v náhľade (Main:634). */
export const UPOZORNENIE_NAHLADU = 'Interné upozornenie, v PDF nebude: '
