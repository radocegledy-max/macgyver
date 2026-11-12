import type { ReactNode } from 'react'
import { KARTA_SPRAVY, NADPIS_KARTY } from '@/components/nastavenia/spolocne'

/** Karta jedného číselníka: nadpis, jedna veta, na čo slúži, voliteľný ovládač (výber konfigurátora) a zoznam. */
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
    <section aria-labelledby={idNadpisu} className={`mt-6 ${KARTA_SPRAVY} max-md:p-3`} data-pcard>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 max-md:px-2 max-md:pt-2">
        <div className="min-w-0 max-w-2xl">
          <h2 id={idNadpisu} className={NADPIS_KARTY}>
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
