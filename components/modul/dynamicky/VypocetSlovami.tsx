'use client'

import type { Ref } from 'react'
import { cx } from '@/components/ui/cx'
import type { CastTextu } from '@/lib/konfigurator/dynamicky/pohlad'

/**
 * Výpočet slovami (docs/KONFIGURATOR-MATERIAL.md §3.4, ukážka `.mr-vyp`): vykreslí časti z `textVypoctu` – „38,2 m² ×
 * 5,5 kg = 210,1 kg + 10 % rezerva → **10 vriec** po 25 kg“. Nič nepočíta, tučné časti sú výsledok.
 */
export function VypocetSlovami({ casti, className, rz = 'vypocet', ref }: { casti: readonly CastTextu[]; className?: string; rz?: string; ref?: Ref<HTMLElement> }) {
  return (
    <span ref={ref} className={cx('num', className)} data-rz={rz}>
      {casti.map((c, i) =>
        c.tucne ? (
          <b key={i} className="font-extrabold text-ink">
            {c.text}
          </b>
        ) : (
          <span key={i}>{c.text}</span>
        ),
      )}
    </span>
  )
}
