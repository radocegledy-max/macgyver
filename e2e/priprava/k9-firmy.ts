import type { Locator, Page } from '@playwright/test'
import { eq, sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { firma, type ViesJson } from '../../lib/db/schema/firma.ts'
import { dodavatel } from '../../lib/db/schema/katalog.ts'
import { navrhPredpony } from '../../lib/firmy/cislovanie.ts'

/**
 * Pomocníci E2E kola k9 – Správa → Firmy a ponuka a VIES pri dodávateľoch (k9-sprava-firmy, k9-dodavatelia-vies).
 * Príprava dát priamo v testovacej databáze (každá funkcia si otvorí a zatvorí vlastné spojenie); firmy po teste vráti
 * `obnovNastavenia` z `databaza.ts` (jedna prázdna predvolená firma).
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

/** Id predvolenej firmy. */
export async function idPredvolenejFirmy(): Promise<string> {
  return sDatabazou(async (databaza) => {
    const [f] = await databaza.select({ id: firma.id }).from(firma).where(eq(firma.predvolena, true))
    if (!f) throw new Error('Chýba predvolená firma.')
    return f.id
  })
}

/** Názov predvolenej firmy (zmena, ktorú inak robí Admin v úprave firmy). */
export async function pomenujPredvolenuFirmu(nazov: string): Promise<void> {
  await sDatabazou((databaza) => databaza.update(firma).set({ nazov }).where(eq(firma.predvolena, true)))
}

/**
 * Ďalšia firma (nie predvolená) na konci poradia – vráti id. `sZakazkou` = jedna zákazka (prvá podľa čísla) ju dostane
 * (firma je potom použitá a nedá sa zmazať).
 */
export async function pridajFirmu(nazov: string, moznosti: { ico?: string; aktivna?: boolean; sZakazkou?: boolean } = {}): Promise<string> {
  return sDatabazou(async (databaza) => {
    const [r] = await databaza.execute<{ m: number | null }>(sql`select max(poradie) as m from firma`).then((x) => x.rows)
    // predpona čísla musí byť medzi firmami jedinečná (migrácia 0015) – návrh z názvu ako pri „Pridať firmu“
    const obsadene = (await databaza.select({ p: firma.predponaCisla }).from(firma)).map((x) => x.p)
    const [f] = await databaza
      .insert(firma)
      .values({ nazov, ico: moznosti.ico ?? '', aktivna: moznosti.aktivna ?? true, poradie: (r?.m ?? 0) + 1, predponaCisla: navrhPredpony(nazov, obsadene) })
      .returning({ id: firma.id })
    if (!f) throw new Error('Firma sa nezaložila.')
    if (moznosti.sZakazkou) await databaza.execute(sql`update zakazka set firma_id = ${f.id} where id = (select id from zakazka order by cislo limit 1)`)
    return f.id
  })
}

/** Vynuluje obmedzenie overení vo VIES (10 za minútu na používateľa) – testy overujú veľa čísel za sebou. */
export async function vynulujLimitVies(): Promise<void> {
  await sDatabazou((databaza) => databaza.execute(sql`delete from obmedzenie_pokusov where kluc like 'vies|%'`))
}

/** Dodávateľ s DIČ, IČ DPH, adresou a uloženým overením VIES (príprava pre pohľad Rozpočtára) – vráti id. */
export async function zalozDodavatelaSVies(nazov: string, udaje: { dic?: string; icDph: string; adresa?: string; vies: ViesJson | null }): Promise<string> {
  return sDatabazou(async (databaza) => {
    const [d] = await databaza
      .insert(dodavatel)
      .values({ nazov, dic: udaje.dic ?? '', icDph: udaje.icDph, adresa: udaje.adresa ?? '', vies: udaje.vies })
      .returning({ id: dodavatel.id })
    if (!d) throw new Error('Dodávateľ sa nezaložil.')
    return d.id
  })
}

/** Zmaže dodávateľov z testov VIES (názov so začiatkom `zaklad` alebo názov z mocku VIES) – iba bez položiek cenníka. */
export async function zmazDodavatelovVies(zaklad: string): Promise<void> {
  await sDatabazou((databaza) =>
    databaza.execute(sql`delete from dodavatel d where (d.nazov like ${`${zaklad}%`} or d.nazov in ('VZOROVÁ STAVEBNÁ s. r. o.', 'ODBERATEĽ VZOR a. s.'))
      and not exists (select 1 from katalog_polozka k where k.dodavatel_id = d.id)`),
  )
}

/** Tabuľka firiem (zoznam s viacerými firmami) a jej riadok podľa názvu (`tr[data-firma]`). */
export function tabulkaFiriem(page: Page): Locator {
  return page.getByRole('table', { name: 'Firmy' })
}

export function riadokFirmy(page: Page, nazov: string): Locator {
  return tabulkaFiriem(page).locator(`tr[data-firma="${nazov}"]`)
}

/** Blok Stav pri úprave firmy. */
export function stavFirmy(page: Page): Locator {
  return page.locator('[data-rz="stav-firmy"]')
}

/** Formulár Údaje firmy a jeho riadok výsledku VIES. */
export function udajeFirmy(page: Page): Locator {
  return page.getByRole('form', { name: 'Údaje firmy' })
}

export function vysledokVies(oblast: Locator): Locator {
  return oblast.locator('[data-rz="vysledok-vies"]')
}
