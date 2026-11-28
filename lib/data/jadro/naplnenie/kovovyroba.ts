/**
 * Naplnenie konfigurátora 08 Kovovýroba (docs/KONFIGURATOR-VYROBKY.md §9) – riadok registra naplnení (`register.ts`):
 * definícia revízia 1 nad cenníkom firmy a nová položka „Zábradlie oceľové na mieru“ s cenou „príklad“ za bm. HÁČIKY
 * (6,60 → 7,59 €) dostanú vlastnú prirážku 0,15 (pomocník ju dopočíta z predaja firmy – definícia má predaj z cenníka).
 * Existujúce ceny, položky, názvy, MJ ani nastavenia modulu sa nemenia (spoločný pomocník `pomocnik.ts`).
 */
import { definiciaKovovyroba, KOD_MODULU_08, NOVE_POLOZKY_08 } from '../definicie/kovovyroba'
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_KOVOVYROBA: NaplnenieModulu = {
  kod: KOD_MODULU_08,
  definicia: (k) => definiciaKovovyroba(k),
  novePolozky: NOVE_POLOZKY_08,
}
