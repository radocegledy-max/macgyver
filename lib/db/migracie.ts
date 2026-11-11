import { resolve } from 'node:path'
import { sql } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { overTestovaciuDatabazu, vytvorDatabazu, type Databaza } from './klient.ts'

/**
 * Migrácie databázy (programovo, bez drizzle-kit, aby išli aj pri nasadení).
 * Súbory sú v lib/db/migracie (generuje `corepack pnpm db:generate`), záznam o spustených
 * migráciách je v tabuľke drizzle.__drizzle_migrations.
 */

/**
 * Priečinok s migráciami. Príkazy (pnpm skripty, Vitest, Playwright) bežia z koreňa repozitára;
 * `import.meta` tu zámerne nie je, lebo Playwright načítava TypeScript ako CommonJS.
 */
export const PRIECINOK_MIGRACII = resolve(process.cwd(), 'lib/db/migracie')

/** Ľubovoľné číslo, ktoré všetky procesy používajú na vzájomné vylúčenie migrácií. */
const ZAMOK_MIGRACII = 724_310_001

/** Spustí čakajúce migrácie. Súbežné spustenie (dve nasadenia, testy) počká na zámok. */
export async function migrujDatabazu(databaza: Databaza): Promise<void> {
  // Zámok drží samostatné spojenie; migrátor beží na ďalšom spojení toho istého poolu (pool má aspoň 2).
  const spojenie = await databaza.$client.connect()
  try {
    await spojenie.query('select pg_advisory_lock($1)', [ZAMOK_MIGRACII])
    try {
      await migrate(databaza, { migrationsFolder: PRIECINOK_MIGRACII })
    } finally {
      await spojenie.query('select pg_advisory_unlock($1)', [ZAMOK_MIGRACII])
    }
  } finally {
    spojenie.release()
  }
}

/**
 * Vymaže **celú** testovaciu databázu (schémy public a drizzle) a zmigruje ju nanovo.
 * Odmietne bežať nad databázou, ktorej názov nekončí na `_test`.
 */
export async function obnovTestovaciuDatabazu(adresa: string): Promise<void> {
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 2, nazov: 'rozpocet-obnova-testov', limitPrikazuMs: 0 })
  try {
    await databaza.execute(sql`drop schema if exists drizzle cascade`)
    await databaza.execute(sql`drop schema if exists public cascade`)
    await databaza.execute(sql`create schema public authorization pg_database_owner`)
    await migrujDatabazu(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/** Zmigruje databázu na danej adrese a zatvorí spojenie. */
export async function migrujAdresu(adresa: string, nazov = 'rozpocet-migracie'): Promise<void> {
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 2, nazov, limitPrikazuMs: 0 })
  try {
    await migrujDatabazu(databaza)
  } finally {
    await databaza.$client.end()
  }
}
