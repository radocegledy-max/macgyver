import type { HTMLAttributes } from 'react'
import { cx } from './cx'

export type ChipTone = 'group' | 'neutral' | 'missing' | 'estimate' | 'accent'

const TONY: Record<ChipTone, string> = {
  /** väzba na výmeru „z výmery“, „↔ Plocha stien“ – akcent na ploche vybraného */
  accent: 'bg-accent-soft font-medium text-accent',
  /** starý názov tónu „farba skupiny“ – v Koncepte 3 to isté ako `accent` */
  group: 'bg-accent-soft font-medium text-accent',
  /** „ručne prepísané“, „mimo cenníka“, „zadaná“ / „odvodená“ */
  neutral: 'bg-card-2 font-medium text-ink-2',
  /** „bez ceny“ – upozornenie */
  missing: 'bg-warn-soft font-semibold text-warn-ink',
  /** „odhad, overiť zameraním“ */
  estimate: 'bg-warn-soft font-medium text-warn-ink',
}

export type ChipProps = HTMLAttributes<HTMLSpanElement> & { tone?: ChipTone }

/**
 * Malý štítok v riadku alebo na karte (`h-6`, 12 px, polomer 6 px). Stav nikdy nie je iba farbou – text je povinný.
 *
 * ```tsx
 * <Chip tone="accent">z výmery</Chip>
 * <Chip>mimo cenníka</Chip>
 * <Chip tone="missing">bez ceny</Chip>
 * ```
 */
export function Chip({ tone = 'neutral', className, ...rest }: ChipProps) {
  return <span className={cx('inline-flex h-6 shrink-0 items-center rounded-md px-1.5 text-xs', TONY[tone], className)} {...rest} />
}
