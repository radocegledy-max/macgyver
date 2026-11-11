'use client'

import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { PolozkaPalety } from '@/lib/paleta'

type HodnotaPalety = {
  otvorena: boolean
  /** Zvýši sa pri každom otvorení – okno palety sa podľa neho vytvorí nanovo (prázdny dopyt, focus). */
  otvorenie: number
  otvor: () => void
  zavri: () => void
  doplnkove: readonly PolozkaPalety[]
  registruj: (kluc: symbol, polozky: readonly PolozkaPalety[] | null) => void
}

const KontextPalety = createContext<HodnotaPalety | null>(null)

/**
 * Stav príkazovej palety (Ctrl K) pre celú skupinu (rozpocet).
 * - Ctrl/Cmd + K paletu otvorí kdekoľvek, aj v poli (Main:1185); opakované stlačenie začne nový dopyt.
 * - Zatvorenie vráti focus na prvok, ktorý ho mal pred otvorením.
 * - Obrazovky môžu pridať vlastné položky cez `usePolozkyPalety` (napr. položky Stavby, akcie).
 */
export function PaletaProvider({ children }: { children: ReactNode }) {
  const [otvorena, setOtvorena] = useState(false)
  const [otvorenie, setOtvorenie] = useState(0)
  const [registrovane, setRegistrovane] = useState<ReadonlyMap<symbol, readonly PolozkaPalety[]>>(new Map())
  const otvorenaRef = useRef(false)
  const predtymFocus = useRef<HTMLElement | null>(null)

  const otvor = useCallback(() => {
    if (!otvorenaRef.current) {
      const aktivny = document.activeElement
      predtymFocus.current = aktivny instanceof HTMLElement && aktivny !== document.body ? aktivny : null
    }
    otvorenaRef.current = true
    setOtvorena(true)
    setOtvorenie((n) => n + 1)
  }, [])

  const zavri = useCallback(() => {
    if (!otvorenaRef.current) return
    otvorenaRef.current = false
    setOtvorena(false)
    const prvok = predtymFocus.current
    predtymFocus.current = null
    if (prvok?.isConnected) prvok.focus({ preventScroll: true })
  }, [])

  const registruj = useCallback((kluc: symbol, polozky: readonly PolozkaPalety[] | null) => {
    setRegistrovane((pred) => {
      const nove = new Map(pred)
      if (polozky) nove.set(kluc, polozky)
      else nove.delete(kluc)
      return nove
    })
  }, [])

  useEffect(() => {
    const naKlaves = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.isComposing && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        otvor()
      }
    }
    document.addEventListener('keydown', naKlaves)
    return () => document.removeEventListener('keydown', naKlaves)
  }, [otvor])

  const doplnkove = useMemo(() => [...registrovane.values()].flat(), [registrovane])
  const hodnota = useMemo<HodnotaPalety>(
    () => ({ otvorena, otvorenie, otvor, zavri, doplnkove, registruj }),
    [otvorena, otvorenie, otvor, zavri, doplnkove, registruj],
  )
  return <KontextPalety value={hodnota}>{children}</KontextPalety>
}

function useKontext(): HodnotaPalety {
  const hodnota = use(KontextPalety)
  if (!hodnota) throw new Error('Paleta: komponent musí byť vnútri <PaletaProvider> (app/(rozpocet)/layout.tsx).')
  return hodnota
}

/** Otvorenie a zatvorenie palety (napr. tlačidlo Hľadať). */
export function usePaleta(): Pick<HodnotaPalety, 'otvorena' | 'otvor' | 'zavri'> {
  const { otvorena, otvor, zavri } = useKontext()
  return { otvorena, otvor, zavri }
}

/** Pre CommandPalette: celý stav vrátane doplnkových položiek. */
export function useStavPalety(): HodnotaPalety {
  return useKontext()
}

/**
 * Pridá položky do palety, kým je komponent pripojený. Pole memoizuj (`useMemo`) – nové pole = nová registrácia.
 *
 * ```tsx
 * const polozky = useMemo(() => modul.polozky.map((p) => ({
 *   id: `polozka-${p.id}`, tag: '1', nazov: p.predmet, druh: 'Položka · Stavba – práca',
 *   skupina: 'stavba', odZnakov: 2, ciel: { akcia: () => skocNaRiadok(p.id) },
 * })), [modul.polozky])
 * usePolozkyPalety(polozky)
 * ```
 */
export function usePolozkyPalety(polozky: readonly PolozkaPalety[]): void {
  const { registruj } = useKontext()
  useEffect(() => {
    const kluc = Symbol('polozky-palety')
    registruj(kluc, polozky)
    return () => registruj(kluc, null)
  }, [registruj, polozky])
}
