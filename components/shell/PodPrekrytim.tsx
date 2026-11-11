'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { jeTrasaPrekrytia } from '@/lib/moduly'

/**
 * Obal rozcestníka v app/(rozpocet)/(hub)/layout.tsx. Kým je otvorené prekrytie (/modul/…, /zhrnutie),
 * rozcestník ostáva vykreslený (kvôli prechodu dlaždica ↔ konfigurátor), ale je `inert`:
 * klávesnica ani čítačka sa doň pod prekrytím nedostanú. Po návrate na / sa `inert` zruší
 * ešte pred tým, než sa focus vráti na dlaždicu.
 */
export function PodPrekrytim({ children }: { children: ReactNode }) {
  const prekryte = jeTrasaPrekrytia(usePathname())
  return (
    <div data-rz="pod-prekrytim" inert={prekryte}>
      {children}
    </div>
  )
}
