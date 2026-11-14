'use client'

import { useId, useState } from 'react'
import { flushSync } from 'react-dom'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import type { RiadokRozpoctu } from '@/lib/konfigurator/dynamicky/pohlad'
import type { Operacia } from '@/lib/operacie'

export type PovodnePolozkyProps = {
  /** „Pôvodné položky (51)“ */
  nazov: string
  /** „8 893,58 €“ */
  suma: string
  riadky: readonly RiadokRozpoctu[]
  upravy: boolean
  /** odobratie jednej (✕) – `polozka.odstran` s oznamom a Vrátiť */
  onOdober: (riadok: RiadokRozpoctu) => void
  /** „Odobrať všetky“ – jedna dávka, jeden krok Vrátiť, oznam */
  onOdoberVsetky: () => void
  /** „Upraviť v tabuľke“ (`?pohlad=tabulka`) */
  onTabulka: () => void
  /** „bez ceny“ pri riadku → tabuľkový pohľad na riadok, focus do ceny */
  onBezCeny: (riadok: RiadokRozpoctu) => void
  /** riadky sú v dialógu na mobile – ✕ vždy viditeľné */
  vzdyX?: boolean
  /** skupina je na začiatku rozbalená (predvolene zbalená) */
  predvoleneOtvorene?: boolean
}

/** Tlačidlo ✕ riadku rozpočtu (28 px v cieli 44 px; na zariadení bez myši a v dialógu vždy viditeľné). */
export const X_ROZPOCTU =
  'grid size-11 shrink-0 place-items-center rounded-lg text-ink-2 transition-[opacity,color] duration-150 hover:text-ink focus-visible:opacity-100 [@media(hover:none)]:opacity-100'

/** Riadok rozpočtu: názov (s vzorkou), „q × cena“, suma, ✕. */
export const RIADOK_ROZPOCTU = 'group grid grid-cols-[minmax(0,1fr)_auto_44px] items-start gap-x-2 rounded-lg py-1 pl-2 hover:bg-pas'

/**
 * Skupina „Pôvodné položky (N) · suma“ v rozpočte naživo (rozhodnutie 3, docs/KONFIGURATOR-DYNAMICKY.md §6.3, §8.1):
 * riadky modulu bez `konfigKluc` (staré skladanie, import, vzor, sprievodca, AI, tabuľkový pohľad). Zbalená; rozbalená
 * ukáže nad riadkami „Odobrať všetky“ (jedna dávka s oznamom a Vrátiť, bez potvrdenia) a tiché „Upraviť v tabuľke“
 * a pod nimi riadky so ✕.
 * Riadky sa rátajú do súčtu modulu (engine). Čitateľ a odoslaná verzia: bez ✕ a „Odobrať všetky“.
 */
export function PovodnePolozky({ nazov, suma, riadky, upravy, onOdober, onOdoberVsetky, onTabulka, onBezCeny, vzdyX = false, predvoleneOtvorene = false }: PovodnePolozkyProps) {
  const id = useId()
  const [otvorene, setOtvorene] = useState(predvoleneOtvorene)
  return (
    <section aria-labelledby={`${id}-n`} data-rz="povodne-polozky" data-otvorene={otvorene || undefined} className="mt-2.5 rounded-xl bg-pas ramik">
      <button
        type="button"
        aria-expanded={otvorene}
        aria-controls={`${id}-o`}
        onClick={() => setOtvorene((o) => !o)}
        className="flex min-h-11 w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors duration-150 hover:bg-card-2"
        data-rz="povodne-prepni"
      >
        <Icon name="chevron" size={16} strokeWidth={2.2} className={cx('shrink-0 text-ink-2 transition-transform duration-200', otvorene ? '-rotate-90' : 'rotate-90')} />
        <span id={`${id}-n`} className="min-w-0 flex-1 text-[13px] font-extrabold text-ink">
          {nazov}
        </span>
        <span className="whitespace-nowrap text-[13px] font-bold text-ink num" data-rz="povodne-suma">
          {suma}
        </span>
      </button>
      <div id={`${id}-o`} hidden={!otvorene} className="px-1 pb-2">
        {otvorene && (
          <>
            <p className="px-2 pb-1.5 text-[12.5px] text-ink-2">Z predošlého skladania – rátajú sa do súčtu. Upravujú sa v tabuľke.</p>
            {/* akcie hneď pod vetou – pri 51 riadkoch by na konci zoznamu neboli vidno */}
            <div className="-mt-1 mb-1 flex flex-wrap gap-x-1 px-1" data-rz="akcie-povodnych">
              {upravy && (
                <button
                  type="button"
                  className="min-h-11 rounded-lg px-2 text-[13px] font-bold text-ink-2 underline decoration-1 underline-offset-4 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
                  onClick={() => {
                    flushSync(() => setOtvorene(false))
                    onOdoberVsetky()
                  }}
                  data-rz="odobrat-vsetky-povodne"
                >
                  Odobrať všetky
                </button>
              )}
              <button
                type="button"
                className="min-h-11 rounded-lg px-2 text-[13px] font-bold text-ink-2 underline decoration-1 underline-offset-4 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
                onClick={onTabulka}
                data-rz="povodne-v-tabulke"
              >
                Upraviť v tabuľke
              </button>
            </div>
            <ul className="flex flex-col">
              {riadky.map((r) => (
                <li key={r.id} className={RIADOK_ROZPOCTU} data-rz="riadok-povodny">
                  <span className="min-w-0 pt-1.5 text-[13px] leading-snug">{r.predmet || '(bez názvu)'}</span>
                  <span className="row-span-2 whitespace-nowrap pt-1.5 text-right text-[13px] font-bold num">{r.suma}</span>
                  {upravy ? (
                    <button type="button" className={cx(X_ROZPOCTU, 'row-span-2 -mt-1', !vzdyX && 'opacity-0 group-hover:opacity-100')} aria-label={`Odobrať pôvodnú položku: ${r.predmet}`} title="Odobrať" onClick={() => onOdober(r)} data-rz="odobrat-povodnu">
                      <Icon name="zavriet" size={14} />
                    </button>
                  ) : (
                    <span className="row-span-2" />
                  )}
                  <span className="col-start-1 flex flex-wrap items-center gap-1.5 pb-1 text-xs text-ink-2 num">
                    {r.mnozstvo} ×{' '}
                    {r.cena ?? (
                      <button type="button" onClick={() => onBezCeny(r)} className="-my-2 inline-flex min-h-11 items-center" data-rz="povodna-bez-ceny">
                        <Chip tone="upozornenie">bez ceny</Chip>
                        <span className="sr-only"> – doplniť v tabuľke</span>
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  )
}

/** Operácie „Odobrať všetky“ (jedna dávka): `polozka.odstran` každej pôvodnej položky. */
export function odobratVsetky(kod: string, riadky: readonly Pick<RiadokRozpoctu, 'id'>[]): Operacia[] {
  return riadky.map((r) => ({ typ: 'polozka.odstran', modul: kod, id: r.id }))
}
