import { getSessionCookie } from 'better-auth/cookies'
import { and, eq, gt } from 'drizzle-orm'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { db } from '../db/klient.ts'
import { pouzivatel as tabulkaPouzivatelov, relacia } from '../db/schema/auth.ts'
import { adresaPrihlasenia, CESTA_ZMENY_HESLA, HLAVICKA_CESTY, HLAVICKA_SERVER_ACTION, PREDPONA_COOKIES, tokenRelacieZCookie } from './cesty.ts'
import { KONIEC_PRIHLASENIA } from './hlasky.ts'
import { jeRola, ROLY_S_UPRAVOU, type Rola } from './role.ts'
import { auth } from './server.ts'

/**
 * Serverové stráže pre layouty, stránky, route handlery a server actions.
 * Proxy (`proxy.ts`) iba presmeruje bez cookie relácie – skutočnú kontrolu robia tieto funkcie
 * (Next.js: „Always verify authentication and authorization inside each Server Function“).
 *
 * Neprihlásený → stránka presmeruje na /prihlasenie (s návratom; s cookie relácie, ktorá už neplatí, aj s dôvodom
 * `?dovod=koniec`), dočasné heslo → /zmena-hesla, nedostatočná rola → výnimka {@link ChybaPristupu}.
 *
 * **Server action nikdy nepresmeruje** (kolo k24 a-A3): presmerovanie by v prehliadači zmenilo obrazovku a neuložené
 * zmeny obchodu by zmizli bez slova. Neprihlásený (aj s dočasným heslom) dostane výnimku {@link ChybaPrihlasenia};
 * uloženie (`lib/data/ukladanie.ts`) a čerstvý stav (`lib/data/pritomnost.ts`) sa pýtajú {@link ziskajPouzivatela}
 * a vrátia chybu `neprihlaseny`. Neplatnú cookie v server action nezmaže ani Better Auth (inak by Next.js po akcii
 * obnovil stránku – a tá by presmerovala).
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

/**
 * Prihlásenie skončilo (relácia zanikla, vypršala, účet je deaktivovaný alebo čaká na zmenu hesla) a požiadavka je
 * server action – namiesto presmerovania (kolo k24 a-A3).
 */
export class ChybaPrihlasenia extends Error {
  readonly status = 401
  constructor(sprava = KONIEC_PRIHLASENIA) {
    super(sprava)
    this.name = 'ChybaPrihlasenia'
  }
}

/** Požiadavka je volanie server action (hlavička `Next-Action`). */
function jeServerAction(h: Headers): boolean {
  return h.has(HLAVICKA_SERVER_ACTION)
}

/**
 * Je relácia z cookie v DB platná (nevypršala, používateľ nie je deaktivovaný)? Iba v server action, pred Better Auth:
 * pri neplatnej relácii by Better Auth cookie zmazal a Next.js by po akcii obnovil stránku (kolo k24 a-A3).
 */
async function relaciaZCookiePlati(h: Headers): Promise<boolean> {
  const token = tokenRelacieZCookie(getSessionCookie(h, { cookiePrefix: PREDPONA_COOKIES }))
  if (!token) return false
  const [r] = await db()
    .select({ id: relacia.id })
    .from(relacia)
    .innerJoin(tabulkaPouzivatelov, eq(tabulkaPouzivatelov.id, relacia.userId))
    .where(and(eq(relacia.token, token), gt(relacia.expiresAt, new Date()), eq(tabulkaPouzivatelov.banned, false)))
    .limit(1)
  return r !== undefined
}

/** Načíta reláciu z cookies požiadavky; raz za požiadavku (React `cache`). */
const nacitajPouzivatela = cache(async (): Promise<PrihlasenyPouzivatel | null> => {
  const h = await headers()
  if (jeServerAction(h) && !(await relaciaZCookiePlati(h))) return null
  const vysledok = await auth().api.getSession({ headers: h })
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
 * Vyžaduje prihláseného používateľa. Stránka neprihláseného presmeruje na /prihlasenie (s cookie relácie, ktorá už
 * neplatí, s dôvodom `?dovod=koniec`), používateľa s dočasným heslom na /zmena-hesla (okrem `povolitZmenuHesla` –
 * stránka zmeny hesla). Server action namiesto presmerovania vyhodí {@link ChybaPrihlasenia} (kolo k24 a-A3).
 */
export async function vyzadujPouzivatela(moznosti: { povolitZmenuHesla?: boolean } = {}): Promise<PrihlasenyPouzivatel> {
  const pouzivatel = await nacitajPouzivatela()
  const dokoncene = pouzivatel !== null && (!pouzivatel.musiZmenitHeslo || moznosti.povolitZmenuHesla === true)
  if (dokoncene) return pouzivatel
  const h = await headers()
  if (jeServerAction(h)) throw new ChybaPrihlasenia()
  if (!pouzivatel) redirect(adresaPrihlasenia(h.get(HLAVICKA_CESTY), { koniec: getSessionCookie(h, { cookiePrefix: PREDPONA_COOKIES }) !== null }))
  redirect(CESTA_ZMENY_HESLA)
}

/**
 * Stráž akcie, ktorá vracia dáta bez `Odpoved` (zoznam, detail): stránka a route handler presmerujú ako
 * {@link vyzadujPouzivatela}, server action pri skončenom prihlásení vráti `null` a volajúci vráti prázdny výsledok –
 * výnimka by v prehliadači skončila odpoveďou HTTP 500 (fáza C k24).
 */
export async function pouzivatelAleboNic(): Promise<PrihlasenyPouzivatel | null> {
  try {
    return await vyzadujPouzivatela()
  } catch (e) {
    if (e instanceof ChybaPrihlasenia) return null
    throw e
  }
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
