/**
 * Výsledok overenia IČ DPH vo VIES (kolo k9) – spoločné typy servera a obrazoviek.
 *
 * - `platne` / `neplatne` = odpoveď VIES; ukladá sa pri zázname ako {@link ViesJson} (čo VIES vrátil, kedy),
 * - `nedostupne` = služba alebo krajina práve neodpovedá (to **nie je** „neplatné“ a neukladá sa),
 * - `zly-tvar` = číslo nemá tvar IČ DPH, do VIES sa neposlalo (alebo ho VIES odmietol ako INVALID_INPUT),
 * - `limit` = príliš veľa overení za chvíľu (obmedzenie na používateľa).
 */
import type { ViesJson } from '@/lib/db/schema/firma'

export type { ViesJson }

export type VysledokVies =
  | ({ stav: 'platne' } & Omit<ViesJson, 'stav'>)
  | ({ stav: 'neplatne' } & Omit<ViesJson, 'stav'>)
  | { stav: 'nedostupne'; sprava: string }
  | { stav: 'zly-tvar'; sprava: string }
  | { stav: 'limit'; sprava: string }

export const HLASKA_NEDOSTUPNE = 'VIES práve neodpovedá, skúste to o chvíľu.'
export const HLASKA_LIMIT = 'Overili ste veľa čísel za krátky čas. Skúste to o minútu.'

/** Výsledok, ktorý sa ukladá pri zázname (platné / neplatné); ostatné stavy nie. */
export function naUlozenie(v: VysledokVies): ViesJson | null {
  if (v.stav !== 'platne' && v.stav !== 'neplatne') return null
  return { stav: v.stav, icDph: v.icDph, kedy: v.kedy, nazov: v.nazov, adresa: v.adresa }
}
