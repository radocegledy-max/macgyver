'use client'

import { animate, utils } from 'animejs'
import { useEffect, useId, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ATRIBUT_VRSTVY, odblokujPozadie, zablokujPozadie } from '@/components/shell/pozadie'
import { Icon } from '@/components/ui/Icon'
import { useAnime } from '@/lib/anim/useAnime'
import { PRIORITA_ESC, useEsc } from '@/lib/klavesnica/esc'
import type { Skupina } from '@/lib/kalkulacia'

const FOKUSOVATELNE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export type PanelKonfiguratoraProps = {
  /** tichý riadok nad nadpisom („Zostava“) */
  nadtitul?: ReactNode
  nadpis: ReactNode
  /** veta pod nadpisom (popis zostavy) */
  podnadpis?: ReactNode
  /** farba skupiny modulu (portál je mimo rámu modulu – `data-g` sa musí nastaviť znova) */
  skupina: Skupina
  onZavri: () => void
  /** pätička lepená dole (súčet, hlavné tlačidlo) */
  pata?: ReactNode
  children: ReactNode
  /** `data-rz` panela pre testy */
  rz?: string
}

/**
 * Modálny panel pohľadu Konfigurátor (zostava, uloženie výberu ako zostavy) – vzor panela Správy (Main:750: biela
 * karta `elev-pop` vpravo, od 768 px 560 px s okrajom 12 px, pod 768 px celá obrazovka, stmavené pozadie ako paleta
 * Ctrl K) s pätičkou lepenou dole. `role="dialog"` + `aria-modal`, obsah stránky pod panelom je `inert`, Tab neopustí
 * panel, Esc (spoločná obsluha – nad asistentom a detailom riadku, rozpracované pole ho spotrebuje samo) a krížik
 * zavrú, focus ide na prvok s `data-autofocus` (inak prvý ovládací prvok) a po zatvorení sa vráti tam, odkiaľ sa panel
 * otvoril. Nábeh ako panel asistenta (opacity, x 36 → 0, 240 ms; pri obmedzenom pohybe nič).
 */
export function PanelKonfiguratora(props: PanelKonfiguratoraProps) {
  return typeof document === 'undefined' ? null : createPortal(<Okno {...props} />, document.body)
}

function Okno({ nadtitul, nadpis, podnadpis, skupina, onZavri, pata, children, rz }: PanelKonfiguratoraProps) {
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

  useLayoutEffect(() => {
    const predtym = document.activeElement instanceof HTMLElement ? document.activeElement : null
    zablokujPozadie()
    const panel = ref.current
    const prvy = panel?.querySelector<HTMLElement>('[data-autofocus]') ?? panel?.querySelector<HTMLElement>(FOKUSOVATELNE)
    prvy?.focus({ preventScroll: true })
    return () => {
      odblokujPozadie()
      if (predtym?.isConnected && !panel?.contains(predtym)) predtym.focus({ preventScroll: true })
    }
  }, [ref])

  useEsc(true, PRIORITA_ESC.panel, () => zavri.current())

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
      {...{ [ATRIBUT_VRSTVY]: '' }}
      data-g={skupina}
      data-rz="panel-konfiguratora-pozadie"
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
        aria-describedby={podnadpis ? `${id}-popis` : undefined}
        data-rz={rz}
        onKeyDown={naKlaves}
        className="flex h-full w-full flex-col bg-card text-ink elev-pop md:max-w-[560px] md:rounded-3xl"
      >
        <header className="flex items-start gap-3 px-4 pb-3 pt-4 md:px-5 md:pt-5">
          <div className="min-w-0 flex-1">
            {nadtitul && <p className="text-[13px] font-semibold text-(--g-ink)">{nadtitul}</p>}
            <h2 id={`${id}-nadpis`} className="font-display text-xl font-bold leading-7 tracking-tight [overflow-wrap:anywhere]">
              {nadpis}
            </h2>
            {podnadpis && (
              <p id={`${id}-popis`} className="mt-1 text-sm text-ink-2 [overflow-wrap:anywhere]">
                {podnadpis}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => zavri.current()}
            aria-label="Zavrieť panel"
            className="-mr-2 -mt-1 grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 hover:bg-card-2"
          >
            <Icon name="zavriet" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 md:px-5">{children}</div>
        {pata && <div className="border-t border-line px-4 py-3 md:px-5 md:pb-4">{pata}</div>}
      </section>
    </div>
  )
}
