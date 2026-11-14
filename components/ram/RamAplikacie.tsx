'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { jeTrasaZakazky } from './kroky'

/**
 * Obal rámu aplikácie (Vzhľad B §3): pod 1 024 px stĺpec (horná lišta, obsah), od 1 024 px riadok (bočný panel,
 * obsah). `data-rz="ram"` a `data-stav` (`zakazka` / `mimo`) sú pre testy a ďalšie obrazovky – v zákazke je bočný panel
 * s krokmi, mimo nej Zákazky a Správa.
 */
export function RamAplikacie({ children }: { children: ReactNode }) {
  const cesta = usePathname()
  const { zakazka } = useUdajeShellu()
  return (
    <div data-rz="ram" data-stav={jeTrasaZakazky(cesta) && zakazka !== null ? 'zakazka' : 'mimo'} className="flex min-h-dvh flex-col lg:flex-row">
      {children}
    </div>
  )
}
