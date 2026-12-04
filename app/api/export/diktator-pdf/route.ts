import { nacitajProjektDiktatoraDb } from '@/lib/data/diktator'
import { chybaJson, overPouzivatela, suborOdpoved } from '@/lib/export/odpovede'
import { ChybaPdf, HLASKY_PDF } from '@/lib/export/pdf'
import { vytvorPdfDiktatora } from '@/lib/export/pdf/diktator'

/**
 * GET /api/export/diktator-pdf?id=<projektId> – tlačiteľný A4 na šírku PDF export projektu z Diktátora
 * (Gantt s číslom projektu a zodpovednou osobou, súhrnná tabuľka aj plynulý kalendár).
 */
export const maxDuration = 60

function bezpecnyNazovPdf(cislo: string, nazov: string): string {
  const ciste = `${cislo}-${nazov}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
  return `Diktator_${ciste || 'projekt'}.pdf`
}

export async function GET(request: Request): Promise<Response> {
  const pouzivatel = await overPouzivatela()
  if (pouzivatel instanceof Response) return pouzivatel

  const id = new URL(request.url).searchParams.get('id')?.trim() ?? ''
  if (!id) return chybaJson(400, 'Chýba identifikátor projektu Diktátora.')

  const data = await nacitajProjektDiktatoraDb(id)
  if (!data) return chybaJson(404, 'Projekt v Diktátorovi sa nenašiel. Najprv ho ulož.')

  try {
    const pdf = await vytvorPdfDiktatora({
      projekt: data.projekt,
      firmaNazov: data.firma?.nazov ?? null,
      sablonaFirmy: data.nastavenia.sablonyPodlaFirmy[data.projekt.firmaId],
      osoby: data.osoby,
    })
    return suborOdpoved(Buffer.from(pdf), 'application/pdf', bezpecnyNazovPdf(data.projekt.cislo, data.projekt.nazov))
  } catch (e) {
    if (e instanceof ChybaPdf) return chybaJson(e.status, e.message)
    console.error(`PDF Diktátora: neočakávaná chyba${e instanceof Error ? ` ${e.name}` : ''}.`)
    return chybaJson(500, HLASKY_PDF.chyba)
  }
}
