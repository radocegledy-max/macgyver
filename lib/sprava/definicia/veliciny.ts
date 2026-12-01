/**
 * Veličiny hlavného množstva dlaždice z miestností (Základ › „Čo sa počíta v miestnostiach“) – kolo k24 b-C5:
 * nová veličina je bez výberu (R7 – nič predoznačené, kým ju Admin nevyberie, dlaždica sa neuloží – `chybyDefinicie`)
 * a dve rovnaké veličiny editor povie vetou (v zákazke by sa tá istá plocha rátala dvakrát).
 */
import type { ClenPlochy, VelicinaMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import { nazovVeliciny } from './texty'
import { idZNazvu } from './upravy'

/** Veličina, ktorú Admin ešte nevybral (nový člen – v definícii prázdny text, overenie ho neprepustí). */
export const BEZ_VELICINY = '' as VelicinaMiestnosti

/** Člen ešte nemá vybranú veličinu. */
export const jeBezVeliciny = (c: Pick<ClenPlochy, 'velicina'>) => (c.velicina as string) === ''

/** Nový člen „+ Veličina“: bez veličiny, bez parametra, počíta sa vždy; id jedinečné medzi členmi. */
export function novyClen(cleny: readonly Pick<ClenPlochy, 'id'>[]): ClenPlochy {
  return { id: idZNazvu('velicina', cleny.map((c) => c.id), 'c'), velicina: BEZ_VELICINY, parameter: null, podmienka: null }
}

/**
 * Členy s tou istou veličinou (a tým istým parametrom výšky / dĺžky) ako niektorý skorší: index → index prvého
 * takého. Nevybraná veličina sa neporovnáva.
 */
export function rovnakeVeliciny(cleny: readonly Pick<ClenPlochy, 'velicina' | 'parameter'>[]): Map<number, number> {
  const prve = new Map<string, number>()
  const out = new Map<number, number>()
  cleny.forEach((c, i) => {
    if (jeBezVeliciny(c)) return
    const kluc = `${c.velicina}\n${c.parameter ?? ''}`
    const j = prve.get(kluc)
    if (j === undefined) prve.set(kluc, i)
    else out.set(i, j)
  })
  return out
}

/** „Strop je už v 2. veličine – keď platia obe, v zákazke sa ráta dvakrát.“ (`prva` = index skoršieho člena) */
export function vetaRovnakejVeliciny(c: Pick<ClenPlochy, 'velicina'>, prva: number): string {
  return `${nazovVeliciny(c.velicina)} je už v ${prva + 1}. veličine – keď platia obe, v zákazke sa ráta dvakrát.`
}
