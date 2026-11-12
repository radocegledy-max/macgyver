/**
 * Stream odpovede route handlera (iba server): NDJSON (`application/x-ndjson`), jeden riadok = jedna `UdalostAi`.
 * Bez bufferovania na proxy (`X-Accel-Buffering: no`; nginx má pre aplikáciu `proxy_buffering off`), bez cache.
 * Zrušenie požiadavky klientom (zatvorený panel) zruší aj volanie Claude API (`signal`).
 */
import type { UdalostSlucky } from './slucka'
import type { UdalostAi } from './typy'

export const HLAVICKY_STREAMU = {
  'Content-Type': 'application/x-ndjson; charset=utf-8',
  'Cache-Control': 'no-store, no-transform',
  'X-Accel-Buffering': 'no',
  'X-Content-Type-Options': 'nosniff',
} as const

/**
 * Spustí prácu a streamuje jej udalosti; výsledok práce je posledná udalosť `vysledok`.
 * Neočakávaná výnimka → udalosť `chyba` so všeobecnou vetou (detaily iba v logu, bez obsahu požiadavky).
 */
export function streamujNdjson<V>(
  praca: (udalost: (u: UdalostSlucky) => void, signal: AbortSignal) => Promise<V>,
  moznosti: { signal?: AbortSignal; kde: string },
): Response {
  const kodovac = new TextEncoder()
  const ovladac = new AbortController()
  moznosti.signal?.addEventListener('abort', () => ovladac.abort(), { once: true })
  const telo = new ReadableStream<Uint8Array>({
    async start(c) {
      let zatvorene = false
      const posli = (u: UdalostAi<V>) => {
        if (zatvorene) return
        try {
          c.enqueue(kodovac.encode(`${JSON.stringify(u)}\n`))
        } catch {
          zatvorene = true
        }
      }
      try {
        const vysledok = await praca((u) => posli(u), ovladac.signal)
        posli({ typ: 'vysledok', vysledok })
      } catch (e) {
        if (!ovladac.signal.aborted) {
          console.error(`AI stream (${moznosti.kde}): ${e instanceof Error ? e.name : 'chyba'}.`)
          posli({ typ: 'chyba', sprava: 'Požiadavku sa nepodarilo spracovať. Skúste to znova.' })
        }
      } finally {
        zatvorene = true
        try {
          c.close()
        } catch {
          // klient už odišiel
        }
      }
    },
    cancel() {
      ovladac.abort()
    },
  })
  return new Response(telo, { status: 200, headers: HLAVICKY_STREAMU })
}

/** Chybová odpoveď JSON (pred začiatkom streamu: neprihlásený, bez práva, zlý vstup). */
export function chybaJson(status: number, sprava: string): Response {
  return Response.json({ stav: 'chyba', sprava }, { status, headers: { 'Cache-Control': 'no-store' } })
}
