import { connection } from 'next/server'
import { databazaOdpoveda } from '@/lib/db/klient'

/**
 * Healthcheck pre nasadenie a monitoring: GET /api/zdravie → { ok, db, verzia, cas }.
 * - `db` = databáza odpovedá na `select 1` do 2 s; ak nie, odpoveď má stav 503,
 * - `verzia` je krátky git hash zapečený pri builde (next.config.ts, premenná APP_VERZIA).
 * Dostupné bez prihlásenia, nikdy sa necachuje.
 */
export async function GET() {
  await connection() // vždy až pri požiadavke, nikdy nie predvykreslené pri builde
  const db = await databazaOdpoveda(2_000).catch(() => false)
  return Response.json(
    {
      ok: db,
      db,
      verzia: process.env.APP_VERZIA ?? 'dev',
      cas: new Date().toISOString(),
    },
    { status: db ? 200 : 503, headers: { 'Cache-Control': 'no-store, max-age=0' } },
  )
}
