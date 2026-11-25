import type { Locator, Page } from '@playwright/test'
import { pockajNaHydrataciu } from './priprava/hydratacia'
import { prihlasenyAko } from './priprava/k4'
import { iba1440, otvorSpravu, overBezPretecenia, panelSpravy, sledujChyby } from './priprava/k4-sprava'
import { vynulujLimitVies, vysledokVies, zalozDodavatelaSVies, zmazDodavatelovVies } from './priprava/k9-firmy'
import { expect, test } from './priprava/test'

/**
 * Správa → Dodávatelia – overenie IČ DPH vo VIES (kolo k9, mock e2e/vies-mock.json): platné s „Použiť názov
 * a adresu“ do prázdnych polí aj s ukázaním rozdielu a „Prepísať“ / „Nechať“, neplatné (výstražne), VIES neodpovedá,
 * sieťová chyba, zlý tvar, pomalá odpoveď („Overujem…“); výsledok sa uloží so záznamom a znovuotvorenie ho ukáže, zmena
 * IČ DPH ho zruší; hľadanie podľa IČ DPH a DIČ; Rozpočtár vidí DIČ, IČ DPH so stavom overenia a adresu iba na čítanie.
 * Dodávateľov „K9 E2E …“ (a názvy z mocku) test po sebe zmaže priamo v databáze.
 */

const ZAKLAD = 'K9 E2E VIES'
const VZOR = 'VZOROVÁ STAVEBNÁ s. r. o.'
const VIES_PLATNE = { stav: 'platne' as const, icDph: 'SK2020000001', kedy: '2026-11-24T10:00:00.000Z', nazov: VZOR, adresa: 'Skúšobná 12\n811 01 Bratislava' }

const riadok = (page: Page, nazov: string) => page.locator(`[data-dodavatel="${nazov}"]`)
const otvor = (page: Page, nazov: string) => riadok(page, nazov).getByRole('button').first()

/** Overí IČ DPH v paneli a počká na výsledok (aj prechodnú hlášku). */
async function over(panel: Locator, cislo: string): Promise<void> {
  await panel.getByLabel('IČ DPH').fill(cislo)
  await panel.getByRole('button', { name: 'Overiť vo VIES' }).click()
}

test.beforeEach(async () => {
  await zmazDodavatelovVies(ZAKLAD)
  await vynulujLimitVies()
})
test.afterAll(() => zmazDodavatelovVies(ZAKLAD))

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('platné: „Použiť názov a adresu“ do prázdnych polí, s rozdielom „Nechať“ / „Prepísať“; uloží sa a znovu sa ukáže; hľadanie podľa IČ DPH a DIČ', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    test.slow()
    const chyby = sledujChyby(page)
    await otvorSpravu(page, 'dodavatelia')
    await pockajNaHydrataciu(page)
    await page.getByRole('button', { name: 'Nový dodávateľ' }).click()
    const panel = panelSpravy(page, 'Nový dodávateľ')
    const vies = vysledokVies(panel)

    // prázdne Názov a Adresa: vyplní ich rovno
    await over(panel, 'sk 2020 000 001')
    await expect(vies.locator('[data-vies="platne"] p')).toHaveText(/^Platné IČ DPH · VZOROVÁ STAVEBNÁ s\. r\. o\., Skúšobná 12, 811 01 Bratislava · overené \d+\. \d+\. \d{4}$/)
    await expect(vies).toHaveAttribute('role', 'status')
    await panel.getByRole('button', { name: 'Použiť názov a adresu' }).click()
    await expect(panel.getByLabel('Názov')).toHaveValue(VZOR)
    await expect(panel.getByLabel('Adresa')).toHaveValue('Skúšobná 12\n811 01 Bratislava')
    await expect(panel.getByRole('button', { name: 'Použiť názov a adresu' })).toHaveCount(0)
    await panel.getByLabel('DIČ').fill('2020000001')
    await panel.getByRole('button', { name: 'Pridať dodávateľa' }).click()
    await expect(panel).toHaveCount(0)
    await expect(page.getByRole('status').filter({ hasText: `Dodávateľ „${VZOR}“ je pridaný.` })).toBeVisible()

    // znovuotvorenie: uložené IČ DPH (normalizované) s overením
    await otvor(page, VZOR).click()
    const upravy = panelSpravy(page, VZOR)
    await expect(upravy.getByLabel('IČ DPH')).toHaveValue('SK2020000001')
    await expect(vysledokVies(upravy).locator('[data-vies="platne"]')).toBeVisible()
    await expect(upravy.getByLabel('DIČ')).toHaveValue('2020000001')

    // vyplnené inak: ukáže rozdiel, „Nechať“ nič nezmení, „Prepísať“ prepíše
    await upravy.getByLabel('Názov').fill(`${ZAKLAD} iný názov`)
    await upravy.getByRole('button', { name: 'Použiť názov a adresu' }).click()
    const rozdiel = upravy.locator('[data-rz="rozdiel-vies"]')
    await expect(rozdiel).toContainText('Prepíše sa:')
    await expect(rozdiel).toContainText(`${ZAKLAD} iný názov → ${VZOR}`)
    await expect(rozdiel).not.toContainText('Adresa')
    await rozdiel.getByRole('button', { name: 'Nechať' }).click()
    await expect(rozdiel).toHaveCount(0)
    await expect(upravy.getByLabel('Názov')).toHaveValue(`${ZAKLAD} iný názov`)
    await upravy.getByRole('button', { name: 'Použiť názov a adresu' }).click()
    await rozdiel.getByRole('button', { name: 'Prepísať' }).click()
    await expect(upravy.getByLabel('Názov')).toHaveValue(VZOR)
    await page.keyboard.press('Escape')
    await expect(upravy).toHaveCount(0)

    // hľadanie podľa IČ DPH (aj s medzerami a bez kódu krajiny) a DIČ
    const hladat = page.getByRole('searchbox', { name: /Hľadať dodávateľa/ })
    for (const dopyt of ['SK2020000001', 'sk 2020 000 001', '2020000001']) {
      await hladat.fill(dopyt)
      await expect(page.locator('[data-dodavatel]')).toHaveCount(1)
      await expect(riadok(page, VZOR)).toBeVisible()
    }
    expect(chyby).toEqual([])
  })

  test('neplatné, VIES neodpovedá, sieťová chyba, zlý tvar, pomalá odpoveď; zmena IČ DPH uložené overenie zruší', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    test.slow()
    const chyby = sledujChyby(page)
    const meno = `${ZAKLAD} stavy`
    await otvorSpravu(page, 'dodavatelia')
    await pockajNaHydrataciu(page)
    await page.getByRole('button', { name: 'Nový dodávateľ' }).click()
    const panel = panelSpravy(page, 'Nový dodávateľ')
    await panel.getByLabel('Názov').fill(meno)
    const vies = vysledokVies(panel)

    // neplatné: výstražne, uloženie neblokuje
    await over(panel, 'SK2020000002')
    await expect(vies.locator('[data-vies="neplatne"]')).toHaveText(/^IČ DPH nie je vo VIES platné · overené \d+\. \d+\. \d{4}$/)
    await panel.getByRole('button', { name: 'Pridať dodávateľa' }).click()
    await expect(panel).toHaveCount(0)
    await otvor(page, meno).click()
    const upravy = panelSpravy(page, meno)
    const viesU = vysledokVies(upravy)
    await expect(viesU.locator('[data-vies="neplatne"]')).toBeVisible()

    // služba neodpovedá a sieťová chyba = „nedá sa overiť“ (nie neplatné, neukladá sa); zlý tvar sa do VIES nepošle
    await over(upravy, 'SK2020000003')
    await expect(viesU).toHaveText('VIES práve neodpovedá, skúste to o chvíľu.')
    await over(upravy, 'SK2020000004')
    await expect(viesU).toHaveText('VIES práve neodpovedá, skúste to o chvíľu.')
    await over(upravy, 'SK12')
    await expect(viesU).toHaveText('IČ DPH nemá správny tvar pre krajinu SK – skontrolujte ho.')
    // pomalá odpoveď: „Overujem…“, opakované kliknutie počas overovania nič nespustí
    await over(upravy, 'SK2020000005')
    await expect(viesU).toHaveText('Overujem…')
    await expect(upravy.getByRole('button', { name: 'Overiť vo VIES' })).toHaveAttribute('aria-disabled', 'true')
    await expect(viesU.locator('[data-vies="platne"]')).toBeVisible({ timeout: 10_000 })

    // iné IČ DPH bez overenia: výsledok zmizne a po uložení ostane zrušený
    await upravy.getByLabel('IČ DPH').fill('SK2020000006')
    await expect(viesU).toBeEmpty()
    await upravy.getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(upravy).toHaveCount(0)
    await otvor(page, meno).click()
    await expect(upravy.getByLabel('IČ DPH')).toHaveValue('SK2020000006')
    await expect(viesU).toBeEmpty()
    await page.keyboard.press('Escape')
    expect(chyby).toEqual([])
  })
})

test.describe('Rozpočtár', () => {
  test.use(prihlasenyAko('rozpoctar'))

  test('vidí DIČ, IČ DPH so stavom overenia a adresu iba na čítanie – bez poľa a bez „Overiť vo VIES“', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    await zalozDodavatelaSVies(`${ZAKLAD} overený`, { dic: '2020000001', icDph: 'SK2020000001', adresa: 'Skúšobná 12\n811 01 Bratislava', vies: VIES_PLATNE })
    await zalozDodavatelaSVies(`${ZAKLAD} neoverený`, { icDph: 'SK2020000006', vies: null })
    await otvorSpravu(page, 'dodavatelia')
    await pockajNaHydrataciu(page)
    await otvor(page, `${ZAKLAD} overený`).click()
    const panel = panelSpravy(page, `${ZAKLAD} overený`)
    const udaje = panel.locator('[data-rz="udaje-dodavatela"]')
    await expect(panel.getByRole('textbox')).toHaveCount(0)
    await expect(panel.getByRole('button', { name: 'Overiť vo VIES' })).toHaveCount(0)
    await expect(udaje).toContainText('DIČ2020000001')
    const icDph = panel.locator('[data-rz="ic-dph-na-citanie"]')
    await expect(icDph).toContainText('SK2020000001')
    await expect(icDph.locator('[data-vies="platne"]')).toHaveText('Platné IČ DPH · VZOROVÁ STAVEBNÁ s. r. o., Skúšobná 12, 811 01 Bratislava · overené 24. 11. 2026')
    await expect(udaje).toContainText('Skúšobná 12')
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await otvor(page, `${ZAKLAD} neoverený`).click()
    await expect(panelSpravy(page, `${ZAKLAD} neoverený`).locator('[data-rz="ic-dph-na-citanie"] [data-vies="neoverene"]')).toHaveText('Neoverené vo VIES')
  })
})

test.describe('rozloženie', () => {
  test.use(prihlasenyAko('admin'))

  test('IČ DPH s „Overiť vo VIES“ (44 px) – vedľa poľa, na mobile pod ním; výsledok sa zalomí v paneli bez posuvu', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorSpravu(page, 'dodavatelia')
    await pockajNaHydrataciu(page)
    await page.getByRole('button', { name: 'Nový dodávateľ' }).click()
    const panel = panelSpravy(page, 'Nový dodávateľ')
    await over(panel, 'SK2020000001')
    await expect(vysledokVies(panel).locator('[data-vies="platne"]')).toBeVisible()
    const [pole, tlacidlo, vysledok, obsah] = await Promise.all([
      panel.getByLabel('IČ DPH').boundingBox(),
      panel.getByRole('button', { name: 'Overiť vo VIES' }).boundingBox(),
      vysledokVies(panel).boundingBox(),
      panel.getByLabel('Názov').boundingBox(),
    ])
    expect(pole && tlacidlo && vysledok && obsah).toBeTruthy()
    if (pole && tlacidlo && vysledok && obsah) {
      expect(tlacidlo.height).toBeGreaterThanOrEqual(44)
      if ((page.viewportSize()?.width ?? 0) < 640) expect(tlacidlo.y).toBeGreaterThan(pole.y + pole.height - 1)
      else expect(tlacidlo.x).toBeGreaterThan(pole.x + pole.width - 1)
      // výsledok nepretečie šírku polí panela
      expect(vysledok.x + vysledok.width).toBeLessThanOrEqual(obsah.x + obsah.width + 1)
    }
    await overBezPretecenia(page)
    await page.keyboard.press('Escape')
    expect(chyby).toEqual([])
  })
})
