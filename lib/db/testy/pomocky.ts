import { sql } from 'drizzle-orm'
import { db } from '../klient.ts'

/** Pomôcky pre integračné testy nad testovacou databázou. */

/** Adresa aplikácie v testoch (server na nej nebeží; Better Auth ju používa na Origin a cookies). */
export const TESTOVACI_POVOD = 'http://127.0.0.1:3399'

/**
 * Vymaže dáta všetkých tabuliek okrem nastavení (TRUNCATE nespúšťa triggery uzamknutia) a založí znova jedinú,
 * predvolenú firmu bez údajov – stav po migrácii 0014 (zákazka bez firmy dostane predvolenú).
 */
export async function vycistiDatabazu(): Promise<void> {
  const tabulky = await db().execute<{ tablename: string }>(
    sql`select tablename from pg_tables where schemaname = 'public' and tablename <> 'nastavenia'`,
  )
  const zoznam = tabulky.rows.map((r) => `"${r.tablename}"`).join(', ')
  if (zoznam) await db().execute(sql.raw(`truncate table ${zoznam} restart identity cascade`))
  await db().execute(sql`insert into firma (predvolena) values (true)`)
}
