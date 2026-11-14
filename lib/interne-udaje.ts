/**
 * Voľba „Zobraziť náklad a zisk (vidíte iba vy, klient nie)“ – interné údaje (náklad, prirážka, zisk) sa na obrazovkách
 * zákazky ukážu až po zapnutí (Koncept 3 §1 bod 3). Voľbu si pamätá prehliadač (`localStorage`, kľúč
 * {@link KLUC_INTERNYCH_UDAJOV}) – jedna pre celú aplikáciu: zapnutá v Ponuke platí aj v skladaní a naopak, aj v iných
 * kartách prehliadača. Ide iba o zobrazenie u prihláseného používateľa: klient (náhľad, PDF, XLSX pre klienta) interné
 * údaje nedostane nikdy – filtruje server (`lib/klient`).
 *
 * Bez úložiska (súkromné okno, zablokované dáta stránky) voľba platí do obnovenia stránky; na serveri a pri hydratácii
 * je vypnutá (`false`) – zapnutá sa ukáže hneď po hydratácii.
 *
 * ```tsx
 * const [interne, nastavInterne] = useInterneUdaje()
 * <input type="checkbox" checked={interne} onChange={(e) => nastavInterne(e.currentTarget.checked)} />
 * ```
 */
import { useSyncExternalStore } from 'react'

/** Kľúč v `localStorage` („1“ = zapnuté, „0“ alebo nič = vypnuté). */
export const KLUC_INTERNYCH_UDAJOV = 'macguyver.interne-udaje'

/** Udalosť v tej istej karte (udalosť `storage` prichádza iba z iných kariet). */
const UDALOST = 'macguyver:interne-udaje'

/** Náhradná pamäť, keď úložisko nie je dostupné. */
let pamat: boolean | null = null

/** Voľba z úložiska; bez úložiska z náhradnej pamäte. */
export function citajInterneUdaje(uloziste: Pick<Storage, 'getItem'> | null = ulozisko()): boolean {
  try {
    const hodnota = uloziste?.getItem(KLUC_INTERNYCH_UDAJOV)
    if (hodnota === '1' || hodnota === '0') return hodnota === '1'
  } catch {
    // úložisko zablokované – platí náhradná pamäť
  }
  return pamat ?? false
}

/** Zapne / vypne interné údaje a oznámi to všetkým obrazovkám v karte. */
export function nastavInterneUdaje(zapnute: boolean, uloziste: Pick<Storage, 'setItem'> | null = ulozisko()): void {
  pamat = zapnute
  try {
    uloziste?.setItem(KLUC_INTERNYCH_UDAJOV, zapnute ? '1' : '0')
  } catch {
    // úložisko zablokované – voľba platí do obnovenia stránky
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(UDALOST))
}

function ulozisko(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

function odoberaj(zmena: () => void): () => void {
  const zIneKarty = (e: StorageEvent) => {
    if (e.key === KLUC_INTERNYCH_UDAJOV || e.key === null) zmena()
  }
  window.addEventListener(UDALOST, zmena)
  window.addEventListener('storage', zIneKarty)
  return () => {
    window.removeEventListener(UDALOST, zmena)
    window.removeEventListener('storage', zIneKarty)
  }
}

const naServeri = () => false
const vPrehliadaci = () => citajInterneUdaje()

/** `[zapnuté, nastav]` – voľba interných údajov (pozri popis súboru). */
export function useInterneUdaje(): readonly [boolean, (zapnute: boolean) => void] {
  const zapnute = useSyncExternalStore(odoberaj, vPrehliadaci, naServeri)
  return [zapnute, nastavInterneUdaje] as const
}
