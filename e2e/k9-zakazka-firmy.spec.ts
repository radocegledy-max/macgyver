import type { Locator, Page } from '@playwright/test'
import { obnovNastavenia } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { dialogNovejZakazky, nazovZakazky, otvorZakazky, prejdiNaKrok, prihlasenyAko, riadokZakazky, upracZakazky } from './priprava/k4'
import { BEZ_UPOZORNENI, bezVodorovnehoPosuvu, otvorPonuku, ponuka, sledujChyby, textPdf, zalozZakazkuPonuky } from './priprava/k4-ponuka'
import {
  FIRMY_E2E,
  firmaZakazky,
  idFiriem,
  klientZakazky,
  nastavFirmuZakazky,
  nastavKlienta,
  poslednaVerziaZakazky,
  pripravFirmy,
  upravFirmu,
  zakazkaPodlaNazvu,
} from './priprava/k9-zakazka'
import { expect, test } from './priprava/test'

/**
 * Kolo k9 – zákazková časť: výber firmy, ktorá vystavuje ponuku (Nová zákazka, Ponuka – riadok „Ponuku vystavuje“
 * so zmenou jedným klikom a „Vrátiť“, náhľad a PDF s hlavičkou firmy, odoslaná verzia na snímke, úprava zákazky,
 * prehľad zákaziek, Čitateľ) a firemné údaje klienta s overením vo VIES (mock `e2e/vies-mock.json`), údaje odberateľa
 * v náhľade a PDF, upozornenie kontroly pri prenesení daňovej povinnosti. Firmy sa pripravujú priamo v databáze
 * (`e2e/priprava/k9-zakazka.ts`), po teste ostane jediná predvolená firma (`obnovNastavenia`).
 */

const ZAKLAD = 'K9 firmy'
const [PRVA, DRUHA, TRETIA] = FIRMY_E2E as [(typeof FIRMY_E2E)[number], (typeof FIRMY_E2E)[number], (typeof FIRMY_E2E)[number]]
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok nezávisí od šírky okna')

let chyby: string[] = []
test.beforeEach(({ page }) => {
  chyby = sledujChyby(page)
})
test.afterEach(() => expect(chyby, 'chyby v konzole prehliadača').toEqual([]))
test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
  await obnovNastavenia()
})

/** Skupina čipov firiem (fieldset „Ponuku vystavuje“). */
const vyberFirmy = (koren: Page | Locator) => koren.getByRole('group', { name: 'Ponuku vystavuje' })
/** Klik na čip firmy (rádio je skryté v štítku čipu). */
const zvolFirmu = (skupina: Locator, nazov: string) => skupina.locator('label', { hasText: nazov }).click()
/** Riadok „Ponuku vystavuje“ na Ponuke a v náhľade. */
const riadokFirmy = (page: Page) => page.locator('[data-rz="firma-ponuky"]')
/** Blok Dodávateľ / Odberateľ v náhľade pre klienta (hotový, nie počas načítania). */
const nahlad = (page: Page) => page.locator('[data-rz="nahlad-ponuky"]:not([aria-busy])')
/** Stav (oznam) s textom. */
const oznam = (page: Page, text: string | RegExp) => page.getByRole('status').filter({ hasText: text })

test.describe('jedna firma (stav po migrácii)', () => {
  test.beforeAll(() => obnovNastavenia())

  test('Nová zákazka, Ponuka, úprava zákazky ani údaje zákazky sa na firmu nepýtajú; prehľad bez stĺpca Firma; firemné údaje klienta zbalené', async ({ page }, testInfo) => {
    await otvorZakazky(page)
    await expect(page.getByRole('columnheader', { name: 'Firma' })).toHaveCount(0)
    await expect(page.locator('[data-rz="firma-zakazky"], [data-rz="firma-zakazky-mobil"]')).toHaveCount(0)
    await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
    await expect(dialogNovejZakazky(page).getByLabel('Názov zákazky')).toBeFocused()
    await expect(vyberFirmy(dialogNovejZakazky(page))).toHaveCount(0)
    await page.keyboard.press('Escape')

    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: BEZ_UPOZORNENI, klient: 'Ján Fyzický', adresa: 'Hlavná 1, Trnava' })
    await otvorPonuku(page, id)
    await expect(riadokFirmy(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Upraviť údaje klienta a platnosť ponuky' }).click()
    const dialog = page.getByRole('dialog', { name: 'Klient a platnosť ponuky' })
    await expect(dialog.getByLabel('Názov zákazky')).toBeFocused()
    await expect(vyberFirmy(dialog)).toHaveCount(0)
    // fyzická osoba: firemné údaje sú zbalené pod tichým riadkom, polia nie sú
    const firemne = dialog.getByRole('button', { name: /^Firemné údaje/ })
    await expect(firemne).toHaveAttribute('aria-expanded', 'false')
    await expect(dialog.getByLabel('IČO')).toHaveCount(0)
    await page.keyboard.press('Escape')

    await otvorStranku(page, `/zakazky/${id}`)
    const klient = page.locator('[data-rz="klient-zakazky"]')
    await expect(klient).toContainText(/Klient\s*Ján Fyzický/)
    await expect(klient.locator('[data-rz="firemny-udaj"], [data-rz="firma-zakazky"]')).toHaveCount(0)
    await bezVodorovnehoPosuvu(page)
  })
})

test.describe('tri firmy', () => {
  test.beforeAll(async () => {
    await pripravFirmy()
  })

  test('prehľad: stĺpec Firma (na mobile riadok pod stavom); Nová zákazka s výberom firmy (predvolená predvybraná) → konfigurátor → Ponuka', async ({ page }, testInfo) => {
    const nazov = nazovZakazky(ZAKLAD, testInfo)
    await otvorZakazky(page)
    const vzor = riadokZakazky(page, 'VZOR – s klimatizáciami')
    if ((page.viewportSize()?.width ?? 1440) < 768) {
      await expect(vzor.locator('[data-rz="firma-zakazky-mobil"]')).toHaveText(PRVA.nazov)
    } else {
      await expect(page.getByRole('columnheader', { name: 'Firma' })).toBeVisible()
      await expect(vzor.locator('[data-rz="firma-zakazky"]')).toHaveText(PRVA.nazov)
    }
    await bezVodorovnehoPosuvu(page)

    await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
    const d = dialogNovejZakazky(page)
    const skupina = vyberFirmy(d)
    await expect(skupina.getByRole('radio')).toHaveCount(3)
    await expect(skupina.getByRole('radio', { name: PRVA.nazov })).toBeChecked()
    await d.getByLabel('Názov zákazky').fill(nazov)
    await d.getByLabel('Klient (nepovinné)').fill('Ján Skúšobný')
    // iný spôsob – zo vzoru (ponuka bude mať položky); firma ostáva vo formulári
    await d.getByRole('button', { name: 'Iný spôsob založenia' }).click()
    await d.getByRole('button', { name: 'Zo vzoru' }).click()
    await zvolFirmu(skupina, TRETIA.nazov)
    await expect(skupina.getByRole('radio', { name: TRETIA.nazov })).toBeChecked()
    await d.getByRole('button', { name: 'Založiť zákazku', exact: true }).click()
    await expect(page).toHaveURL(/\/$/)
    const zakazka = await zakazkaPodlaNazvu(nazov)
    expect(zakazka).not.toBeNull()
    const ids = await idFiriem()
    expect(zakazka!.firmaId).toBe(ids[2])

    // konfigurátor (krok 3) → Ponuka (krok 4): riadok „Ponuku vystavuje“ s firmou zákazky
    await prejdiNaKrok(page, 3)
    await prejdiNaKrok(page, 4)
    await expect(page.getByRole('heading', { level: 1, name: 'Ponuka pre klienta' })).toBeVisible()
    await pockajNaHydrataciu(page)
    const r = vyberFirmy(riadokFirmy(page))
    await expect(r.getByRole('radio', { name: TRETIA.nazov })).toBeChecked()
    await bezVodorovnehoPosuvu(page)

    // zmena jedným klikom (bez potvrdenia) – oznam s „Vrátiť“, hlavička PDF s novou firmou
    await zvolFirmu(r, PRVA.nazov)
    await expect(oznam(page, `Ponuku vystavuje ${PRVA.nazov}`)).toBeVisible()
    await expect(r.getByRole('radio', { name: PRVA.nazov })).toBeChecked()
    await expect.poll(() => firmaZakazky(zakazka!.id)).toBe(ids[0])
    await oznam(page, `Ponuku vystavuje ${PRVA.nazov}`).getByRole('button', { name: 'Vrátiť', exact: true }).click()
    await expect(oznam(page, `Ponuku znova vystavuje ${TRETIA.nazov}`)).toBeVisible()
    await expect(r.getByRole('radio', { name: TRETIA.nazov })).toBeChecked()
    await expect(r.getByRole('radio', { name: TRETIA.nazov })).toBeFocused()
    await expect.poll(() => firmaZakazky(zakazka!.id)).toBe(ids[2])
    expect(await textPdf(page, '/api/export/pdf', { raw: true })).toContain(TRETIA.nazov)
  })

  test('náhľad pre klienta: riadok firmy, zmena sa hneď prekreslí v hlavičke; PDF má hlavičku vybranej firmy', async ({ page }, testInfo) => {
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: BEZ_UPOZORNENI, klient: 'Ján Skúšobný', adresa: 'Hlavná 1, Trnava' })
    const ids = await idFiriem()
    await nastavFirmuZakazky(id, ids[1]!)
    await otvorPonuku(page, id)
    await ponuka(page).ciny.getByRole('link', { name: 'Náhľad pre klienta' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Náhľad pre klienta' })).toBeVisible()
    await pockajNaHydrataciu(page)
    await expect(nahlad(page)).toContainText(`Dodávateľ${DRUHA.nazov}`, { timeout: 20_000 })
    const r = vyberFirmy(riadokFirmy(page))
    await expect(r.getByRole('radio', { name: DRUHA.nazov })).toBeChecked()
    await zvolFirmu(r, TRETIA.nazov)
    await expect(oznam(page, `Ponuku vystavuje ${TRETIA.nazov}`)).toBeVisible()
    await expect(nahlad(page)).toContainText(`Dodávateľ${TRETIA.nazov}${TRETIA.adresa}IČO ${TRETIA.ico} · DIČ ${TRETIA.dic}IČ DPH ${TRETIA.icDph}`, { timeout: 20_000 })
    await expect(nahlad(page)).not.toContainText(DRUHA.nazov)
    await bezVodorovnehoPosuvu(page)
    const pdf = await textPdf(page, '/api/export/pdf', { raw: true })
    for (const t of [TRETIA.nazov, TRETIA.adresa, `IČO ${TRETIA.ico} · DIČ ${TRETIA.dic}`, `IČ DPH ${TRETIA.icDph}`]) expect(pdf).toContain(t)
    expect(pdf).not.toContain(DRUHA.nazov)
  })

  test('odoslaná verzia ostáva na snímke: zmena údajov firmy aj firmy zákazky nezmení Ponuku, náhľad ani PDF; nová verzia vezme firmu zákazky', async ({ page }, testInfo) => {
    iba1440()
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: BEZ_UPOZORNENI, klient: 'Ján Skúšobný', adresa: 'Hlavná 1, Trnava' })
    const ids = await idFiriem()
    await nastavFirmuZakazky(id, ids[1]!)
    try {
      await otvorPonuku(page, id)
      const p = ponuka(page)
      await p.ciny.getByRole('button', { name: 'Odoslať klientovi' }).click()
      await page.getByRole('alertdialog').getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
      await expect(p.koren).toHaveAttribute('data-uzamknuta', 'true')
      await expect(riadokFirmy(page)).toHaveText(`Ponuku vystavila: ${DRUHA.nazov}`)
      await expect(riadokFirmy(page).getByRole('radio')).toHaveCount(0)

      // Admin zmení údaje firmy, rozpočtár firmu zákazky (tu v DB)
      await upravFirmu(ids[1]!, { nazov: 'Druhá PREMENOVANÁ s. r. o.', adresa: 'Iná 9, 900 01 Pezinok' })
      await nastavFirmuZakazky(id, ids[2]!)
      await page.reload()
      await pockajNaHydrataciu(page)
      await expect(riadokFirmy(page)).toHaveText(`Ponuku vystavila: ${DRUHA.nazov}`)
      const verzia = await poslednaVerziaZakazky(id)
      for (const adresa of [`/api/export/pdf?verzia=${verzia}`, '/api/export/pdf']) {
        const pdf = await textPdf(page, adresa, { raw: true })
        expect(pdf, adresa).toContain(DRUHA.nazov)
        expect(pdf, adresa).toContain(DRUHA.adresa)
        for (const t of ['PREMENOVANÁ', 'Iná 9', TRETIA.nazov]) expect(pdf, adresa).not.toContain(t)
      }
      await otvorStranku(page, '/ponuka?nahlad=1')
      await expect(nahlad(page)).toContainText(`Dodávateľ${DRUHA.nazov}`, { timeout: 20_000 })
      await expect(riadokFirmy(page)).toHaveText(`Ponuku vystavila: ${DRUHA.nazov}`)

      // nová verzia: firma zákazky (Tretia), dá sa meniť
      await otvorStranku(page, '/ponuka')
      await p.stavVerzie.getByRole('button', { name: 'Vytvoriť novú verziu' }).click()
      await expect(p.koren).toHaveAttribute('data-verzia', '2')
      await expect(vyberFirmy(riadokFirmy(page)).getByRole('radio', { name: TRETIA.nazov })).toBeChecked()
      expect(await textPdf(page, '/api/export/pdf', { raw: true })).toContain(TRETIA.nazov)
    } finally {
      await upravFirmu(ids[1]!, { nazov: DRUHA.nazov, adresa: DRUHA.adresa })
    }
  })

  test('úprava zákazky: pole firmy v dialógu (Ponuka „Upraviť“ aj údaje zákazky), údaje zákazky ukážu firmu', async ({ page }, testInfo) => {
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: BEZ_UPOZORNENI, klient: 'Ján Skúšobný', adresa: 'Hlavná 1, Trnava' })
    const ids = await idFiriem()
    await otvorStranku(page, `/zakazky/${id}`)
    const klient = page.locator('[data-rz="klient-zakazky"]')
    await expect(klient.locator('[data-rz="firma-zakazky"]')).toContainText(PRVA.nazov)
    await klient.getByRole('button', { name: 'Upraviť klienta a adresu' }).click()
    const dialog = page.getByRole('dialog', { name: 'Klient a adresa' })
    const skupina = vyberFirmy(dialog)
    await expect(skupina.getByRole('radio', { name: PRVA.nazov })).toBeChecked()
    await zvolFirmu(skupina, DRUHA.nazov)
    await dialog.getByRole('button', { name: 'Uložiť' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(oznam(page, 'sú uložené')).toBeVisible()
    await expect(klient.locator('[data-rz="firma-zakazky"]')).toContainText(DRUHA.nazov)
    expect(await firmaZakazky(id)).toBe(ids[1])

    await otvorPonuku(page, id)
    await expect(vyberFirmy(riadokFirmy(page)).getByRole('radio', { name: DRUHA.nazov })).toBeChecked()
    await page.getByRole('button', { name: 'Upraviť údaje klienta a platnosť ponuky' }).click()
    const d2 = page.getByRole('dialog', { name: 'Klient a platnosť ponuky' })
    await expect(vyberFirmy(d2).getByRole('radio', { name: DRUHA.nazov })).toBeChecked()
    await page.keyboard.press('Escape')
  })

  test('neaktívna firma zákazky ostane vo výbere s doplnkom, nová zákazka ju neponúka', async ({ page }, testInfo) => {
    iba1440()
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: BEZ_UPOZORNENI })
    const ids = await pripravFirmy([PRVA, DRUHA, { ...TRETIA, aktivna: false }])
    try {
      await nastavFirmuZakazky(id, ids[2]!)
      await otvorPonuku(page, id)
      const r = vyberFirmy(riadokFirmy(page))
      await expect(r.getByRole('radio')).toHaveCount(3)
      await expect(r.getByRole('radio', { name: /^Tretia Montážna E2E a\. s\.\s*neaktívna$/ })).toBeChecked()
      await otvorZakazky(page)
      await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
      await expect(vyberFirmy(dialogNovejZakazky(page)).getByRole('radio')).toHaveCount(2)
      await page.keyboard.press('Escape')
    } finally {
      await pripravFirmy()
    }
  })

  test('Nová zákazka z Excelu ide s vybranou firmou', async ({ page }, testInfo) => {
    iba1440()
    test.setTimeout(120_000)
    const nazov = nazovZakazky(ZAKLAD, testInfo)
    const ids = await idFiriem()
    await otvorZakazky(page)
    await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
    const d = dialogNovejZakazky(page)
    await d.getByRole('button', { name: 'Iný spôsob založenia' }).click()
    await d.getByRole('button', { name: 'Z Excelu' }).click()
    await d.getByLabel('Názov zákazky').fill(nazov)
    await zvolFirmu(vyberFirmy(d), DRUHA.nazov)
    await d.getByLabel('Súbor Excelu').setInputFiles('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx')
    await d.getByRole('button', { name: 'Skontrolovať súbor' }).click()
    await expect(d.locator('[data-rz="nahlad-importu"]')).toBeVisible({ timeout: 60_000 })
    await d.getByRole('button', { name: 'Založiť zákazku z Excelu' }).click()
    await expect(page).toHaveURL(/\/$/, { timeout: 60_000 })
    expect((await zakazkaPodlaNazvu(nazov))?.firmaId).toBe(ids[1])
  })

  test.describe('Len na čítanie', () => {
    test.use(prihlasenyAko('citatel'))

    test('Čitateľ vidí, ktorá firma ponuku vystavuje, ale nemení ju', async ({ page }, testInfo) => {
      const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: BEZ_UPOZORNENI })
      const ids = await idFiriem()
      await nastavFirmuZakazky(id, ids[1]!)
      await otvorPonuku(page, id)
      await expect(riadokFirmy(page)).toHaveText(`Ponuku vystavuje: ${DRUHA.nazov}`)
      await expect(riadokFirmy(page).getByRole('radio')).toHaveCount(0)
      await otvorStranku(page, '/ponuka?nahlad=1')
      await expect(riadokFirmy(page)).toHaveText(`Ponuku vystavuje: ${DRUHA.nazov}`)
      await expect(nahlad(page)).toContainText(`Dodávateľ${DRUHA.nazov}`, { timeout: 20_000 })
      await otvorZakazky(page)
      await expect(page.getByRole('button', { name: 'Nová zákazka', exact: true })).toHaveCount(0)
      await bezVodorovnehoPosuvu(page)
    })
  })
})

test.describe('firemné údaje klienta a VIES', () => {
  test.beforeAll(() => obnovNastavenia())

  test('Firemné údaje: VIES platné → Použiť názov a adresu (rozdiel, Prepísať), uloženie s overením; náhľad, PDF a údaje zákazky', async ({ page }, testInfo) => {
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: BEZ_UPOZORNENI, klient: 'Ján Pôvodný', adresa: 'Stará 1, Trnava' })
    await otvorPonuku(page, id)
    await page.getByRole('button', { name: 'Upraviť údaje klienta a platnosť ponuky' }).click()
    const d = page.getByRole('dialog', { name: 'Klient a platnosť ponuky' })
    await d.getByRole('button', { name: /^Firemné údaje/ }).click()
    await d.getByLabel('IČO').fill('87654321')
    await d.getByLabel('DIČ').fill('2020000006')
    await d.getByLabel('IČ DPH').fill('sk 2020000006')
    await d.getByRole('button', { name: 'Overiť vo VIES' }).click()
    const vysledok = d.locator('[data-rz="vysledok-vies"]')
    await expect(vysledok).toContainText(/^Platné IČ DPH · ODBERATEĽ VZOR a\. s\., Testovacia 5, 040 01 Košice · overené \d+\. \d+\. \d{4}/)
    await d.getByRole('button', { name: 'Použiť názov a adresu' }).click()
    await expect(d.locator('[data-rz="rozdiel-vies"]')).toContainText('Prepíše sa:')
    await d.getByRole('button', { name: 'Prepísať' }).click()
    await expect(d.getByLabel('Klient', { exact: true })).toHaveValue('ODBERATEĽ VZOR a. s.')
    await expect(d.getByLabel('Adresa', { exact: true })).toHaveValue('Testovacia 5, 040 01 Košice')
    await d.getByRole('button', { name: 'Uložiť' }).click()
    await expect(d).toHaveCount(0)
    await expect(oznam(page, 'sú uložené')).toBeVisible()
    await expect(ponuka(page).hlavicka).toContainText('ODBERATEĽ VZOR a. s. · Testovacia 5, 040 01 Košice')
    const k = await klientZakazky(id)
    expect(k).toMatchObject({ ico: '87654321', dic: '2020000006', icDph: 'SK2020000006', vies: { stav: 'platne', icDph: 'SK2020000006', nazov: 'ODBERATEĽ VZOR a. s.' } })

    // náhľad a PDF: odberateľ s IČO, DIČ a IČ DPH, každé na vlastnom riadku bez „·“; dvojriadková adresa firmy
    // (textarea, „Použiť názov a adresu“ z VIES) ostane na dvoch riadkoch
    const [predvolena] = await idFiriem()
    await upravFirmu(predvolena!, { adresa: 'Skúšobná 1\n811 01 Bratislava' })
    await otvorStranku(page, '/ponuka?nahlad=1')
    await expect(nahlad(page)).toContainText('OdberateľODBERATEĽ VZOR a. s.Testovacia 5, 040 01 KošiceIČO 87654321DIČ 2020000006IČ DPH SK2020000006', { timeout: 20_000 })
    await expect(nahlad(page).locator('[data-rz="udaje-odberatela"]')).toHaveText(['IČO 87654321', 'DIČ 2020000006', 'IČ DPH SK2020000006'])
    expect(await nahlad(page).getByText('Skúšobná 1').evaluate((e) => (e as HTMLElement).innerText)).toBe('Skúšobná 1\n811 01 Bratislava')
    const pdf = await textPdf(page, '/api/export/pdf', { raw: true })
    for (const t of ['ODBERATEĽ VZOR a. s.', 'IČO 87654321', 'DIČ 2020000006', 'IČ DPH SK2020000006', 'Skúšobná 1 811 01 Bratislava']) expect(pdf).toContain(t)
    expect(pdf).not.toContain('87654321 ·')

    // údaje zákazky: firemné údaje a stav overenia; veta o tom, kam sa údaje klienta dostanú
    await otvorStranku(page, `/zakazky/${id}`)
    const klient = page.locator('[data-rz="klient-zakazky"]')
    await expect(klient).toContainText(/IČO\s*87654321/)
    await expect(klient).toContainText(/DIČ\s*2020000006/)
    await expect(klient.locator('[data-rz="overenie-klienta"]')).toHaveText(/^Platné vo VIES · overené \d+\. \d+\. \d{4}$/)
    await expect(klient).toContainText('E-mail a telefón klienta vidíte iba v aplikácii. IČO, DIČ a IČ DPH sú aj v ponuke. Asistent AI nedostane nič z toho.')
    await bezVodorovnehoPosuvu(page)

    // zmena IČ DPH bez nového overenia výsledok zruší
    await klient.getByRole('button', { name: 'Upraviť klienta a adresu' }).click()
    const d2 = page.getByRole('dialog', { name: 'Klient a adresa' })
    await expect(d2).toContainText('E-mail a telefón klienta sa zobrazujú iba v aplikácii. IČO, DIČ a IČ DPH sú aj v ponuke. Asistent AI nedostane nič z toho.')
    await expect(d2.getByRole('button', { name: /^Firemné údaje/ })).toHaveAttribute('aria-expanded', 'true')
    await d2.getByLabel('IČ DPH').fill('SK2020000001')
    await expect(d2.locator('[data-rz="vysledok-vies"]')).toBeEmpty()
    await d2.getByRole('button', { name: 'Uložiť' }).click()
    await expect(d2).toHaveCount(0)
    await expect(klient.locator('[data-rz="overenie-klienta"]')).toHaveText('Neoverené vo VIES')
    expect((await klientZakazky(id))?.vies).toBeNull()
  })

  test('VIES: neplatné (výstražne, uloženie neblokuje), služba neodpovedá, sieťová chyba, zlý tvar; chyba IČO pri poli s focusom', async ({ page }, testInfo) => {
    iba1440()
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: BEZ_UPOZORNENI })
    await otvorStranku(page, `/zakazky/${id}`)
    const klient = page.locator('[data-rz="klient-zakazky"]')
    await klient.getByRole('button', { name: 'Upraviť klienta a adresu' }).click()
    const d = page.getByRole('dialog', { name: 'Klient a adresa' })
    await d.getByRole('button', { name: /^Firemné údaje/ }).click()
    const vysledok = d.locator('[data-rz="vysledok-vies"]')
    const over = async (cislo: string) => {
      await d.getByLabel('IČ DPH').fill(cislo)
      await d.getByRole('button', { name: 'Overiť vo VIES' }).click()
    }
    await over('SK2020000003')
    await expect(vysledok).toHaveText('VIES práve neodpovedá, skúste to o chvíľu.')
    await over('SK2020000004')
    await expect(vysledok).toHaveText('VIES práve neodpovedá, skúste to o chvíľu.')
    await over('SK12')
    await expect(vysledok).toContainText('IČ DPH nemá správny tvar')
    await over('SK2020000002')
    await expect(vysledok.locator('[data-vies="neplatne"]')).toHaveText(/^IČ DPH nie je vo VIES platné · overené \d+\. \d+\. \d{4}$/)
    // zlé IČO: hláška pri poli, focus naň, nič sa neuloží
    await d.getByLabel('IČO').fill('12')
    await d.getByRole('button', { name: 'Uložiť' }).click()
    await expect(d.getByLabel('IČO')).toBeFocused()
    await expect(d.getByLabel('IČO')).toHaveAttribute('aria-invalid', 'true')
    await expect(d).toContainText('IČO má 6 až 8 číslic')
    await d.getByLabel('IČO').fill('')
    await d.getByRole('button', { name: 'Uložiť' }).click()
    await expect(d).toHaveCount(0)
    await expect(klient.locator('[data-rz="overenie-klienta"]')).toHaveText(/^Vo VIES nie je platné · overené /)
    expect((await klientZakazky(id))?.vies).toMatchObject({ stav: 'neplatne', icDph: 'SK2020000002' })
  })

  test('prenesenie daňovej povinnosti bez platne overeného IČ DPH → jedna veta v kontrole, čin otvorí firemné údaje s focusom na IČ DPH; po overení zmizne', async ({ page }, testInfo) => {
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: BEZ_UPOZORNENI, klient: 'ODBERATEĽ VZOR a. s.', adresa: 'Testovacia 5, 040 01 Košice' })
    await nastavKlienta(id, { ico: '87654321', icDph: 'SK2020000006', vies: null })
    await otvorPonuku(page, id)
    const p = ponuka(page)
    await expect(p.kontrola.locator('[data-nalez="icDph"]')).toHaveCount(0)

    // prenesenie v dialógu DPH – kontrola reaguje hneď (neblokuje odoslanie)
    await p.sucty.getByRole('button', { name: 'Zmeniť DPH zákazky' }).click()
    const dph = page.getByRole('dialog', { name: 'DPH zákazky' })
    await dph.getByRole('checkbox', { name: 'Prenesenie daňovej povinnosti' }).check()
    await dph.getByRole('button', { name: 'Hotovo' }).click()
    const nalez = p.kontrola.locator('[data-nalez="icDph"]')
    await expect(nalez).toContainText('Prenesenie daňovej povinnosti – IČ DPH klienta nie je overené vo VIES.')
    await expect(p.ciny.getByRole('button', { name: 'Odoslať klientovi' })).toBeEnabled()
    const cin = nalez.getByRole('button', { name: /^Overiť vo VIES – Prenesenie daňovej povinnosti/ })
    await cin.click()
    const d = page.getByRole('dialog', { name: 'Klient a platnosť ponuky' })
    await expect(d.getByRole('button', { name: /^Firemné údaje/ })).toHaveAttribute('aria-expanded', 'true')
    await expect(d.getByLabel('IČ DPH')).toBeFocused()
    await d.getByRole('button', { name: 'Overiť vo VIES' }).click()
    await expect(d.locator('[data-vies="platne"]')).toBeVisible()
    await d.getByRole('button', { name: 'Uložiť' }).click()
    await expect(d).toHaveCount(0)
    await expect(nalez).toHaveCount(0)
  })
})

