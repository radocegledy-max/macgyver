import type { HTMLAttributes, Ref } from 'react'
import { cx } from './cx'

type CardElement = 'div' | 'section' | 'article' | 'header' | 'aside' | 'li'

export type CardProps = HTMLAttributes<HTMLElement> & {
  /** HTML prvok karty (predvolene div). */
  as?: CardElement
  /** vybraný stav: rámik 2 px akcentom a plocha `vybrany` (rozloženie sa neposunie – rámik je `inset`) */
  vybrana?: boolean
  ref?: Ref<HTMLElement>
}

/**
 * Box Vzhľadu B (§2 Tvary, predloha `.box`): biela plocha, polomer 12 px, rámik 1 px `line` (#E4E6EF) ako `inset`
 * tieň – žiadny vrhnutý tieň. Vnútorné odsadenie pridaj cez `className` (najčastejšie `p-4`, `p-5`). Tabuľku v boxe
 * rob cez `Tabulka` (ten istý box s hlavičkou a vodorovným posunom).
 *
 * ```tsx
 * <Card className="p-5">…</Card>
 * <Card as="section" vybrana className="p-4">…</Card>
 * ```
 */
export function Card({ as = 'div', vybrana = false, className, ref, ...rest }: CardProps) {
  // všetky povolené prvky majú rovnaké atribúty ako div; typ ref sa líši iba menom rozhrania
  const Prvok = as as 'div'
  return (
    <Prvok
      ref={ref as Ref<HTMLDivElement> | undefined}
      className={cx(
        'rounded-card transition-shadow duration-150',
        vybrana ? 'bg-vybrany ramik-vybrany' : 'bg-card ramik',
        className,
      )}
      {...rest}
    />
  )
}
