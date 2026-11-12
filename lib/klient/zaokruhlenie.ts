/**
 * Rozpočítanie zaokrúhlenej sumy na zobrazené riadky (metóda najväčších zvyškov).
 *
 * Engine nezaokrúhľuje riadky, zaokrúhľuje až súčet (ANALYZA §3). Doklad pre klienta však ukazuje riadky na centy –
 * keby sa každý zaokrúhlil zvlášť, ich súčet by sa mohol od súčtu z enginu líšiť o cent. Preto sa každý riadok
 * zaokrúhli nadol a chýbajúce centy dostanú riadky s najväčším zvyškom (pri zhode skorší riadok). Ak súčet
 * samostatne zaokrúhlených riadkov s cieľom sedí (bežný prípad), výsledok je rovnaký ako ROUND_HALF_UP.
 */
import type { Cislo } from '@/lib/kalkulacia'
import { centy, d, D, NULA, type Desatinne } from '@/lib/kalkulacia/desatinne'

/**
 * Rozpočíta `ciel` (suma na centy) na hodnoty `presne` (nezaokrúhlené riadky) tak, aby súčet výsledkov bol presne
 * `ciel`. Cieľ musí byť zaokrúhlený súčet hodnôt – inak (chyba v dátach) sa riadky zaokrúhlia samostatne.
 */
export function rozpocitajCenty(presne: readonly Cislo[], ciel: Cislo): Cislo[] {
  const sto = new D(100)
  const hodnoty = presne.map((x) => d(x).times(sto))
  const dole = hodnoty.map((x) => x.floor())
  const zvysky = hodnoty.map((x, i) => x.minus(dole[i] as Desatinne))
  const chyba = d(ciel).times(sto).minus(dole.reduce((s, x) => s.plus(x), NULA))
  const k = chyba.toNumber()
  if (!chyba.isInteger() || k < 0 || k > presne.length) return presne.map((x) => centy(d(x)))
  const poradie = zvysky
    .map((z, i) => ({ z, i }))
    .sort((a, b) => b.z.comparedTo(a.z) || a.i - b.i)
    .slice(0, k)
    .map((x) => x.i)
  const navysit = new Set(poradie)
  return dole.map((x, i) => centy((navysit.has(i) ? x.plus(1) : x).div(sto)))
}
