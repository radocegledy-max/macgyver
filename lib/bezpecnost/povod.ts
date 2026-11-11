/**
 * Ochrana pred CSRF / cudzím pôvodom pre server actions, formuláre a route handlery.
 *
 * Next.js porovnáva Origin s Host iba pre server actions a požiadavku **bez** Origin pustí
 * (s varovaním). Prehliadač však Origin pri POST posiela vždy, takže tu platí:
 * - nebezpečná metóda (POST, PUT, PATCH, DELETE) s hlavičkou Origin → Origin musí byť dôveryhodný,
 * - bez Origin, ale so `Sec-Fetch-Site` iným než same-origin / none → odmietnuť,
 * - bez oboch (curl, server-server) → pustiť; bez cookie relácie aj tak nič nezmení.
 */

export const BEZPECNE_METODY = new Set(['GET', 'HEAD', 'OPTIONS'])

/** Dôveryhodné pôvody z prostredia (APP_URL, BETTER_AUTH_URL) + vlastný pôvod požiadavky vo vývoji. */
export function doveryhodnePovody(env: Record<string, string | undefined>, povodPoziadavky?: string): Set<string> {
  const povody = new Set<string>()
  for (const adresa of [env.APP_URL, env.BETTER_AUTH_URL]) {
    if (!adresa) continue
    try {
      povody.add(new URL(adresa).origin)
    } catch {
      // neplatná adresa v prostredí sa ignoruje
    }
  }
  if (env.NODE_ENV === 'development' && povodPoziadavky) povody.add(povodPoziadavky)
  return povody
}

export function povodJeDoveryhodny(
  metoda: string,
  hlavicky: Headers,
  povody: Set<string>,
): boolean {
  if (BEZPECNE_METODY.has(metoda.toUpperCase())) return true
  const povod = hlavicky.get('origin')
  if (povod !== null) return povody.has(povod)
  const fetchSite = hlavicky.get('sec-fetch-site')
  if (fetchSite !== null) return fetchSite === 'same-origin' || fetchSite === 'none'
  return true
}
