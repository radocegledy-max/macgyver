import { overPdf } from '@/lib/ai/generovanie'
import { HLASKY } from '@/lib/ai/hlasky'
import { MAX_PDF_BAJTOV } from '@/lib/ai/konfiguracia'
import { kontextBezZakazky } from '@/lib/ai/poziadavka'
import { overVstupSprievodcu, planSprievodcu } from '@/lib/ai/sprievodca'
import { chybaJson, streamujNdjson } from '@/lib/ai/stream'
import type { VysledokSprievodcu } from '@/lib/ai/typy'

/**
 * POST /api/ai/sprievodca – plán nového rozpočtu, stream NDJSON (`UdalostSprievodcu`).
 * Telo `multipart/form-data` s poľami `VstupSprievodcu` (typ, rozsah, standard, plocha, vyska, izby, kupelne, wc,
 * rozpocet, termin, poznamka) a voliteľne `pdf` (výkres, najviac 10 MB). Bez AI vráti deterministický základ.
 * Plán sa použije server action `pouziPlan(plan.id, volby)`.
 */
export async function POST(poziadavka: Request): Promise<Response> {
  // prihlásenie a právo upravovať ešte pred čítaním formulára a streamom (401 / 403)
  const p = await kontextBezZakazky({})
  if (!p.ok) return chybaJson(p.http, p.sprava)
  const dlzka = Number(poziadavka.headers.get('content-length') ?? '0')
  if (dlzka > MAX_PDF_BAJTOV + 64 * 1024) return chybaJson(413, HLASKY.pdfVelke)
  let formular: FormData
  try {
    formular = await poziadavka.formData()
  } catch {
    return chybaJson(422, 'Telo požiadavky musí byť formulár.')
  }
  const polia = ['typ', 'rozsah', 'standard', 'plocha', 'vyska', 'izby', 'kupelne', 'wc', 'rozpocet', 'termin', 'poznamka']
  const surove = Object.fromEntries(polia.filter((p) => formular.has(p)).map((p) => [p, String(formular.get(p))]))
  const overeny = overVstupSprievodcu(surove)
  if (!overeny.ok) return chybaJson(422, overeny.sprava)
  const subor = formular.get('pdf')
  let pdf: { nazov: string; base64: string } | null = null
  if (subor instanceof File && subor.size > 0) {
    if (subor.size > MAX_PDF_BAJTOV) return chybaJson(413, HLASKY.pdfVelke)
    const bajty = new Uint8Array(await subor.arrayBuffer())
    const chyba = overPdf(bajty)
    if (chyba) return chybaJson(422, chyba)
    pdf = { nazov: subor.name.slice(0, 200), base64: Buffer.from(bajty).toString('base64') }
  }
  return streamujNdjson<VysledokSprievodcu>(
    async (udalost, signal) => {
      udalost({ typ: 'stav', text: 'Pripravujem plán…' })
      return planSprievodcu({ ...p.k, udalost, signal }, overeny.vstup, pdf)
    },
    { signal: poziadavka.signal, kde: 'sprievodca' },
  )
}
