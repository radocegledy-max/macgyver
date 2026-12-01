/**
 * Marža z prirážky (kolo k25, R2).
 *
 * Aplikácia ráta prirážku na nákup: predaj = nákup × (1 + prirážka). Kto rozmýšľa v marži (podiel zisku z predaja),
 * vidí pri prirážke aj maržu: marža = prirážka ÷ (1 + prirážka). Prirážka 25 % = marža 20 %, 10 % = 9,09 %.
 * Opačný smer (zadanie marže): prirážka = marža ÷ (1 − marža); marža 100 % a viac prirážku nemá (null).
 */
import { cislo, d, JEDNA } from './desatinne'
import type { CisloVstup } from './desatinne'
import type { Cislo } from './typy'

/** Marža z predaja pri danej prirážke na nákup; pri prirážke −100 % (predaj 0) null. */
export function marzaZPrirazky(prirazka: CisloVstup): Cislo | null {
  const p = d(prirazka)
  const menovatel = JEDNA.plus(p)
  return menovatel.isZero() ? null : cislo(p.div(menovatel))
}

/** Prirážka na nákup, ktorá dá danú maržu z predaja; pri marži 100 % a viac null. */
export function prirazkaZMarze(marza: CisloVstup): Cislo | null {
  const m = d(marza)
  const menovatel = JEDNA.minus(m)
  return menovatel.lte(0) ? null : cislo(m.div(menovatel))
}
