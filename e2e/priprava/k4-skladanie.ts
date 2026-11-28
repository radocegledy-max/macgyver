import { createHash } from 'node:crypto'
import { expect, type Locator, type Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { png } from '../../lib/testy/obrazky.ts'
import { otvorStranku } from './hydratacia.ts'

/**
 * Pomocníci E2E kroku 3 Skladanie (Vzhľad B §4.4): príprava dát priamo v testovacej databáze (zapnuté konfigurátory,
 * výmery, položky cenníka s obrázkom, zostavy) a lokátory obrazovky (riadok tabuľky položiek, nadpis, záložky sekcií,
 * ponuka ⋯ v riadku záložiek; spodná lišta je v `k4.ts`). Testy po sebe upracú zákazky (`upracZakazky`) aj cenník
 * a zostavy s predponou (`upracCennik`).
 *
 * ```ts
 * const id = await zalozZakazku(nazov)                 // prázdna (k4.ts)
 * await nechajZapnute(id, [GENERICKY, SANITA])
 * await otvorZakazku(page, id)
 * await otvorSkladanie(page, SANITA, 5)                // /modul/<kód>?krok=5
 * await pridat(riadokPolozky(page, 'Dlažba')).click()  // „+ Pridať“ (alebo zaskrtnutie(…).check())
 * await otvorSekciu(page, 'WC')                        // klik na záložku sekcie
 * ```
 */

/**
 * Konfigurátor Batérie / sanita (7 krokov, zostavy v cenníku) – ako tabuľkový iba s `modulyBezDefinicie([SANITA])`
 * (`bez-definicie.ts`; od k17 má definíciu 09).
 */
export const SANITA = 'baterie-sanita-obklad-dlazba-radiatory'

/**
 * Konfigurátor s jednou sekciou, posledný v poradí (Režijné náklady – 18, sekcia „Práca“, 21 položiek po 17,50 € / hod)
 * – testy starého tabuľkového konfigurátora a väzieb na bežné výmery (krok 2). Kolo k16: Podlaha je dynamický
 * konfigurátor 05, testy, ktoré ju brali ako tabuľkový, idú sem (docs/KONFIGURATOR-PODLAHA.md §8.5, §10.1 bod 9).
 * Kolo k17: definíciu má každý modul 01 – 18 – **bez definície iba s `modulyBezDefinicie([GENERICKY])`** /
 * `bezDefinicie` (`bez-definicie.ts`, docs/KOLO-K17.md K6, docs/KONFIGURATOR-REZIA.md §6.2).
 */
export const GENERICKY = 'rezijne-naklady'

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

/**
 * Položka cenníka s cenou (nákup / MJ) v konfigurátore a sekcii; voliteľne s obrázkom PNG a s predvolenou väzbou na
 * bežnú výmeru (`vazba` – konfigurátor bez definície ju potom v kroku 2 ponúkne ako pole, kolo k16) – vráti id.
 */
export async function zalozPolozkuCennika(p: {
  nazov: string
  modul: string
  sekcia: string
  mj?: string
  nakup?: string
  obrazok?: { sirka: number; vyska: number }
  vazba?: string
}): Promise<string> {
  return sDatabazou(async (db) => {
    const r = await db.execute<{ id: string }>(sql`
      insert into katalog_polozka (nazov, modul_kod, sekcia, mj, predvolena_vazba) values (${p.nazov}, ${p.modul}, ${p.sekcia}, ${p.mj ?? 'ks'}, ${p.vazba ?? null}) returning id`)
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

/**
 * Nadpis obrazovky (`h1` = názov konfigurátora; pre čítačku za ním skrytý názov sekcie: „Stavba – práca – Práce
 * maliarske“) – po Ďalej / Späť naň ide focus.
 */
export function nadpisKroku(page: Page): Locator {
  return page.locator('[data-rz="nadpis-kroku"]')
}

/** Riadok záložiek sekcií (navigácia „Sekcie konfigurátora“). */
export function zalozkySekcii(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Sekcie konfigurátora' })
}

/** Záložka sekcie podľa názvu (odkaz; prístupný názov „<sekcia> <počet> – nález agenta“ – počet a nález nepovinné). */
export function zalozka(page: Page, nazov: string): Locator {
  const vyraz = nazov.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return zalozkySekcii(page).getByRole('link', { name: new RegExp(`^${vyraz}( \\d+)?( – nález agenta)?$`) })
}

/** Aktuálna záložka (sekcia otvorená v adrese `?krok=<n>`). */
export function aktivnaZalozka(page: Page): Locator {
  return zalozkySekcii(page).locator('a[aria-current="step"]')
}

/** Otvorí sekciu klikom na jej záložku a počká, kým je aktuálna. */
export async function otvorSekciu(page: Page, nazov: string): Promise<void> {
  const z = zalozka(page, nazov)
  await z.click()
  await expect(z).toHaveAttribute('aria-current', 'step')
}

/**
 * Riadok tabuľky položiek (položka cenníka aj mimo neho; `rowgroup`) podľa presného názvu – na obrazovke alebo
 * v kontajneri (dialóg hľadania). Položka cenníka vybraná viackrát = viac riadkov.
 */
export function riadokPolozky(page: Page, nazov: string | RegExp, v?: Locator): Locator {
  return (v ?? konfigurator(page)).locator('[data-karta], [data-karta-mimo]').filter({ has: page.locator('[data-nazov]').getByText(nazov, { exact: typeof nazov === 'string' }) })
}

/** Zaškrtnutie riadku (pridať / odobrať položku). */
export function zaskrtnutie(riadok: Locator): Locator {
  return riadok.locator('[data-rz="vyber-polozky"]')
}

/** „+ Pridať“ nevybraného riadku. */
export function pridat(riadok: Locator): Locator {
  return riadok.locator('[data-rz="pridat"]')
}

/** Tiché ikonové „Upraviť“ vybraného riadku (Podrobnosti; Čitateľ „Podrobnosti“). */
export function upravit(riadok: Locator): Locator {
  return riadok.locator('[data-rz="upravit"]')
}

/** Pole množstva v riadku. */
export function mnozstvo(riadok: Locator): Locator {
  return riadok.getByRole('textbox', { name: /^Množstvo/ })
}

/** Otvorí ponuku ⋯ v riadku záložiek a vráti ju (`menu`). */
export async function otvorPonukuKroku(page: Page): Promise<Locator> {
  await page.locator('[data-rz="ponuka-kroku"] > button').click()
  const menu = page.locator('[data-rz="ponuka-kroku"] [role="menu"]')
  await expect(menu).toBeVisible()
  return menu
}

/** Zapne / vypne interné údaje cez ponuku ⋯ (Zobraziť náklad a zisk). */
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
