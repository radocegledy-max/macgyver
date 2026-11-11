/**
 * Testy dátovej vrstvy: podstrčená „aktuálna požiadavka“ pre `next/headers` (hlavičky s cookie relácie
 * a úložisko cookies, do ktorého server actions zapisujú cookie aktívnej zákazky – ako prehliadač).
 *
 * V testovacom súbore:
 *   vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)
 */
import { HLAVICKA_CESTY } from '@/lib/auth/cesty'
import { novaIp } from '@/lib/auth/testy/pomocky'

const stav = { relacia: '', cookies: new Map<string, string>(), cesta: '/' }

function hlavicky(): Headers {
  const h = new Headers({ [HLAVICKA_CESTY]: stav.cesta, 'x-forwarded-for': novaIp() })
  const vsetky = [stav.relacia, ...[...stav.cookies].map(([n, v]) => `${n}=${v}`)].filter(Boolean).join('; ')
  if (vsetky) h.set('cookie', vsetky)
  return h
}

const ulozisko = {
  get(nazov: string) {
    const hodnota = stav.cookies.get(nazov)
    return hodnota === undefined ? undefined : { name: nazov, value: hodnota }
  },
  has(nazov: string) {
    return stav.cookies.has(nazov)
  },
  getAll() {
    return [...stav.cookies].map(([name, value]) => ({ name, value }))
  },
  set(nazov: string | { name: string; value: string }, hodnota?: string) {
    if (typeof nazov === 'object') stav.cookies.set(nazov.name, nazov.value)
    else stav.cookies.set(nazov, hodnota ?? '')
  },
  delete(nazov: string) {
    stav.cookies.delete(nazov)
  },
}

export const nextHeaders = {
  headers: async () => hlavicky(),
  cookies: async () => ulozisko,
}

/** Prihlásený používateľ požiadavky (cookie relácie z `prihlas`); `null` = neprihlásený. Cookies aplikácie ostávajú. */
export function prihlasenyAko(cookieRelacie: string | null): void {
  stav.relacia = cookieRelacie ?? ''
}

/** Cookies aplikácie (napr. aktívna zákazka) – nastaviť / vymazať. */
export function cookiesAplikacie(): Map<string, string> {
  return stav.cookies
}

/** Výnimka presmerovania z next/navigation → cieľ (inak výnimku prepustí). */
export async function presmerovanie(akcia: Promise<unknown>): Promise<string | undefined> {
  try {
    await akcia
  } catch (chyba) {
    const digest = (chyba as { digest?: string }).digest
    if (digest?.startsWith('NEXT_REDIRECT')) return digest.split(';')[2]
    throw chyba
  }
  return undefined
}
