import { expect, test, type Locator, type Page } from '@playwright/test'
import { archivujTestovaciuZakazku, zalozZakazkuZoVzoru } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { adresaModulu } from './priprava/modul'
import { STAV_PRIHLASENIA } from './priprava/stav'

// Zhrnutie („modul 19“ v ráme konfigurátora): zlaté súčty, réžia zvlášť, prepnutie modulu riadkom tabuľky, DPH zákazky
// a prenesenie daňovej povinnosti (R21), živá väzba na Stavbu (obchod rozpočtu), rola Len na čítanie.
// Každý test pracuje na vlastnej kópii vzorovej zákazky.

const sirka = (page: Page) => page.viewportSize()?.width ?? 0
const unikni = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** „66 131,21 €“ s ľubovoľnou (aj pevnou) medzerou */
const suma = (text: string) => new RegExp(`^${unikni(text).replace(/ /g, '\\s')}$`)
const presne = (text: string) => new RegExp(`^${unikni(text)}$`)

let zakazkaId: string | null = null
const chyby: string[] = []

test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('pageerror', (chyba) => chyby.push(chyba.message))
  page.on('console', (sprava) => {
    // varovanie Reactu iba vo vývojovom režime (inline skript nástupu rozcestníka pri prechode v aplikácii)
    if (sprava.type() === 'error' && !sprava.text().startsWith('Encountered a script tag')) chyby.push(sprava.text())
  })
  zakazkaId = await zalozZakazkuZoVzoru(`E2E Zhrnutie ${test.info().project.name} ${test.info().title}`.slice(0, 200))
})

test.afterEach(async () => {
  if (zakazkaId) await archivujTestovaciuZakazku(zakazkaId)
  zakazkaId = null
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

async function otvor(page: Page, cesta = '/zhrnutie') {
  await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
  await expect(page).toHaveURL(/\/$/)
  await otvorStranku(page, cesta)
}

const zhrnutie = (page: Page) => page.locator('[data-rz="zhrnutie"]')
/** Hodnota štatistiky (SummaryStats) podľa popisu: „Spolu bez DPH“, „DPH 23 %“ … */
const statistika = (page: Page, popis: string) => zhrnutie(page).locator(`[data-stat="${popis}"] p`).nth(1)
const podStatistikou = (page: Page, popis: string) => zhrnutie(page).locator(`[data-stat="${popis}"] p`).nth(2)
/** Súčet v karte tabuľky modulov (Spolu bez DPH, DPH 23 %, Spolu s DPH, Zisk). */
const sucet = (page: Page, popis: string) =>
  page.locator('[data-rz="sucty-zhrnutia"] dt').filter({ hasText: presne(popis) }).locator('xpath=following-sibling::dd[1]')
const riadokModulu = (page: Page, cislo: number) => zhrnutie(page).locator(`button[data-modul="${cislo}"]`)
/**
 * Prístupný názov riadku = viditeľný text v poradí stĺpcov (R44, WCAG 2.5.3), bez aria-label. Kontajner prekrytia
 * má šírku okna: číslo a zisk sa ukazujú od @tab (768 px), náklad a prirážka od @desk (1 280 px).
 */
type StlpceRiadku = { cislo: number; nazov: string; naklad: string; predaj: string; zisk: string; prirazka: string; podiel: string }
function nazovRiadku(page: Page, r: StlpceRiadku): RegExp {
  const tab = sirka(page) >= 768
  const desk = sirka(page) >= 1280
  return suma([tab && String(r.cislo), r.nazov, desk && r.naklad, r.predaj, tab && r.zisk, desk && r.prirazka, r.podiel].filter(Boolean).join(' '))
}
const ulozene = (page: Page) => expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene')

async function zapis(pole: Locator, text: string) {
  await pole.click()
  await pole.fill(text)
  await pole.press('Tab')
}

test('zlaté súčty, 4 štatistiky, prstenec skupín, moduly 1 – 17 a réžia 1 820,00 € zvlášť', async ({ page }) => {
  await otvor(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Zhrnutie' })).toBeVisible()
  await expect(statistika(page, 'Spolu bez DPH')).toHaveText(suma('66 131,21 €'))
  await expect(podStatistikou(page, 'Spolu bez DPH')).toHaveText(suma('17 modulov + režijné náklady'))
  await expect(statistika(page, 'DPH 23 %')).toHaveText(suma('15 210,18 €'))
  await expect(statistika(page, 'Spolu s DPH')).toHaveText(suma('81 341,39 €'))
  await expect(statistika(page, 'Zisk')).toHaveText(suma('10 659,20 €'))
  await expect(podStatistikou(page, 'Zisk')).toHaveText(suma('prirážka 19,2 % · marža 16,1 %'))

  await expect(sucet(page, 'Spolu bez DPH')).toHaveText(suma('66 131,21 €'))
  await expect(sucet(page, 'DPH 23 %')).toHaveText(suma('15 210,18 €'))
  await expect(sucet(page, 'Spolu s DPH')).toHaveText(suma('81 341,39 €'))
  await expect(sucet(page, 'Zisk')).toHaveText(suma('10 659,20 €'))
  await expect(zhrnutie(page).getByText('Moduly 1 – 17 spolu bez DPH').locator('xpath=following-sibling::dd[1]')).toHaveText(suma('64 311,21 €'))

  await expect(zhrnutie(page).locator('button[data-modul]')).toHaveCount(18)
  await expect(page.getByRole('heading', { name: 'Režijné náklady' })).toBeVisible()
  await expect(riadokModulu(page, 18)).not.toHaveAttribute('aria-label')
  await expect(riadokModulu(page, 18)).toHaveAccessibleName(
    nazovRiadku(page, { cislo: 18, nazov: 'Režijné náklady', naklad: '910,00 €', predaj: '1 820,00 €', zisk: '910,00 €', prirazka: '100,0 %', podiel: '2,8 %' }),
  )
  await expect(riadokModulu(page, 1)).toHaveAccessibleName(
    nazovRiadku(page, { cislo: 1, nazov: 'Stavba – práca', naklad: '7 411,32 €', predaj: '8 893,58 €', zisk: '1 482,26 €', prirazka: '20,0 %', podiel: '13,4 %' }),
  )
  // mimo súčtu (E1) je pri module podľa dát
  await expect(riadokModulu(page, 9)).toContainText(/6\spoložiek mimo súčtu/)
  await expect(zhrnutie(page).getByRole('img', { name: /^Stavebné práce a inštalácie 25,6\s%, Povrchy, okná a dvere 17,2\s%/ })).toBeVisible()
  await expect(page.locator('[data-donut]')).toHaveCount(4)
  // odkazy na stiahnutie (trasy dodá export)
  await expect(page.getByRole('link', { name: 'Ponuka PDF' })).toHaveAttribute('href', '/api/export/pdf')
  await expect(page.getByRole('link', { name: 'Rozpočet XLSX' })).toHaveAttribute('href', '/api/export/xlsx')
})

test('riadok tabuľky otvorí modul v tom istom prekrytí; „Rozcestník“ potom vedie na rozcestník', async ({ page }) => {
  await otvor(page)
  await pockajNaHydrataciu(page)
  await riadokModulu(page, 3).click()
  await expect(page).toHaveURL(/\/modul\/zdravotechnika$/)
  await expect(page.locator('[data-rz="ovl"]').getByRole('heading', { level: 1, name: 'Zdravotechnika' })).toBeVisible()
  await expect(page.locator('[data-rz="back"]')).toBeFocused()
  await page.locator('[data-rz="back"]').click()
  await expect(page).toHaveURL(/\/$/)
})

test('prenesenie daňovej povinnosti: DPH 0 %, suma s DPH = základ; zmena sadzby DPH; uloží sa', async ({ page }) => {
  await otvor(page)
  await pockajNaHydrataciu(page)
  const prenesenie = page.getByRole('checkbox', { name: 'Prenesenie daňovej povinnosti' })
  await prenesenie.check()
  await expect(statistika(page, 'DPH 0 %')).toHaveText(suma('0,00 €'))
  await expect(statistika(page, 'Spolu s DPH')).toHaveText(suma('66 131,21 €'))
  await expect(sucet(page, 'DPH 0 %')).toHaveText(suma('0,00 €'))
  await expect(sucet(page, 'Spolu s DPH')).toHaveText(suma('66 131,21 €'))
  await expect(page.locator('[data-rz="dph-zakazky"]')).toContainText(/§\s69 ods\.\s12 písm\.\sj\) zákona č\.\s222\/2004 Z\.\sz\./)
  if (sirka(page) >= 1360) await expect(page.locator('header').first().locator('dl dd').nth(1)).toHaveText(suma('66 131,21 €'))
  await ulozene(page)
  await page.reload()
  await pockajNaHydrataciu(page)
  await expect(prenesenie).toBeChecked()
  await expect(statistika(page, 'Spolu s DPH')).toHaveText(suma('66 131,21 €'))

  await prenesenie.uncheck()
  const sadzba = page.locator('[data-k="dph:sadzba"]')
  await zapis(sadzba, '20')
  await expect(statistika(page, 'DPH 20 %')).toHaveText(suma('13 226,24 €'))
  await expect(statistika(page, 'Spolu s DPH')).toHaveText(suma('79 357,45 €'))
  await expect(sucet(page, 'DPH 20 %')).toHaveText(suma('13 226,24 €'))
  // neplatná sadzba: hláška pri poli, hodnota ostane
  await zapis(sadzba, 'veľa')
  await expect(page.getByRole('status').filter({ hasText: 'Sadzba DPH musí byť číslo v percentách' })).toBeVisible()
  await expect(sadzba).toHaveValue('20')
  await ulozene(page)
})

test('zmena v Stavbe sa prejaví v Zhrnutí bez načítania stránky', async ({ page }) => {
  // výmery bytu sú v pohľade Tabuľka
  await otvor(page, adresaModulu('stavba-praca'))
  await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toBeVisible()
  await zapis(page.locator('[data-rz="ovl"] [data-k="v:steny"]:visible'), '80')
  await expect(page.locator('[data-rz="ovl"] dl > div').filter({ has: page.locator('dt', { hasText: /^Predaj bez DPH$/ }) }).locator('dd')).toHaveText(
    suma('9 134,05 €'),
  )
  // prechod v aplikácii (nie nové načítanie): navigácia v hornej lište
  await page.locator('header a:visible', { hasText: /^Zhrnutie$/ }).click()
  await expect(page).toHaveURL(/\/zhrnutie$/)
  await expect(statistika(page, 'Spolu bez DPH')).toHaveText(suma('66 371,67 €'))
  await expect(statistika(page, 'Spolu s DPH')).toHaveText(suma('81 637,15 €'))
  await expect(statistika(page, 'Zisk')).toHaveText(suma('10 699,28 €'))
  await expect(riadokModulu(page, 1)).toHaveAccessibleName(/Stavba – práca\s(.+\s)?9\s134,05\s€\s/)
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('čitateľ vidí súčty, ale DPH ani prenesenie nezmení', async ({ page }) => {
    await otvor(page)
    await expect(statistika(page, 'Spolu bez DPH')).toHaveText(suma('66 131,21 €'))
    await expect(page.getByRole('status').filter({ hasText: 'Máte prístup iba na čítanie' })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: 'Prenesenie daňovej povinnosti' })).toBeDisabled()
    await expect(page.locator('[data-k="dph:sadzba"]')).toHaveAttribute('readonly', '')
  })
})
