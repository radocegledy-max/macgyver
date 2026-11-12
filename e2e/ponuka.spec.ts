import type { Page } from '@playwright/test'
import { archivujTestovaciuZakazku, zalozZakazkuZoVzoru } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Obrazovka Ponuka (Koncept 2 §5) pre aktívnu zákazku a verziu: hlavička s úpravou klienta, obsah s prepínačom
 * „v ponuke“ (= modul.zapnuty – súčty aj mini súčty v lište sa prepočítajú, zmena sa uloží), kontrola pred
 * odoslaním so skokom do konfigurátora, náhľad pre klienta (bez interných údajov), stiahnutie PDF / XLSX,
 * odoslanie verzie s potvrdením a vydané ponuky. Tlačidlo „Ponuka“ v Zhrnutí. Každý test má vlastnú kópiu vzoru.
 */

const sirka = (page: Page) => page.viewportSize()?.width ?? 0
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')

let zakazkaId: string | null = null
let nazov = ''
const chyby: string[] = []

test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('pageerror', (e) => chyby.push(e.message))
  page.on('console', (s) => {
    if (s.type() === 'error' && !s.text().startsWith('Encountered a script tag')) chyby.push(s.text())
  })
  // krátky názov – celý názov testu obsahuje slová, ktoré náhľad pre klienta nesmie obsahovať („nákup“ …)
  nazov = `E2E Ponuka ${test.info().project.name} ${test.info().title.slice(0, 12)}`.trim()
  zakazkaId = await zalozZakazkuZoVzoru(nazov)
  await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit?ciel=ponuka`)
  await expect(page.getByRole('heading', { level: 1, name: 'Ponuka pre klienta' })).toBeVisible()
})

test.afterEach(async () => {
  if (zakazkaId) await archivujTestovaciuZakazku(zakazkaId)
  zakazkaId = null
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

const obsah = (page: Page) => page.locator('[data-rz="obsah-ponuky"]')
const sucty = (page: Page) => page.locator('[data-rz="sucty-ponuky"]')
const ulozene = (page: Page) => expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene')

test('hlavička, obsah so súčtami a prepínač „v ponuke“: vypnutý konfigurátor mimo súčtov, uloží sa, Späť cez opätovné zapnutie', async ({ page }) => {
  iba1440()
  await expect(page.locator('main')).toContainText(`Zákazka ${nazov} · verzia 1`)
  const hlavicka = page.locator('[data-rz="hlavicka-ponuky"]')
  await expect(hlavicka).toContainText('Klient[KLIENT]')
  // číslo ponuky = číslo zákazky / verzia (odvodené už na rozpracovanej verzii)
  await expect(hlavicka).toContainText(/Číslo ponuky\d{4}-\d{3,}\/1/)
  await expect(hlavicka).toContainText(/Platnosť do\d+\.\s\d+\.\s\d{4}\s\(30 dní\)/)

  await expect(obsah(page).getByRole('checkbox')).toHaveCount(18)
  await expect(sucty(page)).toContainText(/Spolu bez DPH\s*66\s131,21\s€/)
  await expect(sucty(page)).toContainText(/Spolu s DPH\s*81\s341,39\s€/)
  const stavba = obsah(page).getByRole('checkbox', { name: /Stavba – práca/ })
  await expect(stavba).toBeChecked()
  await expect(obsah(page).locator('[data-modul="stavba-praca"]')).toContainText('4 bez ceny')

  await stavba.uncheck()
  await expect(sucty(page)).toContainText(/Spolu bez DPH\s*57\s237,62\s€/)
  await expect(page.locator('header dl')).toContainText(/bez DPH\s*57\s237,62\s€/)
  // vypnutý konfigurátor nebrzdí ponuku
  await expect(page.locator('[data-rz="brzdy-ponuky"]')).not.toContainText('Stavba – práca')
  await ulozene(page)
  await page.reload()
  await pockajNaHydrataciu(page)
  await expect(obsah(page).getByRole('checkbox', { name: /Stavba – práca/ })).not.toBeChecked()
  await expect(sucty(page)).toContainText(/57\s237,62\s€/)
  // rozcestník: dlaždica Stavby je vypnutá
  await otvorStranku(page, '/')
  await expect(page.locator('[data-rz="hub"] [data-tile="1"]')).toContainText('Vypnutý')
  await otvorStranku(page, '/ponuka')
  await obsah(page).getByRole('checkbox', { name: /Stavba – práca/ }).check()
  await expect(sucty(page)).toContainText(/66\s131,21\s€/)
  await ulozene(page)
})

test('kontrola pred odoslaním: jeden riadok na konfigurátor, „Doplniť“ otvorí konfigurátor', async ({ page }) => {
  iba1440()
  const brzdy = page.locator('[data-rz="brzdy-ponuky"]')
  await expect(brzdy.getByRole('listitem').filter({ hasText: 'Stavba – práca' })).toContainText(/4\spoložky bez ceny/)
  await expect(brzdy.getByRole('listitem').filter({ hasText: 'Klimatizácie' })).toHaveCount(1)
  await expect(brzdy.getByRole('listitem').filter({ hasText: 'Klimatizácie' })).toContainText(/bez ceny · \d+ bez množstva/)
  await brzdy.getByRole('button', { name: /^Doplniť – Stavba – práca/ }).click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Stavba – práca' })).toBeVisible()
})

test('náhľad pre klienta: celá ponuka zo servera, bez nákupu, prirážky a dodávateľov', async ({ page }) => {
  iba1440()
  await page.getByRole('group', { name: 'Zobrazenie ponuky' }).getByRole('button', { name: 'Náhľad pre klienta' }).click()
  const nahlad = page.locator('[data-rz="nahlad-ponuky"]')
  await expect(nahlad).toBeVisible()
  await expect(nahlad).not.toHaveAttribute('aria-busy')
  await expect(nahlad).toContainText('Cenová ponuka')
  await expect(nahlad).toContainText('Odberateľ')
  await expect(nahlad).toContainText(/Spolu s DPH\s*81\s341,39\s€/)
  await expect(nahlad).toContainText('Režijné náklady')
  await expect(nahlad.locator('[data-rz="nahlad-pre-klienta"]').first()).toBeVisible()
  const text = (await nahlad.innerText()).replace(/\s+/g, ' ')
  expect(text).not.toMatch(/nákup|prirážk|zisk|marž|rabat/i)
  for (const interne of ['Majer', 'SECAM', 'MVBB']) expect(text).not.toContain(interne)
  // náhľad sa obnoví po zmene obsahu (vypnutý konfigurátor v ňom nie je)
  await page.getByRole('group', { name: 'Zobrazenie ponuky' }).getByRole('button', { name: 'Obsah ponuky' }).click()
  await obsah(page).getByRole('checkbox', { name: /Kovovýroba/ }).uncheck()
  await page.getByRole('group', { name: 'Zobrazenie ponuky' }).getByRole('button', { name: 'Náhľad pre klienta' }).click()
  await expect(nahlad).not.toHaveAttribute('aria-busy')
  await expect(nahlad.locator('h2', { hasText: /^Kovovýroba$/ })).toHaveCount(0)
})

test('stiahnutie PDF a XLSX; PDF jednotlivého konfigurátora', async ({ page }) => {
  iba1440()
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Stiahnuť ponuku (PDF)' }).click()])
  expect(pdf.suggestedFilename()).toMatch(/\.pdf$/)
  const [xlsx] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Rozpočet (XLSX)' }).click()])
  expect(xlsx.suggestedFilename()).toMatch(/\.xlsx$/)
  await expect(obsah(page).getByRole('link', { name: 'PDF konfigurátora Dvere' })).toHaveAttribute('href', '/api/export/pdf?modul=dvere')
})

test('úprava klienta z hlavičky ponuky', async ({ page }) => {
  iba1440()
  const hlavicka = page.locator('[data-rz="hlavicka-ponuky"]')
  await hlavicka.getByRole('button', { name: 'Upraviť klienta' }).click()
  await hlavicka.getByLabel('Klient', { exact: true }).fill('Mária Ponuková')
  await hlavicka.getByLabel('Adresa', { exact: true }).fill('Ponuková 7, Trnava')
  await hlavicka.getByRole('button', { name: 'Uložiť' }).click()
  await expect(hlavicka).toContainText('KlientMária Ponuková')
  await expect(hlavicka).toContainText('AdresaPonuková 7, Trnava')
})

test('odoslanie verzie s potvrdením: uzamkne ju, objaví sa vo vydaných ponukách, nová verzia odomkne úpravy', async ({ page }) => {
  iba1440()
  test.setTimeout(90_000)
  const odoslanie = page.locator('[data-rz="odoslanie"]')
  await odoslanie.getByRole('button', { name: 'Odoslať verziu 1' }).click()
  const potvrdenie = odoslanie.getByRole('alertdialog')
  await expect(potvrdenie).toContainText('Odoslať verziu 1 klientovi a uzamknúť ju?')
  await potvrdenie.getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Verzia 1 je odoslaná a uzamknutá.' })).toBeVisible()
  await expect(odoslanie).toContainText('Verzia 1 je odoslaná')
  await expect(obsah(page).getByRole('checkbox').first()).toBeDisabled()
  const vydana = page.locator('[data-rz="vydane-ponuky"] li[data-vydana="1"]')
  await expect(vydana).toContainText('E2E Rozpočtár')
  await expect(vydana.getByRole('link', { name: 'PDF ponuky – Verzia 1' })).toHaveAttribute('href', /\/api\/export\/pdf\?verzia=/)
  await expect(page.locator('main')).toContainText('verzia 1 · odoslaná')

  await odoslanie.getByRole('button', { name: 'Vytvoriť novú verziu' }).click()
  await expect(page.locator('main')).toContainText(`Zákazka ${nazov} · verzia 2`)
  await expect(obsah(page).getByRole('checkbox').first()).toBeEnabled()
  await expect(odoslanie.getByRole('button', { name: 'Odoslať verziu 2' })).toBeVisible()
})

test('Zhrnutie má tlačidlo „Ponuka“ (odkazy na PDF a XLSX ostali)', async ({ page }) => {
  iba1440()
  await otvorStranku(page, '/zhrnutie')
  await expect(page.getByRole('link', { name: 'Ponuka PDF' })).toHaveAttribute('href', '/api/export/pdf')
  await page.locator('[data-rz="dph-zakazky"]').getByRole('link', { name: 'Ponuka', exact: true }).click()
  await expect(page).toHaveURL(/\/ponuka$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Ponuka pre klienta' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('')
})

test('rozloženie: dva stĺpce od 1 024 px, pod tým pod sebou; bez vodorovného posuvu', async ({ page }) => {
  const obsahBox = await obsah(page).boundingBox()
  const hlavicka = await page.locator('[data-rz="hlavicka-ponuky"]').boundingBox()
  expect(obsahBox && hlavicka).toBeTruthy()
  if (obsahBox && hlavicka) {
    if (sirka(page) >= 1024) expect(hlavicka.x).toBeGreaterThan(obsahBox.x + obsahBox.width - 1)
    else expect(hlavicka.y).toBeGreaterThan(obsahBox.y + obsahBox.height - 1)
  }
  const [w, okno] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
  expect(w).toBeLessThanOrEqual(okno as number)
  await expect(page.getByRole('link', { name: 'Stiahnuť ponuku (PDF)' })).toBeInViewport()
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('vidí ponuku a PDF; prepínače, XLSX, odoslanie ani úprava klienta nie sú', async ({ page }) => {
    iba1440()
    await expect(page.getByRole('link', { name: 'Stiahnuť ponuku (PDF)' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Rozpočet (XLSX)' })).toHaveCount(0)
    await expect(obsah(page).getByRole('checkbox').first()).toBeDisabled()
    await expect(page.locator('[data-rz="odoslanie"]').getByRole('button')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Upraviť klienta' })).toHaveCount(0)
  })
})
