import type { ReactNode } from 'react'
import { eur, pct } from '@/lib/kalkulacia/format'
import type { PohladSkupiny } from '@/lib/pohlady/rozcestnik'

/**
 * Sekcia skupiny konfigurátorov (Main:153–204): hlavička so sumou a podielom a mriežka dlaždíc
 * 1 → 2 (768) → 3 (1 024) → 5 (1 280) stĺpcov. Pri nástupe sa vysunie pri scrolle (`data-group`, `data-ghead`).
 */
export function GroupSection({ skupina, children }: { skupina: PohladSkupiny; children: ReactNode }) {
  return (
    <section data-group={skupina.kluc} data-g={skupina.kluc} className="mx-auto mt-10 max-w-[1400px] px-4 md:px-6 xl:px-10" aria-label={skupina.nazov}>
      <header data-ghead className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span aria-hidden="true" className="size-3.5 translate-y-px rounded-[5px] bg-(--g)" />
        <h2 className="font-display text-[21px] font-bold tracking-tight xl:text-[25px]">{skupina.nazov}</h2>
        <p className="ml-auto flex items-baseline gap-2 text-sm text-ink-2">
          <span className="font-display text-lg font-bold text-ink num">{eur(skupina.predaj)}</span>
          <span className="num">{pct(skupina.podiel)} zákazky</span>
        </p>
      </header>
      <div className="mt-5 grid grid-cols-1 gap-x-4 gap-y-4 md:mt-9 md:grid-cols-2 md:gap-y-10 lg:grid-cols-3 xl:grid-cols-5 xl:gap-x-5">
        {children}
      </div>
    </section>
  )
}
