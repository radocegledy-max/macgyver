import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { adresaPrihlasenia, CESTA_ZMENY_HESLA, HLAVICKA_CESTY } from './cesty.ts'
import { jeRola, ROLY_S_UPRAVOU, type Rola } from './role.ts'
import { auth } from './server.ts'

/**
 * Serverové stráže pre layouty, stránky, route handlery a server actions.
 * Proxy (`proxy.ts`) iba presmeruje bez cookie relácie – skutočnú kontrolu robia tieto funkcie
 * (Next.js: „Always verify authentication and authorization inside each Server Function“).
 *
 * Neprihlásený → presmerovanie na /prihlasenie (s návratom), dočasné heslo → /zmena-hesla,
 * nedostatočná rola → výnimka {@link ChybaPristupu}.
 */

export type PrihlasenyPouzivatel = {
  id: string
  meno: string
  email: string
  rola: Rola
  dvojfaktor: boolean
  musiZmenitHeslo: boolean
  relaciaId: string
}

/** Prihlásený používateľ nemá na akciu oprávnenie (HTTP 403). */
export class ChybaPristupu extends Error {
  readonly status = 403
  constructor(sprava = 'Na túto akciu nemáte oprávnenie.') {
    super(sprava)
    this.name = 'ChybaPristupu'
  }
}

/** Načíta reláciu z cookies požiadavky; raz za požiadavku (React `cache`). */
const nacitajPouzivatela = cache(async (): Promise<PrihlasenyPouzivatel | null> => {
  const vysledok = await auth().api.getSession({ headers: await headers() })
  if (!vysledok) return null
  const { user, session } = vysledok
  // deaktivovaný účet relácie nemá (zanikli pri deaktivácii), ale ak by nejaká ostala, neplatí
  if (user.banned) return null
  if (!jeRola(user.role)) return null
  return {
    id: user.id,
    meno: user.name,
    email: user.email,
    rola: user.role,
    dvojfaktor: Boolean(user.twoFactorEnabled),
    musiZmenitHeslo: Boolean(user.musiZmenitHeslo),
    relaciaId: session.id,
  }
})

/** Prihlásený používateľ alebo `null` (bez presmerovania). */
export async function ziskajPouzivatela(): Promise<PrihlasenyPouzivatel | null> {
  return nacitajPouzivatela()
}

/**
 * Vyžaduje prihláseného používateľa. Neprihláseného presmeruje na /prihlasenie,
 * používateľa s dočasným heslom na /zmena-hesla (okrem `povolitZmenuHesla` – stránka zmeny hesla).
 */
export async function vyzadujPouzivatela(moznosti: { povolitZmenuHesla?: boolean } = {}): Promise<PrihlasenyPouzivatel> {
  const pouzivatel = await nacitajPouzivatela()
  if (!pouzivatel) {
    const cesta = (await headers()).get(HLAVICKA_CESTY)
    redirect(adresaPrihlasenia(cesta))
  }
  if (pouzivatel.musiZmenitHeslo && !moznosti.povolitZmenuHesla) redirect(CESTA_ZMENY_HESLA)
  return pouzivatel
}

/** Vyžaduje jednu z rol; inak {@link ChybaPristupu}. */
export async function vyzadujRolu(...roly: [Rola, ...Rola[]]): Promise<PrihlasenyPouzivatel> {
  const pouzivatel = await vyzadujPouzivatela()
  if (!roly.includes(pouzivatel.rola)) throw new ChybaPristupu()
  return pouzivatel
}

/** Smie používateľ meniť rozpočty? (admin, rozpočtár; nie Len na čítanie ani s dočasným heslom) */
export async function smieUpravovat(pouzivatel?: PrihlasenyPouzivatel | null): Promise<boolean> {
  const p = pouzivatel === undefined ? await nacitajPouzivatela() : pouzivatel
  return p !== null && !p.musiZmenitHeslo && ROLY_S_UPRAVOU.includes(p.rola)
}

/** Vyžaduje právo meniť rozpočty (pre server actions, ktoré zapisujú). */
export async function vyzadujUpravu(): Promise<PrihlasenyPouzivatel> {
  return vyzadujRolu('admin', 'rozpoctar')
}
