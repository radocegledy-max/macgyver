import type { Browser, Locator, Page } from '@playwright/test'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { otvorZakazky, ponukaUctu, prihlasenyAko } from './priprava/k4'
import { iba1440, otvorSpravu, overBezPretecenia, sledujChyby } from './priprava/k4-sprava'
import { overBox } from './priprava/k4-nastavenia'
import { overModalnePotvrdenie } from './priprava/potvrdenie'
import { BEZ_PRIHLASENIA, POUZIVATELIA_E2E } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Správa · Používatelia vo Vzhľade B (§4.7, iba Admin): tabuľka v boxe; „Nový používateľ“ (krátky dialóg s hláškami pri poliach) →
 * dočasné heslo zobrazené raz → prihlásenie dočasným heslom → vynútená zmena hesla; akcie riadku v ponuke ⋯ – zmena
 * roly (dialóg), reset hesla, deaktivácia a aktivácia s modálnym potvrdením; poistky vlastného účtu a posledného
 * admina. Používatelia e2e-sprava-* sa pri ďalšom behu zmažú (globálna príprava maže e2e-*).
 */

function email(): string {
  return `e2e-sprava-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}@test.sk`
}

/** Nový prehliadač bez prihlásenia (vlastná IP kvôli obmedzeniu pokusov). */
async function novyPrehliadac(browser: Browser): Promise<Page> {
  const bajt = () => Math.floor(Math.random() * 254) + 1
  const kontext = await browser.newContext({ storageState: BEZ_PRIHLASENIA, extraHTTPHeaders: { 'x-forwarded-for': `10.${bajt()}.${bajt()}.${bajt()}` } })
  return kontext.newPage()
}

async function prihlasenie(page: Page, e: string, heslo: string): Promise<void> {
  await otvorStranku(page, '/prihlasenie')
  await page.getByLabel('E-mail').fill(e)
  await page.getByLabel('Heslo', { exact: true }).fill(heslo)
  await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
}

const riadok = (page: Page, e: string) => page.locator(`[data-pouzivatel="${e}"]`)
const heslo = (page: Page) => page.locator('[data-rz="docasne-heslo"]')

/** Otvorí ponuku ⋯ riadku a vráti ju. */
async function akcie(page: Page, meno: string): Promise<Locator> {
  await page.getByRole('button', { name: `Ďalšie akcie – ${meno}`, exact: true }).click()
  const menu = page.getByRole('menu', { name: `Ďalšie akcie – ${meno}` })
  await expect(menu).toBeVisible()
  return menu
}

async function zalozCezUi(page: Page, meno: string, e: string): Promise<string> {
  await page.getByRole('button', { name: 'Nový používateľ', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Nový používateľ' })
  await dialog.getByLabel('Meno a priezvisko').fill(meno)
  await dialog.getByLabel('E-mail').fill(e)
  // rola bez predvoľby (kolo k24 a-C1) – správca ju vyberie
  await expect(dialog.getByLabel('Rola', { exact: true })).toHaveValue('')
  await dialog.getByLabel('Rola', { exact: true }).selectOption('rozpoctar')
  await dialog.getByRole('button', { name: 'Založiť používateľa' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(heslo(page)).toBeFocused()
  await expect(heslo(page)).toContainText(`Používateľ ${meno} je založený`)
  await expect(heslo(page)).toContainText('Heslo sa zobrazí iba teraz')
  const text = (await heslo(page).locator('[data-rz="heslo"]').textContent())?.trim() ?? ''
  expect(text).toMatch(/^[\w]{4}(-[\w]{4}){3}$/)
  return text
}

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('nový používateľ: hlášky pri poliach → dočasné heslo raz → prihlásenie dočasným heslom → vynútená zmena hesla', async ({ page, browser, context }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    test.slow()
    const chyby = sledujChyby(page)
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await otvorSpravu(page, 'pouzivatelia')
    await pockajNaHydrataciu(page)

    // dialóg: focus v mene, prázdne polia → hlášky pri poliach, Esc zavrie a vráti focus
    const nove = page.getByRole('button', { name: 'Nový používateľ', exact: true })
    await nove.click()
    const dialog = page.getByRole('dialog', { name: 'Nový používateľ' })
    await expect(dialog.getByLabel('Meno a priezvisko')).toBeFocused()
    // bez roly je Založiť nečinné (aria-disabled, kolo k24 a-C1) – ťuk naň aj tak ukáže hlášky pri poliach
    await dialog.getByRole('button', { name: 'Založiť používateľa' }).click({ force: true })
    await expect(dialog.getByLabel('Meno a priezvisko')).toHaveAttribute('aria-invalid', 'true')
    await expect(dialog.getByLabel('Meno a priezvisko')).toBeFocused()
    await expect(dialog.getByLabel('E-mail')).toHaveAccessibleDescription('Zadajte platný e-mail.')
    // existujúci e-mail → hláška servera pri poli E-mail
    await dialog.getByLabel('Meno a priezvisko').fill('E2E Duplicita')
    await dialog.getByLabel('E-mail').fill(POUZIVATELIA_E2E.citatel.email)
    await dialog.getByLabel('Rola', { exact: true }).selectOption('citatel')
    await dialog.getByRole('button', { name: 'Založiť používateľa' }).click()
    await expect(dialog.getByLabel('E-mail')).toHaveAccessibleDescription('Používateľ s týmto e-mailom už existuje.')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(nove).toBeFocused()

    const e = email()
    const docasne = await zalozCezUi(page, 'E2E Nová Kolegyňa', e)
    await page.getByRole('button', { name: 'Kopírovať', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Skopírované', exact: true })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(docasne)
    await page.getByRole('button', { name: 'Hotovo, heslo som odovzdal' }).click()
    await expect(heslo(page)).toHaveCount(0)
    await expect(nove).toBeFocused()
    await expect(page.getByText(docasne)).toHaveCount(0)
    await expect(riadok(page, e)).toContainText('Rozpočtár')
    await expect(riadok(page, e)).toContainText('čaká na zmenu hesla')
    // heslo sa nedá zobraziť znova (ani po obnovení)
    await page.reload()
    await expect(page.getByText(docasne)).toHaveCount(0)

    const nova = await novyPrehliadac(browser)
    await prihlasenie(nova, e, docasne)
    await expect(nova).toHaveURL(/\/zmena-hesla$/)
    await nova.getByLabel('Dočasné heslo', { exact: true }).fill(docasne)
    await nova.getByLabel('Nové heslo', { exact: true }).fill('Kolegynine-heslo-2026')
    await nova.getByLabel('Nové heslo znova', { exact: true }).fill('Kolegynine-heslo-2026')
    await nova.getByRole('button', { name: 'Nastaviť heslo a pokračovať' }).click()
    await expect(nova).not.toHaveURL(/\/zmena-hesla|\/prihlasenie/)
    await otvorZakazky(nova)
    await expect(ponukaUctu(nova)).toHaveAccessibleName(/E2E Nová Kolegyňa/)
    await nova.context().close()

    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(riadok(page, e)).not.toContainText('čaká na zmenu hesla')
    await expect(riadok(page, e)).toContainText('Posledné prihlásenie')
    expect(chyby).toEqual([])
  })

  test('akcie v ponuke ⋯: zmena roly v dialógu, reset hesla, deaktivácia a aktivácia s potvrdením', async ({ page, browser }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    test.slow()
    await otvorSpravu(page, 'pouzivatelia')
    await pockajNaHydrataciu(page)
    const e = email()
    const meno = 'E2E Spravovaný'
    const prve = await zalozCezUi(page, meno, e)
    await page.getByRole('button', { name: 'Hotovo, heslo som odovzdal' }).click()
    const r = riadok(page, e)

    // ponuka ⋯ pri cudzom účte
    let menu = await akcie(page, meno)
    await expect(menu.getByRole('menuitem')).toHaveText(['Zmeniť rolu', 'Resetovať heslo', 'Deaktivovať'])

    // zmena roly: dialóg s výberom a dôsledkami
    await menu.getByRole('menuitem', { name: 'Zmeniť rolu' }).click()
    const dialog = page.getByRole('dialog', { name: 'Zmeniť rolu' })
    await expect(dialog.getByLabel('Rola', { exact: true })).toBeFocused()
    await expect(dialog.getByRole('button', { name: 'Zmeniť rolu' })).toBeDisabled()
    await dialog.getByLabel('Rola', { exact: true }).selectOption('citatel')
    await expect(dialog.getByLabel('Rola', { exact: true })).toHaveAccessibleDescription(/Iba prezerá zákazky.*Zmena platí hneď/)
    await dialog.getByRole('button', { name: 'Zmeniť rolu' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('status').filter({ hasText: `${meno} má rolu Len na čítanie.` })).toBeVisible()
    await expect(r).toContainText('Len na čítanie')

    // reset hesla: potvrdenie pod riadkom → nové dočasné heslo raz; staré neplatí
    menu = await akcie(page, meno)
    await menu.getByRole('menuitem', { name: 'Resetovať heslo' }).click()
    await expect(r.getByRole('alertdialog')).toHaveAccessibleName(`Resetovať heslo pre ${meno}?`)
    await r.getByRole('alertdialog').getByRole('button', { name: 'Resetovať heslo' }).click()
    await expect(heslo(page)).toContainText(`Nové dočasné heslo pre ${meno}`)
    await expect(heslo(page)).toBeFocused()
    const nove = (await heslo(page).locator('[data-rz="heslo"]').textContent())?.trim() ?? ''
    expect(nove).not.toBe(prve)
    await page.getByRole('button', { name: 'Hotovo, heslo som odovzdal' }).click()

    const iny = await novyPrehliadac(browser)
    await prihlasenie(iny, e, prve)
    await expect(iny.getByText('Nesprávny e-mail alebo heslo.')).toBeVisible()
    await prihlasenie(iny, e, nove)
    await expect(iny).toHaveURL(/\/zmena-hesla$/)

    // deaktivácia: neprihlási sa a otvorená relácia zanikne
    menu = await akcie(page, meno)
    await menu.getByRole('menuitem', { name: 'Deaktivovať' }).click()
    await expect(r.getByRole('alertdialog')).toHaveAccessibleName(`Deaktivovať ${meno}?`)
    await r.getByRole('alertdialog').getByRole('button', { name: 'Deaktivovať' }).click()
    await expect(page.getByRole('status').filter({ hasText: `${meno} je deaktivovaný – neprihlási sa.` })).toBeVisible()
    await expect(r).toContainText('deaktivovaný')
    await expect(r).toHaveAttribute('data-aktivny', 'nie')
    await expect(page.locator('[data-rz="pocet-pouzivatelov"]')).toContainText('deaktivovan')
    await iny.goto('/zmena-hesla')
    await expect(iny).toHaveURL(/\/prihlasenie/)
    await prihlasenie(iny, e, nove)
    await expect(iny.getByText('Účet je deaktivovaný. Obráťte sa na správcu.')).toBeVisible()

    // aktivácia
    menu = await akcie(page, meno)
    await expect(menu.getByRole('menuitem', { name: 'Aktivovať' })).toBeVisible()
    await menu.getByRole('menuitem', { name: 'Aktivovať' }).click()
    await r.getByRole('alertdialog').getByRole('button', { name: 'Aktivovať' }).click()
    await expect(page.getByRole('status').filter({ hasText: `${meno} je znova aktívny.` })).toBeVisible()
    await prihlasenie(iny, e, nove)
    await expect(iny).toHaveURL(/\/zmena-hesla$/)
    await iny.context().close()
  })

  test('potvrdenia sú modálne: pasca focusu, Esc aj Zrušiť zavrú potvrdenie a vrátia focus na ⋯', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    await otvorSpravu(page, 'pouzivatelia')
    await pockajNaHydrataciu(page)
    const { email: e, meno } = POUZIVATELIA_E2E.citatel
    const r = riadok(page, e)
    const tlacidlo = page.getByRole('button', { name: `Ďalšie akcie – ${meno}`, exact: true })

    // klávesnica: Enter otvorí ponuku, ↓ na prvú položku
    await tlacidlo.focus()
    await page.keyboard.press('Enter')
    let menu = page.getByRole('menu', { name: `Ďalšie akcie – ${meno}` })
    await page.keyboard.press('ArrowDown')
    await expect(menu.getByRole('menuitem', { name: 'Zmeniť rolu' })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    const potvrdenie = r.getByRole('alertdialog')
    await overModalnePotvrdenie(page, potvrdenie, {
      nazov: `Resetovať heslo pre ${meno}?`,
      popis: /^Vytvorí sa nové dočasné heslo/,
      tlacidla: ['Resetovať heslo', 'Zrušiť'],
    })
    await page.keyboard.press('Escape')
    await expect(potvrdenie).toHaveCount(0)
    await expect(tlacidlo).toBeFocused()

    menu = await akcie(page, meno)
    await menu.getByRole('menuitem', { name: 'Deaktivovať' }).click()
    await expect(potvrdenie).toHaveAccessibleName(`Deaktivovať ${meno}?`)
    await potvrdenie.getByRole('button', { name: 'Zrušiť' }).click()
    await expect(potvrdenie).toHaveCount(0)
    await expect(tlacidlo).toBeFocused()
    await expect(r).not.toContainText('deaktivovaný')
  })

  test('poistky: vlastný účet bez resetu a deaktivácie (odkaz na Môj účet), jediný aktívny admin si rolu neodoberie', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    await otvorSpravu(page, 'pouzivatelia')
    await pockajNaHydrataciu(page)
    const { email: e, meno } = POUZIVATELIA_E2E.admin
    await expect(riadok(page, e)).toContainText('vy')
    const menu = await akcie(page, meno)
    await expect(menu.getByRole('menuitem')).toHaveText(['Zmeniť rolu', 'Moje heslo a účet'])
    await expect(menu.getByRole('menuitem', { name: 'Moje heslo a účet' })).toHaveAttribute('href', '/ucet')
    await menu.getByRole('menuitem', { name: 'Zmeniť rolu' }).click()
    const dialog = page.getByRole('dialog', { name: 'Zmeniť rolu' })
    // E2E Admin je jediný aktívny admin – ostatné roly sú vypnuté a nápoveda to vysvetlí
    await expect(dialog.getByRole('option', { name: 'Rozpočtár' })).toBeDisabled()
    await expect(dialog.getByRole('option', { name: 'Len na čítanie' })).toBeDisabled()
    await expect(dialog.getByLabel('Rola', { exact: true })).toHaveAccessibleDescription(/^Jediný aktívny správca si rolu nemôže odobrať/)
    await expect(dialog.getByRole('button', { name: 'Zmeniť rolu' })).toBeDisabled()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  })
})

test.describe('Rozpočtár', () => {
  test.use(prihlasenyAko('rozpoctar'))

  test('na Používateľov sa nedostane', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'oprávnenie nezávisí od šírky okna')
    await otvorSpravu(page, 'pouzivatelia')
    await expect(page.getByText('Nemáte oprávnenie')).toBeVisible()
    await expect(page.locator('[data-pouzivatel]')).toHaveCount(0)
    await expect(page.getByText(POUZIVATELIA_E2E.admin.email)).toHaveCount(0)
  })
})

test.describe('rozloženie', () => {
  test.use(prihlasenyAko('admin'))

  test('tabuľka v boxe bez vodorovného posuvu; ponuka ⋯ ostane v okne (box ju neoreže); dialóg sa zmestí', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorSpravu(page, 'pouzivatelia')
    await pockajNaHydrataciu(page)
    await expect(riadok(page, POUZIVATELIA_E2E.citatel.email)).toBeVisible()
    await overBezPretecenia(page)
    const tabulka = page.getByRole('table', { name: 'Používatelia' })
    await overBox(page.locator('[data-rz="tabulka-pouzivatelov"]'))
    await expect(tabulka.getByRole('columnheader').first()).toHaveText('Používateľ')
    // ⋯ posledného riadku: ponuka presahuje pod box a je celá viditeľná
    const posledny = page.locator('[data-pouzivatel]').last()
    await posledny.getByRole('button', { name: /^Ďalšie akcie – / }).click()
    const poslednaPolozka = page.getByRole('menu').getByRole('menuitem').last()
    // (pri nízkom okne je pod okrajom okna – po posune musí byť celá vidieť; orezanie boxom by ju skrylo aj po posune)
    await poslednaPolozka.scrollIntoViewIfNeeded()
    await expect(poslednaPolozka).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Escape')
    const menu = await akcie(page, POUZIVATELIA_E2E.citatel.meno)
    const sirka = page.viewportSize()?.width ?? 0
    const box = await menu.boundingBox()
    expect(box).toBeTruthy()
    if (box) {
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(sirka)
    }
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Nový používateľ', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Nový používateľ' })
    await expect(dialog.getByRole('button', { name: 'Založiť používateľa' })).toBeInViewport()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    expect(chyby).toEqual([])
  })
})
