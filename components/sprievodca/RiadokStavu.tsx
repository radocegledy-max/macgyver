import type { ReactNode } from 'react'
import { cx } from '@/components/ui/cx'

const TON = {
  /** AI pracuje (priebeh streamu) – neutrálne farby štítku AI */
  ai: 'bg-ai-soft text-ai',
  /** odhad bez AI, upozornenie plánu */
  warn: 'bg-warn-soft text-warn-ink',
  /** chyba vstupu, plánu alebo založenia */
  error: 'bg-error-soft text-error',
} as const

/**
 * Tichý riadok stavu (ANALYZA R28, R42 – dizajn tieto stavy nemá): text v podfarbenom riadku ako hlášky ukladania
 * v konfigurátore. `role="status"` má obal (aby čítačka oznámila aj prvé zobrazenie riadku).
 */
export function RiadokStavu({ ton, children, className }: { ton: keyof typeof TON; children: ReactNode; className?: string }) {
  return <p className={cx('mt-4 rounded-xl px-3 py-2 text-sm font-medium', TON[ton], className)}>{children}</p>
}
