import { jeUuid } from '@/lib/data/jadro/prevod'
import { ChybaPdf, HLASKY_PDF, nazovSuboruPdf, vytvorPdfPonuky } from '@/lib/export/pdf'
import { chybaJson, kodModulu, overPouzivatela, suborOdpoved } from '@/lib/export/odpovede'
import { nacitajPonukuPreKlienta } from '@/lib/klient/server'
import { nacitajPonukuVerzie } from '@/lib/pohlady/ponuka-verzie'

/**
 * PDF ponuka pre klienta:
 * GET /api/export/pdf – celá ponuka aktívnej zákazky a verzie (cookie, R12: zhrnutie + zapnuté moduly),
 * GET /api/export/pdf?modul=<kód> – jeden modul aktívnej verzie,
 * GET /api/export/pdf?verzia=<id> – celá ponuka konkrétnej verzie (vydané ponuky v detaile zákazky a na obrazovke Ponuka).
 * Smie každý prihlásený (aj Len na čítanie) – PDF neobsahuje nákup, prirážky ani zisk (vykresľuje sa z objektu
 * pre klienta). Neprihlásený 401, neznámy modul alebo verzia 404, zaneprázdnený / zlyhaný prehliadač 503/504/500.
 */
export async function GET(poziadavka: Request): Promise<Response> {
  const pouzivatel = await overPouzivatela()
  if (pouzivatel instanceof Response) return pouzivatel
  const url = new URL(poziadavka.url)
  const verzia = url.searchParams.get('verzia')
  const modul = kodModulu(url)
  if (modul === undefined) return chybaJson(400, 'Neplatný kód modulu.')
  if (verzia !== null && (!jeUuid(verzia) || modul)) return chybaJson(400, 'Neplatná verzia rozpočtu.')
  const nacitane = verzia ? await nacitajPonukuVerzie(verzia) : await nacitajPonukuPreKlienta(modul ? { modul } : {})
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
