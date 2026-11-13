import { fd, jeTvarDatumu, parseDatum } from '@/lib/kalkulacia/format'

/** Zástupný text a tvar dátumu v poli (slovenský tvar bez ohľadu na jazyk prehliadača). */
export const TVAR_DATUMU = 'D. M. RRRR'

export const HLASKA_TVARU = 'Dátum zadajte v tvare D. M. RRRR, napríklad 1. 3. 2026.'

/** Tvar je správny, ale taký deň v kalendári nie je (31. 2., 0. 1., 1. 13.). */
export const HLASKA_NEEXISTUJE = 'Taký dátum neexistuje.'

export type VysledokDatumu = { ok: true; hodnota: string } | { ok: false; chyba: string }

/**
 * Text poľa dátumu → hodnota `RRRR-MM-DD` (prázdne pole = `''`, ak je povolené) alebo hláška: neplatný dátum, pred
 * `min` alebo po `max` (hranice sú tiež `RRRR-MM-DD`). Text pripúšťa „1. 3. 2026“, „1.3.2026“, „01.03.2026“
 * aj „2026-03-01“ (`parseDatum`); deň, ktorý v kalendári nie je (31. 2. 2026), dostane „Taký dátum neexistuje.“
 */
export function overDatum(text: string, { min, max, povinne = false }: { min?: string | undefined; max?: string | undefined; povinne?: boolean } = {}): VysledokDatumu {
  if (text.trim() === '') return povinne ? { ok: false, chyba: HLASKA_TVARU } : { ok: true, hodnota: '' }
  const iso = parseDatum(text)
  if (iso === null) return { ok: false, chyba: jeTvarDatumu(text) ? HLASKA_NEEXISTUJE : HLASKA_TVARU }
  if (min && iso < min) return { ok: false, chyba: `Dátum musí byť ${fd(min)} alebo neskôr.` }
  if (max && iso > max) return { ok: false, chyba: `Dátum musí byť ${fd(max)} alebo skôr.` }
  return { ok: true, hodnota: iso }
}

/** Text poľa pre hodnotu zvonka: „2026-03-01“ → „1. 3. 2026“, prázdna → „“; iný text (neplatný zo stavu formulára) ostane. */
export function textPolaDatumu(hodnota: string): string {
  return fd(hodnota) || hodnota
}
