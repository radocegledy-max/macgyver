'use client'

import type { RefObject } from 'react'
import type { Skupina } from '@/lib/moduly'
import type { PohladSkupiny, SumyRozcestnika } from '@/lib/pohlady/rozcestnik'
import { GroupStrip } from './GroupStrip'
import { MaketaScene, type OvladacMakety } from './MaketaScene'
import { StatChips } from './StatChips'
import { SumCountUp } from './SumCountUp'

export type HeroProps = {
  /** „VZOR – s klimatizáciami · verzia 1“ */
  zakazka: string
  sumy: SumyRozcestnika
  sadzbaDph: string
  skupiny: readonly PohladSkupiny[]
  /** rozcestník je navrchu (3D sa spúšťa a kreslí iba vtedy) */
  navrchu: boolean
  /** úvodný nábeh sumy (prvé zobrazenie rozcestníka) */
  nabeh: boolean
  ovladacMakety: RefObject<OvladacMakety | null>
  onZvyrazniSkupinu: (skupina: Skupina | null) => void
}

/**
 * Hero rozcestníka (Main:70–108): riadok zákazky, suma bez DPH, štítky, rozdelenie podľa skupín
 * a vpravo 3D maketa. Od 1 024 px dva stĺpce 11fr / 10fr, inak pod sebou. `[data-hero]` = 4 bloky nástupu.
 */
export function Hero({ zakazka, sumy, sadzbaDph, skupiny, navrchu, nabeh, ovladacMakety, onZvyrazniSkupinu }: HeroProps) {
  return (
    <section
      data-rz="hero"
      className="mx-auto grid max-w-[1400px] items-center gap-6 px-4 pt-4 md:px-6 lg:grid-cols-[minmax(0,11fr)_minmax(0,10fr)] lg:gap-4 xl:px-10 xl:pt-6"
    >
      <div className="min-w-0">
        <p data-hero className="text-sm font-medium text-ink-2">
          Zákazka {zakazka}
        </p>
        <p data-hero className="mt-3 flex flex-wrap items-baseline gap-x-3 font-display font-extrabold tracking-tight">
          {/* pri prvom zobrazení sa komponent vytvorí nanovo s nábehom (aj keď bol rozcestník najprv pod prekrytím) */}
          <SumCountUp key={nabeh ? 'nabeh' : 'bez-nabehu'} hodnota={sumy.bezDph} nabeh={nabeh} />
          <span className="text-base font-semibold text-ink-2 xl:text-xl">bez DPH</span>
        </p>
        <StatChips sumy={sumy} sadzbaDph={sadzbaDph} />
        <GroupStrip skupiny={skupiny} onZvyrazni={onZvyrazniSkupinu} />
      </div>
      <MaketaScene navrchu={navrchu} ovladac={ovladacMakety} />
    </section>
  )
}
