import { expect, test, type Locator, type Page } from '@playwright/test'
import { archivujTestovaciuZakazku, zalozZakazkuZoVzoru } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { krokKonfiguratora, otvorTabulku, polozkaVKonfiguratore } from './priprava/modul'
import { STAV_PRIHLASENIA } from './priprava/stav'

// Výmery zákazky: karty zadaných a odvodených výmer, zmena hodnoty cez obchod (súčty aj horná lišta, Späť),
// skok na naviazanú položku v Stavbe, pridanie odvodenej výmery s výrazom, chyba výrazu, odstránenie, Len na čítanie.
// Každý test pracuje na vlastnej kópii vzorovej zákazky.

const sirka = (page: Page) => page.viewportSize()?.width ?? 0
const unikni = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const suma = (text: string) => new RegExp(`^${unikni(text).replace(/ /g, '\\s')}$`)

let zakazkaId: string | null = null
const chyby: string[] = []

test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('pageerror', (chyba) => chyby.push(chyba.message))
  page.on('console', (sprava) => {
    // varovanie Reactu iba vo vývojovom režime (inline skript nástupu rozcestníka pri prechode v aplikácii)
    if (sprava.type() === 'error' && !sprava.text().startsWith('Encountered a script tag')) chyby.push(sprava.text())
  })
  zakazkaId = await zalozZakazkuZoVzoru(`E2E Výmery ${test.info().project.name} ${test.info().title}`.slice(0, 200))
})

test.afterEach(async () => {
  if (zakazkaId) await archivujTestovaciuZakazku(zakazkaId)
  zakazkaId = null
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

async function otvor(page: Page) {
  await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
  await expect(page).toHaveURL(/\/$/)
  await otvorStranku(page, '/vymery')
}

const karta = (page: Page, nazov: string) => page.getByRole('region', { name: nazov, exact: true })
const ulozene = (page: Page) => expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene')
/** mini súčty v hornej lište (od 1 360 px) */
const lista = (page: Page) => page.locator('header').first().locator('dl dd')

async function zapis(pole: Locator, text: string) {
  await pole.click()
  await pole.fill(text)
  await pole.press('Tab')
}

test('9 kariet podľa dizajnu; „Plocha stien“ na 80 prepočíta bielu maľbu a súčty aj v lište; Ctrl Z to vráti', async ({ page }) => {
  await otvor(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Výmery zákazky' })).toBeVisible()
  await expect(page.getByText(/^Zákazka E2E Výmery .* · verzia 1$/)).toBeVisible()
  await expect(page.locator('[data-vymera]')).toHaveCount(9)
  await expect(karta(page, 'Plocha stien')).toContainText('Naviazané položky: 5')
  await expect(karta(page, 'Plocha stien')).toContainText('zadaná')
  await expect(karta(page, 'Podlahy spolu')).toContainText(/Laminát\s*\+\s*Dlažba\s*=\s*36,64/)
  await expect(karta(page, 'Maľba biela')).toContainText(/Steny\s*\+\s*Stropy\s*−\s*Zelená\s*=\s*95,60/)

  const steny = page.locator('[data-k="v:steny"]')
  await expect(steny).toHaveValue('72,80')
  await zapis(steny, '80')
  await expect(karta(page, 'Maľba biela')).toContainText(/=\s*102,80/)
  if (sirka(page) >= 1360) await expect(lista(page)).toHaveText([/66\s371,67\s€/, /81\s637,15\s€/, /10\s699,28\s€/])
  await ulozene(page)

  // Späť: focus mimo poľa (Tab ho presunul ďalej)
  await page.keyboard.press('Control+z')
  await expect(steny).toHaveValue('72,80')
  await expect(karta(page, 'Maľba biela')).toContainText(/=\s*95,60/)
  if (sirka(page) >= 1360) await expect(lista(page).first()).toHaveText(suma('66 131,21 €'))
  await ulozene(page)
  await page.reload()
  await pockajNaHydrataciu(page)
  await expect(steny).toHaveValue('72,80')
})

test('naviazaná položka otvorí Stavbu na riadku', async ({ page }) => {
  await otvor(page)
  await pockajNaHydrataciu(page)
  await karta(page, 'Plocha stien').getByRole('button', { name: /^Penetrovanie stien murárske práce/ }).click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca$/)
  // Konfigurátor na kroku položky, položka v pohľade
  await expect(krokKonfiguratora(page, /^02 Práce murárske/)).toHaveAttribute('aria-current', 'step')
  await expect(polozkaVKonfiguratore(page, 'Penetrovanie stien murárske práce')).toBeInViewport()
  // v Tabuľke je jej sekcia otvorená
  await otvorTabulku(page)
  await expect(page.getByRole('region', { name: 'Práce murárske', exact: true }).getByRole('button').first()).toHaveAttribute('aria-expanded', 'true')
})

test('pridanie odvodenej výmery s výrazom, chyba výrazu pri poli, cyklus, odstránenie; použitú výmeru odstrániť nemožno', async ({ page }) => {
  await otvor(page)
  await pockajNaHydrataciu(page)
  await page.getByRole('button', { name: 'Pridať výmeru' }).click()
  const formular = page.locator('[data-rz="nova-vymera"]')
  await formular.getByLabel('Názov').fill('E2E steny a stropy')
  await formular.getByRole('button', { name: 'Odvodená' }).click()
  const vyraz = formular.getByLabel('Výraz', { exact: true })
  await vyraz.fill('steny + kuchyna')
  await formular.getByRole('button', { name: 'Pridať výmeru' }).click()
  await expect(formular.getByRole('status').filter({ hasText: 'kuchyna' })).toBeVisible()
  await expect(page.locator('[data-vymera]')).toHaveCount(9)
  // čip vloží kód výmery
  await vyraz.fill('')
  await formular.getByRole('button', { name: /^Steny/ }).click()
  await expect(vyraz).toHaveValue('steny')
  await expect(vyraz).toBeFocused()
  await vyraz.press('End')
  await vyraz.pressSequentially(' + ')
  await formular.getByRole('button', { name: /^Stropy/ }).click()
  await expect(vyraz).toHaveValue('steny + stropy')
  await formular.getByRole('button', { name: 'Pridať výmeru' }).click()
  const nova = karta(page, 'E2E steny a stropy')
  await expect(nova).toContainText('odvodená')
  await expect(nova).toContainText(/Steny\s*\+\s*Stropy\s*=\s*108,80/)
  await ulozene(page)

  // úprava výrazu: cyklus je chyba pri poli
  await nova.getByRole('button', { name: 'Upraviť výmeru E2E steny a stropy' }).click()
  const poleVyrazu = nova.getByLabel('Výraz', { exact: true })
  await poleVyrazu.fill('steny + e2e_steny_a_stropy')
  await poleVyrazu.press('Enter')
  await expect(nova.getByRole('status').filter({ hasText: /cykl/i })).toBeVisible()
  await poleVyrazu.fill('steny * 2')
  await poleVyrazu.press('Enter')
  await expect(nova).toContainText(/Steny\s*×\s*2\s*=\s*145,60/)

  // nepoužitá výmera sa dá odstrániť
  await nova.getByRole('button', { name: 'Upraviť výmeru E2E steny a stropy' }).click()
  await nova.getByRole('button', { name: 'Odstrániť výmeru' }).click()
  await expect(page.locator('[data-vymera]')).toHaveCount(9)
  // použitá nie – dôvod je pri tlačidle
  const steny = karta(page, 'Plocha stien')
  await steny.getByRole('button', { name: 'Upraviť výmeru Plocha stien' }).click()
  await expect(steny.getByRole('button', { name: 'Odstrániť výmeru' })).toBeDisabled()
  await expect(steny).toContainText('Výmeru nemožno odstrániť – je na ňu naviazaných 5 položiek a používa ju výraz výmery „Maľba biela“.')
  await ulozene(page)
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('čitateľ vidí výmery, ale nemení ich, nepridáva ani neodstraňuje', async ({ page }) => {
    await otvor(page)
    await expect(page.locator('[data-vymera]')).toHaveCount(9)
    await expect(page.getByRole('status').filter({ hasText: 'Máte prístup iba na čítanie' })).toBeVisible()
    await expect(page.locator('[data-k="v:steny"]')).toHaveAttribute('readonly', '')
    await expect(page.getByRole('button', { name: 'Pridať výmeru' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Upraviť výmeru/ })).toHaveCount(0)
  })
})
