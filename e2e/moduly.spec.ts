import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { eur, fpr } from '../lib/kalkulacia/format.ts'
import type { Rozpocet } from '../lib/kalkulacia/typy.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { MODULY } from '../lib/moduly.ts'
import { aplikujDavku } from '../lib/operacie/aplikuj.ts'
import { upravPolozku, zapisBunku } from '../lib/operacie/bunka.ts'
import type { Operacia } from '../lib/operacie/typy.ts'
import { archivujTestovaciuZakazku, zalozZakazkuZoVzoru, zmazTestovaciuZakazku } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { adresaModulu, otvorTabulku, polozkaVKonfiguratore } from './priprava/modul'
import { rozpocetZakazky } from './priprava/plan'
import { STAV_PRIHLASENIA } from './priprava/stav'

// Konfigurátory 2 – 18 (ANALYZA R49 – R52): ten istý konfigurátor ako Stavba. Pre každý modul štíhly test vo všetkých
// troch šírkach – otvorenie z dlaždice, zlaté súčty hlavičky (docs/analyza/excel-sucty.json), počet sekcií a položiek,
// bez zástupného textu a vodorovného pretečenia, Pre klienta bez nákupných cien. Hlbšie testy iba pri 1440 px:
// Batérie a sanita (mimo súčtu), Dvere (cenník − rabat, množstvo, uloženie), Klimatizácie (množstvá, skok
// z rozcestníka), paleta Ctrl K naprieč modulmi, asistent mimo Stavby (mock AI) a Len na čítanie.

type ZlatyModul = { poradie: number; kod: string; naklad: string; predaj: string; zisk: string; pocetPoloziek: number }
const korene = (subor: string) => JSON.parse(readFileSync(resolve(process.cwd(), subor), 'utf8'))
const ZLATE = (korene('docs/analyza/excel-sucty.json') as { moduly: ZlatyModul[] }).moduly
const SEKCIE_EXCELU = new Map(
  (korene('docs/analyza/excel-mapovanie.json') as { harky: { kod: string; sekcie: unknown[] }[] }).harky.map((h) => [h.kod, h.sekcie.length]),
)

const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)
const obsahuje = (text: string) => new RegExp(vyraz(text))
/** text výsledku príkazu – medzi bunkami (dt / dd) medzera v texte nie je */
const volne = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]+/g, `${NB}*`))

const chyby: string[] = []

test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('console', (sprava) => {
    if (sprava.type() === 'error') chyby.push(sprava.text())
  })
  page.on('pageerror', (chyba) => chyby.push(chyba.message))
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(`CSP: ${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`)
    })
  })
})

test.afterEach(() => {
  expect(chyby, 'chyby a porušenia CSP v konzole prehliadača').toEqual([])
})

const konfigurator = (page: Page, kod: string) => page.locator(`[data-rz="konfigurator"][data-modul="${kod}"]`)
const pripraveny = (page: Page, kod: string) => expect(page.locator(`[data-rz="konfigurator"][data-modul="${kod}"][data-pripravene]`)).toBeVisible()
/** Hodnota v hlavičke modulu podľa popisu (Predaj bez DPH, Náklad, Zisk …). */
const sucet = (page: Page, popis: string) =>
  page.locator('[data-rz="ovl"] dl > div').filter({ has: page.locator('dt', { hasText: presne(popis) }) }).locator('dd')
const riadok = (page: Page, predmet: string) => page.locator('[data-row]').filter({ has: page.locator('p', { hasText: presne(predmet) }) })
const sekcia = (page: Page, nazov: string) => page.getByRole('region', { name: nazov, exact: true })
const spat = (page: Page, kod: string) => konfigurator(page, kod).getByRole('button', { name: /^Späť/ })
const ulozene = (page: Page) => expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene')
const fab = (page: Page) => page.locator('[data-rz="fab"]')
const panel = (page: Page) => page.getByRole('dialog', { name: 'Asistent a kontrola' })

async function otvorVsetkySekcie(koren: Locator) {
  const zbalene = koren.locator('[data-sec] > h3 > button[aria-expanded="false"]')
  while ((await zbalene.count()) > 0) await zbalene.first().click()
}

async function zapis(pole: Locator, text: string) {
  await pole.click()
  await pole.fill(text)
  await pole.press('Tab')
}

/** Výsledok enginu nad rozpočtom z DB po operáciách (očakávané súčty – nič natvrdo). */
function poOperaciach(r: Rozpocet, operacie: (r: Rozpocet) => Operacia[]) {
  const v = aplikujDavku(r, operacie(r))
  if (!v.ok) throw new Error(v.chyba.dovod)
  return { rozpocet: v.rozpocet, vysledok: vypocitajZakazku(v.rozpocet) }
}

async function otvorModul(page: Page, zakazkaId: string, kod: string) {
  await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
  await expect(page).toHaveURL(/\/$/)
  await otvorStranku(page, adresaModulu(kod))
  await pripraveny(page, kod)
}

test.describe('moduly 2 – 18', () => {
  let zakazkaId = ''
  // štíhle testy nič neukladajú – jedna kópia vzoru na projekt
  test.beforeAll(async ({}, info) => {
    zakazkaId = await zalozZakazkuZoVzoru(`E2E Moduly ${info.project.name}`)
  })
  test.afterAll(async () => {
    if (zakazkaId) await archivujTestovaciuZakazku(zakazkaId)
  })

  for (const z of ZLATE.filter((m) => m.poradie >= 2)) {
    const katalog = MODULY.find((m) => m.kod === z.kod)!
    test(`${z.poradie} · ${katalog.nazov}: dlaždica, zlaté súčty, ${z.pocetPoloziek} položiek, Pre klienta`, async ({ page }) => {
      await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
      await expect(page).toHaveURL(/\/$/)
      await page.locator(`[data-rz="hub"] [data-tile="${katalog.cislo}"]`).click()
      await expect(page).toHaveURL(`/modul/${z.kod}`)
      await pripraveny(page, z.kod)
      // predvolený pohľad Konfigurátor: kroky = sekcie, nič nepreteká; mriežka je v pohľade Tabuľka
      await expect(konfigurator(page, z.kod)).toHaveAttribute('data-pohlad', 'konfigurator')
      await expect(page.getByRole('navigation', { name: 'Sekcie konfigurátora' }).getByRole('listitem').first()).toBeVisible()
      expect(await page.locator('[data-rz="ovl-scroll"]').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
      await otvorTabulku(page)
      await expect(page.getByRole('heading', { level: 1, name: katalog.nazov, exact: true })).toBeVisible()
      await expect(sucet(page, 'Náklad')).toHaveText(presne(eur(z.naklad)))
      await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(eur(z.predaj)))
      await expect(sucet(page, 'Zisk')).toHaveText(presne(eur(z.zisk)))

      const koren = konfigurator(page, z.kod)
      await expect(koren.locator('[data-sec]')).toHaveCount(Math.max(1, SEKCIE_EXCELU.get(z.kod) ?? 0))
      await otvorVsetkySekcie(koren)
      await expect(koren.locator('[data-row]')).toHaveCount(z.pocetPoloziek)
      await expect(page.locator('[data-rz="ovl"]')).not.toContainText('obsah vznikne podľa vzoru')
      // dlhé názvy a ceny na 4 desatinné miesta sa zalomia / zmestia – nič nepreteká do strany (ani pri 390 px)
      expect(await page.locator('[data-rz="ovl-scroll"]').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)

      // Pre klienta: objekt zo servera – predaj áno, nákup, prirážka ani zisk nie (R40)
      await page.getByRole('group', { name: 'Zobrazenie' }).getByRole('button', { name: 'Pre klienta' }).click()
      const nahlad = page.locator('[data-rz="nahlad-pre-klienta"]')
      await expect(nahlad).toBeVisible()
      await expect(nahlad).toContainText(obsahuje(eur(z.predaj)))
      await expect(nahlad).not.toContainText(/nákup|prirážka|zisk/i)
      if (z.naklad !== z.predaj) await expect(nahlad).not.toContainText(obsahuje(eur(z.naklad)))
      await expect(page.locator('[data-row]')).toHaveCount(0)
      expect(await page.locator('[data-rz="ovl-scroll"]').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    })
  }
})

test.describe('hlbšie testy pri 1440 px', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440, 'správanie nezávisí od šírky okna')

  let zakazkaId = ''
  test.beforeEach(async ({}, info) => {
    zakazkaId = await zalozZakazkuZoVzoru(`E2E Moduly ${info.project.name} ${info.title}`.slice(0, 200))
  })
  test.afterEach(async () => {
    if (zakazkaId) await zmazTestovaciuZakazku(zakazkaId)
  })

  test('Batérie a sanita: položka mimo súčtu → „započítať do súčtu“ zmení súčet, Späť ho vráti', async ({ page }) => {
    const kod = 'baterie-sanita-obklad-dlazba-radiatory'
    await otvorModul(page, zakazkaId, kod)
    // sekcie s upozornením sú otvorené (R51) – aj „Vaňa / Batéria“ s položkami mimo súčtu
    await expect(sekcia(page, 'Vaňa / Batéria').getByRole('button').first()).toHaveAttribute('aria-expanded', 'true')
    const mimo = page.locator('[data-row]').filter({ hasText: 'mimo súčtu' })
    await expect(mimo).toHaveCount(6)
    const vana = riadok(page, 'Vaňa')
    const id = (await vana.getAttribute('data-row'))!
    const po = poOperaciach(await rozpocetZakazky(zakazkaId), (r) => upravPolozku(r, kod, id, { zapocitana: true })).vysledok.moduly[kod]!

    await vana.getByRole('button', { name: 'započítať do súčtu' }).click()
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(eur(po.predaj.zaokruhlene)))
    await expect(sucet(page, 'Náklad')).toHaveText(presne(eur(po.naklad.zaokruhlene)))
    await expect(vana).not.toContainText('mimo súčtu')
    await expect(mimo).toHaveCount(5)

    await spat(page, kod).click()
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(eur('4780.38')))
    await expect(vana).toContainText('mimo súčtu')
    await expect(spat(page, kod)).toBeDisabled()

    // „Doplniť cenu“ (R52): focus do Nákup / MJ položky bez ceny
    const jolly = riadok(page, 'Ukončovacie profily jolly')
    const idJolly = await jolly.getAttribute('data-row')
    await jolly.getByRole('button', { name: 'Doplniť cenu' }).click()
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-k') ?? null)).toBe(`c:${idJolly}`)
  })

  test('Dvere: cenník − rabat v detaile, úprava množstva, uloženie po obnovení', async ({ page }) => {
    const kod = 'dvere'
    const predmet = 'Aktive Standard s prípravou na DTDL dvere do SDK priečky'
    await otvorModul(page, zakazkaId, kod)
    // modul bez upozornenia: otvorená prvá sekcia (R51)
    await expect(sekcia(page, 'Vstupné dvere bezpečnostné').getByRole('button').first()).toHaveAttribute('aria-expanded', 'true')
    await expect(sekcia(page, 'Bezobložkové stavebné púzdro').getByRole('button').first()).toHaveAttribute('aria-expanded', 'false')
    await sekcia(page, 'Bezobložkové stavebné púzdro').getByRole('button').first().click()
    const r = riadok(page, predmet)
    const id = (await r.getAttribute('data-row'))!
    await expect(r).toContainText(/cenník − rabat/)

    const rozpocet = await rozpocetZakazky(zakazkaId)
    const pred = vypocitajZakazku(rozpocet).moduly[kod]!.polozky[id]!
    await r.getByRole('button', { name: `Detail položky ${predmet}` }).click()
    const detail = r.locator('[data-detail]')
    await expect(detail.getByRole('button', { name: 'Cenník − rabat' })).toHaveAttribute('aria-pressed', 'true')
    await expect(detail.locator('[data-k^="x3:"]')).toHaveValue(fpr(pred.nakupMj))

    const poRabate = poOperaciach(rozpocet, (x) => zapisBunku(x, kod, `rb:${id}`, '10'))
    await zapis(detail.locator('[data-k^="rb:"]'), '10')
    await expect(r).toContainText(/cenník − rabat 10,0\s%/)
    await expect(detail.locator('[data-k^="x3:"]')).toHaveValue(fpr(poRabate.vysledok.moduly[kod]!.polozky[id]!.nakupMj))
    await expect(sucet(page, 'Náklad')).toHaveText(presne(eur(poRabate.vysledok.moduly[kod]!.naklad.zaokruhlene)))

    const poMnozstve = poOperaciach(poRabate.rozpocet, (x) => zapisBunku(x, kod, `q:${id}`, '2'))
    await zapis(r.locator('input[data-c="0"]'), '2')
    const predaj = presne(eur(poMnozstve.vysledok.moduly[kod]!.predaj.zaokruhlene))
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(predaj)
    const mnozstvo = await r.locator('input[data-c="0"]').inputValue()

    await ulozene(page)
    await page.reload()
    await pockajNaHydrataciu(page)
    await pripraveny(page, kod)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(predaj)
    await sekcia(page, 'Bezobložkové stavebné púzdro').getByRole('button').first().click()
    await expect(r.locator('input[data-c="0"]')).toHaveValue(mnozstvo)
    await expect(r).toContainText(/cenník − rabat 10,0\s%/)
  })

  test('Klimatizácie: kontrola pred odoslaním (Ponuka) otvorí modul na prvej položke bez množstva; doplnenie zníži počet', async ({ page }) => {
    const kod = 'klimatizacie'
    await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
    await otvorStranku(page, '/ponuka')
    await page.locator('[data-rz="brzdy-ponuky"]').getByRole('button', { name: /^Doplniť – Klimatizácie/ }).click()
    await expect(page).toHaveURL(`/modul/${kod}`)
    await pripraveny(page, kod)
    await expect(page.locator('[data-rz="ovl"] header')).toContainText('chýbajú množstvá')
    // Konfigurátor na prvom kroku, focus do Množstva prvej položky modulu (stepper)
    await expect(konfigurator(page, kod)).toHaveAttribute('data-pohlad', 'konfigurator')
    const prvaId = (await page.evaluate(() => document.querySelector('[data-rz="vyber"] [data-row]')?.getAttribute('data-row'))) ?? ''
    expect(prvaId).not.toBe('')
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-k') ?? null)).toBe(`q:${prvaId}`)
    await page.keyboard.type('2')
    await page.keyboard.press('Enter')
    await expect(page.locator(`[data-k="q:${prvaId}"]`)).toHaveValue(/^2/)
    await ulozene(page)

    // upozornenia asistenta: o jednu položku „bez množstva“ menej (36 → 35)
    await fab(page).click()
    await expect(panel(page)).toBeVisible()
    const bezMnozstva = panel(page).locator('li').filter({ hasText: 'bez množstva' })
    await expect(bezMnozstva).toHaveCount(35)
    await page.keyboard.press('Escape')
    // štítok stavu v hlavičke skočí na ďalšiu položku bez množstva (focus do Množstva)
    await page.locator('[data-rz="ovl"]').getByRole('button', { name: /^chýbajú množstvá/ }).click()
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-k')?.slice(0, 2) ?? null)).toBe('q:')
  })

  test('paleta Ctrl K: položka iného modulu otvorí jej modul na riadku; stav modulu nepretečie', async ({ page }) => {
    await otvorModul(page, zakazkaId, 'stavba-praca')
    // v Stavbe: detail riadku a zobrazenie Pre klienta
    await page.getByRole('button', { name: 'Detail položky Murovanie do hrúbky 50 mm' }).click()
    await expect(page.locator('[data-detail]')).toHaveCount(1)
    await page.keyboard.press('ControlOrMeta+k')
    // otvorený detail má aj výbery (väzba na výmeru, presun) s rolou combobox – pole palety podľa názvu
    await page.getByRole('combobox', { name: /^Hľadať konfigurátor/ }).fill('konferencny stolik')
    await expect(page.getByRole('option', { name: /Konferenčný stolík – Claris\s*Položka · Mobiliár/ })).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/modul/mobiliar')
    await pripraveny(page, 'mobiliar')
    await expect(polozkaVKonfiguratore(page, 'Konferenčný stolík – Claris')).toBeInViewport()
    await expect(page.locator('[data-detail]')).toHaveCount(0)
    // späť do Stavby: predvolený stav (sekcie s upozornením), bez detailu
    await page.keyboard.press('ControlOrMeta+k')
    // Konfigurátor Mobiliáru má výber dodávateľa (rola combobox) – pole palety podľa názvu
    await page.getByRole('combobox', { name: /^Hľadať konfigurátor/ }).fill('stavba')
    await expect(page.getByRole('dialog', { name: 'Hľadať' }).getByRole('option', { selected: true })).toContainText(/Stavba – práca\s*Konfigurátor/)
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/modul/stavba-praca')
    await pripraveny(page, 'stavba-praca')
    await expect(page.locator('[data-detail]')).toHaveCount(0)
    await otvorTabulku(page)
    await expect(sekcia(page, 'Práce búracie').getByRole('button').first()).toHaveAttribute('aria-expanded', 'false')
    await expect(sekcia(page, 'Práce murárske').getByRole('button').first()).toHaveAttribute('aria-expanded', 'true')
  })

  test('asistent v module Svietidlá: počet, cieľový príkaz → Prijať → Späť; AI návrh položky (mock)', async ({ page }) => {
    const kod = 'svietidla'
    await otvorModul(page, zakazkaId, kod)
    // počet na tlačidle = upozornenia + súvislosti modulu + návrhy (súvislosti pre moduly 2 – 18 pribúdajú v lib/ai)
    await expect(fab(page)).toContainText(/Asistent a kontrola\s*\d+/)
    // akcia palety nesie názov modulu
    await page.keyboard.press('ControlOrMeta+k')
    await page.getByRole('combobox').fill('asistent')
    await expect(page.getByRole('option', { name: /Asistent a kontrola\s*Akcia · Svietidlá/ })).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(panel(page)).toBeVisible()
    await expect(panel(page).getByRole('heading', { name: 'Návrhy cien pre položky bez ceny (2)' })).toBeVisible()
    await expect(panel(page).getByRole('heading', { name: 'Upozornenia (2)' })).toBeVisible()
    await expect(panel(page).getByRole('button', { name: /^LED pás kúpeľňa/ })).toContainText('bez ceny · Svietidlá')

    const prikaz = panel(page).getByRole('textbox', { name: 'Príkaz' })
    const vysledok = panel(page).locator('[data-rz="cmd-res"]')
    await prikaz.fill('zaokrúhli predaj na 1 000 €')
    await prikaz.press('Enter')
    await expect(vysledok).toContainText(volne('predaj 983,61 € → 1 000,00 €'), { timeout: 20_000 })
    await vysledok.getByRole('button', { name: 'Prijať' }).click()
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(eur('1000.00')))
    await ulozene(page)
    await page.keyboard.press('Escape')
    await expect(fab(page)).toBeFocused()
    await page.keyboard.press('ControlOrMeta+z')
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(eur('983.61')))

    // AI (nahraná odpoveď e2e/ai-mock.json) navrhne položku do sekcie Svietidlá
    await fab(page).click()
    await prikaz.fill('pridaj montáž LED pásu')
    await prikaz.press('Enter')
    await expect(vysledok).toContainText(volne('pridať Montáž LED pásu · Svietidlá'), { timeout: 20_000 })
    await vysledok.getByRole('button', { name: 'Prijať' }).click()
    await expect(riadok(page, 'Montáž LED pásu')).toBeVisible()
    await expect(sekcia(page, 'Svietidlá')).toContainText(/12\spoložiek/)
  })
})

test.describe('Len na čítanie v module mimo Stavby', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })
  test.skip(({ viewport }) => viewport?.width !== 1440, 'správanie nezávisí od šírky okna')

  test('Batérie a sanita: žiadne editovateľné polia ani akcie na zápis', async ({ page }) => {
    const kod = 'baterie-sanita-obklad-dlazba-radiatory'
    await otvorStranku(page, adresaModulu(kod))
    await pripraveny(page, kod)
    await expect(page.getByRole('status').filter({ hasText: 'Máte prístup iba na čítanie' })).toBeVisible()
    const koren = konfigurator(page, kod)
    await otvorVsetkySekcie(koren)
    const editovatelne = await koren
      .locator('input, textarea')
      .evaluateAll((polia) =>
        polia
          .filter((el) => !(el as HTMLInputElement).readOnly && !(el as HTMLInputElement).disabled)
          .map((el) => el.getAttribute('data-k') ?? el.getAttribute('type') ?? el.tagName),
      )
    expect(editovatelne).toEqual([])
    await expect(koren.getByRole('button', { name: /^(Doplniť cenu|Pridať položku|započítať do súčtu|Pridať poznámku|Pridať splátku)$/ })).toHaveCount(0)
    await expect(koren.locator('[data-row]').filter({ hasText: 'mimo súčtu' })).toHaveCount(6)
    await expect(spat(page, kod)).toBeDisabled()
  })
})
