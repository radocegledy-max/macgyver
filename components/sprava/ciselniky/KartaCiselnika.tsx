import type { ReactNode } from 'react'

/**
 * Časť jedného zoznamu Správy (merné jednotky, miestnosti, kroky konfigurátora): nadpis časti (18 px / 700), jedna
 * veta, voliteľný ovládač vpravo a zoznam – bez karty (Koncept 3: časti delia nadpisy, nie karty).
 */
export function KartaCiselnika({
  nadpis,
  popis,
  idNadpisu,
  ovladac,
  children,
}: {
  nadpis: string
  popis: ReactNode
  idNadpisu: string
  ovladac?: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-labelledby={idNadpisu} className="mt-10 first:mt-0">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 max-w-2xl">
          <h2 id={idNadpisu} className="text-lg font-bold leading-7 text-ink">
            {nadpis}
          </h2>
          <p className="mt-1 text-sm text-ink-2">{popis}</p>
        </div>
        {ovladac}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}
