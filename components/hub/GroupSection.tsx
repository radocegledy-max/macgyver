import type { ReactNode } from 'react'
import type { PohladSkupiny } from '@/lib/pohlady/rozcestnik'

/** Kotva skupiny na rozcestníku (odkazy skupín v hlavičke rozcestníka). */
export const kotvaSkupiny = (kluc: string) => `rz-skupina-${kluc}`

/**
 * Sekcia skupiny konfigurátorov (Main:153–204): hlavička s farbou a názvom skupiny (bez súm – Koncept 2 §7.1)
 * a mriežka dlaždíc 1 → 2 (768) → 3 (1 024) → 5 (1 280) stĺpcov. Pri nástupe sa vysunie pri scrolle (`data-group`,
 * `data-ghead`). `scroll-mt` = pri skoku z odkazu skupiny ostane nadpis pod lepkavou lištou.
 */
export function GroupSection({ skupina, children }: { skupina: Pick<PohladSkupiny, 'kluc' | 'nazov'>; children: ReactNode }) {
  return (
    <section
      id={kotvaSkupiny(skupina.kluc)}
      data-group={skupina.kluc}
      data-g={skupina.kluc}
      className="mx-auto mt-10 max-w-[1400px] scroll-mt-32 px-4 md:px-6 lg:scroll-mt-20 xl:px-10"
      aria-labelledby={`${kotvaSkupiny(skupina.kluc)}-nadpis`}
    >
      <header data-ghead className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span aria-hidden="true" className="size-3.5 translate-y-px rounded-[5px] bg-(--g)" />
        <h2 id={`${kotvaSkupiny(skupina.kluc)}-nadpis`} className="font-display text-[21px] font-bold tracking-tight xl:text-[25px]">
          {skupina.nazov}
        </h2>
      </header>
      <div className="mt-5 grid grid-cols-1 gap-x-4 gap-y-4 md:mt-9 md:grid-cols-2 md:gap-y-10 lg:grid-cols-3 xl:grid-cols-5 xl:gap-x-5">{children}</div>
    </section>
  )
}
