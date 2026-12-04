import type { NextRequest } from 'next/server'
import { smieUpravovat } from '@/lib/auth/straz'
import { detailRozsiahlehoProjektuDb } from '@/lib/data/projekty'
import { chybaJson, overPouzivatela, suborOdpoved } from '@/lib/export/odpovede'
import { ChybaPdf, HLASKY_PDF } from '@/lib/export/pdf'
import { vytvorPdfRozsiahlehoProjektu } from '@/lib/export/pdf/projekt'
import { castNazvu } from '@/lib/export/subor'
import type { RezimExportuProjektu } from '@/lib/export/xlsx/projekt'

export const maxDuration = 60

export async function GET(req: NextRequest): Promise<Response> {
  const pouzivatel = await overPouzivatela()
  if (pouzivatel instanceof Response) return pouzivatel

  const id = req.nextUrl.searchParams.get('id')?.trim() ?? ''
  const rezimParam = req.nextUrl.searchParams.get('rezim') === 'interny' ? 'interny' : 'klient'
  if (!id) return chybaJson(400, 'Chýba identifikátor projektu.')

  const smieInterny = await smieUpravovat(pouzivatel)
  const rezim: RezimExportuProjektu = rezimParam === 'interny' && smieInterny ? 'interny' : 'klient'

  const projekt = await detailRozsiahlehoProjektuDb(id)
  if (!projekt) return chybaJson(404, 'Projekt sa v archíve nenašiel.')

  try {
    const pdf = await vytvorPdfRozsiahlehoProjektu(projekt, rezim)
    const predpona = rezim === 'interny' ? 'Rozpocet-interny' : 'Ponuka'
    const meno = `${predpona}-${castNazvu(`${projekt.cislo}-${projekt.nazov}`)}-v${projekt.rozpocet.verzia}.pdf`
    return suborOdpoved(pdf, 'application/pdf', meno)
  } catch (e) {
    if (e instanceof ChybaPdf) return chybaJson(e.status, e.message)
    console.error(`PDF projektu: neočakávaná chyba${e instanceof Error ? ` ${e.name}` : ''}.`)
    return chybaJson(500, HLASKY_PDF.chyba)
  }
}
