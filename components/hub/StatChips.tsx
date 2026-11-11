'use client'

import { useRoll } from '@/lib/anim/useRoll'
import { eur, pct } from '@/lib/kalkulacia/format'
import type { Cislo } from '@/lib/kalkulacia/typy'
import type { SumyRozcestnika } from '@/lib/pohlady/rozcestnik'

export type StatChipsProps = {
  sumy: SumyRozcestnika
  /** „23 %“ (sadzba zákazky) */
  sadzbaDph: string
}

/** Štítky v hero (Main:77–82): s DPH, zisk, prirážka, marža – pri zmene sa pretočia. */
export function StatChips({ sumy, sadzbaDph }: StatChipsProps) {
  return (
    <ul data-hero className="mt-6 flex flex-wrap gap-2">
      <Stitok popis={`s DPH ${sadzbaDph}`} hodnota={sumy.sDph} formatuj={eur} />
      <Stitok popis="zisk" hodnota={sumy.zisk} formatuj={eur} zisk />
      <Stitok popis="prirážka" hodnota={sumy.prirazka} formatuj={pct} />
      <Stitok popis="marža" hodnota={sumy.marza} formatuj={pct} />
    </ul>
  )
}

function Stitok({ popis, hodnota, formatuj, zisk = false }: { popis: string; hodnota: Cislo | null; formatuj: (x: Cislo | null) => string; zisk?: boolean }) {
  const ref = useRoll<HTMLSpanElement>(hodnota, formatuj)
  return (
    <li className="flex h-11 items-center gap-2 rounded-full bg-card px-4 text-sm elev-card">
      <span className="text-ink-2">{popis}</span>
      <span ref={ref} className={zisk ? 'font-semibold text-profit num' : 'font-semibold num'}>
        {formatuj(hodnota)}
      </span>
    </li>
  )
}
