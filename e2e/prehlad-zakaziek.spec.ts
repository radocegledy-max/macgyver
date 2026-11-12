import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { archivujTestovaciuZakazku, archivujZakazkyPodlaNazvu, zalozZakazkuZoVzoru } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { STAV_PRIHLASENIA } from './priprava/stav'
import { zvacsenyZosit } from '../lib/testy/velky-excel.ts'

// Prehľad zákaziek (R34) a verzie rozpočtu: zoznam kariet, aktivácia, založenie zo vzoru, úprava klienta,
// archivácia a obnovenie, import z Excelu s náhľadom, odoslanie verzie (Stavba potom iba na čítanie), nová verzia,
// porovnanie verzií po zmene jednej ceny, rola Len na čítanie. Každý test má vlastnú kópiu vzorovej zákazky.

const unikni = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

let zakazkaId: string | null = null
let nazov = ''
const chyby: string[] = []

test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('pageerror', (chyba) => chyby.push(chyba.message))
  page.on('console', (sprava) => {
    // varovanie Reactu iba vo vývojovom režime (inline skript nástupu rozcestníka pri prechode v aplikácii)
    if (sprava.type() === 'error' && !sprava.text().startsWith('Encountered a script tag')) chyby.push(sprava.text())
  })
  nazov = `E2E Zákazka ${test.info().project.name} ${test.info().title}`.slice(0, 120).trim()
  zakazkaId = await zalozZakazkuZoVzoru(nazov)
})

test.afterEach(async () => {
  if (zakazkaId) await archivujTestovaciuZakazku(zakazkaId)
  await archivujZakazkyPodlaNazvu(`E2E Nová ${test.info().project.name}`)
  zakazkaId = null
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

/** Karta zákazky podľa názvu (li s tlačidlom, riadkom akcií a panelmi). */
const karta = (page: Page, n = nazov) =>
  page.locator('li[data-zakazka]').filter({ has: page.locator('span', { hasText: new RegExp(`^${unikni(n)}$`) }) })
/** Hlavné tlačidlo karty (aktivácia). */
const tlacidloKarty = (page: Page, n = nazov) => karta(page, n).locator(':scope > button')
const hero = (page: Page) => page.locator('[data-rz="hub"]')

async function otvorPrehlad(page: Page) {
  await otvorStranku(page, '/zakazky')
  await expect(page.getByRole('heading', { level: 1, name: 'Prehľad zákaziek' })).toBeVisible()
}

const VZOR = '5a0e1c2d-7f3b-4c1a-9e2d-000000000001'

test('zoznam kariet so skloňovaným počtom, zástupné texty klienta; klik aktivuje zákazku a otvorí rozcestník', async ({ page }) => {
  // aktívna je vzorová zákazka (bez cookie by bola aktívna naposledy zmenená = práve založená kópia)
  await otvorStranku(page, `/zakazky/${VZOR}`)
  await otvorPrehlad(page)
  await expect(page.getByText(/^\d+\s(zákazka|zákazky|zákaziek)$/)).toBeVisible()
  await expect(karta(page)).toContainText('verzia 1 · [KLIENT] · [ADRESA]')
  await expect(karta(page)).toContainText(/66\s131,21\s€/)
  await expect(karta(page)).toContainText(/81\s341,39\s€/)
  await expect(karta(page)).toContainText(/10\s659,20\s€/)
  await expect(karta(page)).toContainText(/\d+ z 18 bez upozornení/)
  await expect(karta(page)).not.toContainText('otvorená')
  await tlacidloKarty(page).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(hero(page)).toContainText(`Zákazka ${nazov} · verzia 1`)
  // aktívna zákazka je v prehľade vyznačená
  await otvorPrehlad(page)
  await expect(karta(page)).toContainText('otvorená')
  await expect(tlacidloKarty(page)).toHaveAttribute('aria-current', 'true')
  await expect(page.getByRole('main').getByRole('link', { name: 'Nový rozpočet' })).toHaveAttribute('href', '/novy')
})

test('založenie zákazky zo vzoru otvorí jej rozcestník so zlatými súčtami', async ({ page }) => {
  const novy = `E2E Nová ${test.info().project.name} zo vzoru`
  await otvorPrehlad(page)
  await pockajNaHydrataciu(page)
  await page.getByRole('button', { name: 'Založiť zákazku' }).click()
  const formular = page.locator('[data-rz="nova-zakazka"]')
  await expect(formular.getByRole('button', { name: 'Zo vzoru' })).toHaveAttribute('aria-pressed', 'true')
  await formular.getByRole('button', { name: 'Založiť zákazku' }).click()
  await expect(formular.getByRole('status')).toContainText('Zadajte názov zákazky.')
  await formular.getByLabel('Názov zákazky').fill(novy)
  await formular.getByRole('button', { name: 'Založiť zákazku' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(hero(page)).toContainText(`Zákazka ${novy} · verzia 1`)
  await expect(hero(page)).toContainText(/66\s131,21\s€/)
})

test('úprava názvu a klienta (meno, adresa, e-mail, telefón)', async ({ page }) => {
  await otvorPrehlad(page)
  await pockajNaHydrataciu(page)
  await karta(page).getByRole('button', { name: `Upraviť – ${nazov}` }).click()
  const formular = karta(page).getByRole('form', { name: `Upraviť zákazku ${nazov}` })
  await formular.getByLabel('Klient', { exact: true }).fill('Ján Novák')
  await formular.getByLabel('Adresa', { exact: true }).fill('Hlavná 1, Bratislava')
  await formular.getByLabel('E-mail', { exact: true }).fill('jan.novak@example.sk')
  await formular.getByLabel('Telefón', { exact: true }).fill('+421 900 123 456')
  await formular.getByRole('button', { name: 'Uložiť' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'sú uložené' })).toBeVisible()
  await expect(karta(page)).toContainText('verzia 1 · Ján Novák · Hlavná 1, Bratislava')
  await page.reload()
  await pockajNaHydrataciu(page)
  await karta(page).getByRole('button', { name: `Upraviť – ${nazov}` }).click()
  await expect(karta(page).getByLabel('E-mail', { exact: true })).toHaveValue('jan.novak@example.sk')
  await expect(karta(page).getByLabel('Telefón', { exact: true })).toHaveValue('+421 900 123 456')
})

test('archivácia skryje zákazku, „Vrátiť“ aj „Obnoviť“ ju vrátia', async ({ page }) => {
  await otvorPrehlad(page)
  await pockajNaHydrataciu(page)
  await karta(page).getByRole('button', { name: `Archivovať – ${nazov}` }).click()
  await expect(karta(page)).toHaveCount(0)
  const hlaska = page.getByRole('status').filter({ hasText: `Zákazka „${nazov}“ je archivovaná.` })
  await expect(hlaska).toBeVisible()
  await hlaska.getByRole('button', { name: 'Vrátiť' }).click()
  await expect(karta(page)).toHaveCount(1)
  // archivovať znova a obnoviť zo zoznamu archivovaných
  await karta(page).getByRole('button', { name: `Archivovať – ${nazov}` }).click()
  await expect(karta(page)).toHaveCount(0)
  await page.getByRole('button', { name: /^Archivované zákazky/ }).click()
  // najnovšia archivovaná je prvá (staršie behy testu mohli nechať rovnaký názov)
  await page.getByRole('button', { name: `Obnoviť – ${nazov}` }).first().click()
  await expect(karta(page)).toHaveCount(1)
})

test('import z Excelu: náhľad so súčtami a zoskupenými problémami pred uložením, potom založenie', async ({ page }) => {
  const novy = `E2E Nová ${test.info().project.name} z Excelu`
  await otvorPrehlad(page)
  await pockajNaHydrataciu(page)
  await page.getByRole('button', { name: 'Založiť zákazku' }).click()
  const formular = page.locator('[data-rz="nova-zakazka"]')
  await formular.getByRole('button', { name: 'Z Excelu' }).click()
  await formular.getByLabel('Názov zákazky').fill(novy)
  await formular.getByLabel('Súbor Excelu').setInputFiles('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx')
  await formular.getByRole('button', { name: 'Skontrolovať súbor' }).click()
  const nahlad = formular.locator('[data-rz="nahlad-importu"]')
  await expect(nahlad).toContainText(/365\spoložiek · 18\shárkov/)
  await expect(nahlad).toContainText(/66\s131,21\s€/)
  const problemy = nahlad.locator('[data-rz="problemy-importu"]')
  await expect(problemy.getByRole('heading', { name: /^Upozornenia \(\d+\)$/ })).toBeVisible()
  // jeden riadok na druh problému, nie stovky riadkov
  expect(await problemy.locator('summary').count()).toBeLessThan(30)
  await problemy.locator('summary').first().click()
  await expect(problemy.locator('details[open] li').first()).toBeVisible()
  await formular.getByRole('button', { name: 'Založiť zákazku z Excelu' }).click()
  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 })
  await expect(hero(page)).toContainText(`Zákazka ${novy} · verzia 1`)
})

test('import z Excelu nad 1 MB prejde (limit tela 10 MB); nad 10 MB slovenská hláška ešte pred odoslaním', async ({ page }) => {
  const velky = await zvacsenyZosit(readFileSync('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))
  expect(velky.length).toBeGreaterThan(1024 * 1024)
  await otvorPrehlad(page)
  await pockajNaHydrataciu(page)
  await page.getByRole('button', { name: 'Založiť zákazku' }).click()
  const formular = page.locator('[data-rz="nova-zakazka"]')
  await formular.getByRole('button', { name: 'Z Excelu' }).click()
  await expect(formular).toContainText('najviac 10 MB')
  await formular.getByLabel('Názov zákazky').fill(`E2E Nová ${test.info().project.name} veľký Excel`)
  const subor = formular.getByLabel('Súbor Excelu')
  await subor.setInputFiles({ name: 'velky.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: velky })
  await formular.getByRole('button', { name: 'Skontrolovať súbor' }).click()
  const nahlad = formular.locator('[data-rz="nahlad-importu"]')
  await expect(nahlad).toContainText(/velky\.xlsx · 365\spoložiek · 18\shárkov/, { timeout: 30_000 })
  await expect(nahlad).toContainText(/66\s131,21\s€/)
  // nad 10 MB: hláška hneď po výbere, súbor sa neodošle
  await formular.getByRole('button', { name: 'Iný súbor' }).click()
  await subor.setInputFiles({ name: 'prilis.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.alloc(10 * 1024 * 1024 + 1) })
  await expect(formular.getByRole('status').filter({ hasText: 'Súbor je väčší ako 10 MB.' })).toBeVisible()
  await expect(formular.getByRole('button', { name: 'Skontrolovať súbor' })).toBeDisabled()
})

test('PDF dodávateľa: telo blízko 10 MB prejde proxy aj kontrolou, nad 10 MB 413 so slovenskou hláškou', async ({ page }) => {
  await otvorStranku(page, `/zakazky/${zakazkaId}`)
  const origin = new URL(page.url()).origin
  const pdf = (bajtov: number) => Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(bajtov - 9, 0x20)])
  const posli = (bajtov: number) =>
    page.request.post('/api/ai/import', {
      multipart: { modul: 'stavba-praca', pdf: { name: 'ponuka.pdf', mimeType: 'application/pdf', buffer: pdf(bajtov) } },
      headers: { origin },
    })
  // 10 MB − 1 kB: celé telo je nad predvoleným limitom proxy Next.js (10 MiB) – musí prejsť celé
  const takmer = await posli(10 * 1024 * 1024 - 1024)
  expect(takmer.status()).toBe(200)
  expect(takmer.headers()['content-type']).toContain('application/x-ndjson')
  const prilis = await posli(10 * 1024 * 1024 + 1)
  expect(prilis.status()).toBe(413)
  expect(await prilis.json()).toEqual({ stav: 'chyba', sprava: 'PDF je príliš veľké (najviac 10 MB).' })
})

test('verzie: odoslanie uzamkne Stavbu, nová verzia, porovnanie po zmene jednej ceny, staršia verzia iba na čítanie', async ({ page }) => {
  test.setTimeout(120_000)
  await otvorStranku(page, `/zakazky/${zakazkaId}`)
  await otvorPrehlad(page)
  await karta(page).getByRole('button', { name: `Verzie (1) – ${nazov}` }).click()
  const verzie = karta(page).locator('[data-rz="verzie"]')
  await expect(verzie.locator('li[data-verzia="1"]')).toContainText('rozpracovaná')
  await expect(verzie.locator('li[data-verzia="1"]')).toContainText('otvorená')

  // odoslanie s potvrdením
  await verzie.getByRole('button', { name: 'Odoslať verziu' }).click()
  const potvrdenie = verzie.getByRole('alertdialog')
  await expect(potvrdenie).toContainText('Odoslať verziu 1 klientovi?')
  await expect(potvrdenie).toContainText('Verzia sa uzamkne')
  await potvrdenie.getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
  await expect(verzie.getByRole('status').filter({ hasText: 'Verzia 1 je odoslaná a uzamknutá.' })).toBeVisible()
  await expect(verzie.locator('li[data-verzia="1"]')).toContainText('odoslaná')
  await expect(verzie.locator('li[data-verzia="1"]')).toContainText(/E2E Rozpočtár/)
  await expect(verzie.getByRole('button', { name: 'Odoslať verziu' })).toHaveCount(0)

  // Stavba odoslanej verzie je iba na čítanie
  await otvorStranku(page, '/modul/stavba-praca')
  await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Táto verzia rozpočtu je odoslaná a je iba na čítanie.' })).toBeVisible()
  const editovatelne = await page
    .locator('[data-rz="konfigurator"]')
    .locator('input, textarea')
    .evaluateAll((polia) => polia.filter((el) => !(el as HTMLInputElement).readOnly && !(el as HTMLInputElement).disabled).length)
  expect(editovatelne).toBe(0)

  // nová verzia (kópia) je otvorená na úpravy
  await otvorPrehlad(page)
  await karta(page).getByRole('button', { name: `Verzie (1) – ${nazov}` }).click()
  await verzie.getByRole('button', { name: /^Nová verzia/ }).click()
  await expect(verzie.getByRole('status').filter({ hasText: 'Vytvorená verzia 2' })).toBeVisible()
  await expect(verzie.locator('li[data-verzia="2"]')).toContainText('rozpracovaná')
  await expect(verzie.locator('li[data-verzia="2"]')).toContainText('otvorená')

  // zmena jednej ceny v novej verzii: nákup chýbajúcej položky
  await otvorStranku(page, '/modul/stavba-praca')
  await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toBeVisible()
  await page.locator('[data-rz="ovl"]').getByRole('button', { name: /^4\spoložky bez ceny/ }).click()
  await page.keyboard.type('50')
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-rz="ovl"]').getByRole('button', { name: /^3\spoložky bez ceny/ })).toBeVisible()
  await expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene')

  // porovnanie verzií
  await otvorPrehlad(page)
  await karta(page).getByRole('button', { name: `Verzie (2) – ${nazov}` }).click()
  await verzie.getByRole('group', { name: 'Porovnanie verzií' }).getByRole('button', { name: 'Porovnať' }).click()
  const porovnanie = verzie.locator('[data-rz="porovnanie"]')
  await expect(porovnanie).toContainText('Verzia 1 → Verzia 2')
  await expect(porovnanie).toContainText('Zmenené položky (1)')
  await expect(porovnanie).toContainText('Montáž rozvodov - vzduchotechnika')
  await expect(porovnanie).toContainText(/Nákup \/ MJ: — → 50,00\s€/)
  await expect(porovnanie).toContainText(/\+120,00\s€/)
  await expect(porovnanie).toContainText('Stavba – práca')

  // staršia verzia sa otvorí iba na prezretie
  await verzie.getByRole('button', { name: 'Otvoriť verziu 1' }).click()
  await expect(page).toHaveURL(/\/$/)
  // viditeľné označenie verzie iba na čítanie (riadok zákazky na rozcestníku)
  await expect(hero(page)).toContainText(`Zákazka ${nazov} · verzia 1 · odoslaná`)
  await otvorStranku(page, '/zhrnutie')
  await expect(page.getByRole('status').filter({ hasText: /iba na čítanie/ })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Prenesenie daňovej povinnosti' })).toBeDisabled()
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('čitateľ vidí zákazky a verzie, ale nezakladá, neupravuje, nearchivuje ani neodosiela', async ({ page }) => {
    await otvorPrehlad(page)
    await expect(karta(page)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Založiť zákazku' })).toHaveCount(0)
    await expect(karta(page).getByRole('button', { name: /^Upraviť/ })).toHaveCount(0)
    await expect(karta(page).getByRole('button', { name: /^Archivovať/ })).toHaveCount(0)
    await karta(page).getByRole('button', { name: `Verzie (1) – ${nazov}` }).click()
    const verzie = karta(page).locator('[data-rz="verzie"]')
    await expect(verzie.locator('li[data-verzia="1"]')).toBeVisible()
    await expect(verzie.getByRole('button', { name: 'Odoslať verziu' })).toHaveCount(0)
    await expect(verzie.getByRole('button', { name: /^Nová verzia/ })).toHaveCount(0)
  })
})
