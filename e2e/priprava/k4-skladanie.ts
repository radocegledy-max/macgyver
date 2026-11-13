import { createHash } from 'node:crypto'
import { expect, type Locator, type Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { png } from '../../lib/testy/obrazky.ts'
import { otvorStranku } from './hydratacia.ts'

/**
 * Pomocníci E2E kroku 3 Skladanie (Koncept 3 §4.4): príprava dát priamo v testovacej databáze (zapnuté konfigurátory,
 * výmery, položky cenníka s obrázkom, zostavy) a lokátory obrazovky (karta položky, nadpis kroku, prehľad krokov,
 * ponuka ⋯ kroku, spodná lišta je v `k4.ts`). Testy po sebe upracú zákazky (`upracZakazky`) aj cenník a zostavy
 * s predponou (`upracCennik`).
 *
 * ```ts
 * const id = await zalozZakazku(nazov)                 // prázdna (k4.ts)
 * await nechajZapnute(id, ['podlaha', SANITA])
 * await otvorZakazku(page, id)
 * await otvorSkladanie(page, SANITA, 5)                // /modul/<kód>?krok=5
 * await kartaPolozky(page, 'Dlažba').getByRole('button', { name: 'Pridať Dlažba' }).click()
 * ```
 */

/** Konfigurátor Batérie / sanita (7 krokov, zostavy v cenníku). */
export const SANITA = 'baterie-sanita-obklad-dlazba-radiatory'

async function sDatabazou<T>(akcia: (db: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const db = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-skladanie' })
  try {
    return await akcia(db)
  } finally {
    await db.$client.end()
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Dáta
// ---------------------------------------------------------------------------------------------------------------

/** V poslednej (každej) verzii zákazky nechá zapnuté iba dané konfigurátory – postup skladania ide iba cez ne. */
export async function nechajZapnute(zakazkaId: string, kody: readonly string[]): Promise<void> {
  await sDatabazou((db) =>
    db.execute(sql`
      update modul set zapnuty = (kod = any(${`{${kody.join(',')}}`}::text[]))
      where verzia_id in (select id from verzia_rozpoctu where zakazka_id = ${zakazkaId}::uuid)`),
  )
}

/** Zadaná výmera zákazky (posledná verzia), napr. `{ kod: 'podlaha_kupelne', nazov: 'Podlaha kúpeľne', hodnota: '6.5' }`. */
export async function pridajVymeru(zakazkaId: string, v: { kod: string; nazov: string; mj?: string; hodnota: string }): Promise<void> {
  await sDatabazou((db) =>
    db.execute(sql`
      insert into vymera (verzia_id, kod, nazov, mj, poradie, hodnota)
      select id, ${v.kod}, ${v.nazov}, ${v.mj ?? 'm2'}, 100, ${v.hodnota} from verzia_rozpoctu
      where zakazka_id = ${zakazkaId}::uuid order by cislo desc limit 1`),
  )
}

/** Položka cenníka s cenou (nákup / MJ) v konfigurátore a sekcii; voliteľne s obrázkom PNG – vráti id. */
export async function zalozPolozkuCennika(p: {
  nazov: string
  modul: string
  sekcia: string
  mj?: string
  nakup?: string
  obrazok?: { sirka: number; vyska: number }
}): Promise<string> {
  return sDatabazou(async (db) => {
    const r = await db.execute<{ id: string }>(sql`
      insert into katalog_polozka (nazov, modul_kod, sekcia, mj) values (${p.nazov}, ${p.modul}, ${p.sekcia}, ${p.mj ?? 'ks'}) returning id`)
    const id = r.rows[0]?.id as string
    await db.execute(sql`insert into katalog_cena (katalog_polozka_id, platnost_od, nakup_mj, zdroj) values (${id}, '2026-01-01', ${p.nakup ?? '100'}, 'rucne')`)
    if (p.obrazok) {
      const data = png(p.obrazok.sirka, p.obrazok.vyska)
      const sha = createHash('sha256').update(data).digest('hex')
      await db.execute(
        sql`insert into obrazok_cennika (id, typ, data, sirka, vyska, velkost) values (${sha}, 'image/png', ${data}, ${p.obrazok.sirka}, ${p.obrazok.vyska}, ${data.byteLength}) on conflict do nothing`,
      )
      await db.execute(sql`update katalog_polozka set obrazok_id = ${sha} where id = ${id}`)
    }
    return id
  })
}

/** Id aktívnej položky cenníka podľa konfigurátora a názvu. */
export async function idPolozkyCennika(modul: string, nazov: string): Promise<string> {
  return sDatabazou(async (db) => {
    const r = await db.execute<{ id: string }>(sql`select id from katalog_polozka where modul_kod = ${modul} and nazov = ${nazov} and aktivna limit 1`)
    const id = r.rows[0]?.id
    if (!id) throw new Error(`V cenníku ${modul} chýba „${nazov}“.`)
    return id
  })
}

export type PolozkaTestovacejZostavy = {
  id: string
  pravidlo: 'pevne' | 'vymera' | 'cennik'
  mnozstvo?: string
  vymera?: string
  koeficient?: string
  skupina?: string
  predvolena?: boolean
}

/** Zostava konfigurátora priamo v databáze (poradie 0 – v zozname prvá) – vráti id. */
export async function zalozZostavu(z: { modul: string; nazov: string; popis?: string; polozky: readonly PolozkaTestovacejZostavy[] }): Promise<string> {
  return sDatabazou(async (db) => {
    const r = await db.execute<{ id: string }>(sql`insert into zostava (modul_kod, nazov, popis, poradie) values (${z.modul}, ${z.nazov}, ${z.popis ?? 'Skúšobná zostava E2E'}, 0) returning id`)
    const id = r.rows[0]?.id as string
    let poradie = 0
    for (const p of z.polozky) {
      poradie += 1
      await db.execute(sql`
        insert into zostava_polozka (zostava_id, katalog_polozka_id, poradie, pravidlo, mnozstvo, vymera, koeficient, predvolena_vybrana, skupina)
        values (${id}, ${p.id}, ${poradie}, ${p.pravidlo}, ${p.mnozstvo ?? null}, ${p.vymera ?? null},
          ${p.koeficient ?? (p.pravidlo === 'vymera' ? '1' : null)}, ${p.predvolena ?? true}, ${p.skupina ?? ''})`)
    }
    return id
  })
}

/** Zmaže testovacie zostavy a položky cenníka, ktorých názov začína `predpona`, a nepoužité obrázky cenníka. */
export async function upracCennik(predpona: string): Promise<void> {
  const vzor = `${predpona.replace(/[\\%_]/g, (z) => `\\${z}`)}%`
  await sDatabazou(async (db) => {
    await db.execute(sql`delete from zostava where nazov like ${vzor}`)
    await db.execute(sql`delete from katalog_polozka where nazov like ${vzor}`)
    await db.execute(sql`delete from obrazok_cennika o where not exists (select 1 from katalog_polozka k where k.obrazok_id = o.id)`)
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Obrazovka
// ---------------------------------------------------------------------------------------------------------------

/** Koreň obrazovky skladania po hydratácii (`data-krok` = otvorený krok od 1, `data-pohlad`). */
export function konfigurator(page: Page): Locator {
  return page.locator('[data-rz="konfigurator"][data-pripravene]')
}

/** Otvorí skladanie konfigurátora (aktívnej zákazky) na kroku `krok` (od 1; bez neho prvý) a počká naň. */
export async function otvorSkladanie(page: Page, kod: string, krok?: number): Promise<void> {
  await otvorStranku(page, krok && krok > 1 ? `/modul/${kod}?krok=${krok}` : `/modul/${kod}`)
  await expect(konfigurator(page)).toBeVisible()
}

/** Nadpis-otázka otvoreného kroku („WC – čo pôjde do ponuky?“). */
export function nadpisKroku(page: Page): Locator {
  return page.locator('[data-rz="nadpis-kroku"]')
}

/** Tichý riadok nad nadpisom („09 … · krok 3 zo 7 · konfigurátor 2 zo 4“) – tlačidlo prehľadu krokov. */
export function riadokPostupu(page: Page): Locator {
  return page.locator('[data-rz="prehlad"]')
}

/** Karta položky (z cenníka aj mimo neho) podľa názvu – na obrazovke alebo v kontajneri (dialóg hľadania). */
export function kartaPolozky(page: Page, nazov: string | RegExp, v?: Locator): Locator {
  return (v ?? konfigurator(page)).locator('[data-karta], [data-karta-mimo]').filter({ has: page.getByRole('heading', { name: nazov, exact: typeof nazov === 'string' }) })
}

/** Pole množstva v steppri karty. */
export function mnozstvo(karta: Locator): Locator {
  return karta.getByRole('textbox', { name: /^Množstvo/ })
}

/** Otvorí ponuku ⋯ kroku a vráti ju (`menu`). */
export async function otvorPonukuKroku(page: Page): Promise<Locator> {
  await page.locator('[data-rz="ponuka-kroku"] > button').click()
  const menu = page.locator('[data-rz="ponuka-kroku"] [role="menu"]')
  await expect(menu).toBeVisible()
  return menu
}

/** Zapne / vypne interné údaje cez ponuku ⋯ kroku. */
export async function nastavInterne(page: Page, zapnute: boolean): Promise<void> {
  const menu = await otvorPonukuKroku(page)
  const prepinac = menu.getByRole('menuitemcheckbox', { name: /^Zobraziť náklad a zisk/ })
  if ((await prepinac.getAttribute('aria-checked')) === String(zapnute)) {
    await page.keyboard.press('Escape')
    return
  }
  await prepinac.click()
}

/** Otvorený dialóg podľa názvu. */
export function dialog(page: Page, nazov: string | RegExp): Locator {
  return page.getByRole('dialog', { name: nazov })
}
