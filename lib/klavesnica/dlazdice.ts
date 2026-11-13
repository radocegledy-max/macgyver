/**
 * Klávesnica medzi dlaždicami kroku 1 Konfigurátory (rozbor §5.9) – čisté funkcie: šípky medzi dlaždicami
 * (Main:1201–1216): ←/→ predchádzajúca/ďalšia v poradí DOM; ↑/↓ najbližšia dlaždica aspoň 20 px vyššie/nižšie,
 * skóre `dy × 3 + |dx|` (dx medzi stredmi). Číselné skratky doterajšieho rozcestníka (1 – 18 otvorí konfigurátor)
 * sú zrušené – krok 1 iba vyberá, nikam nenaviguje (Koncept 3 §4.2).
 */

/** Obdĺžnik dlaždice v okne (`getBoundingClientRect`). */
export type Obdlznik = { left: number; top: number; right: number; bottom: number }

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
