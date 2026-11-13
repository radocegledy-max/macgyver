import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { eur } from '../lib/kalkulacia/format.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { zostavHlavicku, zostavPonuku } from '../lib/klient/zostav.ts'
import { bezUdajov, najdiZakazane, normalizujText, textyUdajov, zakazanePodoby } from '../lib/testy/strazca.ts'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { zmazTestovacieDataPodlaNazvu } from './priprava/databaza'
import { rozpocetZakazky, zakazkaPodlaNazvu } from './priprava/plan'

/**
 * Cesta rozpočtára od prázdnej zákazky po ponuku (kontrola celku po Koncepte 2): založenie prázdnej zákazky →
 * rozcestník bez súm → konfigurátor 09 (dlažba z výmery: výmera chýba → Výmery zákazky s návratom na tú istú položku
 * → späť), umývadlo s batériou, WC, sprchový set, vlastná položka uložená do cenníka (predvolená MJ ks) → Stavba –
 * práca: tri práce naviazané na výmery → Podlaha → rozcestník ukáže, čo je vybrané → Ponuka: kontrola pred
 * odoslaním (chýbajúca cena s preskokom do konfigurátora, chýbajúca adresa klienta), konfigurátory bez položiek
 * zbalené, náhľad a PDF bez nákupu → odoslanie → zákazka Odoslaná → nová verzia, zmena množstva, porovnanie, druhá
 * ponuka. Súčty sa porovnávajú s enginom nad rozpočtom z databázy (nič natvrdo). Plná cesta pri 1 440 px, pri 390 px
 * skrátená (založenie, výber s výmerou a návratom, Ponuka a PDF).
 */

const SANITA = 'baterie-sanita-obklad-dlazba-radiatory'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
const obsahuje = (text: string) => new RegExp(vyraz(text))

const VLASTNA = 'Zrkadlo s LED E2E'
const chyby: string[] = []
let nazov = ''

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name === 'lap-1024', 'cesta beží pri 1 440 px (plná) a 390 px (skrátená)')
  chyby.length = 0
  page.on('console', (sprava) => {
    if (sprava.type() === 'error') chyby.push(sprava.text())
  })
  page.on('pageerror', (chyba) => chyby.push(chyba.message))
  nazov = `E2E Cesta ponuky ${info.project.name} ${Date.now()}`
})

test.afterEach(async ({ page }) => {
  await page.waitForLoadState('networkidle').catch(() => {})
  // zákazka (s cenou doplnenou pri „Ukončovacích profiloch jolly“) by inak bola zdrojom návrhov cien asistenta
  await zmazTestovacieDataPodlaNazvu(nazov, [VLASTNA])
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

const konfigurator = (page: Page) => page.locator('[data-rz="konfigurator"][data-pripravene]')
const vyber = (page: Page) => page.locator('[data-rz="vyber"]')
const krok = (page: Page, nazovKroku: RegExp) => page.getByRole('navigation', { name: 'Sekcie konfigurátora' }).getByRole('button', { name: nazovKroku })
const karta = (page: Page, n: string) => vyber(page).locator('[data-karta]').filter({ has: page.getByRole('heading', { name: n, exact: true }) })
const ulozene = (page: Page) => expect(page.locator('[data-rz="ukladanie"]').first()).toHaveAttribute('data-stav', 'ulozene', { timeout: 20_000 })

async function pridaj(page: Page, n: string) {
  await karta(page, n).getByRole('button', { name: /^Pridať/ }).first().click()
  await expect(karta(page, n).locator('[data-row]')).toHaveCount(1)
}

/** Text PDF cez `pdftotext` (poppler-utils na serveri): rozloženie strany, s `raw` poradie obsahu strany. */
function pdfNaText(pdf: Buffer, raw = false): string {
  const priecinok = mkdtempSync(join(tmpdir(), 'rozpocet-cesta-'))
  try {
    const subor = join(priecinok, 'ponuka.pdf')
    writeFileSync(subor, pdf)
    return execFileSync('pdftotext', ['-enc', 'UTF-8', raw ? '-raw' : '-layout', subor, '-'], { encoding: 'utf8' })
  } finally {
    rmSync(priecinok, { recursive: true, force: true })
  }
}

/** Nová prázdna zákazka cez UI – prázdna je predvolená; bez adresy (kontrola hlavičky v Ponuke). */
async function zalozZakazku(page: Page): Promise<string> {
  await otvorStranku(page, '/zakazky')
  await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
  const f = page.locator('[data-rz="nova-zakazka"]')
  await expect(f.getByRole('button', { name: 'Prázdna' })).toHaveAttribute('aria-pressed', 'true')
  await f.getByLabel('Názov zákazky').fill(nazov)
  await f.getByLabel('Klient (nepovinné)').fill('Jana Malá')
  await f.getByRole('button', { name: 'Založiť zákazku' }).click()
  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 })
  await pockajNaHydrataciu(page)
  const hub = page.locator('[data-rz="hub"]')
  await expect(hub.getByRole('heading', { level: 1, name: 'Vyberte konfigurátor' })).toBeVisible()
  await expect(hub.locator('[data-hero]').first()).not.toContainText('€')
  const z = await zakazkaPodlaNazvu(nazov)
  if (!z) throw new Error(`Zákazka ${nazov} sa nezaložila.`)
  return z.zakazkaId
}

/**
 * Dlažba z výmery, ktorú zákazka ešte nemá: „z výmery“ → „Výmery zákazky“ → stránka s návratom a otvoreným
 * formulárom (jednotka položky) → pridať → „Späť do konfigurátora“ = tá istá položka s výberom výmer.
 */
async function dlazbaZVymery(page: Page) {
  await page.locator('[data-tile="9"]').click()
  await expect(konfigurator(page)).toBeVisible()
  await expect(page).toHaveURL(`/modul/${SANITA}`)
  await pridaj(page, 'Dlažba')
  const dlazba = karta(page, 'Dlažba')
  await dlazba.getByRole('button', { name: 'z výmery' }).click()
  await expect(dlazba.locator('[data-rz="vymery-polozky"]')).toContainText('Zákazka zatiaľ nemá výmery.')
  await dlazba.getByRole('link', { name: 'Výmery zákazky' }).click()
  await expect(page).toHaveURL(new RegExp(`/vymery\\?z=${SANITA}&polozka=.+&mj=m2$`))
  await pockajNaHydrataciu(page)
  const spat = page.getByRole('button', { name: /^Späť do konfigurátora 09 Batérie/ })
  await expect(spat).toBeVisible()
  const formular = page.locator('[data-rz="nova-vymera"]')
  await expect(formular.locator('[data-rz="jednotka-vymery"]')).toHaveValue('m2')
  await formular.getByLabel('Názov').fill('Podlaha kúpeľne')
  await formular.getByLabel(/^Hodnota/).fill('6,2')
  await formular.getByRole('button', { name: 'Pridať výmeru' }).click()
  await expect(page.getByRole('region', { name: 'Podlaha kúpeľne', exact: true })).toBeVisible()
  await ulozene(page)
  await spat.click()
  await expect(page).toHaveURL(`/modul/${SANITA}`)
  const vymera = karta(page, 'Dlažba').locator('[data-rz="vymery-polozky"]').getByRole('button', { name: /Podlaha kúpeľne/ })
  await expect(vymera).toBeFocused({ timeout: 10_000 })
  await vymera.click()
  await expect(karta(page, 'Dlažba').getByRole('button', { name: /^Zrušiť väzbu na výmeru/ })).toBeVisible()
  await expect(karta(page, 'Dlažba').locator('[data-row]')).toContainText(new RegExp(`↔ Podlaha kúpeľne${NB}*6,20${NB}m²`))
}

test('rozpočtár: prázdna zákazka → konfigurátory z cenníka s výmerami → Ponuka s kontrolou → PDF → odoslanie → nová verzia', async ({ page }, info) => {
  test.skip(info.project.name !== 'desk-1440', 'plná cesta pri 1 440 px')
  test.setTimeout(300_000)
  const zakazkaId = await zalozZakazku(page)
  await dlazbaZVymery(page)

  // ďalšia výmera pre obklad a práce; z konfigurátora cez Výmery zákazky (navigácia) a späť do 09
  await otvorStranku(page, '/vymery')
  await page.getByRole('button', { name: 'Pridať výmeru' }).click()
  const formular = page.locator('[data-rz="nova-vymera"]')
  await formular.getByLabel('Názov').fill('Steny kúpeľne')
  await formular.getByLabel(/^Hodnota/).fill('22,5')
  await formular.getByRole('button', { name: 'Pridať výmeru' }).click()
  await expect(page.getByRole('region', { name: 'Steny kúpeľne', exact: true })).toBeVisible()
  await ulozene(page)

  // sanita: umývadlo s batériou, WC, sprchový set
  await otvorStranku(page, `/modul/${SANITA}`)
  await expect(konfigurator(page)).toBeVisible()
  await krok(page, /^02 Umývadlá \/ Batérie/).click()
  await pridaj(page, 'Umývadlo na dosku')
  await pridaj(page, 'Batéria umývadlová podom.')
  await krok(page, /^05 WC/).click()
  await pridaj(page, 'Závesné WC')
  await krok(page, /^03 Sprchový kút/).click()
  await pridaj(page, 'Sprchový set podomietkový')
  // položka bez ceny (kontrola v Ponuke)
  await krok(page, /^01 Dlažba \/ Obklad/).click()
  await pridaj(page, 'Ukončovacie profily jolly')

  // vlastná položka mimo cenníka: predvolená MJ ks, uloží sa aj do cenníka
  await krok(page, /^07 Doplnky/).click()
  const hladaj = vyber(page).getByPlaceholder('Názov – najprv hľadáme v cenníku firmy')
  await hladaj.fill(VLASTNA)
  await vyber(page).getByRole('button', { name: /^Pridať ako novú položku/ }).click()
  const nova = vyber(page).getByRole('form', { name: 'Nová položka' })
  await expect(nova.locator('select')).toHaveValue('ks')
  await nova.getByLabel('Nákup / MJ (€)').fill('145,50')
  await nova.getByLabel('Uložiť aj do cenníka').check()
  await nova.getByRole('button', { name: 'Pridať položku' }).click()
  await expect(vyber(page).getByText('Položka je uložená aj v cenníku.')).toBeVisible({ timeout: 20_000 })
  await expect(karta(page, VLASTNA).locator('[data-row]')).toContainText('ks')
  await ulozene(page)

  // Stavba – práca: tri práce naviazané na výmery
  await otvorStranku(page, '/modul/stavba-praca')
  await expect(konfigurator(page)).toBeVisible()
  await krok(page, /^05 Práce obkladačské/).click()
  for (const [praca, vymera] of [
    ['Montáž obkladu s rozmerom 120 x 60 cm', 'Steny kúpeľne'],
    ['Špárovanie obkladu s rozmerom 120 x 60 cm', 'Steny kúpeľne'],
    ['Montáž obkladu s rozmerom 30 x 30cm podložené na sieťke (5 x 15) cm', 'Podlaha kúpeľne'],
  ] as const) {
    await pridaj(page, praca)
    await karta(page, praca).getByRole('button', { name: 'z výmery' }).click()
    await karta(page, praca).locator('[data-rz="vymery-polozky"]').getByRole('button', { name: new RegExp(vymera) }).click()
    await expect(karta(page, praca).locator('[data-row]')).toContainText(`↔ ${vymera}`)
  }
  // dĺžková položka (bm) pošle na Výmery s jednotkou bm
  await pridaj(page, 'Silikónovanie')
  await karta(page, 'Silikónovanie').getByRole('button', { name: 'z výmery' }).click()
  await expect(karta(page, 'Silikónovanie').getByRole('link', { name: 'Výmery zákazky' })).toHaveAttribute('href', /mj=bm$/)
  await ulozene(page)

  // Podlaha: laminát s množstvom
  await otvorStranku(page, '/modul/podlaha')
  await expect(konfigurator(page)).toBeVisible()
  await pridaj(page, 'Podlaha laminátová HOME Classic, klik sys.')
  const pole = karta(page, 'Podlaha laminátová HOME Classic, klik sys.').getByRole('textbox', { name: /^Množstvo/ })
  await pole.fill('35')
  await pole.press('Enter')
  await ulozene(page)

  // rozcestník ukáže, čo je vybrané (bez súm)
  await otvorStranku(page, '/')
  await expect(page.locator('[data-tile="9"]')).toContainText(obsahuje('7 položiek v ponuke'))
  await expect(page.locator('[data-tile="1"]')).toContainText(obsahuje('4 položky v ponuke'))
  await expect(page.locator('[data-tile="5"]')).toContainText(obsahuje('1 položka v ponuke'))
  await expect(page.locator('[data-tile="2"]')).toContainText('Nič nevybrané')

  // Ponuka: obsah iba konfigurátory s položkami, kontrola pred odoslaním (cena + adresa)
  await otvorStranku(page, '/ponuka')
  const obsah = page.locator('[data-rz="obsah-ponuky"]')
  await expect(obsah.getByRole('checkbox')).toHaveCount(3)
  await expect(obsah.locator('[data-rz="bez-poloziek"]')).toContainText(obsahuje('Bez položiek – do ponuky nepôjdu (15)'))
  const kontrola = page.locator('[data-rz="brzdy-ponuky"]')
  await expect(kontrola).toContainText('Chýba adresa klienta')
  await expect(kontrola.getByRole('listitem').filter({ hasText: 'Batérie' })).toContainText(obsahuje('1 položka bez ceny'))
  await kontrola.getByRole('button', { name: /^Doplniť – Batérie/ }).click()
  await expect(page).toHaveURL(`/modul/${SANITA}`)
  await expect(page.locator(':focus')).toHaveAttribute('data-k', /^c:/, { timeout: 10_000 })
  await page.keyboard.type('21,50')
  await page.keyboard.press('Enter')
  await ulozene(page)
  await otvorStranku(page, '/ponuka')
  await expect(kontrola.getByRole('listitem').filter({ hasText: 'Batérie' })).toHaveCount(0)
  await kontrola.getByRole('button', { name: /^Doplniť – Chýba adresa/ }).click()
  const klient = page.locator('[data-rz="hlavicka-ponuky"]')
  await klient.getByLabel('Adresa').fill('Mlynské nivy 5, Bratislava')
  await klient.getByRole('button', { name: 'Uložiť' }).click()
  await expect(klient).toContainText('Mlynské nivy 5, Bratislava')
  await expect(kontrola).not.toContainText('Chýba adresa klienta')

  // súčty z enginu nad uloženým rozpočtom; náhľad pre klienta bez nákupu a dodávateľa
  const r1 = await rozpocetZakazky(zakazkaId)
  const v1 = vypocitajZakazku(r1)
  await expect(page.locator('[data-rz="sucty-ponuky"]')).toContainText(obsahuje(eur(v1.dph.sDph)))
  await page.getByRole('button', { name: 'Náhľad pre klienta' }).click()
  const nahlad = page.locator('[data-rz="nahlad-ponuky"]:not([aria-busy])')
  await expect(nahlad).toContainText(VLASTNA, { timeout: 20_000 })
  await expect(nahlad).not.toContainText(/nákup|prirážk|zisk|marž|IBV|SIKO/i)

  // PDF: číslo ponuky, klient, položky a súčty; žiadny nákup ani dodávateľ
  const [stiahnutie] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Stiahnuť ponuku (PDF)' }).click()])
  const pdf = readFileSync(await stiahnutie.path())
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
  const text = normalizujText(pdfNaText(pdf))
  expect(text).toMatch(/\d{4}-\d{3,}\/1/)
  expect(text).toContain('Jana Malá')
  expect(text).toContain('Mlynské nivy 5, Bratislava')
  expect(text).toContain(VLASTNA)
  expect(text).toContain(normalizujText(eur(v1.dph.sDph)))
  expect(text).not.toMatch(/nákupn|zisk|prirážk|marž|\bIBV\b|SIKO/i)
  const ponukaKlienta = zostavPonuku({ rozpocet: r1, hlavicka: zostavHlavicku({ firma: {}, zakazka: 'E2E', verzia: 1, datum: '2026-11-13' }) })
  const uniknute = najdiZakazane(bezUdajov(normalizujText(pdfNaText(pdf, true)), textyUdajov(ponukaKlienta?.moduly ?? [])), zakazanePodoby(r1, v1))
  expect(uniknute.map((z) => `${z.podoba} (${z.popis})`), 'nákupné hodnoty v PDF').toEqual([])

  // odoslanie → evidencia Odoslaná
  await page.getByRole('button', { name: 'Odoslať verziu 1' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
  await expect(page.locator('[data-rz="pruh-verzie"]')).toContainText('Verzia 1 je odoslaná', { timeout: 20_000 })
  await expect(page.locator('[data-rz="hlavicka-snimka"]')).toContainText('z času odoslania')
  await expect(page.locator('[data-rz="vydane-ponuky"]').locator('[data-vydana="1"]')).toBeVisible()
  await otvorStranku(page, '/zakazky')
  const riadok = page.locator(`[data-zakazka="${zakazkaId}"]`)
  await expect(riadok.getByRole('combobox', { name: /^Stav zákazky/ })).toHaveValue('odoslane')

  // klient chce zmenu: nová verzia, množstvo, porovnanie, druhá ponuka
  await otvorStranku(page, `/zakazky/${zakazkaId}`)
  await page.getByRole('button', { name: /^Nová verzia/ }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Vytvorená verzia 2' })).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('[data-rz="detail-zakazky"]')).toContainText('Pridané položky · „')
  await otvorStranku(page, '/modul/podlaha')
  await expect(konfigurator(page)).toBeVisible()
  const pole2 = karta(page, 'Podlaha laminátová HOME Classic, klik sys.').getByRole('textbox', { name: /^Množstvo/ })
  await pole2.fill('40')
  await pole2.press('Enter')
  await ulozene(page)
  await otvorStranku(page, `/zakazky/${zakazkaId}`)
  await page.getByRole('button', { name: 'Porovnať', exact: true }).click()
  await expect(page.getByText('Zmenené položky (1)')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText(/Množstvo:\s*35(,00)?\s*→\s*40(,00)?/)).toBeVisible()
  await otvorStranku(page, '/ponuka')
  await page.getByRole('button', { name: 'Odoslať verziu 2' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
  await expect(page.locator('[data-rz="vydane-ponuky"]').locator('[data-vydana]')).toHaveCount(2, { timeout: 20_000 })
  // v úzkom stĺpci Ponuky sa riadok vydanej ponuky neláme po slovách a stránka nepretečie
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440)
})

test('mobil: prázdna zákazka → dlažba z výmery s návratom → Ponuka a PDF', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobil-390', 'skrátená cesta pri 390 px')
  test.setTimeout(180_000)
  const zakazkaId = await zalozZakazku(page)
  await dlazbaZVymery(page)
  await ulozene(page)
  await otvorStranku(page, '/ponuka')
  await expect(page.locator('[data-rz="obsah-ponuky"]').getByRole('checkbox')).toHaveCount(1)
  await expect(page.locator('[data-rz="brzdy-ponuky"]')).toContainText('Chýba adresa klienta')
  const v = vypocitajZakazku(await rozpocetZakazky(zakazkaId))
  await expect(page.locator('[data-rz="sucty-ponuky"]')).toContainText(obsahuje(eur(v.dph.sDph)))
  const odpoved = await page.request.get('/api/export/pdf')
  expect(odpoved.status()).toBe(200)
  const text = normalizujText(pdfNaText(Buffer.from(await odpoved.body())))
  expect(text).toContain('Dlažba')
  expect(text).toContain(normalizujText(eur(v.dph.sDph)))
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  // odoslanie: jedna správa s ďalším krokom hneď pod nadpisom (v okne bez posúvania)
  await page.locator('[data-rz="odoslanie"]').getByRole('button', { name: 'Odoslať verziu 1' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
  const pruh = page.locator('[data-rz="pruh-verzie"]')
  await expect(pruh).toContainText('Verzia 1 je odoslaná', { timeout: 20_000 })
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(pruh.getByRole('button', { name: 'Vytvoriť novú verziu' })).toBeInViewport()
  await expect(page.locator('[data-rz="odoslanie"]')).toHaveCount(0)
})
