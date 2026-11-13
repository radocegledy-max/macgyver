/**
 * Rozloženie pásu zostáv (čisté funkcie pre komponent `PasZostav`): od @tab sa karty zalamujú do riadkov – najmenšia
 * šírka karty je `basis-56` (14rem = 224 px) a medzera `gap-2` (8 px), takže do riadku šírky W sa zmestí
 * ⌊(W + 8) / 232⌋ kariet (aspoň jedna). Zbalený pás ukazuje prvé dva riadky.
 */

/** Najmenšia šírka karty zostavy v riadkoch (px). */
export const SIRKA_KARTY_PX = 224
/** Medzera medzi kartami (px). */
export const MEDZERA_KARIET_PX = 8

/** Počet kariet v dvoch riadkoch pásu pri šírke zoznamu `sirka` (px). */
export function kartyVDvochRiadkoch(sirka: number): number {
  return 2 * Math.max(1, Math.floor((sirka + MEDZERA_KARIET_PX) / (SIRKA_KARTY_PX + MEDZERA_KARIET_PX)))
}

/** Veta pri nadpise pásu: v prázdnom konfigurátore výzva začať zostavou; inak čo spraví klik (a že zostavy kroku sú prvé). */
export function vetaPasu(prazdny: boolean, vKroku: number, ostatne: number): string {
  if (prazdny) return 'Hotové sady položiek. Začnite hotovou zostavou alebo vyberajte položky jednotlivo.'
  return vKroku > 0 && ostatne > 0
    ? 'Hotové sady položiek – najprv tie pre tento krok. Klikom uvidíte, čo obsahujú, a vyberiete, čo pridať.'
    : 'Hotové sady položiek – klikom uvidíte, čo obsahujú, a vyberiete, čo pridať.'
}
