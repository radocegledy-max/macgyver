/**
 * Spoločné pomôcky verejných funkcií lib/data (iba server): zápis s kontrolou práva, cookie aktívnej zákazky
 * a obnovenie serverových komponentov po zmene.
 */
import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { KONIEC_PRIHLASENIA } from '@/lib/auth/hlasky'
import { ChybaPrihlasenia, smieUpravovat, vyzadujPouzivatela, type PrihlasenyPouzivatel } from '@/lib/auth/straz'
import { COOKIE_AKTIVNEJ, hodnotaVolby, PLATNOST_COOKIE_S } from './jadro/aktivna'
import { BEZ_PRAVA, IBA_ADMIN, jeVynimkaNext, odpovedZChyby, type ChybaOdpovede, type Odpoved } from './odpovede'

/** Cookie aktívnej zákazky: iba pre server (httpOnly), cez HTTPS so Secure, rok. */
export function moznostiCookie() {
  const adresa = process.env.BETTER_AUTH_URL || process.env.APP_URL || ''
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production' && adresa.startsWith('https://'),
    path: '/',
    maxAge: PLATNOST_COOKIE_S,
  }
}

/** Zapíše aktívnu zákazku (a verziu; `null` = vždy posledná) do cookie. Iba v server action / route handleri. */
export async function nastavAktivnu(zakazkaId: string, verziaId: string | null): Promise<void> {
  ;(await cookies()).set(COOKIE_AKTIVNEJ, hodnotaVolby({ zakazkaId, verziaId }), moznostiCookie())
}

/** Obnoví serverové komponenty po zmene (mimo požiadavky Next.js – skripty, testy – nie je čo obnovovať). */
export function obnovStranky(): void {
  try {
    revalidatePath('/', 'layout')
  } catch {
    // mimo požiadavky Next.js
  }
}

/**
 * Prihlásený používateľ server action; prihlásenie skončilo → odpoveď s vetou „Prihlásenie skončilo – prihláste sa
 * znova.“ (server action nepresmeruje – kolo k24 a-A3; stránka a route handler presmerujú ako doteraz). Pomocníci
 * Správy a agenta (`sRolou`, `sPravom`, `admin`) ho volajú ako prvý krok – akcia s odpoveďou `Odpoved` tak povie
 * vetu o prihlásení namiesto všeobecnej chyby (fáza C k24).
 */
export async function pouzivatelAkcie(): Promise<PrihlasenyPouzivatel | ChybaOdpovede> {
  try {
    return await vyzadujPouzivatela()
  } catch (e) {
    if (e instanceof ChybaPrihlasenia) return { ok: false, dovod: 'chyba', sprava: KONIEC_PRIHLASENIA }
    throw e
  }
}

/**
 * Zápis s kontrolou práva upravovať (Admin, Rozpočtár; Len na čítanie → `pristup`). Výnimky sa premenia
 * na odpoveď so slovenskou hláškou; presmerovanie Next.js (neprihlásená stránka) prejde.
 */
export async function zapis<T extends object>(
  kde: string,
  akcia: (ktoId: string, pouzivatel: PrihlasenyPouzivatel) => Promise<Odpoved<T>>,
  moznosti: { obnovit?: boolean } = {},
): Promise<Odpoved<T>> {
  const pouzivatel = await pouzivatelAkcie()
  if ('ok' in pouzivatel) return pouzivatel
  if (!(await smieUpravovat(pouzivatel))) return BEZ_PRAVA
  try {
    const vysledok = await akcia(pouzivatel.id, pouzivatel)
    if (vysledok.ok && moznosti.obnovit !== false) obnovStranky()
    return vysledok
  } catch (e) {
    if (jeVynimkaNext(e)) throw e
    return odpovedZChyby(e, kde)
  }
}

/**
 * Akcia správy aplikácie (Nastavenia, Používatelia) – iba rola Admin; Rozpočtár a Len na čítanie dostanú `pristup`
 * so zrozumiteľnou hláškou (nie výnimku). Výnimky ako pri {@link zapis}; `prelozit` premení vlastné chyby
 * (napr. správy používateľov) na hlášku skôr než všeobecný preklad.
 */
export async function akciaAdmina<T extends object>(
  kde: string,
  akcia: (admin: PrihlasenyPouzivatel) => Promise<Odpoved<T>>,
  moznosti: { obnovit?: boolean; prelozit?: (e: unknown) => ChybaOdpovede | null } = {},
): Promise<Odpoved<T>> {
  const pouzivatel = await pouzivatelAkcie()
  if ('ok' in pouzivatel) return pouzivatel
  if (pouzivatel.rola !== 'admin') return IBA_ADMIN
  try {
    const vysledok = await akcia(pouzivatel)
    if (vysledok.ok && moznosti.obnovit !== false) obnovStranky()
    return vysledok
  } catch (e) {
    if (jeVynimkaNext(e)) throw e
    return moznosti.prelozit?.(e) ?? odpovedZChyby(e, kde)
  }
}
