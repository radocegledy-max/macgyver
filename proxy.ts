import { getSessionCookie } from 'better-auth/cookies'
import { NextResponse, type NextRequest } from 'next/server'
import { adresaPrihlasenia, CESTA_PRIHLASENIA, HLAVICKA_CESTY, HLAVICKA_SERVER_ACTION, PREDPONA_COOKIES } from '@/lib/auth/cesty'
import { zostavCsp, vygenerujNonce } from '@/lib/bezpecnost/csp'
import { doveryhodnePovody, povodJeDoveryhodny } from '@/lib/bezpecnost/povod'

/**
 * Proxy (Next.js 16, Node.js runtime) pred každou požiadavkou okrem statických súborov:
 *
 * 1. odmietne nebezpečné požiadavky z cudzieho pôvodu (CSRF pre server actions a formuláre),
 * 2. bez cookie relácie presmeruje na /prihlasenie (API dostane 401) – iba **optimisticky**:
 *    platnosť relácie, rolu a „musí zmeniť heslo“ overujú serverové stráže (lib/auth/straz.ts)
 *    v každom layoute, stránke, route handleri a server action; server action (hlavička `Next-Action`) sa
 *    nepresmeruje – jej stráž vráti chybu a neuložené zmeny v prehliadači ostanú (kolo k24 a-A3),
 * 3. stránkam nastaví CSP s nonce (Next.js nonce pridá svojim skriptom, `x-nonce` číta app/layout.tsx).
 *
 * Bez prihlásenia: /prihlasenie, /api/auth/*, /api/zdravie, /_next/* (statické súbory Next.js), /assets/*.
 */

function jeVerejna(cesta: string): boolean {
  return (
    cesta === CESTA_PRIHLASENIA ||
    cesta.startsWith(`${CESTA_PRIHLASENIA}/`) ||
    cesta === '/offline' ||
    cesta === '/api/zdravie' ||
    cesta === '/api/auth' ||
    cesta.startsWith('/api/auth/')
  )
}

export function proxy(poziadavka: NextRequest) {
  const { pathname, search } = poziadavka.nextUrl
  const api = pathname === '/api' || pathname.startsWith('/api/')

  // 1. cudzí pôvod (vo vývoji je dôveryhodný aj pôvod z hlavičky Host – next dev na 127.0.0.1:PORT)
  const host = poziadavka.headers.get('host')
  const povody = doveryhodnePovody(process.env, host ? `${poziadavka.nextUrl.protocol}//${host}` : undefined)
  if (!povodJeDoveryhodny(poziadavka.method, poziadavka.headers, povody)) {
    return api
      ? NextResponse.json({ chyba: 'Požiadavka z cudzieho pôvodu bola odmietnutá.' }, { status: 403 })
      : new NextResponse('Požiadavka z cudzieho pôvodu bola odmietnutá.', { status: 403 })
  }

  // 2. prihlásenie (iba existencia cookie; overenie relácie robia serverové stráže)
  const serverAction = poziadavka.method === 'POST' && poziadavka.headers.has(HLAVICKA_SERVER_ACTION)
  if (!jeVerejna(pathname) && !serverAction && !getSessionCookie(poziadavka, { cookiePrefix: PREDPONA_COOKIES })) {
    if (api) return NextResponse.json({ chyba: 'Neprihlásený používateľ.' }, { status: 401 })
    return NextResponse.redirect(new URL(adresaPrihlasenia(`${pathname}${search}`), poziadavka.url))
  }

  const hlavicky = new Headers(poziadavka.headers)
  hlavicky.set(HLAVICKA_CESTY, `${pathname}${search}`)
  if (api) return NextResponse.next({ request: { headers: hlavicky } })

  // 3. CSP s nonce pre stránky
  const nonce = vygenerujNonce()
  const csp = zostavCsp({
    nonce,
    vyvoj: process.env.NODE_ENV === 'development',
    https: poziadavka.headers.get('x-forwarded-proto') === 'https' || poziadavka.nextUrl.protocol === 'https:',
  })
  hlavicky.set('x-nonce', nonce)
  hlavicky.set('Content-Security-Policy', csp)
  const odpoved = NextResponse.next({ request: { headers: hlavicky } })
  odpoved.headers.set('Content-Security-Policy', csp)
  return odpoved
}

export const config = {
  matcher: [
    // všetko okrem interných ciest Next.js (_next/static, _next/image, HMR, vývojové nástroje),
    // /assets, PWA Service Workera (/sw.js) a súborov s príponou (ikony, robots.txt, manifest, …)
    '/((?!_next/|__nextjs|assets/|sw\\.js$|.*\\.(?:ico|png|svg|webp|jpg|jpeg|gif|txt|xml|webmanifest|glb|woff2?)$).*)',
  ],
}
