import { and, inArray, lt, sql } from 'drizzle-orm'
import type { DbAleboTransakcia } from './klient.ts'
import { aiNavrh, ulozenaDavka } from './schema/index.ts'

/**
 * Upratovanie databázy (`corepack pnpm db:uprac`, na konci nočnej zálohy `scripts/zaloha.sh`). Maže iba:
 *
 * - **uložené dávky** (`ulozena_davka` – idempotencia ukladania: klient po výpadku siete pošle tú istú dávku znova)
 *   staršie než {@link DNI_DAVKY} dní – opakované odoslanie po takom čase nehrozí; história zmien ostáva v AuditLogu,
 * - **vybavené AI návrhy** (`ai_navrh` v stave prijatý alebo zamietnutý) rozhodnuté pred viac než {@link DNI_NAVRHY}
 *   dňami. AuditLog a spotreba AI na ne ostanú bez odkazu (`ai_navrh_id` → null, cudzí kľúč `on delete set null`);
 *   zdroj zmeny „AI“ v AuditLogu ostáva. Čakajúce návrhy a plány sprievodcu sa nemažú.
 *
 * Nič iné. Plain importy s príponou `.ts` – beží aj priamo v Node 22 bez bundlera (scripts/db/uprac.ts).
 */

export const DNI_DAVKY = 30
export const DNI_NAVRHY = 180

export type VysledokUpratovania = { davky: number; navrhy: number }

const DEN_MS = 24 * 60 * 60 * 1000

/** Zmaže staré dávky a vybavené AI návrhy (jedna transakcia); vráti počty zmazaných riadkov. */
export async function upracDatabazu(databaza: DbAleboTransakcia, teraz: Date = new Date()): Promise<VysledokUpratovania> {
  const hranicaDavok = new Date(teraz.getTime() - DNI_DAVKY * DEN_MS)
  const hranicaNavrhov = new Date(teraz.getTime() - DNI_NAVRHY * DEN_MS)
  return databaza.transaction(async (tx) => {
    const davky = await tx.delete(ulozenaDavka).where(lt(ulozenaDavka.kedy, hranicaDavok)).returning({ id: ulozenaDavka.id })
    const navrhy = await tx
      .delete(aiNavrh)
      .where(and(inArray(aiNavrh.stav, ['prijaty', 'zamietnuty']), lt(sql`coalesce(${aiNavrh.rozhodnute}, ${aiNavrh.vytvorene})`, hranicaNavrhov)))
      .returning({ id: aiNavrh.id })
    return { davky: davky.length, navrhy: navrhy.length }
  })
}

/** Riadok do denníka zálohy: „zmazané dávky ukladania: 12 (staršie než 30 dní), AI návrhy: 3 (vybavené pred 180 dňami)“. */
export function popisUpratovania(v: VysledokUpratovania): string {
  return `zmazané dávky ukladania: ${v.davky} (staršie než ${DNI_DAVKY} dní), AI návrhy: ${v.navrhy} (prijaté alebo zamietnuté pred viac než ${DNI_NAVRHY} dňami)`
}
