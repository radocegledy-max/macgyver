import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { zalozZakazkuZImportuDb } from '../lib/data/jadro/zakazky.ts'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { importujExcel } from '../lib/import/importer.ts'
import { eur } from '../lib/kalkulacia/format.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { normalizujText } from '../lib/testy/strazca.ts'
import { zalozZakazkuZoVzoru, zmazTestovaciuZakazku } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { adresaModulu } from './priprava/modul'
import { rozpocetZakazky } from './priprava/plan'
import { STAV_PRIHLASENIA } from './priprava/stav'

// Súhra troch častí fázy 2 (ANALYZA R53, R54, R57, R58) – každá je otestovaná zvlášť (sekcie.spec, detail-riadku.spec,
// klient-udaje.spec), tu spolu: nová sekcia → nová položka → údaje a väzba v detaile → presun → odstránenie sekcie
// s naviazanou položkou → Späť krok po kroku až na začiatok (aj v DB); úprava údajov → Pre klienta a PDF; zákazka bez
// výmer → pridať výmeru aj odvodenú s rezervou → naviazať; Len na čítanie naprieč modulmi; paleta Ctrl K pri otvorenom
// detaile; asistent (duchový riadok, počet na tlačidle) po presune a odstránení položky aj sekcie. Každý test má
// vlastnú zákazku, ktorú po sebe zmaže.

const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)
/** text hlavičky sekcie – medzi časťami (span) medzera v texte nie je */
const volne = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]+/g, `${NB}*`))
const SERVER = { timeout: 20_000 }

const chyby: string[] = []
const zakazky: string[] = []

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

test.afterEach(async ({ page }) => {
  // dobehnú požiadavky na server, potom sa zákazky zmažú (ich ceny nesmú prejsť do „histórie zákaziek“)
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.close()
  for (const id of zakazky.splice(0)) await zmazTestovaciuZakazku(id)
  expect(chyby, 'chyby a porušenia CSP v konzole prehliadača').toEqual([])
})

const PODLAHA = 'podlaha'
const SANITA = 'baterie-sanita-obklad-dlazba-radiatory'
const LAMINAT = 'Podlaha laminátová HOME Classic, klik sys.'

const konfigurator = (page: Page, kod: string) => page.locator(`[data-rz="konfigurator"][data-modul="${kod}"]`)
const pripraveny = (page: Page, kod: string) => expect(page.locator(`[data-rz="konfigurator"][data-modul="${kod}"][data-pripravene]`)).toBeVisible()
const sekcia = (page: Page, nazov: string) => page.getByRole('region', { name: nazov, exact: true })
const hlavicka = (s: Locator) => s.locator(':scope > h3 > button')
const riadok = (page: Page, predmet: string) => page.locator('[data-row]').filter({ has: page.locator('p', { hasText: presne(predmet) }) })
const detail = (r: Locator) => r.locator('[data-detail]')
// textové pole údaja; pole s návrhmi z číselníka (Miestnosť) má rolu combobox
const pole = (r: Locator, popis: string) =>
  detail(r).getByRole('textbox', { name: popis, exact: true }).or(detail(r).getByRole('combobox', { name: popis, exact: true }))
const vazba = (r: Locator) => detail(r).getByRole('combobox', { name: 'Väzba na výmeru' })
const ciel = (r: Locator) => detail(r).getByRole('combobox', { name: 'Presunúť do sekcie' })
const sucet = (page: Page, popis: string) =>
  page.locator('[data-rz="ovl"] dl > div').filter({ has: page.locator('dt', { hasText: presne(popis) }) }).locator('dd')
const spat = (page: Page, kod: string) => konfigurator(page, kod).getByRole('button', { name: /^Späť/ })
const ulozene = (page: Page) => expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene')
const pas = (page: Page, kod: string) => konfigurator(page, kod).getByRole('heading', { name: 'Výmery bytu' })
const pretecenie = (page: Page) => page.locator('[data-rz="ovl-scroll"]').evaluate((el) => el.scrollWidth - el.clientWidth)
const fab = (page: Page) => page.locator('[data-rz="fab"]')
const panel = (page: Page) => page.getByRole('dialog', { name: 'Asistent a kontrola' })

async function otvorModul(page: Page, zakazkaId: string, kod: string) {
  await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
  await expect(page).toHaveURL(/\/$/)
  await otvorStranku(page, adresaModulu(kod))
  await pripraveny(page, kod)
}

async function otvorDetail(page: Page, predmet: string): Promise<Locator> {
  const r = riadok(page, predmet)
  await r.getByRole('button', { name: `Detail položky ${predmet}` }).click()
  await expect(detail(r)).toBeVisible()
  return r
}

async function zapis(p: Locator, text: string) {
  await p.click()
  await p.fill(text)
  await p.press('Tab')
}

/** Riadky panela, ktoré žiadajú pozornosť (ako asistent-moduly.spec: upozornenia, súvislosti „!“, výsledok príkazu). */
async function pocetVPaneli(page: Page): Promise<number> {
  const upozornenia = await panel(page).locator('section[aria-labelledby="rz-a4"] li').count()
  const suvislosti = await panel(page).locator('li[data-pravidlo][data-ok="false"]').count()
  const prikazy = await panel(page).locator('[data-rz="cmd-res"]').count()
  return upozornenia + suvislosti + prikazy
}

/** Číslo na tlačidle asistenta = počet riadkov v paneli (panel sa otvorí a zavrie). */
async function overPocet(page: Page, ocakavany: number) {
  await expect(fab(page).getByRole('img')).toHaveText(String(ocakavany), SERVER)
  await fab(page).click()
  await expect(panel(page)).toBeVisible()
  await expect(panel(page).getByRole('heading', { name: /^Upozornenia \(\d+\)$/ })).toBeVisible()
  expect(await pocetVPaneli(page)).toBe(ocakavany)
  await page.keyboard.press('Escape')
  await expect(panel(page)).toHaveCount(0)
}

/** Text PDF modulu cez `pdftotext -raw` (riadky bunky idú za sebou). */
async function textPdf(page: Page, kod: string): Promise<string> {
  const odpoved = await page.request.get(`/api/export/pdf?modul=${kod}`)
  expect(odpoved.status()).toBe(200)
  const priecinok = mkdtempSync(join(tmpdir(), 'rozpocet-e2e-suhra-'))
  try {
    const subor = join(priecinok, 'ponuka.pdf')
    writeFileSync(subor, await odpoved.body())
    return normalizujText(execFileSync('pdftotext', ['-raw', '-enc', 'UTF-8', subor, '-'], { encoding: 'utf8' }))
  } finally {
    rmSync(priecinok, { recursive: true, force: true })
  }
}

/** Zákazka z importu Excelu – bez výmer (vzorová zákazka ich má z dizajnu, import nie). */
async function zalozZakazkuZImportu(nazov: string): Promise<string> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
  try {
    const vysledok = await importujExcel(new Uint8Array(readFileSync('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx')))
    return (await databaza.transaction((tx) => zalozZakazkuZImportuDb(tx, vysledok, { nazov }, null))).zakazkaId
  } finally {
    await databaza.$client.end()
  }
}

test.describe('súhra sekcií, detailu a väzieb', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440 && viewport?.width !== 390, 'pri 1024 px rovnaké správanie ako pri 1440 px')

  test('nová sekcia → položka → údaje a väzba → presun → odstránenie sekcie s naviazanou položkou → Späť až na začiatok', async ({ page }, info) => {
    const zakazkaId = await zalozZakazkuZoVzoru(`E2E Súhra ${info.project.name}`)
    zakazky.push(zakazkaId)
    const povodny = (await rozpocetZakazky(zakazkaId)).moduly.find((m) => m.kod === PODLAHA)!
    await otvorModul(page, zakazkaId, PODLAHA)
    const predaj0 = await sucet(page, 'Predaj bez DPH').textContent()
    const material = sekcia(page, 'Materiál')
    await expect(material.locator('[data-row]')).toHaveCount(4)
    await expect(pas(page, PODLAHA)).toHaveCount(0)

    // 1. nová sekcia „Lišty“ (pridanie + premenovanie = 2 kroky Späť)
    await konfigurator(page, PODLAHA).getByRole('button', { name: 'Pridať sekciu' }).click()
    await page.getByRole('textbox', { name: 'Názov sekcie' }).fill('Lišty')
    await page.getByRole('textbox', { name: 'Názov sekcie' }).press('Enter')
    const listy = sekcia(page, 'Lišty')
    await expect(hlavicka(listy)).toContainText(volne('02 Lišty 0 položiek'))
    await expect(spat(page, PODLAHA)).toContainText('2')

    // 2. nová položka v nej (názov, MJ) a nákup
    await listy.getByRole('button', { name: 'Pridať položku' }).click()
    await expect(listy.locator('[data-k^="pr:"]')).toBeFocused()
    await page.keyboard.type('Soklík dubový')
    await page.keyboard.press('Tab')
    await page.keyboard.type('bm')
    await page.keyboard.press('Tab')
    const r = riadok(page, 'Soklík dubový')
    const id = (await r.getAttribute('data-row')) as string
    const nakup = page.locator(`[data-k="c:${id}"]:visible`).first()
    await zapis(nakup, '4,5')
    await expect(detail(r)).toBeVisible()

    // 3. údaje v detaile → tichý riadok pod názvom
    await zapis(pole(r, 'Výrobca'), 'EGGER')
    await zapis(pole(r, 'Miestnosť'), '1.02, 1.03')
    await expect(r.locator('[data-udaje="kratke"]')).toHaveText('Miestnosť 1.02, 1.03 · Výrobca EGGER')

    // 4. väzba na výmeru: pás výmer, množstvo = výmera, nesúlad MJ (bm × m²)
    await vazba(r).selectOption('podlaha_laminat')
    await expect(pas(page, PODLAHA)).toBeVisible()
    await expect(r.locator('input[data-c="0"]')).toHaveValue('30,24')
    await expect(r).toContainText('↔ Podlaha – laminát')
    await expect(detail(r).getByRole('status').filter({ hasText: 'MJ nesedí' })).toHaveText('MJ nesedí: položka „bm“, výmera „m²“.')
    // spolu = 30,24 × 4,50 × (1 + 20 % prirážky modulu) = 163,296
    await expect(r).toContainText(eur('163.30'))

    // 5. presun do „01 Materiál“: položka na konci Materiálu, detail ostane otvorený, Lišty prázdne
    await ciel(r).selectOption({ label: '01 Materiál' })
    await detail(r).getByRole('button', { name: 'Presunúť', exact: true }).click()
    await expect(material.locator('[data-row]')).toHaveCount(5)
    await expect(material.locator('[data-row]').last()).toContainText('Soklík dubový')
    await expect(detail(material.locator('[data-row]').last())).toBeVisible()
    await expect(hlavicka(listy)).toContainText(volne('0 položiek'))
    await expect(r).toContainText('↔ Podlaha – laminát')
    expect(await pretecenie(page)).toBeLessThanOrEqual(0)

    // 6. odstránenie sekcie Materiál s naviazanou položkou: potvrdenie, jedna dávka; pás výmer zmizne s väzbou
    await material.locator('[data-rz="akcie-sekcie"]').click()
    await page.getByRole('menuitem', { name: 'Odstrániť sekciu' }).click()
    await expect(page.getByRole('alertdialog')).toContainText('Odstrániť sekciu „Materiál“ a jej 5 položiek?')
    await page.getByRole('alertdialog').getByRole('button', { name: 'Odstrániť sekciu' }).click()
    await expect(material).toHaveCount(0)
    await expect(r).toHaveCount(0)
    await expect(pas(page, PODLAHA)).toHaveCount(0)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(eur('0.00')))
    await expect(konfigurator(page, PODLAHA).locator('[data-sec]')).toHaveCount(1)
    await ulozene(page)

    // Späť krok po kroku
    const spatKrok = async () => {
      await spat(page, PODLAHA).click()
    }
    await spatKrok() // odstránenie sekcie
    await expect(material.locator('[data-row]')).toHaveCount(5)
    await expect(material.locator('[data-row]').last()).toContainText('Soklík dubový')
    await expect(pas(page, PODLAHA)).toBeVisible()
    await spatKrok() // presun
    await expect(listy.locator('[data-row]')).toHaveCount(1)
    await expect(material.locator('[data-row]')).toHaveCount(4)
    await expect(r).toContainText('↔ Podlaha – laminát')
    await spatKrok() // väzba
    await expect(pas(page, PODLAHA)).toHaveCount(0)
    await expect(r).not.toContainText('↔')
    await spatKrok() // miestnosť
    await expect(r.locator('[data-udaje="kratke"]')).toHaveText('Výrobca EGGER')
    await spatKrok() // výrobca
    await expect(r.locator('[data-udaje]')).toHaveCount(0)
    // ostatné kroky (nákup, MJ, názov, pridanie položky, premenovanie, pridanie sekcie) až po prázdnu históriu
    for (let i = 0; i < 10 && (await spat(page, PODLAHA).isEnabled()); i++) await spatKrok()
    await expect(spat(page, PODLAHA)).toBeDisabled()
    await expect(listy).toHaveCount(0)
    await expect(sekcia(page, 'Nová sekcia')).toHaveCount(0)
    await expect(konfigurator(page, PODLAHA).locator('[data-sec]')).toHaveCount(1)
    await expect(material.locator('[data-row]')).toHaveCount(4)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(predaj0!)
    await ulozene(page)
    // v DB je modul rovnaký ako na začiatku (sekcie, položky, poradie, údaje)
    const poSpat = (await rozpocetZakazky(zakazkaId)).moduly.find((m) => m.kod === PODLAHA)!
    expect(poSpat).toEqual(povodny)
  })

  test('úprava údajov v detaile: Pre klienta a PDF ukážu nové hodnoty, dodávateľa ani internú poznámku nie', async ({ page }, info) => {
    const zakazkaId = await zalozZakazkuZoVzoru(`E2E Súhra klient ${info.project.name}`)
    zakazky.push(zakazkaId)
    await otvorModul(page, zakazkaId, SANITA)
    const r = await otvorDetail(page, 'Dlažba')
    await zapis(pole(r, 'Výrobca'), 'Marazzi Grande')
    await zapis(pole(r, 'Kód produktu'), 'MZ-60120-E2E')
    await zapis(detail(r).getByRole('textbox', { name: 'Dodávateľ', exact: true }), 'Dodávateľ E2E Súhra')
    await zapis(detail(r).getByRole('textbox', { name: 'Poznámka', exact: true }), 'Interná poznámka E2E Súhra')
    await zapis(detail(r).getByRole('textbox', { name: 'Výkres', exact: true }), 'E2E-07')
    await expect(r.locator('[data-udaje="kratke"]')).toContainText('Výrobca Marazzi Grande')
    await ulozene(page)

    await page.getByRole('group', { name: 'Zobrazenie' }).getByRole('button', { name: 'Pre klienta' }).click()
    const nahlad = page.locator('[data-rz="nahlad-pre-klienta"]')
    await expect(nahlad).toBeVisible()
    await expect(nahlad).not.toHaveAttribute('aria-busy', 'true')
    const text = normalizujText(await nahlad.innerText())
    expect(text).toContain('Výrobca Marazzi Grande')
    expect(text).toContain('Kód produktu MZ-60120-E2E')
    expect(text).not.toContain('Dodávateľ E2E Súhra')
    expect(text).not.toContain('Interná poznámka E2E Súhra')
    // výkres je v PDF, v náhľade na obrazovke nie (dizajn ho nemá)
    expect(text).not.toContain('E2E-07')
    expect(await pretecenie(page)).toBeLessThanOrEqual(0)

    if (info.project.name === 'desk-1440') {
      const pdf = await textPdf(page, SANITA)
      expect(pdf).toContain('Výrobca Marazzi Grande')
      expect(pdf).toContain('Kód produktu MZ-60120-E2E')
      expect(pdf).toContain('Výkres E2E-07')
      expect(pdf).not.toContain('Dodávateľ E2E Súhra')
      expect(pdf).not.toContain('Interná poznámka E2E Súhra')
    }

    // Späť v internom zobrazení vráti údaje aj v náhľade
    await page.getByRole('group', { name: 'Zobrazenie' }).getByRole('button', { name: 'Tabuľka' }).click()
    for (let i = 0; i < 5; i++) await spat(page, SANITA).click()
    await expect(spat(page, SANITA)).toBeDisabled()
    await ulozene(page)
    await page.getByRole('group', { name: 'Zobrazenie' }).getByRole('button', { name: 'Pre klienta' }).click()
    await expect(nahlad).not.toHaveAttribute('aria-busy', 'true')
    await expect(nahlad).toContainText('Výrobca RAKO')
    await expect(nahlad).not.toContainText('Marazzi')
  })

  test('zákazka bez výmer: veta s odkazom → pridať výmeru a odvodenú s rezervou 10 % → naviazať a zmeniť výmeru', async ({ page }, info) => {
    const zakazkaId = await zalozZakazkuZImportu(`E2E Súhra bez výmer ${info.project.name}`)
    zakazky.push(zakazkaId)
    await otvorModul(page, zakazkaId, PODLAHA)
    let r = await otvorDetail(page, LAMINAT)
    await expect(vazba(r)).toHaveCount(0)
    await expect(detail(r)).toContainText('Zákazka zatiaľ nemá žiadne výmery. Pridáte ich na stránke Výmery zákazky.')
    await detail(r).getByRole('link', { name: 'Výmery zákazky' }).click()
    await expect(page).toHaveURL(/\/vymery\?z=podlaha&polozka=/)
    await pockajNaHydrataciu(page)

    // zadaná výmera a odvodená s rezervou (čip vloží kód, „× 1,1“); z položky je formulár už otvorený
    let formular = page.locator('[data-rz="nova-vymera"]')
    await formular.getByLabel('Názov').fill('Podlaha obývačka')
    await formular.getByLabel('Hodnota (môže ostať prázdna)').fill('25,5')
    await formular.getByRole('button', { name: 'Pridať výmeru' }).click()
    await expect(page.getByRole('region', { name: 'Podlaha obývačka', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Pridať výmeru' }).click()
    formular = page.locator('[data-rz="nova-vymera"]')
    await formular.getByLabel('Názov').fill('Podlaha s rezervou')
    await formular.getByRole('button', { name: 'Odvodená' }).click()
    await formular.getByRole('button', { name: /^Podlaha obývačka/ }).click()
    const vyrazVymery = formular.getByLabel('Výraz', { exact: true })
    await vyrazVymery.press('End')
    await vyrazVymery.pressSequentially(' × 1,1')
    await formular.getByRole('button', { name: 'Pridať výmeru' }).click()
    await expect(page.getByRole('region', { name: 'Podlaha s rezervou', exact: true })).toContainText(/28,05/)
    await ulozene(page)

    // späť do Podlahy: výber má obe výmery s hodnotou
    await otvorStranku(page, adresaModulu(PODLAHA))
    await pripraveny(page, PODLAHA)
    r = await otvorDetail(page, LAMINAT)
    await expect(vazba(r).locator('option')).toHaveText(['Bez väzby', presne('Podlaha obývačka · 25,50 m²'), presne('Podlaha s rezervou · 28,05 m²')])
    await vazba(r).selectOption({ label: 'Podlaha s rezervou · 28,05 m²' })
    await expect(r.locator('input[data-c="0"]')).toHaveValue('28,05')
    await expect(pas(page, PODLAHA)).toBeVisible()
    await expect(detail(r)).toContainText('Množstvo je naviazané na výmeru „Podlaha s rezervou“.')
    await ulozene(page)

    // zmena zadanej výmery prepočíta naviazané množstvo cez odvodenú (rezerva ostáva 10 %)
    await otvorStranku(page, '/vymery')
    await pockajNaHydrataciu(page)
    const hodnota = page.getByRole('region', { name: 'Podlaha obývačka', exact: true }).locator('input[data-k^="v:"]')
    await zapis(hodnota, '30')
    await ulozene(page)
    await otvorStranku(page, adresaModulu(PODLAHA))
    await pripraveny(page, PODLAHA)
    await expect(riadok(page, LAMINAT).locator('input[data-c="0"]')).toHaveValue('33,00')
    const db = (await rozpocetZakazky(zakazkaId)).moduly.find((m) => m.kod === PODLAHA)!.polozky.find((p) => p.predmet === LAMINAT)!
    expect(db.vazba).toBe('podlaha_s_rezervou')
    expect(db.vazbaPrerusena).toBe(false)
  })
})

test.describe('súhra pri 1440 px', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440, 'správanie nezávisí od šírky okna')

  test('paleta Ctrl K pri otvorenom detaile: hľadá, skočí na položku; Esc zavrie paletu, ďalší detail', async ({ page }) => {
    const zakazkaId = await zalozZakazkuZoVzoru('E2E Súhra paleta')
    zakazky.push(zakazkaId)
    await otvorModul(page, zakazkaId, SANITA)
    const r = await otvorDetail(page, 'Silikón')
    await ciel(r).focus()
    await page.keyboard.press('ControlOrMeta+k')
    const hladat = page.getByRole('combobox', { name: /^Hľadať konfigurátor/ })
    await expect(hladat).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(hladat).toHaveCount(0)
    await expect(detail(r)).toBeVisible()
    await expect(ciel(r)).toBeFocused()
    // Esc s focusom v detaile: detail sa zavrie a focus sa vráti na ⋯ riadku (nie na <body>)
    await page.keyboard.press('Escape')
    await expect(detail(r)).toHaveCount(0)
    await expect(r.getByRole('button', { name: 'Detail položky Silikón' })).toBeFocused()

    // skok paletou na položku inej sekcie (zbalenej) pri otvorenom detaile
    await otvorDetail(page, 'Silikón')
    await page.keyboard.press('ControlOrMeta+k')
    await hladat.fill('Závesné WC')
    const moznost = page.getByRole('option').filter({ hasText: /Závesné WC/ }).first()
    await expect(moznost).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(hladat).toHaveCount(0)
    const wc = riadok(page, 'Závesné WC')
    await expect(wc).toBeInViewport()
    await expect(hlavicka(sekcia(page, 'WC'))).toHaveAttribute('aria-expanded', 'true')
    // „Pridať sekciu“ z palety
    await page.keyboard.press('ControlOrMeta+k')
    await hladat.fill('Pridať sekciu')
    await page.getByRole('option', { name: /Pridať sekciu/ }).click()
    await expect(page.getByRole('textbox', { name: 'Názov sekcie' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(sekcia(page, 'Nová sekcia')).toHaveCount(1)
    await spat(page, SANITA).click()
    await expect(sekcia(page, 'Nová sekcia')).toHaveCount(0)
  })

  test('oznámenia pre čítačky: jeden živý riadok pre sekcie aj položky, rovnaká akcia sa oznámi znova; zmiznutá cieľová sekcia sa neponúka', async ({ page }) => {
    const zakazkaId = await zalozZakazkuZoVzoru('E2E Súhra oznámenia')
    zakazky.push(zakazkaId)
    await otvorModul(page, zakazkaId, PODLAHA)
    const k = konfigurator(page, PODLAHA)
    // počet oznámení (každé nastavenie textu živého riadku)
    await k.evaluate((koren) => {
      const w = window as unknown as { oznamy: string[] }
      w.oznamy = []
      new MutationObserver(() => {
        for (const el of koren.querySelectorAll('[role="status"].sr-only')) {
          const t = el.textContent ?? ''
          if (t && el.getAttribute('data-posledne') !== t) w.oznamy.push(t)
          el.setAttribute('data-posledne', t)
        }
      }).observe(koren, { subtree: true, childList: true, characterData: true })
    })
    const oznamy = () => page.evaluate(() => (window as unknown as { oznamy: string[] }).oznamy)
    for (let i = 0; i < 2; i++) {
      await k.getByRole('button', { name: 'Pridať sekciu' }).click()
      await expect(page.getByRole('textbox', { name: 'Názov sekcie' })).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('textbox', { name: 'Názov sekcie' })).toHaveCount(0)
      await expect.poll(oznamy).toHaveLength(i + 1)
    }
    expect(await oznamy()).toEqual(['Pridaná sekcia „Nová sekcia“.', 'Pridaná sekcia „Nová sekcia“.'])
    await expect(k.locator('[role="status"].sr-only')).toHaveCount(1)

    // cieľ presunu „03 Nová sekcia“ vybraný, potom sekcia zmizne (odstránenie) → výber aj tlačidlo sa vrátia
    const r = await otvorDetail(page, LAMINAT)
    await ciel(r).selectOption({ label: '03 Nová sekcia' })
    await expect(detail(r).getByRole('button', { name: 'Presunúť', exact: true })).toBeEnabled()
    const tretia = k.locator('section[data-sec]').nth(2)
    await tretia.locator('[data-rz="akcie-sekcie"]').click()
    await page.getByRole('menuitem', { name: 'Odstrániť sekciu' }).click()
    await expect(k.locator('section[data-sec]')).toHaveCount(2)
    await expect(ciel(r)).toHaveValue('')
    await expect(detail(r).getByRole('button', { name: 'Presunúť', exact: true })).toBeDisabled()
    await expect.poll(oznamy).toHaveLength(3)
    expect((await oznamy())[2]).toBe('Sekcia „Nová sekcia“ je odstránená. Späť ju vráti.')

    // odstránenie položky ide do toho istého riadku
    await detail(r).getByRole('button', { name: 'Odstrániť položku' }).click()
    await expect.poll(oznamy).toHaveLength(4)
    expect((await oznamy())[3]).toBe(`Položka „${LAMINAT}“ je odstránená.`)
    await expect(k.locator('[role="status"].sr-only')).toHaveCount(1)
    for (let i = 0; i < 4; i++) await spat(page, PODLAHA).click()
    await expect(spat(page, PODLAHA)).toBeDisabled()
    await ulozene(page)
  })

  test('asistent: duchový riadok ide s položkou pri presune, Prijať funguje; počet na tlačidle = panel po presune, odstránení položky aj sekcie', async ({ page }) => {
    test.skip(process.env.E2E_AI === 'bez', 'beží s mockom AI')
    const zakazkaId = await zalozZakazkuZoVzoru('E2E Súhra asistent')
    zakazky.push(zakazkaId)
    const KOD = 'stavba-praca'
    const predmet = 'Osadenie interiérových dverí'
    await otvorModul(page, zakazkaId, KOD)
    await fab(page).click()
    const navrh = panel(page).locator('li[data-navrh-ceny]').filter({ has: page.locator('p', { hasText: presne(predmet) }) })
    await expect(navrh).toHaveAttribute('data-stav', 'navrh', SERVER)
    await page.keyboard.press('Escape')
    const r = riadok(page, predmet)
    await expect(r.locator('[data-ghost]')).toBeVisible()
    const pocet0 = Number(await fab(page).getByRole('img').textContent())
    await overPocet(page, pocet0)

    // presun do sekcie „Práce búracie“: duchový riadok ide s položkou, počet sa nemení
    await otvorDetail(page, predmet)
    await ciel(r).selectOption({ label: '01 Práce búracie' })
    await expect(ciel(r).locator('option')).toContainText(['Vyberte sekciu', '01 Práce búracie', '02 Práce murárske', '04 Montáž podláh'])
    await detail(r).getByRole('button', { name: 'Presunúť', exact: true }).click()
    const buracie = sekcia(page, 'Práce búracie')
    await expect(buracie.locator('[data-row]').last()).toContainText(predmet)
    await expect(r.locator('[data-ghost]')).toBeVisible()
    await page.keyboard.press('Escape')
    await overPocet(page, pocet0)
    // Prijať v duchovom riadku na novom mieste: cena podľa návrhu, počet o 1 menej
    const pred = await sucet(page, 'Predaj bez DPH').textContent()
    await r.locator('[data-ghost]').getByRole('button', { name: 'Prijať' }).click()
    await expect(r.locator('[data-ghost]')).toHaveCount(0)
    await expect(sucet(page, 'Predaj bez DPH')).not.toHaveText(pred!)
    await ulozene(page)
    const db = (await rozpocetZakazky(zakazkaId)).moduly.find((m) => m.kod === KOD)!
    const p = db.polozky.find((x) => x.predmet === predmet)!
    expect(p.nakupMj).not.toBeNull()
    expect(db.sekcie.find((s) => s.id === p.sekciaId)?.nazov).toBe('Práce búracie')
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(eur(vypocitajZakazku(await rozpocetZakazky(zakazkaId)).moduly[KOD]!.predaj.zaokruhlene)))
    await overPocet(page, pocet0 - 1)

    // odstránenie položky bez ceny (Montáž kovania): počet o 1 menej
    await otvorDetail(page, 'Montáž kovania')
    await detail(riadok(page, 'Montáž kovania')).getByRole('button', { name: 'Odstrániť položku' }).click()
    await overPocet(page, pocet0 - 2)

    // odstránenie sekcie „Montáž dverí“ (zvyšná položka bez ceny): počet o 1 menej; Späť ju vráti
    const dvere = sekcia(page, 'Montáž dverí')
    if ((await hlavicka(dvere).getAttribute('aria-expanded')) !== 'true') await hlavicka(dvere).click()
    await dvere.locator('[data-rz="akcie-sekcie"]').click()
    await page.getByRole('menuitem', { name: 'Odstrániť sekciu' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Odstrániť sekciu' }).click()
    await expect(dvere).toHaveCount(0)
    await overPocet(page, pocet0 - 3)
    await spat(page, KOD).click()
    await expect(dvere).toHaveCount(1)
    await overPocet(page, pocet0 - 2)
    await ulozene(page)
  })
})

test.describe('Len na čítanie naprieč novými prvkami', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })
  test.skip(({ viewport }) => viewport?.width !== 1440 && viewport?.width !== 390, 'pri 1024 px rovnaké ako pri 1440 px')

  for (const kod of [PODLAHA, SANITA, 'svietidla', 'stavba-praca']) {
    test(`${kod}: žiadne akcie sekcií ani detailu, všetky polia iba na čítanie, paleta bez akcií na zápis`, async ({ page }) => {
      await otvorStranku(page, adresaModulu(kod))
      await pripraveny(page, kod)
      const k = konfigurator(page, kod)
      const zbalene = k.locator('[data-sec] > h3 > button[aria-expanded="false"]')
      while ((await zbalene.count()) > 0) await zbalene.first().click()
      await expect(k.getByRole('button', { name: /^(Pridať sekciu|Pridať položku|Odstrániť položku|Presunúť|Premenovať sekciu|Odstrániť sekciu)$/ })).toHaveCount(0)
      await expect(k.locator('[data-rz="akcie-sekcie"], [data-rz="pridat-sekciu"], [data-rz="pridat-polozku"]')).toHaveCount(0)
      // detail riadku s najviac údajmi: polia iba na čítanie, bez výberov a akcií
      const tlacidla = k.locator('[data-row] > div > button[aria-expanded]')
      const n = Math.min(await tlacidla.count(), 3)
      for (let i = 0; i < n; i++) {
        await tlacidla.nth(i).click()
        const d = k.locator('[data-detail]')
        await expect(d).toBeVisible()
        await expect(d.getByRole('combobox')).toHaveCount(0)
        await expect(d.getByRole('button', { name: /^(Odstrániť položku|Presunúť)$/ })).toHaveCount(0)
      }
      const editovatelne = await k
        .locator('input, textarea, select')
        .evaluateAll((polia) => polia.filter((el) => !(el as HTMLInputElement).readOnly && !(el as HTMLInputElement).disabled && (el as HTMLInputElement).type !== 'hidden').map((el) => el.getAttribute('data-k') ?? el.outerHTML.slice(0, 80)))
      expect(editovatelne).toEqual([])
      // paleta: iba prepnutie zobrazenia, žiadne „Pridať …“
      await page.keyboard.press('ControlOrMeta+k')
      await page.getByRole('combobox', { name: /^Hľadať konfigurátor/ }).fill('Pridať')
      await expect(page.getByRole('option', { name: /Pridať (sekciu|položku)/ })).toHaveCount(0)
      await page.keyboard.press('Escape')
      // Pre klienta funguje
      await page.getByRole('group', { name: 'Zobrazenie' }).getByRole('button', { name: 'Pre klienta' }).click()
      await expect(page.locator('[data-rz="nahlad-pre-klienta"]')).not.toHaveAttribute('aria-busy', 'true')
      await expect(page.locator('[data-rz="nahlad-pre-klienta"] [data-sec], [data-rz="nahlad-pre-klienta"] section').first()).toBeVisible()
    })
  }
})
