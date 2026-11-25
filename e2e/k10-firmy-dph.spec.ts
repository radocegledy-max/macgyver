import type { Locator, Page } from '@playwright/test'
import { nacitajZositExcel } from '../lib/import/zosit.ts'
import { obnovNastavenia } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { jeMobil, nazovZakazky, otvorZakazku, prihlasenyAko, upracZakazky, zakazkaSpolu } from './priprava/k4'
import { BEZ_UPOZORNENI, bezVodorovnehoPosuvu, otvorPonuku, ponuka, sledujChyby, suma, textPdf, zalozZakazkuPonuky } from './priprava/k4-ponuka'
import { otvorSpravu } from './priprava/k4-sprava'
import { udajeFirmy } from './priprava/k9-firmy'
import { FIRMY_E2E, idFiriem, nastavFirmuZakazky, nastavKlienta, nastavPrenesenie, poslednaVerziaZakazky, pripravFirmy } from './priprava/k9-zakazka'
import { firmaZDb, nastavPlatitela, suctyNeplatitela } from './priprava/k10-firmy'
import { expect, test } from './priprava/test'

/**
 * Kolo k10 – platiteľ DPH podľa firmy: prepínač „Platiteľ DPH“ v Správe (História zmien), zákazka firmy, ktorá nie je
 * platiteľ – Ponuka s jednou sumou „Spolu“ a pokojnou vetou namiesto DPH a „Zmeniť“, bočný panel, náhľad a PDF
 * s vetou „Dodávateľ nie je platiteľ DPH.“, prenesenie daňovej povinnosti sa neuplatní (ani upozornenie kontroly),
 * interný XLSX, zmena firmy na platiteľa a „Vrátiť“, odoslaná verzia ostáva bez DPH aj po zapnutí platiteľa. Firmy po
 * teste späť na jednu predvolenú (`obnovNastavenia`).
 */

const ZAKLAD = 'K10 DPH'
const [PRVA, DRUHA] = FIRMY_E2E as [(typeof FIRMY_E2E)[number], (typeof FIRMY_E2E)[number]]
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok nezávisí od šírky okna')
/** zlatý súčet vzoru bez DPH (= Spolu u neplatiteľa) */
const BEZ_DPH = '66131.21'

let chyby: string[] = []
test.beforeEach(({ page }) => {
  chyby = sledujChyby(page)
})
test.afterEach(() => expect(chyby, 'chyby v konzole prehliadača').toEqual([]))
test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
  await obnovNastavenia()
})

const vyberFirmy = (koren: Page | Locator) => koren.getByRole('group', { name: 'Ponuku vystavuje' })
const zvolFirmu = (skupina: Locator, nazov: string) => skupina.locator('label', { hasText: nazov }).click()
const riadokFirmy = (page: Page) => page.locator('[data-rz="firma-ponuky"]')
const oznam = (page: Page, text: string | RegExp) => page.getByRole('status').filter({ hasText: text })
const nahlad = (page: Page) => page.locator('[data-rz="nahlad-ponuky"]:not([aria-busy])')
const VETA = `${DRUHA.nazov} nie je platiteľ DPH – ponuka je bez DPH.`

test.describe('Admin – prepínač Platiteľ DPH', () => {
  test.use(prihlasenyAko('admin'))
  test.beforeAll(async () => {
    await obnovNastavenia()
    await pripravFirmy([PRVA, DRUHA])
  })

  test('vypnutie povie, čo znamená, uloží sa s údajmi firmy a ide do Histórie zmien', async ({ page }) => {
    const [, druha] = await idFiriem()
    await otvorStranku(page, `/sprava/firma/${druha}`)
    await pockajNaHydrataciu(page)
    const prepinac = page.getByRole('switch', { name: 'Platiteľ DPH' })
    await expect(prepinac).toHaveAttribute('aria-checked', 'true')
    await expect(prepinac).toHaveAccessibleDescription('Ponuky majú súčty bez DPH, DPH a s DPH podľa sadzby zákazky.')
    await prepinac.click()
    await expect(prepinac).toHaveAttribute('aria-checked', 'false')
    await expect(prepinac).toHaveAccessibleDescription('Ponuky tejto firmy sú bez DPH. V ponuke je veta „Dodávateľ nie je platiteľ DPH.“')
    await expect(udajeFirmy(page)).toContainText('Neuložené zmeny')
    await bezVodorovnehoPosuvu(page)
    await udajeFirmy(page).getByRole('button', { name: 'Uložiť údaje firmy' }).click()
    await expect(udajeFirmy(page).getByRole('status').filter({ hasText: 'Údaje firmy sú uložené' })).toBeVisible()
    expect((await firmaZDb(druha!))?.platitelDph).toBe(false)
    // neplatiteľ bez IČ DPH: v ponuke IČ DPH nechýba
    await udajeFirmy(page).getByLabel('IČ DPH').fill('')
    await udajeFirmy(page).getByRole('button', { name: 'Uložiť údaje firmy' }).click()
    await expect(udajeFirmy(page).getByRole('status').filter({ hasText: 'Údaje firmy sú uložené' })).toBeVisible()
    await expect(page.locator('[data-rz="chybajuce-udaje"]')).not.toContainText('IČ DPH')

    await nastavPlatitela(druha!, true)
    // História zmien (tabuľka zmien pri 1 440 px)
    if (test.info().project.name !== 'desk-1440') return
    await otvorSpravu(page, 'historia', '?druh=firmy')
    const zaznamy = page.getByRole('table', { name: 'Zmeny' }).locator('tbody > tr')
    await expect(zaznamy.filter({ hasText: 'Platiteľ DPH' }).first()).toBeVisible()
  })
})

test.describe('zákazka firmy, ktorá nie je platiteľ DPH', () => {
  test.use(prihlasenyAko('admin'))
  test.beforeAll(async () => {
    await obnovNastavenia()
    const [, druha] = await pripravFirmy([PRVA, { ...DRUHA, icDph: '' }])
    await nastavPlatitela(druha!, false)
  })

  test('Ponuka: jedna suma Spolu a veta namiesto DPH a „Zmeniť“; bočný panel; prenesenie sa neuplatní; náhľad a PDF bez DPH', async ({ page }, testInfo) => {
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { klient: 'Ján Neplatiteľ', adresa: 'Hlavná 1, Trnava' })
    const [, druha] = await idFiriem()
    await nastavFirmuZakazky(id, druha!)
    // prenesenie daňovej povinnosti uložené na verzii a klient bez IČ DPH – u neplatiteľa nič z toho
    await nastavPrenesenie(id, true)
    await nastavKlienta(id, { icDph: '' })
    await otvorPonuku(page, id)
    await pockajNaHydrataciu(page)
    const p = ponuka(page)
    const s = suctyNeplatitela(page)
    await expect(s.spolu).toHaveText(suma(BEZ_DPH))
    await expect(p.spoluSDph).toHaveCount(0)
    await expect(p.sucty).not.toContainText('DPH')
    await expect(page.getByRole('button', { name: 'Zmeniť DPH zákazky' })).toHaveCount(0)
    await expect(s.veta).toContainText(VETA)
    await expect(s.veta.getByRole('link', { name: 'Upraviť v Správe' })).toHaveAttribute('href', `/sprava/firma/${druha}`)
    await expect(page.locator('[data-rz="prenesenie"]')).toHaveCount(0)
    await expect(p.kontrola).not.toContainText('Prenesenie daňovej povinnosti')
    await expect(p.zoznam.getByRole('columnheader', { name: /^Predaj/ })).not.toContainText('DPH')
    if (!jeMobil(page)) {
      await expect(zakazkaSpolu(page)).toContainText(/Zákazka spolu/)
      await expect(zakazkaSpolu(page)).not.toContainText('DPH')
    }
    await bezVodorovnehoPosuvu(page)

    // náhľad pre klienta: Spolu a veta pod ním, nikde s DPH
    await p.ciny.getByRole('link', { name: 'Náhľad pre klienta' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Náhľad pre klienta' })).toBeVisible()
    await expect(nahlad(page)).toContainText('Dodávateľ nie je platiteľ DPH.', { timeout: 20_000 })
    await expect(nahlad(page)).not.toContainText('s DPH')
    await expect(nahlad(page)).not.toContainText('IČ DPH [IČ DPH]')
    await expect(nahlad(page).locator('[data-rz="sucty-pre-klienta"]').first()).toContainText(/Spolu\s*66\s131,21\s€/)
    await bezVodorovnehoPosuvu(page)

    // PDF: Spolu a veta, bez DPH, bez doložky prenesenia
    const pdf = await textPdf(page, '/api/export/pdf', { raw: true })
    expect(pdf).toContain('Dodávateľ nie je platiteľ DPH.')
    expect(pdf).not.toMatch(/s DPH|bez DPH|prenesenie daňovej/i)
  })

  test('zmena firmy na platiteľa vráti DPH, „Vrátiť“ znova Spolu; interný XLSX bez DPH; odoslaná verzia ostane bez DPH aj po zapnutí platiteľa', async ({ page }, testInfo) => {
    iba1440()
    test.slow()
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: BEZ_UPOZORNENI, klient: 'Ján Neplatiteľ', adresa: 'Hlavná 1, Trnava' })
    const [, druha] = await idFiriem()
    await nastavFirmuZakazky(id, druha!)
    await otvorPonuku(page, id)
    await pockajNaHydrataciu(page)
    const p = ponuka(page)
    const s = suctyNeplatitela(page)
    const spolu = await s.spolu.textContent()
    await zvolFirmu(vyberFirmy(riadokFirmy(page)), PRVA.nazov)
    await expect(oznam(page, `Ponuku vystavuje ${PRVA.nazov}`)).toBeVisible()
    await expect(p.spoluSDph).toBeVisible()
    await expect(s.spolu).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Zmeniť DPH zákazky' })).toBeVisible()
    await oznam(page, `Ponuku vystavuje ${PRVA.nazov}`).getByRole('button', { name: 'Vrátiť', exact: true }).click()
    await expect(oznam(page, `Ponuku znova vystavuje ${DRUHA.nazov}`)).toBeVisible()
    await expect(s.spolu).toHaveText(spolu ?? '')
    await expect(p.spoluSDph).toHaveCount(0)

    // interný XLSX: jediný súčet bez DPH, veta v Zhrnutí
    const xlsx = await page.request.get('/api/export/xlsx')
    expect(xlsx.status()).toBe(200)
    const zosit = await nacitajZositExcel(new Uint8Array(await xlsx.body()))
    const zhrnutie = zosit.harok('Zhrnutie')!
    const texty: string[] = []
    for (let r = 1; r <= zhrnutie.maxRiadok; r++) for (const st of 'BG') texty.push(String(zhrnutie.bunka(st, r).hodnota ?? ''))
    expect(texty).toContain('CELKOVÁ SUMA')
    expect(texty).toContain('Dodávateľ nie je platiteľ DPH.')
    expect(texty.some((t) => /s DPH|bez DPH/.test(t))).toBe(false)

    // odoslanie: snímka má neplatiteľa; zapnutie platiteľa v Správe odoslanú verziu nezmení (Ponuka, PDF)
    await p.ciny.getByRole('button', { name: 'Odoslať klientovi' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
    await expect(p.koren).toHaveAttribute('data-uzamknuta', 'true')
    await nastavPlatitela(druha!, true)
    try {
      await page.reload()
      await pockajNaHydrataciu(page)
      await expect(s.spolu).toHaveText(spolu ?? '')
      await expect(s.veta).toContainText(VETA)
      // odoslaná verzia: bez odkazu do Správy (zmena nastavenia firmy ju aj tak nezmení)
      await expect(s.veta.getByRole('link')).toHaveCount(0)
      const verzia = await poslednaVerziaZakazky(id)
      for (const adresa of [`/api/export/pdf?verzia=${verzia}`, '/api/export/pdf']) {
        const pdf = await textPdf(page, adresa, { raw: true })
        expect(pdf, adresa).toContain('Dodávateľ nie je platiteľ DPH.')
        expect(pdf, adresa).not.toContain('s DPH')
      }
      // nová verzia sa riadi aktuálnym nastavením firmy (platiteľ) – súčty s DPH
      await p.stavVerzie.getByRole('button', { name: 'Vytvoriť novú verziu' }).click()
      await expect(p.koren).toHaveAttribute('data-verzia', '2')
      await expect(p.spoluSDph).toBeVisible()
      await expect(s.spolu).toHaveCount(0)
    } finally {
      await nastavPlatitela(druha!, false)
    }
  })

  test('konfigurátor 01 (rozpočet naživo) bez DPH u neplatiteľa, s DPH po zapnutí platiteľa', async ({ page }, testInfo) => {
    iba1440()
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo))
    const [, druha] = await idFiriem()
    await nastavFirmuZakazky(id, druha!)
    await otvorZakazku(page, id)
    // dynamický konfigurátor 01: suma bez „bez DPH“ a bez „spolu s DPH“
    await otvorStranku(page, '/modul/stavba-praca')
    await pockajNaHydrataciu(page)
    const meta = page.locator('[data-rz="meta-rozpoctu"]')
    await expect(meta).toBeVisible()
    await expect(meta).not.toContainText('DPH')
    await expect(page.locator('[data-rz="rozpocet-nazivo"]')).not.toContainText('bez DPH')
    // tá istá zákazka u platiteľa: s DPH
    await nastavPlatitela(druha!, true)
    try {
      await page.reload()
      await pockajNaHydrataciu(page)
      await expect(meta).toContainText('spolu s DPH')
    } finally {
      await nastavPlatitela(druha!, false)
    }
  })
})
