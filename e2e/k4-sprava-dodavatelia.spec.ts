import type { Locator, Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { pockajNaHydrataciu } from './priprava/hydratacia'
import { prihlasenyAko } from './priprava/k4'
import { iba1440, menuSpravy, otvorSpravu, overBezPretecenia, panelSpravy, sledujChyby } from './priprava/k4-sprava'
import { overModalnePotvrdenie } from './priprava/potvrdenie'
import { expect, test } from './priprava/test'

/**
 * Správa · Dodávatelia vo Vzhľade B (§4.7): hľadanie a výber stavu v jednom riadku, tabuľka v boxe (Dodávateľ s IČO,
 * Kontakt, Rabat, Položky v cenníku, Stav; celý riadok otvára panel), panel dodávateľa (Dialog panel) – Admin
 * zakladá s hláškami pri poliach, upravuje,
 * rieši súbežnú úpravu („Načítať znova“), deaktivuje a maže bez položiek (modálne potvrdenie); dodávateľ s položkami
 * sa zmazať nedá a vedie do Položiek a cien. Rozpočtár iba číta, Čitateľ nemá prístup. Funkčné toky pri 1 440 px,
 * rozloženie pri každej šírke. Dodávateľov „K4 E2E …“ test po sebe zmaže priamo v databáze.
 */

const ZAKLAD = 'K4 E2E dodávateľ'

/** Riadok tabuľky podľa názvu dodávateľa (`tr[data-dodavatel]`) a jeho jediný čin – otvorenie panela (tlačidlo s názvom). */
const riadok = (page: Page, nazov: string) => page.locator(`[data-dodavatel="${nazov}"]`)
const otvor = (page: Page, nazov: string) => riadok(page, nazov).getByRole('button', { name: new RegExp(`^${nazov.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) })
const nazov = (zaklad: string, projekt: string) => `${ZAKLAD} ${zaklad} ${projekt} ${Date.now().toString(36)}`

async function zmazDodavatelovZTestu(): Promise<void> {
  const adresa = process.env.DATABASE_URL_TEST as string
  overTestovaciuDatabazu(adresa)
  const db = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
  try {
    await db.execute(sql`delete from dodavatel where nazov like ${`${ZAKLAD}%`}`)
  } finally {
    await db.$client.end()
  }
}

/** Založí dodávateľa cez „Nový dodávateľ“ (iba názov) a počká na jeho riadok. */
async function zalozVUi(page: Page, meno: string): Promise<void> {
  await page.getByRole('button', { name: 'Nový dodávateľ' }).click()
  const panel = panelSpravy(page, 'Nový dodávateľ')
  await panel.getByLabel('Názov').fill(meno)
  await panel.getByRole('button', { name: 'Pridať dodávateľa' }).click()
  await expect(panel).toHaveCount(0)
  await expect(riadok(page, meno)).toBeVisible()
}

test.afterAll(() => zmazDodavatelovZTestu())

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('založenie s hláškou pri poli, duplicita, Esc vráti focus; úprava, deaktivácia, výber stavu, hľadanie a zmazanie', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    test.slow()
    const chyby = sledujChyby(page)
    const meno = nazov('Tok', testInfo.project.name)
    const email = `objednavky-${Date.now().toString(36)}@e2e.sk`
    await otvorSpravu(page, 'dodavatelia')
    await pockajNaHydrataciu(page)
    // jediné hlavné tlačidlo obrazovky
    const nove = page.getByRole('button', { name: 'Nový dodávateľ' })
    await expect(nove).toBeVisible()
    await expect(page.getByText('Iba na čítanie – upravuje administrátor.')).toHaveCount(0)

    // panel: focus v prvom poli, zlé IČO → hláška pri poli a focus naň; opravené → pridané
    await nove.click()
    const panel = panelSpravy(page, 'Nový dodávateľ')
    await expect(panel).toBeVisible()
    await expect(panel.getByLabel('Názov')).toBeFocused()
    await panel.getByLabel('Názov').fill(meno)
    await panel.getByLabel('IČO').fill('12ab')
    await panel.getByRole('button', { name: 'Pridať dodávateľa' }).click()
    await expect(panel.getByLabel('IČO')).toHaveAttribute('aria-invalid', 'true')
    await expect(panel.getByLabel('IČO')).toBeFocused()
    await expect(panel.getByLabel('IČO')).toHaveAccessibleDescription(/IČO má 6 až 8 číslic/)
    await panel.getByLabel('IČO').fill('12 345 678')
    await panel.getByLabel('E-mail').fill(email)
    await panel.getByLabel('Predvolený rabat').fill('12')
    await panel.getByRole('button', { name: 'Pridať dodávateľa' }).click()
    await expect(panel).toHaveCount(0)
    await expect(page.getByRole('status').filter({ hasText: `Dodávateľ „${meno}“ je pridaný.` })).toBeVisible()
    await expect(riadok(page, meno)).toContainText('IČO 12345678')
    await expect(riadok(page, meno)).toContainText(/12\s%/)
    await expect(riadok(page, meno)).toContainText(/0\spoložiek/)

    // rovnaký názov (iné veľké písmená) → hláška pri poli ešte pred odoslaním; Esc zavrie a vráti focus
    await nove.click()
    await panel.getByLabel('Názov').fill(meno.toUpperCase())
    await panel.getByRole('button', { name: 'Pridať dodávateľa' }).click()
    await expect(panel.getByLabel('Názov')).toHaveAccessibleDescription(/už existuje/)
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await expect(nove).toBeFocused()

    // úprava: panel s názvom; po uložení sa zavrie a focus sa vráti na riadok
    await otvor(page, meno).click()
    const upravy = panelSpravy(page, meno)
    await expect(upravy).toBeVisible()
    await expect(upravy.locator('[data-rz="polozky-dodavatela"]')).toContainText('Žiadna položka cenníka zatiaľ nemá tohto dodávateľa.')
    await upravy.getByLabel('Kontaktná osoba').fill('Ján Testovací')
    await upravy.getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(upravy).toHaveCount(0)
    await expect(otvor(page, meno)).toBeFocused()
    await expect(page.getByRole('status').filter({ hasText: `Zmeny dodávateľa „${meno}“ sú uložené.` })).toBeVisible()
    await otvor(page, meno).click()
    await expect(upravy.getByLabel('Kontaktná osoba')).toHaveValue('Ján Testovací')

    // deaktivácia v paneli (panel ostane otvorený) → stav v riadku a výber stavu
    await upravy.getByRole('button', { name: 'Deaktivovať' }).click()
    await expect(upravy.getByRole('button', { name: 'Aktivovať' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(upravy).toHaveCount(0)
    await expect(riadok(page, meno)).toContainText('neaktívny')
    await expect(riadok(page, meno)).toHaveAttribute('data-aktivny', 'nie')
    const stav = page.locator('[data-rz="filtre-dodavatelov"]').getByLabel('Stav dodávateľa')
    await stav.selectOption('neaktivni')
    await expect(riadok(page, meno)).toBeVisible()
    for (const r of await page.locator('[data-dodavatel]').all()) await expect(r).toHaveAttribute('data-aktivny', 'nie')
    await stav.selectOption('aktivni')
    await expect(riadok(page, meno)).toHaveCount(0)
    await stav.selectOption('vsetci')

    // hľadanie bez diakritiky aj podľa IČO a e-mailu
    const hladat = page.getByRole('searchbox', { name: /Hľadať dodávateľa/ })
    await hladat.fill('12345678')
    await expect(riadok(page, meno)).toBeVisible()
    await hladat.fill(email.toUpperCase())
    await expect(page.locator('[data-dodavatel]')).toHaveCount(1)
    await hladat.fill('xyz-nic')
    await expect(page.getByText('Hľadaniu „xyz-nic“ nezodpovedá žiadny dodávateľ.')).toBeVisible()
    await hladat.fill('')

    // zmazanie s potvrdením (bez položiek v cenníku); focus sa vráti na hľadanie
    await otvor(page, meno).click()
    await upravy.getByRole('button', { name: 'Zmazať', exact: true }).click()
    const potvrdenie = upravy.getByRole('alertdialog')
    await expect(potvrdenie).toHaveAccessibleName(`Zmazať dodávateľa „${meno}“?`)
    await potvrdenie.getByRole('button', { name: 'Zmazať', exact: true }).click()
    await expect(upravy).toHaveCount(0)
    await expect(riadok(page, meno)).toHaveCount(0)
    await expect(page.getByRole('status').filter({ hasText: `Dodávateľ „${meno}“ je zmazaný.` })).toBeVisible()
    await expect(hladat).toBeFocused()
    expect(chyby).toEqual([])
  })

  test('potvrdenie zmazania je modálne: pasca focusu, Esc zavrie iba potvrdenie (panel ostane), Zrušiť vráti focus na „Zmazať“', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    const chyby = sledujChyby(page)
    const meno = nazov('Potvrdenie', testInfo.project.name)
    await otvorSpravu(page, 'dodavatelia')
    await pockajNaHydrataciu(page)
    await zalozVUi(page, meno)
    await otvor(page, meno).click()
    const panel = panelSpravy(page, meno)
    const zmazat = panel.getByRole('button', { name: 'Zmazať', exact: true })
    await zmazat.click()
    const potvrdenie = panel.getByRole('alertdialog')
    await overModalnePotvrdenie(page, potvrdenie, {
      nazov: `Zmazať dodávateľa „${meno}“?`,
      popis: 'Zmazanie sa nedá vrátiť. V histórii zmien ostane záznam.',
      tlacidla: ['Zmazať', 'Zrušiť'],
    })
    await page.keyboard.press('Escape')
    await expect(potvrdenie).toHaveCount(0)
    await expect(panel).toBeVisible()
    await expect(zmazat).toBeFocused()
    await zmazat.click()
    await potvrdenie.getByRole('button', { name: 'Zrušiť' }).click()
    await expect(potvrdenie).toHaveCount(0)
    await expect(zmazat).toBeFocused()
    // klik vedľa panela ho zavrie a focus sa vráti na riadok
    await page.mouse.click(40, 400)
    await expect(panel).toHaveCount(0)
    await expect(otvor(page, meno)).toBeFocused()
    expect(chyby).toEqual([])
  })

  test('súbežná úprava: druhé okno uloží skôr → hláška s menom a „Načítať znova“ v pätke panela', async ({ page, context }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    const meno = nazov('Súbežný', testInfo.project.name)
    await otvorSpravu(page, 'dodavatelia')
    await pockajNaHydrataciu(page)
    await zalozVUi(page, meno)
    await otvor(page, meno).click()
    const panel = panelSpravy(page, meno)
    await panel.getByLabel('Telefón').fill('+421 900 111 222')

    const druhe = await context.newPage()
    await otvorSpravu(druhe, 'dodavatelia')
    await pockajNaHydrataciu(druhe)
    await otvor(druhe, meno).click()
    await panelSpravy(druhe, meno).getByLabel('Kontaktná osoba').fill('Iný kolega')
    await panelSpravy(druhe, meno).getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(panelSpravy(druhe, meno)).toHaveCount(0)
    await druhe.close()

    await panel.getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(panel.getByRole('status').filter({ hasText: /medzitým zmenil E2E Admin/ })).toBeVisible()
    await panel.getByRole('button', { name: 'Načítať znova' }).click()
    await expect(panel.getByLabel('Kontaktná osoba')).toHaveValue('Iný kolega')
    await panel.getByLabel('Telefón').fill('+421 900 111 222')
    await panel.getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(panel).toHaveCount(0)
    await otvor(page, meno).click()
    await expect(panel.getByLabel('Telefón')).toHaveValue('+421 900 111 222')
    await expect(panel.getByLabel('Kontaktná osoba')).toHaveValue('Iný kolega')
  })

  test('dodávateľ s položkami: zmazať sa nedá (vysvetlenie), položky v paneli a odkaz do Položiek a cien', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    await otvorSpravu(page, 'dodavatelia')
    await pockajNaHydrataciu(page)
    await expect(riadok(page, 'SIKO')).toContainText(/\d+\spolož/)
    await otvor(page, 'SIKO').click()
    const panel = panelSpravy(page, 'SIKO')
    await expect(panel.getByRole('button', { name: 'Zmazať', exact: true })).toHaveCount(0)
    await expect(panel).toContainText('Dodávateľ s položkami v cenníku sa nedá zmazať')
    await expect(panel.getByRole('list', { name: 'Položky dodávateľa SIKO' }).getByRole('listitem').first()).toBeVisible()
    const odkaz = panel.getByRole('link', { name: /^(Otvoriť v cenníku|Všetky položky v cenníku)/ })
    await expect(odkaz).toHaveAttribute('href', /^\/sprava\/cennik\?dodavatel=[0-9a-f-]{36}$/)
    await odkaz.click()
    await expect(page).toHaveURL(/\/sprava\/cennik\?dodavatel=/)
  })
})

test.describe('Rozpočtár', () => {
  test.use(prihlasenyAko('rozpoctar'))

  test('číta: tichý riadok namiesto tlačidiel, panel bez formulára a bez zmazania; Ceny a prirážky v menu nie sú', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    await otvorSpravu(page, 'dodavatelia')
    await pockajNaHydrataciu(page)
    await expect(page.getByText('Iba na čítanie – upravuje administrátor.').first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Nový dodávateľ' })).toHaveCount(0)
    await expect(menuSpravy(page).getByRole('link', { name: 'Ceny a prirážky' })).toHaveCount(0)
    await otvor(page, 'SIKO').click()
    const panel = panelSpravy(page, 'SIKO')
    await expect(panel).toBeVisible()
    await expect(panel.getByRole('form')).toHaveCount(0)
    await expect(panel.getByRole('textbox')).toHaveCount(0)
    await expect(panel.getByRole('button', { name: /^(Zmazať|Deaktivovať|Uložiť zmeny)$/ })).toHaveCount(0)
    await expect(panel.locator('[data-rz="udaje-dodavatela"]')).toContainText('Predvolený rabat')
    await expect(panel.getByRole('list', { name: 'Položky dodávateľa SIKO' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
  })
})

test.describe('Len na čítanie', () => {
  test.use(prihlasenyAko('citatel'))

  test('nemá prístup', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    await otvorSpravu(page, 'dodavatelia')
    await expect(page.getByText('Nemáte oprávnenie')).toBeVisible()
    await expect(page.locator('[data-dodavatel]')).toHaveCount(0)
  })
})

test.describe('rozloženie', () => {
  test.use(prihlasenyAko('admin'))

  test('bez vodorovného posuvu; jeden riadok filtrov; tabuľka v boxe, klik na riadok otvorí panel; panel pri 390 px cez celú šírku, inak 480 px', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorSpravu(page, 'dodavatelia')
    await pockajNaHydrataciu(page)
    await expect(riadok(page, 'SIKO')).toBeVisible()
    await overBezPretecenia(page)
    // hľadanie a výber stavu nad zoznamom; žiadne tiene
    const filtre = page.locator('[data-rz="filtre-dodavatelov"]')
    await expect(filtre.getByRole('searchbox')).toBeVisible()
    await expect(filtre.getByLabel('Stav dodávateľa')).toBeVisible()
    expect(await riadok(page, 'SIKO').evaluate((el) => getComputedStyle(el).boxShadow)).toBe('none')
    // tabuľka v boxe (rámik, polomer 12 px) so štítkami stĺpcov verzálkami; filtre v jednom rade (spodky zarovnané)
    const tabulka = page.getByRole('table', { name: 'Dodávatelia' })
    expect(await page.getByRole('region', { name: 'Tabuľka dodávateľov' }).locator('..').evaluate((el) => getComputedStyle(el).borderRadius)).toBe('12px')
    expect(await tabulka.getByRole('columnheader', { name: 'Dodávateľ' }).evaluate((el) => getComputedStyle(el).textTransform)).toBe('uppercase')
    const [hladanie, vyber] = await Promise.all([filtre.getByRole('searchbox').boundingBox(), filtre.getByLabel('Stav dodávateľa').boundingBox()])
    if (hladanie && vyber && Math.abs(hladanie.x - vyber.x) > 1) expect(Math.round(hladanie.y + hladanie.height)).toBe(Math.round(vyber.y + vyber.height))

    // klik do riadku mimo názvu (bunka Stav) otvorí panel – plocha činu riadku leží nad bunkami (force: klik na súradnice bunky)
    await riadok(page, 'SIKO').locator('td:visible').last().click({ force: true })
    const panel: Locator = panelSpravy(page, 'SIKO')
    await expect(panel).toBeVisible()
    const sirka = page.viewportSize()?.width ?? 0
    const box = await panel.boundingBox()
    expect(box).toBeTruthy()
    if (box && sirka < 768) expect(box.width).toBeGreaterThanOrEqual(sirka - 1)
    if (box && sirka >= 768) expect(box.width).toBeLessThanOrEqual(481)
    // pätka panela s Uložiť ostáva v okne aj pri dlhom obsahu
    const ulozit = panel.getByRole('button', { name: 'Uložiť zmeny' })
    await expect(ulozit).toBeInViewport()
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    expect(chyby).toEqual([])
  })
})
