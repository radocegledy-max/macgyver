import { vykonajPrikazAgenta } from '@/lib/ai/agent'
import { podkladyPracDb } from '@/lib/ai/data'
import { kontextAktivnejZakazky } from '@/lib/ai/poziadavka'
import { chybaJson, streamujNdjson } from '@/lib/ai/stream'
import type { VysledokPrikazu } from '@/lib/ai/typy'

/**
 * POST /api/ai/agent – voľný príkaz agenta v zákazke mimo konfigurátora (kolo k10), stream NDJSON ako `/api/ai/prikaz`.
 * Telo: `{ "obrazovka": "vymery", "text": "pridaj kúpeľňu 2 × 2,5 a zapni sanitu" }`. Vyžaduje právo upravovať
 * a neuzamknutú verziu. Panel ho volá až vtedy, keď príkaz nevyriešil skript firmy ani pravidlo bez AI.
 */
export async function POST(poziadavka: Request): Promise<Response> {
  let telo: { obrazovka?: unknown; text?: unknown }
  try {
    telo = (await poziadavka.json()) as typeof telo
  } catch {
    return chybaJson(422, 'Telo požiadavky musí byť JSON.')
  }
  const obrazovka = typeof telo.obrazovka === 'string' && /^[a-z-]{1,40}$/.test(telo.obrazovka) ? telo.obrazovka : 'zakazka'
  const text = typeof telo.text === 'string' ? telo.text.slice(0, 2000) : ''
  const p = await kontextAktivnejZakazky({ zapis: true })
  if (!p.ok) return chybaJson(p.http, p.sprava)
  // zapnuté dynamické konfigurátory (dlaždice prác, ceny ich cenníka) a šablóny miestností (kolo k11)
  const zapnute = p.aktivny.rozpocet.moduly.filter((m) => m.zapnuty).map((m) => m.kod)
  return streamujNdjson<VysledokPrikazu>(async (udalost, signal) => vykonajPrikazAgenta({ ...p.k, udalost, signal }, obrazovka, text, await podkladyPracDb(p.k.db, p.aktivny, zapnute)), {
    signal: poziadavka.signal,
    kde: 'agent',
  })
}
