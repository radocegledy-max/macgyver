import { connection } from 'next/server'

/**
 * Healthcheck pre nasadenie a monitoring: GET /api/zdravie → { ok, verzia, cas }.
 * `verzia` je krátky git hash zapečený pri builde (next.config.ts, premenná APP_VERZIA).
 * Nikdy sa necachuje.
 */
export async function GET() {
  await connection() // vždy až pri požiadavke, nikdy nie predvykreslené pri builde
  return Response.json(
    {
      ok: true,
      verzia: process.env.APP_VERZIA ?? 'dev',
      cas: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } },
  )
}
