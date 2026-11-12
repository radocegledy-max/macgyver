'use client'

import type { ReactNode } from 'react'
import { useStavba } from './StavbaKontext'

/**
 * Miesto pre asistenta Stavby v slote `plavajuce` prekrytia (Main:743–832): AssistantFab a AssistantPanel sú ukotvené
 * k prekrytiu (mimo posúvanej časti) a ukazujú sa iba v zobrazení Interné (Main:1859). Asistent sem vloží svoje
 * komponenty ako `children`; stav Stavby (skoky na riadok, zobrazenie) má cez `useStavba()`, návrhy cez obchod
 * (`pridajNavrh` → duchové riadky a rozdiel).
 */
export function MiestoAsistenta({ children }: { children?: ReactNode }) {
  const { zobrazenie } = useStavba()
  return zobrazenie === 'interne' ? children : null
}
