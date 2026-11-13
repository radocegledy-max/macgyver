import type { HTMLAttributes, ReactNode } from 'react'
import { cx } from '@/components/ui/cx'

export type StrankaProps = HTMLAttributes<HTMLElement> & {
  /** `obsah` = jeden stĺpec do 960 px (predvolené), `siroky` = Správa a tabuľky do 1 200 px */
  sirka?: 'obsah' | 'siroky'
  /** HTML prvok (predvolene `main` – hlavný obsah obrazovky) */
  as?: 'main' | 'div'
  children: ReactNode
}

/**
 * Obal obsahu obrazovky (Koncept 3 §2 Šírka obsahu): stred, najviac 960 px (`siroky` 1 200 px), okraj 24 px (mobil
 * 16 px), hore 40 px (mobil 32 px) a dole 64 px. Spodnú lištu daj **za** tento obal (`SpodnaLista` má plnú šírku).
 *
 * ```tsx
 * <Stranka><HlavickaObrazovky nadpis="Zákazky" … /> … </Stranka>
 * <Stranka sirka="siroky">…Správa…</Stranka>
 * ```
 */
export function Stranka({ sirka = 'obsah', as = 'main', className, children, ...rest }: StrankaProps) {
  const Prvok = as
  return (
    <Prvok className={cx('mx-auto w-full px-4 pb-16 pt-8 md:px-6 md:pt-10', sirka === 'siroky' ? 'max-w-siroky' : 'max-w-obsah', className)} {...rest}>
      {children}
    </Prvok>
  )
}
