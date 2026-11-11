import { auth } from '../server.ts'
import type { Rola } from '../role.ts'
import { TESTOVACI_POVOD } from '../../db/testy/pomocky.ts'

/** Pomôcky pre integračné testy prihlásenia (požiadavky priamo do handlera Better Auth). */

let poradie = 0
/** Jedinečná IP pre test (obmedzenie pokusov počíta podľa IP a cesty). */
export function novaIp(): string {
  poradie += 1
  return `10.${(poradie >> 16) & 255}.${(poradie >> 8) & 255}.${poradie & 255}`
}

export type MoznostiPoziadavky = {
  metoda?: 'GET' | 'POST'
  telo?: unknown
  cookie?: string
  ip?: string
  povod?: string | null
}

/** Pošle požiadavku priamo do handlera Better Auth (/api/auth/…), ako by prišla cez nginx. */
export async function poziadavkaAuth(cesta: string, moznosti: MoznostiPoziadavky = {}): Promise<Response> {
  const hlavicky = new Headers({ 'x-forwarded-for': moznosti.ip ?? novaIp() })
  if (moznosti.povod !== null) hlavicky.set('origin', moznosti.povod ?? TESTOVACI_POVOD)
  if (moznosti.cookie) hlavicky.set('cookie', moznosti.cookie)
  const metoda = moznosti.metoda ?? (moznosti.telo === undefined ? 'GET' : 'POST')
  if (metoda === 'POST') hlavicky.set('content-type', 'application/json')
  return auth().handler(
    new Request(`${TESTOVACI_POVOD}/api/auth${cesta}`, {
      method: metoda,
      headers: hlavicky,
      body: metoda === 'POST' ? JSON.stringify(moznosti.telo ?? {}) : undefined,
    }),
  )
}

/** Cookies z odpovede vo formáte hlavičky `Cookie` (zlúčené s pôvodnými). */
export function cookiesZOdpovede(odpoved: Response, povodne = ''): string {
  const mapa = new Map<string, string>()
  for (const cast of povodne.split(';')) {
    const [nazov, ...hodnota] = cast.trim().split('=')
    if (nazov) mapa.set(nazov, hodnota.join('='))
  }
  for (const riadok of odpoved.headers.getSetCookie()) {
    const [par, ...atributy] = riadok.split(';')
    const [nazov, ...hodnota] = (par ?? '').trim().split('=')
    if (!nazov) continue
    const zmazat = atributy.some((a) => /^\s*max-age=0\s*$/i.test(a))
    if (zmazat || hodnota.join('=') === '') mapa.delete(nazov)
    else mapa.set(nazov, hodnota.join('='))
  }
  return [...mapa].map(([n, h]) => `${n}=${h}`).join('; ')
}

/** Prihlási používateľa e-mailom a heslom; vráti odpoveď a cookies. */
export async function prihlas(email: string, heslo: string, ip = novaIp()) {
  const odpoved = await poziadavkaAuth('/sign-in/email', { telo: { email, password: heslo }, ip })
  return { odpoved, cookie: cookiesZOdpovede(odpoved), telo: (await odpoved.clone().json().catch(() => null)) as unknown }
}

export type TestovaciPouzivatel = { id: string; email: string; heslo: string; rola: Rola }

/** Založí používateľa priamo cez Better Auth (bez kontroly oprávnení – volanie zo servera). */
export async function zalozTestovacieho(
  rola: Rola,
  moznosti: { email?: string; heslo?: string; musiZmenitHeslo?: boolean } = {},
): Promise<TestovaciPouzivatel> {
  const email = moznosti.email ?? `${rola}-${crypto.randomUUID().slice(0, 8)}@test.sk`
  const heslo = moznosti.heslo ?? 'Heslo-pre-testy-123'
  const { user } = await auth().api.createUser({
    body: {
      email,
      name: `Test ${rola}`,
      password: heslo,
      role: rola,
      data: { musiZmenitHeslo: moznosti.musiZmenitHeslo ?? false, emailVerified: true },
    },
  })
  return { id: user.id, email, heslo, rola }
}
