'use client'

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cx } from './cx'

/** Prvky, ktoré berú focus Tabom (vypnuté nie; `aria-disabled` áno – ostávajú zastávkou ako inde v aplikácii). */
const FOKUSOVATELNE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Pasca focusu: kam ide focus po Tab (Shift+Tab = `spat`) z prvku `aktivny` medzi prvkami potvrdenia. Z posledného
 * na prvý, z prvého na posledný, z prvku mimo zoznamu na prvý (posledný); medzi nimi `null` = posun nechá prehliadaču.
 */
export function cielPasce<T>(prvky: readonly T[], aktivny: T | null, spat: boolean): T | null {
  if (prvky.length === 0) return null
  const prvy = prvky[0] as T
  const posledny = prvky[prvky.length - 1] as T
  const i = aktivny === null ? -1 : prvky.indexOf(aktivny)
  if (i === -1) return spat ? posledny : prvy
  if (spat && i === 0) return posledny
  if (!spat && i === prvky.length - 1) return prvy
  return null
}

/** To, čo návrat focusu potrebuje vedieť o prvku (v testoch stačí náhrada bez DOM). */
export type CielFocusu = { isConnected: boolean; focus: (moznosti?: FocusOptions) => void; matches?: (selektor: string) => boolean }

const pouzitelny = (x: CielFocusu | null | undefined): x is CielFocusu => !!x && x.isConnected && !(x.matches?.(':disabled') ?? false)

/**
 * Kam vrátiť focus po zatvorení potvrdenia: nikam, ak ho miesto medzitým presunulo samo (`aktivny` je pripojený prvok
 * mimo `<body>`); inak na prvok, ktorý potvrdenie otvoril, a ak ten zanikol (tlačidlo nahradené potvrdením), na
 * náhradný cieľ miesta (`navrat`).
 */
export function cielNavratu(
  aktivny: { isConnected: boolean } | null,
  telo: unknown,
  otvoril: CielFocusu | null,
  navrat?: () => CielFocusu | null | undefined,
): CielFocusu | null {
  if (aktivny !== null && aktivny !== telo && aktivny.isConnected) return null
  if (pouzitelny(otvoril)) return otvoril
  const nahrada = navrat?.()
  return pouzitelny(nahrada) ? nahrada : null
}

export type PotvrdenieProps = {
  /** otázka – názov dialógu (`aria-labelledby`) */
  otazka: ReactNode
  /** vysvetlenie pod otázkou – popis dialógu (`aria-describedby`) */
  popis?: ReactNode
  /** Zrušiť / Nechať; volá ho aj Esc */
  onZrus: () => void
  /** tlačidlá (prvé s `autoFocus` dostane focus pri otvorení – ako doteraz na danom mieste) */
  children: ReactNode
  /** okraj nad potvrdením (`mt-2`, `mt-3`) */
  className?: string
  /** trieda otázky navyše (napr. `wrap-break-word` pri dlhom názve) */
  triedaOtazky?: string
  /** kam vrátiť focus, ak prvok, ktorý potvrdenie otvoril, medzitým zanikol (tlačidlo nahradené potvrdením) */
  navrat?: () => HTMLElement | null | undefined
  rz?: string
}

/**
 * Potvrdenie nevratnej akcie v riadku alebo paneli (žltý blok s otázkou, vysvetlením a tlačidlami) ako modálny
 * `alertdialog` podľa WAI-ARIA: `aria-modal`, názov a popis, pasca focusu (Tab a Shift+Tab ostávajú v potvrdení),
 * Esc = zrušiť (nezavrie panel ani prekrytie pod ním) a po zatvorení sa focus vráti na prvok, ktorý potvrdenie otvoril
 * (ak zanikol, na `navrat`; ak ho miesto presunulo samo – napr. na ďalšiu sekciu po odstránení –, nechá ho tam).
 * Počiatočný focus určuje miesto (`autoFocus` na tlačidle). Vzhľad je rovnaký vo všetkých ôsmich potvrdeniach.
 */
export function Potvrdenie({ otazka, popis, onZrus, children, className, triedaOtazky, navrat, rz }: PotvrdenieProps) {
  const id = useId()
  const ref = useRef<HTMLDivElement>(null)
  // prvok s focusom pred prvým vykreslením = ten, ktorý potvrdenie otvoril (autoFocus tlačidla ho pri pripojení presunie)
  const [otvoril] = useState<Element | null>(() => (typeof document === 'undefined' ? null : document.activeElement))
  const navratRef = useRef(navrat)
  useLayoutEffect(() => {
    navratRef.current = navrat
  })

  useLayoutEffect(() => {
    const koren = ref.current
    return () => {
      // potvrdenie sa zatvára s focusom vo vnútri (zmizne s ním): po prekreslení ho vrátiť – ak ho miesto nepresunulo
      if (!koren?.contains(document.activeElement)) return
      requestAnimationFrame(() => {
        const ciel = cielNavratu(document.activeElement, document.body, otvoril instanceof HTMLElement ? otvoril : null, () => navratRef.current?.())
        ciel?.focus()
      })
    }
  }, [otvoril])

  const klaves = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      // iba potvrdenie – nie panel, dialóg ani prekrytie konfigurátora, v ktorom je
      e.preventDefault()
      e.stopPropagation()
      onZrus()
      return
    }
    if (e.key !== 'Tab' || !ref.current) return
    const prvky = [...ref.current.querySelectorAll<HTMLElement>(FOKUSOVATELNE)].filter((x) => x.getClientRects().length > 0)
    const ciel = cielPasce(prvky, document.activeElement instanceof HTMLElement ? document.activeElement : null, e.shiftKey)
    if (ciel) {
      e.preventDefault()
      ciel.focus()
    }
  }

  return (
    <div
      ref={ref}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={`${id}-otazka`}
      aria-describedby={popis ? `${id}-popis` : undefined}
      data-rz={rz}
      onKeyDown={klaves}
      className={cx('rounded-card bg-warn-soft p-4 text-warn-ink', className)}
    >
      <p id={`${id}-otazka`} className={cx('text-[14px] font-extrabold', triedaOtazky)}>
        {otazka}
      </p>
      {popis && (
        <p id={`${id}-popis`} className="mt-1 text-sm font-medium">
          {popis}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">{children}</div>
    </div>
  )
}
