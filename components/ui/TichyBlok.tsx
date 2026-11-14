import type { HTMLAttributes, Ref } from 'react'
import { cx } from './cx'

export type TichyBlokProps = HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section' | 'aside' | 'p'
  ref?: Ref<HTMLElement>
}

/**
 * Tichý blok (predloha: plocha #F4F5F7, polomer 14 px, odsadenie 16 × 18 px, bez rámika): vedľajšia informácia alebo
 * ponuka na jednej ploche – „Hotová zostava: …“ s tlačidlom, prázdny stav („V ponuke zatiaľ nič nie je.“), súhrn
 * importu. Rozloženie vnútri (flex, medzery) dopĺňa `className`.
 *
 * ```tsx
 * <TichyBlok className="mt-6 flex flex-wrap items-center justify-between gap-4">
 *   <div><p className="font-semibold">Hotová zostava: WC závesné</p><p className="text-sm text-ink-2">…</p></div>
 *   <Button variant="secondary">Pridať celú zostavu</Button>
 * </TichyBlok>
 * ```
 */
export function TichyBlok({ as = 'div', className, ref, ...rest }: TichyBlokProps) {
  const Prvok = as as 'div'
  return <Prvok ref={ref as Ref<HTMLDivElement> | undefined} className={cx('rounded-card bg-card-2 px-[18px] py-4', className)} {...rest} />
}
