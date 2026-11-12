import { ChybaPdf, HLASKY_PDF, nazovSuboruPdf, vytvorPdfPonuky } from '@/lib/export/pdf'
import { chybaJson, kodModulu, overPouzivatela, suborOdpoved } from '@/lib/export/odpovede'
import { nacitajPonukuPreKlienta } from '@/lib/klient/server'

/**
 * PDF ponuka pre klienta aktívnej zákazky (verzia z cookie, R12):
 * GET /api/export/pdf – celá ponuka (zhrnutie + zapnuté moduly), GET /api/export/pdf?modul=<kód> – jeden modul.
 * Smie každý prihlásený (aj Len na čítanie) – PDF neobsahuje nákup, prirážky ani zisk (vykresľuje sa z objektu
 * pre klienta). Neprihlásený 401, neznámy modul 404, zaneprázdnený / zlyhaný prehliadač 503/504/500 s hláškou.
 */
export async function GET(poziadavka: Request): Promise<Response> {
  const pouzivatel = await overPouzivatela()
  if (pouzivatel instanceof Response) return pouzivatel
  const modul = kodModulu(new URL(poziadavka.url))
  if (modul === undefined) return chybaJson(400, 'Neplatný kód modulu.')
  const nacitane = await nacitajPonukuPreKlienta(modul ? { modul } : {})
  if (!nacitane) return chybaJson(404, modul ? 'Modul v aktívnej zákazke neexistuje.' : 'Nie je vybraná žiadna zákazka.')
  try {
    const pdf = await vytvorPdfPonuky(nacitane.ponuka)
    return suborOdpoved(pdf, 'application/pdf', nazovSuboruPdf({ ...nacitane.subor, modul: modul ?? undefined }))
  } catch (e) {
    if (e instanceof ChybaPdf) return chybaJson(e.status, e.message)
    console.error(`PDF ponuky: neočakávaná chyba${e instanceof Error ? ` ${e.name}` : ''}.`)
    return chybaJson(500, HLASKY_PDF.chyba)
  }
}
