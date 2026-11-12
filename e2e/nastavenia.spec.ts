import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { aiZakazky, archivujZakazkyPodlaNazvu, obnovNastavenia, zalozTestovaciuZakazku, zalozZakazkuZoVzoru } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { BEZ_PRIHLASENIA, HESLO_E2E, POUZIVATELIA_E2E, STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Nastavenia (iba Admin), pätička shellu, paleta Ctrl K a Môj účet v shelli (R20).
 * Testy, ktoré menia Nastavenia, ich na konci vrátia (obnovNastavenia) – ostatné testy rátajú s DPH 23 % a bez minima.
 * Funkčné toky bežia iba v desk-1440; rozloženie obrazoviek správy pri 1 440 / 1 024 / 390 px vo všetkých projektoch.
 */

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40"><rect width="120" height="40" rx="8" fill="#5B74FF"/></svg>')
const FIRMA = { nazov: 'E2E Rekonštrukcie s. r. o.', adresa: 'Hlavná 12, 811 01 Bratislava', ico: '36123456', dic: '2021234567', icDph: 'SK2021234567' }

const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')

/** Chyby konzoly, výnimky stránky a porušenia CSP počas testu. */
function sledujChyby(page: Page): string[] {
  const chyby: string[] = []
  page.on('console', (s) => {
    if (s.type() === 'error') chyby.push(s.text())
  })
  page.on('pageerror', (e) => chyby.push(e.message))
  void page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`Content-Security-Policy: ${e.violatedDirective} ${e.blockedURI}`))
  })
  return chyby
}

async function textPdf(page: Page): Promise<string> {
  const odpoved = await page.request.get('/api/export/pdf')
  expect(odpoved.status()).toBe(200)
  const priecinok = mkdtempSync(join(tmpdir(), 'rozpocet-e2e-nastavenia-'))
  try {
    const subor = join(priecinok, 'ponuka.pdf')
    writeFileSync(subor, await odpoved.body())
    return execFileSync('pdftotext', ['-raw', '-enc', 'UTF-8', subor, '-'], { encoding: 'utf8' }).replace(/[\s ]+/g, ' ')
  } finally {
    rmSync(priecinok, { recursive: true, force: true })
  }
}

test.describe('Admin', () => {
  test.use({ storageState: STAV_PRIHLASENIA.admin })
  test.afterEach(async () => {
    await obnovNastavenia()
  })

  test('údaje firmy a logo → PDF ich obsahuje a zástupné texty zmiznú', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    await otvorStranku(page, '/nastavenia')
    await expect(page.getByRole('heading', { level: 1, name: 'Nastavenia' })).toBeVisible()
    const chybaju = page.getByRole('list', { name: 'Chýbajúce údaje firmy' })
    await expect(chybaju.getByRole('listitem')).toHaveText(['[LOGO FIRMY]', '[NÁZOV FIRMY]', '[ADRESA FIRMY]', '[IČO]', '[DIČ]', '[IČ DPH]'])
    const pred = await textPdf(page)
    for (const t of ['[NÁZOV FIRMY]', '[IČO]', '[LOGO FIRMY]']) expect(pred).toContain(t)

    const formular = page.getByRole('form', { name: 'Údaje firmy' })
    // neplatné DIČ: hláška a nič sa neuloží
    await formular.getByLabel('DIČ').fill('123')
    await formular.getByRole('button', { name: 'Uložiť údaje firmy' }).click()
    await expect(formular.getByRole('status')).toContainText('DIČ má 10 číslic')

    await formular.getByLabel('Názov firmy').fill(FIRMA.nazov)
    await formular.getByLabel('Adresa').fill(FIRMA.adresa)
    await formular.getByLabel('IČO').fill(FIRMA.ico)
    await formular.getByLabel('DIČ').fill(FIRMA.dic)
    await formular.getByLabel('IČ DPH').fill(FIRMA.icDph)
    await formular.getByRole('button', { name: 'Uložiť údaje firmy' }).click()
    await expect(formular.getByRole('status')).toContainText('Údaje firmy sú uložené')
    await expect(chybaju.getByRole('listitem')).toHaveText(['[LOGO FIRMY]'])

    // logo PNG – náhľad hneď po výbere súboru
    await page.getByLabel('Nahrať logo').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG })
    await expect(page.locator('img[data-rz="logo-firmy"]')).toHaveAttribute('src', /^data:image\/png;base64,/)
    await expect(page.getByText('Všetky údaje firmy sú vyplnené')).toBeVisible()

    const po = await textPdf(page)
    for (const t of [FIRMA.nazov, `IČO ${FIRMA.ico}`, `DIČ ${FIRMA.dic}`, `IČ DPH ${FIRMA.icDph}`, 'Hlavná 12']) expect(po).toContain(t)
    for (const t of ['[NÁZOV FIRMY]', '[ADRESA FIRMY]', '[IČO]', '[DIČ]', '[IČ DPH]', '[LOGO FIRMY]']) expect(po).not.toContain(t)

    // SVG: server ho uloží ako PNG; nepodporovaný typ ukáže hlášku
    await page.getByLabel('Nahradiť logo').setInputFiles({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: SVG })
    await expect(page.getByRole('status').filter({ hasText: 'Logo je uložené.' })).toBeVisible()
    await expect(page.locator('img[data-rz="logo-firmy"]')).toHaveAttribute('src', /^data:image\/png;base64,/)
    await page.getByLabel('Nahradiť logo').setInputFiles({ name: 'logo.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') })
    await expect(page.getByRole('status').filter({ hasText: 'Logo musí byť obrázok PNG, JPG alebo SVG.' })).toBeVisible()

    // po obnovení stránky ostane uložené
    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(page.getByRole('form', { name: 'Údaje firmy' }).getByLabel('IČO')).toHaveValue(FIRMA.ico)
    await page.getByRole('button', { name: 'Odstrániť logo' }).click()
    await expect(chybaju.getByRole('listitem')).toHaveText(['[LOGO FIRMY]'])
    expect(chyby).toEqual([])
  })

  test('predvolená sadzba DPH sa použije pri novej zákazke', async ({ page }) => {
    iba1440()
    const nazov = 'E2E Nastavenia DPH 20'
    try {
      await otvorStranku(page, '/nastavenia')
      const rozpocty = page.getByRole('form', { name: 'Rozpočty' })
      await expect(rozpocty.getByLabel('Predvolená sadzba DPH')).toHaveValue('23')
      await rozpocty.getByLabel('Predvolená sadzba DPH').fill('20')
      await rozpocty.getByRole('button', { name: 'Uložiť rozpočty' }).click()
      await expect(rozpocty.getByRole('status')).toContainText('Nastavenia rozpočtov sú uložené')

      await otvorStranku(page, '/zakazky')
      await page.getByRole('button', { name: 'Založiť zákazku' }).click()
      const formular = page.locator('[data-rz="nova-zakazka"]')
      await formular.getByRole('button', { name: 'Prázdna' }).click()
      await formular.getByLabel('Názov zákazky').fill(nazov)
      await formular.getByRole('button', { name: 'Založiť zákazku' }).click()
      await expect(page).toHaveURL(/\/$/)
      await otvorStranku(page, '/zhrnutie')
      await expect(page.locator('[data-rz="sucty-zhrnutia"]')).toContainText(/DPH 20\s%/)
    } finally {
      await archivujZakazkyPodlaNazvu(nazov)
    }
  })

  test('minimálna prirážka vyvolá upozornenie v Stavbe', async ({ page }) => {
    iba1440()
    const nazov = 'E2E Nastavenia minimum'
    const id = await zalozZakazkuZoVzoru(nazov)
    try {
      await otvorStranku(page, `/zakazky/${id}`)
      const dlazdica = page.locator('[data-rz="hub"] [data-tile="3"]')
      await expect(dlazdica).toContainText('Hotové')
      await otvorStranku(page, '/modul/stavba-praca')
      await expect(page.locator('[data-rz="prirazka-pod-minimom"]')).toBeEmpty()

      await otvorStranku(page, '/nastavenia')
      const rozpocty = page.getByRole('form', { name: 'Rozpočty' })
      await rozpocty.getByLabel('Minimálna prirážka').fill('25')
      await rozpocty.getByRole('button', { name: 'Uložiť rozpočty' }).click()
      await expect(rozpocty.getByRole('status')).toContainText('Nastavenia rozpočtov sú uložené')

      await otvorStranku(page, '/modul/stavba-praca')
      await expect(page.locator('[data-rz="prirazka-pod-minimom"]')).toHaveText(/^Prirážka modulu je 20,0\s%, minimum je 25,0\s%\.$/)
      // rozcestník: Zdravotechnika (prirážka 10 %, bez iných upozornení) už nie je „Hotové“
      await otvorStranku(page, '/')
      await expect(dlazdica).toContainText('1 upozornenie')
    } finally {
      await archivujZakazkyPodlaNazvu(nazov)
    }
  })

  test('vypnutie AI ukáže pokojnú vetu; vypínač AI pre zákazku v úprave zákazky', async ({ page }) => {
    iba1440()
    const nazov = 'E2E Nastavenia AI zákazky'
    const id = await zalozTestovaciuZakazku(nazov)
    try {
      await otvorStranku(page, '/nastavenia')
      const ai = page.getByRole('form', { name: 'AI asistent' })
      await ai.getByRole('button', { name: 'Vypnutá' }).click()
      await ai.getByLabel('Denný limit tokenov na používateľa').fill('50 000')
      await ai.getByRole('button', { name: 'Uložiť AI' }).click()
      await expect(ai.getByRole('status')).toContainText('AI asistent je vypnutý pre celú aplikáciu.')
      await expect(page.locator('[data-rz="stav-ai"]')).toHaveText('AI asistent je v Nastaveniach vypnutý. Kontroly a výpočty fungujú ďalej.')
      // kľúč sa nikdy nezobrazí, iba stav
      await expect(page.getByText(/sk-ant-/)).toHaveCount(0)
      await page.reload()
      await pockajNaHydrataciu(page)
      await expect(page.getByRole('form', { name: 'AI asistent' }).getByRole('button', { name: 'Vypnutá' })).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByRole('form', { name: 'AI asistent' }).getByLabel('Denný limit tokenov na používateľa')).toHaveValue(/^50\s000$/)

      // AI pre jednu zákazku (Prehľad zákaziek → Upraviť) – iba Admin
      await otvorStranku(page, '/zakazky')
      const karta = page.locator(`[data-zakazka="${id}"]`)
      await karta.getByRole('button', { name: `Upraviť – ${nazov}` }).click()
      const prepinac = karta.getByLabel('AI asistent pre túto zákazku')
      await expect(prepinac).toBeChecked()
      await prepinac.uncheck()
      await karta.getByRole('button', { name: 'Uložiť' }).click()
      await expect(page.getByRole('status').filter({ hasText: 'sú uložené' })).toBeVisible()
      await expect.poll(() => aiZakazky(id)).toBe(false)
    } finally {
      await archivujZakazkyPodlaNazvu(nazov)
    }
  })

  test('pätička a paleta: Nastavenia a Používatelia pre Admina', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/zakazky')
    const pata = page.getByRole('contentinfo', { name: 'Účet' })
    await expect(pata).toContainText(`Prihlásený: ${POUZIVATELIA_E2E.admin.meno}`)
    await pata.getByRole('link', { name: 'Nastavenia' }).click()
    await expect(page).toHaveURL(/\/nastavenia$/)
    await expect(pata.getByRole('link', { name: 'Nastavenia' })).toHaveAttribute('aria-current', 'page')

    await page.keyboard.press('Control+k')
    const dialog = page.getByRole('dialog', { name: 'Hľadať' })
    await dialog.getByRole('combobox').fill('použ')
    await expect(dialog.getByRole('option')).toHaveText([/@\s*Používatelia\s*Správa/])
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/nastavenia\/pouzivatelia$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Používatelia' })).toBeVisible()
  })
})

test.describe('Rozpočtár', () => {
  test('na /nastavenia ani /nastavenia/pouzivatelia sa nedostane; pätička a paleta ich neponúkajú', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    for (const [cesta, nadpis] of [
      ['/nastavenia', 'Nastavenia'],
      ['/nastavenia/pouzivatelia', 'Používatelia'],
    ] as const) {
      const odpoved = await otvorStranku(page, cesta)
      expect(odpoved?.status()).toBe(200)
      await expect(page.getByRole('heading', { level: 1, name: nadpis })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Nemáte oprávnenie' })).toBeVisible()
      await expect(page.getByRole('form')).toHaveCount(0)
    }
    const pata = page.getByRole('contentinfo', { name: 'Účet' })
    await expect(pata).toContainText(`Prihlásený: ${POUZIVATELIA_E2E.rozpoctar.meno}`)
    await expect(pata.getByRole('link', { name: 'Môj účet' })).toBeVisible()
    await expect(pata.getByRole('link', { name: 'Nastavenia' })).toHaveCount(0)
    await expect(pata).not.toContainText('Len na čítanie')

    await page.keyboard.press('Control+k')
    const dialog = page.getByRole('dialog', { name: 'Hľadať' })
    // „nastav“ nájde iba položky modulov („Osadenie a nastavenie …“), nie Nastavenia ani Používateľov
    await dialog.getByRole('combobox').fill('nastav')
    await expect(dialog.getByRole('option').first()).toBeVisible()
    await expect(dialog.getByRole('option', { name: /Nastavenia\s*Správa/ })).toHaveCount(0)
    await dialog.getByRole('combobox').fill('použ')
    await expect(dialog.getByRole('option', { name: /Používatelia/ })).toHaveCount(0)
    await dialog.getByRole('combobox').fill('účet')
    await expect(dialog.getByRole('option', { name: /Môj účet\s*Účet/ })).toHaveCount(1)
    expect(chyby).toEqual([])
  })

  test('pätička je ovládateľná klávesnicou a pod prekrytím konfigurátora je inert', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/vymery')
    const pata = page.getByRole('contentinfo', { name: 'Účet' })
    const ucet = pata.getByRole('link', { name: 'Môj účet' })
    await ucet.focus()
    await expect(ucet).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(pata.getByRole('button', { name: 'Odhlásiť sa' })).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/ucet$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Môj účet' })).toBeVisible()

    await otvorStranku(page, '/modul/stavba-praca')
    await expect(page.locator('footer[data-rz="pata"]')).toHaveAttribute('inert', '')
    await otvorStranku(page, '/')
    await expect(page.locator('footer[data-rz="pata"]')).not.toHaveAttribute('inert', /.*/)
  })

  test('Môj účet je v shelli (horná lišta, pätička) a funkcie ostali', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorStranku(page, '/ucet')
    const lista = page.getByRole('banner')
    await expect(lista.getByRole('link', { name: 'rozpočet – späť na rozcestník' })).toBeVisible()
    await expect(lista.getByRole('button', { name: /Hľadať/ })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Môj účet' })).toBeVisible()
    for (const nadpis of ['Prihlasovacie údaje', 'Zmena hesla', 'Dvojstupňové overenie', 'Prihlásené zariadenia']) {
      await expect(page.getByRole('heading', { level: 2, name: nadpis })).toBeVisible()
    }
    await expect(page.getByRole('main').getByRole('button', { name: 'Odhlásiť ostatné zariadenia' })).toBeVisible()
    await expect(page.getByRole('contentinfo', { name: 'Účet' }).getByRole('link', { name: 'Môj účet' })).toHaveAttribute('aria-current', 'page')
    const sirka = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
    expect(sirka[0]).toBeLessThanOrEqual(sirka[1] as number)
    expect(chyby).toEqual([])
  })
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('pätička nenápadne ukáže „Len na čítanie“', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/')
    await expect(page.getByRole('contentinfo', { name: 'Účet' })).toContainText(`Prihlásený: ${POUZIVATELIA_E2E.citatel.meno} · Len na čítanie`)
  })
})

test.describe('odhlásenie z pätičky a z palety', () => {
  test.use({ storageState: BEZ_PRIHLASENIA })

  async function prihlasSa(page: Page) {
    await otvorStranku(page, '/prihlasenie')
    await page.getByLabel('E-mail').fill(POUZIVATELIA_E2E.rozpoctar.email)
    await page.getByLabel('Heslo', { exact: true }).fill(HESLO_E2E)
    await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
    await expect(page).toHaveURL(/\/$/)
    await pockajNaHydrataciu(page)
  }

  test('Odhlásiť sa v pätičke aj v palete zruší reláciu', async ({ page }) => {
    iba1440()
    await prihlasSa(page)
    await page.getByRole('contentinfo', { name: 'Účet' }).getByRole('button', { name: 'Odhlásiť sa' }).click()
    await expect(page).toHaveURL(/\/prihlasenie$/)
    await page.goto('/zakazky')
    await expect(page).toHaveURL(/\/prihlasenie\?spat=%2Fzakazky/)

    await prihlasSa(page)
    await page.keyboard.press('Control+k')
    const dialog = page.getByRole('dialog', { name: 'Hľadať' })
    await dialog.getByRole('combobox').fill('odhlás')
    await expect(dialog.getByRole('option')).toHaveText([/Odhlásiť sa\s*Účet/])
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/prihlasenie$/)
    await page.goto('/ucet')
    await expect(page).toHaveURL(/\/prihlasenie\?spat=%2Fucet/)
  })
})

test.describe('rozloženie obrazoviek správy', () => {
  test.use({ storageState: STAV_PRIHLASENIA.admin })

  for (const cesta of ['/nastavenia', '/nastavenia/pouzivatelia', '/ucet']) {
    test(`${cesta}: bez vodorovného posuvu, bez chýb v konzole`, async ({ page }) => {
      const chyby = sledujChyby(page)
      await otvorStranku(page, cesta)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByRole('contentinfo', { name: 'Účet' })).toBeVisible()
      const [sirka, okno] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
      expect(sirka).toBeLessThanOrEqual(okno as number)
      expect(chyby).toEqual([])
    })
  }
})
