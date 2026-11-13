'use client'

import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'

/**
 * Pole formulárov účtu v tichom vzhľade Konceptu 3 (ako `components/ui/Pole`: štítok 14 px / 600, box 48 px s rámikom
 * #D9DCE3). Fokus sa kreslí okolo celého poľa (aj s tlačidlom Zobraziť heslo).
 */
type VlastnostiPola = Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'className'> & {
  popis: string
  napoveda?: ReactNode
  doplnok?: ReactNode
  id?: string
}

const OBAL =
  'mt-1.5 flex min-h-12 items-center gap-1.5 rounded-xl bg-card px-3.5 ramik-pola has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus'

export function Pole({ popis, napoveda, doplnok, id: vlastneId, ...vstup }: VlastnostiPola) {
  const generovane = useId()
  const id = vlastneId ?? generovane
  const idNapovedy = napoveda ? `${id}-napoveda` : undefined
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-ink">
        {popis}
      </label>
      <span className={OBAL}>
        <input
          id={id}
          aria-describedby={idNapovedy}
          className="w-full min-w-0 bg-transparent text-base focus-visible:outline-none"
          {...vstup}
        />
        {doplnok}
      </span>
      {napoveda ? (
        <p id={idNapovedy} className="mt-1 text-sm text-ink-2">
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
          className="-mr-2 min-h-9 shrink-0 rounded-lg px-2 text-sm font-semibold text-ink-2 hover:bg-card-2 hover:text-ink"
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

/** Hlavné tlačidlo cez celú šírku (48 px, čierne) – ako `buttonClass({ size: 'xl' })`. */
export const TLACIDLO_HLAVNE =
  'flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink px-5 text-base font-semibold text-bg disabled:cursor-default disabled:opacity-50'

/** Menšie hlavné tlačidlo (44 px). */
export const TLACIDLO_HLAVNE_MALE =
  'inline-flex min-h-11 items-center justify-center rounded-xl bg-ink px-4 text-[15px] font-semibold text-bg disabled:cursor-default disabled:opacity-50'

/** Vedľajšie tlačidlo (44 px, biele s rámikom). */
export const TLACIDLO_VEDLAJSIE =
  'inline-flex min-h-11 items-center justify-center rounded-xl bg-card px-4 text-[15px] font-semibold text-ink ramik-pola hover:bg-card-2 disabled:cursor-default disabled:opacity-50'

/** Karta (biela plocha s rámikom). */
export const KARTA = 'rounded-card bg-card p-5 ramik md:p-6'
