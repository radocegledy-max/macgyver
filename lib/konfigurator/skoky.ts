/**
 * Žiadosti o skok v konfigurátore Stavba zvonka (paleta Ctrl K, štítok „N položiek bez ceny“ v hlavičke modulu,
 * „Zostáva doriešiť“ na rozcestníku, Výmery zákazky, asistent): `jumpTo` a `nextMiss` z Main:1671–1678.
 *
 * Kým je Stavba otvorená, žiadosť spracuje hneď. Inak čaká – Stavba ju prevezme po otvorení (s oneskorením na prechod
 * dlaždice, ako `jumpTo` v prototype) a volajúci zatiaľ otvorí trasu konfigurátora.
 */

export type ZiadostStavby =
  /** odroluje na riadok, otvorí jeho sekciu a zvýrazní ho; `fokus` = aj focus do Nákup / MJ (Doplniť cenu) */
  | { druh: 'polozka'; id: string; fokus: boolean }
  /** ďalšia položka bez ceny (cyklicky); `odZaciatku` = od prvej (otvorenie z rozcestníka) */
  | { druh: 'bezCeny'; odZaciatku: boolean }
  /** nová položka na konci sekcie (R23, akcia palety) */
  | { druh: 'pridat'; sekciaId: string }

type Spracovatel = (ziadost: ZiadostStavby) => void

let spracovatel: Spracovatel | null = null
let cakajuca: ZiadostStavby | null = null

/** Odošle žiadosť. Vráti true, ak ju otvorená Stavba hneď spracovala; false = čaká na otvorenie Stavby. */
export function poziadajStavbu(ziadost: ZiadostStavby): boolean {
  if (spracovatel) {
    spracovatel(ziadost)
    return true
  }
  cakajuca = ziadost
  return false
}

/** Stavba sa prihlási ako spracovateľ; vráti odhlásenie. Čakajúcu žiadosť si prevezme cez `prevezmiCakajucu`. */
export function registrujStavbu(fn: Spracovatel): () => void {
  spracovatel = fn
  return () => {
    if (spracovatel === fn) spracovatel = null
  }
}

/** Čakajúca žiadosť (a zabudne ju). */
export function prevezmiCakajucu(): ZiadostStavby | null {
  const z = cakajuca
  cakajuca = null
  return z
}
