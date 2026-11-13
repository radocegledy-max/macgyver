'use client'

import { animate, utils } from 'animejs'
import { useEffect, useId, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ATRIBUT_VRSTVY, odblokujPozadie, zablokujPozadie } from '@/components/shell/pozadie'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { useAnime } from '@/lib/anim/useAnime'

const FOKUSOVATELNE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export type PanelSpravyProps = {
  nadpis: ReactNode
  /** tichý riadok pod nadpisom (napr. posledná zmena) */
  podnadpis?: ReactNode
  onZavri: () => void
  children: ReactNode
  /**
   * obsah má na spodku lepenú pätičku (panel zostavy): posuvná plocha dostane spodné odsadenie posunu, aby prvok, ktorý
   * dostane focus (Tab, potvrdenie s `autoFocus`), nezostal pod pätičkou (WCAG 2.4.11)
   */
  lepenaPata?: boolean
}

/**
 * Panel úpravy v Správe (dodávateľ): modálny dialóg vpravo ako „Asistent a kontrola“ (Main:750 – biela karta
 * `elev-pop`, od 768 px 480 px s okrajom 12 px, pod 768 px celá obrazovka) nad stmaveným pozadím ako paleta Ctrl K.
 *
 * Prístupnosť: `role="dialog"` + `aria-modal`, obsah stránky pod panelom je `inert`, Tab neopustí panel, Esc a
 * krížik zavrú, focus ide na prvé pole (alebo prvok s `data-autofocus`) a po zatvorení sa vráti na tlačidlo, ktoré
 * panel otvorilo. Nábeh ako panel asistenta (opacity, x 36 → 0, 240 ms; pri obmedzenom pohybe nič).
 */

export function PanelSpravy(props: PanelSpravyProps) {
  // panel sa otvára až akciou používateľa (nikdy pri vykreslení na serveri)
  return typeof document === 'undefined' ? null : createPortal(<Panel {...props} />, document.body)
}

function Panel({ nadpis, podnadpis, onZavri, children, lepenaPata = false }: PanelSpravyProps) {
  const id = useId()
  const zavri = useRef(onZavri)
  useEffect(() => {
    zavri.current = onZavri
  }, [onZavri])

  const { ref } = useAnime<HTMLElement>(({ koren: panel }) => {
    utils.set(panel, { opacity: 0, x: 36 })
    animate(panel, {
      opacity: 1,
      x: 0,
      duration: 240,
      ease: 'outCubic',
      onComplete: () => {
        panel.style.opacity = ''
        panel.style.transform = ''
      },
    })
  }, [])

  // obsah stránky pod panelom je nedostupný (čítačky aj Tab); focus dnu, po zatvorení späť
  useLayoutEffect(() => {
    const predtym = document.activeElement instanceof HTMLElement ? document.activeElement : null
    zablokujPozadie()
    const panel = ref.current
    const prvy = panel?.querySelector<HTMLElement>('[data-autofocus]') ?? panel?.querySelector<HTMLElement>('input, textarea, select') ?? panel?.querySelector<HTMLElement>(FOKUSOVATELNE)
    prvy?.focus({ preventScroll: true })
    return () => {
      odblokujPozadie()
      if (predtym?.isConnected && !panel?.contains(predtym)) predtym.focus({ preventScroll: true })
    }
  }, [ref])

  // Esc zavrie panel, aj keď focus nie je v ňom (napr. po kliknutí na pozadie panela)
  useEffect(() => {
    const naEsc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      zavri.current()
    }
    document.addEventListener('keydown', naEsc)
    return () => document.removeEventListener('keydown', naEsc)
  }, [])

  const naKlaves = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Tab' || !ref.current) return
    const prvky = [...ref.current.querySelectorAll<HTMLElement>(FOKUSOVATELNE)].filter((el) => el.offsetParent !== null)
    const prvy = prvky[0]
    const posledny = prvky.at(-1)
    if (!prvy || !posledny) return
    if (e.shiftKey && document.activeElement === prvy) {
      e.preventDefault()
      posledny.focus()
    } else if (!e.shiftKey && document.activeElement === posledny) {
      e.preventDefault()
      prvy.focus()
    }
  }

  return (
    <div
      data-rz="panel-spravy-pozadie"
      {...{ [ATRIBUT_VRSTVY]: '' }}
      className="fixed inset-0 z-[70] flex justify-end bg-black/50 md:p-3"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) zavri.current()
      }}
    >
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-nadpis`}
        data-rz="panel-spravy"
        onKeyDown={naKlaves}
        className="flex h-full w-full flex-col bg-card elev-pop md:max-w-[480px] md:rounded-3xl"
      >
        <header className="flex items-start gap-3 px-5 pb-3 pt-5">
          <div className="min-w-0 flex-1">
            <h2 id={`${id}-nadpis`} className="font-display text-xl font-bold tracking-tight [overflow-wrap:anywhere]">
              {nadpis}
            </h2>
            {podnadpis && <p className="mt-1 text-xs text-ink-3">{podnadpis}</p>}
          </div>
          <button
            type="button"
            onClick={() => zavri.current()}
            aria-label="Zavrieť panel"
            className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 hover:bg-card-2"
          >
            <Icon name="zavriet" />
          </button>
        </header>
        <div className={cx('flex-1 overflow-y-auto overscroll-contain px-5 pb-6', lepenaPata && 'scroll-pb-32')}>{children}</div>
      </section>
    </div>
  )
}
