import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { FormularZmenyHesla } from '@/components/ucet/FormularZmenyHesla'
import { TlacidloOdhlasenia } from '@/components/ucet/TlacidloOdhlasenia'
import { bezpecnyNavrat, CESTA_UCTU } from '@/lib/auth/cesty'
import { vyzadujPouzivatela } from '@/lib/auth/straz'

export const metadata: Metadata = { title: 'Nastavenie hesla' }

/** Vynútená zmena hesla po prvom prihlásení alebo po resete hesla adminom. */
export default async function StrankaZmenyHesla({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const pouzivatel = await vyzadujPouzivatela({ povolitZmenuHesla: true })
  if (!pouzivatel.musiZmenitHeslo) redirect(CESTA_UCTU)
  const { spat } = await searchParams
  const pokracovat = bezpecnyNavrat(typeof spat === 'string' ? spat : null)

  return (
    <main className="flex flex-1 items-start justify-center pb-20 pt-4 md:items-center md:pt-0">
      <section aria-labelledby="nadpis-zmeny-hesla" className="w-full max-w-[440px] rounded-3xl bg-card p-5 elev-card md:p-8">
        <p className="text-sm font-medium text-ink-2">{pouzivatel.email}</p>
        <h1 id="nadpis-zmeny-hesla" className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight">
          Nastavte si heslo
        </h1>
        <p className="mb-6 mt-2 text-sm text-ink-2">
          Prihlásili ste sa dočasným heslom od administrátora. Pred pokračovaním si nastavte vlastné heslo.
        </p>
        <FormularZmenyHesla vynutena pokracovat={pokracovat} />
        <div className="mt-3 flex justify-end">
          <TlacidloOdhlasenia />
        </div>
      </section>
    </main>
  )
}
