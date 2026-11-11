/**
 * Validácia operácií Zod schémami so slovenskými hláškami (bez zásahu do globálneho nastavenia Zod).
 */
import type { z } from '@/lib/zod'

import { operaciaSchema, TYPY_OPERACII } from './schemy'
import type { Operacia } from './typy'

type Problem = z.core.$ZodRawIssue

function typHodnoty(x: unknown): string {
  if (x === null) return 'null'
  if (Array.isArray(x)) return 'zoznam'
  switch (typeof x) {
    case 'string':
      return 'text'
    case 'number':
      return 'číslo'
    case 'boolean':
      return 'áno/nie'
    case 'object':
      return 'objekt'
    default:
      return typeof x
  }
}

const OCAKAVANE: Record<string, string> = {
  string: 'text',
  number: 'číslo',
  boolean: 'áno/nie (true/false)',
  object: 'objekt',
  array: 'zoznam',
  record: 'objekt',
}

/** Mapa chýb Zod → slovenská veta bez cesty (cestu pridá `textChyby`). */
export function mapaChyb(problem: Problem): string {
  switch (problem.code) {
    case 'invalid_type':
      if (problem.input === undefined) return 'Chýba povinné pole.'
      return `Očakáva sa ${OCAKAVANE[problem.expected] ?? problem.expected}, prišlo ${typHodnoty(problem.input)}.`
    case 'unrecognized_keys':
      return `Neznáme pole: ${problem.keys.map((k) => `„${k}“`).join(', ')}.`
    case 'invalid_value':
      return `Neplatná hodnota, povolené: ${problem.values.map((v) => `„${String(v)}“`).join(', ')}.`
    case 'invalid_union':
      return `Neznámy typ operácie. Povolené typy: ${TYPY_OPERACII.join(', ')}.`
    case 'too_big':
      return `Hodnota je príliš veľká (najviac ${String(problem.maximum)}).`
    case 'too_small':
      return `Hodnota je príliš malá (najmenej ${String(problem.minimum)}).`
    default:
      return 'Neplatná hodnota.'
  }
}

/** Zod chyba → jedna slovenská hláška („Pole „zmeny.mnozstvo“: Množstvo smie mať …“; viac problémov oddelených „ “). */
export function textChyby(chyba: z.ZodError): string {
  return chyba.issues
    .map((p) => (p.path.length > 0 ? `Pole „${p.path.join('.')}“: ${p.message}` : p.message))
    .join(' ')
}

export type VysledokOverenia = { ok: true; operacia: Operacia } | { ok: false; dovod: string }

/** Overí jednu operáciu schémou (neznáme polia, typy, čísla, texty). */
export function overOperaciu(operacia: unknown): VysledokOverenia {
  const v = operaciaSchema.safeParse(operacia, { error: mapaChyb, jitless: true })
  return v.success ? { ok: true, operacia: v.data } : { ok: false, dovod: textChyby(v.error) }
}
