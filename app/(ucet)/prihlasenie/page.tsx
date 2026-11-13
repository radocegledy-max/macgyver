import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { FormularPrihlasenia } from '@/components/ucet/FormularPrihlasenia'
import { bezpecnyNavrat, CESTA_ZMENY_HESLA } from '@/lib/auth/cesty'
import { ziskajPouzivatela } from '@/lib/auth/straz'
import { TRASY } from '@/lib/moduly'

export const metadata: Metadata = { title: 'Prihlásenie' }

export default async function StrankaPrihlasenia({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { spat } = await searchParams
  const navrat = bezpecnyNavrat(typeof spat === 'string' ? spat : null)
  const pouzivatel = await ziskajPouzivatela()
  // domov po prihlásení sú Zákazky (Koncept 3 §4.1); iná stránka, z ktorej prišiel, má prednosť
  if (pouzivatel) redirect(pouzivatel.musiZmenitHeslo ? CESTA_ZMENY_HESLA : navrat === '/' ? TRASY.zakazky : navrat)

  return (
    <main className="flex flex-1 items-start justify-center pb-20 pt-4 md:items-center md:pt-0">
      <section aria-labelledby="nadpis-prihlasenia" className="w-full max-w-[440px] rounded-card bg-card p-5 ramik md:p-8">
        <p className="text-sm font-medium text-ink-2">Interná aplikácia MacGuyver</p>
        <h1 id="nadpis-prihlasenia" className="mt-2 text-[30px] font-bold leading-[1.2] tracking-[-0.01em]">
          Prihlásenie
        </h1>
        <FormularPrihlasenia spat={navrat} />
      </section>
    </main>
  )
}
