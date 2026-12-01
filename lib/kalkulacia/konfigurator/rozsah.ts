/**
 * Rozsah číselného parametra (kolo k25, R5 – docs/KOLO-K25.md): `ParameterCislo.min` / `max` je rozsah pri poli
 * v zákazke („Hrúbka [5] cm · 3 – 8 cm“). Číslo mimo neho sa ráta tak, ako je zadané – nič sa neblokuje; pole ukáže vetu
 * a Kontrola pred odoslaním bod. Parameter bez rozsahu nie je nikdy mimo.
 */
import { d } from '../desatinne'
import type { Cislo } from '../typy'
import type { HodnotyVyskytu } from './podmienky'
import { jeViditelny } from './podmienky'
import type { Dlazdica, Id, ParameterCislo } from './typy'

/** Číslo je mimo rozsahu parametra (pod `min` alebo nad `max`); bez rozsahu nikdy. */
export function mimoRozsahu(p: Pick<ParameterCislo, 'min' | 'max'>, hodnota: Cislo): boolean {
  const x = d(hodnota)
  return (p.min !== undefined && x.lt(d(p.min))) || (p.max !== undefined && x.gt(d(p.max)))
}

/** Číselný parameter výskytu mimo rozsahu (pole, Kontrola, materiál k práci). */
export type CisloMimoRozsahu = { parameter: Id; nazov: string; hodnota: Cislo; jednotka: string; min: Cislo | null; max: Cislo | null }

/** Viditeľné číselné parametre výskytu s rozsahom, ktorých hodnota je mimo neho (v poradí parametrov dlaždice). */
export function cislaMimoRozsahu(dl: Pick<Dlazdica, 'parametre'>, hodnoty: HodnotyVyskytu): CisloMimoRozsahu[] {
  const out: CisloMimoRozsahu[] = []
  for (const p of dl.parametre) {
    if (p.typ !== 'cislo' || (p.min === undefined && p.max === undefined) || !jeViditelny(p, hodnoty)) continue
    const h = hodnoty[p.id]
    if (h?.typ !== 'cislo' || !mimoRozsahu(p, h.hodnota)) continue
    out.push({ parameter: p.id, nazov: p.nazov, hodnota: h.hodnota, jednotka: p.jednotka, min: p.min ?? null, max: p.max ?? null })
  }
  return out
}
