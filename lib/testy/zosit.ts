/**
 * Zošit v pamäti pre testy importéra (bez ExcelJS): bunky zadané adresou.
 *   číslo / text           → uložená hodnota
 *   { f: '=F7*1.2', v: 12 } → vzorec s uloženým výsledkom (v môže chýbať)
 *   { chyba: '#REF!' }      → chybová hodnota Excelu
 */
import type { Bunka, Harok, Zosit } from '@/lib/import'

export type BunkaTestu = number | string | boolean | { f: string; v?: number | string } | { chyba: string }

export type HarokTestu = { bunky: Record<string, BunkaTestu>; skryte?: number[] }

function prevod(b: BunkaTestu): Bunka {
  if (typeof b !== 'object') return { hodnota: b, vzorec: null, chyba: null }
  if ('chyba' in b) return { hodnota: null, vzorec: null, chyba: b.chyba }
  return { hodnota: b.v ?? null, vzorec: b.f, chyba: null }
}

export function harokTestu(nazov: string, h: HarokTestu): Harok {
  const bunky = new Map(Object.entries(h.bunky).map(([a, b]) => [a, prevod(b)]))
  const maxRiadok = Math.max(0, ...[...bunky.keys()].map((a) => Number(/\d+$/.exec(a)?.[0])))
  return {
    nazov,
    maxRiadok,
    bunka: (stlpec, riadok) => bunky.get(`${stlpec}${riadok}`) ?? { hodnota: null, vzorec: null, chyba: null },
    jeSkryty: (riadok) => (h.skryte ?? []).includes(riadok),
  }
}

export function zositTestu(harky: Record<string, HarokTestu>): Zosit {
  const mapa = new Map(Object.entries(harky).map(([n, h]) => [n, harokTestu(n, h)]))
  return { nazvyHarkov: [...mapa.keys()], harok: (n) => mapa.get(n) }
}

/** Obal zošita, ktorý niektoré hárky „skryje“ (test chýbajúceho hárka nad skutočným zošitom). */
export function bezHarkov(z: Zosit, skryt: string[]): Zosit {
  return { nazvyHarkov: z.nazvyHarkov.filter((n) => !skryt.includes(n)), harok: (n) => (skryt.includes(n) ? undefined : z.harok(n)) }
}
