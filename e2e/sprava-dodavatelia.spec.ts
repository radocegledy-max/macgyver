import type { Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { otvorStranku } from './priprava/hydratacia'
import { overModalnePotvrdenie } from './priprava/potvrdenie'
import { STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Správa · Dodávatelia (Koncept 2 §4): Admin zakladá v paneli (hláška pri poli), upravuje, rieši súbežnú úpravu,
 * deaktivuje a maže dodávateľa bez položiek; dodávateľa s položkami zmazať nedá (vysvetlenie) a vedie do cenníka.
 * Rozpočtár číta (detail v paneli bez formulára), Čitateľ nemá prístup. Funkčné toky pri 1 440 px, rozloženie aj pri
 * 390 px. Dodávateľov „E2E …“ test po sebe zmaže (aj keď zlyhá).
 */

const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const panel = (page: Page) => page.getByRole('dialog')
const riadok = (page: Page, nazov: string) => page.locator(`[data-dodavatel="${nazov}"]`)

async function zmazE2eDodavatelov() {
  const adresa = process.env.DATABASE_URL_TEST as string
  overTestovaciuDatabazu(adresa)
  const db = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
  try {
    await db.execute(sql`delete from dodavatel where nazov like 'E2E %'`)
  } finally {
    await db.$client.end()
  }
}

function sledujChyby(page: Page): string[] {
  const chyby: string[] = []
  page.on('console', (s) => {
    if (s.type() === 'error') chyby.push(s.text())
  })
  page.on('pageerror', (e) => chyby.push(e.message))
  return chyby
}

test.afterAll(async () => {
  await zmazE2eDodavatelov()
})

test.describe('Admin', () => {
  test.use({ storageState: STAV_PRIHLASENIA.admin })

  test('potvrdenie zmazania je modálne: pasca focusu, Esc zavrie iba potvrdenie (panel ostane), Zrušiť vráti focus na „Zmazať“', async ({ page }, info) => {
    const chyby = sledujChyby(page)
    const nazov = `E2E Potvrdenie ${info.project.name} ${Date.now().toString(36)}`
    await otvorStranku(page, '/sprava/dodavatelia')
    await page.getByRole('button', { name: 'Pridať dodávateľa' }).click()
    await panel(page).getByLabel('Názov').fill(nazov)
    await panel(page).getByRole('button', { name: 'Pridať dodávateľa' }).click()
    await expect(riadok(page, nazov)).toBeVisible()
    await riadok(page, nazov).getByRole('button', { name: `Upraviť – ${nazov}` }).click()
    const zmazat = panel(page).getByRole('button', { name: 'Zmazať', exact: true })
    await zmazat.click()
    const potvrdenie = panel(page).getByRole('alertdialog')
    await overModalnePotvrdenie(page, potvrdenie, {
      nazov: `Zmazať dodávateľa „${nazov}“?`,
      popis: 'Zmazanie sa nedá vrátiť. V histórii zmien ostane záznam.',
      tlacidla: ['Zmazať', 'Zrušiť'],
    })
    // Esc zavrie potvrdenie, nie panel (ten sa zatvára Esc až potom)
    await page.keyboard.press('Escape')
    await expect(potvrdenie).toHaveCount(0)
    await expect(panel(page)).toBeVisible()
    await expect(zmazat).toBeFocused()
    await zmazat.click()
    await potvrdenie.getByRole('button', { name: 'Zrušiť' }).click()
    await expect(potvrdenie).toHaveCount(0)
    await expect(zmazat).toBeFocused()
    // zmazanie po potvrdení (upratanie)
    await zmazat.click()
    await potvrdenie.getByRole('button', { name: 'Zmazať' }).click()
    await expect(panel(page)).toHaveCount(0)
    await expect(riadok(page, nazov)).toHaveCount(0)
    expect(chyby).toEqual([])
  })

  test('založenie s hláškou pri poli, úprava, Esc vráti focus, deaktivácia, filter a zmazanie', async ({ page }, info) => {
    iba1440()
    // dlhý tok cez viac obrazoviek (zakladá zákazky, ukladá) – na zaťaženom serveri trvá dlhšie
    test.slow()
    const chyby = sledujChyby(page)
    const nazov = `E2E Dodávateľ ${info.project.name} ${Date.now().toString(36)}`
    await otvorStranku(page, '/sprava/dodavatelia')
    await expect(page.getByRole('heading', { level: 1, name: 'Dodávatelia' })).toBeVisible()
    await expect(page.locator('[data-rz="pocet-dodavatelov"]')).toContainText(/\d+\sdodávate/)

    // panel: focus v prvom poli, zlé IČO → hláška pri poli, opravené → uložené
    await page.getByRole('button', { name: 'Pridať dodávateľa' }).click()
    await expect(panel(page)).toBeVisible()
    await expect(panel(page)).toHaveAttribute('aria-modal', 'true')
    await expect(panel(page).getByLabel('Názov')).toBeFocused()
    await panel(page).getByLabel('Názov').fill(nazov)
    await panel(page).getByLabel('IČO').fill('12ab')
    await panel(page).getByRole('button', { name: 'Pridať dodávateľa' }).click()
    await expect(panel(page).getByLabel('IČO')).toHaveAttribute('aria-invalid', 'true')
    await expect(panel(page).getByLabel('IČO')).toBeFocused()
    await expect(panel(page)).toContainText('IČO má 6 až 8 číslic')
    await panel(page).getByLabel('IČO').fill('12 345 678')
    await panel(page).getByLabel('E-mail').fill('objednavky@e2e.sk')
    await panel(page).getByLabel('Web').fill('www.e2e.sk')
    await panel(page).getByRole('button', { name: 'Pridať dodávateľa' }).click()
    await expect(panel(page)).toHaveCount(0)
    await expect(page.getByRole('status').filter({ hasText: `Dodávateľ „${nazov}“ je pridaný.` })).toBeVisible()
    await expect(riadok(page, nazov)).toContainText('IČO 12345678')
    await expect(riadok(page, nazov)).toContainText('objednavky@e2e.sk')
    await expect(riadok(page, nazov).getByRole('link', { name: /www\.e2e\.sk/ })).toHaveAttribute('href', 'https://www.e2e.sk')

    // rovnaký názov → hláška pri poli ešte pred odoslaním
    await page.getByRole('button', { name: 'Pridať dodávateľa' }).click()
    await panel(page).getByLabel('Názov').fill(nazov.toUpperCase())
    await panel(page).getByRole('button', { name: 'Pridať dodávateľa' }).click()
    await expect(panel(page)).toContainText('už existuje')
    // Esc zavrie panel a focus sa vráti na „Pridať dodávateľa“
    await page.keyboard.press('Escape')
    await expect(panel(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Pridať dodávateľa' })).toBeFocused()

    // úprava: kontakt; po uložení sa focus vráti na „Upraviť“
    const upravit = riadok(page, nazov).getByRole('button', { name: `Upraviť – ${nazov}` })
    await upravit.click()
    await expect(panel(page).getByRole('heading', { name: nazov })).toBeVisible()
    await expect(panel(page)).toContainText('Žiadna položka cenníka zatiaľ nemá tohto dodávateľa.')
    await panel(page).getByLabel('Kontaktná osoba').fill('Ján Testovací')
    await panel(page).getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(panel(page)).toHaveCount(0)
    await expect(upravit).toBeFocused()
    await expect(riadok(page, nazov)).toContainText('Ján Testovací')

    // deaktivácia v paneli → štítok a filter Neaktívni
    await upravit.click()
    await panel(page).getByRole('button', { name: 'Deaktivovať' }).click()
    await expect(panel(page).getByRole('button', { name: 'Aktivovať' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(riadok(page, nazov)).toContainText('neaktívny')
    const filter = page.getByRole('group', { name: 'Filter dodávateľov' })
    await filter.getByRole('button', { name: /^Neaktívni/ }).click()
    await expect(page.locator('[data-dodavatel]')).toHaveCount(1)
    await filter.getByRole('button', { name: /^Aktívni/ }).click()
    await expect(riadok(page, nazov)).toHaveCount(0)
    await filter.getByRole('button', { name: /^Všetci/ }).click()

    // hľadanie bez diakritiky aj podľa IČO
    const hladat = page.getByRole('searchbox', { name: /Hľadať dodávateľa/ })
    await hladat.fill('12345678')
    await expect(page.locator('[data-dodavatel]')).toHaveCount(1)
    await hladat.fill('xyz-nic')
    await expect(page.getByText('Hľadaniu „xyz-nic“ nezodpovedá žiadny dodávateľ.')).toBeVisible()
    await hladat.fill('')

    // zmazanie s potvrdením (bez položiek v cenníku)
    await upravit.click()
    await panel(page).getByRole('button', { name: 'Zmazať' }).click()
    const potvrdenie = panel(page).getByRole('alertdialog')
    await expect(potvrdenie).toContainText(`Zmazať dodávateľa „${nazov}“?`)
    await potvrdenie.getByRole('button', { name: 'Zmazať' }).click()
    await expect(panel(page)).toHaveCount(0)
    await expect(riadok(page, nazov)).toHaveCount(0)
    await expect(page.getByRole('status').filter({ hasText: `Dodávateľ „${nazov}“ je zmazaný.` })).toBeVisible()
    expect(chyby).toEqual([])
  })

  test('súbežná úprava: druhé okno uloží skôr → hláška s menom a „Načítať znova“', async ({ page, context }, info) => {
    iba1440()
    const nazov = `E2E Súbežný ${info.project.name} ${Date.now().toString(36)}`
    await otvorStranku(page, '/sprava/dodavatelia')
    await page.getByRole('button', { name: 'Pridať dodávateľa' }).click()
    await panel(page).getByLabel('Názov').fill(nazov)
    await panel(page).getByRole('button', { name: 'Pridať dodávateľa' }).click()
    await expect(riadok(page, nazov)).toBeVisible()

    await riadok(page, nazov).getByRole('button', { name: `Upraviť – ${nazov}` }).click()
    await panel(page).getByLabel('Telefón').fill('+421 900 111 222')

    const druhe = await context.newPage()
    await otvorStranku(druhe, '/sprava/dodavatelia')
    await riadok(druhe, nazov).getByRole('button', { name: `Upraviť – ${nazov}` }).click()
    await panel(druhe).getByLabel('Kontaktná osoba').fill('Iný kolega')
    await panel(druhe).getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(panel(druhe)).toHaveCount(0)
    await druhe.close()

    await panel(page).getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(panel(page).getByRole('status')).toContainText(/medzitým zmenil E2E Admin/)
    await panel(page).getByRole('button', { name: 'Načítať znova' }).click()
    await expect(panel(page).getByLabel('Kontaktná osoba')).toHaveValue('Iný kolega')
    await panel(page).getByLabel('Telefón').fill('+421 900 111 222')
    await panel(page).getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(panel(page)).toHaveCount(0)
    await expect(riadok(page, nazov)).toContainText('+421 900 111 222')
    await expect(riadok(page, nazov)).toContainText('Iný kolega')
  })

  test('dodávateľ s položkami: zmazať sa nedá (vysvetlenie), položky vedú do cenníka', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/sprava/dodavatelia')
    const r = riadok(page, 'SIKO')
    const odkaz = r.getByRole('link', { name: /položk.* v cenníku – SIKO/ })
    await expect(odkaz).toHaveAttribute('href', /^\/sprava\/cennik\?dodavatel=[0-9a-f-]{36}$/)
    await r.getByRole('button', { name: 'Upraviť – SIKO' }).click()
    await expect(panel(page).getByRole('button', { name: 'Zmazať' })).toBeDisabled()
    await expect(panel(page)).toContainText('Dodávateľ s položkami v cenníku sa nedá zmazať')
    await expect(panel(page).getByRole('list', { name: 'Položky dodávateľa SIKO' }).getByRole('listitem').first()).toBeVisible()
    await expect(panel(page).getByRole('link', { name: 'Otvoriť v cenníku' })).toHaveAttribute('href', (await odkaz.getAttribute('href')) as string)
    // klik na pozadie panel zavrie
    await page.mouse.click(40, 400)
    await expect(panel(page)).toHaveCount(0)
  })

  test('rozloženie: od 1 280 px stĺpce, pod tým karty; bez vodorovného posuvu; panel cez celú šírku pri 390 px', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorStranku(page, '/sprava/dodavatelia')
    await expect(riadok(page, 'SIKO')).toBeVisible()
    const sirka = page.viewportSize()?.width ?? 0
    const [sirkaDok, okno] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
    expect(sirkaDok).toBeLessThanOrEqual(okno as number)
    await riadok(page, 'SIKO').getByRole('button', { name: 'Upraviť – SIKO' }).click()
    const box = await panel(page).boundingBox()
    expect(box).toBeTruthy()
    if (box && sirka < 768) expect(box.width).toBeGreaterThanOrEqual(sirka - 1)
    if (box && sirka >= 768) expect(box.width).toBeLessThanOrEqual(481)
    await page.keyboard.press('Escape')
    expect(chyby).toEqual([])
  })
})

test.describe('Rozpočtár', () => {
  test('vidí dodávateľov na čítanie: Správa v navigácii, bez pridania a úprav, detail bez formulára', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/sprava')
    await expect(page.getByRole('navigation', { name: 'Správa' }).getByRole('link')).toHaveText(['Prehľad', 'Cenník', 'Dodávatelia', 'Číselníky'])
    await page.getByRole('navigation', { name: 'Správa' }).getByRole('link', { name: 'Dodávatelia' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Dodávatelia' })).toBeVisible()
    await expect(page.getByText('Dodávateľov upravuje administrátor')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Pridať dodávateľa' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Upraviť/ })).toHaveCount(0)
    await riadok(page, 'SIKO').getByRole('button', { name: 'Detail – SIKO' }).click()
    await expect(panel(page)).toBeVisible()
    await expect(panel(page).getByRole('form')).toHaveCount(0)
    await expect(panel(page).getByRole('textbox')).toHaveCount(0)
    await expect(panel(page).getByRole('button', { name: 'Zmazať' })).toHaveCount(0)
    await expect(panel(page).getByRole('list', { name: 'Položky dodávateľa SIKO' })).toBeVisible()
  })
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('nemá prístup', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/sprava/dodavatelia')
    await expect(page.getByRole('heading', { name: 'Nemáte oprávnenie' })).toBeVisible()
    await expect(page.locator('[data-dodavatel]')).toHaveCount(0)
  })
})
