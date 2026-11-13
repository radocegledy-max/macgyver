import type { ReactNode } from 'react'
import { cx } from '@/components/ui/cx'

/**
 * Spoločné prvky obrazoviek Správy (Firma a ponuka, AI, Používatelia, Dodávatelia) v pokojnom vzhľade Konceptu 3:
 * riadok „popis – hodnota“ a tiché upozornenie. Polia sú `Pole` / `TextovePole` z components/ui.
 */

/** Nadpis obrazovky (30 px / 700) – ako `HlavickaObrazovky` (používajú ho aj Údaje zákazky). */
export const NADPIS_STRANKY = 'mt-2 text-[30px] font-bold leading-[1.2] tracking-[-0.01em]'

/** Riadok „popis – hodnota“ (stav AI, súhrny) s linkou pod sebou. */
export function RiadokUdaja({ popis, children, className }: { popis: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-line py-3 last:border-b-0', className)}>
      <dt className="text-sm text-ink-2">{popis}</dt>
      <dd className="text-[15px] font-semibold text-ink">{children}</dd>
    </div>
  )
}

/** Tiché upozornenie (chýbajúce údaje firmy, AI vypnutá) – plocha upozornenia, tmavý text. */
export function Upozornenie({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-xl bg-warn-soft px-4 py-3 text-[15px] text-warn-ink', className)}>{children}</div>
}
