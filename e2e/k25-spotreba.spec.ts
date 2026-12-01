import type { Page } from '@playwright/test'
import { cakajNaUlozenie, nazovZakazky, otvorZakazku, upracZakazky } from './priprava/k4'
import { nastavInterne } from './priprava/k4-skladanie'
import { dlazdica, lista, otvorDynamicky, riadokVyskytu, vyskyty } from './priprava/k7-skladanie'
import { riadokMaterialu } from './priprava/k13-skladanie'
import { editorVeci } from './priprava/k14-skladanie'
import { pripravDefinicieK25, zakazkaK25 } from './priprava/k25'
import { otvorStranku } from './priprava/hydratacia'
import { expect, test } from './priprava/test'

/**
 * Kolo k25, balík B1 – materiál zo spotreby, ceny dodávateľa a kúrenie na obrazovke zákazky (docs/KOLO-K25.md R2 – R7,
 * vety z ukážky „Materiál zo spotreby“) nad testovacími definíciami `lib/testy/jadro-k25.ts` (príprava
 * `e2e/priprava/k25.ts` – nové revízie 01 / 02 / 03 v testovacej DB, po súbore sa ukazovatele vrátia):
 * - poter: „Hrúbka [5] cm · 3 – 8 cm“, 10 cm → veta „mimo“ pri poli a v materiáli, ráta sa so zadaným číslom;
 * - číslo mimo rozsahu → bod v Kontrole pred odoslaním (nič neblokuje);
 * - W na m³ čipmi („novostavba 25“) s Vrátiť, veta pri radiátore „Obývačka 52 m³ × 25 W = 1 300 W …“;
 * - výpočet poteru „… → 88 vriec po 25 kg · vychádza 14,52 € na m²“, „Zobraziť náklad a zisk“ s cenníkom, rabatom
 *   a našou cenou, marža pri posuvníku prirážky (naživo).
 * Desk 1 440 a mobil 390; zákazky „K25 spotreba …“ test uprace.
 */

const ZAKLAD = 'K25 spotreba'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
const obsahuje = (text: string) => new RegExp(vyraz(text))
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)

const chyby: string[] = []
let obnov: (() => Promise<void>) | null = null

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  obnov = await pripravDefinicieK25()
})

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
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

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
  await obnov?.()
  obnov = null
})

const jeMobil = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768

test('poter: hrúbka s rozsahom, mimo rozsahu veta pri poli a v materiáli – ráta sa so zadaným číslom', async ({ page }, testInfo) => {
  const id = await zakazkaK25(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 1, 'stavba-praca')
  const vyskyt = vyskyty(page, 'poter').first()
  if ((await riadokVyskytu(vyskyt).getAttribute('aria-expanded')) !== 'true') await riadokVyskytu(vyskyt).click()
  const hrubka = page.locator('[data-rz="editor-vyskytu"] [data-rz="parameter-hrubka"]')
  await expect(hrubka.locator('[data-rz="rozsah-cisla"]')).toHaveText(presne('3 – 8 cm'))
  const pole = hrubka.getByRole('textbox', { name: /^Hrúbka \(cm\), 3 – 8/ })
  await expect(pole).toHaveValue('5')
  await expect(hrubka.locator('[data-rz="mimo-rozsahu"]')).toBeEmpty()

  await pole.fill('10')
  await pole.press('Tab')
  await expect(hrubka.locator('[data-rz="mimo-rozsahu"]')).toHaveText(presne('Hrúbka 10 cm je mimo 3 – 8 cm – overte.'))
  await cakajNaUlozenie(page)

  // 02: materiál sa ráta s 10 cm a veta povie overiť
  await otvorDynamicky(page, 1, 'stavba-material')
  const estrich = riadokMaterialu(dlazdica(page, 'mat-poter'), 'estrich')
  await expect(estrich.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('20 m² × 20 kg × 10 cm = 4 000 kg + 10 % rezerva → 176 vriec po 25 kg'))
  await expect(estrich.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('10 cm je mimo rozsahu práce Poter – overte.'))
})

test('číslo mimo rozsahu → bod v Kontrole pred odoslaním (nič neblokuje)', async ({ page }, testInfo) => {
  const id = await zakazkaK25(nazovZakazky(ZAKLAD, testInfo), { hrubka: '10' })
  await otvorZakazku(page, id, 4)
  const kontrola = page.locator('[data-rz="kontrola-ponuky"]')
  await expect(kontrola).toContainText(obsahuje('Poter (Obývačka): Hrúbka 10 cm je mimo 3 – 8 cm – overte.'))
  // skok do konfigurátora na krok práce
  await expect(kontrola.getByRole('link', { name: /^Otvoriť – 01/ }).first()).toHaveAttribute('href', /\/modul\/stavba-praca/)
})

test('W na m³ čipmi s Vrátiť: pole predvolené z definície, veta pri radiátore a „Zmeniť na …“', async ({ page }, testInfo) => {
  const id = await zakazkaK25(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 1, 'zdravotechnika')
  const box = page.locator('[data-rz="vykon-na-m3"]')
  const pole = box.getByRole('textbox', { name: 'Potrebný výkon na m³ vo W' })
  await expect(pole).toHaveValue('40')
  await expect(box.locator('[data-rz="vykon-predvolene"]')).toHaveText('Predvolené zo Správy.')
  // žiadny čip nie je zvolený – čipy sú tlačidlá, ktoré vložia číslo
  await expect(box.locator('[data-rz="navrh-vykonu"]')).toHaveText([presne('novostavba 25'), presne('zateplený 35'), presne('nezateplený 45')])
  await expect(box.locator('[aria-pressed="true"]')).toHaveCount(0)

  const radiator = riadokVyskytu(vyskyty(page, 'radiator').first())
  if ((await radiator.getAttribute('aria-expanded')) !== 'true') await radiator.click()
  const ed = await editorVeci(page, 'radiator')
  await expect(ed).toContainText(obsahuje('Obývačka 52 m³ × 40 W = 2 080 W → Doskový 22 600 × 1400.'))

  await box.locator('[data-rz="navrh-vykonu"]').filter({ hasText: 'novostavba' }).click()
  await expect(pole).toHaveValue('25')
  await expect(box.locator('[data-rz="vykon-predvolene"]')).toHaveText(presne('Predvolené zo Správy je 40 W na m³.'))
  await expect(ed).toContainText(obsahuje('Obývačka 52 m³ × 25 W = 1 300 W – zvyčajne sa tam dáva doskový 22 600 × 1000.'))
  await expect(ed.getByRole('button', { name: /zmeniť na doskový 22 600 × 1000/i })).toBeVisible()
  await expect(lista(page).oznam).toContainText(obsahuje('Potrebný výkon: novostavba 25 W na m³'))
  await cakajNaUlozenie(page)

  // Vrátiť = jeden krok späť
  await lista(page).vratit.click()
  await expect(pole).toHaveValue('40')
  await expect(ed).toContainText(obsahuje('Obývačka 52 m³ × 40 W = 2 080 W → Doskový 22 600 × 1400.'))
  await cakajNaUlozenie(page)
})

test('poter vo vreciach a na m², náklad a zisk s cenníkom a rabatom, marža pri posuvníku prirážky', async ({ page }, testInfo) => {
  const id = await zakazkaK25(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 1, 'stavba-material')
  const estrich = riadokMaterialu(dlazdica(page, 'mat-poter'), 'estrich')
  await expect(estrich.locator('[data-rz="vypocet"]')).toHaveText(presne('20 m² × 20 kg × 5 cm = 2 000 kg + 10 % rezerva → 88 vriec po 25 kg · vychádza 14,52 € na m²'))
  await expect(dlazdica(page, 'mat-poter').locator('[data-rz="vychadza-skupiny"]')).toHaveText(obsahuje('vychádza 14,52 € na m²'))
  await expect(estrich.locator('[data-rz="cena-z-cennika"]')).toHaveCount(0)

  await nastavInterne(page, true)
  await expect(estrich.locator('[data-rz="cena-z-cennika"]')).toHaveText(presne('cenník 3,3333 € · rabat 10 % → naša 3,00 € · predaj 3,30 € (+ 10 %)'))

  // prirážka konfigurátora: na desktope z lišty, na telefóne z Tabuľky
  if (jeMobil(page)) {
    await otvorStranku(page, '/modul/stavba-material?pohlad=tabulka')
    await page.locator('[data-rz="prirazka-tabulky"]').click()
  } else {
    await expect(lista(page).lista.locator('[data-rz="interne-listy"]')).toContainText(obsahuje('prirážka 10,0 % · marža 9,09 %'))
    await lista(page).lista.locator('[data-rz="prirazka-listy"]').click()
  }
  const dialog = page.getByRole('dialog', { name: 'Prirážka konfigurátora' })
  const marza = dialog.locator('[data-rz="marza-prirazky"]')
  await expect(marza).toHaveText(presne('marža z predaja 9,09 %'))
  await dialog.getByRole('slider', { name: 'Prirážka konfigurátora' }).fill('25')
  await expect(marza).toHaveText(presne('marža z predaja 20 %'))
  await dialog.getByRole('textbox', { name: 'Prirážka konfigurátora presne, v percentách' }).fill('20')
  await dialog.getByRole('textbox', { name: 'Prirážka konfigurátora presne, v percentách' }).press('Tab')
  await expect(marza).toHaveText(presne('marža z predaja 16,67 %'))
  await dialog.getByRole('button', { name: 'Hotovo' }).click()
  await cakajNaUlozenie(page)
  if (!jeMobil(page)) await expect(estrich.locator('[data-rz="cena-z-cennika"]')).toHaveText(presne('cenník 3,3333 € · rabat 10 % → naša 3,00 € · predaj 3,60 € (+ 20 %)'))
})
