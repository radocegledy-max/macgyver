import type { ReactNode } from 'react'
import { Stranka } from '@/components/ram/Stranka'

/**
 * Rám časti Správa (Vzhľad B §3, §4.7): obsah obrazovky v obale `Stranka`; menu Správy v troch skupinách
 * (Cenník · Konfigurátory · Firma) je v bočnom paneli aplikácie (`components/ram/BocnyPanel`), vlastné menu Správa
 * nemá. Nadpis kreslí stránka cez `HlavickaSpravy` (prvý riadok s kontextom „Správa · <skupina>“ a nástrojmi).
 * V Správe nie je názov ani suma zákazky. Oprávnenie overuje každá stránka sama (a dátová vrstva pri každom čítaní
 * aj zápise).
 */
export default function SpravaLayout({ children }: { children: ReactNode }) {
  return (
    <Stranka data-rz="sprava">
      {children}
    </Stranka>
  )
}
