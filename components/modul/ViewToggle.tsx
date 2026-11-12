'use client'

import { Segmented } from '@/components/ui/Segmented'
import { useKonfigurator, type Zobrazenie } from './KonfiguratorKontext'

const MOZNOSTI = [
  { value: 'interne', label: 'Interné' },
  { value: 'klient', label: 'Pre klienta' },
] as const

/**
 * Interné / Pre klienta (Main:418–421). Pre klienta skryje výmery, mriežku, spodné karty a asistenta a ukáže náhľad
 * pre klienta (vykreslí ho zo serverom zostaveného objektu bez nákupných cien – R40).
 */
export function ViewToggle() {
  const { zobrazenie, nastavZobrazenie } = useKonfigurator()
  return (
    <Segmented<Zobrazenie> label="Zobrazenie" value={zobrazenie} onChange={nastavZobrazenie} options={MOZNOSTI} className="ml-auto" />
  )
}
