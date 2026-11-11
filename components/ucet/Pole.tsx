'use client'

import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'

/**
 * Pole formulára v štýle dizajnu (Sprievodca, Main.dc.html: popis `text-xs text-ink-2`,
 * pole `h-11 rounded-xl bg-card-2 px-3`). Fokus sa kreslí okolo celého poľa.
 */
type VlastnostiPola = Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'className'> & {
  popis: string
  napoveda?: ReactNode
  doplnok?: ReactNode
  id?: string
}

const OBAL =
  'mt-1 flex h-11 items-center gap-1.5 rounded-xl bg-card-2 px-3 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus'

export function Pole({ popis, napoveda, doplnok, id: vlastneId, ...vstup }: VlastnostiPola) {
  const generovane = useId()
  const id = vlastneId ?? generovane
  const idNapovedy = napoveda ? `${id}-napoveda` : undefined
  return (
    <div>
      <label htmlFor={id} className="block text-xs text-ink-2">
        {popis}
      </label>
      <span className={OBAL}>
        <input
          id={id}
          aria-describedby={idNapovedy}
          className="w-full min-w-0 bg-transparent text-sm focus-visible:outline-none"
          {...vstup}
        />
        {doplnok}
      </span>
      {napoveda ? (
        <p id={idNapovedy} className="mt-1 text-xs text-ink-2">
          {napoveda}
        </p>
      ) : null}
    </div>
  )
}

/** Pole hesla s tlačidlom Zobraziť / Skryť. */
export function PoleHesla(vlastnosti: Omit<VlastnostiPola, 'type' | 'doplnok'>) {
  const [viditelne, setViditelne] = useState(false)
  return (
    <Pole
      {...vlastnosti}
      type={viditelne ? 'text' : 'password'}
      spellCheck={false}
      autoCapitalize="none"
      doplnok={
        <button
          type="button"
          onClick={() => setViditelne((v) => !v)}
          aria-pressed={viditelne}
          aria-label={viditelne ? `Skryť heslo (${vlastnosti.popis})` : `Zobraziť heslo (${vlastnosti.popis})`}
          className="-mr-1.5 h-8 shrink-0 rounded-lg px-2 text-xs font-semibold text-ink-2 hover:bg-card hover:text-ink"
        >
          {viditelne ? 'Skryť' : 'Zobraziť'}
        </button>
      }
    />
  )
}

/** Tiché hlásenie (R28/R42): chyba `error-soft`, úspech `profit-soft`. */
export function Hlasenie({ druh, children }: { druh: 'chyba' | 'uspech' | 'info'; children: ReactNode }) {
  const farby =
    druh === 'chyba'
      ? 'bg-error-soft text-error'
      : druh === 'uspech'
        ? 'bg-profit-soft text-profit'
        : 'bg-warn-soft text-warn-ink'
  return (
    <p role={druh === 'chyba' ? 'alert' : 'status'} className={`rounded-xl px-3 py-2 text-sm font-medium ${farby}`}>
      {children}
    </p>
  )
}

/** Hlavné tlačidlo (Main.dc.html: „Vytvoriť AI plán“). */
export const TLACIDLO_HLAVNE =
  'flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ink px-5 text-sm font-semibold text-bg disabled:cursor-default disabled:opacity-50'

/** Menšie hlavné tlačidlo (Main.dc.html: `h-11 rounded-xl bg-ink px-4 text-sm font-semibold text-bg`). */
export const TLACIDLO_HLAVNE_MALE =
  'inline-flex h-11 items-center justify-center rounded-xl bg-ink px-4 text-sm font-semibold text-bg disabled:cursor-default disabled:opacity-50'

/** Vedľajšie tlačidlo (Main.dc.html: `h-11 rounded-xl bg-card-2 px-4 text-sm font-semibold`). */
export const TLACIDLO_VEDLAJSIE =
  'inline-flex h-11 items-center justify-center rounded-xl bg-card-2 px-4 text-sm font-semibold disabled:cursor-default disabled:opacity-50'

/** Karta (Main.dc.html: `rounded-3xl bg-card p-5 elev-card @tab:p-6`). */
export const KARTA = 'rounded-3xl bg-card p-5 elev-card md:p-6'
