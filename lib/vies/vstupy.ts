/**
 * Polia IČ DPH, DIČ, IČO a uloženého výsledku VIES vo formulároch (kolo k9) – Zod z `@/lib/zod`, bez servera
 * (rovnaké hlášky vo formulári aj v server action). Použité pri firme, dodávateľovi aj klientovi zákazky.
 */
import { z } from '@/lib/zod'
import { textIcDph } from './normalizuj'

const bezMedzier = (x: string) => x.replace(/[\s ]+/g, '')

/** IČO 6–8 číslic (prázdne = nevyplnené); medzery sa odstránia. */
export const icoSchema = z
  .string()
  .transform(bezMedzier)
  .refine((x) => x === '' || /^\d{6,8}$/.test(x), { error: 'IČO má 6 až 8 číslic, napríklad 12345678.' })

/** DIČ 10 číslic (prázdne = nevyplnené); medzery sa odstránia. */
export const dicSchema = z
  .string()
  .transform(bezMedzier)
  .refine((x) => x === '' || /^\d{10}$/.test(x), { error: 'DIČ má 10 číslic, napríklad 2012345678.' })

/**
 * IČ DPH s kódom krajiny (prázdne = nevyplnené): bez medzier a oddeľovačov, veľké písmená, iba 10 číslic = SK,
 * GR → EL (`textIcDph`). Presný tvar podľa krajiny kontroluje až „Overiť vo VIES“ – uloženie ho neblokuje.
 */
export const icDphSchema = z
  .string()
  .max(40, { error: 'IČ DPH je príliš dlhé.' })
  .transform(textIcDph)
  .refine((x) => x === '' || /^[A-Z]{2}[0-9A-Z+*]{2,13}$/.test(x), { error: 'IČ DPH zadajte s kódom krajiny, napríklad SK2012345678.' })

/** Uložený výsledok VIES (posiela ho formulár s výsledkom z „Overiť vo VIES“); null = bez overenia. */
export const viesSchema = z.strictObject({
  stav: z.enum(['platne', 'neplatne']),
  icDph: z.string().max(40),
  kedy: z.iso.datetime({ offset: true }),
  nazov: z.string().max(500),
  adresa: z.string().max(1000),
})

/**
 * Výsledok VIES k uloženiu so záznamom: platí iba pre to isté IČ DPH (po normalizácii) – inak (zmenené číslo, prázdne
 * IČ DPH) sa neuloží. `undefined` = formulár výsledok neposlal (ostane uložený, ak sa IČ DPH nemení).
 */
export function viesPreIcDph<T extends { icDph: string } | null | undefined>(vies: T, icDph: string): T | null {
  if (vies === undefined) return vies
  if (vies === null) return null
  return vies.icDph === textIcDph(icDph) && icDph !== '' ? vies : null
}
