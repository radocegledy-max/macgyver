/**
 * Naplnenie konfigurátora 11 Dvere (docs/KONFIGURATOR-OKNA-DVERE.md §5): definícia revízia 1 nad cenníkom firmy, 1 nová
 * položka s cenou „príklad“ (kľučka k otočným dverám). Vlastnú prirážku dopočíta spoločný pomocník z predaja (7 položiek
 * firmy – vstupné dvere, zárubne, kľučka, vložka, prah, doprava; púzdro má cenníkovú cenu a nedostane ju); zhody počtov
 * s osadením v 01, ktoré s aktívnou definíciou 01 nesedia, vynechá `vynechajZhody`.
 */
import { definiciaDvere, KOD_MODULU_11, NOVE_POLOZKY_11 } from '../definicie/dvere'
import type { NaplnenieModulu } from './typy'
import { vynechajZhody } from './zhody-poctov'

export const NAPLNENIE_DVERE: NaplnenieModulu = {
  kod: KOD_MODULU_11,
  definicia: (k) => definiciaDvere(k),
  novePolozky: NOVE_POLOZKY_11,
  vynechaj: vynechajZhody,
}
