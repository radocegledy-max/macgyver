import type { HTMLAttributes, ReactNode } from 'react'
import { cx } from '@/components/ui/cx'

export type StrankaProps = HTMLAttributes<HTMLElement> & {
  /** HTML prvok (predvolene `main` – hlavný obsah obrazovky) */
  as?: 'main' | 'div'
  children: ReactNode
}

/**
 * Obal obsahu obrazovky (Vzhľad B §3): vpravo od bočného panela, okraj 24 px hore a 40 px po stranách (mobil 16 px,
 * tablet 24 px), šírka obsahu do 1 200 px zarovnaná vľavo, dole 64 px. Prvý riadok obsahu (tichý kontext, Asistent,
 * Vrátiť zmenu, Hľadať) a nadpis kreslí `HlavickaObrazovky` – daj ju ako prvé dieťa. Spodnú lištu daj **za** tento
 * obal (`SpodnaLista` má plnú šírku stĺpca obsahu a ten istý vnútorný obal).
 *
 * ```tsx
 * <Stranka><HlavickaObrazovky nadpis="Zákazky" … /> … </Stranka>
 * <><Stranka>…</Stranka><SpodnaLista … /></>
 * ```
 */
export function Stranka({ as = 'main', className, children, ...rest }: StrankaProps) {
  const Prvok = as
  return (
    <Prvok className={cx('w-full max-w-[80rem] px-4 pb-24 pt-4 md:px-6 md:pt-5 lg:px-10 lg:pb-16 lg:pt-6', className)} {...rest}>
      {children}
    </Prvok>
  )
}
