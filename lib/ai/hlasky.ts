/**
 * Pokojné slovenské vety AI vrstvy (bez serverových závislostí – smie ich použiť aj UI).
 * Stavy, ktoré dizajn nemá (R28, R42), sú tiché riadky `role="status"`.
 */
import type { BezAi } from './typy'

export const HLASKY = {
  bezKluca: 'AI asistent nie je nastavený. Kontroly a výpočty fungujú ďalej bez neho.',
  nedostupne: 'AI asistent je práve nedostupný. Kontroly a výpočty fungujú ďalej, skúste to o chvíľu znova.',
  odmietnute: 'AI asistent túto požiadavku nespracoval. Skúste ju sformulovať inak.',
  vypnuteAplikacia: 'AI asistent je v Nastaveniach vypnutý. Kontroly a výpočty fungujú ďalej.',
  vypnuteZakazka: 'AI asistent je pre túto zákazku vypnutý. Kontroly a výpočty fungujú ďalej.',
  limitTokenov: 'Dnešný limit AI asistenta je vyčerpaný. Kontroly a výpočty fungujú ďalej, AI bude znova k dispozícii zajtra.',
  limitNakladov: 'Dnešný limit nákladov AI asistenta je vyčerpaný. Kontroly a výpočty fungujú ďalej, AI bude znova k dispozícii zajtra.',
  /** ANALYZA R27 – jediný vedome zmenený text dizajnu */
  nerozpoznany: 'Príkaz sa nepodarilo rozpoznať. Skúste napríklad „zaokrúhli predaj na 9 000 €“.',
  pristup: 'Máte prístup len na čítanie – AI návrhy nemôžete vytvárať.',
  neprihlaseny: 'Prihlásenie vypršalo. Obnovte stránku a prihláste sa znova.',
  zakazkaNeexistuje: 'Aktívna zákazka neexistuje. Vyberte zákazku v Prehľade zákaziek.',
  modulNeexistuje: 'Konfigurátor neexistuje.',
  zamknute: 'Verzia rozpočtu je odoslaná (uzamknutá) – návrhy na zmenu nie sú možné. Vytvorte novú verziu.',
  chyba: 'Požiadavku sa nepodarilo spracovať. Skúste to znova.',
  pdfVelke: 'PDF je príliš veľké (najviac 10 MB).',
  pdfNeplatne: 'Súbor nie je PDF.',
  prazdnyPrikaz: 'Zadajte príkaz, napríklad „zaokrúhli predaj na 9 000 €“.',
} as const

export function bezAi(stav: BezAi['stav'], sprava: string): BezAi {
  return { stav, sprava }
}
