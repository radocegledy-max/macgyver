'use client'

import { useId, type ReactNode } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { Stitok } from '@/components/zakazky/spolocne'
import { TlacidlaPoradia } from './Poradie'
import type { Smer } from './poradie'
import { HLAVICKA_STLPCOV } from './spolocne'

/** Stĺpce od 768 px: poradie · hlavný · vedľajší · stav · Hore/Dole · Upraviť (Admin), bez posledných dvoch (čítanie). */
const STLPCE_UPRAVY = 'md:grid-cols-[32px_minmax(0,0.8fr)_minmax(0,1.4fr)_104px_88px_104px]'
const STLPCE_CITANIE = 'md:grid-cols-[32px_minmax(0,0.8fr)_minmax(0,1.4fr)_104px]'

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
 * Zoznam číselníka (merné jednotky, sekcie konfigurátora, miestnosti) v štýle zoznamu používateľov: od 768 px riadok
 * so stĺpcami, pod tým dva riadky (údaje, potom stav a poradie). Admin mení poradie tlačidlami Hore / Dole a otvára
 * úpravu riadku pod ním; Rozpočtár vidí iba údaje.
 */
export function ZoznamCiselnika<T>({ kontajner, ...p }: ZoznamCiselnikaProps<T>) {
  const id = useId()
  const stlpce = p.upravy ? STLPCE_UPRAVY : STLPCE_CITANIE
  if (p.polozky.length === 0) {
    return (
      <p role="status" className="px-2 py-6 text-sm text-ink-2">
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
      <ul aria-label={p.nazov}>
        {p.polozky.map((t, i) => {
          const kluc = p.kluc(t)
          const otvoreny = p.otvoreny === kluc
          const aktivna = p.aktivna(t)
          return (
            <li key={kluc} {...{ [`data-${p.atribut}`]: kluc }} className="border-b border-line last:border-b-0">
              <div
                className={cx(
                  'grid min-h-11 grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-xl px-2 py-2',
                  stlpce,
                  !aktivna && 'opacity-80',
                )}
              >
                <span className="row-start-1 text-[13px] text-ink-3 num md:col-start-1">
                  <span className="sr-only">Poradie </span>
                  {i + 1}.
                </span>
                <span className="col-start-2 row-start-1 min-w-0 md:contents">
                  <span className="block text-sm font-semibold [overflow-wrap:anywhere] md:col-start-2 md:row-start-1">{p.hlavny(t)}</span>
                  <span className="block text-[13px] text-ink-2 [overflow-wrap:anywhere] md:col-start-3 md:row-start-1 md:text-sm md:text-ink">{p.vedlajsi(t)}</span>
                </span>
                {p.upravy && (
                  <span className="col-start-3 row-start-1 self-start md:col-start-6 md:self-center md:justify-self-end">
                    <Button
                      variant="ghost"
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
                  <span className="md:col-start-4 md:row-start-1">{aktivna ? <Badge tone="profit">aktívna</Badge> : <Stitok>neaktívna</Stitok>}</span>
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
                <div id={`${id}-${i}`} className="mx-2 mb-3 rounded-2xl bg-card-2 p-3 md:p-4">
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
