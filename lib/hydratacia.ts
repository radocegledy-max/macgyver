/**
 * Znak dokončenej hydratácie: atribút na <html>, ktorý nastaví efekt ThemeProvider (najvyšší klientsky
 * komponent – jeho efekt beží až po efektoch všetkých komponentov pod ním, teda keď už počúvajú skratky
 * ako Ctrl K, číslice a Esc). E2E testy naň čakajú pred prvým stlačením klávesu alebo klikom
 * (e2e/priprava/hydratacia.ts), aby nič neposlali do ešte „mŕtvej“ stránky zo servera.
 *
 * Obsah stránky za hranicou `loading.tsx`, ktorý server dostreamoval, React odhalí až na najbližší snímok prehliadača –
 * pri veľkých dátach rámu aj po hydratácii rámu. Kým nie je odhalený, vidno kostru načítania a klik do nej React
 * zahodí; znak sa preto nastaví, až keď v DOM nie je žiadna neodhalená hranica (`NEODHALENE_HRANICE`, kolo k21 T).
 */
export const ATRIBUT_HYDRATACIE = 'data-hydratovane'

/**
 * Hranice, ktoré server dostreamoval a React ich ešte neodhalil: zástupca hranice `<template id="B:…">` a skrytý obsah
 * `<div hidden id="S:…">` (značky streamu React DOM). Po odhalení v DOM nie sú.
 */
export const NEODHALENE_HRANICE = 'template[id^="B:"], div[hidden][id^="S:"]'
