/**
 * Položky príkazovej palety (Ctrl K) a ich filtrovanie – čisté funkcie (Main:1508–1522).
 *
 * Základ palety: konfigurátory 1–18 a obrazovky hlavnej navigácie (Zhrnutie, Výmery zákazky, Ponuka pre klienta,
 * Prehľad zákaziek, Správa – iba rola, ktorá ju vidí – a Nová zákazka), spolu najviac 24 riadkov.
 * Ďalšie položky (napr. položky Stavby od 2 znakov dopytu, obrazovky Správy, akcie) pridávajú obrazovky cez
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

/**
 * Základ palety v poradí hlavnej navigácie (Main:1513–1517 + Ponuka a Správa z Koncept 2). `sprava` = rola vidí
 * aspoň jednu obrazovku Správy (lib/pohlady/sprava.ts `vidiSpravu`); `novy` = rola smie založiť zákazku (Len na
 * čítanie nie). „Nová zákazka“ otvorí formulár na Prehľade zákaziek (ten istý ako navigácia).
 */
export function zakladnePolozkyPalety({ sprava = false, novy = true }: { sprava?: boolean; novy?: boolean } = {}): PolozkaPalety[] {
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
    // Zhrnutie zaniklo (Koncept 3) – hľadanie „zhrnutie“ vedie na Ponuku, kde sú súčty a interné údaje
    { id: 'zhrnutie', tag: 'Σ', nazov: ZHRNUTIE.nazov, druh: 'Obrazovka', skupina: 'rezia', ciel: { href: TRASY.ponuka } },
    { id: 'vymery', tag: 'm²', nazov: 'Výmery zákazky', druh: 'Obrazovka', skupina: 'stavba', ciel: { href: TRASY.vymery } },
    { id: 'ponuka', tag: '€', nazov: 'Ponuka pre klienta', druh: 'Obrazovka', skupina: 'rezia', ciel: { href: TRASY.ponuka } },
    { id: 'zakazky', tag: '≡', nazov: 'Prehľad zákaziek', druh: 'Obrazovka', skupina: 'rezia', ciel: { href: TRASY.zakazky } },
    ...(sprava ? [{ id: 'sprava', tag: '§', nazov: 'Správa', druh: 'Obrazovka', skupina: 'rezia', ciel: { href: TRASY.sprava } } as const] : []),
    ...(novy
      ? [
          {
            id: 'novy',
            tag: '+',
            nazov: 'Nová zákazka – prázdna, zo vzoru, z Excelu, so sprievodcom AI',
            druh: 'Akcia',
            skupina: 'interier',
            ciel: { href: TRASY.novaZakazka },
          } as const,
        ]
      : []),
  ]
}

/** Iniciály mena na štítok „Môj účet“: „Eva Nováková“ → „EN“, jedno slovo → prvé dve písmená. */
export function inicialy(meno: string): string {
  const slova = meno.trim().split(/\s+/).filter(Boolean)
  if (slova.length === 0) return '@'
  const text = slova.length === 1 ? (slova[0] as string).slice(0, 2) : (slova[0] as string)[0]! + (slova.at(-1) as string)[0]!
  return text.toLocaleUpperCase('sk')
}

/**
 * Účet v palete (R20): „Môj účet“ a „Odhlásiť sa“. Ukážu sa až pri hľadaní (od 1 znaku) – prázdna paleta ostáva
 * podľa dizajnu. Obrazovky Správy (Používatelia, Firma a ponuka, AI …) pridáva `polozkySpravyVPalete`
 * (lib/pohlady/sprava.ts) podľa roly.
 */
export function polozkyUctu({ meno, odhlasit }: { meno: string; odhlasit: () => void }): PolozkaPalety[] {
  const spolocne = { druh: 'Účet', skupina: 'rezia', odZnakov: 1 } as const
  return [
    { ...spolocne, id: 'ucet', tag: inicialy(meno), nazov: 'Môj účet', ciel: { href: TRASY.ucet } },
    { ...spolocne, id: 'odhlasit', tag: '→', nazov: 'Odhlásiť sa', ciel: { akcia: odhlasit } },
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
