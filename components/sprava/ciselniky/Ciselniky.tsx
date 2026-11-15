'use client'

import { useSearchParams } from 'next/navigation'
import { useId, useState } from 'react'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { idPanelaZalozky, idZalozky, Zalozky } from '@/components/ui/Zalozky'
import { obrazovkaSpravy } from '@/lib/pohlady/sprava'
import type { MernaJednotka, SablonaMiestnosti, VypocetMiestnostiSpravy } from '@/lib/sprava/typy'
import { MerneJednotky } from './MerneJednotky'
import { Miestnosti } from './Miestnosti'
import { VypocetPloch } from './VypocetPloch'

export type CiselnikyProps = {
  jednotky: MernaJednotka[]
  miestnosti: SablonaMiestnosti[]
  /** značky miestností na výber v šablóne (z definícií konfigurátorov a zo šablón) */
  znacky: string[]
  /** konštanty výpočtu plôch z Nastavení */
  vypocet: VypocetMiestnostiSpravy
  /** Admin zapisuje, Rozpočtár číta */
  upravy: boolean
}

type ZalozkaCiselnikov = 'jednotky' | 'miestnosti'

const ZALOZKY = [
  { kluc: 'jednotky', nazov: 'Merné jednotky' },
  { kluc: 'miestnosti', nazov: 'Miestnosti' },
] as const satisfies readonly { kluc: ZalozkaCiselnikov; nazov: string }[]

/**
 * Správa · Jednotky a miestnosti (Vzhľad B §4.7, doterajšie Číselníky): nadpis s vetou a **záložky** Merné jednotky ·
 * Miestnosti (vybraná je v adrese `?zalozka=miestnosti` – odkaz a obnovenie stránky ju zachovajú); panel záložky
 * má tichú vetu a zoznam v boxe. Oba panely ostávajú v stránke (skrytý panel si drží rozpísanú úpravu). Záložka
 * Miestnosti má pod šablónou miestností box Výpočet plôch (konštanty pre nové zákazky). Kroky (sekcie) konfigurátorov
 * sú v nastavení konfigurátora (záložka Kroky). Admin zapisuje, Rozpočtár číta.
 */
export function Ciselniky({ jednotky, miestnosti, znacky, vypocet, upravy }: CiselnikyProps) {
  const zaklad = useId()
  const parametre = useSearchParams()
  const [aktivna, setAktivna] = useState<ZalozkaCiselnikov>(parametre.get('zalozka') === 'miestnosti' ? 'miestnosti' : 'jednotky')
  const vyber = (z: ZalozkaCiselnikov) => {
    setAktivna(z)
    const p = new URLSearchParams(parametre.toString())
    if (z === 'jednotky') p.delete('zalozka')
    else p.set('zalozka', z)
    const q = p.toString()
    window.history.replaceState(null, '', q ? `?${q}` : window.location.pathname)
  }
  const panel = (kluc: ZalozkaCiselnikov) => ({
    role: 'tabpanel' as const,
    id: idPanelaZalozky(zaklad, kluc),
    'aria-labelledby': idZalozky(zaklad, kluc),
    hidden: aktivna !== kluc,
    className: 'mt-6',
  })
  return (
    <div>
      <HlavickaSpravy
        obrazovka={obrazovkaSpravy('ciselniky')}
        pod={!upravy && <p className="mt-1.5 text-[13px] font-medium text-ink-2">Iba na čítanie – upravuje administrátor.</p>}
      />
      <Zalozky nazov="Jednotky a miestnosti" zaklad={zaklad} zalozky={ZALOZKY} aktivna={aktivna} onVyber={vyber} className="mt-3.5" />
      <div {...panel('jednotky')} data-rz="panel-jednotky">
        <MerneJednotky jednotky={jednotky} upravy={upravy} />
      </div>
      <div {...panel('miestnosti')} data-rz="panel-miestnosti">
        <Miestnosti miestnosti={miestnosti} znacky={znacky} upravy={upravy} />
        <VypocetPloch vypocet={vypocet} upravy={upravy} />
      </div>
    </div>
  )
}
