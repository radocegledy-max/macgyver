/**
 * Naplnenie konfigurátora 13 Vstavaný nábytok (docs/KONFIGURATOR-VYROBKY.md §9) – riadok registra naplnení
 * (`register.ts`): definícia revízia 1 nad cenníkom firmy a 5 nových položiek s cenou „príklad“ za bm (dolné a horné
 * skrinky, laminovaná pracovná doska, vstavaná skriňa, nízka skrinka). Paušál „Montáž, vynáška a doprava“ (2 350 →
 * 2 350 €) dostane vlastnú prirážku 0; šesť položiek Blanco bez ceny ostáva nedotknutých (definícia ich nepoužije).
 * Existujúce ceny, položky, názvy, MJ ani nastavenia modulu sa nemenia (spoločný pomocník `pomocnik.ts`).
 */
import { definiciaVstavanyNabytok, KOD_MODULU_13, NOVE_POLOZKY_13 } from '../definicie/vstavany-nabytok'
import type { NaplnenieModulu } from './typy'

export const NAPLNENIE_VSTAVANY_NABYTOK: NaplnenieModulu = {
  kod: KOD_MODULU_13,
  definicia: (k) => definiciaVstavanyNabytok(k),
  novePolozky: NOVE_POLOZKY_13,
}
