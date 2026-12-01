/**
 * Príprava DB testov Správy (iba pre testy): čistá databáza so vzorovou zákazkou, naplnenou Správou a používateľmi
 * troch rol prihlásenými cez Better Auth. V testovacom súbore treba aj
 *   vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)
 */
import { sql } from 'drizzle-orm'
import { prihlas, zalozTestovacieho, type TestovaciPouzivatel } from '@/lib/auth/testy/pomocky'
import { db } from '@/lib/db/klient'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { citajSubor } from '@/lib/testy/data'
import { BEZ_DOPLNENIA, naplnSpravu } from '../jadro/naplnenie-spravy'
import { SUBOR_VZORU, seedVzorovejZakazky } from '../jadro/seed'
import { prihlasenyAko } from '../testy/poziadavka'

export type Rola = 'admin' | 'rozpoctar' | 'citatel'
export type PouzivateliaTestu = Record<Rola, TestovaciPouzivatel & { cookie: string }>

/** Čistá DB, vzorová zákazka, naplnená Správa a traja používatelia; vráti ich a funkciu „prihlásený ako“. */
export async function pripravSpravu(): Promise<{ pouzivatelia: PouzivateliaTestu; ako: (rola: Rola) => void }> {
  await vycistiDatabazu()
  // TRUNCATE … CASCADE vyprázdni aj nastavenia (zmenil_id → pouzivatel) – riadok vráti ako migrácia 0001
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  await naplnSpravu(db(), BEZ_DOPLNENIA)
  const pouzivatelia = {} as PouzivateliaTestu
  for (const rola of ['admin', 'rozpoctar', 'citatel'] as const) {
    const u = await zalozTestovacieho(rola)
    pouzivatelia[rola] = { ...u, cookie: (await prihlas(u.email, u.heslo)).cookie }
  }
  return { pouzivatelia, ako: (rola) => prihlasenyAko(pouzivatelia[rola].cookie) }
}

/** Úspešná odpoveď alebo výnimka s hláškou (skráti testy). */
export function ok<T extends { ok: boolean }>(v: T): Extract<T, { ok: true }> {
  if (!v.ok) throw new Error(`Očakávaný úspech: ${JSON.stringify(v)}`)
  return v as Extract<T, { ok: true }>
}
