/**
 * Po nábehu panela a výsledku príkazu zmaže inline `opacity` a `transform` (ako prototyp, Main:1685, 1699).
 * `utils.cleanInlineStyles` sa tu použiť nedá: vrátil by inline štýly spred animácie, teda skrytý stav z `utils.set`.
 */
export function vycisti(prvok: HTMLElement | SVGElement): void {
  prvok.style.opacity = ''
  prvok.style.transform = ''
}
