import { sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'

/**
 * Príprava E2E kola k11 (`e2e/k11-agent-prace.spec.ts`): súčet nákladu AI tohto mesiaca (kalendárny mesiac v Bratislave,
 * všetky použitia) priamo z testovacej DB – veta v Správe → Agent → AI a kredit ho musí povedať presne.
 */
export async function nakladAiTentoMesiac(): Promise<string> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-k11' })
  try {
    const r = await databaza.execute<{ spolu: string }>(
      sql`select coalesce(sum(naklad_usd), 0)::text as spolu from ai_spotreba where kedy >= (date_trunc('month', now() at time zone 'Europe/Bratislava') at time zone 'Europe/Bratislava')`,
    )
    return r.rows[0]?.spolu ?? '0'
  } finally {
    await databaza.$client.end()
  }
}
