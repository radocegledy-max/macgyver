'use client'

/**
 * Tenké väzby obchodu pre React: `ObchodProvider`, `useObchod` (akcie), `useRozpocet(selektor)` a `useVysledok(selektor)`
 * cez `useSyncExternalStore`. Selektor môže byť inline funkcia; komponent sa prekreslí, iba keď sa vybraná hodnota
 * zmení (predvolene Object.is, pre odvodené objekty `plytkoRovnake`).
 */
import type { ReactNode } from 'react'
import { createContext, useContext, useRef, useSyncExternalStore } from 'react'

import type { VysledokZakazky } from '@/lib/kalkulacia'

import type { Obchod, StavObchodu } from './obchod'
import type { PamatVyberu, Rovnake } from './vyber'
import { vyber } from './vyber'

const KontextObchodu = createContext<Obchod | null>(null)

export function ObchodProvider({ obchod, children }: { obchod: Obchod; children: ReactNode }) {
  return <KontextObchodu.Provider value={obchod}>{children}</KontextObchodu.Provider>
}

/** Obchod z kontextu (akcie: vykonaj, spat, znova, prijmiNavrh …). */
export function useObchod(): Obchod {
  const obchod = useContext(KontextObchodu)
  if (!obchod) throw new Error('useObchod: komponent nie je vnútri <ObchodProvider>.')
  return obchod
}

/**
 * Obchod z kontextu alebo null – pre rám, ktorý beží aj bez aktívnej zákazky (panel agenta na Zákazkách a v Správe;
 * `ObchodRozpoctu` bez zákazky provider nemá).
 */
export function useObchodAkJe(): Obchod | null {
  return useContext(KontextObchodu)
}

/** Hodnota vybraná zo stavu obchodu (rozpočet, história, ukladanie, hláška, návrhy, výsledok enginu). */
export function useRozpocet<U>(selektor: (stav: StavObchodu) => U, rovnake: Rovnake<U> = Object.is): U {
  const obchod = useObchod()
  const pamat = useRef(null) as PamatVyberu<StavObchodu, U>
  const ziskaj = () => vyber(pamat, obchod.stav(), selektor, rovnake)
  return useSyncExternalStore(obchod.prihlas, ziskaj, ziskaj)
}

/** Hodnota vybraná z výsledku enginu (lenivo počítaný a zapamätaný `vypocitajZakazku`). */
export function useVysledok<U>(selektor: (vysledok: VysledokZakazky) => U, rovnake: Rovnake<U> = Object.is): U {
  return useRozpocet((s) => selektor(s.vysledok), rovnake)
}
