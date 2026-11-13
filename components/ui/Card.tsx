import type { HTMLAttributes, Ref } from 'react'
import { cx } from './cx'

type CardElement = 'div' | 'section' | 'article' | 'header' | 'aside' | 'li'

export type CardProps = HTMLAttributes<HTMLElement> & {
  /** HTML prvok karty (predvolene div). */
  as?: CardElement
  /**
   * `card` = biela plocha s rámikom 1 px (predvolené);
   * `night` = pôvodná tmavá karta z prototypu – v Koncepte 3 iba tichá plocha (`card-2`), zanikne s rozcestníkom.
   */
  tone?: 'card' | 'night'
  /** vybraný stav: rámik 2 px akcentom (rozloženie sa neposunie – rámik je `inset`) */
  vybrana?: boolean
  ref?: Ref<HTMLElement>
}

/**
 * Karta Konceptu 3 (§2 Tvary): biela plocha, polomer 14 px, rámik 1 px `line` ako `inset` tieň – žiadny vrhnutý
 * tieň. Vnútorné odsadenie pridaj cez `className` (najčastejšie `p-4`, `p-5`, `md:p-6`).
 *
 * ```tsx
 * <Card className="p-5">…</Card>
 * <Card as="section" vybrana className="p-4">…</Card>
 * ```
 */
export function Card({ as = 'div', tone = 'card', vybrana = false, className, ref, ...rest }: CardProps) {
  // všetky povolené prvky majú rovnaké atribúty ako div; typ ref sa líši iba menom rozhrania
  const Prvok = as as 'div'
  return (
    <Prvok
      ref={ref as Ref<HTMLDivElement> | undefined}
      className={cx(
        'rounded-card transition-shadow duration-150',
        tone === 'night' ? 'bg-night text-night-ink' : 'bg-card',
        vybrana ? 'ramik-vybrany' : 'ramik',
        className,
      )}
      {...rest}
    />
  )
}
