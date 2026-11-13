/**
 * Firma a ponuka, AI (Správa): texty obrazoviek bez Reactu a servera – chýbajúce údaje firmy slovami a stav
 * pripojenia AI (testuje ich texty.test.ts).
 */
import type { StavAiNastaveni } from '@/lib/data/nastavenia'
import { ZASTUPNE } from '@/lib/klient/zobrazenie'
import type { NastaveniaAplikacie } from '@/lib/nastavenia/vstupy'
import type { TextyPonuky } from '@/lib/sprava/typy'

/** Čerstvé nastavenia aj texty zo servera (Firma a ponuka po konflikte súbežnej úpravy – „Načítať znova“). */
export type Obnovenie = { ok: true; nastavenia: NastaveniaAplikacie; texty: TextyPonuky } | { ok: false; sprava: string }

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

/** Tiché upozornenie hore na Firma a ponuka: „logo, IČO a DIČ“; všetko vyplnené = null. */
export function textChybajucichUdajov(chybaju: readonly string[]): string | null {
  return chybaju.length === 0 ? null : vymenuj(nazvyChybajucich(chybaju))
}

/** Stav kľúča Claude API slovami (hodnota kľúča sa nikdy nezobrazí – iba či je nastavený). */
export const TEXT_PRIPOJENIA: Readonly<Record<StavAiNastaveni['pripojenie'], string>> = {
  claude: 'nastavený',
  mock: 'testovacie odpovede (bez Claude API)',
  ziadny: 'nenastavený',
}
