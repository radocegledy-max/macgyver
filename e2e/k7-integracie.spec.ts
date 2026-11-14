import type { Page } from '@playwright/test'
import { cakajNaUlozenie, nazovZakazky, otvorZakazku, prihlasenyAko, upracZakazky } from './priprava/k4'
import { otvorTabulku, polozkaStavby, riadokTabulky, zalozVzorSVolbami, zmenFormatDlazby } from './priprava/k7-integracie'
import { expect, test } from './priprava/test'

/**
 * Tabuľkový pohľad dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §6.5, rozhodnutia 3 a 8): kópia vzoru
 * (51 pôvodných položiek v module 01) s voľbami Kompletnej rekonštrukcie (30 generovaných riadkov). Generované riadky
 * majú štítok „z konfigurátora“, bunky iba na čítanie a „Upraviť v konfigurátore“; písať sa dá výkres a poznámky,
 * ktoré prežijú zmenu voľby. Pôvodné položky sa upravujú ako doteraz. Klávesnica a vloženie zo schránky generované
 * riadky preskočia s tichou hláškou.
 *
 * Skok „Upraviť v konfigurátore“ overuje prepnutie na pohľad Skladanie; rozbalený výskyt obsluhuje obrazovka
 * dynamického konfigurátora (balík B1) – po jej zlúčení doplní záverečný agent aj kontrolu výskytu.
 */

const ZAKLAD = 'K7 integrácie'
const HLASKA = 'Riadok vzniká z voľby konfigurátora – zmeňte voľbu.'
const DLAZBA = 'Pokládka dlažby 60 × 60 cm – Kuchyňa, Kúpeľňa, WC'
const ZARUBNA = 'Odstránenie oceľovej zárubne'
const MUROVANIE = 'Murovanie do hrúbky 50 mm'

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

/** Detail riadku (⋯) otvorený pod riadkom. */
async function otvorDetail(page: Page, predmet: string) {
  const riadok = riadokTabulky(page, predmet, true)
  await riadok.getByRole('button', { name: /^Detail položky/ }).click()
  const detail = riadok.locator('[data-detail]')
  await expect(detail).toBeVisible()
  return detail
}

test('generované riadky iba na čítanie so štítkom; výkres a poznámky prežijú zmenu voľby; pôvodná položka sa upravuje', async ({ page }, testInfo) => {
  const id = await zalozVzorSVolbami(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorTabulku(page)
  await expect(page.locator('[data-row][data-generovany]')).toHaveCount(30)
  await expect(page.locator('[data-row]')).toHaveCount(81)
  await expect(page.getByRole('heading', { level: 1 }).locator('xpath=following-sibling::p')).toContainText('Riadky z konfigurátora meníte voľbou v konfigurátore')

  // generovaný riadok: štítok, žiadne pole v riadku, „Upraviť v konfigurátore“
  const dlazba = riadokTabulky(page, DLAZBA, true)
  await expect(dlazba).toHaveCount(1)
  await expect(dlazba.getByText('z konfigurátora', { exact: true })).toBeVisible()
  await expect(dlazba.getByRole('textbox')).toHaveCount(0)
  await expect(dlazba.getByRole('button', { name: `Upraviť v konfigurátore – ${DLAZBA}` })).toBeVisible()
  // riadok bez ceny: štítok a skok do ceny v konfigurátore
  const dvere = riadokTabulky(page, 'Osadenie interiérových dverí', true)
  await expect(dvere.getByText('bez ceny', { exact: true })).toBeVisible()
  await expect(dvere.getByRole('button', { name: /^Upraviť v konfigurátore/ })).toBeVisible()
  await expect(dvere.getByRole('button', { name: 'Doplniť cenu' })).toHaveCount(0)
  // sekcia z kroku sa nepremenúva ani neodstraňuje; „Pridať položku“ (pôvodná položka) ostáva
  const burace = page.getByRole('region', { name: 'Práce búracie', exact: true })
  await expect(burace.getByRole('button', { name: /^Ďalšie akcie/ })).toHaveCount(0)
  await expect(burace.getByRole('button', { name: 'Pridať položku' })).toBeVisible()

  // detail: iba Výkres, Poznámka pre klienta a Interná poznámka – bez režimu ceny, presunu a odstránenia
  let detail = await otvorDetail(page, DLAZBA)
  await expect(detail.getByRole('group', { name: 'Režim ceny' })).toHaveCount(0)
  await expect(detail.getByRole('button', { name: /Odstrániť|Presunúť/ })).toHaveCount(0)
  await expect(detail.getByRole('textbox')).toHaveCount(3)
  await detail.getByRole('textbox', { name: 'Výkres' }).click()
  await detail.getByRole('textbox', { name: 'Výkres' }).fill('V-12')
  await detail.getByRole('textbox', { name: 'Poznámka pre klienta' }).click()
  await detail.getByRole('textbox', { name: 'Poznámka pre klienta' }).fill('Dlažba podľa vzorky z predajne')
  await detail.getByRole('textbox', { name: 'Interná poznámka' }).click()
  await detail.getByRole('textbox', { name: 'Interná poznámka' }).fill('overiť spád')
  await page.keyboard.press('Tab')
  await cakajNaUlozenie(page)
  const pred = await polozkaStavby(id, DLAZBA, true)
  expect(pred).toMatchObject({ vykres: 'V-12', poznamka: 'Dlažba podľa vzorky z predajne', internaPoznamka: 'overiť spád' })

  // zmena voľby (iný formát): riadok sa premenuje a precení, poznámky a výkres ostanú pri tom istom riadku
  await zmenFormatDlazby(id, 'f30x30')
  const po = await polozkaStavby(id, 'Pokládka dlažby 30 × 30 cm', true)
  expect(po).toMatchObject({ id: pred.id, vykres: 'V-12', poznamka: 'Dlažba podľa vzorky z predajne', internaPoznamka: 'overiť spád' })
  await otvorTabulku(page)
  detail = await otvorDetail(page, 'Pokládka dlažby 30 × 30 cm')
  await expect(detail.getByRole('textbox', { name: 'Poznámka pre klienta' })).toHaveValue('Dlažba podľa vzorky z predajne')

  // pôvodná položka sa upravuje ako doteraz
  const zarubna = riadokTabulky(page, ZARUBNA, false)
  await expect(zarubna.getByText('z konfigurátora', { exact: true })).toHaveCount(0)
  const mnozstvo = zarubna.getByRole('textbox', { name: `Množstvo – ${ZARUBNA}` })
  await mnozstvo.click()
  await mnozstvo.fill('3')
  await page.keyboard.press('Enter')
  await cakajNaUlozenie(page)
  expect((await polozkaStavby(id, ZARUBNA, false)).mnozstvo).toBe('3')
})

test('klávesnica a vloženie stĺpca zo schránky preskočia generované riadky s tichou hláškou', async ({ page }, testInfo) => {
  const id = await zalozVzorSVolbami(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorTabulku(page)
  const zarubna = page.getByRole('textbox', { name: `Množstvo – ${ZARUBNA}` })
  const murovanie = page.getByRole('textbox', { name: `Množstvo – ${MUROVANIE}` })
  const hlaska = page.locator('[data-rz="hlaska-generovaneho"]')
  const stierkovanie = riadokTabulky(page, 'Stierkovanie stien – sadrová omietka – celý byt', true)

  // ↓ z poslednej pôvodnej položky Prác búracích: generované riadky Prác murárskych sa preskočia
  await zarubna.click()
  await page.keyboard.press('ArrowDown')
  await expect(murovanie).toBeFocused()
  await expect(hlaska).toHaveCount(1)
  await expect(stierkovanie.locator('[data-rz="hlaska-generovaneho"]')).toHaveText(HLASKA)
  await page.keyboard.press('ArrowUp')
  await expect(zarubna).toBeFocused()
  // čítačka dostala tú istú vetu
  await expect(page.locator('[data-rz="oznamenie"]')).toHaveText(HLASKA)

  // vloženie dvoch hodnôt: prvá do zárubne, druhá cez generované riadky do murovania (jeden krok histórie)
  await zarubna.evaluate((el) => {
    const dt = new DataTransfer()
    dt.setData('text', '2\n4\n')
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  })
  await expect(zarubna).toHaveValue('2')
  await expect(murovanie).toHaveValue('4,00')
  await expect(stierkovanie.locator('[data-rz="hlaska-generovaneho"]')).toHaveText(HLASKA)
  await cakajNaUlozenie(page)
  expect((await polozkaStavby(id, ZARUBNA, false)).mnozstvo).toBe('2')
  expect((await polozkaStavby(id, MUROVANIE, false)).mnozstvo).toBe('4')
})

test('„Upraviť v konfigurátore“ prepne z tabuľky na Skladanie so žiadosťou na výskyt', async ({ page }, testInfo) => {
  const id = await zalozVzorSVolbami(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorTabulku(page)
  await riadokTabulky(page, DLAZBA, true).getByRole('button', { name: /^Upraviť v konfigurátore/ }).click()
  await expect(page.locator('[data-rz="konfigurator"]')).toHaveAttribute('data-pohlad', 'skladanie')
  await expect(page).toHaveURL(/\/modul\/stavba-praca(\?krok=\d+)?$/)
})

test.describe('Len na čítanie', () => {
  test.use(prihlasenyAko('citatel'))

  test('Čitateľ: „Zobraziť v konfigurátore“, detail generovaného riadku bez písania', async ({ page }, testInfo) => {
    const id = await zalozVzorSVolbami(nazovZakazky(ZAKLAD, testInfo))
    await otvorZakazku(page, id)
    await otvorTabulku(page)
    const dlazba = riadokTabulky(page, DLAZBA, true)
    await expect(dlazba.getByRole('button', { name: /^Zobraziť v konfigurátore/ })).toBeVisible()
    const detail = await otvorDetail(page, DLAZBA)
    for (const pole of ['Výkres', 'Poznámka pre klienta', 'Interná poznámka']) await expect(detail.getByRole('textbox', { name: pole })).toHaveAttribute('readonly', '')
  })
})
