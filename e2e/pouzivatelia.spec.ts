import type { Browser, Page } from '@playwright/test'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { overModalnePotvrdenie } from './priprava/potvrdenie'
import { BEZ_PRIHLASENIA, POUZIVATELIA_E2E, STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Používatelia (iba Admin, R20): založenie → dočasné heslo zobrazené raz → prihlásenie dočasným heslom → vynútená
 * zmena hesla; zmena roly, reset hesla, deaktivácia (neprihlási sa) a aktivácia – všetko s potvrdením; poistky
 * vlastného účtu a posledného admina. Používatelia e2e-sprava-* sa pri ďalšom behu zmažú (globálna príprava maže e2e-*).
 */

const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')

function email(): string {
  return `e2e-sprava-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}@test.sk`
}

/** Nový prehliadač bez prihlásenia (vlastná IP kvôli obmedzeniu pokusov). */
async function novyPrehliadac(browser: Browser): Promise<Page> {
  const bajt = () => Math.floor(Math.random() * 254) + 1
  const kontext = await browser.newContext({
    storageState: BEZ_PRIHLASENIA,
    extraHTTPHeaders: { 'x-forwarded-for': `10.${bajt()}.${bajt()}.${bajt()}` },
  })
  return kontext.newPage()
}

async function prihlasenie(page: Page, e: string, heslo: string): Promise<void> {
  await otvorStranku(page, '/prihlasenie')
  await page.getByLabel('E-mail').fill(e)
  await page.getByLabel('Heslo', { exact: true }).fill(heslo)
  await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
}

const riadok = (page: Page, e: string) => page.locator(`[data-pouzivatel="${e}"]`)

async function zalozCezUi(page: Page, meno: string, e: string): Promise<string> {
  await page.getByRole('button', { name: 'Pridať používateľa' }).click()
  const formular = page.locator('[data-rz="novy-pouzivatel"]')
  await formular.getByLabel('Meno a priezvisko').fill(meno)
  await formular.getByLabel('E-mail').fill(e)
  await expect(formular.getByRole('button', { name: 'Rozpočtár' })).toHaveAttribute('aria-pressed', 'true')
  await formular.getByRole('button', { name: 'Založiť používateľa' }).click()
  const heslo = page.locator('[data-rz="docasne-heslo"]')
  await expect(heslo).toBeFocused()
  await expect(heslo).toContainText(`Používateľ ${meno} je založený`)
  await expect(heslo).toContainText('Heslo sa zobrazí iba teraz')
  const text = (await heslo.locator('[data-rz="heslo"]').textContent())?.trim() ?? ''
  expect(text).toMatch(/^[\w]{4}(-[\w]{4}){3}$/)
  return text
}

test.describe('Admin', () => {
  test.use({ storageState: STAV_PRIHLASENIA.admin })

  test('založenie → dočasné heslo raz → prihlásenie dočasným heslom → vynútená zmena hesla', async ({ page, browser, context }) => {
    iba1440()
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await otvorStranku(page, '/sprava/pouzivatelia')
    await expect(page.getByRole('heading', { level: 1, name: 'Používatelia' })).toBeVisible()
    const e = email()
    const heslo = await zalozCezUi(page, 'E2E Nová Kolegyňa', e)

    await page.getByRole('button', { name: 'Kopírovať' }).click()
    await expect(page.getByRole('button', { name: 'Skopírované' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(heslo)
    await page.getByRole('button', { name: 'Hotovo, heslo som odovzdal' }).click()
    await expect(page.locator('[data-rz="docasne-heslo"]')).toHaveCount(0)
    await expect(page.getByText(heslo)).toHaveCount(0)
    await expect(riadok(page, e)).toContainText('Rozpočtár')
    await expect(riadok(page, e)).toContainText('čaká na zmenu hesla')
    // heslo sa nedá zobraziť znova (ani po obnovení)
    await page.reload()
    await expect(page.getByText(heslo)).toHaveCount(0)

    const nova = await novyPrehliadac(browser)
    await prihlasenie(nova, e, heslo)
    await expect(nova).toHaveURL(/\/zmena-hesla$/)
    await nova.getByLabel('Dočasné heslo', { exact: true }).fill(heslo)
    await nova.getByLabel('Nové heslo', { exact: true }).fill('Kolegynine-heslo-2026')
    await nova.getByLabel('Nové heslo znova', { exact: true }).fill('Kolegynine-heslo-2026')
    await nova.getByRole('button', { name: 'Nastaviť heslo a pokračovať' }).click()
    await expect(nova).not.toHaveURL(/\/zmena-hesla|\/prihlasenie/)
    await expect(nova.getByRole('contentinfo', { name: 'Účet' })).toContainText('Prihlásený: E2E Nová Kolegyňa')
    await nova.context().close()

    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(riadok(page, e)).not.toContainText('čaká na zmenu hesla')
    await expect(riadok(page, e)).not.toContainText('—')
  })

  test('zmena roly, reset hesla, deaktivácia a aktivácia – s potvrdením', async ({ page, browser }) => {
    iba1440()
    await otvorStranku(page, '/sprava/pouzivatelia')
    const e = email()
    const heslo = await zalozCezUi(page, 'E2E Spravovaný', e)
    await page.getByRole('button', { name: 'Hotovo, heslo som odovzdal' }).click()
    const r = riadok(page, e)

    // zmena roly
    await r.getByRole('button', { name: 'Upraviť – E2E Spravovaný' }).click()
    await r.getByRole('group', { name: 'Rola – E2E Spravovaný' }).getByRole('button', { name: 'Len na čítanie' }).click()
    await r.getByRole('button', { name: 'Zmeniť rolu' }).click()
    const potvrdenie = r.getByRole('alertdialog')
    await expect(potvrdenie).toContainText('Zmeniť rolu E2E Spravovaný na Len na čítanie?')
    await potvrdenie.getByRole('button', { name: 'Zmeniť rolu' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'E2E Spravovaný má rolu Len na čítanie.' })).toBeVisible()
    await expect(r).toContainText('Len na čítanie')

    // reset hesla: nové dočasné heslo raz; staré neplatí
    await r.getByRole('button', { name: 'Upraviť – E2E Spravovaný' }).click()
    await r.getByRole('button', { name: 'Resetovať heslo' }).click()
    await expect(r.getByRole('alertdialog')).toContainText('Resetovať heslo pre E2E Spravovaný?')
    await r.getByRole('alertdialog').getByRole('button', { name: 'Resetovať heslo' }).click()
    const karta = page.locator('[data-rz="docasne-heslo"]')
    await expect(karta).toContainText('Nové dočasné heslo pre E2E Spravovaný')
    const nove = (await karta.locator('[data-rz="heslo"]').textContent())?.trim() ?? ''
    expect(nove).not.toBe(heslo)
    await page.getByRole('button', { name: 'Hotovo, heslo som odovzdal' }).click()

    const iny = await novyPrehliadac(browser)
    await prihlasenie(iny, e, heslo)
    await expect(iny.locator('form [role="alert"]')).toHaveText('Nesprávny e-mail alebo heslo.')
    await prihlasenie(iny, e, nove)
    await expect(iny).toHaveURL(/\/zmena-hesla$/)

    // deaktivácia: neprihlási sa a otvorená relácia zanikne
    await r.getByRole('button', { name: 'Upraviť – E2E Spravovaný' }).click()
    await r.getByRole('button', { name: 'Deaktivovať' }).click()
    await expect(r.getByRole('alertdialog')).toContainText('Deaktivovať E2E Spravovaný?')
    await r.getByRole('alertdialog').getByRole('button', { name: 'Deaktivovať' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'E2E Spravovaný je deaktivovaný – neprihlási sa.' })).toBeVisible()
    await expect(r).toContainText('deaktivovaný')
    await expect(page.locator('[data-rz="pocet-pouzivatelov"]')).toContainText('deaktivovan')
    await iny.goto('/zmena-hesla')
    await expect(iny).toHaveURL(/\/prihlasenie/)
    await prihlasenie(iny, e, nove)
    await expect(iny.locator('form [role="alert"]')).toHaveText('Účet je deaktivovaný. Obráťte sa na administrátora.')

    // aktivácia
    await r.getByRole('button', { name: 'Upraviť – E2E Spravovaný' }).click()
    await r.getByRole('button', { name: 'Aktivovať' }).click()
    await r.getByRole('alertdialog').getByRole('button', { name: 'Aktivovať' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'E2E Spravovaný je znova aktívny.' })).toBeVisible()
    await prihlasenie(iny, e, nove)
    await expect(iny).toHaveURL(/\/zmena-hesla$/)
    await iny.context().close()
  })

  test('potvrdenia sú modálne: pasca focusu, Esc aj Zrušiť zavrú potvrdenie a vrátia focus na tlačidlo, ktoré ho otvorilo', async ({ page }) => {
    await otvorStranku(page, '/sprava/pouzivatelia')
    const { email: e, meno } = POUZIVATELIA_E2E.citatel
    const r = riadok(page, e)
    await r.getByRole('button', { name: `Upraviť – ${meno}` }).click()
    const reset = r.getByRole('button', { name: 'Resetovať heslo' })
    await reset.click()
    const potvrdenie = r.getByRole('alertdialog')
    await overModalnePotvrdenie(page, potvrdenie, {
      nazov: `Resetovať heslo pre ${meno}?`,
      popis: /^Vytvorí sa nové dočasné heslo/,
      tlacidla: ['Resetovať heslo', 'Zrušiť'],
    })
    await page.keyboard.press('Escape')
    await expect(potvrdenie).toHaveCount(0)
    await expect(reset).toBeFocused()
    await expect(r.locator('[data-rz="panel-pouzivatela"]')).toBeVisible()
    const deaktivovat = r.getByRole('button', { name: 'Deaktivovať' })
    await deaktivovat.click()
    await expect(potvrdenie).toHaveAccessibleName(`Deaktivovať ${meno}?`)
    await potvrdenie.getByRole('button', { name: 'Zrušiť' }).click()
    await expect(potvrdenie).toHaveCount(0)
    await expect(deaktivovat).toBeFocused()
    await expect(r).not.toContainText('deaktivovaný')
  })

  test('poistky: vlastný účet a jediný aktívny admin', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/sprava/pouzivatelia')
    const ja = riadok(page, POUZIVATELIA_E2E.admin.email)
    await expect(ja).toContainText('vy')
    await ja.getByRole('button', { name: `Upraviť – ${POUZIVATELIA_E2E.admin.meno}` }).click()
    await expect(ja.getByRole('button', { name: 'Deaktivovať' })).toBeDisabled()
    await expect(ja.getByRole('button', { name: 'Resetovať heslo' })).toBeDisabled()
    await expect(ja).toContainText('Vlastný účet nemôžete deaktivovať.')
    // E2E Admin je jediný aktívny admin – rolu si odobrať nemôže
    const roly = ja.getByRole('group', { name: `Rola – ${POUZIVATELIA_E2E.admin.meno}` })
    await expect(roly.getByRole('button', { name: 'Rozpočtár' })).toBeDisabled()
    await expect(roly.getByRole('button', { name: 'Len na čítanie' })).toBeDisabled()
    await expect(ja).toContainText('Jediný aktívny admin si rolu nemôže odobrať')
  })
})

test.describe('Rozpočtár', () => {
  test('na Používateľov sa nedostane', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/sprava/pouzivatelia')
    await expect(page.getByRole('heading', { name: 'Nemáte oprávnenie' })).toBeVisible()
    await expect(page.locator('[data-pouzivatel]')).toHaveCount(0)
    await expect(page.getByText(POUZIVATELIA_E2E.admin.email)).toHaveCount(0)
  })
})
