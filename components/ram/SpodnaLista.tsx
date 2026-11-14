'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { buttonClass } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'

/** Čin v spodnej lište: odkaz (`href`) alebo tlačidlo (`onClick`). */
export type CinListy = {
  /** text tlačidla (predvolene „Späť“ / „Ďalej“) – hlavné s názvom toho, čo nasleduje („Ďalej: Výmery“) */
  text?: ReactNode
  href?: string
  onClick?: () => void
  disabled?: boolean
  /** `data-rz` pre testy */
  rz?: string
}

export type SpodnaListaProps = {
  /** vpravo pred hlavným tlačidlom: krok dozadu (tiché tlačidlo) */
  spat?: CinListy
  /**
   * vľavo: jeden riadok stavu (živá oblasť – čítačka zmenu oznámi), napr. „<strong>2 položky</strong> · <strong>479,02 €</strong>“.
   * Veta je tichá (`ink-2`) ako popis, tmavé sú iba čísla v `strong`. Môže obsahovať aj tiché odkazy skoku („2 bez ceny“)
   * a druhý tichý riadok (interné údaje).
   */
  stav?: ReactNode
  /** tichý popis pred stavom (`ink-2`), napr. „V tomto konfigurátore“, „Vybrané:“ */
  popisStavu?: ReactNode
  /** vpravo: jediné hlavné tlačidlo (48 px, plný akcent, šípka) – „Ďalej: Ostatné práce“, „Ďalej: Ponuka“ */
  dalej?: CinListy
}

/** Späť: tiché tlačidlo 44 px (predloha `.ob` bez rámika). */
const SPAT = buttonClass({ variant: 'quiet', className: 'text-ink' })

function Cin({ cin, hlavny, children }: { cin: CinListy; hlavny: boolean; children: ReactNode }) {
  const trieda = hlavny ? buttonClass({ variant: 'primary', size: 'lg', className: 'max-md:flex-1' }) : SPAT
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
 * Spodná lišta krokov 1 – 3 (Vzhľad B §3, predloha `footer`): lepkavá na spodku okna, biela, linka nad ňou; vľavo stav
 * („V tomto konfigurátore **2 položky** · **479,02 €**“), vpravo tiché **Späť** a hlavné tlačidlo s názvom toho, čo
 * nasleduje (**Ďalej: Ostatné práce**). Na mobile je stav nad tlačidlami (celá šírka), pod ním Späť a hlavné tlačidlo.
 *
 * Použitie: obrazovka ju vloží ako **posledný prvok za svoj obsah, mimo obalu `Stranka`** (lišta má plnú šírku
 * stĺpca obsahu a vnútri ten istý obal ako `Stranka`) – napr. `<><Stranka>…</Stranka><SpodnaLista …/></>`. Lepí sa
 * k spodku okna, kým je obsah stránky vo výreze; na konci stránky stojí pod obsahom (nič neprekryje). Prvok, ktorý
 * dostane focus Tabom, sa neschová pod ňu (`scroll-padding-bottom` v globals.css podľa `data-rz="spodna-lista"`).
 *
 * ```tsx
 * <SpodnaLista spat={{ href: '/' }} stav="Výmery môžete doplniť aj neskôr" dalej={{ text: 'Ďalej: Skladanie', href: skladanie }} />
 * <SpodnaLista popisStavu="V tomto konfigurátore" stav={<><strong>2 položky</strong> · <strong className="text-base">479,02 €</strong></>}
 *   spat={{ onClick: predosly }} dalej={{ text: 'Ďalej: Ostatné práce', onClick: dalsi }} />
 * ```
 */
export function SpodnaLista({ spat, stav, popisStavu, dalej }: SpodnaListaProps) {
  return (
    <section aria-label="Postup v kroku" data-rz="spodna-lista" className="sticky bottom-0 z-30 mt-auto border-t border-line bg-card">
      <div className="flex w-full max-w-[80rem] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 md:min-h-[76px] md:flex-nowrap md:px-6 md:py-3.5 lg:px-10">
        {/* veta stavu je tichá ako popis (`ink-2`); tmavé sú iba zvýraznené čísla (`strong`) */}
        <p role="status" data-rz="stav-listy" className={cx('min-w-0 basis-full text-[14px] font-medium text-ink-2 num md:basis-auto [&_strong]:text-ink')}>
          {popisStavu && <span>{popisStavu} </span>}
          {stav}
        </p>
        <div className="flex w-full items-center gap-2 md:w-auto md:shrink-0">
          {spat && (
            <Cin cin={spat} hlavny={false}>
              {spat.text ?? 'Späť'}
            </Cin>
          )}
          {dalej && (
            <Cin cin={dalej} hlavny>
              {dalej.text ?? 'Ďalej'}
              <Icon name="sipkaVpravo" size={16} strokeWidth={2.4} />
            </Cin>
          )}
        </div>
      </div>
    </section>
  )
}
