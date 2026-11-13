import type { Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { archivujTestovaciuZakazku, nastavFirmuAPonuku, obnovNastavenia, odosliPoslednuVerziu, zalozZakazkuZoVzoru } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { overModalnePotvrdenie } from './priprava/potvrdenie'
import { STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Obrazovka Ponuka (Koncept 2 §5) pre aktívnu zákazku a verziu: hlavička s úpravou klienta, obsah s prepínačom
 * „v ponuke“ (= modul.zapnuty – súčty aj mini súčty v lište sa prepočítajú, zmena sa uloží), kontrola pred
 * odoslaním so skokom do konfigurátora, náhľad pre klienta (bez interných údajov), stiahnutie PDF / XLSX,
 * odoslanie verzie s potvrdením a vydané ponuky. Tlačidlo „Ponuka“ v Zhrnutí. Každý test má vlastnú kópiu vzoru.
 */

const sirka = (page: Page) => page.viewportSize()?.width ?? 0
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')

let zakazkaId: string | null = null
let nazov = ''
const chyby: string[] = []

test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('pageerror', (e) => chyby.push(e.message))
  page.on('console', (s) => {
    if (s.type() === 'error' && !s.text().startsWith('Encountered a script tag')) chyby.push(s.text())
  })
  // krátky názov – celý názov testu obsahuje slová, ktoré náhľad pre klienta nesmie obsahovať („nákup“ …)
  nazov = `E2E Ponuka ${test.info().project.name} ${test.info().title.slice(0, 12)}`.trim()
  zakazkaId = await zalozZakazkuZoVzoru(nazov)
  await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit?ciel=ponuka`)
  await expect(page.getByRole('heading', { level: 1, name: 'Ponuka pre klienta' })).toBeVisible()
})

test.afterEach(async () => {
  if (zakazkaId) await archivujTestovaciuZakazku(zakazkaId)
  zakazkaId = null
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

const obsah = (page: Page) => page.locator('[data-rz="obsah-ponuky"]')

// dve rôzne PNG 1 × 1 (logo pred a po výmene)
const LOGO_A = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
const LOGO_B = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const FIRMA_A = {
  firmaNazov: 'Pôvodná firma s. r. o.',
  firmaAdresa: 'Pôvodná 1, 811 01 Bratislava',
  firmaIco: '11111111',
  firmaLogo: LOGO_A,
  ponukaUvod: 'Úvod pôvodnej ponuky.',
  ponukaZaver: 'Záver pôvodnej ponuky.',
  ponukaPlatnostDni: 14,
}
const FIRMA_B = {
  firmaNazov: 'Nová firma a. s.',
  firmaAdresa: 'Nová 9, 040 01 Košice',
  firmaIco: '22222222',
  firmaLogo: LOGO_B,
  ponukaUvod: 'Úvod novej ponuky.',
  ponukaZaver: 'Záver novej ponuky.',
  ponukaPlatnostDni: 45,
}

/** Text PDF (pdftotext, poppler-utils na serveri) z adresy exportu, medzery zjednotené. */
async function textPdf(page: Page, adresa: string): Promise<string> {
  const odpoved = await page.request.get(adresa)
  expect(odpoved.status()).toBe(200)
  const priecinok = mkdtempSync(join(tmpdir(), 'rozpocet-e2e-ponuka-'))
  try {
    const subor = join(priecinok, 'ponuka.pdf')
    writeFileSync(subor, await odpoved.body())
    return execFileSync('pdftotext', ['-raw', '-enc', 'UTF-8', subor, '-'], { encoding: 'utf8' }).replace(/[\s\u00a0\u202f]+/g, ' ')
  } finally {
    rmSync(priecinok, { recursive: true, force: true })
  }
}
const sucty = (page: Page) => page.locator('[data-rz="sucty-ponuky"]')
const ulozene = (page: Page) => expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene')

test('hlavička, obsah so súčtami a prepínač „v ponuke“: vypnutý konfigurátor mimo súčtov, uloží sa, Späť cez opätovné zapnutie', async ({ page }) => {
  iba1440()
  await expect(page.locator('main')).toContainText(`Zákazka ${nazov} · verzia 1`)
  const hlavicka = page.locator('[data-rz="hlavicka-ponuky"]')
  await expect(hlavicka).toContainText('Klient[KLIENT]')
  // číslo ponuky = číslo zákazky / verzia (odvodené už na rozpracovanej verzii)
  await expect(hlavicka).toContainText(/Číslo ponuky\d{4}-\d{3,}\/1/)
  await expect(hlavicka).toContainText(/Platnosť do\d+\.\s\d+\.\s\d{4}\s\(30 dní\)/)

  await expect(obsah(page).getByRole('checkbox')).toHaveCount(18)
  await expect(sucty(page)).toContainText(/Spolu bez DPH\s*66\s131,21\s€/)
  await expect(sucty(page)).toContainText(/Spolu s DPH\s*81\s341,39\s€/)
  const stavba = obsah(page).getByRole('checkbox', { name: /Stavba – práca/ })
  await expect(stavba).toBeChecked()
  await expect(obsah(page).locator('[data-modul="stavba-praca"]')).toContainText('4 bez ceny')

  await stavba.uncheck()
  await expect(sucty(page)).toContainText(/Spolu bez DPH\s*57\s237,62\s€/)
  await expect(page.locator('header dl')).toContainText(/bez DPH\s*57\s237,62\s€/)
  // vypnutý konfigurátor nebrzdí ponuku
  await expect(page.locator('[data-rz="brzdy-ponuky"]')).not.toContainText('Stavba – práca')
  await ulozene(page)
  await page.reload()
  await pockajNaHydrataciu(page)
  await expect(obsah(page).getByRole('checkbox', { name: /Stavba – práca/ })).not.toBeChecked()
  await expect(sucty(page)).toContainText(/57\s237,62\s€/)
  // rozcestník: dlaždica Stavby je vypnutá
  await otvorStranku(page, '/')
  await expect(page.locator('[data-rz="hub"] [data-tile="1"]')).toContainText('Vypnutý')
  await otvorStranku(page, '/ponuka')
  await obsah(page).getByRole('checkbox', { name: /Stavba – práca/ }).check()
  await expect(sucty(page)).toContainText(/66\s131,21\s€/)
  await ulozene(page)
})

test('kontrola pred odoslaním: jeden riadok na konfigurátor, „Doplniť“ otvorí konfigurátor', async ({ page }) => {
  iba1440()
  const brzdy = page.locator('[data-rz="brzdy-ponuky"]')
  await expect(brzdy.getByRole('listitem').filter({ hasText: 'Stavba – práca' })).toContainText(/4\spoložky bez ceny/)
  await expect(brzdy.getByRole('listitem').filter({ hasText: 'Klimatizácie' })).toHaveCount(1)
  await expect(brzdy.getByRole('listitem').filter({ hasText: 'Klimatizácie' })).toContainText(/bez ceny · \d+ bez množstva/)
  await brzdy.getByRole('button', { name: /^Doplniť – Stavba – práca/ }).click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Stavba – práca' })).toBeVisible()
})

test('náhľad pre klienta: celá ponuka zo servera, bez nákupu, prirážky a dodávateľov', async ({ page }) => {
  iba1440()
  await page.getByRole('group', { name: 'Zobrazenie ponuky' }).getByRole('button', { name: 'Náhľad pre klienta' }).click()
  const nahlad = page.locator('[data-rz="nahlad-ponuky"]')
  await expect(nahlad).toBeVisible()
  await expect(nahlad).not.toHaveAttribute('aria-busy')
  await expect(nahlad).toContainText('Cenová ponuka')
  await expect(nahlad).toContainText('Odberateľ')
  await expect(nahlad).toContainText(/Spolu s DPH\s*81\s341,39\s€/)
  await expect(nahlad).toContainText('Režijné náklady')
  await expect(nahlad.locator('[data-rz="nahlad-pre-klienta"]').first()).toBeVisible()
  const text = (await nahlad.innerText()).replace(/\s+/g, ' ')
  expect(text).not.toMatch(/nákup|prirážk|zisk|marž|rabat/i)
  for (const interne of ['Majer', 'SECAM', 'MVBB']) expect(text).not.toContain(interne)
  // náhľad sa obnoví po zmene obsahu (vypnutý konfigurátor v ňom nie je)
  await page.getByRole('group', { name: 'Zobrazenie ponuky' }).getByRole('button', { name: 'Obsah ponuky' }).click()
  await obsah(page).getByRole('checkbox', { name: /Kovovýroba/ }).uncheck()
  await page.getByRole('group', { name: 'Zobrazenie ponuky' }).getByRole('button', { name: 'Náhľad pre klienta' }).click()
  await expect(nahlad).not.toHaveAttribute('aria-busy')
  await expect(nahlad.locator('h2', { hasText: /^Kovovýroba$/ })).toHaveCount(0)
})

test('stiahnutie PDF a XLSX; PDF jednotlivého konfigurátora', async ({ page }) => {
  iba1440()
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Stiahnuť ponuku (PDF)' }).click()])
  expect(pdf.suggestedFilename()).toMatch(/\.pdf$/)
  const [xlsx] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Rozpočet (XLSX)' }).click()])
  expect(xlsx.suggestedFilename()).toMatch(/\.xlsx$/)
  await expect(obsah(page).getByRole('link', { name: 'PDF konfigurátora Dvere' })).toHaveAttribute('href', '/api/export/pdf?modul=dvere')
})

test('úprava klienta z hlavičky ponuky', async ({ page }) => {
  iba1440()
  const hlavicka = page.locator('[data-rz="hlavicka-ponuky"]')
  await hlavicka.getByRole('button', { name: 'Upraviť klienta' }).click()
  await hlavicka.getByLabel('Klient', { exact: true }).fill('Mária Ponuková')
  await hlavicka.getByLabel('Adresa', { exact: true }).fill('Ponuková 7, Trnava')
  await hlavicka.getByRole('button', { name: 'Uložiť' }).click()
  await expect(hlavicka).toContainText('KlientMária Ponuková')
  await expect(hlavicka).toContainText('AdresaPonuková 7, Trnava')
})

test('potvrdenie odoslania je modálne: pasca focusu, Esc aj Zrušiť ho zavrú a vrátia focus na „Odoslať verziu“; verzia ostane neodoslaná', async ({ page }) => {
  const odoslanie = page.locator('[data-rz="odoslanie"]')
  const odoslat = odoslanie.getByRole('button', { name: 'Odoslať verziu 1' })
  await odoslat.click()
  const potvrdenie = odoslanie.getByRole('alertdialog')
  await overModalnePotvrdenie(page, potvrdenie, {
    nazov: 'Odoslať verziu 1 klientovi a uzamknúť ju?',
    popis: 'Uzamknutie sa nedá vrátiť. Ďalšie zmeny urobíte v novej verzii (kópii).',
    tlacidla: ['Odoslať a uzamknúť', 'Zrušiť'],
  })
  await page.keyboard.press('Escape')
  await expect(potvrdenie).toHaveCount(0)
  await expect(odoslat).toBeFocused()
  // Enter na „Odoslať verziu“ ho otvorí znova, Zrušiť (Tab, Enter) zavrie
  await page.keyboard.press('Enter')
  await expect(potvrdenie.getByRole('button', { name: 'Odoslať a uzamknúť' })).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(potvrdenie).toHaveCount(0)
  await expect(odoslat).toBeFocused()
  await expect(page.locator('[data-rz="pruh-verzie"]')).toBeEmpty()
})

test('odoslanie verzie s potvrdením: uzamkne ju, jedna správa s ďalším krokom, vydané ponuky, nová verzia odomkne úpravy', async ({ page }) => {
  iba1440()
  test.setTimeout(90_000)
  const odoslanie = page.locator('[data-rz="odoslanie"]')
  await odoslanie.getByRole('button', { name: 'Odoslať verziu 1' }).click()
  const potvrdenie = odoslanie.getByRole('alertdialog')
  await expect(potvrdenie).toContainText('Odoslať verziu 1 klientovi a uzamknúť ju?')
  await potvrdenie.getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
  // jedna správa (pruh pod nadpisom, dostane focus) – žiadny žltý pruh ukladania, riadok stavu ani karta odoslania
  const pruh = page.locator('[data-rz="pruh-verzie"]')
  await expect(pruh).toContainText(/Verzia 1 je odoslaná \d+\. \d+\. \d{4} o \d{2}:\d{2}\. Ostáva presne taká, akú dostal klient\./)
  await expect(pruh.locator('[tabindex="-1"]')).toBeFocused()
  await expect(page.getByText('Táto verzia rozpočtu je odoslaná a je iba na čítanie.')).toHaveCount(0)
  await expect(page.getByText('Verzia 1 je odoslaná a uzamknutá.')).toHaveCount(0)
  await expect(odoslanie).toHaveCount(0)
  await expect(page.locator('[data-rz="brzdy-ponuky"]')).toHaveCount(0)
  await expect(page.locator('[data-rz="hlavicka-snimka"]')).toContainText('z času odoslania')
  await expect(obsah(page).getByRole('checkbox').first()).toBeDisabled()
  const vydana = page.locator('[data-rz="vydane-ponuky"] li[data-vydana="1"]')
  await expect(vydana).toContainText('E2E Rozpočtár')
  await expect(vydana.getByRole('link', { name: 'PDF ponuky – Verzia 1' })).toHaveAttribute('href', /\/api\/export\/pdf\?verzia=/)
  await expect(page.locator('main')).toContainText('verzia 1 · odoslaná')

  await pruh.getByRole('button', { name: 'Vytvoriť novú verziu' }).click()
  await expect(page.locator('main')).toContainText(`Zákazka ${nazov} · verzia 2`)
  await expect(obsah(page).getByRole('checkbox').first()).toBeEnabled()
  await expect(odoslanie.getByRole('button', { name: 'Odoslať verziu 2' })).toBeVisible()
  await expect(pruh).toBeEmpty()
})

test('odoslaná ponuka je presná kópia: po zmene firmy, loga, textov a klienta sa náhľad ani PDF odoslanej verzie nezmenia, nová verzia má nové údaje', async ({ page }) => {
  iba1440()
  test.setTimeout(120_000)
  await nastavFirmuAPonuku(FIRMA_A)
  try {
    await page.reload()
    await pockajNaHydrataciu(page)
    const hlavicka = page.locator('[data-rz="hlavicka-ponuky"]')
    await hlavicka.getByRole('button', { name: 'Upraviť klienta' }).click()
    await hlavicka.getByLabel('Klient', { exact: true }).fill('Ján Pôvodný')
    await hlavicka.getByLabel('Adresa', { exact: true }).fill('Stará 1, Trnava')
    await hlavicka.getByRole('button', { name: 'Uložiť' }).click()
    await expect(hlavicka).toContainText('AdresaStará 1, Trnava')
    await page.locator('[data-rz="odoslanie"]').getByRole('button', { name: 'Odoslať verziu 1' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
    await expect(page.locator('[data-rz="pruh-verzie"]')).toContainText('Verzia 1 je odoslaná')
    const pdfVerzie = await page.locator('[data-rz="vydane-ponuky"] li[data-vydana="1"]').getByRole('link').getAttribute('href')
    const pred = await textPdf(page, pdfVerzie as string)
    for (const t of [FIRMA_A.firmaNazov, FIRMA_A.firmaAdresa, 'Ján Pôvodný', 'Stará 1, Trnava', FIRMA_A.ponukaUvod]) expect(pred).toContain(t)

    // zmena firmy, loga, textov (Admin v Správe – tu priamo v DB) a adresy klienta (úprava upozorní na novú verziu)
    await nastavFirmuAPonuku(FIRMA_B)
    await hlavicka.getByRole('button', { name: 'Upraviť klienta' }).click()
    await expect(hlavicka.locator('[data-rz="poznamka-upravy"]')).toContainText('nové údaje klienta budú až v novej verzii')
    await hlavicka.getByLabel('Adresa', { exact: true }).fill('Nová 3, Žilina')
    await hlavicka.getByRole('button', { name: 'Uložiť' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Odoslaná verzia 1 ostáva bez zmeny.' })).toBeVisible()
    await page.reload()
    await pockajNaHydrataciu(page)
    // hlavička, náhľad aj PDF odoslanej verzie (aj PDF aktívnej) = údaje z času odoslania
    await expect(hlavicka).toContainText('AdresaStará 1, Trnava')
    await expect(hlavicka).toContainText(FIRMA_A.ponukaUvod)
    await page.getByRole('group', { name: 'Zobrazenie ponuky' }).getByRole('button', { name: 'Náhľad pre klienta' }).click()
    const nahlad = page.locator('[data-rz="nahlad-ponuky"]:not([aria-busy])')
    await expect(nahlad).toContainText(FIRMA_A.firmaNazov, { timeout: 20_000 })
    await expect(nahlad).toContainText('Stará 1, Trnava')
    await expect(nahlad).not.toContainText(FIRMA_B.firmaNazov)
    await expect(nahlad.locator('img').first()).toHaveAttribute('src', `data:image/png;base64,${LOGO_A.toString('base64')}`)
    for (const adresa of [pdfVerzie as string, '/api/export/pdf']) {
      const po = await textPdf(page, adresa)
      for (const t of [FIRMA_A.firmaNazov, FIRMA_A.firmaAdresa, 'Stará 1, Trnava', FIRMA_A.ponukaUvod]) expect(po).toContain(t)
      for (const t of [FIRMA_B.firmaNazov, FIRMA_B.firmaAdresa, 'Nová 3, Žilina', FIRMA_B.ponukaUvod]) expect(po).not.toContain(t)
    }

    // nová verzia = aktuálne údaje
    await page.locator('[data-rz="pruh-verzie"]').getByRole('button', { name: 'Vytvoriť novú verziu' }).click()
    await expect(page.locator('main')).toContainText(`Zákazka ${nazov} · verzia 2`)
    await expect(hlavicka).toContainText('AdresaNová 3, Žilina')
    await expect(hlavicka).toContainText(FIRMA_B.ponukaUvod)
    await page.getByRole('group', { name: 'Zobrazenie ponuky' }).getByRole('button', { name: 'Náhľad pre klienta' }).click()
    await expect(nahlad).toContainText(FIRMA_B.firmaNazov, { timeout: 20_000 })
    await expect(nahlad.locator('img').first()).toHaveAttribute('src', `data:image/png;base64,${LOGO_B.toString('base64')}`)
    const nova = await textPdf(page, '/api/export/pdf')
    for (const t of [FIRMA_B.firmaNazov, 'Nová 3, Žilina', FIRMA_B.ponukaUvod]) expect(nova).toContain(t)
  } finally {
    await obnovNastavenia()
  }
})

test('Zhrnutie má tlačidlo „Ponuka“ (odkazy na PDF a XLSX ostali)', async ({ page }) => {
  iba1440()
  await otvorStranku(page, '/zhrnutie')
  await expect(page.getByRole('link', { name: 'Ponuka PDF' })).toHaveAttribute('href', '/api/export/pdf')
  await page.locator('[data-rz="dph-zakazky"]').getByRole('link', { name: 'Ponuka', exact: true }).click()
  await expect(page).toHaveURL(/\/ponuka$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Ponuka pre klienta' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('')
})

test('rozloženie: dva stĺpce od 1 024 px, pod tým pod sebou; bez vodorovného posuvu', async ({ page }) => {
  const obsahBox = await obsah(page).boundingBox()
  const hlavicka = await page.locator('[data-rz="hlavicka-ponuky"]').boundingBox()
  expect(obsahBox && hlavicka).toBeTruthy()
  if (obsahBox && hlavicka) {
    if (sirka(page) >= 1024) expect(hlavicka.x).toBeGreaterThan(obsahBox.x + obsahBox.width - 1)
    else expect(hlavicka.y).toBeGreaterThan(obsahBox.y + obsahBox.height - 1)
  }
  const [w, okno] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
  expect(w).toBeLessThanOrEqual(okno as number)
  await expect(page.getByRole('link', { name: 'Stiahnuť ponuku (PDF)' })).toBeInViewport()
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('vidí ponuku a PDF; prepínače, XLSX, odoslanie ani úprava klienta nie sú', async ({ page }) => {
    iba1440()
    await expect(page.getByRole('link', { name: 'Stiahnuť ponuku (PDF)' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Rozpočet (XLSX)' })).toHaveCount(0)
    await expect(obsah(page).getByRole('checkbox').first()).toBeDisabled()
    await expect(page.locator('[data-rz="odoslanie"]').getByRole('button')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Upraviť klienta' })).toHaveCount(0)
  })

  test('odoslaná verzia: jedna správa bez „Vytvoriť novú verziu“', async ({ page }) => {
    iba1440()
    await odosliPoslednuVerziu(zakazkaId as string)
    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(page.locator('[data-rz="pruh-verzie"]')).toContainText('Ostáva presne taká, akú dostal klient.')
    await expect(page.locator('[data-rz="pruh-verzie"]').getByRole('button')).toHaveCount(0)
    await expect(page.locator('[data-rz="odoslanie"]')).toHaveCount(0)
  })
})
