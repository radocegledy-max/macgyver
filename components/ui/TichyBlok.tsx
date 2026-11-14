import type { HTMLAttributes, Ref } from 'react'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'

export type TichyBlokProps = HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section' | 'aside' | 'p'
  /**
   * Ikona v akcentovej dlaždici 40 px vľavo (predloha „Hotová zostava“: `vrstvy`). S ňou je blok riadok flex – deti
   * idú za dlaždicu (text `flex-[1_1_320px]`, tlačidlo vpravo) a zalomia sa pod ňu na úzkej obrazovke.
   */
  ikona?: IconName
  ref?: Ref<HTMLElement>
}

/**
 * Box zostavy a tichý blok Vzhľadu B (predloha „Hotová zostava · Maľovanie bytu“): biely box s rámikom 1 px, polomer
 * 12 px. S `ikona` je to riadok – akcentová dlaždica 40 px s ikonou, text (tučný nadpis 800 a tichá veta 13 px)
 * a vedľajšie tlačidlo vpravo. Bez ikony je to box s odsadením 16 × 18 px pre vedľajšiu informáciu – prázdny stav
 * („Zatiaľ tu nie je žiadna zákazka“), súhrn importu. Rozloženie detí dopĺňa `className`.
 *
 * ```tsx
 * <TichyBlok ikona="vrstvy" className="mt-5">
 *   <div className="min-w-0 flex-[1_1_320px]">
 *     <p className="font-extrabold">Hotová zostava · Maľovanie bytu</p>
 *     <p className="text-sm text-ink-2">Penetrácia a biela maľba stien a stropov, množstvá z výmer zákazky.</p>
 *   </div>
 *   <Button variant="secondary">Pridať zostavu</Button>
 * </TichyBlok>
 * <TichyBlok as="section" className="mt-6">…prázdny stav…</TichyBlok>
 * ```
 */
export function TichyBlok({ as = 'div', ikona, className, children, ref, ...rest }: TichyBlokProps) {
  const Prvok = as as 'div'
  if (!ikona) return <Prvok ref={ref as Ref<HTMLDivElement> | undefined} className={cx('rounded-card bg-card px-[18px] py-4 ramik', className)} {...rest}>{children}</Prvok>
  return (
    <Prvok ref={ref as Ref<HTMLDivElement> | undefined} className={cx('flex flex-wrap items-center gap-3.5 rounded-card bg-card py-3 pl-4 pr-3 ramik', className)} {...rest}>
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-ink">
        <Icon name={ikona} />
      </span>
      {children}
    </Prvok>
  )
}
