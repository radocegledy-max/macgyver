'use client'

import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { SumyShellu, UdajeShellu } from '@/lib/pohlady/shell'

type HodnotaShellu = {
  udaje: UdajeShellu
  nastavSumy: (sumy: SumyShellu | null) => void
}

const KontextShellu = createContext<HodnotaShellu | null>(null)

/** Prepis súm z klienta platí iba k serverovým údajom, z ktorých vznikol (nové údaje zo servera vyhrávajú). */
type Prepis = { zaklad: UdajeShellu; sumy: SumyShellu }

declare global {
  interface Window {
    /** Testovací háčik pre e2e (e2e/shell.spec.ts): nastaví ho test cez addInitScript, inak neexistuje. */
    __rzE2E?: true | { nastavSumy: (sumy: SumyShellu | null) => void }
  }
}

/**
 * Údaje shellu pre celú skupinu (rozpocet): zákazka, verzia, súčty.
 * Server ich načíta v app/(rozpocet)/layout.tsx (`nacitajShell`). Konfigurátor môže počas úprav
 * posielať živé súčty cez `useNastavSumyShellu()` – mini súčty v lište sa hneď pretočia (ako v prototype).
 */
export function ShellProvider({ udaje, children }: { udaje: UdajeShellu; children: ReactNode }) {
  const [prepis, setPrepis] = useState<Prepis | null>(null)

  const aktualne = useMemo<UdajeShellu>(
    () => (prepis && prepis.zaklad === udaje ? { ...udaje, sumy: prepis.sumy } : udaje),
    [prepis, udaje],
  )
  const nastavSumy = useCallback((sumy: SumyShellu | null) => setPrepis(sumy ? { zaklad: udaje, sumy } : null), [udaje])

  useEffect(() => {
    if (window.__rzE2E === true) window.__rzE2E = { nastavSumy }
  }, [nastavSumy])

  const hodnota = useMemo(() => ({ udaje: aktualne, nastavSumy }), [aktualne, nastavSumy])
  return <KontextShellu value={hodnota}>{children}</KontextShellu>
}

function useKontext(): HodnotaShellu {
  const hodnota = use(KontextShellu)
  if (!hodnota) throw new Error('Shell: komponent musí byť vnútri <ShellProvider> (app/(rozpocet)/layout.tsx).')
  return hodnota
}

/** Aktuálne údaje shellu (serverové alebo živý prepis súm). */
export function useUdajeShellu(): UdajeShellu {
  return useKontext().udaje
}

/** Živé súčty zákazky z klienta (napr. pri úprave Stavby); `null` = späť na serverové hodnoty. */
export function useNastavSumyShellu(): (sumy: SumyShellu | null) => void {
  return useKontext().nastavSumy
}
