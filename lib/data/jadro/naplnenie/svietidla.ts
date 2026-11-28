/**
 * Naplnenie konfigurátora 10 Svietidlá (docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md §7): definícia (`definicie/svietidla.ts`)
 * a 3 nové položky s cenou „príklad“ (LED pás IP20 a IP65 v metroch, napájací zdroj). Staré „LED pás kúpeľňa / izba“
 * (ks, bez ceny) sa nemenia (K4). Vlastné prirážky 4 položiek firmy (IDEAL LUX 0,4285714286, BRAZOS 0,25, WORKS
 * 0,2497951752, EYE 0,25 – pevné ceny Excelu) dopočíta pomocník sám (`predajZCennika`).
 */
import { definiciaSvietidla, KOD_MODULU_10, NOVE_POLOZKY_10 } from '../definicie/svietidla'
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_SVIETIDLA: NaplnenieModulu = {
  kod: KOD_MODULU_10,
  definicia: (k) => definiciaSvietidla(k),
  novePolozky: NOVE_POLOZKY_10,
}
