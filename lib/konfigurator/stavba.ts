/** Kód konfigurátora „1 · Stavba – práca“ (ANALYZA R19) – jediný s obsahom mriežky (R41). */
export const KOD_STAVBY = 'stavba-praca'

let poHydratacii = false

/**
 * Aplikácia je už hydratovaná (nastaví ju obchod v layoute po prvom pripojení). Obsah otvorený neskôr (navigácia
 * z rozcestníka, palety…) má nábeh `[data-rise]`; pri priamom načítaní stránky sa nič neanimuje (ako prototyp).
 */
export function jePoHydratacii(): boolean {
  return poHydratacii
}

export function oznacHydrataciu(): void {
  poHydratacii = true
}
