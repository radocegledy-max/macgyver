import type { ReactNode } from 'react'
import type { PohladSkupiny } from '@/lib/pohlady/rozcestnik'

/** Kotva skupiny na rozcestníku. */
export const kotvaSkupiny = (kluc: string) => `rz-skupina-${kluc}`

/**
 * Skupina konfigurátorov na rozcestníku (DOČASNE): tichý nadpis skupiny (13 px / 600, ako predloha `.gl`) bez farby
 * skupiny a mriežka dlaždíc 1 → 2 (768) → 3 (1 024) stĺpce.
 */
export function GroupSection({ skupina, children }: { skupina: Pick<PohladSkupiny, 'kluc' | 'nazov'>; children: ReactNode }) {
  return (
    <section id={kotvaSkupiny(skupina.kluc)} data-group={skupina.kluc} className="mt-8" aria-labelledby={`${kotvaSkupiny(skupina.kluc)}-nadpis`}>
      <h2 id={`${kotvaSkupiny(skupina.kluc)}-nadpis`} className="mb-2.5 text-[13px] font-semibold text-ink-2">
        {skupina.nazov}
      </h2>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  )
}
