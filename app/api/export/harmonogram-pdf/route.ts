import { nacitajHarmonogramZakazkyDb } from '@/lib/data/harmonogram'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { chybaJson, overPouzivatela, suborOdpoved } from '@/lib/export/odpovede'
import { ChybaPdf, HLASKY_PDF } from '@/lib/export/pdf'
import { vytvorPdfHarmonogramu } from '@/lib/export/pdf/harmonogram'
import { nazovSuboruHarmonogramuPdf } from '@/lib/export/subor'

/**
 * GET /api/export/harmonogram-pdf – tlačiteľný Harmonogram prác a dodávok v PDF (A4 na šírku, 1 mesiac = 1 strana)
 * pre aktívnu zákazku. Prístupné pre každého prihláseného používateľa (aj Len na čítanie).
 */
export const maxDuration = 60

export async function GET(): Promise<Response> {
  const pouzivatel = await overPouzivatela()
  if (pouzivatel instanceof Response) return pouzivatel

  const aktivny = await nacitajAktivnyRozpocetAkJe()
  if (!aktivny) {
    return chybaJson(404, 'Nie je vybraná žiadna zákazka.')
  }

  const data = await nacitajHarmonogramZakazkyDb(aktivny.zakazka.id, {
    moduly: aktivny.rozpocet.moduly.map((m) => ({
      kod: m.kod,
      zapnuty: m.zapnuty,
      polozky: m.polozky.map((p) => ({ predmet: p.predmet, mnozstvo: p.mnozstvo })),
    })),
  })

  try {
    const pdf = await vytvorPdfHarmonogramu({
      cisloZakazky: aktivny.zakazka.cislo,
      nazovZakazky: aktivny.zakazka.nazov,
      klient: aktivny.zakazka.klient,
      adresa: aktivny.zakazka.adresa,
      firmaNazov: data.firmaNazov,
      harmonogram: data.harmonogram,
      profesie: data.sablona.profesie,
    })
    return suborOdpoved(pdf, 'application/pdf', nazovSuboruHarmonogramuPdf(aktivny.zakazka.nazov))
  } catch (e) {
    if (e instanceof ChybaPdf) return chybaJson(e.status, e.message)
    console.error(`PDF harmonogramu: neočakávaná chyba${e instanceof Error ? ` ${e.name}` : ''}.`)
    return chybaJson(500, HLASKY_PDF.chyba)
  }
}
