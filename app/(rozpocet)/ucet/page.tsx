import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { BoxCasti, TeloBoxu } from '@/components/nastavenia/spolocne'
import { Stranka } from '@/components/ram/Stranka'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { DvojstupnoveOverenie } from '@/components/ucet/DvojstupnoveOverenie'
import { Relacie, type RelaciaNaZobrazenie } from '@/components/ucet/Relacie'
import { TlacidloOdhlasenia } from '@/components/ucet/TlacidloOdhlasenia'
import { ZmenaHesla } from '@/components/ucet/ZmenaHesla'
import { NAZVY_ROL } from '@/lib/auth/role'
import { auth } from '@/lib/auth/server'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { formatCasu, popisZariadenia } from '@/lib/auth/zariadenie'

export const metadata: Metadata = { title: 'Môj účet' }

/** Iniciály mena do kruhu (ako v bočnom paneli): „Peter Vozár“ → „PV“. */
function inicialy(meno: string): string {
  return meno
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((c) => c.charAt(0).toLocaleUpperCase('sk'))
    .join('')
}

/**
 * Môj účet (R20, Vzhľad B §4.8) v ráme aplikácie: časti v boxoch – Prihlasovacie údaje (kruh s iniciálami, meno,
 * rola, e-mail a Odhlásiť sa; od 1 280 px úzky stĺpec vpravo, inak hore), Zmena hesla (zbalená za tlačidlom),
 * Dvojstupňové overenie so záložnými kódmi a Prihlásené zariadenia (tabuľka s odhlásením z ostatných). Tmavý režim je
 * v ponuke účtu v paneli (na stránke nie je). /prihlasenie a /zmena-hesla sú mimo rámu.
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
      <HlavickaObrazovky nadpis="Môj účet" popis={`${pouzivatel.meno} · ${rola}`} />
      <div className="mt-6 grid items-start gap-x-5 gap-y-8 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* identita prvá v poradí čítania (na úzkej obrazovke hore), od 1 280 px úzky stĺpec vpravo */}
        <BoxCasti id="ucet-udaje" nadpis="Prihlasovacie údaje" popis="Meno, rola a e-mail na prihlásenie." className="xl:col-start-2 xl:row-start-1">
          <TeloBoxu>
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-accent-soft text-[15px] font-extrabold text-accent-ink">
                {inicialy(pouzivatel.meno)}
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-bold text-ink [overflow-wrap:anywhere]">{pouzivatel.meno}</span>
                <span className="block text-sm font-medium text-ink-2">{rola}</span>
              </span>
            </div>
            <dl className="mt-4 border-y border-line-2">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5">
                <dt className="text-sm font-medium text-ink-2">E-mail</dt>
                <dd className="min-w-0 font-semibold [overflow-wrap:anywhere]">{pouzivatel.email}</dd>
              </div>
            </dl>
            <div className="mt-4">
              <TlacidloOdhlasenia variant="secondary" plnaSirka />
            </div>
          </TeloBoxu>
        </BoxCasti>

        <div className="grid min-w-0 gap-8 xl:col-start-1 xl:row-start-1">
          <BoxCasti id="ucet-heslo" nadpis="Zmena hesla" popis="Heslo na prihlásenie do aplikácie.">
            <ZmenaHesla />
          </BoxCasti>

          <BoxCasti id="ucet-2fa" nadpis="Dvojstupňové overenie">
            <DvojstupnoveOverenie zapnute={pouzivatel.dvojfaktor} />
          </BoxCasti>

          <BoxCasti id="ucet-zariadenia" nadpis="Prihlásené zariadenia" popis="Kde ste prihlásení – prehliadač, IP adresa a posledná aktivita.">
            <Relacie relacie={relacie} />
          </BoxCasti>
        </div>
      </div>
    </Stranka>
  )
}
