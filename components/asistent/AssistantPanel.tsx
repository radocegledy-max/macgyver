'use client'

import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { ATRIBUT_VRSTVY, odblokujPozadie, zablokujPozadie } from '@/components/shell/pozadie'
import { AiTag } from '@/components/ui/AiTag'
import { Icon } from '@/components/ui/Icon'
import { useAsistent } from './AsistentKontext'
import { CommandLine } from './CommandLine'
import { PriceSuggestions } from './PriceSuggestions'
import { RelationChecks } from './RelationChecks'
import { WarningList } from './WarningList'

const FOKUSOVATELNE = 'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'

/**
 * Panel „Asistent a kontrola“ (otvára ho tlačidlo „Asistent“ v prvom riadku obsahu, Vzhľad B §3): biela plocha s mäkkým
 * tieňom (tieň má iba panel), nadpis 18 px / 800, časti so štítkom skupiny a zoznamy ako riadky tabuľky v boxe; bez
 * nábehu. Od 768 px panel pri pravom okraji okna (460 px, pevný),
 * ktorý prekrýva časť obsahu, ale skladanie vedľa neho ostáva ovládateľné – nemodálny dialóg (aj „Ukázať riadok“
 * funguje pri otvorenom paneli). Pod 768 px cez celé okno – modálny dialóg vykreslený do `body`: všetko ostatné je
 * `inert` a Tab neopustí panel.
 *
 * Focus do príkazového poľa. Zatvorenie (krížik, Esc) vráti focus na tlačidlo „Asistent“ v lište.
 */
export function AssistantPanel() {
  const { otvoreny, zavri, modalny, prikazRef } = useAsistent()
  if (!otvoreny) return null
  const panel = <Panel modalny={modalny} zavri={zavri} prikazRef={prikazRef} />
  return modalny && typeof document !== 'undefined' ? createPortal(panel, document.body) : panel
}

function Panel({ modalny, zavri, prikazRef }: { modalny: boolean; zavri: () => void; prikazRef: ReturnType<typeof useAsistent>['prikazRef'] }) {
  const ref = useRef<HTMLElement>(null)

  // focus do príkazového poľa pri otvorení (Main:1686)
  useLayoutEffect(() => {
    prikazRef.current?.focus({ preventScroll: true })
  }, [prikazRef])

  // modálny panel (pod 768 px): celý ostatný obsah stránky je nedostupný (čítačky aj Tab)
  useEffect(() => {
    if (!modalny) return
    zablokujPozadie()
    return () => odblokujPozadie()
  }, [modalny])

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
    // <section>, nie <aside> z dizajnu (Main:750): rola dialog na <aside> nie je v ARIA in HTML povolená (axe aria-allowed-role)
    <section
      ref={ref}
      data-rz="asst"
      role="dialog"
      aria-modal={modalny || undefined}
      aria-label="Asistent a kontrola"
      onKeyDown={naKlaves}
      {...(modalny ? { [ATRIBUT_VRSTVY]: '' } : {})}
      className="fixed inset-0 z-50 flex flex-col bg-card md:inset-y-3 md:left-auto md:right-3 md:w-[460px] md:rounded-card md:tien"
    >
      {/* div, nie header: panel na širokej obrazovke nie je v <main> – <header> by bol druhý „banner“ (axe) */}
      <div className="flex items-center gap-3 border-b border-line px-5 py-3">
        <h2 className="text-lg font-extrabold tracking-[-0.01em]">Asistent a kontrola</h2>
        <AiTag />
        <button
          type="button"
          data-rz="asst-x"
          onClick={() => zavri()}
          aria-label="Zavrieť panel"
          className="ml-auto grid size-11 place-items-center rounded-xl text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
        >
          <Icon name="zavriet" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-4">
        <CommandLine />
        <PriceSuggestions />
        <RelationChecks />
        <WarningList />
        <VsetkoVPoriadku />
      </div>
    </section>
  )
}

/** Keď nie je čo ukázať (žiadne návrhy cien, súvislosti ani upozornenia), jedna tichá veta namiesto prázdnych častí. */
function VsetkoVPoriadku() {
  const { navrhyCien, suvislosti, upozornenia } = useAsistent()
  if (navrhyCien.length > 0 || suvislosti.length > 0 || upozornenia.length > 0) return null
  return (
    <p data-rz="asistent-v-poriadku" className="mt-6 rounded-card border border-line px-4 py-3.5 text-ink-2">
      Konfigurátor nemá žiadne upozornenia ani položky bez ceny.
    </p>
  )
}

