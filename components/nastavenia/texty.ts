/**
 * Správa · AI: texty obrazovky bez Reactu a servera – stav pripojenia AI (testuje ich texty.test.ts). Chýbajúce údaje
 * firmy slovami sú od kola k9 pri firmách (`components/sprava/firmy/texty.ts`).
 */
import type { StavAiNastaveni } from '@/lib/data/nastavenia'

/** Stav kľúča Claude API slovami (hodnota kľúča sa nikdy nezobrazí – iba či je nastavený). */
export const TEXT_PRIPOJENIA: Readonly<Record<StavAiNastaveni['pripojenie'], string>> = {
  claude: 'nastavený',
  mock: 'testovacie odpovede (bez Claude API)',
  ziadny: 'nenastavený',
}
