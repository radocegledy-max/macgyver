import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { archivujTestovaciuZakazku, archivujZakazkyPodlaNazvu, zalozZakazkuZoVzoru } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { overModalnePotvrdenie } from './priprava/potvrdenie'
import { STAV_PRIHLASENIA } from './priprava/stav'
import { zvacsenyZosit } from '../lib/testy/velky-excel.ts'

// Prehľad zákaziek (R34, evidencia z Konceptu 2) a detail zákazky: zoznam, aktivácia kliknutím na názov, založenie
// zo vzoru, úprava klienta a archivácia v detaile, import z Excelu s náhľadom, odoslanie verzie (Stavba potom iba na
// čítanie), nová verzia, porovnanie verzií po zmene jednej ceny, rola Len na čítanie. Filtre, hľadanie, triedenie
// a zmenu stavu testuje e2e/zakazky-evidencia.spec.ts. Každý test má vlastnú kópiu vzorovej zákazky.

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

/** Riadok zákazky v evidencii podľa názvu. */
const karta = (page: Page, n = nazov) =>
  page.locator('li[data-zakazka]').filter({ has: page.locator('span', { hasText: new RegExp(`^${unikni(n)}$`) }) })
/** Názov zákazky v riadku = tlačidlo aktivácie („otvoriť do práce“). */
const tlacidloKarty = (page: Page, n = nazov) => karta(page, n).getByRole('button').first()
/** Detail zákazky tejto testovacej zákazky. */
async function otvorDetail(page: Page) {
  await otvorStranku(page, `/zakazky/${zakazkaId}`)
  await expect(page.getByRole('heading', { level: 1, name: nazov })).toBeVisible()
  await pockajNaHydrataciu(page)
}
const hero = (page: Page) => page.locator('[data-rz="hub"]')
/** Riadok zákazky nad nadpisom rozcestníka: „Zákazka 2026-007 · <názov> · verzia 1“ (číslo pridelí databáza). */
const riadokZakazky = (n: string, dalej = '') => new RegExp(`Zákazka \\d{4}-\\d{3,} · ${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} · verzia\\s1${dalej}`)

async function otvorPrehlad(page: Page) {
  await otvorStranku(page, '/zakazky')
  await expect(page.getByRole('heading', { level: 1, name: 'Prehľad zákaziek' })).toBeVisible()
}

const VZOR = '5a0e1c2d-7f3b-4c1a-9e2d-000000000001'

test('zoznam so skloňovaným počtom, zástupné texty klienta; klik na názov aktivuje zákazku a otvorí rozcestník', async ({ page }) => {
  // aktívna je vzorová zákazka (bez cookie by bola aktívna naposledy zmenená = práve založená kópia)
  await otvorStranku(page, `/zakazky/${VZOR}/otvorit`)
  await otvorPrehlad(page)
  await expect(page.locator('[data-rz="pocet-zakaziek"]')).toHaveText(/^\d+\s(zákazka|zákazky|zákaziek)$/)
  await expect(karta(page)).toContainText('[KLIENT] · [ADRESA]')
  await expect(karta(page)).toContainText('Rozpracovaná')
  await expect(karta(page)).toContainText(/66\s131,21\s€/)
  await expect(karta(page)).toContainText(/10\s659,20\s€/)
  await expect(karta(page)).not.toContainText('otvorená')
  await expect(karta(page).getByRole('link', { name: `Detail – ${nazov}` })).toHaveAttribute('href', `/zakazky/${zakazkaId}`)
  await tlacidloKarty(page).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(hero(page)).toContainText(riadokZakazky(nazov))
  // aktívna zákazka je v prehľade vyznačená
  await otvorPrehlad(page)
  await expect(karta(page)).toContainText('otvorená')
  await expect(tlacidloKarty(page)).toHaveAttribute('aria-current', 'true')
})

test('jeden vstup: „Nová zákazka“ (tlačidlo, navigácia, Ctrl K) otvorí ten istý formulár so 4 zdrojmi; sprievodca s AI má cestu späť', async ({ page }) => {
  await otvorPrehlad(page)
  await pockajNaHydrataciu(page)
  const main = page.getByRole('main')
  await expect(main.getByRole('link', { name: /Nový rozpočet/ })).toHaveCount(0)
  await expect(main.getByRole('button', { name: 'Založiť zákazku' })).toHaveCount(0)
  await main.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
  const formular = page.locator('[data-rz="nova-zakazka"]')
  await expect(formular.getByRole('group', { name: 'Zdroj zákazky' }).getByRole('button')).toHaveText(['Prázdna', 'Zo vzoru', 'Z Excelu', 'S AI sprievodcom'])
  await expect(formular.getByRole('button', { name: 'Prázdna' })).toHaveAttribute('aria-pressed', 'true')
  await expect(formular.getByLabel('Názov zákazky')).toBeFocused()
  await formular.getByRole('button', { name: 'Zrušiť' }).click()
  await expect(formular).toHaveCount(0)

  // navigácia – aj na už otvorenom prehľade
  await page.getByRole('navigation', { name: 'Obrazovky' }).filter({ visible: true }).getByRole('link', { name: 'Nová zákazka', exact: true }).click()
  await expect(page).toHaveURL(/\/zakazky\?nova=1$/)
  await expect(formular).toBeVisible()
  await expect(formular.getByRole('button', { name: 'Prázdna' })).toHaveAttribute('aria-pressed', 'true')

  // S AI sprievodcom: jedna veta, bez polí, odkaz na sprievodcu; zo sprievodcu cesta späť na formulár
  await formular.getByRole('button', { name: 'S AI sprievodcom' }).click()
  await expect(formular.locator('[data-rz="popis-zdroja"]')).toContainText('AI navrhne konfigurátory, výmery a odhad sumy')
  await expect(formular.getByLabel('Názov zákazky')).toHaveCount(0)
  await formular.getByRole('link', { name: 'Otvoriť sprievodcu' }).click()
  await expect(page).toHaveURL(/\/novy$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Sprievodca s AI plánom' })).toBeVisible()
  await page.getByRole('link', { name: 'Späť na novú zákazku' }).click()
  await expect(page).toHaveURL(/\/zakazky\?nova=1$/)
  await expect(formular).toBeVisible()

  // paleta Ctrl K z inej obrazovky
  await otvorStranku(page, '/vymery')
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog', { name: 'Hľadať' })
  await dialog.getByRole('combobox').fill('nová zákazka')
  await expect(dialog.getByRole('option', { selected: true })).toContainText('Nová zákazka')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/zakazky\?nova=1$/)
  await expect(formular).toBeVisible()
})

test('založenie zákazky zo vzoru otvorí jej rozcestník (bez súm); zlaté súčty sú v Zhrnutí', async ({ page }) => {
  const novy = `E2E Nová ${test.info().project.name} zo vzoru`
  await otvorPrehlad(page)
  await pockajNaHydrataciu(page)
  await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
  const formular = page.locator('[data-rz="nova-zakazka"]')
  // predvolená je prázdna zákazka (ponuka sa skladá z cenníka); vzor sa volí výslovne
  await expect(formular.getByRole('button', { name: 'Prázdna' })).toHaveAttribute('aria-pressed', 'true')
  await formular.getByRole('button', { name: 'Zo vzoru' }).click()
  await formular.getByRole('button', { name: 'Založiť zákazku' }).click()
  await expect(formular.getByRole('status')).toContainText('Zadajte názov zákazky.')
  await formular.getByLabel('Názov zákazky').fill(novy)
  await formular.getByRole('button', { name: 'Založiť zákazku' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(hero(page)).toContainText(riadokZakazky(novy))
  await expect(hero(page)).not.toContainText('€')
  await otvorStranku(page, '/zhrnutie')
  await expect(page.locator('[data-rz="zhrnutie"] [data-stat="Spolu bez DPH"] p').nth(1)).toHaveText(/^66\s131,21\s€$/)
})

test('detail: úprava názvu a klienta (meno, adresa, e-mail, telefón)', async ({ page }) => {
  await otvorDetail(page)
  const klient = page.locator('[data-rz="klient-zakazky"]')
  await klient.getByRole('button', { name: `Upraviť – ${nazov}` }).click()
  const formular = klient.getByRole('form', { name: `Upraviť zákazku ${nazov}` })
  await formular.getByLabel('Klient', { exact: true }).fill('Ján Novák')
  await formular.getByLabel('Adresa', { exact: true }).fill('Hlavná 1, Bratislava')
  await formular.getByLabel('E-mail', { exact: true }).fill('jan.novak@example.sk')
  await formular.getByLabel('Telefón', { exact: true }).fill('+421 900 123 456')
  await formular.getByRole('button', { name: 'Uložiť' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'sú uložené' })).toBeVisible()
  await expect(klient).toContainText('Ján Novák')
  await expect(klient).toContainText('jan.novak@example.sk')
  await expect(page.getByRole('main')).toContainText('verzia 1 · Ján Novák · Hlavná 1, Bratislava')
  await page.reload()
  await pockajNaHydrataciu(page)
  await klient.getByRole('button', { name: `Upraviť – ${nazov}` }).click()
  await expect(klient.getByLabel('E-mail', { exact: true })).toHaveValue('jan.novak@example.sk')
  await expect(klient.getByLabel('Telefón', { exact: true })).toHaveValue('+421 900 123 456')
  // v evidencii klient a adresa pod názvom
  await otvorPrehlad(page)
  await expect(karta(page)).toContainText('Ján Novák · Hlavná 1, Bratislava')
})

test('archivácia v detaile skryje zákazku, „Vrátiť“ aj „Obnoviť“ ju vrátia', async ({ page }) => {
  await otvorDetail(page)
  await page.getByRole('button', { name: 'Archivovať zákazku' }).click()
  const hlaska = page.getByRole('status').filter({ hasText: `Zákazka „${nazov}“ je archivovaná` })
  await expect(hlaska).toBeVisible()
  await hlaska.getByRole('button', { name: 'Vrátiť' }).click()
  await expect(page.getByRole('status').filter({ hasText: `Zákazka „${nazov}“ je späť v prehľade.` })).toBeVisible()
  await otvorPrehlad(page)
  await expect(karta(page)).toHaveCount(1)
  // archivovať znova a obnoviť zo zoznamu archivovaných
  await otvorDetail(page)
  await page.getByRole('button', { name: 'Archivovať zákazku' }).click()
  // potvrdenie servera (hláška aj štítok z obnovených dát) – nie text „archivovaná“, ktorý má už zoznam Posledné zmeny
  // z prvej archivácie („Zákazka archivovaná“); test by inak odišiel na prehľad skôr, než server zákazku archivuje
  await expect(page.getByRole('status').filter({ hasText: `Zákazka „${nazov}“ je archivovaná` })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Obnoviť zákazku' })).toBeVisible()
  await otvorPrehlad(page)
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
  await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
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
  await expect(hero(page)).toContainText(riadokZakazky(novy))
})

test('import z Excelu nad 1 MB prejde (limit tela 10 MB); nad 10 MB slovenská hláška ešte pred odoslaním', async ({ page }) => {
  const velky = await zvacsenyZosit(readFileSync('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))
  expect(velky.length).toBeGreaterThan(1024 * 1024)
  await otvorPrehlad(page)
  await pockajNaHydrataciu(page)
  await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
  const formular = page.locator('[data-rz="nova-zakazka"]')
  await formular.getByRole('button', { name: 'Z Excelu' }).click()
  await expect(formular).toContainText('najviac 10 MB')
  await formular.getByLabel('Názov zákazky').fill(`E2E Nová ${test.info().project.name} veľký Excel`)
  const subor = formular.getByLabel('Súbor Excelu')
  await expect(subor.locator('..')).toContainText('Nie je vybraný žiadny súbor')
  await subor.setInputFiles({ name: 'velky.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: velky })
  await expect(subor.locator('..')).toContainText('velky.xlsx')
  await formular.getByRole('button', { name: 'Skontrolovať súbor' }).click()
  const nahlad = formular.locator('[data-rz="nahlad-importu"]')
  await expect(nahlad).toContainText(/velky\.xlsx · 365\spoložiek · 18\shárkov/, { timeout: 30_000 })
  await expect(nahlad).toContainText(/66\s131,21\s€/)
  // nad 10 MB: hláška hneď po výbere, súbor sa neodošle
  await formular.getByRole('button', { name: 'Iný súbor' }).click()
  await expect(subor.locator('..')).toContainText('Nie je vybraný žiadny súbor')
  await subor.setInputFiles({ name: 'prilis.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.alloc(10 * 1024 * 1024 + 1) })
  await expect(formular.getByRole('status').filter({ hasText: 'Súbor je väčší ako 10 MB.' })).toBeVisible()
  await expect(formular.getByRole('button', { name: 'Skontrolovať súbor' })).toBeDisabled()
})

test('PDF dodávateľa: telo blízko 10 MB prejde proxy aj kontrolou, nad 10 MB 413 so slovenskou hláškou', async ({ page }) => {
  await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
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
  await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
  await otvorDetail(page)
  const verzie = page.locator('[data-rz="verzie"]')
  await expect(verzie.locator('li[data-verzia="1"]')).toContainText('rozpracovaná')
  await expect(verzie.locator('li[data-verzia="1"]')).toContainText('otvorená')

  // odoslanie s potvrdením (modálne: pasca focusu, Esc a Zrušiť vrátia focus na „Odoslať verziu“)
  const odoslat = verzie.getByRole('button', { name: 'Odoslať verziu' })
  await odoslat.click()
  const potvrdenie = verzie.getByRole('alertdialog')
  await overModalnePotvrdenie(page, potvrdenie, {
    nazov: 'Odoslať verziu 1 klientovi?',
    popis: /^Verzia sa uzamkne: položky, ceny, výmery ani DPH v nej už nepôjde zmeniť/,
    tlacidla: ['Odoslať a uzamknúť', 'Zrušiť'],
  })
  await page.keyboard.press('Escape')
  await expect(potvrdenie).toHaveCount(0)
  await expect(odoslat).toBeFocused()
  await odoslat.click()
  await potvrdenie.getByRole('button', { name: 'Zrušiť' }).click()
  await expect(potvrdenie).toHaveCount(0)
  await expect(odoslat).toBeFocused()
  await odoslat.click()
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

  // vydaná ponuka: verzia 1 s PDF tej verzie
  await otvorDetail(page)
  const vydane = page.locator('[data-rz="vydane-ponuky"]')
  await expect(vydane.locator('li[data-vydana="1"]')).toContainText(/66\s131,21\s€/)
  await expect(vydane.locator('li[data-vydana="1"]')).toContainText('E2E Rozpočtár')

  // nová verzia (kópia) je otvorená na úpravy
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
  await otvorDetail(page)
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
  await expect(hero(page)).toContainText(riadokZakazky(nazov, ' · odoslaná'))
  await otvorStranku(page, '/zhrnutie')
  await expect(page.getByRole('status').filter({ hasText: /iba na čítanie/ })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Prenesenie daňovej povinnosti' })).toBeDisabled()
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('čitateľ vidí zákazky, detail a verzie, ale nezakladá, nemení stav, neupravuje, nearchivuje ani neodosiela', async ({ page }) => {
    await otvorPrehlad(page)
    await expect(karta(page)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Nová zákazka', exact: true })).toHaveCount(0)
    await expect(karta(page).locator('select')).toHaveCount(0)
    await expect(karta(page)).toContainText('Rozpracovaná')
    await otvorDetail(page)
    await expect(page.getByRole('button', { name: /^Upraviť/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Archivovať/ })).toHaveCount(0)
    await expect(page.locator('[data-rz="stav-zakazky"]')).toHaveCount(0)
    const verzie = page.locator('[data-rz="verzie"]')
    await expect(verzie.locator('li[data-verzia="1"]')).toBeVisible()
    await expect(verzie.getByRole('button', { name: 'Odoslať verziu' })).toHaveCount(0)
    await expect(verzie.getByRole('button', { name: /^Nová verzia/ })).toHaveCount(0)
  })
})
