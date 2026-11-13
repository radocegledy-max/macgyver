import type { Page } from '@playwright/test'
import { otvorStranku } from './priprava/hydratacia'
import { STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Rám Správy (Koncept 2 §4): „Správa“ v hlavnej navigácii a palete podľa roly, úvodná stránka s kartami, bočná
 * navigácia (od 1 024 px stĺpec vľavo, pod tým vodorovný pás), presunuté obrazovky Firma a ponuka, AI a Používatelia,
 * presmerovanie starých adries a oprávnenia (Cenník, Dodávateľov a Číselníky vidí aj Rozpočtár, ostatné iba Admin).
 * Funkčné toky pri 1 440 px, rozloženie vo všetkých projektoch.
 */

const sirka = (page: Page) => page.viewportSize()?.width ?? 0
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
/** Viditeľná hlavná navigácia (v lište od 1 024 px, pod 1 024 px druhý riadok). */
const hlavna = (page: Page) => page.getByRole('navigation', { name: 'Obrazovky' }).filter({ visible: true })
const bocna = (page: Page) => page.getByRole('navigation', { name: 'Správa' })

function sledujChyby(page: Page): string[] {
  const chyby: string[] = []
  page.on('console', (s) => {
    if (s.type() === 'error') chyby.push(s.text())
  })
  page.on('pageerror', (e) => chyby.push(e.message))
  return chyby
}

test.describe('Admin', () => {
  test.use({ storageState: STAV_PRIHLASENIA.admin })

  test('hlavná navigácia → Správa: karty obrazoviek, bočná navigácia s aria-current, presunuté obrazovky', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    await otvorStranku(page, '/zakazky')
    await hlavna(page).getByRole('link', { name: 'Správa' }).click()
    await expect(page).toHaveURL(/\/sprava$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Správa' })).toBeVisible()
    await expect(hlavna(page).getByRole('link', { name: 'Správa' })).toHaveAttribute('aria-current', 'page')

    const karty = page.getByRole('list', { name: 'Obrazovky Správy' }).getByRole('link')
    await expect(karty).toHaveCount(9)
    await expect(karty.nth(0)).toContainText('Cenník')
    await expect(karty.nth(0)).toContainText(/\d+\spoložiek/)
    await expect(karty.nth(1)).toContainText('Ceny a prirážky')
    await expect(karty.nth(1)).toContainText(/Prirážka \d+\s%.*DPH \d+\s%/)
    await expect(karty.nth(2)).toContainText('Konfigurátory')
    await expect(karty.nth(2)).toContainText(/18\skonfigurátorov/)
    await expect(karty.nth(3)).toContainText('Dodávatelia')
    await expect(karty.nth(3)).toContainText(/\d+\sdodávate/)
    await expect(karty.nth(4)).toContainText('Číselníky')
    await expect(karty.nth(4)).toContainText(/mern.*sekci.*miestnos/)
    await expect(karty.nth(5)).toContainText('Firma a ponuka')
    await expect(karty.nth(5)).toContainText(/údaj|vyplnené/)
    await expect(karty.nth(6)).toContainText('Používatelia')
    await expect(karty.nth(6)).toContainText(/\d+\spoužívate/)
    await expect(karty.nth(7)).toContainText('AI')
    await expect(karty.nth(7)).toContainText(/Zapnutá|Vypnutá/)
    await expect(karty.nth(8)).toContainText('História zmien')
    await expect(karty.nth(8)).toContainText(/Posledná zmena|Zatiaľ bez zmien/)

    const nav = bocna(page)
    await expect(nav.getByRole('link')).toHaveText([
      'Prehľad',
      'Cenník',
      'Ceny a prirážky',
      'Konfigurátory',
      'Dodávatelia',
      'Číselníky',
      'Firma a ponuka',
      'Používatelia',
      'AI',
      'História zmien',
    ])
    await expect(nav.getByRole('link', { name: 'Prehľad' })).toHaveAttribute('aria-current', 'page')

    for (const [odkaz, url, nadpis] of [
      ['Firma a ponuka', '/sprava/firma', 'Firma a ponuka'],
      ['AI', '/sprava/ai', 'AI'],
      ['Používatelia', '/sprava/pouzivatelia', 'Používatelia'],
    ] as const) {
      await nav.getByRole('link', { name: odkaz, exact: true }).click()
      await expect(page).toHaveURL(new RegExp(`${url}$`))
      await expect(page.getByRole('heading', { level: 1, name: nadpis, exact: true })).toBeVisible()
      await expect(nav.locator('[aria-current="page"]')).toHaveText(odkaz)
      await expect(hlavna(page).getByRole('link', { name: 'Správa' })).toHaveAttribute('aria-current', 'page')
    }
    // karty Firmy a AI na svojich obrazovkách, tabuľka používateľov
    await expect(page.locator('[data-pouzivatel]').first()).toBeVisible()
    await nav.getByRole('link', { name: 'Firma a ponuka' }).click()
    await expect(page.getByRole('form', { name: 'Údaje firmy' })).toBeVisible()
    // sadzba DPH a prirážky sú v Ceny a prirážky – Firma a ponuka má na ne odkaz
    await expect(page.locator('[data-rz="odkaz-na-ceny"]').getByRole('link', { name: 'Otvoriť Ceny a prirážky' })).toBeVisible()
    await expect(page.getByRole('form', { name: 'AI asistent' })).toHaveCount(0)
    await nav.getByRole('link', { name: 'AI' }).click()
    await expect(page.getByRole('form', { name: 'AI asistent' })).toBeVisible()
    await expect(page.locator('[data-rz="spotreba-ai"]')).toBeVisible()
    // pätička už odkaz Nastavenia nemá
    await expect(page.getByRole('contentinfo', { name: 'Účet' }).getByRole('link', { name: 'Nastavenia' })).toHaveCount(0)
    expect(chyby).toEqual([])
  })

  test('staré adresy Nastavení presmerujú do Správy', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/nastavenia')
    await expect(page).toHaveURL(/\/sprava\/firma$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Firma a ponuka' })).toBeVisible()
    await otvorStranku(page, '/nastavenia/pouzivatelia')
    await expect(page).toHaveURL(/\/sprava\/pouzivatelia$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Používatelia' })).toBeVisible()
  })

  test('paleta Ctrl K: Správa v základe (24 riadkov), obrazovky Správy pri hľadaní', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/')
    await page.keyboard.press('Control+k')
    const dialog = page.getByRole('dialog', { name: 'Hľadať' })
    await expect(dialog.getByRole('option')).toHaveCount(24)
    await expect(dialog.getByRole('option', { name: /§\s*Správa\s*Obrazovka/ })).toBeVisible()
    await expect(dialog.getByRole('option', { name: /€\s*Ponuka pre klienta\s*Obrazovka/ })).toBeVisible()
    await dialog.getByRole('combobox').fill('firma')
    await expect(dialog.getByRole('option')).toHaveText([/F\s*Firma a ponuka\s*Správa/])
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/sprava\/firma$/)
    await page.keyboard.press('Control+k')
    await dialog.getByRole('combobox').fill('použ')
    await expect(dialog.getByRole('option')).toHaveText([/@\s*Používatelia\s*Správa/])
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/sprava\/pouzivatelia$/)
  })

  test('bočná navigácia ovládateľná klávesnicou', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/sprava')
    const prehlad = bocna(page).getByRole('link', { name: 'Prehľad' })
    await prehlad.focus()
    await page.keyboard.press('Tab')
    await expect(bocna(page).getByRole('link', { name: 'Cenník' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(bocna(page).getByRole('link', { name: 'Ceny a prirážky' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(bocna(page).getByRole('link', { name: 'Konfigurátory' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(bocna(page).getByRole('link', { name: 'Dodávatelia' })).toBeFocused()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/sprava\/ciselniky$/)
  })

  test('rozloženie: bočná navigácia vľavo od 1 024 px, pod tým vodorovný pás; bez vodorovného posuvu stránky', async ({ page }) => {
    const chyby = sledujChyby(page)
    for (const cesta of [
      '/sprava',
      '/sprava/cennik',
      '/sprava/ceny',
      '/sprava/dodavatelia',
      '/sprava/ciselniky',
      '/sprava/konfiguratory',
      '/sprava/firma',
      '/sprava/ai',
      '/sprava/pouzivatelia',
      '/sprava/historia',
    ]) {
      await otvorStranku(page, cesta)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const nav = await bocna(page).boundingBox()
      const nadpis = await page.getByRole('heading', { level: 1 }).boundingBox()
      expect(nav && nadpis).toBeTruthy()
      if (!nav || !nadpis) continue
      if (sirka(page) >= 1024) {
        // stĺpec vľavo od obsahu
        expect(nav.x + nav.width, cesta).toBeLessThanOrEqual(nadpis.x)
        expect(nav.height, cesta).toBeGreaterThan(nav.width)
      } else {
        // vodorovný pás nad obsahom
        expect(nav.y + nav.height, cesta).toBeLessThanOrEqual(nadpis.y)
      }
      const [sirkaDok, okno] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
      expect(sirkaDok, cesta).toBeLessThanOrEqual(okno as number)
    }
    expect(chyby).toEqual([])
  })
})

test.describe('Rozpočtár', () => {
  test.use({ storageState: STAV_PRIHLASENIA.rozpoctar })

  test('Správa v navigácii a palete s obrazovkami na čítanie (Cenník, Dodávatelia, Číselníky); ostatné „Nemáte oprávnenie“', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/')
    await expect(hlavna(page).getByRole('link', { name: 'Správa' })).toBeVisible()
    await page.keyboard.press('Control+k')
    const dialog = page.getByRole('dialog', { name: 'Hľadať' })
    await expect(dialog.getByRole('option')).toHaveCount(24)
    await expect(dialog.getByRole('option', { name: /§\s*Správa\s*Obrazovka/ })).toBeVisible()
    await dialog.getByRole('combobox').fill('cenn')
    await expect(dialog.getByRole('option')).toHaveText([/C\s*Cenník\s*Správa/])
    await dialog.getByRole('combobox').fill('číseln')
    await expect(dialog.getByRole('option')).toHaveText([/#\s*Číselníky\s*Správa/])
    await dialog.getByRole('combobox').fill('použ')
    await expect(dialog.getByRole('option', { name: /Používatelia/ })).toHaveCount(0)
    await page.keyboard.press('Escape')

    await otvorStranku(page, '/sprava')
    await expect(page.getByRole('list', { name: 'Obrazovky Správy' }).getByRole('link')).toHaveText([/Cenník/, /Dodávatelia/, /Číselníky/])
    await expect(bocna(page).getByRole('link')).toHaveText(['Prehľad', 'Cenník', 'Dodávatelia', 'Číselníky'])
    for (const [cesta, nadpis] of [
      ['/sprava/firma', 'Firma a ponuka'],
      ['/sprava/ai', 'AI'],
      ['/sprava/pouzivatelia', 'Používatelia'],
      ['/sprava/konfiguratory', 'Konfigurátory'],
      ['/sprava/ceny', 'Ceny a prirážky'],
      ['/sprava/historia', 'História zmien'],
      ['/nastavenia', 'Firma a ponuka'],
    ] as const) {
      const odpoved = await otvorStranku(page, cesta)
      expect(odpoved?.status(), cesta).toBe(200)
      await expect(page.getByRole('heading', { level: 1, name: nadpis, exact: true })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Nemáte oprávnenie' })).toBeVisible()
      await expect(page.getByRole('form')).toHaveCount(0)
    }
  })
})

for (const [rola, popis] of [['citatel', 'Len na čítanie']] as const) {
  test.describe(popis, () => {
    test.use({ storageState: STAV_PRIHLASENIA[rola] })

    test('Správa nie je v navigácii ani v palete; adresy Správy ukážu „Nemáte oprávnenie“ bez bočnej navigácie', async ({ page }) => {
      iba1440()
      await otvorStranku(page, '/')
      await expect(hlavna(page).getByRole('link', { name: 'Ponuka' })).toBeVisible()
      await expect(hlavna(page).getByRole('link', { name: 'Správa' })).toHaveCount(0)
      await page.keyboard.press('Control+k')
      const dialog = page.getByRole('dialog', { name: 'Hľadať' })
      // bez Správy a bez „Nový rozpočet“ (čitateľ zákazku nezaloží)
      await expect(dialog.getByRole('option')).toHaveCount(22)
      await expect(dialog.getByRole('option', { name: /Nový rozpočet/ })).toHaveCount(0)
      await dialog.getByRole('combobox').fill('správa')
      await expect(dialog.getByRole('option', { name: /Správa/ })).toHaveCount(0)
      await page.keyboard.press('Escape')

      for (const [cesta, nadpis] of [
        ['/sprava', 'Správa'],
        ['/sprava/cennik', 'Cenník'],
        ['/sprava/dodavatelia', 'Dodávatelia'],
        ['/sprava/ciselniky', 'Číselníky'],
        ['/sprava/konfiguratory', 'Konfigurátory'],
        ['/sprava/ceny', 'Ceny a prirážky'],
        ['/sprava/historia', 'História zmien'],
        ['/sprava/firma', 'Firma a ponuka'],
        ['/sprava/ai', 'AI'],
        ['/sprava/pouzivatelia', 'Používatelia'],
        ['/nastavenia', 'Firma a ponuka'],
      ] as const) {
        const odpoved = await otvorStranku(page, cesta)
        expect(odpoved?.status(), cesta).toBe(200)
        await expect(page.getByRole('heading', { level: 1, name: nadpis, exact: true })).toBeVisible()
        await expect(page.getByRole('heading', { name: 'Nemáte oprávnenie' })).toBeVisible()
        await expect(page.getByRole('form')).toHaveCount(0)
        await expect(bocna(page)).toHaveCount(0)
      }
    })
  })
}
