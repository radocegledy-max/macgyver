/**
 * IČ DPH pre VIES (kolo k9) – čisté funkcie bez servera (používa ich formulár aj server action): normalizácia vstupu
 * a kontrola tvaru pred volaním služby, aby sa do VIES neposielalo, čo nemôže byť platné číslo.
 *
 * Normalizácia: bez medzier, bodiek, pomlčiek a lomiek, veľké písmená; iba 10 číslic = Slovensko („2020123456“ →
 * „SK2020123456“); Grécko má vo VIES kód `EL` („GR…“ → „EL…“), Severné Írsko `XI`.
 */

/** Krajiny VIES (členské štáty EÚ, Grécko ako EL, Severné Írsko ako XI) a tvar čísla bez predpony. */
export const TVAR_CISLA: Readonly<Record<string, RegExp>> = {
  AT: /^U\d{8}$/,
  BE: /^[01]\d{9}$/,
  BG: /^\d{9,10}$/,
  CY: /^\d{8}[A-Z]$/,
  CZ: /^\d{8,10}$/,
  DE: /^\d{9}$/,
  DK: /^\d{8}$/,
  EE: /^\d{9}$/,
  EL: /^\d{9}$/,
  ES: /^[A-Z0-9]\d{7}[A-Z0-9]$/,
  FI: /^\d{8}$/,
  FR: /^[A-HJ-NP-Z0-9]{2}\d{9}$/,
  HR: /^\d{11}$/,
  HU: /^\d{8}$/,
  IE: /^(\d{7}[A-W][A-I]?|\d[A-Z+*]\d{5}[A-W])$/,
  IT: /^\d{11}$/,
  LT: /^(\d{9}|\d{12})$/,
  LU: /^\d{8}$/,
  LV: /^\d{11}$/,
  MT: /^\d{8}$/,
  NL: /^\d{9}B\d{2}$/,
  PL: /^\d{10}$/,
  PT: /^\d{9}$/,
  RO: /^\d{2,10}$/,
  SE: /^\d{12}$/,
  SI: /^\d{8}$/,
  SK: /^\d{10}$/,
  XI: /^(\d{9}|\d{12}|GD\d{3}|HA\d{3})$/,
}

export const HLASKY_TVARU = {
  prazdne: 'Najprv zadajte IČ DPH.',
  krajina: 'IČ DPH začína kódom krajiny EÚ, napríklad SK2012345678.',
  tvar: (krajina: string) => `IČ DPH nemá správny tvar pre ${krajina === 'EL' ? 'Grécko (EL)' : krajina === 'XI' ? 'Severné Írsko (XI)' : `krajinu ${krajina}`} – skontrolujte ho.`,
} as const

/** Text IČ DPH na uloženie: bez medzier a oddeľovačov, veľké písmená, 10 číslic → SK, GR → EL. Prázdne ostane prázdne. */
export function textIcDph(vstup: string): string {
  let t = vstup.replace(/[\s .\-/]+/g, '').toUpperCase()
  if (/^\d{10}$/.test(t)) t = `SK${t}`
  if (t.startsWith('GR')) t = `EL${t.slice(2)}`
  return t
}

export type NormalizovaneIcDph =
  | { ok: true; icDph: string; krajina: string; cislo: string }
  | { ok: false; dovod: 'prazdne' | 'krajina' | 'tvar'; sprava: string }

/** IČ DPH pred volaním VIES: normalizácia a kontrola kódu krajiny a tvaru čísla. */
export function normalizujIcDph(vstup: string): NormalizovaneIcDph {
  const t = textIcDph(vstup)
  if (t === '') return { ok: false, dovod: 'prazdne', sprava: HLASKY_TVARU.prazdne }
  const krajina = t.slice(0, 2)
  const tvar = TVAR_CISLA[krajina]
  if (!/^[A-Z]{2}$/.test(krajina) || !tvar) return { ok: false, dovod: 'krajina', sprava: HLASKY_TVARU.krajina }
  const cislo = t.slice(2)
  if (!tvar.test(cislo)) return { ok: false, dovod: 'tvar', sprava: HLASKY_TVARU.tvar(krajina) }
  return { ok: true, icDph: t, krajina, cislo }
}

/** Uložený výsledok VIES platí pre toto IČ DPH (po normalizácii)? */
export function overenePre(vies: { icDph: string } | null | undefined, icDph: string): boolean {
  return Boolean(vies) && textIcDph(icDph) !== '' && vies!.icDph === textIcDph(icDph)
}
