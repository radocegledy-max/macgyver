'use client'

import { useId, type ReactNode } from 'react'
import { PrazdnySpravy } from '@/components/sprava/prvky'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { TABULKA } from '@/components/ui/Tabulka'
import { TlacidlaPoradia } from './Poradie'
import type { Smer } from './poradie'

/**
 * Stĺpce od 768 px: poradie · hlavný · vedľajší · stav · Hore/Dole · Upraviť (Admin), bez posledných dvoch (čítanie).
 * Pod 768 px jeden rad: poradie · údaje (hlavný, pod ním vedľajší a stav) · Hore/Dole · Upraviť (ikona).
 */
const STLPCE_UPRAVY = 'md:grid-cols-[28px_minmax(0,0.8fr)_minmax(0,1.4fr)_104px_88px_120px]'
const STLPCE_CITANIE = 'md:grid-cols-[28px_minmax(0,0.8fr)_minmax(0,1.4fr)_104px]'

export type ZoznamCiselnikaProps<T> = {
  /** názov zoznamu pre čítačky („Merné jednotky“) */
  nazov: string
  polozky: readonly T[]
  kluc: (t: T) => string
  /** názov riadku v popisoch tlačidiel („m²“, „Práce búracie“) */
  popis: (t: T) => string
  aktivna: (t: T) => boolean
  /** hlavička stĺpcov: hlavný a vedľajší údaj („Značka“, „Názov“) */
  stlpce: [string, string]
  hlavny: (t: T) => ReactNode
  vedlajsi: (t: T) => ReactNode
  /** Admin: poradie a úprava; Rozpočtár iba číta */
  upravy: boolean
  /** kľúč riadku s otvorenou úpravou */
  otvoreny: string | null
  onOtvor: (kluc: string | null) => void
  /** obsah úpravy riadku (pod riadkom v boxe, na ploche `pas`) */
  editor: (t: T) => ReactNode
  posun: (index: number, smer: Smer) => void
  /** poradie sa práve ukladá (`aria-busy` zoznamu) */
  uklada?: boolean
  /** callback ref zoznamu (návrat focusu po presune) */
  kontajner: (el: HTMLElement | null) => void
  /** text, keď je zoznam prázdny */
  prazdny: ReactNode
  /** atribút riadku pre testy (`data-<atribut>="<kluc>"`) */
  atribut: string
}

/**
 * Zoznam Správy s poradím (merné jednotky, miestnosti, kroky konfigurátora) ako **tabuľka v boxe** Vzhľadu B: box
 * (biela plocha, rámik 1 px, polomer 12 px), hlavička stĺpcov `hlavicka` so štítkami 11 px / 800 verzálkami, riadky
 * s oddeľovačom `line-2`; od 768 px stĺpce, pod tým dva riadky. Stav sa ukazuje iba pri neaktívnom zázname. Admin mení
 * poradie tlačidlami Hore / Dole a otvára úpravu riadku – rozbalí sa pod ním v tom istom boxe (riadok `vybrany`,
 * úprava na ploche `pas`); Rozpočtár vidí iba údaje. Prázdny zoznam je tichý box.
 */
export function ZoznamCiselnika<T>({ kontajner, ...p }: ZoznamCiselnikaProps<T>) {
  const id = useId()
  const stlpce = p.upravy ? STLPCE_UPRAVY : STLPCE_CITANIE
  if (p.polozky.length === 0) return <PrazdnySpravy text={p.prazdny} />
  return (
    <div ref={kontajner} aria-busy={p.uklada || undefined} data-rz="zoznam-ciselnika" className={TABULKA.box}>
      <div aria-hidden="true" className={cx('hidden items-center gap-x-3 px-5 py-2.5 font-extrabold md:grid', TABULKA.hlavicka, stlpce)}>
        <span>Por.</span>
        <span>{p.stlpce[0]}</span>
        <span>{p.stlpce[1]}</span>
        <span>Stav</span>
        {p.upravy && <span>Poradie</span>}
        {p.upravy && <span />}
      </div>
      <ul aria-label={p.nazov}>
        {p.polozky.map((t, i) => {
          const kluc = p.kluc(t)
          const otvoreny = p.otvoreny === kluc
          const aktivna = p.aktivna(t)
          return (
            <li key={kluc} {...{ [`data-${p.atribut}`]: kluc }} className={cx(TABULKA.riadok, otvoreny && TABULKA.vybrany)}>
              <div className={cx('grid min-h-16 items-center gap-x-3 px-5 py-2.5', p.upravy ? 'grid-cols-[28px_minmax(0,1fr)_auto_auto]' : 'grid-cols-[28px_minmax(0,1fr)]', stlpce)}>
                <span className="text-[13px] font-extrabold text-ink-2 num">
                  <span className="sr-only">Poradie </span>
                  {i + 1}.
                </span>
                <span className="min-w-0 md:contents">
                  <span data-hlavny="" className={cx('block text-[15px] font-bold [overflow-wrap:anywhere] md:col-start-2', aktivna ? 'text-ink' : 'text-ink-2')}>
                    {p.hlavny(t)}
                  </span>
                  <span className="block text-[13px] font-medium text-ink-2 [overflow-wrap:anywhere] md:col-start-3 md:text-base md:text-ink">{p.vedlajsi(t)}</span>
                  {!aktivna && (
                    <span className="mt-1 block md:hidden">
                      <Chip>neaktívna</Chip>
                    </span>
                  )}
                </span>
                <span className="hidden md:col-start-4 md:block">{!aktivna && <Chip>neaktívna</Chip>}</span>
                {p.upravy && (
                  <TlacidlaPoradia
                    nazov={p.popis(t)}
                    kluc={kluc}
                    prvy={i === 0}
                    posledny={i === p.polozky.length - 1}
                    onPosun={(smer) => p.posun(i, smer)}
                    className="md:col-start-5"
                  />
                )}
                {p.upravy && (
                  <span className="md:col-start-6 md:justify-self-end">
                    <Button
                      variant="quiet"
                      size="tight"
                      aria-expanded={otvoreny}
                      aria-controls={otvoreny ? `${id}-${i}` : undefined}
                      aria-label={`Upraviť – ${p.popis(t)}`}
                      onClick={() => p.onOtvor(otvoreny ? null : kluc)}
                      className="-mr-2 max-md:size-11 max-md:justify-center max-md:px-0"
                    >
                      <Icon name="ceruzka" size={16} />
                      {/* na mobile iba ikona (názov nesie aria-label) – riadok ostane v jednom rade */}
                      <span className="max-md:hidden">Upraviť</span>
                    </Button>
                  </span>
                )}
              </div>
              {otvoreny && p.upravy && (
                <div id={`${id}-${i}`} className="border-t border-line-2 bg-pas px-5 py-4">
                  {p.editor(t)}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
