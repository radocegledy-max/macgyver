'use client'

import { animate, utils } from 'animejs'
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Icon } from '@/components/ui/Icon'
import { useAnime } from '@/lib/anim/useAnime'

export type PanelProps = {
  /** id nadpisu panela (`aria-labelledby`) – nadpis kreslí obsah */
  nadpisId: string
  /** hlavička panela (nadpis a podnadpis) */
  hlavicka: ReactNode
  onZavri: () => void
  children: ReactNode
  /** `data-rz` na overenie v testoch */
  rz?: string
}

/**
 * Bočný panel Cenníka – modálny `<dialog>` (focus ostáva v paneli, obsah pod ním je `inert`, čítačka ho číta ako
 * dialóg). Od 768 px karta vpravo (560 px, `inset-y-3 right-3` ako panel asistenta), pod tým cez celú obrazovku.
 * Esc a krížik zatvoria panel a vrátia focus na prvok, ktorý ho otvoril; focus po otvorení dostane prvok
 * s `data-autofocus` (nadpis, pole ceny, názov). Nábeh ako panel asistenta (Main:1685):
 * opacity 0 → 1, x 36 → 0, 240 ms `outCubic`; pri obmedzenom pohybe bez animácie.
 */
export function Panel({ nadpisId, hlavicka, onZavri, children, rz }: PanelProps) {
  const dialog = useRef<HTMLDialogElement | null>(null)
  const zavri = useRef(onZavri)
  useEffect(() => {
    zavri.current = onZavri
  }, [onZavri])

  // dialóg sa zavrie hneď (obsah pod ním prestane byť `inert`), React ho odpojí po zmene adresy / stavu
  const zavriHned = () => {
    if (dialog.current?.open) dialog.current.close()
    zavri.current()
  }

  const { ref } = useAnime<HTMLDivElement>(({ koren }) => {
    utils.set(koren, { opacity: 0, x: 36 })
    animate(koren, {
      opacity: 1,
      x: 0,
      duration: 240,
      ease: 'outCubic',
      onComplete: () => {
        koren.style.opacity = ''
        koren.style.transform = ''
      },
    })
  }, [])

  // otvorenie ako modálny dialóg; pri odpojení zavrieť a vrátiť focus tam, odkiaľ sa panel otvoril
  useLayoutEffect(() => {
    const d = dialog.current
    if (!d) return
    const predtym = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (!d.open) d.showModal()
    // React `autoFocus` nepíše atribút, takže showModal by dal focus na prvý prvok (krížik) – cieľ si určí obsah
    d.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      if (d.open) d.close()
      if (predtym?.isConnected) predtym.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={nadpisId}
      data-rz={rz}
      onCancel={(e) => {
        // Esc: stav panela drží obrazovka (adresa) – zavrieť hneď a oznámiť obrazovke
        e.preventDefault()
        zavriHned()
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-visible bg-transparent p-0 text-ink backdrop:bg-black/50 md:left-auto md:right-3 md:top-3 md:h-[calc(100dvh-24px)] md:w-[560px]"
    >
      <div ref={ref} className="flex h-full flex-col bg-card elev-pop md:rounded-3xl">
        <header className="flex items-start gap-3 px-5 pb-3 pt-5 md:px-6">
          <div className="min-w-0 flex-1">{hlavicka}</div>
          <button
            type="button"
            onClick={zavriHned}
            aria-label="Zavrieť panel"
            className="-mr-2 -mt-1 grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 hover:bg-card-2"
          >
            <Icon name="zavriet" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 md:px-6">{children}</div>
      </div>
    </dialog>
  )
}
