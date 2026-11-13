import { ROLY_S_UPRAVOU } from '@/lib/auth/role'
import { TVAR_ID_OBRAZKA } from '@/lib/cennik/obrazok'
import { obrazokCennikaDb } from '@/lib/data/sprava/obrazky'
import { db } from '@/lib/db/klient'
import { chybaJson, overPouzivatela } from '@/lib/export/odpovede'

/**
 * Obrázok položky cenníka: GET /api/cennik/obrazok/<id>, id = SHA-256 obsahu (64 hex znakov).
 *
 * - iba prihlásený Admin alebo Rozpočtár – tí čítajú cenník (lib/data/sprava/pristup.ts `citanieSpravy`); Čitateľ
 *   cenník nedostane, preto ani obrázky (403); neprihlásený 401 (proxy aj táto trasa), dočasné heslo 403,
 * - `Content-Type` z uloženého typu (určil ho server z obsahu pri nahratí), `nosniff`, `inline`, vlastná CSP bez
 *   ničoho (obrázok otvorený priamo nič nespustí),
 * - id je odtlačok obsahu, obsah pod ním sa nikdy nezmení → `private, max-age=31536000, immutable` a ETag,
 * - neplatný tvar id aj neznáme id → 404.
 */
export async function GET(poziadavka: Request, ctx: RouteContext<'/api/cennik/obrazok/[id]'>): Promise<Response> {
  const pouzivatel = await overPouzivatela()
  if (pouzivatel instanceof Response) return pouzivatel
  if (!ROLY_S_UPRAVOU.includes(pouzivatel.rola)) return chybaJson(403, 'Obrázky cenníka vidí iba administrátor a rozpočtár.')
  const { id } = await ctx.params
  if (!TVAR_ID_OBRAZKA.test(id)) return chybaJson(404, 'Obrázok neexistuje.')
  const etag = `"${id}"`
  const hlavicky = {
    'Cache-Control': 'private, max-age=31536000, immutable',
    ETag: etag,
    'X-Content-Type-Options': 'nosniff',
  }
  if (poziadavka.headers.get('if-none-match')?.split(',').some((x) => x.trim() === etag)) {
    return new Response(null, { status: 304, headers: hlavicky })
  }
  const obrazok = await obrazokCennikaDb(db(), id)
  if (!obrazok) return chybaJson(404, 'Obrázok neexistuje.')
  return new Response(new Uint8Array(obrazok.data), {
    status: 200,
    headers: {
      ...hlavicky,
      'Content-Type': obrazok.typ,
      'Content-Length': String(obrazok.data.byteLength),
      'Content-Disposition': 'inline',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  })
}
