'use client'

import { useCallback, useSyncExternalStore } from 'react'

/**
 * Kľúč voľby „Interné údaje“ v prehliadači (`localStorage`): `'1'` = zapnuté. Ten istý kľúč môže použiť každá
 * obrazovka zákazky, ktorá interné údaje (nákup, prirážka, zisk) ukazuje až po zapnutí (Koncept 3 §1.3).
 */
export const KLUC_INTERNYCH_UDAJOV = 'macguyver:interne-udaje'

/** Udalosť v tom istom okne (udalosť `storage` prichádza iba z iných kariet). */
const UDALOST = 'macguyver:interne-udaje'

/** záloha, keď prehliadač úložisko nedovolí (súkromné okno, zablokované údaje) – voľba platí do obnovenia stránky */
let vPamati = false

function citaj(): boolean {
  try {
    return window.localStorage.getItem(KLUC_INTERNYCH_UDAJOV) === '1'
  } catch {
    return vPamati
  }
}

function odoberaj(zmena: () => void): () => void {
  const naUlozisko = (e: StorageEvent) => {
    if (e.key === null || e.key === KLUC_INTERNYCH_UDAJOV) zmena()
  }
  window.addEventListener('storage', naUlozisko)
  window.addEventListener(UDALOST, zmena)
  return () => {
    window.removeEventListener('storage', naUlozisko)
    window.removeEventListener(UDALOST, zmena)
  }
}

/**
 * Voľba „Interné údaje“ (Koncept 3 §1.3): predvolene vypnuté, prehliadač si ju pamätá (aj medzi kartami). Na serveri
 * a pred hydratáciou vypnuté – nič interné sa nevykreslí skôr, než prehliadač povie, že je to zapnuté.
 */
export function useInterneUdaje(): [boolean, (zapnute: boolean) => void] {
  const zapnute = useSyncExternalStore(odoberaj, citaj, () => false)
  const nastav = useCallback((z: boolean) => {
    vPamati = z
    try {
      if (z) window.localStorage.setItem(KLUC_INTERNYCH_UDAJOV, '1')
      else window.localStorage.removeItem(KLUC_INTERNYCH_UDAJOV)
    } catch {
      // bez úložiska platí voľba z pamäte (`vPamati`)
    }
    window.dispatchEvent(new Event(UDALOST))
  }, [])
  return [zapnute, nastav]
}
