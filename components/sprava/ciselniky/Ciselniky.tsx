'use client'

import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { obrazovkaSpravy } from '@/lib/pohlady/sprava'
import type { MernaJednotka, SablonaMiestnosti } from '@/lib/sprava/typy'
import { MerneJednotky } from './MerneJednotky'
import { Miestnosti } from './Miestnosti'

export type CiselnikyProps = {
  jednotky: MernaJednotka[]
  miestnosti: SablonaMiestnosti[]
  /** Admin zapisuje, Rozpočtár číta */
  upravy: boolean
}

/**
 * Správa · Jednotky a miestnosti (Koncept 3 §4.7, doterajšie Číselníky): dve časti pod sebou – merné jednotky
 * a miestnosti. Kroky (sekcie) konfigurátorov sú v nastavení konfigurátora (záložka Kroky) – iba na jednom mieste.
 * Admin zapisuje, Rozpočtár číta.
 */
export function Ciselniky({ jednotky, miestnosti, upravy }: CiselnikyProps) {
  return (
    <div>
      <HlavickaSpravy obrazovka={obrazovkaSpravy('ciselniky')} pod={!upravy && <p className="mt-2 text-sm text-ink-2">Iba na čítanie – upravuje administrátor.</p>} />
      <div className="mt-10">
        <MerneJednotky jednotky={jednotky} upravy={upravy} />
        <Miestnosti miestnosti={miestnosti} upravy={upravy} />
      </div>
    </div>
  )
}
