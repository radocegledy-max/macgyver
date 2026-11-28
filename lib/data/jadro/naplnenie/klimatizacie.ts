/**
 * Naplnenie konfigurátora 17 Klimatizácie (docs/KONFIGURATOR-KLIMATIZACIE.md §4): definícia revízia 1 nad cenníkom
 * firmy, 5 nových súprav s cenou „príklad“, ceny „príklad“ šiestim montážnym prácam bez akéhokoľvek záznamu ceny
 * (K4) a značka `spalna` šablóne „Spálňa“ (K3 – iba pridať, miestnosti zákaziek sa nemenia). Vlastná prirážka
 * netreba nikomu (všetky ceny = nákup × 1,1 – prirážka modulu), spoločný pomocník ju preto nedopočíta.
 */
import { definiciaKlimatizacie, KOD_MODULU_17, NOVE_POLOZKY_17, PRIKLADY_17, ZNACKA_SPALNA } from '../definicie/klimatizacie'
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_KLIMATIZACIE: NaplnenieModulu = {
  kod: KOD_MODULU_17,
  definicia: (k) => definiciaKlimatizacie(k),
  novePolozky: NOVE_POLOZKY_17,
  priklady: PRIKLADY_17,
  znackySablon: { Spálňa: [ZNACKA_SPALNA] },
}
