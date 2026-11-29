/**
 * Značky miestností ľudsky (kolo k20 C7) – iba zobrazenie, uložené značky sa nemenia. Značka je slovo bez diakritiky
 * („mokra“, „kupelna“, „pod-strechou“); v rozhraní sa ukáže:
 *
 * 1. názvom miestnosti šablóny, z ktorej značka vznikla (značka = názov bez diakritiky – „kupelna“ → „kúpeľňa“,
 *    „wc“ → „WC“) – slovo firmy má prednosť;
 * 2. slovom zo slovníka značiek, ktoré používajú konfigurátory („mokra“ → „mokrá miestnosť“, „vonkajsia“ → „vonkajšia“);
 * 3. inak sama značka s medzerami namiesto pomlčiek („pod-strechou“ → „pod strechou“).
 */
import { jeKodZNazvu, znackaZTextu } from '@/lib/sprava/vstupy-miestnosti'

/** Slová značiek miestností, ktoré používajú definície konfigurátorov (výber miestností, miesto kusu). */
const SLOVA_ZNACIEK: Readonly<Record<string, string>> = {
  mokra: 'mokrá miestnosť',
  vonkajsia: 'vonkajšia',
  izba: 'izba',
  kuchyna: 'kuchyňa',
  kupelna: 'kúpeľňa',
  obyvacka: 'obývačka',
  spalna: 'spálňa',
  chodba: 'chodba',
  wc: 'WC',
}

/** Názov miestnosti ako slovo vo vete: malým začiatočným písmenom, skratka veľkými ostáva („WC“). */
function slovoZNazvu(nazov: string): string {
  const n = nazov.trim()
  return n.length > 1 && n === n.toLocaleUpperCase('sk') ? n : n.charAt(0).toLocaleLowerCase('sk') + n.slice(1)
}

/** Značka miestnosti ľudsky („mokra“ → „mokrá miestnosť“); `sablona` = miestnosti šablóny s názvom. */
export function nazovZnacky(znacka: string, sablona: readonly { nazov: string }[] = []): string {
  const zoSablony = sablona.find((s) => s.nazov.trim() !== '' && znackaZTextu(s.nazov) === znacka)
  if (zoSablony) return slovoZNazvu(zoSablony.nazov)
  return SLOVA_ZNACIEK[znacka] ?? znacka.replace(/-+/g, ' ')
}

/** Tvar kódu, ktorý Správa vytvára z názvu (malé písmená bez diakritiky, slová spojené „-“) – „pracovna-2“, nie „1.01“. */
const TVAR_KODU_Z_NAZVU = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

/**
 * Kód šablóny je technický a v zozname ani v Histórii sa neukazuje: názov bez diakritiky („obyvacka“ = Obývačka, aj
 * s príponou „pracovna-2“ pri rovnakom názve) alebo kód v tom tvare po premenovaní šablóny („pracovna“ pri
 * „Kancelária“) – kód sa od kola k21 (B8) nedá zmeniť ani vidieť vo formulári. Číslo miestnosti („9.98 Komora“) a kód
 * bez názvu ostávajú.
 */
export function kodZNazvu(m: { kod: string; nazov: string }): boolean {
  return m.nazov.trim() !== '' && (jeKodZNazvu(m.kod, m.nazov) || TVAR_KODU_Z_NAZVU.test(m.kod.trim()))
}
