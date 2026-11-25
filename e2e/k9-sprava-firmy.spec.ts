import type { Page } from '@playwright/test'
import { nastavFirmuAPonuku, obnovNastavenia } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { prihlasenyAko } from './priprava/k4'
import { overBox, pocetHlavnychTlacidiel } from './priprava/k4-nastavenia'
import { iba1440, menuSpravy, otvorSpravu, overBezPretecenia, sledujChyby } from './priprava/k4-sprava'
import { overModalnePotvrdenie } from './priprava/potvrdenie'
import {
  idPredvolenejFirmy,
  pomenujPredvolenuFirmu,
  pridajFirmu,
  riadokFirmy,
  stavFirmy,
  tabulkaFiriem,
  udajeFirmy,
  vynulujLimitVies,
  vysledokVies,
} from './priprava/k9-firmy'
import { expect, test } from './priprava/test'

/**
 * Správa → Firmy a ponuka s viacerými firmami (kolo k9, iba Admin): s jednou firmou obrazovka ako doteraz (bez otázky
 * na firmu, iba nenápadne „Pridať ďalšiu firmu“), pridanie druhej firmy dialógom (od kola k10 začína prázdna) a tretej
 * kópiou (údaje, logo, texty), zoznam firiem (logo, IČO, počet zákaziek, štítok stavu), predvolená, deaktivácia,
 * odstránenie iba nepoužitej (potvrdenie; použitá a predvolená s vetou prečo), VIES pri firme (výsledok sa uloží
 * s údajmi, zmena IČ DPH ho zruší), Rozpočtár a Čitateľ obrazovku nevidia, História zmien ukáže zmeny firmy.
 * Funkčné toky pri 1 440 px, rozloženie pri každej šírke. Firmy po každom teste späť na jednu predvolenú.
 */

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
const PRVA = {
  firmaNazov: 'K9 Prvá s. r. o.',
  firmaAdresa: 'Hlavná 1, 811 01 Bratislava',
  firmaIco: '36123456',
  firmaLogo: PNG,
  ponukaUvod: 'K9 úvod ponuky: ďakujeme za záujem.',
  ponukaZaver: 'K9 záver ponuky.',
  ponukaPlatnostDni: 21,
}
const UUID = /\/sprava\/firma\/[0-9a-f-]{36}$/

/** Späť na zoznam cez tichý odkaz „‹ Firmy a ponuka“. */
async function naZoznam(page: Page): Promise<void> {
  await page.locator('[data-rz="spat-na-firmy"]').click()
  await expect(page).toHaveURL(/\/sprava\/firma$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Firmy a ponuka', exact: true })).toBeVisible()
}

/** Otvorí úpravu firmy zo zoznamu (odkaz s názvom v riadku). */
async function otvorFirmu(page: Page, nazov: string): Promise<void> {
  await riadokFirmy(page, nazov).getByRole('link').click()
  await expect(page).toHaveURL(UUID)
  await expect(page.getByRole('heading', { level: 1, name: nazov, exact: true })).toBeVisible()
  await pockajNaHydrataciu(page)
}

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))
  test.afterEach(() => obnovNastavenia())

  test('jedna firma bez otázok; druhá dialógom (prázdna – kolo k10), tretia kópiou; zoznam; História zmien', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    test.slow()
    const chyby = sledujChyby(page)
    await obnovNastavenia()
    await nastavFirmuAPonuku(PRVA)
    await otvorSpravu(page, 'firma')
    await pockajNaHydrataciu(page)

    // jedna firma: úprava rovno, žiadny zoznam ani otázka na predvolenú, iba nenápadne „Pridať ďalšiu firmu“
    await expect(tabulkaFiriem(page)).toHaveCount(0)
    await expect(udajeFirmy(page).getByLabel('Názov firmy')).toHaveValue(PRVA.firmaNazov)
    await expect(stavFirmy(page)).toContainText('Všetky ponuky vystavuje táto firma.')
    await expect(stavFirmy(page).getByRole('button')).toHaveText(['Vytvoriť kópiu'])
    await expect.poll(() => pocetHlavnychTlacidiel(page)).toBe(0)

    // dialóg „Nová firma“: prázdny názov = hláška pri poli, Esc zavrie a vráti focus
    const pridat = page.getByRole('button', { name: 'Pridať ďalšiu firmu' })
    await pridat.click()
    const dialog = page.getByRole('dialog', { name: 'Nová firma' })
    // kolo k10: nová firma začína prázdna (nič sa nepreberá z predvolenej)
    await expect(dialog).toHaveAccessibleDescription('Údaje, logo a texty ponuky doplníte v úprave firmy.')
    const nazov = dialog.getByLabel('Názov firmy')
    await expect(nazov).toBeFocused()
    await dialog.getByRole('button', { name: 'Pridať firmu' }).click()
    await expect(nazov).toHaveAccessibleDescription('Zadajte názov firmy.')
    await expect(nazov).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(pridat).toBeFocused()

    // klávesnicou: Enter otvorí dialóg, Enter vo formulári pridá firmu a otvorí jej úpravu
    await page.keyboard.press('Enter')
    await expect(nazov).toBeFocused()
    await page.keyboard.type('K9 Druhá a. s.')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(UUID)
    await expect(page.getByRole('heading', { level: 1, name: 'K9 Druhá a. s.', exact: true })).toBeVisible()
    await pockajNaHydrataciu(page)
    await expect(page.getByRole('status').filter({ hasText: 'Firma je pridaná. Doplňte jej údaje a logo.' })).toBeVisible()
    await expect(page.getByText('Aktívna firma · 0 zákaziek')).toBeVisible()
    await expect(page.getByRole('form', { name: 'Texty ponuky' }).getByLabel('Úvod')).toHaveValue('')
    await expect(page.getByRole('form', { name: 'Texty ponuky' }).getByLabel('Platnosť ponuky')).toHaveValue('30')
    await expect(udajeFirmy(page).getByLabel('IČO')).toHaveValue('')
    await expect(page.locator('[data-rz="bez-loga"]')).toBeVisible()
    await expect(page.locator('[data-rz="chybajuce-udaje"]')).toContainText('V ponuke zatiaľ chýba: logo, adresa, IČO, DIČ a IČ DPH.')
    // ukážka ponuky = PDF s touto firmou
    await expect(page.locator('[data-rz="ukazkove-pdf"]')).toHaveAttribute('href', new RegExp(`firma=${page.url().split('/').pop()}$`))
    // po obnovení stránky sa hláška o pridaní neopakuje
    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(page.getByText('Firma je pridaná.')).toHaveCount(0)

    // zoznam: dve firmy, jediný hlavný čin „Pridať firmu“
    await naZoznam(page)
    await expect(tabulkaFiriem(page).locator('tbody > tr')).toHaveCount(2)
    await expect(riadokFirmy(page, PRVA.firmaNazov)).toContainText(`IČO ${PRVA.firmaIco}`)
    await expect(riadokFirmy(page, PRVA.firmaNazov)).toContainText('predvolená')
    await expect(riadokFirmy(page, PRVA.firmaNazov).locator('img[data-rz="logo-v-zozname"]')).toHaveAttribute('src', /^data:image\/png;base64,/)
    await expect(riadokFirmy(page, PRVA.firmaNazov)).toContainText(/[1-9]\d*\szákaz/)
    await expect(riadokFirmy(page, 'K9 Druhá a. s.')).toContainText(/0\szákaziek/)
    await expect(riadokFirmy(page, 'K9 Druhá a. s.')).toHaveAttribute('data-stav', 'aktivna')
    await expect(page.getByRole('button', { name: 'Pridať firmu' })).toBeVisible()
    await expect.poll(() => pocetHlavnychTlacidiel(page)).toBe(1)

    // tretia kópiou predvolenej: údaje, logo aj texty; otvorí sa kópia
    await otvorFirmu(page, PRVA.firmaNazov)
    await expect(page.getByText(/^Predvolená firma · \d+\szákaz/)).toBeVisible()
    await stavFirmy(page).getByRole('button', { name: 'Vytvoriť kópiu' }).click()
    await expect(page.getByRole('heading', { level: 1, name: `${PRVA.firmaNazov} (kópia)`, exact: true })).toBeVisible()
    await pockajNaHydrataciu(page)
    await expect(page.getByRole('status').filter({ hasText: 'Kópia je vytvorená.' })).toBeVisible()
    await expect(udajeFirmy(page).getByLabel('IČO')).toHaveValue(PRVA.firmaIco)
    await expect(page.locator('img[data-rz="logo-firmy"]')).toHaveAttribute('src', /^data:image\/png;base64,/)
    await expect(page.getByRole('form', { name: 'Texty ponuky' }).getByLabel('Záver')).toHaveValue(PRVA.ponukaZaver)
    await udajeFirmy(page).getByLabel('Názov firmy').fill('K9 Tretia s. r. o.')
    await udajeFirmy(page).getByRole('button', { name: 'Uložiť údaje firmy' }).click()
    await expect(udajeFirmy(page).getByRole('status').filter({ hasText: 'Údaje firmy sú uložené' })).toBeVisible()
    await naZoznam(page)
    await expect(tabulkaFiriem(page).locator('tbody > tr')).toHaveCount(3)
    await expect(page.locator('[data-rz="tabulka-firiem"]')).toContainText(/3\sfirmy/)

    // História zmien: zmeny firiem čitateľne a s názvom firmy
    await otvorSpravu(page, 'historia', '?druh=firmy')
    const zaznamy = page.getByRole('table', { name: 'Zmeny' }).locator('tbody > tr')
    await expect(zaznamy.filter({ hasText: 'Nová firma' }).filter({ hasText: 'K9 Druhá a. s.' })).toHaveCount(1)
    await expect(zaznamy.filter({ hasText: 'Kópia firmy' }).first()).toBeVisible()
    await expect(zaznamy.filter({ hasText: 'Údaje firmy' }).filter({ hasText: 'K9 Tretia s. r. o.' }).first()).toBeVisible()
    expect(chyby).toEqual([])
  })

  test('predvolená, deaktivácia, odstránenie iba nepoužitej (potvrdenie); posledná firma = obrazovka bez zoznamu', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    test.slow()
    const chyby = sledujChyby(page)
    await obnovNastavenia()
    await pomenujPredvolenuFirmu('K9 Prvá s. r. o.')
    await pridajFirmu('K9 Druhá a. s.')
    await otvorSpravu(page, 'firma')
    await pockajNaHydrataciu(page)

    // deaktivácia: štítok, veta, bez „Nastaviť ako predvolenú“; v zozname stlmená so štítkom
    await otvorFirmu(page, 'K9 Druhá a. s.')
    const stav = stavFirmy(page)
    await stav.getByRole('button', { name: 'Deaktivovať' }).click()
    await expect(stav.getByRole('status').filter({ hasText: 'Firma je deaktivovaná' })).toBeVisible()
    await expect(stav.locator('[data-rz="stitok-stavu"]')).toHaveText('neaktívna')
    await expect(page.getByText('Neaktívna firma · 0 zákaziek')).toBeVisible()
    await expect(stav.getByRole('button', { name: 'Nastaviť ako predvolenú' })).toHaveCount(0)
    await naZoznam(page)
    await expect(riadokFirmy(page, 'K9 Druhá a. s.')).toHaveAttribute('data-stav', 'neaktivna')
    await expect(riadokFirmy(page, 'K9 Druhá a. s.')).toContainText('neaktívna')

    // aktivácia a predvolená: predvolenú nejde deaktivovať ani odstrániť
    await otvorFirmu(page, 'K9 Druhá a. s.')
    await stav.getByRole('button', { name: 'Aktivovať' }).click()
    await expect(stav.getByRole('status').filter({ hasText: 'Firma je znova aktívna.' })).toBeVisible()
    await stav.getByRole('button', { name: 'Nastaviť ako predvolenú' }).click()
    await expect(stav.getByRole('status').filter({ hasText: 'Firma „K9 Druhá a. s.“ je predvolená' })).toBeVisible()
    await expect(stav.locator('[data-rz="stitok-stavu"]')).toHaveText('predvolená')
    await expect(stav.getByRole('button', { name: /^(Deaktivovať|Odstrániť|Nastaviť ako predvolenú)$/ })).toHaveCount(0)
    await expect(stav.locator('[data-rz="veta-stavu"]')).toHaveText('Predvolená firma sa nedá odstrániť ani deaktivovať. Najprv nastavte ako predvolenú inú firmu.')

    // použitá firma (zákazky) sa nedá odstrániť – veta prečo
    await naZoznam(page)
    await expect(riadokFirmy(page, 'K9 Prvá s. r. o.')).toHaveAttribute('data-stav', 'aktivna')
    await otvorFirmu(page, 'K9 Prvá s. r. o.')
    await expect(stav.getByRole('button', { name: 'Odstrániť' })).toHaveCount(0)
    await expect(stav.locator('[data-rz="veta-stavu"]')).toContainText(/^Firma vystavuje ponuky v \d+\szákazk.* – nedá sa odstrániť\. Ak ju už nepoužívate, deaktivujte ju\.$/)
    // späť predvolená, aby sa druhá (nepoužitá) dala odstrániť
    await stav.getByRole('button', { name: 'Nastaviť ako predvolenú' }).click()
    await expect(stav.locator('[data-rz="stitok-stavu"]')).toHaveText('predvolená')

    // odstránenie nepoužitej: modálne potvrdenie, Zrušiť vráti focus; po odstránení posledná firma = obrazovka ako doteraz
    await naZoznam(page)
    await otvorFirmu(page, 'K9 Druhá a. s.')
    const odstranit = stav.getByRole('button', { name: 'Odstrániť', exact: true })
    await odstranit.click()
    const potvrdenie = stav.getByRole('alertdialog')
    await overModalnePotvrdenie(page, potvrdenie, {
      nazov: 'Odstrániť firmu „K9 Druhá a. s.“?',
      popis: 'Odstránenie sa nedá vrátiť. V histórii zmien ostane záznam.',
      tlacidla: ['Odstrániť', 'Zrušiť'],
    })
    await potvrdenie.getByRole('button', { name: 'Zrušiť' }).click()
    await expect(potvrdenie).toHaveCount(0)
    await expect(odstranit).toBeFocused()
    const idDruhej = page.url().split('/').pop() as string
    await odstranit.click()
    await potvrdenie.getByRole('button', { name: 'Odstrániť', exact: true }).click()
    await expect(page).toHaveURL(/\/sprava\/firma$/)
    await expect(page.getByRole('status').filter({ hasText: 'Firma „K9 Druhá a. s.“ je odstránená.' })).toBeVisible()
    await expect(tabulkaFiriem(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Pridať ďalšiu firmu' })).toBeVisible()
    await expect(udajeFirmy(page).getByLabel('Názov firmy')).toHaveValue('K9 Prvá s. r. o.')

    // jediná firma na vlastnej adrese → obrazovka bez zoznamu; odstránená / neznáma firma 404
    await otvorStranku(page, `/sprava/firma/${await idPredvolenejFirmy()}`)
    await expect(page).toHaveURL(/\/sprava\/firma$/)
    expect((await page.goto(`/sprava/firma/${idDruhej}`))?.status()).toBe(404)

    // História zmien
    await otvorSpravu(page, 'historia', '?druh=firmy')
    const zaznamy = page.getByRole('table', { name: 'Zmeny' }).locator('tbody > tr')
    for (const co of ['Deaktivovaná firma', 'Aktivovaná firma', 'Predvolená firma', 'Zmazaná firma']) await expect(zaznamy.filter({ hasText: co }).first()).toBeVisible()
    await expect(zaznamy.filter({ hasText: 'Zmazaná firma' }).first()).toContainText('K9 Druhá a. s.')
    expect(chyby.filter((c) => !c.includes('404'))).toEqual([])
  })

  test('VIES pri firme: platné → „Použiť názov a adresu“, uloží sa s údajmi; neplatné, zlý tvar; zmena IČ DPH overenie zruší', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    test.slow()
    const chyby = sledujChyby(page)
    await obnovNastavenia()
    await vynulujLimitVies()
    await otvorSpravu(page, 'firma')
    await pockajNaHydrataciu(page)
    const f = udajeFirmy(page)
    const vies = vysledokVies(f)
    const icDph = f.getByLabel('IČ DPH')

    // platné: do prázdnych polí rovno; overenie sa uloží s údajmi („Neuložené zmeny“)
    await icDph.fill('sk 2020 000 001')
    await f.getByRole('button', { name: 'Overiť vo VIES' }).click()
    await expect(vies.locator('[data-vies="platne"] p')).toHaveText(/^Platné IČ DPH · VZOROVÁ STAVEBNÁ s\. r\. o\., Skúšobná 12, 811 01 Bratislava · overené \d+\. \d+\. \d{4}$/)
    await expect(icDph).toHaveAccessibleDescription(/Platné IČ DPH/)
    await f.getByRole('button', { name: 'Použiť názov a adresu' }).click()
    await expect(f.getByLabel('Názov firmy')).toHaveValue('VZOROVÁ STAVEBNÁ s. r. o.')
    await expect(f.getByLabel('Adresa')).toHaveValue('Skúšobná 12\n811 01 Bratislava')
    await expect(f.locator('[data-rz="neulozene"]')).toBeVisible()
    await f.getByRole('button', { name: 'Uložiť údaje firmy' }).click()
    await expect(f.getByRole('status').filter({ hasText: 'Údaje firmy sú uložené' })).toBeVisible()
    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(icDph).toHaveValue('SK2020000001')
    await expect(vies.locator('[data-vies="platne"]')).toBeVisible()
    await expect(f.getByRole('button', { name: 'Použiť názov a adresu' })).toHaveCount(0)

    // neplatné (výstražne, uloženie neblokuje); zlý tvar sa do VIES nepošle
    await icDph.fill('SK2020000002')
    await expect(vies).toBeEmpty()
    await f.getByRole('button', { name: 'Overiť vo VIES' }).click()
    await expect(vies.locator('[data-vies="neplatne"]')).toHaveText(/^IČ DPH nie je vo VIES platné · overené /)
    await icDph.fill('SK12')
    await f.getByRole('button', { name: 'Overiť vo VIES' }).click()
    await expect(vies).toHaveText('IČ DPH nemá správny tvar pre krajinu SK – skontrolujte ho.')

    // iné IČ DPH bez overenia: uloží sa a uložené overenie zanikne
    await icDph.fill('SK2020000006')
    await f.getByRole('button', { name: 'Uložiť údaje firmy' }).click()
    await expect(f.getByRole('status').filter({ hasText: 'Údaje firmy sú uložené' })).toBeVisible()
    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(icDph).toHaveValue('SK2020000006')
    await expect(vies).toBeEmpty()
    expect(chyby).toEqual([])
  })
})

for (const [nazov, rola] of [
  ['Rozpočtár', 'rozpoctar'],
  ['Len na čítanie', 'citatel'],
] as const) {
  test.describe(nazov, () => {
    test.use(prihlasenyAko(rola))

    test('Firmy a ponuka nevidí – ani úpravu firmy, ani ukážku PDF firmy', async ({ page }, testInfo) => {
      test.skip(!iba1440(testInfo.project.name), 'oprávnenie nezávisí od šírky okna')
      const id = await idPredvolenejFirmy()
      for (const adresa of ['/sprava/firma', `/sprava/firma/${id}`]) {
        await otvorStranku(page, adresa)
        await expect(page.locator('[data-rz="bez-opravnenia"]')).toContainText('Nemáte oprávnenie')
        await expect(udajeFirmy(page)).toHaveCount(0)
      }
      await expect(menuSpravy(page).getByRole('link', { name: 'Firmy a ponuka' })).toHaveCount(0)
      expect((await page.request.get(`/api/export/pdf?firma=${id}`)).status()).toBe(403)
    })
  })
}

test.describe('rozloženie', () => {
  test.use(prihlasenyAko('admin'))
  test.afterEach(() => obnovNastavenia())

  test('zoznam v boxe (štítky stavu, pod 768 px pod názvom), klik do riadku otvorí úpravu; Stav od 1 280 px vpravo; dialóg v okne; bez vodorovného posuvu', async ({ page }) => {
    const chyby = sledujChyby(page)
    await obnovNastavenia()
    await pomenujPredvolenuFirmu('K9 Rozloženie s. r. o.')
    await pridajFirmu('K9 Druhá firma s dlhším názvom a. s.', { ico: '12345678' })
    await pridajFirmu('K9 Neaktívna s. r. o.', { aktivna: false })
    await otvorSpravu(page, 'firma')
    await pockajNaHydrataciu(page)
    await overBezPretecenia(page)
    const sirka = page.viewportSize()?.width ?? 0
    // tabuľka v boxe (polomer 12 px), štítky stĺpcov verzálkami; pod 768 px bez stĺpca Stav – štítok pod názvom
    expect(await page.getByRole('region', { name: 'Tabuľka firiem' }).locator('..').evaluate((el) => getComputedStyle(el).borderRadius)).toBe('12px')
    expect(await tabulkaFiriem(page).getByRole('columnheader', { name: 'Firma' }).evaluate((el) => getComputedStyle(el).textTransform)).toBe('uppercase')
    await expect(tabulkaFiriem(page).getByRole('columnheader', { name: 'Stav' })).toBeVisible({ visible: sirka >= 768 })
    await expect(riadokFirmy(page, 'K9 Neaktívna s. r. o.').getByText('neaktívna', { exact: true }).filter({ visible: true })).toHaveCount(1)
    await expect.poll(() => pocetHlavnychTlacidiel(page)).toBe(1)

    // dialóg Nová firma sa zmestí do okna
    await page.getByRole('button', { name: 'Pridať firmu' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nová firma' })
    const box = await dialog.boundingBox()
    expect(box && box.x >= 0 && box.x + box.width <= sirka + 1).toBe(true)
    await page.keyboard.press('Escape')

    // klik do riadku mimo názvu (bunka Zákazky) otvorí úpravu
    await riadokFirmy(page, 'K9 Druhá firma s dlhším názvom a. s.').locator('td').nth(1).click({ force: true })
    await expect(page).toHaveURL(UUID)
    await pockajNaHydrataciu(page)
    await overBezPretecenia(page)
    for (const meno of ['Údaje firmy', 'Texty ponuky']) await overBox(page.getByRole('form', { name: meno }).locator('..'))
    const udaje = await page.getByRole('region', { name: 'Údaje firmy', exact: true }).boundingBox()
    const stavBox = await page.getByRole('region', { name: 'Stav', exact: true }).boundingBox()
    expect(udaje && stavBox).toBeTruthy()
    if (udaje && stavBox) {
      if (sirka >= 1280) expect(stavBox.x).toBeGreaterThan(udaje.x + udaje.width)
      else expect(stavBox.y).toBeGreaterThan(udaje.y)
    }
    // pole IČ DPH s tlačidlom VIES (44 px), na mobile pod poľom
    const overit = udajeFirmy(page).getByRole('button', { name: 'Overiť vo VIES' })
    expect((await overit.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    await expect.poll(() => pocetHlavnychTlacidiel(page)).toBe(0)
    expect(chyby).toEqual([])
  })
})
