import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { obnovNastavenia } from './priprava/databaza'
import { pockajNaHydrataciu } from './priprava/hydratacia'
import { prihlasenyAko } from './priprava/k4'
import { castObrazovky, overBox, pocetHlavnychTlacidiel } from './priprava/k4-nastavenia'
import { iba1440, otvorSpravu, overBezPretecenia, sledujChyby } from './priprava/k4-sprava'
import { expect, test } from './priprava/test'

/**
 * Správa · Firmy a ponuka s **jedinou firmou** (stav po migrácii 0014) vo Vzhľade B (§4.7, iba Admin) – obrazovka ako
 * do kola k9: časti s nadpisom a boxom – Údaje firmy (hlášky pri poliach), Logo (PNG, SVG → PNG, nepodporovaný typ,
 * odstránenie), Texty ponuky (platnosť s hláškou pri poli) a ukážkové PDF (`?firma=<id>`); chýbajúce údaje ohlási tiché
 * upozornenie hore. PDF ponuky obsahuje uložené údaje aj texty, História zmien ich ukáže čitateľne. Časti zdieľajú
 * verziu riadku firmy (uloženie jednej nekonfliktuje s druhou), súbežná úprava z iného okna ponúkne „Načítať znova“.
 * Viac firiem a VIES pri firme: k9-sprava-firmy.spec.ts. Testy po sebe vrátia firmy a nastavenia (`obnovNastavenia`).
 */

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40"><rect width="120" height="40" rx="8" fill="#3550E6"/></svg>')
const FIRMA = { nazov: 'E2E Rekonštrukcie s. r. o.', adresa: 'Hlavná 12, 811 01 Bratislava', ico: '36123456', dic: '2021234567', icDph: 'SK2021234567' }
const NB = '[\\s\\u00A0]'

/** Text PDF ponuky aktívnej zákazky (pdftotext); `adresa` = napr. ukážkové PDF firmy. */
async function textPdf(page: Page, adresa = '/api/export/pdf'): Promise<string> {
  const odpoved = await page.request.get(adresa)
  expect(odpoved.status()).toBe(200)
  const priecinok = mkdtempSync(join(tmpdir(), 'macguyver-e2e-firma-'))
  try {
    const subor = join(priecinok, 'ponuka.pdf')
    writeFileSync(subor, await odpoved.body())
    return execFileSync('pdftotext', ['-raw', '-enc', 'UTF-8', subor, '-'], { encoding: 'utf8' }).replace(/[\s ]+/g, ' ')
  } finally {
    rmSync(priecinok, { recursive: true, force: true })
  }
}

const chybajuce = (page: Page) => page.locator('[data-rz="chybajuce-udaje"]')

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))
  test.afterEach(() => obnovNastavenia())

  test('údaje firmy s hláškou pri poli a logo → PDF ich obsahuje, upozornenie hore zmizne', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    test.slow()
    const chyby = sledujChyby(page)
    await obnovNastavenia()
    await otvorSpravu(page, 'firma')
    await pockajNaHydrataciu(page)
    for (const nadpis of ['Údaje firmy', 'Logo', 'Texty ponuky', 'Ukážka ponuky']) {
      await expect(page.getByRole('heading', { level: 2, name: nadpis, exact: true })).toBeVisible()
    }
    await expect(chybajuce(page)).toContainText('V ponuke zatiaľ chýba: logo, názov firmy, adresa, IČO, DIČ a IČ DPH.')
    // s jedinou firmou nikde otázka na firmu: žiadny zoznam ani blok predvolenej – iba nenápadne „Pridať ďalšiu firmu“
    await expect(page.getByRole('table', { name: 'Firmy' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Nastaviť ako predvolenú' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Pridať ďalšiu firmu' })).toBeVisible()
    const ukazka = page.locator('[data-rz="ukazkove-pdf"]')
    await expect(ukazka).toHaveAttribute('href', /^\/api\/export\/pdf\?firma=[0-9a-f-]{36}$/)
    const adresaUkazky = (await ukazka.getAttribute('href')) as string
    const pred = await textPdf(page, adresaUkazky)
    for (const t of ['[NÁZOV FIRMY]', '[IČO]', '[LOGO FIRMY]']) expect(pred).toContain(t)

    const formular = page.getByRole('form', { name: 'Údaje firmy' })
    // neplatné DIČ: hláška pri poli a focus naň, nič sa neuloží
    await formular.getByLabel('DIČ').fill('123')
    await formular.getByRole('button', { name: 'Uložiť údaje firmy' }).click()
    await expect(formular.getByLabel('DIČ')).toHaveAttribute('aria-invalid', 'true')
    await expect(formular.getByLabel('DIČ')).toBeFocused()
    await expect(formular.getByLabel('DIČ')).toHaveAccessibleDescription(/DIČ má 10 číslic/)

    await formular.getByLabel('Názov firmy').fill(FIRMA.nazov)
    await formular.getByLabel('Adresa').fill(FIRMA.adresa)
    await formular.getByLabel('IČO').fill(FIRMA.ico)
    await formular.getByLabel('DIČ').fill(FIRMA.dic)
    await formular.getByLabel('IČ DPH').fill(FIRMA.icDph)
    await expect(formular.locator('[data-rz="neulozene"]')).toBeVisible()
    await formular.getByRole('button', { name: 'Uložiť údaje firmy' }).click()
    await expect(formular.getByRole('status').filter({ hasText: 'Údaje firmy sú uložené' })).toBeVisible()
    await expect(formular.locator('[data-rz="neulozene"]')).toHaveCount(0)
    await expect(chybajuce(page)).toContainText('V ponuke zatiaľ chýba: logo.')
    await expect(chybajuce(page)).not.toContainText('IČO')

    // logo PNG – nahrá sa hneď po výbere súboru (výber súboru po slovensky)
    const logo = page.getByLabel('Nahrať logo')
    await expect(logo).toHaveAccessibleDescription(/Nie je vybraný žiadny súbor$/)
    await logo.setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG })
    await expect(page.locator('img[data-rz="logo-firmy"]')).toHaveAttribute('src', /^data:image\/png;base64,/)
    await expect(chybajuce(page)).toBeEmpty()

    const po = await textPdf(page, adresaUkazky)
    // ponuka aktívnej zákazky (firma zákazky = jediná firma) má tie isté údaje
    expect(await textPdf(page)).toContain(FIRMA.nazov)
    for (const t of [FIRMA.nazov, `IČO ${FIRMA.ico}`, `DIČ ${FIRMA.dic}`, `IČ DPH ${FIRMA.icDph}`, 'Hlavná 12']) expect(po).toContain(t)
    for (const t of ['[NÁZOV FIRMY]', '[ADRESA FIRMY]', '[IČO]', '[DIČ]', '[IČ DPH]', '[LOGO FIRMY]']) expect(po).not.toContain(t)

    // SVG uloží server ako PNG; nepodporovaný typ ukáže hlášku
    await page.getByLabel('Nahradiť logo').setInputFiles({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: SVG })
    await expect(page.locator('#logo').getByRole('status').filter({ hasText: 'Logo je uložené.' })).toBeVisible()
    await expect(page.locator('img[data-rz="logo-firmy"]')).toHaveAttribute('src', /^data:image\/png;base64,/)
    await page.getByLabel('Nahradiť logo').setInputFiles({ name: 'logo.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') })
    await expect(page.locator('#logo').getByRole('status').filter({ hasText: 'Logo musí byť obrázok JPEG, PNG, WebP alebo SVG.' })).toBeVisible()

    // po obnovení stránky ostane uložené; odstránenie loga vráti upozornenie
    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(page.getByRole('form', { name: 'Údaje firmy' }).getByLabel('IČO')).toHaveValue(FIRMA.ico)
    await page.getByRole('button', { name: 'Odstrániť logo' }).click()
    await expect(page.locator('[data-rz="bez-loga"]')).toBeVisible()
    await expect(chybajuce(page)).toContainText('V ponuke zatiaľ chýba: logo.')
    expect(chyby).toEqual([])
  })

  test('texty ponuky: hláška pri poli, uloženie → PDF a História zmien; Údaje firmy sa potom uložia bez konfliktu', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    test.slow()
    await obnovNastavenia()
    const uvod = `E2E úvod ponuky ${Date.now().toString(36)}: ďakujeme za záujem.`
    await otvorSpravu(page, 'firma')
    await pockajNaHydrataciu(page)
    const texty = page.getByRole('form', { name: 'Texty ponuky' })
    const platnost = texty.getByLabel('Platnosť ponuky')
    await expect(platnost).toHaveValue('30')
    await platnost.fill('0')
    await texty.getByRole('button', { name: 'Uložiť texty ponuky' }).click()
    await expect(platnost).toHaveAttribute('aria-invalid', 'true')
    await expect(platnost).toBeFocused()
    await expect(platnost).toHaveAccessibleDescription('Platnosť ponuky je celé číslo dní od 1 do 365.')
    await platnost.fill('45')
    await texty.getByLabel('Úvod').fill(uvod)
    await texty.getByRole('button', { name: 'Uložiť texty ponuky' }).click()
    await expect(texty.getByRole('status').filter({ hasText: 'Texty ponuky sú uložené.' })).toBeVisible()

    // spoločná verzia riadku firmy: Údaje firmy sa uložia bez konfliktu
    const firma = page.getByRole('form', { name: 'Údaje firmy' })
    await firma.getByLabel('Názov firmy').fill(FIRMA.nazov)
    await firma.getByRole('button', { name: 'Uložiť údaje firmy' }).click()
    await expect(firma.getByRole('status').filter({ hasText: 'Údaje firmy sú uložené' })).toBeVisible()

    // PDF ponuky obsahuje úvod
    expect(await textPdf(page)).toContain(uvod)

    // História zmien: texty ponuky čitateľne
    await otvorSpravu(page, 'historia', '?druh=firmy')
    const zaznamy = page.getByRole('table', { name: 'Zmeny' }).locator('tbody > tr')
    await expect(zaznamy.filter({ hasText: 'Úvod ponuky' }).first()).toContainText(uvod.slice(0, 40))
    await expect(zaznamy.filter({ hasText: 'Platnosť ponuky' }).first()).toContainText(new RegExp(`45${NB}dní`))
    await expect(zaznamy.filter({ hasText: 'Texty ponuky firmy' }).first()).toBeVisible()

    // po obnovení stránky ostane uložené
    await otvorSpravu(page, 'firma')
    await expect(page.getByRole('form', { name: 'Texty ponuky' }).getByLabel('Úvod')).toHaveValue(uvod)
  })

  test('súbežná úprava z iného okna: „Načítať znova“ načíta čerstvé údaje a uloženie potom prejde', async ({ page, context }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    await obnovNastavenia()
    await otvorSpravu(page, 'firma')
    await pockajNaHydrataciu(page)

    const druhe = await context.newPage()
    await otvorSpravu(druhe, 'firma')
    await pockajNaHydrataciu(druhe)
    const firmaDruhe = druhe.getByRole('form', { name: 'Údaje firmy' })
    await firmaDruhe.getByLabel('Názov firmy').fill(FIRMA.nazov)
    await firmaDruhe.getByRole('button', { name: 'Uložiť údaje firmy' }).click()
    await expect(firmaDruhe.getByRole('status').filter({ hasText: 'Údaje firmy sú uložené' })).toBeVisible()
    await druhe.close()

    const texty = page.getByRole('form', { name: 'Texty ponuky' })
    await texty.getByLabel('Záver').fill('E2E záver')
    await texty.getByRole('button', { name: 'Uložiť texty ponuky' }).click()
    await expect(texty.getByRole('status').filter({ hasText: /medzitým zmenil E2E Admin/ })).toBeVisible()
    await texty.getByRole('button', { name: 'Načítať znova' }).click()
    await expect(texty.getByRole('status').filter({ hasText: 'Texty sú načítané znova.' })).toBeVisible()
    // čerstvé údaje firmy z druhého okna prevzala aj nezmenená časť Údaje firmy
    await expect(page.getByRole('form', { name: 'Údaje firmy' }).getByLabel('Názov firmy')).toHaveValue(FIRMA.nazov)
    await expect(texty.getByLabel('Záver')).toHaveValue('')
    await texty.getByLabel('Záver').fill('E2E záver')
    await texty.getByRole('button', { name: 'Uložiť texty ponuky' }).click()
    await expect(texty.getByRole('status').filter({ hasText: 'Texty ponuky sú uložené.' })).toBeVisible()
  })
})

for (const [nazov, rola] of [
  ['Rozpočtár', 'rozpoctar'],
  ['Len na čítanie', 'citatel'],
] as const) {
  test.describe(nazov, () => {
    test.use(prihlasenyAko(rola))

    test('Firmu a ponuku nevidí', async ({ page }, testInfo) => {
      test.skip(!iba1440(testInfo.project.name), 'oprávnenie nezávisí od šírky okna')
      await otvorSpravu(page, 'firma')
      await expect(page.getByText('Nemáte oprávnenie')).toBeVisible()
      await expect(page.getByRole('form', { name: 'Údaje firmy' })).toHaveCount(0)
    })
  })
}

test.describe('rozloženie', () => {
  test.use(prihlasenyAko('admin'))

  test('časti v boxoch: formuláre vľavo, Logo a Ukážka od 1 280 px v úzkom stĺpci vpravo; bez vodorovného posuvu', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorSpravu(page, 'firma')
    await pockajNaHydrataciu(page)
    await overBezPretecenia(page)
    // box = biela plocha s rámikom 1 px a polomerom 12 px (formulár je v ňom, pätka cez celú šírku boxu)
    for (const meno of ['Údaje firmy', 'Texty ponuky']) await overBox(page.getByRole('form', { name: meno }).locator('..'))
    await overBox(castObrazovky(page, 'Logo').locator(':scope > div').last())
    const udaje = await castObrazovky(page, 'Údaje firmy').boundingBox()
    const logo = await castObrazovky(page, 'Logo').boundingBox()
    expect(udaje && logo).toBeTruthy()
    if (udaje && logo) {
      if ((page.viewportSize()?.width ?? 0) >= 1280) expect(logo.x).toBeGreaterThan(udaje.x + udaje.width)
      else expect(logo.y).toBeGreaterThan(udaje.y)
    }
    // pokojná obrazovka: kým nie je čo uložiť, žiadne hlavné tlačidlo
    await expect.poll(() => pocetHlavnychTlacidiel(page)).toBe(0)
    await page.getByRole('form', { name: 'Údaje firmy' }).getByLabel('Názov firmy').fill('E2E zmena')
    await expect.poll(() => pocetHlavnychTlacidiel(page)).toBe(1)
    expect(chyby).toEqual([])
  })
})
