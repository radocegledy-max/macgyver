import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { FormularPrihlasenia } from '@/components/ucet/FormularPrihlasenia'
import { bezpecnyNavrat, CESTA_ZMENY_HESLA } from '@/lib/auth/cesty'
import { ziskajPouzivatela } from '@/lib/auth/straz'

export const metadata: Metadata = { title: 'Prihlásenie' }

export default async function StrankaPrihlasenia({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { spat } = await searchParams
  const navrat = bezpecnyNavrat(typeof spat === 'string' ? spat : null)
  const pouzivatel = await ziskajPouzivatela()
  if (pouzivatel) redirect(pouzivatel.musiZmenitHeslo ? CESTA_ZMENY_HESLA : navrat)

  return (
    <main className="flex flex-1 items-start justify-center pb-20 pt-4 md:items-center md:pt-0">
      <section aria-labelledby="nadpis-prihlasenia" className="w-full max-w-[440px] rounded-3xl bg-card p-5 elev-card md:p-8">
        <p className="text-sm font-medium text-ink-2">Interná aplikácia</p>
        <h1 id="nadpis-prihlasenia" className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight">
          Prihlásenie
        </h1>
        <FormularPrihlasenia spat={navrat} />
      </section>
    </main>
  )
}
