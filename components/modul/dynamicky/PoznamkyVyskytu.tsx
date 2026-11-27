'use client'

import type { Dlazdica, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { poznamkyVyskytu } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDynamicky } from './KontextDynamicky'

/**
 * Tiché vety bloku výskytu (docs/KONFIGURATOR-PODLAHA.md §5 `PoznamkyVyskytu`, `Dlazdica.poznamky`): „Pod túto podlahu
 * patrí podložka – pridáte ju v ďalšom kroku.“ (kým podložka nie je pridaná) / „Podložka je súčasťou podlahy.“ – texty
 * a podmienky z definície (pohľad `poznamkyVyskytu`).
 */
export function PoznamkyVyskytu({ dl, vyskyt }: { dl: Dlazdica; vyskyt: Vyskyt }) {
  const { z } = useDynamicky()
  const vety = poznamkyVyskytu(z, dl, vyskyt)
  if (vety.length === 0) return null
  return (
    <div className="flex flex-col gap-1 border-t border-dashed border-line pt-3" data-rz="poznamky-vyskytu">
      {vety.map((v) => (
        <p key={v} className="text-[13px] text-ink-2" data-rz="poznamka-vyskytu">
          {v}
        </p>
      ))}
    </div>
  )
}
