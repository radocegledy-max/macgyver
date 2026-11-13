/**
 * Žiadosti o skok v konfigurátore modulu zvonka (paleta Ctrl K, kontrola pred odoslaním na obrazovke Ponuka, Výmery
 * zákazky, asistent): `jumpTo` a `nextMiss` z Main:1671–1678 pre každý z 18 modulov (R52).
 *
 * Otvorený je vždy najviac jeden konfigurátor – ten sa prihlási ako spracovateľ so svojím kódom. Žiadosť pre otvorený
 * modul spracuje hneď. Žiadosť pre iný modul čaká – konfigurátor toho modulu ju prevezme po otvorení (s oneskorením
 * na prechod dlaždice, ako `jumpTo` v prototype) a volajúci zatiaľ otvorí trasu modulu.
 */

export type ZiadostKonfiguratora =
  /**
   * odroluje na riadok, otvorí jeho sekciu a zvýrazní ho; `fokus` = aj focus do Nákup / MJ (Doplniť cenu);
   * `vymery` = otvorí pri položke výber „z výmery“ (návrat z Výmer zákazky)
   */
  | { druh: 'polozka'; id: string; fokus: boolean; vymery?: boolean }
  /** ďalšia položka bez ceny (cyklicky); `odZaciatku` = od prvej */
  | { druh: 'bezCeny'; odZaciatku: boolean }
  /**
   * ďalšia položka s upozornením – bez ceny alebo bez množstva (cyklicky; focus do Množstva, ak chýba, inak do
   * Nákup / MJ); `odZaciatku` = od prvej (kontrola pred odoslaním na obrazovke Ponuka, `openStavbaMiss`)
   */
  | { druh: 'upozornenie'; odZaciatku: boolean }
  /** nová položka na konci sekcie (R23, akcia palety) */
  | { druh: 'pridat'; sekciaId: string }
  /** otvorí panel zostavy v pohľade Konfigurátor (návrat z Výmer zákazky po „Doplniť výmery“) */
  | { druh: 'zostava'; id: string }

type Spracovatel = { kod: string; fn: (ziadost: ZiadostKonfiguratora) => void }
type Cakajuca = { kod: string; ziadost: ZiadostKonfiguratora }

let spracovatel: Spracovatel | null = null
let cakajuca: Cakajuca | null = null

/**
 * Odošle žiadosť pre modul `kod`. Vráti true, ak ju otvorený konfigurátor toho modulu hneď spracoval; false = čaká
 * na otvorenie modulu (volajúci otvorí jeho trasu). Novšia čakajúca žiadosť nahradí staršiu.
 */
export function poziadajModul(kod: string, ziadost: ZiadostKonfiguratora): boolean {
  if (spracovatel?.kod === kod) {
    spracovatel.fn(ziadost)
    return true
  }
  cakajuca = { kod, ziadost }
  return false
}

/** Konfigurátor modulu `kod` sa prihlási ako spracovateľ; vráti odhlásenie (iba vlastnej registrácie). */
export function registrujModul(kod: string, fn: Spracovatel['fn']): () => void {
  const s: Spracovatel = { kod, fn }
  spracovatel = s
  return () => {
    if (spracovatel === s) spracovatel = null
  }
}

/**
 * Čakajúca žiadosť pre modul `kod` (a zabudne ju). Žiadosť pre iný modul je zastaraná (jej modul sa neotvoril) –
 * zahodí sa, aby sa nevykonala pri jeho neskoršom otvorení.
 */
export function prevezmiCakajucu(kod: string): ZiadostKonfiguratora | null {
  const c = cakajuca
  cakajuca = null
  return c && c.kod === kod ? c.ziadost : null
}

/**
 * Vráti prevzatú, ešte nevykonanú žiadosť (konfigurátor sa odpojil skôr – StrictMode, rýchle zatvorenie): znova čaká
 * na otvorenie modulu, ak medzitým neprišla novšia.
 */
export function vratCakajucu(kod: string, ziadost: ZiadostKonfiguratora): void {
  cakajuca ??= { kod, ziadost }
}
