import { eur, pct } from '@/lib/kalkulacia/format'
import type { Skupina } from '@/lib/moduly'
import { popisPasu, type PohladSkupiny } from '@/lib/pohlady/rozcestnik'

export type GroupStripProps = {
  skupiny: readonly PohladSkupiny[]
  /** hover na segmente pásu alebo položke legendy zvýrazní skupinu v 3D (R18); null = zrušiť */
  onZvyrazni?: (skupina: Skupina | null) => void
}

/**
 * Rozdelenie sumy podľa skupín (Main:83–100): pás so segmentmi podľa sumy skupiny (`flex-grow`, min. 1)
 * a legenda. Segmenty `[data-seg]` pri nástupe narastú zľava (rozcestník, §6.1).
 */
export function GroupStrip({ skupiny, onZvyrazni }: GroupStripProps) {
  const udalosti = (kluc: Skupina) =>
    onZvyrazni ? { onMouseEnter: () => onZvyrazni(kluc), onMouseLeave: () => onZvyrazni(null) } : {}
  return (
    <div data-hero className="mt-8">
      <p className="text-[13px] font-medium text-ink-2">Rozdelenie sumy podľa skupín</p>
      <div className="mt-2 flex h-4 gap-1" role="img" aria-label={popisPasu(skupiny)}>
        {skupiny.map((s) => (
          <span
            key={s.kluc}
            data-seg
            data-g={s.kluc}
            className="h-full min-w-1.5 origin-left rounded-full bg-(--g)"
            style={{ flexGrow: Math.max(Number(s.predaj), 1) }}
            {...udalosti(s.kluc)}
          />
        ))}
      </div>
      <ul className="mt-4 grid gap-x-6 gap-y-2 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        {skupiny.map((s) => (
          <li key={s.kluc} data-g={s.kluc} className="flex items-baseline gap-2 text-[13px]" {...udalosti(s.kluc)}>
            <span aria-hidden="true" className="size-2.5 shrink-0 translate-y-px rounded-[4px] bg-(--g)" />
            <span className="min-w-0 truncate text-ink-2">{s.nazov}</span>
            <span className="ml-auto shrink-0 font-semibold num">{eur(s.predaj)}</span>
            <span className="w-12 shrink-0 text-right text-ink-2 num">{pct(s.podiel)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
