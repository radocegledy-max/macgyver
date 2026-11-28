/**
 * Register naplnení konfigurátorov 06 – 18 (docs/KOLO-K17.md K5, U25): jeden riadok na modul. Riadky sú pripravené
 * pre všetkých 13 modulov – definičný balík **mení iba svoj súbor** `./<modul>.ts` (nahradí `null` objektom
 * naplnenia), register ani spoločné súbory nie. Poradie riadkov nerozhoduje: pomocník (`pomocnik.ts`) plní moduly
 * v poradí čísel a krížové odkazy overuje dvojprechodom (každý modul vidí definície všetkých ostatných).
 *
 * Vzor súboru modulu (`./okna.ts`):
 *
 * ```ts
 * import { definiciaOkna, KOD_MODULU_07, NOVE_POLOZKY_07 } from '../definicie/okna'
 * import type { NaplnenieModulu } from './typy'
 *
 * export const NAPLNENIE_OKNA: NaplnenieModulu = {
 *   kod: KOD_MODULU_07,                       // 'okna'
 *   definicia: (k) => definiciaOkna(k),       // k.kat('Montáž a demontáž okna') – aj nové položky
 *   novePolozky: NOVE_POLOZKY_07,             // [{ nazov, mj: 'ks', sekcia: 'Materiál a montáž', cena: { druh: 'priklad', nakup: '520', predaj: '592.8' }, udaje: { popis: '…' } }]
 *   priklady: {},                             // existujúce bez ceny: { 'Revízne dvierka': { nakup: '30', predaj: '36' } }
 *   znackySablon: {},                         // { 'Spálňa': ['spalna'] }
 * }
 * ```
 */
import { NAPLNENIE_CALUNENIE } from './calunenie'
import { NAPLNENIE_DREZ } from './drez'
import { NAPLNENIE_DVERE } from './dvere'
import { NAPLNENIE_ELEKTROSPOTREBICE } from './elektrospotrebice'
import { NAPLNENIE_KAMENARSTVO } from './kamenarstvo'
import { NAPLNENIE_KLIMATIZACIE } from './klimatizacie'
import { NAPLNENIE_KOVOVYROBA } from './kovovyroba'
import { NAPLNENIE_MOBILIAR } from './mobiliar'
import { NAPLNENIE_OKNA } from './okna'
import { NAPLNENIE_REZIA } from './rezia'
import { NAPLNENIE_SANITA } from './sanita'
import { NAPLNENIE_SVIETIDLA } from './svietidla'
import { NAPLNENIE_VSTAVANY_NABYTOK } from './vstavany-nabytok'
import type { NaplnenieModulu } from './typy'

/** Riadky registra (`null` = modul zatiaľ bez naplnenia). */
const RIADKY: readonly (NaplnenieModulu | null)[] = [
  NAPLNENIE_KAMENARSTVO, // 06 · D4
  NAPLNENIE_OKNA, // 07 · D2
  NAPLNENIE_KOVOVYROBA, // 08 · D4
  NAPLNENIE_SANITA, // 09 · D1
  NAPLNENIE_SVIETIDLA, // 10 · D3
  NAPLNENIE_DVERE, // 11 · D2
  NAPLNENIE_DREZ, // 12 · D3
  NAPLNENIE_VSTAVANY_NABYTOK, // 13 · D4
  NAPLNENIE_ELEKTROSPOTREBICE, // 14 · D3
  NAPLNENIE_CALUNENIE, // 15 · D4
  NAPLNENIE_MOBILIAR, // 16 · D4
  NAPLNENIE_KLIMATIZACIE, // 17 · D2
  NAPLNENIE_REZIA, // 18 · D3
]

/** Naplnenia konfigurátorov 06 – 18, ktoré už sú (volá ich `naplnSpravu` po 01 – 05). */
export const REGISTER_NAPLNENI: readonly NaplnenieModulu[] = RIADKY.filter((n): n is NaplnenieModulu => n !== null)
