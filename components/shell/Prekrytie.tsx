'use client'

import { useCallback, useLayoutEffect, type ReactNode, type Ref } from 'react'
import { usePrekrytiePrechodu } from '@/lib/anim/useSharedTransition'
import type { Skupina } from '@/lib/moduly'

export type PrekrytieProps = {
  /** Farebný rozsah obsahu (`data-g`): skupina modulu, pri Zhrnutí `rezia`. */
  skupina: Skupina
  /** Číslo modulu (1–18, Zhrnutie 19) – zdieľaný prechod z dlaždice a návrat focusu na ňu. */
  cislo?: number
  children: ReactNode
  /** Obsah mimo posúvanej časti, ukotvený k prekrytiu: plávajúce tlačidlo a panel asistenta (Main:743–832). */
  plavajuce?: ReactNode
  /** Prvok prekrytia – zdieľaný prechod z dlaždice animuje jeho `clip-path` (§6.2). */
  ref?: Ref<HTMLDivElement>
  /** Posúvaná časť – odrolovanie navrch, skok na riadok. */
  posunRef?: Ref<HTMLDivElement>
  'aria-labelledby'?: string
}

function nastavRef<T>(ref: Ref<T> | undefined, hodnota: T | null) {
  if (typeof ref === 'function') ref(hodnota)
  else if (ref) ref.current = hodnota
}

/**
 * Prekrytie konfigurátora a Zhrnutia nad rozcestníkom (Main:364–366): `fixed` pod hornou lištou,
 * vlastný zvislý posun, dokument sa medzitým neposúva (`overflow: hidden` na <html>, Main:1089).
 *
 * Prekrytie je kontajner (`@container`) – obsah konfigurátora môže prevziať triedy `@tab:` / `@lap:` /
 * `@desk:` z Main.dc.html doslova. Šírka kontajnera = šírka okna (dokument pod ním posuvník nemá),
 * takže problém z R25 tu nevzniká. Vnútorné odsadenie a šírka obsahu sú z dizajnu.
 *
 * S číslom modulu sa prihlási do zdieľaného prechodu (lib/anim/useSharedTransition): pri otvorení
 * z dlaždice sa roztiahne z nej, pri zatvorení sa do nej zbalí.
 *
 * Odchýlka od dizajnu: pod 1 024 px (Koncept 2, v dizajne pod 768 px) má lišta druhý riadok s navigáciou (64 + 52 = 116 px), prototyp však
 * prekrytie začína vždy na 64 px – horných 52 px prekrytia (aj tlačidlo „Rozcestník“) by bolo trvalo
 * pod lištou. Preto `top-[116px]` pod 1 024 px a `top-16` od 1 024 px (R43).
 *
 * Landmark: prekrytie je `main` – rozcestník (jeho `<main>`) je pod ním `inert`, a klon prekrytia počas zbalenia
 * (useSharedTransition) je `aria-hidden` bez roly, takže `main` je v strome prístupnosti v každom okamihu práve jeden.
 */
export function Prekrytie({ skupina, cislo, children, plavajuce, ref, posunRef, 'aria-labelledby': labelledBy }: PrekrytieProps) {
  const { prekrytie, posun } = usePrekrytiePrechodu(cislo)

  useLayoutEffect(() => {
    const html = document.documentElement
    const predtym = { overflow: html.style.overflow, gutter: html.style.scrollbarGutter }
    // miesto po posuvníku ostane – rozcestník pod prekrytím sa pri zamknutí ani odomknutí neposunie
    // (inak by sa pri klasickom posuvníku preskladal o jeho šírku: posun rozloženia, iná poloha dlaždice).
    // Iba ak dokument posuvník naozaj má (prekrývajúce posuvníky ani skryté v headless miesto nezaberajú).
    if (window.innerWidth > html.clientWidth) html.style.scrollbarGutter = 'stable'
    html.style.overflow = 'hidden'
    return () => {
      html.style.overflow = predtym.overflow
      html.style.scrollbarGutter = predtym.gutter
    }
  }, [])

  const refPrekrytia = useCallback(
    (el: HTMLDivElement | null) => {
      prekrytie(el)
      nastavRef(ref, el)
    },
    [prekrytie, ref],
  )
  const refPosunu = useCallback(
    (el: HTMLDivElement | null) => {
      posun(el)
      nastavRef(posunRef, el)
    },
    [posun, posunRef],
  )

  return (
    <div
      ref={refPrekrytia}
      data-rz="ovl"
      data-g={skupina}
      // hlavný obsah s názvom modulu: rozcestník pod prekrytím je `inert` (PodPrekrytim), takže v strome prístupnosti
      // je aj s otvoreným prekrytím práve jeden `main`; <header> hlavičky modulu tak nie je ďalší „banner“
      role="main"
      aria-labelledby={labelledBy}
      className="@container fixed inset-x-0 bottom-0 top-[116px] z-40 bg-bg dots lg:top-16"
    >
      {/* scroll-padding-bottom: prvok, ktorý dostane focus klávesnicou, sa posunie nad plávajúce tlačidlo asistenta
          (56 px, 20 px od spodku; 96 px) a pod 1 280 px aj nad lepkavý pás súhrnu konfigurátora vedľa neho (128 / 112 px)
          – inak by ostal čiastočne pod nimi (WCAG 2.4.11 / 2.4.12); spodný okraj obsahu (pb-28) dovolí odrolovať aj
          posledný riadok spod tlačidla */}
      <div ref={refPosunu} data-rz="ovl-scroll" className="absolute inset-0 scroll-pb-32 overflow-y-auto overscroll-contain @tab:scroll-pb-28 @desk:scroll-pb-24">
        <div className="mx-auto max-w-[1400px] px-4 pb-28 pt-4 @tab:px-6 @desk:px-10">{children}</div>
      </div>
      {plavajuce}
    </div>
  )
}
