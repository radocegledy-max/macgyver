/**
 * Správa → Firmy a ponuka (kolo k9): texty obrazoviek bez Reactu a servera – chýbajúce údaje firmy slovami, stav firmy
 * v zozname a v úprave, prečo sa firma nedá odstrániť, veta „Pridať firmu“, platiteľ DPH (testuje ich texty.test.ts).
 */
import type { Firma } from '@/lib/firmy/vstupy'
import { plural } from '@/lib/kalkulacia/format'
import { ZASTUPNE } from '@/lib/klient/zobrazenie'
import type { RozpracovanaZakazka } from '@/lib/sprava/typy'
import { zoznamZakaziek } from '../cennik/formular'

/** Čerstvá firma zo servera (po konflikte súbežnej úpravy – „Načítať znova“). */
export type Obnovenie = { ok: true; firma: Firma } | { ok: false; sprava: string }

/** Zástupný text v PDF → názov údaja slovami (poradie ako vo formulári). */
const NAZVY_UDAJOV: Readonly<Record<string, string>> = {
  [ZASTUPNE.logo]: 'logo',
  [ZASTUPNE.nazovFirmy]: 'názov firmy',
  [ZASTUPNE.adresaFirmy]: 'adresa',
  [ZASTUPNE.ico]: 'IČO',
  [ZASTUPNE.dic]: 'DIČ',
  [ZASTUPNE.icDph]: 'IČ DPH',
}

/** Chýbajúce údaje firmy (`chybajuceUdajeFirmy` – zástupné texty) slovami; neznámy zástupný text ostane, ako je. */
export function nazvyChybajucich(chybaju: readonly string[]): string[] {
  return chybaju.map((z) => NAZVY_UDAJOV[z] ?? z)
}

/** Vymenovanie po slovensky: „logo“, „logo a IČO“, „logo, IČO a DIČ“. */
export function vymenuj(polozky: readonly string[]): string {
  if (polozky.length <= 1) return polozky.join('')
  return `${polozky.slice(0, -1).join(', ')} a ${polozky[polozky.length - 1]}`
}

/** Tiché upozornenie hore pri firme: „logo, IČO a DIČ“; všetko vyplnené = null. */
export function textChybajucichUdajov(chybaju: readonly string[]): string | null {
  return chybaju.length === 0 ? null : vymenuj(nazvyChybajucich(chybaju))
}

/** „12 zákaziek“ (aj archivované). */
export function textZakaziek(pocet: number): string {
  return plural(pocet, 'zákazka', 'zákazky', 'zákaziek')
}

/** „3 firmy“ (pätka zoznamu). */
export function textFiriem(pocet: number): string {
  return plural(pocet, 'firma', 'firmy', 'firiem')
}

export type StavFirmy = 'predvolena' | 'aktivna' | 'neaktivna'

export function stavFirmy(f: Pick<Firma, 'predvolena' | 'aktivna'>): StavFirmy {
  return f.predvolena ? 'predvolena' : f.aktivna ? 'aktivna' : 'neaktivna'
}

/** Štítok stavu v zozname a v úprave. */
export const STITOK_STAVU: Readonly<Record<StavFirmy, string>> = { predvolena: 'predvolená', aktivna: 'aktívna', neaktivna: 'neaktívna' }

/** Veta pri štítku stavu v bloku Stav. */
export const VETA_STAVU: Readonly<Record<StavFirmy, string>> = {
  predvolena: 'Dostane ju každá nová zákazka.',
  aktivna: 'Dá sa vybrať pri zákazke.',
  neaktivna: 'Novým zákazkám sa neponúka. Zákazky, ktoré ju majú, si ju nechajú.',
}

/** Veta pod nadpisom úpravy firmy (viac firiem): „Predvolená firma · 12 zákaziek“. */
export function popisFirmy(f: Pick<Firma, 'predvolena' | 'aktivna' | 'pocetZakaziek'>): string {
  const stav = { predvolena: 'Predvolená firma', aktivna: 'Aktívna firma', neaktivna: 'Neaktívna firma' }[stavFirmy(f)]
  return `${stav} · ${textZakaziek(f.pocetZakaziek)}`
}

/** „v 1 zákazke“, „v 3 zákazkách“ (s pevnou medzerou za číslom). */
function vZakazkach(pocet: number): string {
  return `v ${pocet}\u00a0${pocet === 1 ? 'zákazke' : 'zákazkách'}`
}

/** Ponuky v zákazkách v bloku Stav: „Vystavuje ponuky v 3 zákazkách.“ / „Zatiaľ ju nemá žiadna zákazka.“ */
export function textPouzitia(pocet: number): string {
  return pocet === 0 ? 'Zatiaľ ju nemá žiadna zákazka.' : `Vystavuje ponuky ${vZakazkach(pocet)}.`
}

/**
 * Prečo sa firma nedá odstrániť (tichá veta v bloku Stav); null = dá sa (nepoužitá, nie predvolená ani posledná).
 * Poradie ako stráž v dátovej vrstve (`zmazFirmuDb`).
 */
export function dovodNeodstranenia(f: Pick<Firma, 'predvolena' | 'pocetZakaziek'>, pocetFiriem: number): string | null {
  if (f.predvolena) return 'Predvolená firma sa nedá odstrániť ani deaktivovať. Najprv nastavte ako predvolenú inú firmu.'
  if (pocetFiriem <= 1) return 'Aplikácia musí mať aspoň jednu firmu.'
  if (f.pocetZakaziek > 0) return `Firma vystavuje ponuky ${vZakazkach(f.pocetZakaziek)} – nedá sa odstrániť. Ak ju už nepoužívate, deaktivujte ju.`
  return null
}

/** Veta v dialógu „Nová firma“ – nová firma začína prázdna (kolo k10: nič sa nepreberá z predvolenej firmy). */
export const VETA_NOVEJ_FIRMY = 'Údaje, logo a texty ponuky doplníte v úprave firmy.'

/** Veta pod prepínačom „Platiteľ DPH“ pri firme (kolo k10). */
export function vetaPlatitela(platitelDph: boolean): string {
  return platitelDph
    ? 'Ponuky majú súčty bez DPH, DPH a s DPH podľa sadzby zákazky.'
    : 'Ponuky tejto firmy sú bez DPH. V ponuke je veta „Dodávateľ nie je platiteľ DPH.“'
}

/** Hláška po príchode na úpravu novej firmy (`?nova=pridana|kopia`). */
export const HLASKA_NOVEJ: Readonly<Record<'pridana' | 'kopia', string>> = {
  pridana: 'Firma je pridaná. Doplňte jej údaje a logo.',
  kopia: 'Kópia je vytvorená. Zmeňte názov a údaje, ktorými sa firmy líšia.',
}

/**
 * Oznam po uložení údajov firmy (kolo k24 b-C8): koho sa zmena týka – „Údaje firmy sú uložené. Platí hneď pre
 * 2 rozpracované zákazky: P6b R, Novák v2.“ (zmena údajov v PDF alebo platiteľa DPH); bez nich ako doteraz „… Nové PDF
 * ponuky ich už obsahuje.“
 */
export function textUlozeniaFirmy(zakazky: readonly RozpracovanaZakazka[] | undefined): string {
  if (!zakazky || zakazky.length === 0) return 'Údaje firmy sú uložené. Nové PDF ponuky ich už obsahuje.'
  return `Údaje firmy sú uložené. Platí hneď pre ${plural(zakazky.length, 'rozpracovanú zákazku', 'rozpracované zákazky', 'rozpracovaných zákaziek')}: ${zoznamZakaziek(zakazky)}.`
}

/** Oznam po „Vrátiť“ uloženia údajov firmy (kolo k24 b-C8). */
export const TEXT_VRATENIA_FIRMY = 'Údaje firmy sú vrátené – platia doterajšie.'
