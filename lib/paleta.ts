/**
 * Položky príkazovej palety (Ctrl K) a ich filtrovanie – čisté funkcie (Main:1508–1522).
 *
 * Základ palety: konfigurátory 1–18, Zhrnutie, Výmery zákazky, Prehľad zákaziek a Nový rozpočet.
 * Ďalšie položky (napr. položky Stavby od 2 znakov dopytu, akcie) pridávajú obrazovky cez
 * `usePolozkyPalety` z components/shell/PaletaProvider.
 */
import { MODULY, TRASY, ZHRNUTIE, type Skupina } from './moduly'
import { norm } from './kalkulacia/format'

/** Kam položka vedie: trasa (Link/router) alebo akcia v aplikácii. */
export type CielPalety =
  | { href: string; /** false = neposúvať dokument (prekrytie nad rozcestníkom) */ scroll?: boolean }
  | { akcia: () => void }

export type PolozkaPalety = {
  /** Jedinečný kľúč (aj id voľby v zozname). */
  id: string
  /** Štítok vľavo: číslo modulu, „Σ“, „m²“, „≡“, „+“ … */
  tag: string
  /** Hlavný text. */
  nazov: string
  /** Druh vpravo: „Konfigurátor“, „Obrazovka“, „Položka · Stavba – práca“ … */
  druh: string
  /** Farba štítku (data-g). */
  skupina: Skupina
  /** Položka sa ukáže až od tohto počtu znakov dopytu (položky Stavby: 2). */
  odZnakov?: number
  ciel: CielPalety
}

/** Najviac toľko riadkov palety naraz (Main:1519). */
export const MAX_POLOZIEK_PALETY = 24

export function zakladnePolozkyPalety(): PolozkaPalety[] {
  const moduly: PolozkaPalety[] = MODULY.map((m) => ({
    id: `modul-${m.cislo}`,
    tag: String(m.cislo),
    nazov: m.nazov,
    druh: 'Konfigurátor',
    skupina: m.skupina,
    ciel: { href: TRASY.modul(m.kod), scroll: false },
  }))
  return [
    ...moduly,
    { id: 'zhrnutie', tag: 'Σ', nazov: ZHRNUTIE.nazov, druh: 'Obrazovka', skupina: 'rezia', ciel: { href: TRASY.zhrnutie, scroll: false } },
    { id: 'vymery', tag: 'm²', nazov: 'Výmery zákazky', druh: 'Obrazovka', skupina: 'stavba', ciel: { href: TRASY.vymery } },
    { id: 'zakazky', tag: '≡', nazov: 'Prehľad zákaziek', druh: 'Obrazovka', skupina: 'rezia', ciel: { href: TRASY.zakazky } },
    {
      id: 'novy',
      tag: '+',
      nazov: 'Nový rozpočet – sprievodca s AI plánom',
      druh: 'Obrazovka',
      skupina: 'interier',
      ciel: { href: TRASY.novy },
    },
  ]
}

/**
 * Filtrovanie ako v prototype: `norm(tag + ' ' + názov)` obsahuje `norm(dopyt)`; prázdny dopyt = všetko
 * (okrem položiek s `odZnakov`), najviac `max` výsledkov v pôvodnom poradí.
 */
export function filtrujPaletu(polozky: readonly PolozkaPalety[], dopyt: string, max = MAX_POLOZIEK_PALETY): PolozkaPalety[] {
  const q = norm(dopyt.trim())
  return polozky
    .filter((p) => (p.odZnakov === undefined || q.length >= p.odZnakov) && (!q || norm(`${p.tag} ${p.nazov}`).includes(q)))
    .slice(0, max)
}

/** Posun aktívnej položky šípkami – cyklicky (Main:1397–1398). */
export function posunAktivnu(aktivna: number, pocet: number, smer: 1 | -1): number {
  if (pocet <= 0) return 0
  return (aktivna + smer + pocet) % pocet
}
