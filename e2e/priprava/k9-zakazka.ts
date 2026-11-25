import { eq, sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { firma } from '../../lib/db/schema/firma.ts'
import { verziaRozpoctu } from '../../lib/db/schema/rozpocet.ts'
import { zakazka, zakazkaKlient } from '../../lib/db/schema/zakazka.ts'
import { navrhPredpony } from '../../lib/firmy/cislovanie.ts'

/**
 * Pomocníci E2E kola k9 – zákazková časť (výber firmy pre zákazku, firemné údaje klienta s VIES). Firmy a klient sa
 * pripravujú priamo v testovacej databáze (nie cez Správu → Firmy a ponuka). Po teste `obnovNastavenia`
 * (`e2e/priprava/databaza.ts`) vráti jedinú predvolenú firmu bez údajov a zákazky dostanú predvolenú.
 *
 * ```ts
 * const [a, b, c] = await pripravFirmy(FIRMY_E2E)            // a = predvolená (údaje sa zapíšu do nej)
 * await nastavFirmuZakazky(zakazkaId, b)
 * test.afterAll(async () => { await zmazTestovacieDataPodlaNazvu(nazov); await obnovNastavenia() })
 * ```
 */

async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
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

export type FirmaE2e = { nazov: string; adresa: string; ico: string; dic: string; icDph: string; aktivna?: boolean }

/** Tri vymyslené firmy (žiadne skutočné údaje) – prvá sa zapíše do predvolenej firmy. */
export const FIRMY_E2E: readonly FirmaE2e[] = [
  { nazov: 'Prvá Stavebná E2E s. r. o.', adresa: 'Skúšobná 1, 811 01 Bratislava', ico: '11111111', dic: '2011111111', icDph: 'SK2011111111' },
  { nazov: 'Druhá Interiérová E2E s. r. o.', adresa: 'Testovacia 2, 040 01 Košice', ico: '22222222', dic: '2022222222', icDph: 'SK2022222222' },
  { nazov: 'Tretia Montážna E2E a. s.', adresa: 'Vzorová 3, 010 01 Žilina', ico: '33333333', dic: '2033333333', icDph: 'SK2033333333' },
]

/**
 * Firmy na výber: prvá = predvolená (prepíšu sa jej údaje), ďalšie sa založia v poradí. Vráti id v rovnakom poradí.
 * Ostatné firmy (z predošlého behu) sa najprv zmažú a ich zákazky dostanú predvolenú.
 */
export async function pripravFirmy(firmy: readonly FirmaE2e[] = FIRMY_E2E): Promise<string[]> {
  return sDatabazou(async (databaza) =>
    databaza.transaction(async (tx) => {
      await tx.execute(sql`update zakazka set firma_id = predvolena_firma_id() where firma_id <> predvolena_firma_id()`)
      await tx.execute(sql`delete from firma where not predvolena`)
      const [prva, ...dalsie] = firmy
      if (!prva) throw new Error('Aspoň jedna firma.')
      const [predvolena] = await tx
        .update(firma)
        .set({ nazov: prva.nazov, adresa: prva.adresa, ico: prva.ico, dic: prva.dic, icDph: prva.icDph, vies: null, poradie: 0 })
        .where(eq(firma.predvolena, true))
        .returning({ id: firma.id })
      if (!predvolena) throw new Error('Chýba predvolená firma.')
      const ids = [predvolena.id]
      // predpona čísla musí byť medzi firmami jedinečná (migrácia 0015) – návrh z názvu ako pri „Pridať firmu“
      const obsadene = ['']
      for (const [i, f] of dalsie.entries()) {
        const predponaCisla = navrhPredpony(f.nazov, obsadene)
        obsadene.push(predponaCisla)
        const [r] = await tx
          .insert(firma)
          .values({ nazov: f.nazov, adresa: f.adresa, ico: f.ico, dic: f.dic, icDph: f.icDph, aktivna: f.aktivna ?? true, poradie: i + 1, predponaCisla })
          .returning({ id: firma.id })
        ids.push(r!.id)
      }
      return ids
    }),
  )
}

/** Zmena údajov firmy (ako by ich zmenil Admin v Správe) – overenie, že odoslaná verzia ostáva na snímke. */
export async function upravFirmu(id: string, zmeny: Partial<FirmaE2e>): Promise<void> {
  await sDatabazou(async (databaza) => {
    await databaza.update(firma).set(zmeny).where(eq(firma.id, id))
  })
}

/** Firma zákazky priamo v databáze. */
export async function nastavFirmuZakazky(zakazkaId: string, firmaId: string): Promise<void> {
  await sDatabazou(async (databaza) => {
    await databaza.update(zakazka).set({ firmaId }).where(eq(zakazka.id, zakazkaId))
  })
}

/** Id firmy zákazky. */
export async function firmaZakazky(zakazkaId: string): Promise<string | null> {
  return sDatabazou(async (databaza) => {
    const [z] = await databaza.select({ firmaId: zakazka.firmaId }).from(zakazka).where(eq(zakazka.id, zakazkaId))
    return z?.firmaId ?? null
  })
}

/** Id zákazky podľa názvu (zákazka založená cez UI). */
export async function zakazkaPodlaNazvu(nazov: string): Promise<{ id: string; firmaId: string } | null> {
  return sDatabazou(async (databaza) => {
    const [z] = await databaza.select({ id: zakazka.id, firmaId: zakazka.firmaId }).from(zakazka).where(eq(zakazka.nazov, nazov))
    return z ?? null
  })
}

/** Uložený klient zákazky (IČO, DIČ, IČ DPH, výsledok VIES, meno, adresa). */
export async function klientZakazky(zakazkaId: string) {
  return sDatabazou(async (databaza) => {
    const [k] = await databaza.select().from(zakazkaKlient).where(eq(zakazkaKlient.zakazkaId, zakazkaId))
    return k ?? null
  })
}

/** Prenesenie daňovej povinnosti na poslednej verzii zákazky priamo v databáze. */
export async function nastavPrenesenie(zakazkaId: string, zapnute: boolean): Promise<void> {
  await sDatabazou(async (databaza) => {
    await databaza
      .update(verziaRozpoctu)
      .set({ prenesenieDanovejPovinnosti: zapnute })
      .where(sql`${verziaRozpoctu.id} = (select id from verzia_rozpoctu where zakazka_id = ${zakazkaId}::uuid order by cislo desc limit 1)`)
  })
}

/** Id poslednej verzie zákazky (PDF odoslanej verzie – vydané ponuky). */
export async function poslednaVerziaZakazky(zakazkaId: string): Promise<string> {
  return sDatabazou(async (databaza) => {
    const [v] = await databaza.select({ id: verziaRozpoctu.id }).from(verziaRozpoctu).where(eq(verziaRozpoctu.zakazkaId, zakazkaId)).orderBy(sql`${verziaRozpoctu.cislo} desc`).limit(1)
    if (!v) throw new Error('Zákazka nemá verziu.')
    return v.id
  })
}

/** Firemné údaje klienta priamo v databáze (bez overenia vo VIES, ak `vies` chýba). */
export async function nastavKlienta(zakazkaId: string, udaje: { ico?: string; dic?: string; icDph?: string; vies?: null }): Promise<void> {
  await sDatabazou(async (databaza) => {
    await databaza.update(zakazkaKlient).set(udaje).where(eq(zakazkaKlient.zakazkaId, zakazkaId))
  })
}

/** Id firiem v poradí výberu (predvolená prvá) – bez zmeny dát. */
export async function idFiriem(): Promise<string[]> {
  return sDatabazou(async (databaza) => (await databaza.select({ id: firma.id }).from(firma).orderBy(firma.poradie)).map((f) => f.id))
}
