import { importujPonuku } from '@/lib/ai/generovanie'
import { HLASKY } from '@/lib/ai/hlasky'
import { MAX_PDF_BAJTOV } from '@/lib/ai/konfiguracia'
import { kontextAktivnejZakazky } from '@/lib/ai/poziadavka'
import { chybaJson, streamujNdjson } from '@/lib/ai/stream'
import type { VysledokImportu } from '@/lib/ai/typy'

/**
 * POST /api/ai/import – import cenovej ponuky dodávateľa z PDF, stream NDJSON (`UdalostImportu`).
 * Telo `multipart/form-data`: `pdf` (súbor, najviac 10 MB), `modul` (kód), voliteľne `sekciaId`.
 * Výsledok je náhľad s validáciou a návrh „pridať položky“ – nič sa nezapíše bez Prijať.
 */
export async function POST(poziadavka: Request): Promise<Response> {
  // prihlásenie, právo upravovať a neuzamknutá verzia ešte pred čítaním súboru a streamom (401 / 403 / 409)
  const p = await kontextAktivnejZakazky({ zapis: true })
  if (!p.ok) return chybaJson(p.http, p.sprava)
  const dlzka = Number(poziadavka.headers.get('content-length') ?? '0')
  if (dlzka > MAX_PDF_BAJTOV + 64 * 1024) return chybaJson(413, HLASKY.pdfVelke)
  let formular: FormData
  try {
    formular = await poziadavka.formData()
  } catch {
    return chybaJson(422, 'Telo požiadavky musí byť formulár so súborom PDF.')
  }
  const subor = formular.get('pdf')
  const modul = String(formular.get('modul') ?? '')
  const sekciaId = String(formular.get('sekciaId') ?? '') || null
  if (!(subor instanceof File)) return chybaJson(422, 'Chýba súbor PDF.')
  if (subor.size > MAX_PDF_BAJTOV) return chybaJson(413, HLASKY.pdfVelke)
  if (!/^[a-z0-9-]{1,80}$/.test(modul)) return chybaJson(422, HLASKY.modulNeexistuje)
  const bajty = new Uint8Array(await subor.arrayBuffer())
  const nazov = subor.name.replace(/[^\p{L}\p{N} ._()-]/gu, '_').slice(0, 200) || 'ponuka.pdf'
  return streamujNdjson<VysledokImportu>(
    async (udalost, signal) => {
      udalost({ typ: 'stav', text: 'Čítam ponuku dodávateľa…' })
      return importujPonuku({ ...p.k, udalost, signal }, { nazov, bajty }, { modulKod: modul, sekciaId })
    },
    { signal: poziadavka.signal, kde: 'import' },
  )
}
