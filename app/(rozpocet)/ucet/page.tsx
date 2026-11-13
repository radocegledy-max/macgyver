import type { Metadata } from 'next'
import { headers } from 'next/headers'
import type { ReactNode } from 'react'
import { Stranka } from '@/components/ram/Stranka'
import { ButtonLink } from '@/components/ui/Button'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { DvojstupnoveOverenie } from '@/components/ucet/DvojstupnoveOverenie'
import { Relacie, type RelaciaNaZobrazenie } from '@/components/ucet/Relacie'
import { TlacidloOdhlasenia } from '@/components/ucet/TlacidloOdhlasenia'
import { ZmenaHesla } from '@/components/ucet/ZmenaHesla'
import { NAZVY_ROL } from '@/lib/auth/role'
import { auth } from '@/lib/auth/server'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { formatCasu, popisZariadenia } from '@/lib/auth/zariadenie'
import { TRASY } from '@/lib/moduly'
import { vidiSpravu } from '@/lib/pohlady/sprava'

export const metadata: Metadata = { title: 'Môj účet' }

/** Časť stránky: nadpis 18 px / 700 a obsah – časti oddeľuje medzera, nie karta (Koncept 3 §2). */
function Cast({ id, nadpis, children }: { id: string; nadpis: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="text-lg font-bold text-ink">
        {nadpis}
      </h2>
      {children}
    </section>
  )
}

/**
 * Môj účet (R20, Koncept 3 §4.8) v ráme aplikácie: jeden stĺpec (640 px) – hlavička s menom a rolou, potom časti
 * s nadpismi: prihlasovacie údaje, zmena hesla (zbalená za tlačidlom), dvojstupňové overenie so záložnými kódmi,
 * prihlásené zariadenia s odhlásením z ostatných a na konci Odhlásiť sa. Tmavý režim je v ponuke účtu v lište (na
 * stránke nie je). /prihlasenie a /zmena-hesla sú mimo rámu.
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
  const rola = NAZVY_ROL[pouzivatel.rola]

  return (
    <Stranka>
      <div className="max-w-[640px]">
        <HlavickaObrazovky nadpis="Môj účet" popis={`${pouzivatel.meno} · ${rola}`} />

        <Cast id="ucet-udaje" nadpis="Prihlasovacie údaje">
          <dl className="mt-4 grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-8 gap-y-2">
            <dt className="text-ink-2">Meno</dt>
            <dd className="font-semibold">{pouzivatel.meno}</dd>
            <dt className="text-ink-2">E-mail</dt>
            <dd className="font-semibold [overflow-wrap:anywhere]">{pouzivatel.email}</dd>
            <dt className="text-ink-2">Rola</dt>
            <dd className="font-semibold">{rola}</dd>
          </dl>
          {vidiSpravu(pouzivatel.rola) && (
            <ButtonLink href={TRASY.sprava} variant="link" size="tight" className="mt-2 -ml-2">
              Otvoriť Správu
            </ButtonLink>
          )}
        </Cast>

        <Cast id="ucet-heslo" nadpis="Zmena hesla">
          <ZmenaHesla />
        </Cast>

        <Cast id="ucet-2fa" nadpis="Dvojstupňové overenie">
          <DvojstupnoveOverenie zapnute={pouzivatel.dvojfaktor} />
        </Cast>

        <Cast id="ucet-zariadenia" nadpis="Prihlásené zariadenia">
          <Relacie relacie={relacie} />
        </Cast>

        <div className="mt-12">
          <TlacidloOdhlasenia variant="secondary" />
        </div>
      </div>
    </Stranka>
  )
}
