import { db } from '../db/klient.ts'
import { vytvorAuth, type Auth, type NastaveniaAuth } from './konfiguracia.ts'

/**
 * Inštancia Better Auth aplikácie (lenivo, jedna na proces; prežije HMR v `next dev`).
 *
 * Premenné prostredia:
 * - `BETTER_AUTH_URL` – verejná adresa (cookies, pôvod), predvolene `APP_URL`,
 * - `APP_URL` – verejná adresa aplikácie (dôveryhodný pôvod),
 * - `BETTER_AUTH_SECRET` – tajný kľúč (aspoň 32 znakov).
 *
 * Vo vývoji (`next dev`) sa adresa odvodí z požiadavky, ak ide o 127.0.0.1 alebo localhost
 * (vývojový server beží na http://127.0.0.1:PORT, kým .env obsahuje ostrú adresu).
 */
export function nastaveniaZProstredia(env: Record<string, string | undefined> = process.env): Omit<NastaveniaAuth, 'db'> {
  const secret = env.BETTER_AUTH_SECRET
  if (!secret || secret.length < 32) {
    throw new Error('BETTER_AUTH_SECRET chýba alebo je kratší ako 32 znakov.')
  }
  const verejna = env.BETTER_AUTH_URL || env.APP_URL
  const povody = [env.APP_URL, env.BETTER_AUTH_URL].filter((u): u is string => Boolean(u)).map((u) => new URL(u).origin)

  if (env.NODE_ENV === 'development') {
    return {
      secret,
      baseURL: { allowedHosts: ['127.0.0.1:*', 'localhost:*'], protocol: 'http' },
      trustedOrigins: povody,
      bezpecneCookies: false,
    }
  }

  if (!verejna) throw new Error('Chýba BETTER_AUTH_URL alebo APP_URL (verejná adresa aplikácie).')
  const baseURL = new URL(verejna).origin
  return {
    secret,
    baseURL,
    trustedOrigins: [...new Set([baseURL, ...povody])],
    bezpecneCookies: baseURL.startsWith('https://'),
  }
}

const globalne = globalThis as typeof globalThis & { __rozpocetAuth?: Auth }

/** Zdieľaná inštancia Better Auth. */
export function auth(): Auth {
  globalne.__rozpocetAuth ??= vytvorAuth({ db: db(), ...nastaveniaZProstredia() })
  return globalne.__rozpocetAuth
}

/** Zabudne inštanciu (testy po zmene prostredia). */
export function zabudniAuth(): void {
  globalne.__rozpocetAuth = undefined
}
