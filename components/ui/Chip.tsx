import type { HTMLAttributes } from 'react'
import { cx } from './cx'

/**
 * Tóny štítku (Vzhľad B §2): `accent` (akcentová plocha), `uspech`, `upozornenie`, `chyba`, `neutral`. Staršie mená
 * ostávajú ako aliasy: `group` = `accent`, `missing` / `estimate` = `upozornenie`.
 */
export type ChipTone = 'accent' | 'uspech' | 'upozornenie' | 'chyba' | 'neutral' | 'group' | 'missing' | 'estimate'

const TONY: Record<ChipTone, string> = {
  /** „z výmery“, „rozpracovaná“, počet – akcentová plocha #EEF0FF, text #4338CA */
  accent: 'bg-accent-soft text-accent-ink',
  /** „schválená“, „hotové“ */
  uspech: 'bg-profit-soft text-profit',
  /** „odoslaná“, „bez ceny“, „odhad, overiť zameraním“ */
  upozornenie: 'bg-warn-soft text-warn-ink',
  /** „chyba“, „nedá sa vypočítať“ */
  chyba: 'bg-error-soft text-error',
  /** „mimo cenníka“, „ručne prepísané“, „ukončená“, „zadaná“ / „odvodená“ */
  neutral: 'bg-card-2 text-ink-2',
  group: 'bg-accent-soft text-accent-ink',
  missing: 'bg-warn-soft text-warn-ink',
  estimate: 'bg-warn-soft text-warn-ink',
}

export type ChipProps = HTMLAttributes<HTMLSpanElement> & { tone?: ChipTone }

/**
 * Štítok v riadku, tabuľke alebo na dlaždici (predloha „z výmery“: výška 24 px, odsadenie 8 px, polomer 8 px,
 * 12 px / 800). Stav nikdy nie je iba farbou – text je povinný.
 *
 * ```tsx
 * <Chip tone="accent">z výmery</Chip>
 * <Chip>mimo cenníka</Chip>
 * <Chip tone="upozornenie">bez ceny</Chip>
 * <Chip tone="uspech">schválená</Chip>
 * ```
 */
export function Chip({ tone = 'neutral', className, ...rest }: ChipProps) {
  return <span className={cx('inline-flex min-h-6 shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-extrabold', TONY[tone], className)} {...rest} />
}
