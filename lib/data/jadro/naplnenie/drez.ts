/**
 * Naplnenie konfigurátora 12 Drez, batéria a vybavenie kuchyne (docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md §7): definícia
 * (`definicie/drez.ts`) a 3 nové položky s cenou „príklad“ (nerezový drez, dve batérie). Vlastné prirážky žiadne –
 * všetky tri položky firmy majú predaj presne × 1,2. Odporúčanie zo 13 (kuchynská linka) sa vynechá, keď 13 linku
 * nemá (pomocník ho zapíše do `vynechane`).
 */
import { definiciaDrez, KOD_MODULU_12, NOVE_POLOZKY_12 } from '../definicie/drez'
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_DREZ: NaplnenieModulu = {
  kod: KOD_MODULU_12,
  definicia: (k) => definiciaDrez(k),
  novePolozky: NOVE_POLOZKY_12,
}
