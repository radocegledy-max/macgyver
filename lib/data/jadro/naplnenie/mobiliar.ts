/**
 * Naplnenie konfigurátora 16 Mobiliár (docs/KONFIGURATOR-VYROBKY.md §9) – riadok registra naplnení (`register.ts`):
 * definícia revízia 1 nad cenníkom firmy, bez nových položiek (príklad ceny pri kúpenom nábytku by zavádzal – §13.2
 * bod 5). Stoličky (226,50 → 333 €), koľajnice (62,90 → 75,48 €) a tapety (78,20 → 92 €) dostanú vlastnú prirážku
 * podľa predaja firmy; sedačka má cenníkovú cenu s rabatom a ostáva tak. Existujúce ceny, položky, názvy, MJ ani
 * nastavenia modulu sa nemenia (spoločný pomocník `pomocnik.ts`).
 */
import { definiciaMobiliar, KOD_MODULU_16 } from '../definicie/mobiliar'
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_MOBILIAR: NaplnenieModulu = {
  kod: KOD_MODULU_16,
  definicia: (k) => definiciaMobiliar(k),
}
