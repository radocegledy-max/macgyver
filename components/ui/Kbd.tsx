import type { HTMLAttributes } from 'react'
import { cx } from './cx'

export type KbdProps = HTMLAttributes<HTMLElement> & {
  /** Podklad: `card-2` (tichá plocha, predvolené) alebo `card` s rámikom (na tichej ploche). */
  surface?: 'card-2' | 'card'
}

/** Klávesová skratka: „Ctrl K“, „Esc“, „Ctrl Z“ (11 px, tichá plocha). */
export function Kbd({ surface = 'card-2', className, ...rest }: KbdProps) {
  return (
    <kbd
      className={cx(
        'rounded-md px-1.5 py-0.5 font-sans text-[11px] font-semibold text-ink-2',
        surface === 'card' ? 'bg-card ramik' : 'bg-card-2',
        className,
      )}
      {...rest}
    />
  )
}
