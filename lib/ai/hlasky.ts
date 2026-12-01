/**
 * Pokojné slovenské vety AI vrstvy (bez serverových závislostí – smie ich použiť aj UI).
 * Stavy, ktoré dizajn nemá (R28, R42), sú tiché riadky `role="status"`.
 */
import type { BezAi } from './typy'

export const HLASKY = {
  bezKluca: 'AI nie je nastavená. Kontroly a výpočty fungujú ďalej bez nej.',
  nedostupne: 'AI je práve nedostupná. Kontroly a výpočty fungujú ďalej, skúste to o chvíľu znova.',
  odmietnute: 'AI túto požiadavku nespracovala. Skúste ju sformulovať inak.',
  vypnuteAplikacia: 'AI je v Správe vypnutá. Kontroly a výpočty fungujú ďalej.',
  vypnuteZakazka: 'AI je pre túto zákazku vypnutá. Kontroly a výpočty fungujú ďalej.',
  limitTokenov: 'Dnešný limit AI je vyčerpaný. Kontroly a výpočty fungujú ďalej, AI bude znova k dispozícii zajtra.',
  limitNakladov: 'Dnešný limit nákladov na AI je vyčerpaný. Kontroly a výpočty fungujú ďalej, AI bude znova k dispozícii zajtra.',
  /** ANALYZA R27 – jediný vedome zmenený text dizajnu (Stavba; ostatné moduly `hlaskaNerozpoznany`, R56) */
  nerozpoznany: 'Príkaz sa nepodarilo rozpoznať. Skúste napríklad „zaokrúhli predaj na 9 000 €“.',
  pristup: 'Máte prístup len na čítanie – AI návrhy nemôžete vytvárať.',
  // kolo k24 (fáza C, a-A3): tá istá veta ako uloženie a akcie Správy – „obnovte stránku“ by zahodilo neuložené zmeny
  neprihlaseny: 'Prihlásenie skončilo – prihláste sa znova.',
  zakazkaNeexistuje: 'Aktívna zákazka neexistuje. Vyberte zákazku v Prehľade zákaziek.',
  modulNeexistuje: 'Konfigurátor neexistuje.',
  zamknute: 'Verzia rozpočtu je odoslaná (uzamknutá) – návrhy na zmenu nie sú možné. Vytvorte novú verziu.',
  chyba: 'Požiadavku sa nepodarilo spracovať. Skúste to znova.',
  pdfVelke: 'PDF je príliš veľké (najviac 10 MB).',
  pdfNeplatne: 'Súbor nie je PDF.',
  prazdnyPrikaz: 'Zadajte príkaz, napríklad „zaokrúhli predaj na 9 000 €“.',
} as const

/**
 * Hláška R27 s ukážkovým príkazom otvoreného modulu (R56, `ukazkovyPrikaz` v lib/ai/ukazka.ts); v Stavbe je to
 * `HLASKY.nerozpoznany`. Bez ukážky (null – napr. AI je nedostupná a ukážka by ju potrebovala) iba prvá veta.
 */
export function hlaskaNerozpoznany(priklad: string | null): string {
  return priklad === null ? 'Príkaz sa nepodarilo rozpoznať.' : `Príkaz sa nepodarilo rozpoznať. Skúste napríklad „${priklad}“.`
}

/** Prázdny príkaz s ukážkou otvoreného modulu (v Stavbe `HLASKY.prazdnyPrikaz`). */
export function hlaskaPrazdnyPrikaz(priklad: string): string {
  return `Zadajte príkaz, napríklad „${priklad}“.`
}

const KONTROLY = 'Kontroly a výpočty fungujú ďalej'
const AGENT = 'Skripty firmy, pravidlá bez AI aj výpočty fungujú ďalej'
const AGENT_DOPLNOK = 'Skripty firmy a pravidlá bez AI fungujú ďalej.'

/**
 * Veta bez AI pre panel Agent – agent mimo Skladania (`lib/ai/agent.ts`) aj poznámka a výsledok v Skladaní (kolo
 * k12): k „Kontroly a výpočty fungujú ďalej“ patria aj skripty firmy a pravidlá (jedna veta, nie dve). Veta, ktorá to
 * už hovorí (napr. zo servera agenta), ostane, ako je.
 */
export function bezAiAgenta(sprava: string): string {
  if (sprava.includes(AGENT) || sprava.includes(AGENT_DOPLNOK)) return sprava
  return sprava.includes(KONTROLY) ? sprava.replace(KONTROLY, AGENT) : `${sprava} ${AGENT_DOPLNOK}`
}

export function bezAi(stav: BezAi['stav'], sprava: string): BezAi {
  return { stav, sprava }
}
