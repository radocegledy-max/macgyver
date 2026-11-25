import { podkladyPracDb } from '@/lib/ai/data'
import { HLASKY } from '@/lib/ai/hlasky'
import { vykonajPrikaz } from '@/lib/ai/poradca'
import { kontextAktivnejZakazky } from '@/lib/ai/poziadavka'
import { chybaJson, streamujNdjson } from '@/lib/ai/stream'
import type { VysledokPrikazu } from '@/lib/ai/typy'

/**
 * POST /api/ai/prikaz – príkaz poradcu v prirodzenom jazyku, stream NDJSON (`UdalostPrikazu`).
 * Telo: `{ "modul": "stavba-praca", "text": "zaokrúhli predaj na 9 000 €" }`. Vyžaduje právo upravovať.
 * Cieľové príkazy (predaj, zisk, prirážka) rozoberie bez AI; ostatné AI s nástrojmi.
 */
export async function POST(poziadavka: Request): Promise<Response> {
  let telo: { modul?: unknown; text?: unknown }
  try {
    telo = (await poziadavka.json()) as typeof telo
  } catch {
    return chybaJson(422, 'Telo požiadavky musí byť JSON.')
  }
  const modul = typeof telo.modul === 'string' && /^[a-z0-9-]{1,80}$/.test(telo.modul) ? telo.modul : null
  const text = typeof telo.text === 'string' ? telo.text.slice(0, 2000) : ''
  if (!modul) return chybaJson(422, HLASKY.modulNeexistuje)
  // prihlásenie, právo upravovať a neuzamknutá verzia ešte pred streamom (401 / 403 / 409)
  const p = await kontextAktivnejZakazky({ zapis: true })
  if (!p.ok) return chybaJson(p.http, p.sprava)
  // otvorený konfigurátor s dlaždicami prác: definícia, ceny jej cenníka a šablóny miestností (kolo k11)
  return streamujNdjson<VysledokPrikazu>(async (udalost, signal) => vykonajPrikaz({ ...p.k, udalost, signal }, modul, text, await podkladyPracDb(p.k.db, p.aktivny, [modul])), {
    signal: poziadavka.signal,
    kde: 'prikaz',
  })
}
