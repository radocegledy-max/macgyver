import type { HTMLAttributes } from 'react'
import { cx } from './cx'

export type BadgeProps = HTMLAttributes<HTMLElement> & {
  /** `warn` = upozornenie („4 bez ceny“, „chýbajú množstvá“), `profit` = „Hotové“. */
  tone: 'warn' | 'profit'
  /**
   * `sm` = dlaždica a hlavička sekcie (h-7, 12 px, Main:1482, Main:474);
   * `md` = hlavička konfigurátora a karta zákazky (h-8, 13 px, Main:389, Main:281).
   */
  size?: 'sm' | 'md'
  /**
   * Farba bodky: `current` = farba textu (dlaždica, Hotové); `accent` = plná jantárová `bg-warn`
   * (hlavička sekcie Main:474, karta zákazky Main:281). Pri `profit` je bodka vždy farby textu.
   */
  dot?: 'current' | 'accent'
  as?: 'span' | 'p'
}

/**
 * Štítok stavu (Koncept 3: tiché plochy stavov – upozornenie `warn-soft`, úspech `profit-soft`): zaoblený odznak
 * s bodkou a textom. Stav nikdy nie je iba farbou – text je povinný.
 *
 * ```tsx
 * <Badge tone="warn">4 bez ceny</Badge>
 * <Badge tone="profit">Hotové</Badge>
 * <Badge tone="warn" dot="accent">3 bez ceny</Badge>        // hlavička sekcie
 * <Badge tone="profit" size="md" as="p" className="mt-3">Hotové</Badge>  // hlavička konfigurátora
 * ```
 */
export function Badge({ tone, size = 'sm', dot = 'current', as: Prvok = 'span', className, children, ...rest }: BadgeProps) {
  return (
    <Prvok
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full font-semibold',
        size === 'md' ? 'h-8 px-3 text-[13px]' : 'h-7 px-2.5 text-xs',
        tone === 'warn' ? 'bg-warn-soft text-warn-ink' : 'bg-profit-soft text-profit',
        className,
      )}
      {...rest}
    >
      <span aria-hidden="true" className={cx('size-1.5 rounded-full', tone === 'warn' && dot === 'accent' ? 'bg-warn' : 'bg-current')} />
      {children}
    </Prvok>
  )
}
