'use client'

import { useId, useMemo } from 'react'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import type { Krok } from '@/lib/kalkulacia/konfigurator/typy'
import { suhrnRiadkovKroku } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDynamicky } from './KontextDynamicky'

/** Riadok súhrnu s blikom pri zmene množstva. */
function RiadokSuhrnu({ kluc, nazov, mnozstvo, odkial }: { kluc: string; nazov: string; mnozstvo: string; odkial: string }) {
  const ref = useZvyraznenie<HTMLLIElement>(`sr:${kluc}`, `${mnozstvo}|${odkial}`)
  return (
    <li ref={ref} className="-mx-1 rounded-md px-1 text-[13px] text-ink-2 num" data-rz="riadok-suhrnu">
      <b className="font-bold text-ink">{nazov}</b> · {mnozstvo}
      {odkial && <> – {odkial}</>}
    </li>
  )
}

/**
 * Box „Káble sa rátajú samy“ pod dlaždicami kroku (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §5 `SuhrnRiadkov`,
 * `Krok.suhrnRiadkov`): riadky so značkou súhrnu („CYKY 3Cx2,5 · 100 m – zásuvky 25 × 4 m“) a veta z definície; iba
 * keď je aspoň jeden. Tichý čiarkovaný box ako ukážka, nič sa v ňom nemení.
 */
export function SuhrnRiadkov({ krok }: { krok: Krok }) {
  const { z, gen } = useDynamicky()
  const id = useId()
  const s = useMemo(() => suhrnRiadkovKroku(z, krok, gen), [z, krok, gen])
  if (!s) return null
  return (
    <section aria-labelledby={`${id}-n`} className="flex flex-col gap-2 rounded-card border border-dashed border-ramik bg-pas px-3.5 py-3" data-rz="suhrn-riadkov">
      <h3 id={`${id}-n`} className="flex items-center gap-2.5 stitok-stlpca text-ink-2 after:h-px after:flex-1 after:bg-line after:content-['']">
        {s.nadpis}
      </h3>
      <ul className="flex flex-col gap-1">
        {s.riadky.map((r) => (
          <RiadokSuhrnu key={r.kluc} {...r} />
        ))}
      </ul>
      {s.veta && <p className="text-[12.5px] text-ink-2">{s.veta}</p>}
    </section>
  )
}
