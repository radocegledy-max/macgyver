import type { ReactNode } from 'react'
import { Card } from '@/components/ui/Card'
import { cx } from '@/components/ui/cx'

/**
 * DOČASNÝ zástupný blok obrazovky, kým nevznikne jej obsah: nenápadná karta v štýle dizajnu.
 * Zmazať spolu s posledným použitím.
 */
export function Pripravuje({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <Card className={cx('p-5', className)}>
      {children}
      <p className={cx('text-sm text-ink-2', children ? 'mt-2' : undefined)}>Pripravuje sa</p>
    </Card>
  )
}
