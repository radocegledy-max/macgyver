import { obnovNastavenia } from './priprava/databaza'
import { pockajNaHydrataciu } from './priprava/hydratacia'
import { hlavnaNavigacia, otvorPanel, prihlasenyAko } from './priprava/k4'
import { castObrazovky, overBox } from './priprava/k4-nastavenia'
import { iba1440, otvorSpravu, overBezPretecenia, sledujChyby } from './priprava/k4-sprava'
import type { Page } from '@playwright/test'
import { expect, test } from './priprava/test'

/**
 * Správa → Agent → AI a kredit vo Vzhľade B (§4.7, iba Admin; do kola k10 Správa · AI): časti s nadpisom a boxom – AI
 * (vypínač a denné limity v jednom formulári s hláškami pri poliach), Pripojenie (stav kľúča a model; hodnota kľúča sa
 * nikdy neukáže) a Spotreba (tabuľka po používateľoch, dnes / 30 dní). Vypnutá AI ukáže pokojnú vetu z vrstvy AI. Test
 * po sebe vráti nastavenia.
 */

const VYPINAC = 'Zapnúť AI v celej aplikácii'
const FORMULAR = { name: 'AI', exact: true } as const
const otvorAi = (page: Page) => otvorSpravu(page, 'agent', '?zalozka=ai')

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))
  test.afterEach(() => obnovNastavenia())

  test('vypnutie AI a limit tokenov: uloženie, pokojná veta, po obnovení ostane; kľúč sa nezobrazí', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    const chyby = sledujChyby(page)
    await obnovNastavenia()
    await otvorAi(page)
    await pockajNaHydrataciu(page)
    for (const nadpis of ['AI', 'Pripojenie', 'Spotreba']) {
      await expect(page.getByRole('heading', { level: 2, name: nadpis, exact: true })).toBeVisible()
    }
    const formular = page.getByRole('form', FORMULAR)
    const vypinac = formular.getByRole('checkbox', { name: VYPINAC })
    await expect(vypinac).toBeChecked()
    await vypinac.uncheck()
    await expect(formular.locator('[data-rz="neulozene"]')).toBeVisible()
    await formular.getByLabel('Denný limit tokenov na používateľa').fill('50 000')
    await formular.getByRole('button', { name: 'Uložiť nastavenia AI' }).click()
    await expect(formular.getByRole('status').filter({ hasText: 'AI je vypnutá pre celú aplikáciu. Skripty a pravidlá agenta fungujú ďalej.' })).toBeVisible()
    await expect(page.locator('[data-rz="stav-ai"]')).toHaveText('AI asistent je v Nastaveniach vypnutý. Kontroly a výpočty fungujú ďalej.')
    // kľúč sa nikdy nezobrazí, iba stav
    await expect(page.locator('[data-rz="pripojenie-ai"]')).toContainText('Kľúč Claude API')
    await expect(page.locator('[data-rz="pripojenie-ai"]')).toContainText(/nastavený|testovacie odpovede/)
    await expect(page.getByText(/sk-ant-/)).toHaveCount(0)

    await page.reload()
    await pockajNaHydrataciu(page)
    const poObnoveni = page.getByRole('form', FORMULAR)
    await expect(poObnoveni.getByRole('checkbox', { name: VYPINAC })).not.toBeChecked()
    await expect(poObnoveni.getByLabel('Denný limit tokenov na používateľa')).toHaveValue(/^50\s000$/)
    await poObnoveni.getByRole('checkbox', { name: VYPINAC }).check()
    await poObnoveni.getByRole('button', { name: 'Uložiť nastavenia AI' }).click()
    await expect(poObnoveni.getByRole('status').filter({ hasText: 'Nastavenia AI sú uložené.' })).toBeVisible()
    await expect(page.locator('[data-rz="stav-ai"]')).not.toContainText('vypnutý')
    expect(chyby).toEqual([])
  })

  test('neplatný limit nákladov: hláška pri poli, focus naň, nič sa neuloží; prázdne = bez limitu', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    await obnovNastavenia()
    await otvorAi(page)
    await pockajNaHydrataciu(page)
    const formular = page.getByRole('form', FORMULAR)
    const naklady = formular.getByLabel('Denný limit nákladov na používateľa')
    await naklady.fill('veľa')
    await formular.getByRole('button', { name: 'Uložiť nastavenia AI' }).click()
    await expect(naklady).toHaveAttribute('aria-invalid', 'true')
    await expect(naklady).toBeFocused()
    await expect(naklady).toHaveAccessibleDescription(/Denný limit nákladov musí byť suma/)
    await naklady.fill('')
    await formular.getByRole('button', { name: 'Uložiť nastavenia AI' }).click()
    await expect(formular.getByRole('status').filter({ hasText: 'Nastavenia AI sú uložené.' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('form', FORMULAR).getByLabel('Denný limit nákladov na používateľa')).toHaveValue('')
  })

  test('spotreba: prepínač obdobia, tabuľka po používateľoch alebo tichá veta', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    await otvorAi(page)
    await pockajNaHydrataciu(page)
    const spotreba = page.locator('[data-rz="spotreba-ai"]')
    const obdobie = spotreba.getByRole('group', { name: 'Obdobie spotreby' })
    await expect(obdobie.getByRole('button', { name: 'Dnes' })).toHaveAttribute('aria-pressed', 'true')
    await obdobie.getByRole('button', { name: 'Posledných 30 dní' }).click()
    await expect(obdobie.getByRole('button', { name: 'Posledných 30 dní' })).toHaveAttribute('aria-pressed', 'true')
    const tabulka = spotreba.getByRole('table', { name: 'Spotreba AI za posledných 30 dní' })
    const veta = spotreba.getByText('Za posledných 30 dní AI nikto nepoužil.')
    await expect(tabulka.or(veta)).toBeVisible()
    if (await tabulka.isVisible()) {
      await expect(tabulka.getByRole('columnheader')).toHaveText(['Používateľ', 'Volania', 'Tokeny', 'Náklad'])
      await expect(tabulka.getByRole('rowheader', { name: 'Spolu' })).toBeVisible()
    }
  })
})

for (const [nazov, rola] of [
  ['Rozpočtár', 'rozpoctar'],
  ['Len na čítanie', 'citatel'],
] as const) {
  test.describe(nazov, () => {
    test.use(prihlasenyAko(rola))

    test('Agenta (AI a kredit) v Správe nevidí', async ({ page }, testInfo) => {
      test.skip(!iba1440(testInfo.project.name), 'oprávnenie nezávisí od šírky okna')
      await otvorSpravu(page, 'agent', '?zalozka=ai')
      await expect(page.getByText('Nemáte oprávnenie')).toBeVisible()
      await expect(page.getByRole('form', FORMULAR)).toHaveCount(0)
      await expect(hlavnaNavigacia(await otvorPanel(page)).getByRole('link', { name: 'Agent', exact: true })).toHaveCount(0)
    })
  })
}

test.describe('rozloženie', () => {
  test.use(prihlasenyAko('admin'))

  test('bez vodorovného posuvu; časti v boxoch, spotreba ako tabuľka v boxe; vypínač s cieľom dotyku 44 px', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorAi(page)
    await pockajNaHydrataciu(page)
    await overBezPretecenia(page)
    for (const cast of ['AI', 'Pripojenie', 'Spotreba']) await overBox(castObrazovky(page, cast).locator(':scope > div').last())
    const obal = page.locator('[data-rz="ai-zapnute"]')
    expect((await obal.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
    expect(chyby).toEqual([])
  })
})
