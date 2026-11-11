'use client'

import { useLayoutEffect, type ReactNode, type Ref } from 'react'
import type { Skupina } from '@/lib/moduly'

export type PrekrytieProps = {
  /** Farebný rozsah obsahu (`data-g`): skupina modulu, pri Zhrnutí `rezia`. */
  skupina: Skupina
  children: ReactNode
  /** Obsah mimo posúvanej časti, ukotvený k prekrytiu: plávajúce tlačidlo a panel asistenta (Main:743–832). */
  plavajuce?: ReactNode
  /** Prvok prekrytia – zdieľaný prechod z dlaždice animuje jeho `clip-path` (§6.2). */
  ref?: Ref<HTMLDivElement>
  /** Posúvaná časť – odrolovanie navrch, skok na riadok. */
  posunRef?: Ref<HTMLDivElement>
  'aria-labelledby'?: string
}

/**
 * Prekrytie konfigurátora a Zhrnutia nad rozcestníkom (Main:364–366): `fixed` pod hornou lištou,
 * vlastný zvislý posun, dokument sa medzitým neposúva (`overflow: hidden` na <html>, Main:1089).
 *
 * Prekrytie je kontajner (`@container`) – obsah konfigurátora môže prevziať triedy `@tab:` / `@lap:` /
 * `@desk:` z Main.dc.html doslova. Šírka kontajnera = šírka okna (dokument pod ním posuvník nemá),
 * takže problém z R25 tu nevzniká. Vnútorné odsadenie a šírka obsahu sú z dizajnu.
 *
 * Odchýlka od dizajnu: pod 768 px má lišta druhý riadok s navigáciou (64 + 52 = 116 px), prototyp však
 * prekrytie začína vždy na 64 px – horných 52 px prekrytia (aj tlačidlo „Rozcestník“) by bolo trvalo
 * pod lištou. Preto `top-[116px]` pod 768 px a `top-16` od 768 px.
 */
export function Prekrytie({ skupina, children, plavajuce, ref, posunRef, 'aria-labelledby': labelledBy }: PrekrytieProps) {
  useLayoutEffect(() => {
    const html = document.documentElement
    const predtym = html.style.overflow
    html.style.overflow = 'hidden'
    return () => {
      html.style.overflow = predtym
    }
  }, [])

  return (
    <div
      ref={ref}
      data-rz="ovl"
      data-g={skupina}
      aria-labelledby={labelledBy}
      className="@container fixed inset-x-0 bottom-0 top-[116px] z-40 bg-bg dots md:top-16"
    >
      <div ref={posunRef} data-rz="ovl-scroll" className="absolute inset-0 overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-[1400px] px-4 pb-28 pt-4 @tab:px-6 @desk:px-10">{children}</div>
      </div>
      {plavajuce}
    </div>
  )
}
