import { and, eq, inArray, ne, sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { katalogPolozka, konfiguratorDefinicia, modul, nastavenieModulu } from '../../lib/db/schema/index.ts'
import { nacitajVerziuVTransakcii } from '../../lib/data/jadro/riadky.ts'
import { poslednaVerzia } from '../../lib/data/jadro/zakazky.ts'
import type { Rozpocet } from '../../lib/kalkulacia/index.ts'
import type { DefiniciaKonfiguratora } from '../../lib/kalkulacia/konfigurator/typy.ts'
import { definiciaSchema } from '../../lib/konfigurator/dynamicky/definicia.ts'

/**
 * Príprava E2E balíka Správa – Dlaždice a voľby (kolo k7): záloha a obnova aktívnej definície konfigurátora (testy ju
 * menia v Správe), aktívna definícia a rozpočet zákazky z databázy na overenie „nová zákazka ponúka, stará nie“.
 *
 * ```ts
 * const zaloha = await zalohaDefinicie()
 * … úpravy v Správe …
 * await upracK7(PREDPONA)          // najprv zákazky (pripínajú revízie)
 * await obnovDefiniciu(zaloha)     // ukazovateľ späť, nepoužité nové revízie preč, pôvodný dokument
 * ```
 */

async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-k7-sprava' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

export type ZalohaDefinicie = { kod: string; id: string; dokument: Record<string, unknown> }

/** Aktívna revízia konfigurátora (id a dokument) pred testom. */
export async function zalohaDefinicie(kod = 'stavba-praca'): Promise<ZalohaDefinicie> {
  return sDatabazou(async (db) => {
    const [n] = await db.select({ id: nastavenieModulu.definiciaId }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, kod))
    if (!n?.id) throw new Error(`Konfigurátor ${kod} nemá definíciu.`)
    const [d] = await db.select({ dokument: konfiguratorDefinicia.dokument }).from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, n.id))
    return { kod, id: n.id, dokument: d!.dokument }
  })
}

/**
 * Vráti aktívnu revíziu zo zálohy: ukazovateľ späť, revízie z testu, ktoré nič nepoužíva, zmaže a pôvodnej vráti
 * dokument (ak ju nepoužíva zákazka – inak sa nezmenila). Volať po upratovaní zákaziek testu.
 */
export async function obnovDefiniciu(z: ZalohaDefinicie): Promise<void> {
  await sDatabazou(async (db) => {
    await db.update(nastavenieModulu).set({ definiciaId: z.id }).where(eq(nastavenieModulu.modulKod, z.kod))
    const pouzite = (await db.selectDistinct({ id: modul.definiciaId }).from(modul).where(sql`${modul.definiciaId} is not null`)).map((r) => r.id as string)
    const ine = await db.select({ id: konfiguratorDefinicia.id }).from(konfiguratorDefinicia).where(and(eq(konfiguratorDefinicia.modulKod, z.kod), ne(konfiguratorDefinicia.id, z.id)))
    const mazat = ine.map((r) => r.id).filter((id) => !pouzite.includes(id))
    if (mazat.length) await db.delete(konfiguratorDefinicia).where(inArray(konfiguratorDefinicia.id, mazat))
    if (!pouzite.includes(z.id)) await db.update(konfiguratorDefinicia).set({ dokument: z.dokument }).where(eq(konfiguratorDefinicia.id, z.id))
  })
}

/** Aktívna definícia konfigurátora (po uložení v Správe). */
export async function aktivnaDefinicia(kod = 'stavba-praca'): Promise<{ id: string; revizia: number; definicia: DefiniciaKonfiguratora }> {
  return sDatabazou(async (db) => {
    const [n] = await db.select({ id: nastavenieModulu.definiciaId }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, kod))
    const [d] = await db.select().from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, n!.id!))
    return { id: d!.id, revizia: d!.revizia, definicia: definiciaSchema.parse(d!.dokument) }
  })
}

/** Definícia podľa id revízie. */
export async function definiciaRevizie(id: string): Promise<DefiniciaKonfiguratora> {
  return sDatabazou(async (db) => {
    const [d] = await db.select().from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, id))
    return definiciaSchema.parse(d!.dokument)
  })
}

/** Rozpočet poslednej verzie zákazky (moduly s voľbami a generovanými riadkami). */
export async function rozpocetZakazkyK7(zakazkaId: string): Promise<Rozpocet> {
  return sDatabazou(async (db) =>
    db.transaction(async (tx) => {
      const v = await poslednaVerzia(tx, zakazkaId)
      return (await nacitajVerziuVTransakcii(tx, v!.id))!.rozpocet
    }),
  )
}

/** Id položky cenníka podľa presného názvu (v konfigurátore). */
export async function idPolozkyCennika(nazov: string, kod = 'stavba-praca'): Promise<string> {
  return sDatabazou(async (db) => {
    const [p] = await db.select({ id: katalogPolozka.id }).from(katalogPolozka).where(and(eq(katalogPolozka.nazov, nazov), eq(katalogPolozka.modulKod, kod)))
    if (!p) throw new Error(`Položka cenníka „${nazov}“ nie je.`)
    return p.id
  })
}

