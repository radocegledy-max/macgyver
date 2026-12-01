import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { generujModul } from '../lib/kalkulacia/konfigurator/generuj.ts'
import { definiciaK25Material, konfigK25, obyvackaK25, vstupK25Material, vyskytK25 } from '../lib/testy/jadro-k25.ts'
import { cakajNaUlozenie, nazovZakazky, otvorZakazku, upracZakazky } from './priprava/k4'
import { nastavVolbyModulu, zalozZakazkuSMiestnostami, type MiestnostE2e } from './priprava/k7'
import { dlazdica, editor, hlavickaDlazdice, krok, otazkaKroku, otvorDynamicky, volba } from './priprava/k7-skladanie'
import { pocetVRiadku, riadkyModulu, riadokMaterialu } from './priprava/k13-skladanie'
import { riadokMontaze } from './priprava/k14-skladanie'
import { expect, test } from './priprava/test'

/**
 * Obsah z pripomienok zadávateľa po doplnení k25 (docs/KOLO-K25.md R9) nad testovacou DB – globálna príprava E2E volá
 * naplnenie Správy, ktoré doplnenie spraví samo: Poter s hrúbkou v 01 a jeho materiál v 02, SDK strop 5 × 4 m
 * (kontrolný príklad rozboru §3), radiátor z výkonu so zmenou W na m³, podlahové kúrenie, sprchový žľab 80 cm.
 * Desk 1 440 a mobil 390, axe (WCAG 2.2 AA) bez porušení. SDK strop a radiátor potrebujú jadro kola k25 (B1 – raster,
 * riadok v jednotke spotreby, pásma výkonu): spustia sa, keď ho jadro vie (po zlúčení s B1).
 */

const ZAKLAD = 'K25 obsah'
const OBYVACKA: MiestnostE2e = { nazov: 'Obývačka', dlzka: '5', sirka: '4', vyska: '2.6', dvere: 1, okna: 1, znacky: ['izba', 'obyvacka'] }
const KUPELNA: MiestnostE2e = { nazov: 'Kúpeľňa', dlzka: '2.4', sirka: '1.8', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'] }
const K09 = 'baterie-sanita-obklad-dlazba-radiatory'

/** Jadro kola k25 (B1) už ráta raster a riadok v jednotke spotreby – zistí sa na testovacej definícii B1. */
const JADRO_K25 = (() => {
  const k01 = konfigK25('a2a2a2a2-2501-4501-8501-a2a2a2a2a2a2', { sdk: [vyskytK25('s1', { miestnosti: ['obyv'] })] })
  const k02 = konfigK25('a2a2a2a2-2502-4502-8502-a2a2a2a2a2a2', { 'mat-sdk': [vyskytK25('g1')] })
  const g = generujModul(vstupK25Material(k02, k01, [obyvackaK25()], definiciaK25Material()))
  const q = (id: string) => g.riadky.find((r) => r.konfigKluc === `g1:${id}`)?.mnozstvo ?? '0'
  return q('cd-hlavne') !== '0' && q('ud') === '18'
})()

const chyby: string[] = []

test.describe.configure({ mode: 'serial' })

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'obsah nezávisí od šírky – desk 1 440 a mobil 390')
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
})

/** axe-core z node_modules (bez novej závislosti) – porušenia WCAG 2.2 AA a best practice na stránke. */
async function axe(page: Page): Promise<string[]> {
  const pnpm = resolve(process.cwd(), 'node_modules/.pnpm')
  const balik = readdirSync(pnpm).find((x) => x.startsWith('axe-core@'))
  if (!balik) throw new Error('axe-core v node_modules nie je.')
  await page.addScriptTag({ path: resolve(pnpm, balik, 'node_modules/axe-core/axe.min.js') })
  return page.evaluate(async () => {
    const a = (window as unknown as { axe: { run: (k: unknown, o: unknown) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } }).axe
    const r = await a.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } })
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
  })
}

/** Prejde na krok konfigurátora klikom v páse krokov a počká na jeho otázku. */
async function naKrok(page: Page, nazov: string, otazka: string): Promise<void> {
  await krok(page, nazov).click()
  await expect(otazkaKroku(page)).toHaveText(otazka)
}

/** Zapne dlaždicu klikom na hlavičku a počká na uloženie. */
async function zapni(page: Page, id: string): Promise<void> {
  await hlavickaDlazdice(page, id).click()
  await expect(hlavickaDlazdice(page, id)).toHaveAttribute('aria-pressed', 'true')
  await cakajNaUlozenie(page)
}

const predmety = async (id: string, kod: string) => (await riadkyModulu(id, kod)).map((r) => [r.predmet, r.mnozstvo])

test('Poter: hrúbka číslom v 01 (6 cm) a materiál v 02 – 20 m² × 20 kg × 6 cm + 10 % → 106 vriec Baumit Estrich', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), [OBYVACKA], ['stavba-praca', 'stavba-material'])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 1, 'stavba-praca')
  await naKrok(page, 'Murovanie a omietky', 'Čo sa bude murovať a omietať?')
  // nová dlaždica je vypnutá (nič predoznačené)
  await expect(hlavickaDlazdice(page, 'k25-poter')).toHaveAttribute('aria-pressed', 'false')
  await expect(hlavickaDlazdice(page, 'k25-omietka')).toHaveAttribute('aria-pressed', 'false')
  await zapni(page, 'k25-poter')
  const pole = dlazdica(page, 'k25-poter').getByRole('textbox', { name: 'Hrúbka (cm)' })
  await expect(pole).toHaveValue(/^5(,0+)?$/)
  await pole.fill('6')
  await pole.press('Enter')
  await cakajNaUlozenie(page)
  expect(await predmety(id, 'stavba-praca')).toEqual([['Zhotovenie cementového poteru hr. 6 cm – Obývačka', '20']])
  expect(await axe(page)).toEqual([])

  await otvorDynamicky(page, 1, 'stavba-material')
  await naKrok(page, 'Murovanie a omietky', 'Aký materiál treba na murovanie a omietky?')
  await zapni(page, 'k25-mat-poter')
  const riadok = riadokMaterialu(dlazdica(page, 'k25-mat-poter'), 'estrich')
  await expect(riadok).toBeVisible()
  expect(await pocetVRiadku(riadok)).toBe(106)
  expect(await predmety(id, 'stavba-material')).toEqual([['Baumit Estrich – poter – poter', '106']])
  expect(await axe(page)).toEqual([])
})

test('SDK strop 5 × 4 m: UD 18 bm, páska 1 rolka, CD hlavné 48 bm, priečne 28 bm, 42 závesov, 10 platní', async ({ page }, testInfo) => {
  test.skip(!JADRO_K25, 'jadro k25 (B1) ešte neráta raster ani riadok v jednotke spotreby – spustí sa po zlúčení s B1')
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), [OBYVACKA], ['stavba-praca', 'stavba-material'])
  await nastavVolbyModulu(id, 'stavba-praca', (konfig, { noveId }) => ({
    ...konfig,
    dlazdice: { sdkStrop: { zapnuta: true, vyskyty: [{ id: noveId(), parametre: {}, miestnosti: ['m1'], vlastne: null, kusy: null, rozmer: null, sucasti: {} }] } },
  }))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 1, 'stavba-material')
  await naKrok(page, 'Murovanie a omietky', 'Aký materiál treba na murovanie a omietky?')
  await zapni(page, 'matSdkStrop')
  const sdk = dlazdica(page, 'matSdkStrop')
  await expect(riadokMaterialu(sdk, 'cd60')).toHaveCount(0)
  expect(await pocetVRiadku(riadokMaterialu(sdk, 'k25-cd-hlavne'))).toBe(48)
  const riadky = Object.fromEntries((await riadkyModulu(id, 'stavba-material')).map((r) => [r.konfigKluc?.split(':')[1], r.mnozstvo]))
  expect(riadky).toMatchObject({ ud30: '18', 'k25-paska': '1', 'k25-cd-hlavne': '48', 'k25-cd-priecne': '28', 'k25-zavesy': '42', platneB: '10' })
  expect(await axe(page)).toEqual([])
})

test('Radiátor z výkonu: 52 m³ × 40 W = 2 080 W → Doskový typ 22, 600 × 1400; novostavba 25 W na m³ → 600 × 1000', async ({ page }, testInfo) => {
  test.skip(!JADRO_K25, 'jadro k25 (B1) ešte nevie pásma výkonu ani W na m³ v zákazke – spustí sa po zlúčení s B1')
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), [OBYVACKA], ['zdravotechnika'])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 1, 'zdravotechnika')
  await naKrok(page, 'Kúrenie', 'Čo sa bude robiť s radiátormi?')
  await zapni(page, 'radiator')
  await expect(volba(editor(page), 'Doskový typ 22, 600 × 1400').locator('input')).toBeChecked()
  expect((await predmety(id, 'zdravotechnika')).map((r) => r[0])).toContain('Radiátor Doskový typ 22, 600 × 1400 – Obývačka')
  expect(await axe(page)).toEqual([])
  // W na m³ pre celú zákazku čipom „novostavba 25“ – nový radiátor sa navrhne z nového výkonu (1 300 W)
  await page.getByRole('button', { name: /novostavba/ }).click()
  await cakajNaUlozenie(page)
  await hlavickaDlazdice(page, 'radiator').click()
  await cakajNaUlozenie(page)
  await zapni(page, 'radiator')
  await expect(volba(editor(page), 'Doskový typ 22, 600 × 1000').locator('input')).toBeChecked()
})

test('Podlahové kúrenie: nový krok, rúra ALPEX 16 – 20 m² × 6,7 m + 10 % = 147,4 bm, doska, páska z obvodu, termostat, lisovanie, rozdeľovač', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), [OBYVACKA], ['zdravotechnika'])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 1, 'zdravotechnika')
  await naKrok(page, 'Podlahové kúrenie', 'Bude sa robiť podlahové kúrenie?')
  await zapni(page, 'k25-podlahove-kurenie')
  // rúra bez voľby: riadok bez ceny (nič predoznačené)
  await volba(editor(page), 'ALPEX 16').click()
  await cakajNaUlozenie(page)
  expect(await predmety(id, 'zdravotechnika')).toEqual([
    ['Montáž podlahového kúrenia – Obývačka', '20'],
    ['Rúra AL-PEX – ALPEX 16 – Obývačka', '147.4'],
    ['Systémová doska pre podlahové kúrenie – Obývačka', '22'],
    ['Okrajová dilatačná páska – Obývačka', '18'],
    ['Priestorový termostat – osadenie a zapojenie – Obývačka', '1'],
    ['Lisovanie spojov AL-PEX – Obývačka', '2'],
    ['Osadenie rozdeľovača a zapojenie termoregulácie', '1'],
  ])
  expect(await axe(page)).toEqual([])
})

test('Sprchový žľab 80 cm: bez dĺžky dnešný žľab a rošt, s 80 cm žľab a rošt 80 cm', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), [KUPELNA], [K09])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 1, K09)
  await naKrok(page, 'Kúpeľňa a WC', 'Čo sa namontuje do kúpeľne a na WC?')
  await zapni(page, 'sprcha')
  const bez = (await predmety(id, K09)).map((r) => r[0])
  expect(bez).toEqual(expect.arrayContaining(['Podlahový žľab – Kúpeľňa', 'Rošt pre podlahový žľab – Kúpeľňa']))
  await volba(editor(page), '80 cm').click()
  await cakajNaUlozenie(page)
  await expect(riadokMontaze(page, 'k25-zlab')).toContainText('Podlahový žľab 80 cm')
  const s80 = (await predmety(id, K09)).map((r) => r[0])
  expect(s80).toEqual(expect.arrayContaining(['Podlahový žľab 80 cm – Kúpeľňa', 'Rošt pre podlahový žľab 80 cm – Kúpeľňa']))
  expect(s80).not.toContain('Podlahový žľab – Kúpeľňa')
  expect(await axe(page)).toEqual([])
})
