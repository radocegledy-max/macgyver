'use client'

import { Pole } from '@/components/modul/Pole'
import { cx } from '@/components/ui/cx'
import { TRIEDA_POLA, TRIEDA_STITKU } from '@/components/ui/Pole'
import type { PoleVymery } from '@/lib/pohlady/vymery'

export type MriezkaVymerProps = {
  polia: readonly PoleVymery[]
  upravy: boolean
  /** potvrdenie hodnoty poľa (výmera zákazky aj bežná výmera, ktorú zákazka ešte nemá) */
  onHodnota: (pole: PoleVymery, text: string) => void
}

/**
 * Jednoduchá mriežka výmer kroku 2 (predloha `jeVymery`: polia `.fld` / `.inp` v mriežke od 240 px, najviac 640 px):
 * štítok s názvom výmery nad poľom, jednotka v poli vpravo. Pole sa správa ako bunky konfigurátora (`Pole` – focus
 * označí text, Enter / Tab potvrdí, Esc vráti, slovenské čísla „72,8“; neplatné číslo sa zahodí). Prístupný názov
 * „Plocha stien v m²“. Iba na čítanie: polia `readonly`.
 */
export function MriezkaVymer({ polia, upravy, onHodnota }: MriezkaVymerProps) {
  return (
    <div data-rz="polia-vymer" className="mt-7 grid max-w-[640px] grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-5">
      {polia.map((p) => (
        <label key={p.kod} data-vymera={p.kod} data-bezna={p.bezna ? '' : undefined} className={cx('flex min-w-0 flex-col gap-1.5', TRIEDA_STITKU)}>
          <span className="wrap-break-word">
            {p.nazov}
            <span className="sr-only"> v {p.mj}</span>
          </span>
          <span className="relative flex items-center">
            <Pole
              kluc={`v:${p.kod}`}
              hodnota={p.hodnota}
              readOnly={!upravy}
              onPotvrd={(text) => onHodnota(p, text)}
              className={cx(TRIEDA_POLA, 'pr-14 font-normal num read-only:bg-card-2')}
            />
            <span aria-hidden="true" className="pointer-events-none absolute right-3.5 text-base font-normal text-ink-2">
              {p.mj}
            </span>
          </span>
        </label>
      ))}
    </div>
  )
}
