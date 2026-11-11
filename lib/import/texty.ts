/**
 * Úprava textov z buniek (docs/analyza/excel.md kap. 2 „Predmet“ a „Popisné polia“).
 */
import type { HodnotaBunky } from './zosit'

// riadiace znaky (aj „_x0002_“ v Okná!G6, ktorý ExcelJS dekóduje na U+0002) a pevná medzera → medzera
const RE_INE_ZNAKY = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u0085\u00a0]/g
const RE_KONCE_RIADKOV = /\r\n|[\n\r\u2028\u2029]/

/** Jednoriadkový text (číslo bez „.0“: 1733001000000 → „1733001000000“): orezaný, riadiace znaky a viac medzier → jedna medzera; prázdny → null. */
export function txt(v: HodnotaBunky): string | null {
  if (v === null) return null
  const s = String(v).replace(RE_INE_ZNAKY, ' ').replace(/\s+/g, ' ').trim()
  return s === '' ? null : s
}

/** Viacriadkový text (popis): každý riadok upravený ako `txt`, prázdne riadky vynechané. */
export function txtViacriadkovy(v: HodnotaBunky): string | null {
  if (v === null) return null
  const riadky = String(v)
    .replace(RE_INE_ZNAKY, ' ')
    .split(RE_KONCE_RIADKOV)
    .map((r) => r.replace(/\s+/g, ' ').trim())
    .filter((r) => r !== '')
  return riadky.length === 0 ? null : riadky.join('\n')
}

/** Miestnosť: číslo 1.01 → „1.01“, text sa upraví ako `txt` („1.01\n“ → „1.01“). */
export function miestnostText(v: HodnotaBunky): string | null {
  return typeof v === 'number' ? v.toFixed(2) : txt(v)
}

/** Je hodnota prázdna (null alebo text iba z medzier)? */
export function jePrazdna(v: HodnotaBunky): boolean {
  return v === null || (typeof v === 'string' && v.trim() === '')
}
