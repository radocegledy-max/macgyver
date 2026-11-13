'use client'

import { useState, type Dispatch, type SetStateAction } from 'react'

/**
 * Stav obrazovky Správy prevzatý zo servera: dá sa meniť lokálne (odpoveď zápisu), a keď server pošle nové dáta
 * (obnovenie stránky po zápise – revalidatePath – alebo „Načítať znova“ po konflikte), prevezme ich. Bez efektu:
 * odvodený stav počas vykreslenia (porovnanie objektu z props).
 */
export function useStavZoServera<T>(zoServera: T): [T, Dispatch<SetStateAction<T>>] {
  const [stav, setStav] = useState(zoServera)
  const [posledny, setPosledny] = useState(zoServera)
  if (posledny !== zoServera) {
    setPosledny(zoServera)
    setStav(zoServera)
  }
  return [stav, setStav]
}
