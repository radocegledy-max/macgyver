'use client'

import { Button } from '@/components/ui/Button'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { cx } from '@/components/ui/cx'
import { plural } from '@/lib/kalkulacia/format'
import type { Zostava } from '@/lib/sprava/typy'
import type { ZostavaPasu } from '@/lib/zostavy'

/**
 * Zostavy kroku (predloha: box s ikonou vrstiev „Hotová zostava · Maľovanie bytu“, tichá veta a vedľajšie **Pridať
 * zostavu**): jeden box na každú zostavu s položkou v otvorenom kroku, pod sebou s odstupom 8 px (bežne je v sekcii
 * jedna). Tlačidlo otvorí panel zostavy (výber, alternatívy, počet, výmery); nič sa nepridá bez potvrdenia v paneli.
 */
export function ZostavyKroku({ zostavy, onOtvor, className }: { zostavy: readonly ZostavaPasu<Zostava>[]; onOtvor: (id: string) => void; className?: string }) {
  if (zostavy.length === 0) return null
  return (
    <section aria-label="Hotové zostavy" data-rz="zostavy-kroku" className={cx('flex flex-col gap-2', className)}>
      {zostavy.map(({ zostava: z, pocet }) => (
        <TichyBlok key={z.id} ikona="vrstvy" data-zostava={z.id}>
          <div className="min-w-0 flex-[1_1_220px]">
            <p className="font-extrabold wrap-break-word">Hotová zostava · {z.nazov}</p>
            <p className="text-[13px] text-ink-2 wrap-break-word">{z.popis || plural(pocet, 'položka', 'položky', 'položiek')}</p>
          </div>
          <Button variant="secondary" aria-haspopup="dialog" data-rz="otvorit-zostavu" onClick={() => onOtvor(z.id)}>
            Pridať zostavu<span className="sr-only"> {z.nazov}</span>
          </Button>
        </TichyBlok>
      ))}
    </section>
  )
}
