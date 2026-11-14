'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { buttonClass } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'

/** Čin v spodnej lište: odkaz (`href`) alebo tlačidlo (`onClick`). */
export type CinListy = {
  /** text tlačidla (predvolene „Späť“ / „Ďalej“) */
  text?: ReactNode
  href?: string
  onClick?: () => void
  disabled?: boolean
  /** `data-rz` pre testy */
  rz?: string
}

export type SpodnaListaProps = {
  /** vľavo: krok dozadu (tiché tlačidlo so šípkou) */
  spat?: CinListy
  /** v strede: jeden riadok stavu (živá oblasť – čítačka zmenu oznámi), napr. „09 Batérie a sanita: 436,13 € · 5 položiek“ */
  stav?: ReactNode
  /** vpravo: jediné hlavné tlačidlo („Ďalej“, „Ďalší konfigurátor“, „Na ponuku“) so šípkou */
  dalej?: CinListy
}

/** Späť: tiché tlačidlo 48 px s malým odsadením (predloha `.btn-q`, padding 0 8 px). */
const SPAT =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-2 text-base font-semibold text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink disabled:cursor-default disabled:opacity-50'

function Cin({ cin, hlavny, children }: { cin: CinListy; hlavny: boolean; children: ReactNode }) {
  const trieda = hlavny ? buttonClass({ variant: 'primary', size: 'lg' }) : SPAT
  if (cin.href !== undefined && !cin.disabled)
    return (
      <Link href={cin.href} data-rz={cin.rz} onClick={cin.onClick} className={trieda}>
        {children}
      </Link>
    )
  return (
    <button type="button" data-rz={cin.rz} onClick={cin.onClick} disabled={cin.disabled} className={trieda}>
      {children}
    </button>
  )
}

/**
 * Spodná lišta krokov 1 – 3 (Koncept 3 §3, predloha `footer`): lepkavá na spodku okna, linka nad ňou, vľavo Späť,
 * v strede stav, vpravo jedno hlavné tlačidlo. Na mobile je stav nad tlačidlami (celá šírka), Späť a Ďalej pod ním.
 *
 * Použitie: obrazovka ju vloží ako **posledný prvok za svoj obsah, mimo obalu so šírkou obsahu** (lišta má plnú šírku
 * a vnútri vlastný obal 960 px) – napr. `<><Stranka>…</Stranka><SpodnaLista …/></>`. Lepí sa k spodku okna, kým je
 * obsah stránky vo výreze; na konci stránky stojí pod obsahom (nič neprekryje). Prvok, ktorý dostane focus Tabom,
 * sa neschová pod ňu (`scroll-padding-bottom` v globals.css podľa `data-rz="spodna-lista"`).
 *
 * ```tsx
 * <SpodnaLista spat={{ href: '/' }} stav="Výmery môžete doplniť aj neskôr" dalej={{ href: skladanie }} />
 * <SpodnaLista spat={{ onClick: predosly }} stav={`${cislo} ${nazov}: ${suma} · ${pocet}`} dalej={{ text: 'Na ponuku', href: '/ponuka' }} />
 * ```
 */
export function SpodnaLista({ spat, stav, dalej }: SpodnaListaProps) {
  return (
    <section aria-label="Postup v kroku" data-rz="spodna-lista" className="sticky bottom-0 z-30 mt-auto border-t border-line bg-bg">
      <div className="mx-auto grid w-full max-w-obsah grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5 md:min-h-[76px] md:gap-x-4 md:px-6">
        <div className="justify-self-start">
          {spat && (
            <Cin cin={spat} hlavny={false}>
              <Icon name="spat" size={18} />
              {spat.text ?? 'Späť'}
            </Cin>
          )}
        </div>
        <p
          role="status"
          data-rz="stav-listy"
          className={cx('order-first col-span-3 min-w-0 text-center text-sm font-semibold num [white-space:normal] md:order-none md:col-span-1 md:text-base')}
        >
          {stav}
        </p>
        <div className="justify-self-end">
          {dalej && (
            <Cin cin={dalej} hlavny>
              {dalej.text ?? 'Ďalej'}
              <Icon name="sipkaVpravo" size={18} />
            </Cin>
          )}
        </div>
      </div>
    </section>
  )
}
