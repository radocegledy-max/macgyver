'use client'

import { StavUkladania } from '@/components/modul/StavUkladania'
import { useRozpocet } from '@/lib/store/react'

/**
 * Hlášky ukladania v krokoch 1 a 2 zákazky: iba keď je čo povedať – chyba uloženia, súbežná úprava (konflikt) alebo
 * hláška obchodu, so „Skúsiť znova“ / „Zavrieť“ (doterajší `StavUkladania`). Bežné „Ukladá sa…“ a „Všetky zmeny sú
 * uložené.“ sa neukazujú (obrazovka má byť pokojná); verziu iba na čítanie vysvetľuje obrazovka vlastnou vetou.
 */
export function HlaskyUkladania() {
  const ukaz = useRozpocet((s) => s.hlaska !== null || s.ukladanie.stav === 'chyba' || s.ukladanie.stav === 'konflikt')
  if (!ukaz) return null
  return (
    <div className="mt-4">
      <StavUkladania bezVerzie />
    </div>
  )
}
