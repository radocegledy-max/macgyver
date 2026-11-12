import { HLASKY } from '@/lib/ai/hlasky'
import { navrhyCien } from '@/lib/ai/poradca'
import { kontextAktivnejZakazky } from '@/lib/ai/poziadavka'
import { chybaJson, streamujNdjson } from '@/lib/ai/stream'
import type { ChybaAi, VysledokNavrhovCien } from '@/lib/ai/typy'

/**
 * POST /api/ai/navrhy-cien – návrhy cien pre položky modulu bez ceny, stream NDJSON (`UdalostAi<VysledokNavrhovCien>`).
 * Telo: `{ "modul": "stavba-praca", "sAi": true }`. Vyžaduje právo upravovať.
 *
 * Párovanie s AI trvá sekundy – preto route handler (fetch), nie server action: server actions klient posiela po jednej
 * a dlhé volanie by zdržalo ukladanie zmien. Bez AI je to tá istá funkcia ako server action `navrhyCien`.
 */
export async function POST(poziadavka: Request): Promise<Response> {
  let telo: { modul?: unknown; sAi?: unknown }
  try {
    telo = (await poziadavka.json()) as typeof telo
  } catch {
    return chybaJson(422, 'Telo požiadavky musí byť JSON.')
  }
  const modul = typeof telo.modul === 'string' && /^[a-z0-9-]{1,80}$/.test(telo.modul) ? telo.modul : null
  if (!modul) return chybaJson(422, HLASKY.modulNeexistuje)
  const sAi = telo.sAi === true
  // prihlásenie, právo upravovať a neuzamknutá verzia ešte pred streamom (401 / 403 / 409)
  const p = await kontextAktivnejZakazky({ zapis: true })
  if (!p.ok) return chybaJson(p.http, p.sprava)
  return streamujNdjson<VysledokNavrhovCien | ChybaAi>((udalost, signal) => navrhyCien({ ...p.k, udalost, signal }, modul, { sAi }), {
    signal: poziadavka.signal,
    kde: 'navrhy-cien',
  })
}
