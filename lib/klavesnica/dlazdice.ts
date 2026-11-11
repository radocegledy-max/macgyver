/**
 * Klávesnica na rozcestníku (rozbor §5.9) – čisté funkcie.
 *
 * - šípky medzi dlaždicami (Main:1201–1216): ←/→ predchádzajúca/ďalšia v poradí DOM; ↑/↓ najbližšia dlaždica
 *   aspoň 20 px vyššie/nižšie, skóre `dy × 3 + |dx|` (dx medzi stredmi);
 * - číslice otvárajú moduly (Main:1194–1199): „1“ čaká 600 ms na druhú číslicu (10–18), iná číslica alebo
 *   dve číslice otvoria hneď; mimo 1–18 nič.
 */
import type { Obdlznik } from '@/lib/anim/prechod'

export const SIPKY = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] as const
export type Sipka = (typeof SIPKY)[number]

export function jeSipka(kluc: string): kluc is Sipka {
  return (SIPKY as readonly string[]).includes(kluc)
}

/** Index dlaždice, na ktorú sa má presunúť focus, alebo null. */
export function dalsiaDlazdica(kluc: Sipka, aktualna: number, dlazdice: readonly Obdlznik[]): number | null {
  if (kluc === 'ArrowRight') return aktualna + 1 < dlazdice.length ? aktualna + 1 : null
  if (kluc === 'ArrowLeft') return aktualna > 0 ? aktualna - 1 : null
  const r = dlazdice[aktualna]
  if (!r) return null
  const smer = kluc === 'ArrowDown' ? 1 : -1
  const stred = (r.left + r.right) / 2
  let najlepsia: number | null = null
  let skore = Number.POSITIVE_INFINITY
  dlazdice.forEach((b, i) => {
    const dy = (b.top - r.top) * smer
    if (dy < 20) return
    const s = dy * 3 + Math.abs((b.left + b.right) / 2 - stred)
    if (s < skore) {
      skore = s
      najlepsia = i
    }
  })
  return najlepsia
}

/** Čakanie na druhú číslicu po „1“ (ms). */
export const CAKANIE_NA_CISLICU = 600

export type VysledokCislice = {
  /** rozpísané číslice (čaká sa na ďalšiu) */
  zasobnik: string
  /** číslo modulu na otvorenie (1–18), alebo null */
  otvor: number | null
  /** true = spustiť časovač; po ňom zavolať `dokonciCislice(zasobnik)` */
  cakaj: boolean
}

function dokonci(zasobnik: string, maxModul: number): number | null {
  const n = Number.parseInt(zasobnik, 10)
  return n >= 1 && n <= maxModul ? n : null
}

/** Spracuje stlačenú číslicu `0`–`9` so zásobníkom z predchádzajúceho stlačenia. */
export function spracujCislicu(zasobnik: string, cislica: string, maxModul = 18): VysledokCislice {
  const z = zasobnik + cislica
  if (z.length >= 2 || z !== '1') return { zasobnik: '', otvor: dokonci(z, maxModul), cakaj: false }
  return { zasobnik: z, otvor: null, cakaj: true }
}

/** Po uplynutí čakania: otvor modul zo zásobníka („1“). */
export function dokonciCislice(zasobnik: string, maxModul = 18): number | null {
  return zasobnik ? dokonci(zasobnik, maxModul) : null
}
