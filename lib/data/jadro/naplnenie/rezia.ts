/**
 * Naplnenie konfigurátora 18 Režijné náklady (docs/KONFIGURATOR-REZIA.md §4): iba definícia (`definicie/rezia.ts`) nad
 * 21 položkami cenníka firmy – 0 nových položiek, 0 cien „príklad“, 0 vlastných prirážok (17,50 × 2 = 35,00).
 */
import { definiciaRezia, KOD_MODULU_18 } from '../definicie/rezia'
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_REZIA: NaplnenieModulu = {
  kod: KOD_MODULU_18,
  definicia: (k) => definiciaRezia(k),
}
