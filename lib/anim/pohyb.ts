/**
 * Obmedzený pohyb (`prefers-reduced-motion: reduce`).
 *
 * Prototyp nastavenie číta iba raz pri pripojení (Main:1057); aplikácia reaguje aj na zmenu za behu
 * (rozbor §6.4). Pri obmedzenom pohybe sa nespustí žiadna animácia ani 3D a stav sa prepne okamžite.
 */
import { useSyncExternalStore } from 'react'

export const DOTAZ_OBMEDZENY_POHYB = '(prefers-reduced-motion: reduce)'

/** Aktuálne nastavenie systému. Na serveri (bez `window`) vždy false. */
export function jeObmedzenyPohyb(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(DOTAZ_OBMEDZENY_POHYB).matches
    : false
}

/** Odber zmien nastavenia; vráti funkciu na zrušenie odberu. */
export function odoberajObmedzenyPohyb(zmena: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const dotaz = window.matchMedia(DOTAZ_OBMEDZENY_POHYB)
  dotaz.addEventListener('change', zmena)
  return () => dotaz.removeEventListener('change', zmena)
}

/**
 * Hook: true pri obmedzenom pohybe, prekreslí komponent pri zmene nastavenia.
 * Počas SSR a hydratácie je false; v efektoch preto vždy kontroluj aj `jeObmedzenyPohyb()`.
 */
export function useObmedzenyPohyb(): boolean {
  return useSyncExternalStore(odoberajObmedzenyPohyb, jeObmedzenyPohyb, () => false)
}
