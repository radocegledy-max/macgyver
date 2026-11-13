'use client'

import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react'
import { AiTag } from '@/components/ui/AiTag'
import { Icon } from '@/components/ui/Icon'
import { useAsistent } from './AsistentKontext'
import { CommandLine } from './CommandLine'
import { PriceSuggestions } from './PriceSuggestions'
import { RelationChecks } from './RelationChecks'
import { WarningList } from './WarningList'

const FOKUSOVATELNE = 'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'

/**
 * Panel „Asistent a kontrola“ (otvára ho tlačidlo „Asistent“ v hornej lište, Koncept 3 §3). Od 768 px panel pri pravom
 * okraji okna (460 px, `inset-y-3 right-3`, pevný), ktorý prekrýva časť obsahu, ale konfigurátor vedľa neho ostáva
 * ovládateľný – nemodálny dialóg (aj „Ukázať riadok“ funguje pri otvorenom paneli). Pod 768 px cez celé okno – modálny
 * dialóg: obsah pod ním je `inert` a Tab neopustí panel.
 *
 * Bez nábehu (Koncept 3 §2); focus do príkazového poľa. Zatvorenie (krížik, Esc) vráti focus na tlačidlo „Asistent“
 * v lište.
 */
export function AssistantPanel() {
  const { otvoreny, zavri, modalny, prikazRef } = useAsistent()
  if (!otvoreny) return null
  return <Panel modalny={modalny} zavri={zavri} prikazRef={prikazRef} />
}

function Panel({ modalny, zavri, prikazRef }: { modalny: boolean; zavri: () => void; prikazRef: ReturnType<typeof useAsistent>['prikazRef'] }) {
  const ref = useRef<HTMLElement>(null)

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
      className="fixed inset-0 z-50 flex flex-col bg-card elev-pop @tab:inset-y-3 @tab:left-auto @tab:right-3 @tab:w-[460px] @tab:rounded-card"
    >
      <header className="flex items-center gap-3 px-5 pb-3 pt-5">
        <h2 className="text-lg font-bold">Asistent a kontrola</h2>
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
