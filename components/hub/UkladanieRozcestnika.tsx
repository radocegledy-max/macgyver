'use client'

import { StavUkladania } from '@/components/modul/StavUkladania'
import { useRozpocet } from '@/lib/store/react'

/**
 * Stav ukladania na rozcestníku (po „Zapnúť“ pri vypnutom konfigurátore): iba keď je čo povedať – chyba uloženia,
 * konflikt alebo hláška obchodu (so „Skúsiť znova“ / „Zavrieť“). Bežné „Ukladá sa…“ a „Všetky zmeny sú uložené.“
 * rozcestník neukazuje (je to výber konfigurátora, nie pracovná plocha).
 */
export function UkladanieRozcestnika() {
  const ukaz = useRozpocet((s) => s.hlaska !== null || s.ukladanie.stav === 'chyba' || s.ukladanie.stav === 'konflikt')
  if (!ukaz) return null
  return (
    <div className="mx-auto mt-6 max-w-[1400px] px-4 md:px-6 xl:px-10">
      <StavUkladania />
    </div>
  )
}
