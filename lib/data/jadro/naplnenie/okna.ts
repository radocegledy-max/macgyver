/**
 * Naplnenie konfigurátora 07 Okná (docs/KONFIGURATOR-OKNA-DVERE.md §5): definícia revízia 1 nad cenníkom firmy, 5 nových
 * položiek s cenou „príklad“ (2-krídlové, 1-krídlové okno, balkónové dvere, vnútorný parapet, montáž za okno). Vlastnú
 * prirážku dopočíta spoločný pomocník z predaja (okno firmy 3-dielne a nové okná s parapetom – 5 položiek); zhodu počtov
 * s úpravou špaliet v 01, ktorá s aktívnou definíciou 01 nesedí, vynechá `vynechajZhody`.
 */
import { definiciaOkna, KOD_MODULU_07, NOVE_POLOZKY_07 } from '../definicie/okna'
import type { NaplnenieModulu } from './typy'
import { vynechajZhody } from './zhody-poctov'

export const NAPLNENIE_OKNA: NaplnenieModulu = {
  kod: KOD_MODULU_07,
  definicia: (k) => definiciaOkna(k),
  novePolozky: NOVE_POLOZKY_07,
  vynechaj: vynechajZhody,
}
