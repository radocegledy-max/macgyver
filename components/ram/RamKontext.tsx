'use client'

import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react'

/** Čo prvý riadok obsahu potrebuje o asistentovi obrazovky (tlačidlo „Asistent“ s počtom upozornení). */
export type AsistentRamu = {
  /** počet upozornení a čakajúcich návrhov (na tlačidle) */
  pocet: number
  /** panel je otvorený (`aria-expanded`) */
  otvoreny: boolean
  /** otvorí doterajší panel asistenta */
  otvor: () => void
}

type HodnotaRamu = {
  asistent: AsistentRamu | null
  nastavAsistenta: (a: AsistentRamu | null) => void
}

const KontextRamu = createContext<HodnotaRamu | null>(null)

/**
 * Stav rámu aplikácie zdieľaný medzi rámom a obrazovkou (app/(rozpocet)/layout.tsx): obrazovka s asistentom
 * (konfigurátor) sa prihlási `useAsistentVListe`, prvý riadok obsahu (`RiadokRamu` v `HlavickaObrazovky`) potom ukáže
 * tlačidlo „Asistent“ s počtom.
 */
export function RamProvider({ children }: { children: ReactNode }) {
  const [asistent, nastavAsistenta] = useState<AsistentRamu | null>(null)
  const hodnota = useMemo(() => ({ asistent, nastavAsistenta }), [asistent])
  return <KontextRamu value={hodnota}>{children}</KontextRamu>
}

/** Je komponent v ráme aplikácie (prihlásený, `app/(rozpocet)`)? Mimo neho (prihlásenie, 404) prvý riadok obsahu nie je. */
export function useVRame(): boolean {
  return use(KontextRamu) !== null
}

/** Asistent prihlásený obrazovkou (null = obrazovka asistenta nemá – tlačidlo v prvom riadku nie je). */
export function useAsistentRamu(): AsistentRamu | null {
  return use(KontextRamu)?.asistent ?? null
}

/**
 * Prihlási asistenta obrazovky do prvého riadku obsahu (volá ho obrazovka, ktorá má panel asistenta – dnes konfigurátor
 * cez `AsistentModulu`). Pri odpojení obrazovky sa tlačidlo stratí. Mimo rámu (testy komponentov) nič nerobí.
 */
export function useAsistentVListe(pocet: number, otvoreny: boolean, otvor: () => void): void {
  const nastav = use(KontextRamu)?.nastavAsistenta
  useEffect(() => {
    nastav?.({ pocet, otvoreny, otvor })
  }, [nastav, pocet, otvoreny, otvor])
  useEffect(() => () => nastav?.(null), [nastav])
}
