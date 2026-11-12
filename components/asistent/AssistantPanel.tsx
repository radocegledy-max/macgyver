'use client'

import { animate, utils } from 'animejs'
import { useEffect, useLayoutEffect, type KeyboardEvent } from 'react'
import { AiTag } from '@/components/ui/AiTag'
import { Icon } from '@/components/ui/Icon'
import { useAnime } from '@/lib/anim/useAnime'
import { vycisti } from './anim'
import { useAsistent } from './AsistentKontext'
import { CommandLine } from './CommandLine'
import { PriceSuggestions } from './PriceSuggestions'
import { RelationChecks } from './RelationChecks'
import { WarningList } from './WarningList'

const FOKUSOVATELNE = 'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'

/**
 * Panel „Asistent a kontrola“ (Main:750–832). Od 768 px vysúvací panel vpravo (460 px, `inset-y-3 right-3`), ktorý
 * prekrýva časť obsahu, ale konfigurátor vedľa neho ostáva ovládateľný – nemodálny dialóg (aj „Ukázať riadok“ funguje pri
 * otvorenom paneli). Pod 768 px prekrýva celé prekrytie – modálny dialóg: obsah pod ním je `inert` a Tab neopustí panel.
 *
 * Otvorenie: opacity 0 → 1, x 36 → 0, 240 ms `outCubic` (Main:1685); focus do príkazového poľa. Zatvorenie (krížik,
 * Esc) vráti focus na tlačidlo „Asistent a kontrola“.
 */
export function AssistantPanel() {
  const { otvoreny, zavri, modalny, prikazRef } = useAsistent()
  if (!otvoreny) return null
  return <Panel modalny={modalny} zavri={zavri} prikazRef={prikazRef} />
}

function Panel({ modalny, zavri, prikazRef }: { modalny: boolean; zavri: () => void; prikazRef: ReturnType<typeof useAsistent>['prikazRef'] }) {
  const { ref } = useAnime<HTMLElement>(({ koren }) => {
    utils.set(koren, { opacity: 0, x: 36 })
    // po nábehu inline štýly preč (Main:1685) – `cleanInlineStyles` by vrátil skrytý stav z `utils.set`
    animate(koren, { opacity: 1, x: 0, duration: 240, ease: 'outCubic', onComplete: () => vycisti(koren) })
  }, [])

  // focus do príkazového poľa pri otvorení (Main:1686)
  useLayoutEffect(() => {
    prikazRef.current?.focus({ preventScroll: true })
  }, [prikazRef])

  // modálny panel: obsah prekrytia pod ním je nedostupný (čítačky aj Tab)
  useEffect(() => {
    if (!modalny) return
    const obsah = ref.current?.closest('[data-rz="ovl"]')?.querySelector('[data-rz="ovl-scroll"]')
    if (!obsah) return
    obsah.setAttribute('inert', '')
    return () => obsah.removeAttribute('inert')
  }, [modalny, ref])

  const naKlaves = (e: KeyboardEvent<HTMLElement>) => {
    if (!modalny || e.key !== 'Tab' || !ref.current) return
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
    // <section>, nie <aside> z dizajnu (Main:750): rola dialog na <aside> nie je v ARIA in HTML povolená (axe aria-allowed-role);
    // <section> ju povoľuje a ako sekčný obsah zároveň drží <header> panela mimo landmarku „banner“
    <section
      ref={ref}
      data-rz="asst"
      role="dialog"
      aria-modal={modalny || undefined}
      aria-label="Asistent a kontrola"
      onKeyDown={naKlaves}
      className="absolute inset-0 z-20 flex flex-col bg-card elev-pop @tab:inset-y-3 @tab:left-auto @tab:right-3 @tab:w-[460px] @tab:rounded-3xl"
    >
      <header className="flex items-center gap-3 px-5 pb-3 pt-5">
        <h2 className="font-display text-xl font-bold tracking-tight">Asistent a kontrola</h2>
        <AiTag />
        <button
          type="button"
          data-rz="asst-x"
          onClick={() => zavri()}
          aria-label="Zavrieť panel"
          className="ml-auto grid size-11 place-items-center rounded-xl text-ink-2 hover:bg-card-2"
        >
          <Icon name="zavriet" />
        </button>
      </header>
      <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
        <CommandLine />
        <PriceSuggestions />
        <RelationChecks />
        <WarningList />
      </div>
    </section>
  )
}
