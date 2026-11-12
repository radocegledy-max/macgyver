/**
 * Geometria zdieľaného prechodu dlaždica ↔ konfigurátor (Main:1130–1178, rozbor §6.2) – čisté funkcie.
 *
 * Prekrytie je `fixed` cez celé okno pod lištou. Pri otvorení sa jeho `clip-path: inset(t r b l round rad)`
 * nastaví na obdĺžnik dlaždice (vzhľadom na prekrytie) a animuje sa na 0; pri zatvorení opačne.
 */

export type Obdlznik = { left: number; top: number; right: number; bottom: number }

export type Inset = { t: number; r: number; b: number; l: number; rad: number }

/** Rádius dlaždice (`rounded-3xl` = 24 px). */
export const POLOMER_DLAZDICE = 24

/** Trvania a krivky prechodu (Main:1139–1175). */
export const PRECHOD = {
  otvorenie: 430,
  zatvorenie: 400,
  prelinanie: 200,
  /** prepnutie modulu zo Zhrnutia (`swapModul`, Main:1461): opacity 0,2 → 1, 220 ms `outCubic` */
  prepnutie: { od: 0.2, trvanie: 220 },
  ease: 'inOutCubic',
  /** nábeh obsahu `[data-rise]`: opacity 0 → 1, y 16 → 0, stagger 35 ms od 170 ms, 260 ms */
  nabeh: { posun: 16, stagger: 35, zaciatok: 170, trvanie: 260 },
} as const

/** Inset pri otvorení: obdĺžnik dlaždice vzhľadom na prekrytie, záporné hodnoty orezané na 0 (Main:1141). */
export function insetOtvorenia(prekrytie: Obdlznik, dlazdica: Obdlznik): Inset {
  return {
    t: Math.max(0, dlazdica.top - prekrytie.top),
    r: Math.max(0, prekrytie.right - dlazdica.right),
    b: Math.max(0, prekrytie.bottom - dlazdica.bottom),
    l: Math.max(0, dlazdica.left - prekrytie.left),
    rad: POLOMER_DLAZDICE,
  }
}

/** Cieľový inset pri zatvorení: horný a dolný okraj orezaný aj na výšku prekrytia (Main:1169). */
export function insetZatvorenia(prekrytie: Obdlznik, dlazdica: Obdlznik): Inset {
  const vyska = prekrytie.bottom - prekrytie.top
  return {
    t: Math.max(0, Math.min(vyska, dlazdica.top - prekrytie.top)),
    r: Math.max(0, prekrytie.right - dlazdica.right),
    b: Math.max(0, Math.min(vyska, prekrytie.bottom - dlazdica.bottom)),
    l: Math.max(0, dlazdica.left - prekrytie.left),
    rad: POLOMER_DLAZDICE,
  }
}

export function clipPath(i: Inset): string {
  return `inset(${i.t}px ${i.r}px ${i.b}px ${i.l}px round ${i.rad}px)`
}

/**
 * Či je dlaždica viditeľná v okne (aspoň štvrtina jej výšky a časť šírky) – inak sa prechod nerobí
 * a prekrytie sa iba prelína (zadanie: „ak dlaždica nie je viditeľná … iba prelínanie“).
 * `hore` = spodný okraj lišty (dlaždica schovaná pod lištou sa neráta).
 */
export function jeViditelna(r: Obdlznik, okno: { sirka: number; vyska: number; hore?: number }): boolean {
  const vyska = r.bottom - r.top
  const sirka = r.right - r.left
  if (vyska <= 0 || sirka <= 0) return false
  const viditelnaVyska = Math.min(r.bottom, okno.vyska) - Math.max(r.top, okno.hore ?? 0)
  const viditelnaSirka = Math.min(r.right, okno.sirka) - Math.max(r.left, 0)
  return viditelnaSirka > 0 && viditelnaVyska >= vyska / 4
}
