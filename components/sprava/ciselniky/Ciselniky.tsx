'use client'

import { useState } from 'react'
import { Segmented } from '@/components/ui/Segmented'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import { obrazovkaSpravy } from '@/lib/pohlady/sprava'
import type { MernaJednotka, SablonaMiestnosti, SablonaSekcie } from '@/lib/sprava/typy'
import type { DruhCiselnika } from './druhy'
import { MerneJednotky } from './MerneJednotky'
import { Miestnosti } from './Miestnosti'
import { SekcieKonfiguratorov } from './SekcieKonfiguratorov'

export type CiselnikyProps = {
  jednotky: MernaJednotka[]
  sablony: SablonaSekcie[]
  miestnosti: SablonaMiestnosti[]
  /** číselník a konfigurátor z adresy (`?ciselnik=sekcie&konfigurator=stavba-praca`) */
  druh: DruhCiselnika
  modulKod: string
  upravy: boolean
}

/** Stav v adrese bez novej požiadavky na server (Next.js zladí `useSearchParams` s `history.replaceState`). */
function zapisDoAdresy(druh: DruhCiselnika, modulKod: string) {
  const p = new URLSearchParams(window.location.search)
  p.set('ciselnik', druh)
  if (druh === 'sekcie') p.set('konfigurator', modulKod)
  else p.delete('konfigurator')
  window.history.replaceState(window.history.state, '', `${window.location.pathname}?${p.toString()}`)
}

/**
 * Správa · Číselníky (Koncept 2 §4): tri číselníky na jednej obrazovke – prepínač ako Interné / Pre klienta
 * (Main:418), zvolený číselník a konfigurátor sú v adrese (odkaz sa dá poslať, Späť ich nemení). Admin zapisuje,
 * Rozpočtár číta.
 */
export function Ciselniky({ jednotky, sablony, miestnosti, druh: pociatocnyDruh, modulKod: pociatocnyModul, upravy }: CiselnikyProps) {
  const [druh, setDruh] = useState(pociatocnyDruh)
  const [modulKod, setModulKod] = useState(pociatocnyModul)
  const { ref } = useNabehStranky<HTMLDivElement>()

  return (
    <div ref={ref}>
      <HlavickaSpravy
        obrazovka={obrazovkaSpravy('ciselniky')}
        pod={!upravy && <p className="mt-2 text-sm text-ink-2">Číselníky upravuje administrátor – vy ich vidíte na čítanie.</p>}
      />
      <Segmented<DruhCiselnika>
        label="Číselník"
        value={druh}
        onChange={(d) => {
          setDruh(d)
          zapisDoAdresy(d, modulKod)
        }}
        options={[
          { value: 'jednotky', label: 'Merné jednotky' },
          { value: 'sekcie', label: 'Sekcie konfigurátorov' },
          { value: 'miestnosti', label: 'Miestnosti' },
        ]}
        className="mt-8 max-w-2xl max-md:flex-col"
      />
      {/* všetky tri ostávajú pripojené – prepnutie nestratí rozpísaný záznam ani stav uloženia */}
      <div hidden={druh !== 'jednotky'}>
        <MerneJednotky jednotky={jednotky} upravy={upravy} />
      </div>
      <div hidden={druh !== 'sekcie'}>
        <SekcieKonfiguratorov
          sablony={sablony}
          modulKod={modulKod}
          onModul={(kod) => {
            setModulKod(kod)
            zapisDoAdresy('sekcie', kod)
          }}
          upravy={upravy}
        />
      </div>
      <div hidden={druh !== 'miestnosti'}>
        <Miestnosti miestnosti={miestnosti} upravy={upravy} />
      </div>
    </div>
  )
}
