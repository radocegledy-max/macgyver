import type { HTMLAttributes } from 'react'
import { cx } from './cx'

export type ChipTone = 'group' | 'neutral' | 'missing' | 'estimate'

const TONY: Record<ChipTone, string> = {
  /** väzba na výmeru „↔ Plocha stien“, farba skupiny (Main:1768) */
  group: 'bg-(--g-soft) font-medium text-(--g-ink)',
  /** „ručne prepísané“, „pevná predajná cena“, „zadaná“ / „odvodená“ (Main:1769–1772, Main:223) */
  neutral: 'bg-card-2 font-medium text-ink-2',
  /** „bez ceny“ – tmavý text na jantárovej aj v tmavom režime (Main:1773, rozbor §3.10) */
  missing: 'bg-warn font-semibold text-[#12141C]',
  /** „odhad, overiť zameraním“ (Main:340) */
  estimate: 'bg-warn-soft font-medium text-warn-ink',
}

export type ChipProps = HTMLAttributes<HTMLSpanElement> & { tone?: ChipTone }

/** Malý štítok v riadku (`inline-flex h-6 rounded-md px-1.5 text-xs`). */
export function Chip({ tone = 'neutral', className, ...rest }: ChipProps) {
  return <span className={cx('inline-flex h-6 items-center rounded-md px-1.5 text-xs', TONY[tone], className)} {...rest} />
}
