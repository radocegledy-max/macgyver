import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { DvojstupnoveOverenie } from '@/components/ucet/DvojstupnoveOverenie'
import { FormularZmenyHesla } from '@/components/ucet/FormularZmenyHesla'
import { KARTA } from '@/components/ucet/Pole'
import { Relacie, type RelaciaNaZobrazenie } from '@/components/ucet/Relacie'
import { NAZVY_ROL } from '@/lib/auth/role'
import { auth } from '@/lib/auth/server'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { formatCasu, popisZariadenia } from '@/lib/auth/zariadenie'
import { TRASY } from '@/lib/moduly'
import { vidiSpravu } from '@/lib/pohlady/sprava'

export const metadata: Metadata = { title: 'Môj účet' }

/**
 * Môj účet (R20) v shelli aplikácie (horná lišta, pätička): prihlasovacie údaje, zmena hesla, 2FA so záložnými kódmi,
 * prihlásené zariadenia, odhlásenie z ostatných zariadení a odhlásenie. /prihlasenie a /zmena-hesla ostávajú mimo shellu.
 */
export default async function StrankaUctu() {
  const pouzivatel = await vyzadujPouzivatela()
  const zoznam = await auth().api.listSessions({ headers: await headers() })
  // do prehliadača idú iba údaje na zobrazenie (nikdy token relácie)
  const relacie: RelaciaNaZobrazenie[] = zoznam
    .toSorted((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .map((r) => ({
      id: r.id,
      aktualna: r.id === pouzivatel.relaciaId,
      prehliadac: popisZariadenia(r.userAgent),
      ip: r.ipAddress ?? 'IP neznáma',
      posledna: formatCasu(r.updatedAt),
    }))

  return (
    <main data-g="rezia" className="mx-auto max-w-[1400px] px-4 pb-20 pt-4 md:px-6 xl:px-10 xl:pt-6">
      <p className="text-sm font-medium text-ink-2">
        Účet · {NAZVY_ROL[pouzivatel.rola]}
        {vidiSpravu(pouzivatel.rola) && (
          <>
            {' · '}
            <Link href={TRASY.sprava} className="rounded-md underline-offset-2 hover:text-ink hover:underline">
              Správa aplikácie
            </Link>
          </>
        )}
      </p>
      <h1 className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight md:text-[44px]">Môj účet</h1>
      <div className="mt-8 grid items-start gap-4 lg:grid-cols-2">
        <div className="grid gap-4">
          <section aria-labelledby="ucet-udaje" className={KARTA}>
            <h2 id="ucet-udaje" className="font-display text-lg font-bold tracking-tight">
              Prihlasovacie údaje
            </h2>
            <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">
              <dt className="text-ink-2">Meno</dt>
              <dd className="font-semibold">{pouzivatel.meno}</dd>
              <dt className="text-ink-2">E-mail</dt>
              <dd className="break-all font-semibold">{pouzivatel.email}</dd>
              <dt className="text-ink-2">Rola</dt>
              <dd className="font-semibold">{NAZVY_ROL[pouzivatel.rola]}</dd>
            </dl>
          </section>
          <section aria-labelledby="ucet-heslo" className={KARTA}>
            <h2 id="ucet-heslo" className="mb-4 font-display text-lg font-bold tracking-tight">
              Zmena hesla
            </h2>
            <FormularZmenyHesla vynutena={false} />
          </section>
        </div>
        <div className="grid gap-4">
          <section aria-labelledby="ucet-2fa" className={KARTA}>
            <h2 id="ucet-2fa" className="mb-2 font-display text-lg font-bold tracking-tight">
              Dvojstupňové overenie
            </h2>
            <DvojstupnoveOverenie zapnute={pouzivatel.dvojfaktor} />
          </section>
          <section aria-labelledby="ucet-zariadenia" className={KARTA}>
            <h2 id="ucet-zariadenia" className="font-display text-lg font-bold tracking-tight">
              Prihlásené zariadenia
            </h2>
            <Relacie relacie={relacie} />
          </section>
        </div>
      </div>
    </main>
  )
}
