import type { ReactNode } from 'react'
import { cx } from '@/components/ui/cx'

const TON = {
  /** AI pracuje (priebeh streamu), zakladá sa – tichý text */
  pracuje: 'px-1 text-ink-2',
  /** odhad bez AI, upozornenie plánu, pokojná chyba (bez práva) – plocha upozornenia */
  warn: 'rounded-xl bg-warn-soft px-3 py-2 font-medium text-warn-ink',
  /** chyba plánu alebo založenia */
  error: 'rounded-xl bg-error-soft px-3 py-2 font-medium text-error',
} as const

/**
 * Hláška sprievodcu (R28, R42) vo Vzhľade B: priebeh tichým textom, upozornenie a chyba na tichej ploche (tokeny
 * `warn-soft` / `warn-ink`, `error-soft` / `error`). `role="status"` má obal, aby čítačka oznámila aj prvé zobrazenie.
 */
export function Hlaska({ ton, children, className }: { ton: keyof typeof TON; children: ReactNode; className?: string }) {
  return <p className={cx('mt-3 text-sm', TON[ton], className)}>{children}</p>
}
