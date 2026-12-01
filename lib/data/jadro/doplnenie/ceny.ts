/**
 * Popis ceny zadávateľa v cenníku (kolo k25, docs/KOLO-K25.md R1, R9): cenníková cena zadávateľa je s DPH – v cenníku sa
 * uloží bez DPH (`cenaBezDph` z lib/kalkulacia/dph-cennika.ts, sadzba z Nastavení) s popisom zdroja.
 */
import type { Cislo } from '@/lib/kalkulacia'
import { fcislo } from '@/lib/kalkulacia/format'

/** Popis zdroja ceny zadávateľa v cenníku (pripomienky z 1. 12. 2026). */
export function popisCenyZadavatela(sDph: Cislo): string {
  return `Cenník zadávateľa ${fcislo(sDph, 2, 4)} € s DPH (pripomienky 1. 12. 2026)`
}
