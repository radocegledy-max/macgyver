import type { Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { otvorStranku } from './priprava/hydratacia'
import { STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Správa · História zmien (Koncept 2 §4, iba Admin) a texty ponuky vo Firma a ponuka: zmena, ktorú test práve spravil,
 * sa ukáže v histórii čitateľne (čo, čoho sa týka, pole, stará → nová, kto); filtre (druh, kto, zákazka, obdobie) sú
 * v adrese, stránkovanie Novšie / Staršie. Texty ponuky sa po uložení prejavia v náhľade ponuky. Test po sebe vráti
 * názov MJ a texty ponuky (aj priamo v databáze, keby zlyhal). Rozpočtár ani Čitateľ históriu nevidia.
 */

const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const zaznamy = (page: Page) => page.getByRole('list', { name: 'Zmeny' }).locator(':scope > li')
const NB = '[\\s\\u00A0]'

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

type Zaloha = { bm: string; uvod: string; zaver: string; platnost: number }
let zaloha: Zaloha

test.beforeAll(async () => {
  zaloha = await sDatabazou(async (db) => {
    const [mj] = (await db.execute(sql`select nazov from merna_jednotka where znacka = 'bm'`)).rows as { nazov: string }[]
    const [n] = (await db.execute(sql`select ponuka_uvod, ponuka_zaver, ponuka_platnost_dni from nastavenia where id = 1`)).rows as {
      ponuka_uvod: string
      ponuka_zaver: string
      ponuka_platnost_dni: number
    }[]
    return { bm: mj?.nazov ?? '', uvod: n?.ponuka_uvod ?? '', zaver: n?.ponuka_zaver ?? '', platnost: n?.ponuka_platnost_dni ?? 30 }
  })
})

test.afterAll(async () => {
  await sDatabazou(async (db) => {
    await db.execute(sql`update merna_jednotka set nazov = ${zaloha.bm} where znacka = 'bm'`)
    await db.execute(sql`update nastavenia set ponuka_uvod = ${zaloha.uvod}, ponuka_zaver = ${zaloha.zaver}, ponuka_platnost_dni = ${zaloha.platnost} where id = 1`)
  })
})

test.describe('Admin', () => {
  test.use({ storageState: STAV_PRIHLASENIA.admin })

  test('zmena, ktorú test spravil, je navrchu histórie čitateľne; filtre v adrese; stránkovanie', async ({ page }) => {
    iba1440()
    // dlhý tok cez viac obrazoviek (zakladá zákazky, ukladá) – na zaťaženom serveri trvá dlhšie
    test.slow()
    const novyNazov = `bežný meter E2E ${Date.now().toString(36)}`
    await otvorStranku(page, '/sprava/ciselniky')
    await page.getByRole('button', { name: 'Upraviť – bm' }).click()
    await page.getByRole('form', { name: 'Úprava jednotky bm' }).getByLabel('Názov').fill(novyNazov)
    await page.keyboard.press('Enter')
    await expect(page.locator('[data-mj="bm"]')).toContainText(novyNazov)

    await otvorStranku(page, '/sprava/historia')
    await expect(page.getByRole('heading', { level: 1, name: 'História zmien' })).toBeVisible()
    const prvy = zaznamy(page).first()
    await expect(prvy).toContainText('Upravená merná jednotka')
    await expect(prvy).toContainText('Názov')
    await expect(prvy).toContainText(zaloha.bm)
    await expect(prvy).toContainText(novyNazov)
    await expect(prvy).toContainText('E2E Admin')
    await expect(prvy).toContainText('Správa')
    // technický kľúč operácie sa neukazuje
    await expect(page.getByRole('list', { name: 'Zmeny' })).not.toContainText('mj.uprav')

    // druh zmeny → adresa a iba merné jednotky
    await page.getByLabel('Druh zmeny').selectOption({ label: 'Merné jednotky' })
    await expect(page).toHaveURL(/druh=jednotky/)
    await expect(zaznamy(page).first()).toContainText(novyNazov)
    for (const text of await zaznamy(page).allInnerTexts()) expect(text).toMatch(/merná jednotka|merných jednotiek|Naplnenie Správy/)

    // kto → iba E2E Admin
    await page.getByLabel('Kto').selectOption({ label: 'E2E Admin' })
    await expect(page).toHaveURL(/kto=/)
    await expect(zaznamy(page)).not.toHaveCount(0)
    for (const text of await zaznamy(page).allInnerTexts()) expect(text).toContain('E2E Admin')

    // obdobie v budúcnosti → prázdny stav; Zrušiť filtre
    const od = page.getByLabel('Od', { exact: true })
    await od.fill('1.1.2099')
    await expect(page).toHaveURL(/od=2099-01-01/)
    await od.press('Tab')
    await expect(od).toHaveValue('1. 1. 2099')
    // Do pred Od: hláška pri poli, filter sa nezmení
    const doPole = page.getByLabel('Do', { exact: true })
    await doPole.fill('31. 12. 2098')
    await doPole.press('Tab')
    await expect(doPole).toHaveAttribute('aria-invalid', 'true')
    await expect(doPole).toHaveAccessibleDescription('Dátum musí byť 1. 1. 2099 alebo neskôr.')
    await expect(page).not.toHaveURL(/do=/)
    await expect(page.getByText('Pre tento výber nie sú žiadne zmeny.')).toBeVisible()
    await page.getByRole('link', { name: 'Zrušiť filtre' }).click()
    await expect(page).toHaveURL(/\/sprava\/historia$/)

    // zákazka → riadky so zákazkou a odkazom na jej detail
    // možnosť má pred názvom číslo zákazky („2026-001 · VZOR – s klimatizáciami“)
    const vyberZakazky = page.getByLabel('Zákazka')
    const vzor = vyberZakazky.locator('option').filter({ hasText: /^\d{4}-\d{3,} · VZOR – s klimatizáciami$/ })
    await vyberZakazky.selectOption((await vzor.first().getAttribute('value')) ?? '')
    await expect(page).toHaveURL(/zakazka=[0-9a-f-]{36}/)
    await expect(zaznamy(page).first().getByRole('link', { name: /VZOR – s klimatizáciami/ })).toHaveAttribute('href', /^\/zakazky\/[0-9a-f-]{36}$/)

    // stránkovanie (naplnenie Správy má stovky záznamov)
    await page.getByRole('link', { name: 'Zrušiť filtre' }).click()
    await expect(page).toHaveURL(/\/sprava\/historia$/)
    await expect(page.getByLabel('Zákazka', { exact: true })).toHaveValue('')
    await expect(page.locator('[data-rz="pocet-zaznamov"]')).toContainText(/Strana 1 z \d+/)
    const strankovanie = page.getByRole('navigation', { name: 'Stránkovanie histórie' })
    await strankovanie.getByRole('link', { name: 'Staršie' }).click()
    await expect(page).toHaveURL(/strana=2/)
    await expect(page.locator('[data-rz="pocet-zaznamov"]')).toContainText(/Strana 2 z \d+/)
    await expect(zaznamy(page)).toHaveCount(50)
    await strankovanie.getByRole('link', { name: 'Novšie' }).click()
    await expect(page).toHaveURL(/\/sprava\/historia$/)

    // späť pôvodný názov
    await otvorStranku(page, '/sprava/ciselniky')
    await page.getByRole('button', { name: 'Upraviť – bm' }).click()
    await page.getByRole('form', { name: 'Úprava jednotky bm' }).getByLabel('Názov').fill(zaloha.bm)
    await page.keyboard.press('Enter')
    await expect(page.locator('[data-mj="bm"]')).toContainText(zaloha.bm)
    await expect(page.locator('[data-mj="bm"]')).not.toContainText('E2E')
  })

  test('texty ponuky: uložiť → náhľad ponuky ich ukáže → História → vrátiť; ostatné karty po uložení nekonfliktujú', async ({ page }) => {
    iba1440()
    // dlhý tok cez viac obrazoviek (zakladá zákazky, ukladá) – na zaťaženom serveri trvá dlhšie
    test.slow()
    const uvod = `E2E úvod ponuky ${Date.now().toString(36)}: ďakujeme za záujem.`
    await otvorStranku(page, '/sprava/firma')
    const karta = page.getByRole('form', { name: 'Texty ponuky' })
    await expect(karta.getByLabel('Platnosť ponuky')).toHaveValue(String(zaloha.platnost))
    await karta.getByLabel('Platnosť ponuky').fill('0')
    await karta.getByRole('button', { name: 'Uložiť texty ponuky' }).click()
    await expect(karta.getByLabel('Platnosť ponuky')).toHaveAttribute('aria-invalid', 'true')
    await expect(karta).toContainText('Platnosť ponuky je celé číslo dní od 1 do 365.')
    await karta.getByLabel('Platnosť ponuky').fill('45')
    await karta.getByLabel('Úvod').fill(uvod)
    await karta.getByRole('button', { name: 'Uložiť texty ponuky' }).click()
    await expect(karta.getByRole('status')).toContainText('Texty ponuky sú uložené.')
    // spoločná verzia riadku: Údaje firmy sa uložia bez konfliktu
    await page.getByRole('form', { name: 'Údaje firmy' }).getByRole('button', { name: 'Uložiť údaje firmy' }).click()
    await expect(page.getByRole('form', { name: 'Údaje firmy' }).getByRole('status').first()).toContainText('Údaje firmy sú uložené.')

    // náhľad ponuky aktívnej zákazky
    await otvorStranku(page, '/ponuka')
    await page.getByRole('group', { name: 'Zobrazenie ponuky' }).getByRole('button', { name: 'Náhľad pre klienta' }).click()
    const nahlad = page.locator('[data-rz="nahlad-ponuky"]')
    await expect(nahlad).not.toHaveAttribute('aria-busy')
    await expect(nahlad).toContainText(uvod)

    // história: texty ponuky
    await otvorStranku(page, '/sprava/historia?druh=nastavenia')
    await expect(zaznamy(page).filter({ hasText: 'Úvod ponuky' }).first()).toContainText(uvod.slice(0, 40))
    await expect(zaznamy(page).filter({ hasText: 'Platnosť ponuky' }).first()).toContainText(new RegExp(`45${NB}dní`))
    await expect(zaznamy(page).first()).toContainText('Texty ponuky')

    // späť
    await otvorStranku(page, '/sprava/firma')
    await page.getByRole('form', { name: 'Texty ponuky' }).getByLabel('Úvod').fill(zaloha.uvod)
    await page.getByRole('form', { name: 'Texty ponuky' }).getByLabel('Platnosť ponuky').fill(String(zaloha.platnost))
    await page.getByRole('form', { name: 'Texty ponuky' }).getByRole('button', { name: 'Uložiť texty ponuky' }).click()
    await expect(page.getByRole('form', { name: 'Texty ponuky' }).getByRole('status')).toContainText('Texty ponuky sú uložené.')
    await page.reload()
    await expect(page.getByRole('form', { name: 'Texty ponuky' }).getByLabel('Úvod')).toHaveValue(zaloha.uvod)
  })

  test('rozloženie: bez vodorovného posuvu vo všetkých šírkach', async ({ page }) => {
    await otvorStranku(page, '/sprava/historia')
    await expect(zaznamy(page).first()).toBeVisible()
    const [sirkaDok, okno] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
    expect(sirkaDok).toBeLessThanOrEqual(okno as number)
  })
})

for (const [rola, popis] of [
  ['rozpoctar', 'Rozpočtár'],
  ['citatel', 'Len na čítanie'],
] as const) {
  test.describe(popis, () => {
    test.use({ storageState: STAV_PRIHLASENIA[rola] })

    test('Históriu zmien nevidí', async ({ page }) => {
      iba1440()
      await otvorStranku(page, '/sprava/historia')
      await expect(page.getByRole('heading', { name: 'Nemáte oprávnenie' })).toBeVisible()
      await expect(page.getByRole('list', { name: 'Zmeny' })).toHaveCount(0)
    })
  })
}
