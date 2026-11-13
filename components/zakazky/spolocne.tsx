import type { ReactNode } from 'react'
import { cx } from '@/components/ui/cx'

const TONY = {
  neutralny: 'bg-card-2 text-ink-2',
  /** pôvodne farba skupiny – v Koncepte 3 akcent */
  skupina: 'bg-accent-soft text-accent',
  profit: 'bg-profit-soft text-profit',
} as const

/** Štítok („zadaná / odvodená“, „archivovaná“, stav zákazky): `neutralny`, `skupina` (akcent), `profit` (hotové). */
export function Stitok({ children, ton = 'neutralny' }: { children: ReactNode; ton?: keyof typeof TONY }) {
  return <span className={cx('inline-flex h-6 shrink-0 items-center rounded-md px-1.5 text-xs font-medium', TONY[ton])}>{children}</span>
}
