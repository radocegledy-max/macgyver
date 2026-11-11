/**
 * Drobné textové pomôcky pre UI (bez čísel a mien – tie formátuje lib/kalkulacia/format).
 */

/** Pevná medzera U+00A0 (pred €, %, MJ a medzi číslom a slovom). */
export const NBSP = ' '

/**
 * Normalizácia na hľadanie: malé písmená, bez diakritiky (Main:1402).
 * „Zaokrúhli Okná“ → „zaokruhli okna“.
 */
export function norm(text: string): string {
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

/**
 * Číslo so skloňovaným slovom podľa prototypu (Main:1024): 1 → a, 2–4 → b, inak c.
 * Medzi číslom a slovom je pevná medzera.
 * `sklonuj(4, 'položka', 'položky', 'položiek')` → „4 položky“.
 */
export function sklonuj(pocet: number, jeden: string, dvaAzStyri: string, viac: string): string {
  const slovo = pocet === 1 ? jeden : pocet >= 2 && pocet <= 4 ? dvaAzStyri : viac
  return `${pocet}${NBSP}${slovo}`
}
