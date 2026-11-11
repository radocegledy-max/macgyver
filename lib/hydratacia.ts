/**
 * Znak dokončenej hydratácie: atribút na <html>, ktorý nastaví efekt ThemeProvider (najvyšší klientsky
 * komponent – jeho efekt beží až po efektoch všetkých komponentov pod ním, teda keď už počúvajú skratky
 * ako Ctrl K, číslice a Esc). E2E testy naň čakajú pred prvým stlačením klávesu alebo klikom
 * (e2e/priprava/hydratacia.ts), aby nič neposlali do ešte „mŕtvej“ stránky zo servera.
 */
export const ATRIBUT_HYDRATACIE = 'data-hydratovane'
