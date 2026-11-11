import type { HTMLAttributes } from 'react'
import { cx } from './cx'

export type KbdProps = HTMLAttributes<HTMLElement> & {
  /**
   * Podklad: `card-2` na bielej karte (Hľadať, Esc – Main:48, 370, 847);
   * `card` na sivom podklade (Späť Ctrl Z – Main:426).
   */
  surface?: 'card-2' | 'card'
}

/** Klávesová skratka: „Ctrl K“, „Esc“, „Ctrl Z“. */
export function Kbd({ surface = 'card-2', className, ...rest }: KbdProps) {
  return (
    <kbd
      className={cx(
        'rounded-md px-1.5 py-0.5 font-sans text-[11px] font-semibold text-ink-2',
        surface === 'card' ? 'bg-card' : 'bg-card-2',
        className,
      )}
      {...rest}
    />
  )
}
