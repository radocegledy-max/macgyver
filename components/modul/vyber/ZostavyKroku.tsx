'use client'

import { Button } from '@/components/ui/Button'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { plural } from '@/lib/kalkulacia/format'
import type { Zostava } from '@/lib/sprava/typy'
import type { ZostavaPasu } from '@/lib/zostavy'

/**
 * Zostavy kroku (predloha: tichý blok „Hotová zostava: WC závesné – komplet“ s popisom a „Pridať celú zostavu“):
 * jeden blok, v ňom riadok na každú zostavu s položkou v otvorenom kroku. Tlačidlo otvorí panel zostavy (výber,
 * alternatívy, počet, výmery); nič sa nepridá bez potvrdenia v paneli.
 */
export function ZostavyKroku({ zostavy, onOtvor }: { zostavy: readonly ZostavaPasu<Zostava>[]; onOtvor: (id: string) => void }) {
  if (zostavy.length === 0) return null
  return (
    <TichyBlok as="section" aria-label="Hotové zostavy" data-rz="zostavy-kroku" className="mt-6 flex flex-col">
      {zostavy.map(({ zostava: z, pocet }) => (
        <div
          key={z.id}
          data-zostava={z.id}
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0 [&+&]:border-t [&+&]:border-line"
        >
          <div className="min-w-0 flex-1 basis-60">
            <p className="font-semibold wrap-break-word">Hotová zostava: {z.nazov}</p>
            <p className="text-sm text-ink-2 wrap-break-word">{z.popis || plural(pocet, 'položka', 'položky', 'položiek')}</p>
          </div>
          <Button variant="secondary" aria-haspopup="dialog" data-rz="otvorit-zostavu" onClick={() => onOtvor(z.id)}>
            Pridať celú zostavu<span className="sr-only"> {z.nazov}</span>
          </Button>
        </div>
      ))}
    </TichyBlok>
  )
}
