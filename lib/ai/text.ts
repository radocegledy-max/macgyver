/**
 * Porovnávanie textov predmetov a MJ (bez AI): normalizácia bez diakritiky, slová, podobnosť.
 * Používa ho kontrola súvislostí, párovanie cien s katalógom a históriou aj súkromie (maskovanie).
 */
import { norm } from '@/lib/kalkulacia'

/** Malé písmená bez diakritiky, interpunkcia → medzera, jedna medzera. „Pokládka dlažby 60 x 60cm“ → „pokladka dlazby 60 x 60cm“. */
export function normalizuj(text: string): string {
  return norm(text)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** MJ na porovnanie: „m²“ = „m2“, „bm“ = „bm“, „ks.“ = „ks“, „kpl“ = „kpl“. */
export function normalizujMj(mj: string): string {
  return norm(mj).replace('²', '2').replace(/[.\s]/g, '')
}

const KRATKE = new Set(['a', 'v', 'na', 'do', 'pod', 's', 'so', 'z', 'zo', 'k', 'ku', 'o', 'pre', 'od', 'po', 'x', 'cm', 'mm', 'm', 'hr', 'ks', 'vratane'])

/**
 * Významné slová (bez predložiek a jednotiek); slová sa skrátia na 5 znakov, aby sa stretli tvary „dlažba“ /
 * „dlažby“ / „dlažbou“. Čísla sa oddelia od písmen („60x60cm“ → 60, 60).
 */
export function slova(text: string): string[] {
  return [
    ...new Set(
      normalizuj(text)
        .replace(/(\d)(\p{L})/gu, '$1 $2')
        .replace(/(\p{L})(\d)/gu, '$1 $2')
        .split(' ')
        .filter((s) => s.length > 0 && !KRATKE.has(s))
        .map((s) => (/^\d/.test(s) ? s : s.slice(0, 5))),
    ),
  ]
}

/** Podobnosť dvoch predmetov 0 – 1 (Jaccard nad významnými slovami). */
export function podobnost(a: string, b: string): number {
  const x = new Set(slova(a))
  const y = new Set(slova(b))
  if (x.size === 0 || y.size === 0) return 0
  let spolocne = 0
  for (const s of x) if (y.has(s)) spolocne++
  return spolocne / (x.size + y.size - spolocne)
}

/** Najmenšia podobnosť, od ktorej je zhoda „približná“ (deterministické párovanie bez AI). */
export const PRIBLIZNA_ZHODA = 0.75

/** Druh zhody predmetu a MJ. */
export function zhoda(predmetA: string, mjA: string, predmetB: string, mjB: string): 'presna' | 'priblizna' | null {
  if (normalizujMj(mjA) !== normalizujMj(mjB)) return null
  if (normalizuj(predmetA) === normalizuj(predmetB)) return 'presna'
  return podobnost(predmetA, predmetB) >= PRIBLIZNA_ZHODA ? 'priblizna' : null
}
