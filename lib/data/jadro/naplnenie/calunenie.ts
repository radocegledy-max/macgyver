/**
 * Naplnenie konfigurátora 15 Čalúnenie (docs/KONFIGURATOR-VYROBKY.md §9) – riadok registra naplnení (`register.ts`):
 * definícia revízia 1 nad cenníkom firmy a 2 nové položky s cenou „príklad“ (nástenný panel za m², lavica za bm).
 * Doprava čalúnnika (0,40 → 0,40 € / km) dostane vlastnú prirážku 0. Existujúce ceny, položky, názvy, MJ ani
 * nastavenia modulu sa nemenia (spoločný pomocník `pomocnik.ts`).
 */
import { definiciaCalunenie, KOD_MODULU_15, NOVE_POLOZKY_15 } from '../definicie/calunenie'
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_CALUNENIE: NaplnenieModulu = {
  kod: KOD_MODULU_15,
  definicia: (k) => definiciaCalunenie(k),
  novePolozky: NOVE_POLOZKY_15,
}
