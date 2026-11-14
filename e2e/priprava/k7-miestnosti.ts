import { expect, type Locator, type Page } from '@playwright/test'
import { asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { miestnost, polozka, modul, verziaRozpoctu } from '../../lib/db/schema/rozpocet.ts'
import { nastavenia } from '../../lib/db/schema/nastavenia.ts'
import { sablonaMiestnosti } from '../../lib/db/schema/sprava.ts'

/**
 * Pomocníci E2E miestností zákazky (krok 2, `EditorMiestnosti`) a šablóny miestností a výpočtu plôch v Správe –
 * `e2e/k7-miestnosti.spec.ts`, `e2e/k4-vymery.spec.ts`, `e2e/k4-sprava-jednotky.spec.ts`. Môže ich použiť aj pás
 * miestností konfigurátora (lokátory sú v editore).
 *
 * ```ts
 * await boxMiestnosti(page).getByRole('button', { name: 'Kúpeľňa' }).click()   // čip šablóny (prázdny zoznam)
 * await poleMiestnosti(page, 'm1', 'dlzka').fill('3')                         // písanie = zmena hneď
 * await expect(suhrnMiestnosti(page)).toHaveText(/1 miestnosť · 5,4 m² podlahy/)
 * expect(await miestnostiVDb(id)).toEqual([...])
 * const obnov = await zalohujSablonuAVypocet(); try { … } finally { await obnov() }
 * ```
 */

async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-k7-miestnosti' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/** Box Miestnosti v kroku 2. */
export function boxMiestnosti(page: Page): Locator {
  return page.locator('[data-rz="miestnosti-zakazky"]')
}

/** Súhrn v hlavičke boxu („7 miestností · 68,4 m² podlahy · 195 m² stien“). */
export function suhrnMiestnosti(page: Page): Locator {
  return boxMiestnosti(page).locator('[data-rz="suhrn-miestnosti"]')
}

/** Riadok miestnosti podľa kódu (m1, m2 …). */
export function riadokMiestnosti(page: Page, kod: string): Locator {
  return page.locator(`[data-rz="editor-miestnosti"] [data-miestnost="${kod}"]`)
}

/** Pole riadku: nazov, dlzka, sirka, vyska, dvere, okna. */
export function poleMiestnosti(page: Page, kod: string, pole: 'nazov' | 'dlzka' | 'sirka' | 'vyska' | 'dvere' | 'okna'): Locator {
  return riadokMiestnosti(page, kod).locator(`[data-pole="${pole}"]`)
}

/** Tichý výpočet pod riadkom („podlaha 21,84 m² · steny …“). */
export function vypocetMiestnosti(page: Page, kod: string): Locator {
  return riadokMiestnosti(page, kod).locator('[data-rz="vypocet-miestnosti"]')
}

/** Kódy riadkov editora v poradí. */
export async function kodyMiestnosti(page: Page): Promise<string[]> {
  return page.locator('[data-rz="editor-miestnosti"] [data-miestnost]').evaluateAll((r) => r.map((x) => x.getAttribute('data-miestnost') ?? ''))
}

/** Oznam nad spodnou lištou (pridaná / odobratá miestnosť s Vrátiť). */
export function oznamListy(page: Page): Locator {
  return page.locator('[data-rz="oznam-listy"]')
}

/** Text bez pevných medzier (čísla a jednotky). */
export async function textBezNb(l: Locator): Promise<string> {
  return ((await l.textContent()) ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim()
}

export type MiestnostVDb = { kod: string; nazov: string; dlzka: number | null; sirka: number | null; vyska: number | null; dvere: number; okna: number; znacky: string[] }

/** Miestnosti poslednej verzie zákazky v DB (v poradí). */
export async function miestnostiVDb(zakazkaId: string): Promise<MiestnostVDb[]> {
  return sDatabazou(async (databaza) => {
    const [v] = await databaza.select({ id: verziaRozpoctu.id }).from(verziaRozpoctu).where(eq(verziaRozpoctu.zakazkaId, zakazkaId)).orderBy(desc(verziaRozpoctu.cislo)).limit(1)
    if (!v) throw new Error('Zákazka nemá verziu.')
    const riadky = await databaza.select().from(miestnost).where(eq(miestnost.verziaId, v.id)).orderBy(asc(miestnost.poradie))
    const n = (x: string | null) => (x === null ? null : Number(x))
    return riadky.map((r) => ({ kod: r.kod, nazov: r.nazov, dlzka: n(r.dlzka), sirka: n(r.sirka), vyska: n(r.vyska), dvere: r.dvere, okna: r.okna, znacky: [...r.znacky] }))
  })
}

/** Súčet predaja generovaných riadkov modulu v poslednej verzii (množstvo × nákup × (1 + prirážka) – iba porovnanie zmeny). */
export async function generovaneRiadkyVDb(zakazkaId: string, kod: string): Promise<{ pocet: number; mnozstvo: number }> {
  return sDatabazou(async (databaza) => {
    const [v] = await databaza.select({ id: verziaRozpoctu.id }).from(verziaRozpoctu).where(eq(verziaRozpoctu.zakazkaId, zakazkaId)).orderBy(desc(verziaRozpoctu.cislo)).limit(1)
    if (!v) throw new Error('Zákazka nemá verziu.')
    const [m] = await databaza.select({ id: modul.id }).from(modul).where(sql`${modul.verziaId} = ${v.id} and ${modul.kod} = ${kod}`)
    if (!m) throw new Error(`Modul ${kod} nie je.`)
    const [r] = await databaza
      .select({ pocet: sql<number>`count(*)::int`, mnozstvo: sql<string>`coalesce(sum(${polozka.mnozstvo}), 0)` })
      .from(polozka)
      .where(sql`${polozka.modulId} = ${m.id} and ${polozka.konfigKluc} is not null`)
    return { pocet: r?.pocet ?? 0, mnozstvo: Number(r?.mnozstvo ?? 0) }
  })
}

/**
 * Záloha šablóny miestností (všetky stĺpce, ktoré Správa mení) a výpočtu plôch – vráti obnovu. Šablóny, ktoré test
 * pridal (kód s predponou `e2e`), obnova zmaže.
 */
export async function zalohujSablonuAVypocet(): Promise<() => Promise<void>> {
  const zaloha = await sDatabazou(async (databaza) => ({
    sablony: await databaza.select().from(sablonaMiestnosti),
    vypocet: (await databaza.select({ v: nastavenia.vypocetMiestnosti }).from(nastavenia).where(eq(nastavenia.id, 1)))[0]?.v,
  }))
  return () =>
    sDatabazou(async (databaza) => {
      await databaza.delete(sablonaMiestnosti).where(sql`${sablonaMiestnosti.kod} like 'e2e%'`)
      const ids = zaloha.sablony.map((s) => s.id)
      if (ids.length > 0) {
        for (const s of zaloha.sablony) {
          await databaza
            .update(sablonaMiestnosti)
            .set({ kod: s.kod, nazov: s.nazov, poradie: s.poradie, aktivna: s.aktivna, dlzka: s.dlzka, sirka: s.sirka, dvere: s.dvere, okna: s.okna, znacky: s.znacky, vNovejZakazke: s.vNovejZakazke })
            .where(inArray(sablonaMiestnosti.id, [s.id]))
        }
      }
      if (zaloha.vypocet) await databaza.update(nastavenia).set({ vypocetMiestnosti: zaloha.vypocet }).where(eq(nastavenia.id, 1))
    })
}

/** Stránka nepreteká vodorovne. */
export async function bezPretecenia(page: Page): Promise<void> {
  const pretecenie = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(pretecenie).toBeLessThanOrEqual(0)
}
