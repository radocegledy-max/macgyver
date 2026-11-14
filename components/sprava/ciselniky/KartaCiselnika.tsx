import type { ReactNode } from 'react'

/**
 * Časť jedného číselníka Správy (merné jednotky, miestnosti) v paneli záložky: nadpis časti je názov záložky (h2 iba
 * pre čítačky – viditeľne ho nesie záložka), jedna tichá veta a zoznam v boxe.
 */
export function KartaCiselnika({
  nadpis,
  popis,
  idNadpisu,
  children,
}: {
  nadpis: string
  popis: ReactNode
  idNadpisu: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={idNadpisu}>
      <h2 id={idNadpisu} className="sr-only">
        {nadpis}
      </h2>
      <p className="min-w-0 max-w-3xl text-[13px] font-medium text-ink-2">{popis}</p>
      <div className="mt-3.5">{children}</div>
    </section>
  )
}
