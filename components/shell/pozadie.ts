/**
 * Modálna vrstva nad stránkou (paleta Ctrl K, panel Správy): kým je otvorená, celý ostatný obsah `body` je `inert` –
 * klávesnica, čítačka ani testy (role `combobox`, `option`) sa doň nedostanú a nepletú si ho s vrstvou. Vrstva sa
 * vykresľuje priamo do `body` (portál) a má atribút `ATRIBUT_VRSTVY`. Pri viacerých vrstvách naraz sa pozadie
 * odblokuje až po zatvorení poslednej; prvky, ktoré `inert` mali už predtým, sa nemenia.
 */
export const ATRIBUT_VRSTVY = 'data-modalna-vrstva'

const ZNACKA = 'data-inert-vrstvou'
let otvorenych = 0

/** Ostatný obsah `body` dostane `inert` (označí sa, aby sa dal vrátiť). */
export function zablokujPozadie(): void {
  otvorenych += 1
  for (const el of document.body.children) {
    if (!(el instanceof HTMLElement) || el.hasAttribute(ATRIBUT_VRSTVY) || el.hasAttribute('inert')) continue
    el.setAttribute('inert', '')
    el.setAttribute(ZNACKA, '')
  }
}

/** Po zatvorení poslednej vrstvy sa `inert` z označených prvkov zruší. */
export function odblokujPozadie(): void {
  otvorenych = Math.max(0, otvorenych - 1)
  if (otvorenych > 0) return
  for (const el of document.querySelectorAll(`[${ZNACKA}]`)) {
    el.removeAttribute('inert')
    el.removeAttribute(ZNACKA)
  }
}
