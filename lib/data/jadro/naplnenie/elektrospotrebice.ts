/**
 * Naplnenie konfigurátora 14 Elektrospotrebiče (docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md §7): definícia
 * (`definicie/elektrospotrebice.ts`) a 3 nové položky s cenou „príklad“ (umývačka 60 cm, mikrovlnka, sušička).
 * Vlastné prirážky 4 položiek firmy (umývačka 45 0,24, odsávač 0,18, indukčný panel 0,2, vynáška 0,1 = Excel) dopočíta
 * pomocník sám (`predajZCennika`).
 */
import { definiciaElektrospotrebice, KOD_MODULU_14, NOVE_POLOZKY_14 } from '../definicie/elektrospotrebice'
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_ELEKTROSPOTREBICE: NaplnenieModulu = {
  kod: KOD_MODULU_14,
  definicia: (k) => definiciaElektrospotrebice(k),
  novePolozky: NOVE_POLOZKY_14,
}
