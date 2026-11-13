import type { Page } from '@playwright/test'
import { eq, like, sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { dodavatel, katalogCena, katalogPolozka } from '../lib/db/schema/katalog.ts'
import { nastavenia } from '../lib/db/schema/nastavenia.ts'
import { nastavenieModulu } from '../lib/db/schema/sprava.ts'
import { obnovNastavenia, zalozZakazkuZoVzoru, zmazTestovaciuZakazku } from './priprava/databaza'
import { otvorStranku } from './priprava/hydratacia'
import { STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Správa · Ceny a prirážky (KONCEPT-2 §7.2, iba Admin): spoločné prirážky (presun z Firma a ponuka, tam odkaz),
 * prirážky konfigurátorov v tabuľke, rabat dodávateľa (predvyplní sa pri novej cene v Cenníku), upozornenie na starú
 * cenu (počet položiek naživo, štítok v konfigurátore aj pre Rozpočtára) a oprávnenia. Test po sebe vráti
 * nastavenia, prirážky konfigurátorov, rabaty a dátumy cien priamo v databáze.
 */

const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const jadro = () => test.skip(test.info().project.name === 'lap-1024', 'jadro: 1440 a 390')

async function sDatabazou<T>(akcia: (db: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST as string
  overTestovaciuDatabazu(adresa)
  const db = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
  try {
    return await akcia(db)
  } finally {
    await db.$client.end()
  }
}

const LAMINAT = 'Podlaha laminátová HOME Classic%'
let prirazky: { kod: string; p: string | null; m: string | null }[] = []
let rabaty: { id: string; r: string | null }[] = []
let ceny: { id: string; od: string }[] = []
const zakazky: string[] = []

test.beforeAll(async () => {
  await sDatabazou(async (db) => {
    prirazky = await db.select({ kod: nastavenieModulu.modulKod, p: nastavenieModulu.predvolenaPrirazka, m: nastavenieModulu.minimalnaPrirazka }).from(nastavenieModulu)
    rabaty = await db.select({ id: dodavatel.id, r: dodavatel.predvolenyRabat }).from(dodavatel)
    ceny = await db
      .select({ id: katalogCena.id, od: katalogCena.platnostOd })
      .from(katalogCena)
      .innerJoin(katalogPolozka, eq(katalogPolozka.id, katalogCena.katalogPolozkaId))
      .where(like(katalogPolozka.nazov, LAMINAT))
  })
})

test.afterAll(async () => {
  for (const id of zakazky.splice(0)) await zmazTestovaciuZakazku(id)
  await obnovNastavenia()
  await sDatabazou(async (db) => {
    await db.update(nastavenia).set({ staraCenaMesiacov: null }).where(eq(nastavenia.id, 1))
    for (const r of prirazky) await db.update(nastavenieModulu).set({ predvolenaPrirazka: r.p, minimalnaPrirazka: r.m }).where(eq(nastavenieModulu.modulKod, r.kod))
    for (const r of rabaty) await db.update(dodavatel).set({ predvolenyRabat: r.r }).where(eq(dodavatel.id, r.id))
    for (const c of ceny) await db.update(katalogCena).set({ platnostOd: c.od }).where(eq(katalogCena.id, c.id))
  })
})

const karta = (page: Page, id: string) => page.locator(`#${id}`)
const hlasenie = (page: Page, id: string, text: string) => karta(page, id).getByRole('status').filter({ hasText: text })

test.describe('Admin', () => {
  test.use({ storageState: STAV_PRIHLASENIA.admin })

  test('obrazovka v navigácii a na Prehľade; spoločná minimálna prirážka sa uloží; Firma a ponuka má odkaz s hodnotami', async ({ page }) => {
    jadro()
    await otvorStranku(page, '/sprava')
    await page.locator('[data-rz="karta-spravy-ceny"]').click()
    await expect(page).toHaveURL(/\/sprava\/ceny$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Ceny a prirážky' })).toBeVisible()
    for (const nadpis of ['Prirážky', 'DPH', 'Platnosť cien', 'Rabaty dodávateľov', 'Ceny položiek']) {
      await expect(page.getByRole('heading', { level: 2, name: nadpis, exact: true })).toBeVisible()
    }
    await expect(page.locator('[data-rz="prirazky-konfiguratorov"] [data-konfigurator]')).toHaveCount(18)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    const formular = page.getByRole('form', { name: 'Spoločné prirážky' })
    await formular.getByLabel('Minimálna prirážka').fill('15')
    await formular.getByRole('button', { name: 'Uložiť spoločné prirážky' }).click()
    await expect(hlasenie(page, 'prirazky', 'Spoločné prirážky sú uložené.')).toBeVisible()
    await expect(page.locator('[data-rz="pocet-vlastnych"]')).toContainText('minimum 15,0')

    await otvorStranku(page, '/sprava/firma')
    await expect(page.locator('[data-rz="odkaz-na-ceny"]')).toContainText(/Prirážka 20\s%\s·\sminimum 15\s%\s·\sDPH 23\s%/)
    await expect(page.getByRole('form', { name: 'Rozpočty' })).toHaveCount(0)
    await page.locator('[data-rz="odkaz-na-ceny"]').getByRole('link', { name: 'Otvoriť Ceny a prirážky' }).click()
    await expect(page).toHaveURL(/\/sprava\/ceny$/)

    // späť bez minima
    await page.getByRole('form', { name: 'Spoločné prirážky' }).getByLabel('Minimálna prirážka').fill('')
    await page.getByRole('form', { name: 'Spoločné prirážky' }).getByRole('button', { name: 'Uložiť spoločné prirážky' }).click()
    await expect(hlasenie(page, 'prirazky', 'Spoločné prirážky sú uložené.')).toBeVisible()
  })

  test('prirážky konfigurátorov v tabuľke: uloženie v riadku, chyba pri poli, prázdne = spoločná; to isté na stránke konfigurátora', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/sprava/ceny')
    const riadok = page.locator('[data-rz="prirazky-konfiguratorov"] [data-konfigurator="podlaha"]')
    const minimum = riadok.getByLabel('Minimálna prirážka – Podlaha')
    await minimum.fill('veľa')
    await minimum.press('Enter')
    await expect(minimum).toHaveAttribute('aria-invalid', 'true')
    await expect(riadok).toContainText('Minimálna prirážka musí byť od 0 do 1 000 %')
    await minimum.fill('30')
    await minimum.press('Tab')
    await expect(page.locator('[data-rz="prirazky-konfiguratorov"]').getByRole('status')).toContainText('Podlaha: minimálna prirážka 30,0')
    await otvorStranku(page, '/sprava/konfiguratory/podlaha')
    await expect(page.locator('#ceny').getByLabel('Minimálna prirážka')).toHaveValue('30')
    await otvorStranku(page, '/sprava/ceny')
    await riadok.getByLabel('Minimálna prirážka – Podlaha').fill('')
    await riadok.getByLabel('Minimálna prirážka – Podlaha').press('Enter')
    await expect(page.locator('[data-rz="prirazky-konfiguratorov"]').getByRole('status')).toContainText('Podlaha: minimálna prirážka je spoločná.')
  })

  test('rabat dodávateľa: uloženie v tabuľke; predvyplní sa pri novej cene „Cenník a rabat“; to isté pole v Dodávateľoch', async ({ page }) => {
    iba1440()
    const [polozka] = await sDatabazou((db) =>
      db
        .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, dodavatelId: katalogPolozka.dodavatelId, dodavatel: dodavatel.nazov })
        .from(katalogPolozka)
        .innerJoin(dodavatel, eq(dodavatel.id, katalogPolozka.dodavatelId))
        .where(like(katalogPolozka.nazov, LAMINAT)),
    )
    if (!polozka) throw new Error('Položka s dodávateľom chýba.')
    await otvorStranku(page, '/sprava/ceny')
    const riadok = page.locator(`[data-rz="rabaty-dodavatelov"] [data-dodavatel="${polozka.dodavatelId}"]`)
    await riadok.getByLabel(`Rabat – ${polozka.dodavatel}`).fill('12')
    await riadok.getByLabel(`Rabat – ${polozka.dodavatel}`).press('Enter')
    await expect(page.locator('[data-rz="rabaty-dodavatelov"]').getByRole('status')).toContainText(`${polozka.dodavatel}: rabat 12,0`)

    await otvorStranku(page, `/sprava/cennik?polozka=${polozka.id}`)
    const panel = page.getByRole('dialog')
    const novaCena = panel.locator('[data-rz="nova-cena"]')
    await novaCena.getByRole('button', { name: 'Cenník a rabat' }).click()
    await expect(novaCena.getByLabel('Rabat')).toHaveValue('12')
    await expect(novaCena).toContainText(`Predvolený rabat dodávateľa ${polozka.dodavatel}: 12 %.`)

    await otvorStranku(page, '/sprava/dodavatelia')
    await page.getByRole('button', { name: `Upraviť – ${polozka.dodavatel}`, exact: true }).click()
    await expect(page.getByRole('dialog').getByLabel('Predvolený rabat')).toHaveValue('12')
  })

  test('platnosť cien: počet starých cien naživo; štítok „cena z …“ v konfigurátore vidí aj Rozpočtár', async ({ page, browser }) => {
    iba1440()
    test.slow()
    await sDatabazou(async (db) => {
      for (const c of ceny) await db.update(katalogCena).set({ platnostOd: '2024-01-15' }).where(eq(katalogCena.id, c.id))
    })
    await otvorStranku(page, '/sprava/ceny')
    const formular = page.getByRole('form', { name: 'Upozornenie na starú cenu' })
    await expect(page.locator('[data-rz="pocet-starych-cien"]')).toHaveText(/Upozornenie je vypnuté\./)
    await formular.getByLabel('Upozorniť na cenu staršiu než').fill('6')
    await expect(page.locator('[data-rz="pocet-starych-cien"]')).toContainText(/Dnes by sa to týkalo 1\spoložky/)
    await formular.getByLabel('Upozorniť na cenu staršiu než').fill('0')
    await formular.getByRole('button', { name: 'Uložiť platnosť cien' }).click()
    await expect(formular.getByLabel('Upozorniť na cenu staršiu než')).toHaveAttribute('aria-invalid', 'true')
    await formular.getByLabel('Upozorniť na cenu staršiu než').fill('6')
    await formular.getByRole('button', { name: 'Uložiť platnosť cien' }).click()
    await expect(hlasenie(page, 'platnost', 'Upozornenie na starú cenu je uložené.')).toBeVisible()

    const id = await zalozZakazkuZoVzoru('E2E Ceny a prirážky – stará cena')
    zakazky.push(id)
    const kontext = await browser.newContext({ storageState: STAV_PRIHLASENIA.rozpoctar })
    try {
      const p = await kontext.newPage()
      await otvorStranku(p, `/zakazky/${id}/otvorit`)
      await otvorStranku(p, '/modul/podlaha')
      const karta = p.locator('[data-karta]').filter({ has: p.getByRole('heading', { name: /^Podlaha laminátová HOME Classic/ }) })
      await expect(karta.locator('[data-rz="stara-cena"]')).toHaveText(/cena z 15\. 1\. 2024/)
      await expect(p.locator('[data-rz="stara-cena"]')).toHaveCount(1)
    } finally {
      await kontext.close()
    }
    // vypnuté = bez štítku
    await formular.getByLabel('Upozorniť na cenu staršiu než').fill('')
    await formular.getByRole('button', { name: 'Uložiť platnosť cien' }).click()
    await expect(hlasenie(page, 'platnost', 'Upozornenie na starú cenu je vypnuté.')).toBeVisible()
    expect((await sDatabazou((db) => db.execute(sql`select stara_cena_mesiacov as m from nastavenia where id = 1`))).rows[0]).toEqual({ m: null })
  })
})

for (const [nazov, rola] of [
  ['Rozpočtár', 'rozpoctar'],
  ['Len na čítanie', 'citatel'],
] as const) {
  test.describe(nazov, () => {
    test.use({ storageState: STAV_PRIHLASENIA[rola] })

    test('Ceny a prirážky nevidí (ani v navigácii Správy)', async ({ page }) => {
      jadro()
      await otvorStranku(page, '/sprava/ceny')
      await expect(page.getByRole('heading', { name: 'Nemáte oprávnenie' })).toBeVisible()
      await expect(page.locator('#prirazky')).toHaveCount(0)
      await expect(page.getByRole('navigation', { name: 'Správa' }).getByRole('link', { name: 'Ceny a prirážky' })).toHaveCount(0)
    })
  })
}
