/**
 * DOČASNÉ formátovanie súm pre shell, kým vetva `engine` nedodá lib/kalkulacia/format.
 * Všetky komponenty shellu formátujú iba cez tento súbor – náhrada je jeden riadok:
 *
 *   export { eur } from '@/lib/kalkulacia/format'
 *
 * Pravidlá (rozbor §5.1): sk-SK, 2 desatinné miesta, oddeľovač tisícov z ICU (U+00A0),
 * pred „€“ pevná medzera U+00A0.
 */
import { NBSP } from '@/lib/text'

const NF2 = new Intl.NumberFormat('sk-SK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/**
 * Suma v eurách: „66 131,21 €“. Vstup je desatinný reťazec s bodkou (cez hranicu server ↔ klient)
 * alebo číslo (medzihodnoty pri pretáčaní).
 */
export function eur(hodnota: string | number): string {
  return `${NF2.format(Number(hodnota))}${NBSP}€`
}
