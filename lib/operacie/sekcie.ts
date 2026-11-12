/**
 * Ručná správa sekcií v konfigurátore (ANALYZA R57) → operácie: „Pridať sekciu“, premenovanie z poľa „Názov sekcie“
 * a odstránenie sekcie aj s položkami jednou dávkou (jeden krok histórie – Späť vráti sekciu aj položky).
 *
 * Funkcie vracajú zoznam operácií (prázdny = bez zmeny), premenovanie aj chybu na zobrazenie pri poli. Vrátené
 * operácie vždy prejdú `aplikujDavku`.
 */
import type { Modul, Polozka, Rozpocet, Sekcia } from '@/lib/kalkulacia'

import type { Operacia } from './typy'

/** Názov sekcie, ktorú vytvorí „Pridať sekciu“ (rozpočtár ju hneď premenuje). */
export const NAZOV_NOVEJ_SEKCIE = 'Nová sekcia'

/** Najdlhší názov sekcie (ako `sekciaSchema`); dlhší text z poľa sa oreže ako texty iných polí. */
export const NAJDLHSI_NAZOV_SEKCIE = 200

/** Hláška pri prázdnom názve (rovnaký tvar ako „Zadajte názov výmery …“ na stránke Výmery). */
export const CHYBA_PRAZDNEHO_NAZVU = 'Zadajte názov sekcie, napr. „Práce murárske“.'

function modulRozpoctu(r: Rozpocet, kod: string): Modul | undefined {
  return r.moduly.find((m) => m.kod === kod)
}

/** Sekcia modulu (alebo undefined). */
export function sekciaModulu(r: Rozpocet, modulKod: string, id: string): Sekcia | undefined {
  return modulRozpoctu(r, modulKod)?.sekcie.find((s) => s.id === id)
}

/** Položky sekcie v poradí sekcie (podľa `poradie`, pri zhode podľa poľa – ako engine). */
export function polozkySekcie(r: Rozpocet, modulKod: string, id: string): Polozka[] {
  const m = modulRozpoctu(r, modulKod)
  if (!m) return []
  return m.polozky
    .map((p, i) => ({ p, i }))
    .filter((x) => x.p.sekciaId === id)
    .sort((a, b) => a.p.poradie - b.p.poradie || a.i - b.i)
    .map((x) => x.p)
}

/**
 * „Pridať sekciu“: `sekcia.pridaj` na koniec modulu. Id určí volajúci (`crypto.randomUUID()`, ako pri položkách);
 * kontrolu (duplicitné id, modul) robí `aplikujDavku`.
 */
export function pridajSekciu(modulKod: string, id: string, nazov: string = NAZOV_NOVEJ_SEKCIE): Operacia[] {
  return [{ typ: 'sekcia.pridaj', modul: modulKod, sekcia: { id, nazov } }]
}

export type VysledokPremenovania = { ok: true; operacie: Operacia[] } | { ok: false; chyba: string }

/**
 * Premenovanie sekcie z poľa „Názov sekcie“: text sa oreže o medzery na okrajoch a na 200 znakov. Prázdny názov sa
 * neuloží (chyba pri poli), rovnaký názov ani neexistujúca sekcia nič nezmení.
 */
export function premenujSekciu(r: Rozpocet, modulKod: string, id: string, text: string): VysledokPremenovania {
  const nazov = text.trim().slice(0, NAJDLHSI_NAZOV_SEKCIE).trim()
  if (!nazov) return { ok: false, chyba: CHYBA_PRAZDNEHO_NAZVU }
  const s = sekciaModulu(r, modulKod, id)
  if (!s || s.nazov === nazov) return { ok: true, operacie: [] }
  return { ok: true, operacie: [{ typ: 'sekcia.uprav', modul: modulKod, id, zmeny: { nazov } }] }
}

/**
 * Odstránenie sekcie aj s položkami jednou dávkou: `polozka.odstran` pre každú položku sekcie (v jej poradí)
 * a nakoniec `sekcia.odstran` (operácia vyžaduje prázdnu sekciu). Inverzia dávky vráti sekciu aj položky na pôvodné
 * miesta. Neexistujúca sekcia → [].
 */
export function odstranSekciu(r: Rozpocet, modulKod: string, id: string): Operacia[] {
  if (!sekciaModulu(r, modulKod, id)) return []
  return [
    ...polozkySekcie(r, modulKod, id).map((p): Operacia => ({ typ: 'polozka.odstran', modul: modulKod, id: p.id })),
    { typ: 'sekcia.odstran', modul: modulKod, id },
  ]
}
