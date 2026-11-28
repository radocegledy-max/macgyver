/**
 * Naplnenie konfigurátora 06 Kamenárstvo (docs/KONFIGURATOR-VYROBKY.md §9) – riadok registra naplnení (`register.ts`):
 * definícia revízia 1 nad cenníkom firmy a 5 nových položiek s cenou „príklad“ (dosky a parapet za bm, dva výrezy).
 * Položka firmy sedí s prirážkou modulu – vlastná prirážka nevznikne. Existujúce ceny, položky, názvy, MJ ani
 * nastavenia modulu sa nemenia (spoločný pomocník `pomocnik.ts`).
 */
import { definiciaKamenarstvo, KOD_MODULU_06, NOVE_POLOZKY_06 } from '../definicie/kamenarstvo'
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_KAMENARSTVO: NaplnenieModulu = {
  kod: KOD_MODULU_06,
  definicia: (k) => definiciaKamenarstvo(k),
  novePolozky: NOVE_POLOZKY_06,
}
