/**
 * Ceny doplnenia k25 bez DB (docs/KOLO-K25.md R1, R9): cenníková cena zadávateľa je s DPH – v cenníku sa uloží bez DPH
 * sadzbou z Nastavení a s popisom zdroja („Cenník zadávateľa 4,10 € s DPH …“).
 */
import type { Cislo } from '@/lib/kalkulacia'
import { cislo, d, D } from '@/lib/kalkulacia/desatinne'
import { fcislo } from '@/lib/kalkulacia/format'

/** Popis zdroja ceny zadávateľa v cenníku (pripomienky z 1. 12. 2026). */
export function popisCenyZadavatela(sDph: Cislo): string {
  return `Cenník zadávateľa ${fcislo(sDph, 2, 4)} € s DPH (pripomienky 1. 12. 2026)`
}

/** Cenníková cena bez DPH z ceny s DPH: r4(cena ÷ (1 + sadzba)) – 4,10 € pri 23 % → 3,3333 €. */
export function bezDph(sDph: Cislo, sadzba: Cislo): Cislo {
  return cislo(d(sDph).div(d(sadzba).plus(1)).toDecimalPlaces(4, D.ROUND_HALF_UP))
}
