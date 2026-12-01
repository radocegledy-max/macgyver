import { jeUuid } from '@/lib/data/jadro/prevod'
import { ChybaPdf, HLASKY_PDF, nazovSuboruPdf, vytvorPdfPonuky } from '@/lib/export/pdf'
import { chybaJson, kodModulu, overPouzivatela, suborOdpoved } from '@/lib/export/odpovede'
import { existujeFirma, nacitajPonukuPreKlienta } from '@/lib/klient/server'
import { nacitajPonukuVerzie } from '@/lib/pohlady/ponuka-verzie'

/**
 * PDF ponuka pre klienta:
 * GET /api/export/pdf – celá ponuka aktívnej zákazky a verzie (cookie, R12: zhrnutie + zapnuté moduly),
 * GET /api/export/pdf?modul=<kód> – jeden modul aktívnej verzie,
 * GET /api/export/pdf?verzia=<id> – celá ponuka konkrétnej verzie (vydané ponuky v detaile zákazky a na obrazovke Ponuka),
 * GET /api/export/pdf?firma=<id> – ukážka ponuky firmy (Správa → Firmy a ponuka, **iba Admin**): aktívna zákazka
 * nakreslená ako rozpracovaná verzia s touto firmou (údaje, logo, texty a platnosť upravovanej firmy, nie firmy zákazky).
 * Smie každý prihlásený (aj Len na čítanie) – PDF neobsahuje nákup, prirážky ani zisk (vykresľuje sa z objektu
 * pre klienta). Neprihlásený 401, ukážka firmy bez roly Admin 403, neznámy modul, verzia alebo firma 404,
 * zaneprázdnený / zlyhaný prehliadač 503/504/500.
 */
export const maxDuration = 60

export async function GET(poziadavka: Request): Promise<Response> {
  const pouzivatel = await overPouzivatela()
  if (pouzivatel instanceof Response) return pouzivatel
  const url = new URL(poziadavka.url)
  const verzia = url.searchParams.get('verzia')
  const firma = url.searchParams.get('firma')
  const modul = kodModulu(url)
  if (modul === undefined) return chybaJson(400, 'Neplatný kód modulu.')
  if (verzia !== null && (!jeUuid(verzia) || modul || firma !== null)) return chybaJson(400, 'Neplatná verzia rozpočtu.')
  if (firma !== null) {
    if (pouzivatel.rola !== 'admin') return chybaJson(403, 'Ukážku ponuky firmy smie stiahnuť iba správca.')
    if (!jeUuid(firma) || !(await existujeFirma(firma.toLowerCase()))) return chybaJson(404, 'Firma neexistuje.')
  }
  const nacitane = verzia
    ? await nacitajPonukuVerzie(verzia)
    : await nacitajPonukuPreKlienta({ ...(modul ? { modul } : {}), ...(firma ? { firmaId: firma.toLowerCase() } : {}) })
  if (!nacitane) {
    return chybaJson(404, verzia ? 'Verzia rozpočtu neexistuje.' : modul ? 'Modul v aktívnej zákazke neexistuje.' : 'Nie je vybraná žiadna zákazka.')
  }
  try {
    const pdf = await vytvorPdfPonuky(nacitane.ponuka)
    return suborOdpoved(pdf, 'application/pdf', nazovSuboruPdf({ ...nacitane.subor, modul: modul ?? undefined }))
  } catch (e) {
    if (e instanceof ChybaPdf) return chybaJson(e.status, e.message)
    console.error(`PDF ponuky: neočakávaná chyba${e instanceof Error ? ` ${e.name}` : ''}.`)
    return chybaJson(500, HLASKY_PDF.chyba)
  }
}
