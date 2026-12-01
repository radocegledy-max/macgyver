import { sql } from 'drizzle-orm'
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import * as schema from './schema/index.ts'

/**
 * Klient databázy (node-postgres + Drizzle).
 *
 * Rola `macguyver` má limit 20 spojení pre všetky procesy dokopy (dve inštancie aplikácie
 * + testy), preto má každý proces najviac {@link MAX_SPOJENI} spojení a v aplikácii je pool
 * jeden (singleton na `globalThis`, prežije aj HMR v `next dev`).
 */

export type Schema = typeof schema
export type Databaza = NodePgDatabase<Schema> & { $client: pg.Pool }
/** Transakcia alebo databáza – to, čo dostanú funkcie dátovej vrstvy. */
export type DbAleboTransakcia = Databaza | Parameters<Parameters<Databaza['transaction']>[0]>[0]

/** Najviac spojení jedného procesu. */
export const MAX_SPOJENI = 5

export type MoznostiDatabazy = {
  /** Počet spojení poolu (1 – {@link MAX_SPOJENI}). */
  maxSpojeni?: number
  /** `application_name` v pg_stat_activity (kto drží spojenie). */
  nazov?: string
  /** Časový limit jedného príkazu v ms (0 = bez limitu, napr. pre migrácie). */
  limitPrikazuMs?: number
}

/**
 * Určí, či pripojenie k PostgreSQL vyžaduje TLS (vzdialený server typu Supabase alebo explicitný `sslmode`).
 * Lokálne pripojenia (`127.0.0.1`, `localhost`, `::1`) a `sslmode=disable` idú bez TLS.
 */
export function vyzadujeSsl(adresa: string): boolean {
  try {
    const u = new URL(adresa)
    const rezim = u.searchParams.get('sslmode')?.toLowerCase()
    if (rezim === 'disable') return false
    if (rezim && rezim !== 'prefer') return true
    const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase()
    return host !== '127.0.0.1' && host !== 'localhost' && host !== '::1'
  } catch {
    return false
  }
}

/** Odstráni `sslmode` z URL, aby `pg-connection-string` neprepísal explicitný objekt `ssl` v `pg.Pool`. */
function adresaPrePool(adresa: string, pouzitSsl: boolean): { connectionString: string; jeTransakcnyPooler: boolean } {
  try {
    const u = new URL(adresa)
    const jeTransakcnyPooler = u.port === '6543'
    if (pouzitSsl && u.searchParams.has('sslmode')) {
      u.searchParams.delete('sslmode')
    }
    return { connectionString: u.toString(), jeTransakcnyPooler }
  } catch {
    return { connectionString: adresa, jeTransakcnyPooler: false }
  }
}

/** Vytvorí nový pool a Drizzle nad ním. Volajúci ho musí zatvoriť (`db.$client.end()`). */
export function vytvorDatabazu(adresa: string, moznosti: MoznostiDatabazy = {}): Databaza {
  const pouzitSsl = vyzadujeSsl(adresa)
  const { connectionString, jeTransakcnyPooler } = adresaPrePool(adresa, pouzitSsl)
  const pool = new pg.Pool({
    connectionString,
    ...(pouzitSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    max: Math.max(1, Math.min(moznosti.maxSpojeni ?? MAX_SPOJENI, MAX_SPOJENI)),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    // dlhý dotaz nesmie držať spojenie donekonečna (migrácie majú limit vypnutý; PgBouncer na 6543 startup parameter nepoužíva)
    ...(jeTransakcnyPooler ? {} : { statement_timeout: moznosti.limitPrikazuMs ?? 30_000 }),
    application_name: moznosti.nazov ?? 'rozpocet',
  })
  // chyba nečinného spojenia (napr. reštart PostgreSQL) nesmie zhodiť proces
  pool.on('error', (chyba) => {
    console.error('Databáza: chyba nečinného spojenia v poole:', chyba.message)
  })
  return drizzle({ client: pool, schema })
}

/**
 * Adresa databázy pre aplikáciu.
 * - `next dev` a Vitest (NODE_ENV development / test) → **vždy** `DATABASE_URL_TEST`,
 *   aby vývoj ani testy nikdy nezapisovali do ostrej databázy;
 * - produkcia (`next start`, standalone server) → `DATABASE_URL`.
 * E2E testy spúšťajú produkčný build s `DATABASE_URL` nastaveným na testovaciu databázu.
 */
export function adresaDatabazy(env: Record<string, string | undefined> = process.env): string {
  const testovacia = env.NODE_ENV === 'development' || env.NODE_ENV === 'test'
  const adresa = testovacia ? env.DATABASE_URL_TEST : env.DATABASE_URL
  if (!adresa) {
    throw new Error(
      testovacia
        ? 'Chýba DATABASE_URL_TEST – vývoj a testy bežia iba proti testovacej databáze.'
        : 'Chýba DATABASE_URL (adresa databázy).',
    )
  }
  return adresa
}

/** Názov databázy z adresy (napr. `macguyver_test`). */
export function nazovDatabazy(adresa: string): string {
  return decodeURIComponent(new URL(adresa).pathname.replace(/^\//, ''))
}

/** Pomocné testy a skripty, ktoré mažú dáta, smú bežať iba nad databázou s názvom `…_test`. */
export function overTestovaciuDatabazu(adresa: string): void {
  const nazov = nazovDatabazy(adresa)
  if (!nazov.endsWith('_test')) {
    throw new Error(`Databáza „${nazov}“ nie je testovacia (názov musí končiť na _test). Nič som nezmenil.`)
  }
}

const globalne = globalThis as typeof globalThis & { __rozpocetDb?: Databaza }

/** Zdieľaná databáza aplikácie (lenivo, jeden pool na proces). */
export function db(): Databaza {
  globalne.__rozpocetDb ??= vytvorDatabazu(adresaDatabazy())
  return globalne.__rozpocetDb
}

/** Zatvorí zdieľaný pool (skripty, testy). Ďalšie volanie {@link db} vytvorí nový. */
export async function zatvorDb(): Promise<void> {
  const aktualna = globalne.__rozpocetDb
  globalne.__rozpocetDb = undefined
  await aktualna?.$client.end()
}

/**
 * Kontrola dostupnosti databázy pre /api/zdravie: `select 1` s krátkym časovým limitom.
 * Pri prekročení limitu vráti `false` (dotaz dobehne na pozadí, spojenie sa vráti do poolu).
 */
export async function databazaOdpoveda(limitMs = 2_000, databaza: Databaza = db()): Promise<boolean> {
  let casovac: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<false>((resolve) => {
    casovac = setTimeout(() => resolve(false), limitMs)
  })
  try {
    const dotaz = databaza.execute(sql`select 1`).then(
      () => true,
      () => false,
    )
    return await Promise.race([dotaz, limit])
  } finally {
    clearTimeout(casovac)
  }
}
