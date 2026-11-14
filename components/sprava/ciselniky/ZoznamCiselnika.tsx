'use client'

import { useId, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { TlacidlaPoradia } from './Poradie'
import type { Smer } from './poradie'
import { HLAVICKA_STLPCOV } from './spolocne'

/** Stĺpce od 768 px: poradie · hlavný · vedľajší · stav · Hore/Dole · Upraviť (Admin), bez posledných dvoch (čítanie). */
const STLPCE_UPRAVY = 'md:grid-cols-[32px_minmax(0,0.8fr)_minmax(0,1.4fr)_96px_88px_112px]'
const STLPCE_CITANIE = 'md:grid-cols-[32px_minmax(0,0.8fr)_minmax(0,1.4fr)_96px]'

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
  /** obsah úpravy riadku (pod riadkom na sivom podklade) */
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
 * Zoznam Správy s poradím (merné jednotky, kroky konfigurátora, miestnosti) v pokojnom vzhľade: hlavička stĺpcov
 * malým sivým textom, riadky s linkou; od 768 px stĺpce, pod tým dva riadky. Stav sa ukazuje iba pri neaktívnom
 * zázname. Admin mení poradie tlačidlami Hore / Dole a otvára úpravu riadku pod ním; Rozpočtár vidí iba údaje.
 */
export function ZoznamCiselnika<T>({ kontajner, ...p }: ZoznamCiselnikaProps<T>) {
  const id = useId()
  const stlpce = p.upravy ? STLPCE_UPRAVY : STLPCE_CITANIE
  if (p.polozky.length === 0) {
    return (
      <p role="status" className="rounded-card bg-card-2 px-[18px] py-4 text-sm text-ink-2">
        {p.prazdny}
      </p>
    )
  }
  return (
    <div ref={kontajner} aria-busy={p.uklada || undefined} data-rz="zoznam-ciselnika">
      <div aria-hidden="true" className={cx(HLAVICKA_STLPCOV, 'md:grid', stlpce)}>
        <span>Por.</span>
        <span>{p.stlpce[0]}</span>
        <span>{p.stlpce[1]}</span>
        <span>Stav</span>
        {p.upravy && <span>Poradie</span>}
        {p.upravy && <span />}
      </div>
      <ul aria-label={p.nazov} className="border-b border-line">
        {p.polozky.map((t, i) => {
          const kluc = p.kluc(t)
          const otvoreny = p.otvoreny === kluc
          const aktivna = p.aktivna(t)
          return (
            <li key={kluc} {...{ [`data-${p.atribut}`]: kluc }} className="border-t border-line">
              <div className={cx('grid min-h-11 grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-1 py-2', stlpce)}>
                <span className="row-start-1 text-sm text-ink-2 num md:col-start-1">
                  <span className="sr-only">Poradie </span>
                  {i + 1}.
                </span>
                <span className="col-start-2 row-start-1 min-w-0 md:contents">
                  <span className={cx('block text-[15px] font-semibold [overflow-wrap:anywhere] md:col-start-2 md:row-start-1', aktivna ? 'text-ink' : 'text-ink-2')}>{p.hlavny(t)}</span>
                  <span className="block text-sm text-ink-2 [overflow-wrap:anywhere] md:col-start-3 md:row-start-1 md:text-[15px]">{p.vedlajsi(t)}</span>
                </span>
                {p.upravy && (
                  <span className="col-start-3 row-start-1 self-start md:col-start-6 md:self-center md:justify-self-end">
                    <Button
                      variant="quiet"
                      size="tight"
                      aria-expanded={otvoreny}
                      aria-controls={otvoreny ? `${id}-${i}` : undefined}
                      aria-label={`Upraviť – ${p.popis(t)}`}
                      onClick={() => p.onOtvor(otvoreny ? null : kluc)}
                    >
                      Upraviť
                      <Icon name="chevron" size={16} className={otvoreny ? '-rotate-90' : 'rotate-90'} />
                    </Button>
                  </span>
                )}
                <span className="col-span-2 col-start-2 row-start-2 flex items-center justify-between gap-2 md:contents">
                  <span className="md:col-start-4 md:row-start-1">{!aktivna && <Chip>neaktívna</Chip>}</span>
                  {p.upravy && (
                    <TlacidlaPoradia
                      nazov={p.popis(t)}
                      kluc={kluc}
                      prvy={i === 0}
                      posledny={i === p.polozky.length - 1}
                      onPosun={(smer) => p.posun(i, smer)}
                      className="md:col-start-5 md:row-start-1"
                    />
                  )}
                </span>
              </div>
              {otvoreny && p.upravy && (
                <div id={`${id}-${i}`} className="mb-3 rounded-card bg-card-2 px-[18px] py-4">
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
