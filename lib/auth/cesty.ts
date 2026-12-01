/**
 * Cesty prihlásenia a bezpečné presmerovanie späť (zdieľa proxy, serverové stráže aj klient).
 */

export const CESTA_PRIHLASENIA = '/prihlasenie'
export const CESTA_ZMENY_HESLA = '/zmena-hesla'
export const CESTA_UCTU = '/ucet'

/** Predpona cookies Better Auth (`rozpocet.session_token`, cez HTTPS `__Secure-rozpocet.session_token`). */
export const PREDPONA_COOKIES = 'rozpocet'

/** Hlavička, do ktorej proxy zapíše cestu požiadavky (pre návrat po prihlásení). */
export const HLAVICKA_CESTY = 'x-rozpocet-cesta'

/** Hlavička, ktorou Next.js označí volanie server action (proxy ju bez cookie nepresmeruje, stráž nepresmeruje). */
export const HLAVICKA_SERVER_ACTION = 'next-action'

/**
 * Token relácie z hodnoty cookie Better Auth (podpísaná „token.podpis“, v cookie zakódovaná – better-call
 * `signCookieValue`). Podpis sa tu neoveruje: token slúži iba na zistenie, že relácia v DB už nie je (kolo k24 a-A3);
 * platnú reláciu overí Better Auth aj s podpisom. Bez tokenu `null`.
 */
export function tokenRelacieZCookie(hodnota: string | null | undefined): string | null {
  if (!hodnota) return null
  let text = hodnota
  try {
    text = decodeURIComponent(hodnota)
  } catch {
    // nie je zakódovaná
  }
  const bodka = text.lastIndexOf('.')
  const token = bodka < 0 ? text : text.slice(0, bodka)
  return token.length > 0 ? token : null
}

/**
 * Overí cieľ návratu po prihlásení: iba relatívna cesta v rámci aplikácie
 * (nie `//cudzia.sk`, nie `/\cudzia.sk`, nie schéma), inak `/`.
 */
export function bezpecnyNavrat(hodnota: string | null | undefined): string {
  if (!hodnota || hodnota.length > 2_000) return '/'
  if (!hodnota.startsWith('/') || hodnota.startsWith('//') || hodnota.startsWith('/\\')) return '/'
  if (/[\u0000-\u001f\u007f]/.test(hodnota)) return '/'
  try {
    const url = new URL(hodnota, 'http://rozpocet.invalid')
    if (url.origin !== 'http://rozpocet.invalid') return '/'
    // po prihlásení sa nevraciame na samotné prihlásenie
    if (url.pathname === CESTA_PRIHLASENIA) return '/'
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return '/'
  }
}

/** Dôvod prihlásenia v adrese (`?dovod=koniec`): relácia skončila (reset hesla, deaktivácia, odhlásenie inde, 7 dní). */
export const DOVOD_KONIEC = 'koniec'

/**
 * Adresa prihlásenia s návratom na pôvodnú cestu. `koniec` = prihlásenie skončilo (stránka mala cookie relácie, ktorá
 * už neplatí) – prihlásenie povie prečo (kolo k24 a-A3).
 */
export function adresaPrihlasenia(navrat: string | null | undefined, { koniec = false }: { koniec?: boolean } = {}): string {
  const ciel = bezpecnyNavrat(navrat)
  const casti = [ciel === '/' ? null : `spat=${encodeURIComponent(ciel)}`, koniec ? `dovod=${DOVOD_KONIEC}` : null].filter(Boolean)
  return casti.length > 0 ? `${CESTA_PRIHLASENIA}?${casti.join('&')}` : CESTA_PRIHLASENIA
}

/** E-mail z adresy prihlásenia: iba v platnom tvare a rozumnej dĺžke, inak `null` (nič sa nepredvyplní). */
function emailZAdresy(hodnota: string | null | undefined): string | null {
  const email = hodnota?.trim() ?? ''
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null
}

/**
 * Prihlásenie v novej karte (kolo k24 a-A3 – „Prihlásenie skončilo – zmeny sa neuložili · Prihlásiť sa“): dôvod koniec,
 * `karta=nova` (po prihlásení povie „vráťte sa do pôvodnej karty“) a e-mail, ktorý pôvodná karta pozná.
 */
export function adresaPrihlaseniaVNovejKarte(email: string | null | undefined): string {
  const parametre = new URLSearchParams({ dovod: DOVOD_KONIEC, karta: 'nova' })
  const e = emailZAdresy(email)
  if (e) parametre.set('email', e)
  return `${CESTA_PRIHLASENIA}?${parametre.toString()}`
}

export type ParametrePrihlasenia = {
  /** bezpečný návrat po prihlásení (`/` = domov) */
  spat: string
  /** prihlásenie skončilo – veta „Prihlásenie skončilo – prihláste sa znova.“ */
  koniec: boolean
  /** prihlásenie z pôvodnej karty s neuloženými zmenami – po prihlásení „vráťte sa do pôvodnej karty“ */
  novaKarta: boolean
  /** e-mail na predvyplnenie (iba platný tvar) */
  email: string | null
}

/** Parametre adresy prihlásenia a vynútenej zmeny hesla (`searchParams` stránky) – čo prehliadač pošle, sa overí. */
export function parametrePrihlasenia(p: Record<string, string | string[] | undefined>): ParametrePrihlasenia {
  const text = (k: string) => (typeof p[k] === 'string' ? p[k] : null)
  return { spat: bezpecnyNavrat(text('spat')), koniec: text('dovod') === DOVOD_KONIEC, novaKarta: text('karta') === 'nova', email: emailZAdresy(text('email')) }
}

/**
 * Zákazky po vynútenej zmene hesla (kolo k24 a-C5): `?heslo=nastavene` – oznam „Heslo je nastavené.“ a veta, čím začať,
 * iba pri tomto príchode (obrazovka parameter z adresy hneď odstráni).
 */
export const HESLO_NASTAVENE = { kluc: 'heslo', hodnota: 'nastavene' } as const

/** Vynútená zmena hesla po prihlásení (dočasné heslo) s návratom; v novej karte (`karta=nova`) aj tá ostane v nej. */
export function adresaZmenyHesla(spat: string, { novaKarta = false }: { novaKarta?: boolean } = {}): string {
  const ciel = bezpecnyNavrat(spat)
  const casti = [ciel === '/' ? null : `spat=${encodeURIComponent(ciel)}`, novaKarta ? 'karta=nova' : null].filter(Boolean)
  return casti.length > 0 ? `${CESTA_ZMENY_HESLA}?${casti.join('&')}` : CESTA_ZMENY_HESLA
}

/**
 * Adresa aplikácie pre nového používateľa (kolo k24 a-B5) z `APP_URL` (inak `BETTER_AUTH_URL`): `url` celá (do schránky),
 * `text` ľudsky – bez „https://“ a koncovej lomky („macguyver.napadovo.sk“). Bez adresy alebo s neplatnou `null`.
 */
export function adresaAplikacie(env: Record<string, string | undefined> = process.env): { url: string; text: string } | null {
  const adresa = env.APP_URL || env.BETTER_AUTH_URL
  if (!adresa) return null
  try {
    const u = new URL(adresa)
    const url = `${u.origin}${u.pathname === '/' ? '' : u.pathname.replace(/\/+$/, '')}`
    return { url, text: url.replace(/^https:\/\//, '') }
  } catch {
    return null
  }
}
