'use client'

import { useId, useState } from 'react'
import { Pole } from '@/components/modul/Pole'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import type { KartaVymery as Karta, NavrhZmeny, PolozkaVymery } from '@/lib/pohlady/vymery'
import { CipyVyrazu, EditorVyrazu } from './EditorVyrazu'

export type KartaVymeryProps = {
  karta: Karta
  upravy: boolean
  /** potvrdenie hodnoty zadanej výmery (text poľa) */
  onHodnota: (text: string) => void
  /** klik na naviazanú položku – otvorí Stavbu na riadku (alebo modul položky) */
  onPolozka: (p: PolozkaVymery) => void
  /** uloženie výrazu odvodenej výmery; vráti chybu na zobrazenie pri poli */
  onVyraz: (text: string) => NavrhZmeny
  onOdstran: () => NavrhZmeny
  /** čipy výmer na vloženie do výrazu */
  cipy: { kod: string; text: string }[]
}

/**
 * Karta výmery (Main:220–249): názov, štítok zadaná / odvodená, pole hodnoty v m² (zadaná) alebo výraz z čipov
 * a hodnota (odvodená), počet naviazaných položiek a odkazy na ne.
 *
 * Nad rámec dizajnu (R10): tlačidlo ⋯ (ako detail riadku v Stavbe, Main:516) otvorí pod kartou úpravu – výraz
 * odvodenej výmery s čipmi výmer a odstránenie výmery (použitá výmera sa odstrániť nedá, dôvod je pri tlačidle).
 * Chyba výrazu je tichý riadok `role="status"` (R42).
 */
export function KartaVymery({ karta: v, upravy, onHodnota, onPolozka, onVyraz, onOdstran, cipy }: KartaVymeryProps) {
  const [uprava, setUprava] = useState(false)
  const [chyba, setChyba] = useState<string | null>(null)
  const id = useId()

  return (
    <section data-pcard data-vymera={v.kod} className="rounded-3xl bg-card p-5 elev-card" aria-label={v.nazov}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-lg font-bold tracking-tight">{v.nazov}</h2>
        <span className="flex shrink-0 items-center gap-1">
          <span className="inline-flex h-6 shrink-0 items-center rounded-md bg-card-2 px-1.5 text-xs font-medium text-ink-2">{v.druh}</span>
          {upravy && (
            <button
              type="button"
              onClick={() => {
                setUprava((u) => !u)
                setChyba(null)
              }}
              aria-expanded={uprava}
              aria-controls={`${id}-uprava`}
              aria-label={`Upraviť výmeru ${v.nazov}`}
              className="-my-2.5 -mr-2 grid size-11 place-items-center rounded-xl text-ink-2 hover:bg-card-2"
            >
              <Icon name="viac" />
            </button>
          )}
        </span>
      </div>
      {v.odvodena ? (
        <p className="mt-3 flex min-h-14 flex-wrap items-center gap-1.5 text-sm">
          <CipyVyrazu casti={v.casti} />
          <span className="text-ink-2">=</span>
          <span className="font-display text-[26px] font-extrabold tracking-tight num">{v.hodnota || '—'}</span>
          <span className="text-base text-ink-2">{v.mj}</span>
        </p>
      ) : (
        <label className="mt-3 flex items-center gap-2">
          <span className="sr-only">
            {v.nazov} v {v.mj}
          </span>
          <Pole
            kluc={`v:${v.kod}`}
            hodnota={v.hodnota}
            readOnly={!upravy}
            onPotvrd={onHodnota}
            className="h-14 w-40 rounded-2xl bg-card-2 px-3 text-right font-display text-[26px] font-extrabold tracking-tight num"
          />
          <span className="text-base text-ink-2">{v.mj}</span>
        </label>
      )}
      {v.chyba && !uprava && (
        <p role="status" className="mt-2 rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">
          {v.chyba.sprava}
        </p>
      )}
      <p className="mt-4 text-[13px] font-semibold text-ink-2">{v.pocet}</p>
      <ul className="mt-1 flex flex-col">
        {v.polozky.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => onPolozka(p)}
              className="flex min-h-11 w-full items-center gap-2 rounded-xl px-2 py-1 text-left text-sm hover:bg-card-2"
            >
              <span className="min-w-0 flex-1">{p.nazov}</span>
              <span className="shrink-0 text-xs text-ink-3">{p.tag}</span>
            </button>
          </li>
        ))}
      </ul>

      {uprava && upravy && (
        <div id={`${id}-uprava`} className="mt-3 rounded-2xl bg-card-2 p-3">
          {v.odvodena && (
            <EditorVyrazu
              pociatocny={v.vyraz ?? ''}
              cipy={cipy}
              popis="Výraz"
              tlacidlo="Uložiť výraz"
              onUloz={(text) => {
                const z = onVyraz(text)
                if (z.ok) setUprava(false)
                return z
              }}
              onZrus={() => setUprava(false)}
            />
          )}
          <div className={v.odvodena ? 'mt-3 border-t border-line pt-3' : undefined}>
            <Button
              variant="plain"
              size="sm"
              disabled={v.pouzita !== null}
              aria-describedby={v.pouzita ? `${id}-pouzita` : undefined}
              onClick={() => {
                const z = onOdstran()
                if (!z.ok) setChyba(z.chyba)
              }}
            >
              <Icon name="zavriet" size={14} />
              Odstrániť výmeru
            </Button>
            {v.pouzita && (
              <p id={`${id}-pouzita`} className="mt-1.5 px-1 text-xs text-ink-2">
                {v.pouzita}
              </p>
            )}
            <div role="status">{chyba && <p className="mt-2 rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">{chyba}</p>}</div>
          </div>
        </div>
      )}
    </section>
  )
}
