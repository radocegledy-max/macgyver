/**
 * Desatinná aritmetika enginu (decimal.js).
 *
 * - Vlastná kópia konštruktora (`Decimal.clone`), globálne nastavenie decimal.js sa nemení.
 * - Presnosť 60 platných číslic (ako referenčný skript `docs/analyza/skripty/over_excel.py`): sčítanie a násobenie
 *   desatinných vstupov sú pri tejto presnosti presné, zaokrúhľuje sa iba podiel (delenie) na 60. platnej číslici.
 * - Zaokrúhľovanie súm: výhradne ROUND_HALF_UP na 2 desatinné miesta (`naCenty`).
 */
import Decimal from 'decimal.js'

import type { Cislo, Suma } from './typy'

export const D = Decimal.clone({ precision: 60, rounding: Decimal.ROUND_HALF_UP, toExpNeg: -100, toExpPos: 100 })

export type Desatinne = Decimal

export const NULA = new D(0)
export const JEDNA = new D(1)
export const STO = new D(100)

/** Vstup formátovacích a pomocných funkcií: reťazec s bodkou alebo `Decimal` (aj z inej kópie decimal.js). */
export type CisloVstup = Cislo | Decimal

/** Reťazec → Decimal. Neplatné alebo nekonečné číslo je chyba v dátach (dáta validuje Zod v `lib/operacie`). */
export function d(x: CisloVstup): Decimal {
  const v = new D(x)
  if (!v.isFinite()) throw new Error(`Neplatné číslo: „${String(x)}“`)
  return v
}

/** null zostane null, inak Decimal. */
export function dn(x: Cislo | null): Decimal | null {
  return x === null ? null : d(x)
}

/** Decimal → reťazec s bodkou bez exponentu a bez záporného nuly („-0“ → „0“). */
export function cislo(x: Decimal): Cislo {
  return x.isZero() ? '0' : x.toFixed()
}

export function cisloN(x: Decimal | null): Cislo | null {
  return x === null ? null : cislo(x)
}

/** Zaokrúhlenie na centy (ROUND_HALF_UP) → Decimal. */
export function zaokruhli(x: Decimal): Decimal {
  return x.toDecimalPlaces(2, D.ROUND_HALF_UP)
}

/** Zaokrúhlenie na centy → reťazec s 2 desatinnými miestami („7411.32“, „0.00“). */
export function centy(x: Decimal): Cislo {
  const z = zaokruhli(x)
  return z.isZero() ? '0.00' : z.toFixed(2)
}

export function suma(x: Decimal): Suma {
  return { presne: cislo(x), zaokruhlene: centy(x) }
}

/** Podiel a / b; pri nulovom menovateli null (prirážka pri nulovom náklade, marža pri nulovom predaji – R5). */
export function podiel(a: Decimal, b: Decimal): Cislo | null {
  return b.isZero() ? null : cislo(a.div(b))
}
