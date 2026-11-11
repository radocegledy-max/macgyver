import type { HTMLAttributes, Ref } from 'react'
import { cx } from './cx'

type CardElement = 'div' | 'section' | 'article' | 'header' | 'aside' | 'li'

export type CardProps = HTMLAttributes<HTMLElement> & {
  /** HTML prvok karty (predvolene div). */
  as?: CardElement
  /**
   * `card` = biela karta s mäkkým tieňom (všade, Main:111, 220, 374 …);
   * `night` = tmavá karta (dlaždica Zhrnutie, Main:184).
   */
  tone?: 'card' | 'night'
  ref?: Ref<HTMLElement>
}

/**
 * Karta `rounded-3xl bg-card elev-card`. Vnútorné odsadenie podľa miesta v dizajne pridaj cez `className`
 * (najčastejšie `p-5`, ďalej `p-5 lg:p-6`, `p-3 md:p-5`).
 */
export function Card({ as = 'div', tone = 'card', className, ref, ...rest }: CardProps) {
  // všetky povolené prvky majú rovnaké atribúty ako div; typ ref sa líši iba menom rozhrania
  const Prvok = as as 'div'
  return (
    <Prvok
      ref={ref as Ref<HTMLDivElement> | undefined}
      className={cx('rounded-3xl elev-card', tone === 'night' ? 'bg-night text-night-ink' : 'bg-card', className)}
      {...rest}
    />
  )
}
