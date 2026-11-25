/**
 * Vlastné číslovanie každej firmy (kolo k10): predpona čísla zákazky a ponuky – úprava zadaného textu, kontrola tvaru,
 * návrh z názvu firmy a tvar čísla. Čisté funkcie bez servera (používa ich formulár, server action aj testy).
 *
 * Číslo zákazky = `PREDPONA-RRRR-NNN` (pri prázdnej predpone `RRRR-NNN`), číslo ponuky = `<číslo zákazky>/<verzia>`.
 * Prideľuje ho trigger `pridel_cislo` v DB (migrácia 0015) – `cisloZakazky` tu iba ukazuje rovnaký tvar.
 */

/** Najdlhšia predpona (stĺpec `firma.predpona_cisla`, CHECK `^[A-Z0-9]{0,6}$`). */
export const MAX_PREDPONA = 6

const TVAR = /^[A-Z0-9]{0,6}$/

/** Bez diakritiky (rozklad NFD a odstránenie diakritických znamienok). */
function bezDiakritiky(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '')
}

/** Zadaná predpona tak, ako sa uloží: bez medzier na okrajoch, bez diakritiky, veľkými písmenami („ab“ → „AB“, „Čs“ → „CS“). */
export function upravPredponu(text: string): string {
  return bezDiakritiky(text.trim()).toUpperCase()
}

/** Hláška pri zlom tvare upravenej predpony; null = tvar je v poriadku (0 – 6 znakov A – Z a 0 – 9). */
export function chybaTvaruPredpony(predpona: string): string | null {
  if (predpona.length > MAX_PREDPONA) return `Predpona môže mať najviac ${MAX_PREDPONA} znakov.`
  if (!TVAR.test(predpona)) return 'Predpona môže mať iba písmená A – Z a číslice, bez medzier a pomlčiek.'
  return null
}

/**
 * Návrh predpony z názvu firmy: začiatočné písmená prvých dvoch slov bez diakritiky („MacGuyver Interiéry s. r. o.“ →
 * „MI“, „Stavby“ → „S“, bez názvu „F“); ak je obsadená, pridá číslicu („MI2“, „MI3“ …). Slová sú súvislé písmená
 * a číslice (bodky, pomlčky a iné znaky ich delia). Obsadené predpony sa porovnávajú bez ohľadu na veľkosť písmen.
 * Rovnaké pravidlo má migrácia 0015 pre firmy, ktoré v čase migrácie už boli.
 */
export function navrhPredpony(nazov: string, obsadene: Iterable<string>): string {
  const slova = bezDiakritiky(nazov)
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .toUpperCase()
    .split(' ')
    .filter(Boolean)
  const zaklad = slova.slice(0, 2).map((s) => s[0]).join('') || 'F'
  const zabrane = new Set([...obsadene].map((p) => p.toUpperCase()))
  if (!zabrane.has(zaklad)) return zaklad
  for (let i = 2; ; i++) {
    const kandidat = `${zaklad}${i}`
    if (!zabrane.has(kandidat)) return kandidat
  }
}

/** Číslo zákazky v rade predpony: „AB-2026-001“, bez predpony „2026-001“ (poradie aspoň trojmiestne, ako trigger). */
export function cisloZakazky(predpona: string, rok: number, poradie: number): string {
  return `${predpona ? `${predpona}-` : ''}${rok}-${String(poradie).padStart(3, '0')}`
}

/**
 * Ukážka pod poľom predpony: číslo prvej ponuky ďalšej zákazky v rade predpony – „AB-2026-001/1“. `posledne` =
 * posledné pridelené poradie radu v roku (rad bez záznamu = 0).
 */
export function dalsieCisloPonuky(predpona: string, rok: number, posledne: number): string {
  return `${cisloZakazky(predpona, rok, posledne + 1)}/1`
}

/** Veta pod poľom predpony: „Ďalšia ponuka dostane číslo AB-2026-001/1.“ */
export function vetaDalsiehoCisla(predpona: string, rok: number, posledne: number): string {
  return `Ďalšia ponuka dostane číslo ${dalsieCisloPonuky(predpona, rok, posledne)}.`
}

/**
 * Číslovanie pre formuláre firmy (Správa → Firmy a ponuka): tento rok v Europe/Bratislava, posledné pridelené poradie
 * podľa predpony (rad bez záznamu = 0) a predpony všetkých firiem (návrh a obsadená predpona).
 */
export type CislovanieFiriem = {
  rok: number
  /** predpona ('' = bez predpony) → posledné pridelené poradie v roku `rok` */
  posledne: Readonly<Record<string, number>>
  firmy: readonly { id: string; nazov: string; predpona: string }[]
}

/** Firma, ktorá už má túto predponu (okrem `okremId`); null = predpona je voľná. */
export function firmaSPredponou(c: CislovanieFiriem, predpona: string, okremId: string | null): { id: string; nazov: string } | null {
  return c.firmy.find((f) => f.predpona === predpona && f.id !== okremId) ?? null
}

/**
 * Hláška pri predpone obsadenej inou firmou – rovnaká ako na serveri (`lib/data/sprava/firmy.ts`). `nazov` = názov
 * firmy na obrazovke (prázdny = „Firma bez názvu“).
 */
export function chybaObsadenejPredpony(predpona: string, nazov: string): string {
  const kto = `firma „${nazov}“`
  return predpona ? `Predponu ${predpona} už má ${kto} – zvoľte inú.` : `Bez predpony je už ${kto} – zadajte predponu.`
}

/** Ukážka pod poľom: veta s číslom ďalšej ponuky v rade predpony (`vetaDalsiehoCisla`) z počítadiel formulára. */
export function ukazkaCisla(c: CislovanieFiriem, predpona: string): string {
  return vetaDalsiehoCisla(predpona, c.rok, c.posledne[predpona] ?? 0)
}
