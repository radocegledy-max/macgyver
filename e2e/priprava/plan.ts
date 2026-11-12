import { and, desc, eq, isNull } from 'drizzle-orm'
import { nacitajVerziu, type NacitanaVerzia } from '../../lib/data/jadro/riadky.ts'
import { archivujZakazkuDb } from '../../lib/data/jadro/zakazky.ts'
import { overTestovaciuDatabazu, vytvorDatabazu, type Databaza } from '../../lib/db/klient.ts'
import { verziaRozpoctu } from '../../lib/db/schema/rozpocet.ts'
import { zakazka } from '../../lib/db/schema/zakazka.ts'

/**
 * Dáta zákaziek, ktoré v E2E vznikli zo sprievodcu (nové id nepoznáme vopred – hľadá sa podľa jedinečného názvu),
 * priamo z testovacej databázy (DATABASE_URL_TEST, nikdy nie ostrá). Každá funkcia si otvorí a zatvorí spojenie.
 */
async function sDatabazou<T>(akcia: (databaza: Databaza) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

async function poslednaVerzia(databaza: Databaza, zakazkaId: string): Promise<NacitanaVerzia> {
  const [v] = await databaza
    .select({ id: verziaRozpoctu.id })
    .from(verziaRozpoctu)
    .where(eq(verziaRozpoctu.zakazkaId, zakazkaId))
    .orderBy(desc(verziaRozpoctu.cislo))
    .limit(1)
  const n = v ? await nacitajVerziu(databaza, v.id) : null
  if (!n) throw new Error(`Zákazka ${zakazkaId} nemá verziu rozpočtu.`)
  return n
}

/** Nearchivovaná zákazka s presne týmto názvom (najnovšia) – null, ak taká nie je. */
export async function zakazkaPodlaNazvu(nazov: string): Promise<{ zakazkaId: string; verziaId: string } | null> {
  return sDatabazou(async (databaza) => {
    const [z] = await databaza
      .select({ id: zakazka.id })
      .from(zakazka)
      .where(and(eq(zakazka.nazov, nazov), isNull(zakazka.archivovanaKedy)))
      .orderBy(desc(zakazka.vytvorene))
      .limit(1)
    if (!z) return null
    return { zakazkaId: z.id, verziaId: (await poslednaVerzia(databaza, z.id)).verzia.id }
  })
}

/** Rozpočet poslednej verzie zákazky (na výpočet očakávaných súčtov enginom v teste). */
export async function rozpocetZakazky(zakazkaId: string): Promise<NacitanaVerzia['rozpocet']> {
  return sDatabazou(async (databaza) => (await poslednaVerzia(databaza, zakazkaId)).rozpocet)
}

/** Archivuje všetky nearchivované zákazky s týmto názvom (upratanie po teste). */
export async function archivujZakazkyPodlaNazvu(nazov: string): Promise<void> {
  await sDatabazou(async (databaza) => {
    const zakazky = await databaza
      .select({ id: zakazka.id })
      .from(zakazka)
      .where(and(eq(zakazka.nazov, nazov), isNull(zakazka.archivovanaKedy)))
    for (const z of zakazky) await databaza.transaction((tx) => archivujZakazkuDb(tx, z.id, null))
  })
}
