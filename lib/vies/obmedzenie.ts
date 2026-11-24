/**
 * Obmedzenie počtu overení vo VIES na používateľa (kolo k9): tabuľka `obmedzenie_pokusov` (tá istá ako rate limit
 * Better Auth, zdieľajú ju obe inštancie aplikácie) s vlastným kľúčom `vies|<id používateľa>`, pevné okno.
 */
import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { obmedzeniePokusov } from '@/lib/db/schema'

export const MAX_OVERENI = 10
export const OKNO_S = 60

/**
 * Pripočíta overenie v pevnom okne (začiatok okna v `posledna_poziadavka`, ms) a vráti, či sa ešte zmestí.
 * Jeden príkaz – súbežné overenia toho istého používateľa sa nepredbehnú.
 */
export async function zmestiSaOverenie(tx: DbAleboTransakcia, pouzivatelId: string, teraz = Date.now()): Promise<boolean> {
  const kluc = `vies|${pouzivatelId}`
  const zaciatok = teraz - OKNO_S * 1000
  const r = await tx.execute<{ pocet: number }>(sql`
    insert into ${obmedzeniePokusov} (id, kluc, pocet, posledna_poziadavka) values (${randomUUID()}, ${kluc}, 1, ${teraz})
    on conflict (kluc) do update set
      pocet = case when ${obmedzeniePokusov.lastRequest} < ${zaciatok} then 1 else ${obmedzeniePokusov.count} + 1 end,
      posledna_poziadavka = case when ${obmedzeniePokusov.lastRequest} < ${zaciatok} then ${teraz} else ${obmedzeniePokusov.lastRequest} end
    returning pocet`)
  return (r.rows[0]?.pocet ?? 1) <= MAX_OVERENI
}

