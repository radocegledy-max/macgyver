import type { ReactNode } from 'react'
import { RamUctu } from '@/components/ucet/RamUctu'

/**
 * Obrazovky prihlásenia mimo rámu aplikácie (/prihlasenie, /zmena-hesla): jeden úzky stĺpec v strede (`RamUctu`).
 * Môj účet (/ucet) je v ráme aplikácie (app/(rozpocet)/ucet). Layout sám nič nestráži, lebo /prihlasenie je verejné –
 * každá stránka volá svoju stráž.
 */
export default function LayoutUctu({ children }: { children: ReactNode }) {
  return <RamUctu>{children}</RamUctu>
}
