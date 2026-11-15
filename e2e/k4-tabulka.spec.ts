import type { Page } from '@playwright/test'
import { expect, test } from './priprava/test'
import { cakajNaUlozenie, nazovZakazky, otvorZakazku, upracZakazky, zalozZakazku } from './priprava/k4'
import { konfigurator, nadpisKroku, otvorPonukuKroku, otvorSkladanie, zalozkySekcii } from './priprava/k4-skladanie'
import { otvorTabulku as otvorTabulkuModulu, riadokTabulky, zalozVzorSVolbami } from './priprava/k7-integracie'
import { rozpocetZakazky } from './priprava/plan'

/**
 * Tabuľka konfigurátora (`?pohlad=tabulka`, Vzhľad B §4.4) – vedľajší pohľad z ponuky ⋯ v riadku záložiek: „Späť na
 * skladanie“, doterajšia mriežka v boxoch (hlavička stĺpcov, oddeľovače, otvorený riadok s plochou `vybrany`) – úprava
 * bunky a klávesnica, detail riadku, sekcie (zbaliť, pridať, premenovať, odstrániť). Každý test má vlastnú kópiu
 * vzorovej zákazky.
 */

const ZAKLAD = 'K4 tabuľka'
const PARAPETY = 'Demontáž parapetných dosiek'
const DVERE = 'Demontáž pôvodných vchodových dverí a zárubne (výsek zárubne a príprava staveb. otvoru)'

const chyby: string[] = []

test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('console', (s) => {
    if (s.type() === 'error') chyby.push(s.text())
  })
  page.on('pageerror', (e) => chyby.push(e.message))
})

test.afterEach(async ({ page }) => {
  await page.waitForLoadState('networkidle').catch(() => {})
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

test.afterAll(() => upracZakazky(ZAKLAD))

const sekcia = (page: Page, nazov: string) => page.getByRole('region', { name: nazov, exact: true })

/** Kópia vzoru, otvorená tabuľka Stavba – práca so sekciou „Práce búracie“ rozbalenou. */
async function otvorTabulku(page: Page, nazov: string): Promise<string> {
  const id = await zalozZakazku(nazov, { vzor: true })
  await otvorZakazku(page, id)
  await otvorSkladanie(page, 'stavba-praca')
  const menu = await otvorPonukuKroku(page)
  await menu.getByRole('menuitem', { name: 'Upraviť v tabuľke' }).click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca\?pohlad=tabulka$/)
  await expect(konfigurator(page)).toHaveAttribute('data-pohlad', 'tabulka')
  const hlavicka = sekcia(page, 'Práce búracie').getByRole('button').first()
  if ((await hlavicka.getAttribute('aria-expanded')) !== 'true') await hlavicka.click()
  return id
}

test('z ponuky ⋯ do tabuľky a späť na tú istú sekciu; Späť prehliadača; žiadne farby skupín', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  await otvorSkladanie(page, 'stavba-praca', 2)
  const krok = await nadpisKroku(page).textContent()
  const menu = await otvorPonukuKroku(page)
  await menu.getByRole('menuitem', { name: 'Upraviť v tabuľke' }).click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca\?pohlad=tabulka$/)
  await expect(nadpisKroku(page)).toHaveText('01 Stavba – práca')
  await expect(nadpisKroku(page)).toBeFocused()
  // vedľajší pohľad: bez spodnej lišty a záložiek sekcií; nástroje rámu v prvom riadku vedľa „Späť na skladanie“
  await expect(page.locator('[data-rz="spodna-lista"]')).toHaveCount(0)
  await expect(zalozkySekcii(page)).toHaveCount(0)
  await expect(page.locator('[data-rz="riadok-ramu"]').getByRole('button', { name: 'Späť na skladanie' })).toBeVisible()
  await expect(page.locator('[data-rz="riadok-ramu"]').getByRole('button', { name: 'Vrátiť zmenu' })).toBeVisible()
  await expect(page.locator('[data-g]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Späť na skladanie' }).click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca\?krok=2$/)
  await expect(nadpisKroku(page)).toHaveText(krok ?? '')
  await page.goBack()
  await expect(page).toHaveURL(/\/modul\/stavba-praca\?pohlad=tabulka$/)
  await expect(nadpisKroku(page)).toHaveText('01 Stavba – práca')
  // priama adresa tabuľky
  await page.goto('/modul/stavba-praca?pohlad=tabulka')
  await expect(konfigurator(page)).toHaveAttribute('data-pohlad', 'tabulka')
})

test('bunka: úprava množstva, Enter o riadok nižšie, Vrátiť zmenu; detail riadku s Esc; zbalenie sekcie', async ({ page }, testInfo) => {
  const id = await otvorTabulku(page, nazovZakazky(ZAKLAD, testInfo))
  const bunka = page.getByRole('textbox', { name: `Množstvo – ${PARAPETY}` })
  await expect(bunka).toHaveValue('2')
  await bunka.click()
  await bunka.fill('3')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('textbox', { name: `Množstvo – ${DVERE}` })).toBeFocused()
  await expect(bunka).toHaveValue('3')
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'stavba-praca')?.polozky.find((p) => p.predmet === PARAPETY)?.mnozstvo).toBe('3')
  // šípka hore späť na upravenú bunku, Ctrl Z mimo poľa
  await page.keyboard.press('ArrowUp')
  await expect(bunka).toBeFocused()
  await nadpisKroku(page).click()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(bunka).toHaveValue('2')

  // detail riadku: ⋯ otvorí (riadok má plochu vybraného), Esc zavrie
  const detail = page.getByRole('button', { name: `Detail položky ${PARAPETY}` })
  await detail.click()
  await expect(detail).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('[data-row]').filter({ has: detail })).toHaveClass(/bg-vybrany/)
  const panel = page.locator(`[data-row] [data-detail]`)
  await expect(panel).toBeVisible()
  await expect(panel.getByRole('group', { name: 'Režim ceny' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)

  // zbalenie a rozbalenie sekcie
  const hlavicka = sekcia(page, 'Práce búracie').getByRole('button').first()
  await hlavicka.click()
  await expect(hlavicka).toHaveAttribute('aria-expanded', 'false')
  await expect(bunka).toHaveCount(0)
  await hlavicka.click()
  await expect(bunka).toBeVisible()
  await cakajNaUlozenie(page)
})

test('sekcie v tabuľke: Pridať sekciu (pole názvu), premenovať a odstrániť prázdnu cez ⋯ sekcie', async ({ page }, testInfo) => {
  await otvorTabulku(page, nazovZakazky(ZAKLAD, testInfo))
  await page.locator('[data-rz="pridat-sekciu"]').click()
  const pole = page.locator('[data-rz="nazov-sekcie"]')
  await expect(pole).toBeFocused()
  await pole.fill('Práce navyše')
  await pole.press('Enter')
  const nova = sekcia(page, 'Práce navyše')
  await expect(nova).toBeVisible()
  await nova.getByRole('button', { name: 'Ďalšie akcie – Práce navyše' }).click()
  await page.getByRole('menu', { name: 'Ďalšie akcie – Práce navyše' }).getByRole('menuitem', { name: 'Premenovať sekciu' }).click()
  await expect(pole).toBeFocused()
  await pole.fill('Práce dodatočné')
  await pole.press('Enter')
  const premenovana = sekcia(page, 'Práce dodatočné')
  await expect(premenovana).toBeVisible()
  await premenovana.getByRole('button', { name: 'Ďalšie akcie – Práce dodatočné' }).click()
  await page.getByRole('menu', { name: 'Ďalšie akcie – Práce dodatočné' }).getByRole('menuitem', { name: 'Odstrániť sekciu' }).click()
  await expect(premenovana).toHaveCount(0)
  await cakajNaUlozenie(page)
})

test('dynamický konfigurátor: v sekcii z kroku „Pridať položku“ pridá pôvodnú položku, ktorá sa upravuje ako doteraz', async ({ page }, testInfo) => {
  const id = await zalozVzorSVolbami(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorTabulkuModulu(page)
  const burace = sekcia(page, 'Práce búracie')
  // sekcia s generovanými riadkami nemá ⋯ (premenovanie by rozdelilo riadky kroku)
  await expect(burace.getByRole('button', { name: /^Ďalšie akcie/ })).toHaveCount(0)
  await burace.getByRole('button', { name: 'Pridať položku' }).click()
  const nazov = page.getByRole('textbox', { name: 'Položka', exact: true })
  await expect(nazov).toBeFocused()
  await nazov.fill('Vybúranie kúta')
  await page.keyboard.press('Tab')
  const nova = riadokTabulky(page, 'Vybúranie kúta', false)
  await expect(nova).toHaveCount(1)
  await expect(nova.getByText('z konfigurátora', { exact: true })).toHaveCount(0)
  const mnozstvo = nova.getByRole('textbox', { name: 'Množstvo – Vybúranie kúta' })
  await mnozstvo.click()
  await mnozstvo.fill('2')
  await page.keyboard.press('Enter')
  await cakajNaUlozenie(page)
  const p = (await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'stavba-praca')?.polozky.find((x) => x.predmet === 'Vybúranie kúta')
  expect(p).toMatchObject({ konfigKluc: null, mnozstvo: '2' })
})
