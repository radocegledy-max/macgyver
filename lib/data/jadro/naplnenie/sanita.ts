/**
 * Naplnenie konfigurátora 09 Batérie / sanita / obklad / dlažba / radiátory (docs/KONFIGURATOR-SANITA.md §4) – riadok
 * registra (`register.ts`). Spoločný pomocník (`pomocnik.ts`) pri nasadení založí 11 nových položiek cenníka (4 obnovené
 * s cenou firmy z Excelu vzoru – §4.1, 7 nových typov s cenou „príklad“ – §4.2), dá cenu „príklad“ dvom položkám firmy
 * bez ceny (§4.3), dopočíta vlastné prirážky položkám s vlastnou cenou (§4.4 – definícia má `predajZCennika`) a založí
 * revíziu 1. Šablóny miestností sa nemenia (značky `kupelna`, `wc`, `mokra` už majú). Existujúce ceny, položky
 * („Obklad“ a „Súprava kotviaca“ ostávajú aktívne), názvy, MJ ani nastavenie modulu sa neprepíšu.
 */
import { definiciaSanita, KOD_MODULU_09, NOVE_POLOZKY_09, PRIKLADY_09 } from '../definicie/sanita'
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_SANITA: NaplnenieModulu = {
  kod: KOD_MODULU_09,
  definicia: (k) => definiciaSanita(k),
  novePolozky: NOVE_POLOZKY_09,
  priklady: PRIKLADY_09,
}
