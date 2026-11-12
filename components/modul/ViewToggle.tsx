'use client'

import { Segmented } from '@/components/ui/Segmented'
import { useKonfigurator, type Pohlad } from './KonfiguratorKontext'

const MOZNOSTI = [
  { value: 'konfigurator', label: 'Konfigurátor' },
  { value: 'tabulka', label: 'Tabuľka' },
  { value: 'klient', label: 'Pre klienta' },
] as const

/**
 * Pohľad modulu (KONCEPT-2 §3, Main:418–421 – tvar Interné / Pre klienta): Konfigurátor (predvolený – výber z cenníka),
 * Tabuľka (mriežka na jemné doladenie) a Pre klienta (náhľad zo serverom zostaveného objektu bez nákupných cien – R40).
 * Pohľad sa zapíše do adresy (`?pohlad=tabulka`), takže sa dá poslať odkaz.
 */
export function ViewToggle() {
  const { pohlad, nastavPohlad } = useKonfigurator()
  return <Segmented<Pohlad> label="Zobrazenie" value={pohlad} onChange={nastavPohlad} options={MOZNOSTI} className="ml-auto" />
}
