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

/** Adresa prihlásenia s návratom na pôvodnú cestu. */
export function adresaPrihlasenia(navrat: string | null | undefined): string {
  const ciel = bezpecnyNavrat(navrat)
  return ciel === '/' ? CESTA_PRIHLASENIA : `${CESTA_PRIHLASENIA}?spat=${encodeURIComponent(ciel)}`
}
