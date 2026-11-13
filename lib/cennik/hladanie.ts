/**
 * Hľadanie v cenníku: názov, kód, výrobca, kód produktu, materiál / popis a typ (napr. „chróm“ nájde chrómové
 * batérie), bez diakritiky a veľkosti písmen (`norm` z lib/kalkulacia). Viac slov = všetky musia sedieť (v ľubovoľnom
 * poradí a poli).
 */
import { norm } from '@/lib/kalkulacia'

export type Hladatelna = { nazov: string; kod: string | null; udaje: Readonly<Record<string, string>> }

/** Text, v ktorom sa hľadá (normalizovaný). */
export function textHladania(p: Hladatelna): string {
  return norm([p.nazov, p.kod ?? '', p.udaje.vyrobca ?? '', p.udaje.kodProduktu ?? '', p.udaje.popis ?? '', p.udaje.typ ?? ''].join(' '))
}

/** Slová dotazu (normalizované, bez prázdnych). */
export function slovaDotazu(dotaz: string): string[] {
  return norm(dotaz).split(/\s+/).filter(Boolean)
}

/** Sedí položka na dotaz? Prázdny dotaz sedí vždy. */
export function zhodaHladania(p: Hladatelna, dotaz: string): boolean {
  const slova = slovaDotazu(dotaz)
  if (slova.length === 0) return true
  const text = textHladania(p)
  return slova.every((s) => text.includes(s))
}

/** Položky, ktoré sedia na dotaz, v pôvodnom poradí. */
export function hladajVCenniku<T extends Hladatelna>(polozky: readonly T[], dotaz: string): T[] {
  const slova = slovaDotazu(dotaz)
  if (slova.length === 0) return [...polozky]
  return polozky.filter((p) => {
    const text = textHladania(p)
    return slova.every((s) => text.includes(s))
  })
}
