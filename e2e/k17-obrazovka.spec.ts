import type { Page } from '@playwright/test'
import { cakajNaUlozenie, nazovZakazky, otvorZakazku, upracZakazky } from './priprava/k4'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './priprava/k7'
import { bezPretecenia } from './priprava/k7-miestnosti'
import { hlavickaDlazdice, krok, lista, otvorDynamicky } from './priprava/k7-skladanie'
import { expect, test } from './priprava/test'

/**
 * Obrazovka dynamického konfigurátora pre schopnosti kola k17 (docs/KOLO-K17.md U1 – U24, B-obr) nad skutočnými
 * definíciami 06 – 18: réžia „Podľa zákazky“ v hodinách s riadkom „Podľa: …“ a pásom doplnenia (18), pás prepojenia
 * s počtami svetiel a karta veci s „Kde a koľko“ (10), karty dlažby s čipmi plôch práce 01 a vetou balenia (09), veta
 * podľa plochy s čipom „Zmeniť na …“ a veta na trase (17), súprava „za okno“ (07), cena celého výrobku pri čipe a veta
 * s odkazom na iný konfigurátor (13), štarty „ceny doplníte“ a výrobok bez voľby (16). Zákazky so 7 miestnosťami vzoru 01
 * (Obývačka 5,2 × 4,2) zakladá test priamo v databáze; po sebe ich uprace. Desk 1 440 a mobil 390.
 */

const ZAKLAD = 'K17 obrazovka'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`)
const obsahuje = (text: string) => new RegExp(vyraz(text))
const MIESTNOSTI = MIESTNOSTI_UKAZKY.map((m) => (m.nazov === 'Chodba' ? { ...m, znacky: ['chodba'] } : m))

const chyby: string[] = []

test.describe.configure({ mode: 'serial' })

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

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
})

/** Zákazka so 7 miestnosťami a zapnutými konfigurátormi; `starty` = rýchle štarty zdrojových konfigurátorov. */
async function zakazka(nazov: string, moduly: string[], starty: Record<string, string> = {}): Promise<string> {
  const id = await zalozZakazkuSMiestnostami(nazov, MIESTNOSTI, moduly)
  for (const [kod, start] of Object.entries(starty)) await nastavVolbyModulu(id, kod, start)
  return id
}

async function stav(page: Page, text: string): Promise<void> {
  await expect(lista(page).stav).toContainText(obsahuje(text))
}

test('18 Réžia: „Podľa zákazky“ v hodinách, pás krokov a lišta v hodinách, pás doplnenia po pridaní okna', async ({ page }, testInfo) => {
  const id = await zakazka(nazovZakazky(ZAKLAD, testInfo), ['stavba-praca', 'zdravotechnika', 'elektroinstalacia', 'okna', 'rezijne-naklady'], {
    'stavba-praca': 'kompletna',
    zdravotechnika: 'kompletna',
    elektroinstalacia: 'kompletna',
  })
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'rezijne-naklady')
  const start = page.locator('[data-rz="rychly-start"][data-start="zakazka"]')
  await expect(start).toContainText(obsahuje('33 hod · 1 155 €'))
  await expect(start.locator('[data-rz="start-podla"]')).toHaveText('Podľa: Stavba – práca, Zdravotechnika, Elektroinštalácia')
  await start.click()
  await cakajNaUlozenie(page)
  await stav(page, '14 položiek · 33 hod · 1 155,00 €')
  await expect(krok(page, 'Búranie a rozvody')).toContainText(obsahuje('8 hod · 280 €'))
  await expect(page.locator('[data-rz="pas-doplnenia"]')).toHaveCount(0)
  await bezPretecenia(page)
  // okno v 07 → v réžii pás doplnenia „Osádzanie okien (okná) · 2 hod“
  await otvorDynamicky(page, undefined, 'okna')
  await hlavickaDlazdice(page, 'okno').click()
  await cakajNaUlozenie(page)
  await otvorDynamicky(page, undefined, 'rezijne-naklady')
  const pas = page.locator('[data-rz="pas-doplnenia"]')
  await expect(pas.locator('[data-rz="veta-doplnenia"]')).toHaveText(obsahuje('Podľa zákazky ešte chýba: Osádzanie okien (okná) · 2 hod.'))
  await pas.getByRole('button', { name: /Pridať · 70 €/ }).click()
  await cakajNaUlozenie(page)
  await expect(pas).toHaveCount(0)
  await stav(page, '15 položiek · 35 hod · 1 225,00 €')
})

test('10 Svietidlá: pás s počtami svetiel zo 04, karta veci s „Kde a koľko“; 07 súprava „za okno“', async ({ page }, testInfo) => {
  const id = await zakazka(nazovZakazky(ZAKLAD, testInfo), ['elektroinstalacia', 'svietidla', 'okna'], { elektroinstalacia: 'kompletna' })
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'svietidla')
  await expect(page.locator('[data-rz="veta-prepojenia"]')).toHaveText(obsahuje('Obývačka 2×, Kuchyňa 3×, Spálňa 2×, Detská izba 2×, Kúpeľňa 3×, WC a Chodba 3× (16 svetiel).'))
  const karta = page.locator('[data-rz="karta"][data-dlazdica="svietidlo"]').first()
  await karta.click()
  await cakajNaUlozenie(page)
  const blok = page.locator('[data-rz="pridane-karty"] [data-rz="vyskyt"]').first()
  await expect(blok.locator('[data-rz="kde-a-kolko"]')).toBeVisible()
  await expect(blok.locator('[data-rz="meta-bloku"]')).toHaveText('zatiaľ nikde')
  await blok.locator('[data-rz="kus-pridat"][data-kod="m1"]').click()
  await cakajNaUlozenie(page)
  await expect(blok.locator('[data-rz="meta-bloku"]')).toContainText(obsahuje('1 ks · spolu'))
  await expect(karta.locator('[data-rz="suma-karty"]')).toContainText(obsahuje('1 ks ·'))
  await bezPretecenia(page)
  await otvorDynamicky(page, 2, 'okna')
  await expect(hlavickaDlazdice(page, 'montazOkien').locator('[data-rz="cena-dlazdice"]')).toHaveText(obsahuje('138,51 € za okno'))
})

test('09 a 17: čipy plôch práce 01 s vetou balenia; veta podľa plochy a „Zmeniť na …“, veta na trase', async ({ page }, testInfo) => {
  const id = await zakazka(nazovZakazky(ZAKLAD, testInfo), ['stavba-praca', 'baterie-sanita-obklad-dlazba-radiatory', 'klimatizacie'], { 'stavba-praca': 'kompletna' })
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'baterie-sanita-obklad-dlazba-radiatory')
  await page.locator('[data-rz="karta"][data-dlazdica="dlazba"]').first().click()
  await cakajNaUlozenie(page)
  const telo = page.locator('[data-rz="pridane-karty"] [data-rz="editor-vyskytu"]').first()
  await expect(telo.locator('[data-rz="plocha"]').first()).toHaveAttribute('aria-pressed', 'true')
  await expect(telo.locator('[data-rz="veta-rezervy"]')).toContainText(obsahuje('balení po 1,08 m²'))
  await bezPretecenia(page)

  await otvorDynamicky(page, undefined, 'klimatizacie')
  await hlavickaDlazdice(page, 'klima').click()
  await cakajNaUlozenie(page)
  const veta = page.locator('[data-rz="veta-podla-plochy"]')
  await expect(veta).toContainText(obsahuje('Podľa plochy: Obývačka 21,84 m² – do 2,5 kW.'))
  await page.locator('[data-rz="dlazdica"][data-dlazdica="klima"] [data-rz="volba-k35"]').click()
  await cakajNaUlozenie(page)
  await expect(veta).toContainText(obsahuje('Obývačka má 21,84 m² – zvyčajne sa tam dáva do 2,5 kW.'))
  await veta.locator('[data-rz="zmenit-podla-plochy"]').click()
  await cakajNaUlozenie(page)
  await expect(veta).toContainText(obsahuje('Podľa plochy: Obývačka 21,84 m² – do 2,5 kW.'))
  await expect(page.locator('[data-rz="veta-na-trase"]').first()).toHaveText(obsahuje('1 klimatizácia × 5 m (dĺžka trasy)'))
  await bezPretecenia(page)
})

test('13 a 16: cena celého výrobku pri čipe, veta s odkazom; štarty „ceny doplníte“ a výrobok bez voľby', async ({ page }, testInfo) => {
  const id = await zakazka(nazovZakazky(ZAKLAD, testInfo), ['vstavany-nabytok', 'mobiliar'])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'vstavany-nabytok')
  await hlavickaDlazdice(page, 'linka').click()
  await cakajNaUlozenie(page)
  const linka = page.locator('[data-rz="dlazdica"][data-dlazdica="linka"]')
  await expect(linka.locator('[data-rz="volba-odhad"]')).toContainText(obsahuje('3 240,00 €'))
  await expect(linka.locator('[data-rz="odkaz-poznamky"]').first()).toHaveAttribute('href', /drez-bateria-a-vybavenie-kuchyne/)
  await expect(linka.locator('[data-rz="text-do-ponuky"]')).toHaveText('ukáže sa v ponuke ako popis')
  await bezPretecenia(page)

  await otvorDynamicky(page, undefined, 'mobiliar')
  await expect(page.locator('[data-rz="rychle-starty"]')).toContainText(obsahuje('4 položky · ceny doplníte'))
  await hlavickaDlazdice(page, 'sedacka').click()
  await cakajNaUlozenie(page)
  await expect(page.locator('[data-rz="dlazdica"][data-dlazdica="sedacka"] [data-rz="veta-bez-volby"]')).toBeVisible()
  await bezPretecenia(page)
})
