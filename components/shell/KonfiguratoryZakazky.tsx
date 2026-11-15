'use client'

import { createContext, use, type ReactNode } from 'react'
import { BEZ_KONFIGURATOROV, type KonfiguratoryZakazky } from '@/lib/konfigurator/ciel'

const Kontext = createContext<KonfiguratoryZakazky>(BEZ_KONFIGURATOROV)

/**
 * Definície dynamických konfigurátorov aktívnej zákazky pre celý rám (z `AktivnyRozpocet` v layoute): skoky na
 * položku zvonka (Ponuka, paleta, asistent – `lib/konfigurator/ciel.ts`) a dlaždice v palete Ctrl K. Bez zákazky
 * (alebo bez definícií) prázdne – všetko sa správa ako pri klasických konfigurátoroch.
 */
export function KonfiguratoryZakazkyProvider({ hodnota, children }: { hodnota: KonfiguratoryZakazky | null; children: ReactNode }) {
  return <Kontext value={hodnota ?? BEZ_KONFIGURATOROV}>{children}</Kontext>
}

export function useKonfiguratoryZakazky(): KonfiguratoryZakazky {
  return use(Kontext)
}
