import type { Page } from '@playwright/test'
import { cakajNaUlozenie, nazovZakazky, otvorZakazku, prihlasenyAko, upracZakazky } from './priprava/k4'
import { dlazdica, editor, hlavickaDlazdice, krok, lista, otazkaKroku, otvorDynamicky, otvorRozpocet, riadokVyskytu, volba, vyskyty, zavriRozpocet } from './priprava/k7-skladanie'
import { nastavPrace01, pasPrac, pocetVRiadku, riadkyModulu, riadokMaterialu, rychlyStart02, sucastiSkupiny, volbyModulu, zalozZakazku0102 } from './priprava/k13-skladanie'
import { expect, test } from './priprava/test'

/**
 * Konfigurátor 02 Stavba – materiál v zákazke (kolo k13, docs/KONFIGURATOR-MATERIAL.md §6, schválená ukážka): prázdna
 * zákazka s miestnosťami a prácami 01 → pás prác, kroky iba s prácami, „Materiál ku všetkým prácam“ → Vrátiť; Obklad:
 * odporúčaný variant pri pridaní, variant, rezerva, vypnutý riadok, „Ako sa to ráta“; zmena hrúbky nivelizácie v 01
 * zmení riadok hmoty v 02, priečka na Sadrokartón vymení zoznam, vypnutá práca = stíšená skupina (Odobrať, Vrátiť);
 * Ostatný materiál s riadkom bez ceny (skok, doplnenie); Čitateľ na čítanie. Desk 1 440 a mobil 390; testy po sebe
 * upracú zákazky.
 */

const ZAKLAD = 'K13 skladanie materiál'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
const obsahuje = (text: string) => new RegExp(vyraz(text))

const chyby: string[] = []

test.describe.configure({ mode: 'serial' })

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
  chyby.length = 0
  page.on('console', (s) => {
    if (s.type() === 'error') chyby.push(s.text())
  })
  page.on('pageerror', (e) => chyby.push(e.message))
})

test.afterEach(async ({ page }) => {
  await page.waitForLoadState('networkidle').catch(() => {})
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
})

const skupina = (page: Page, id: string) => dlazdica(page, id)

/** Prejde na krok 02 klikom v páse krokov a počká na jeho otázku. */
async function naKrok(page: Page, nazov: string, otazka: string): Promise<void> {
  await krok(page, nazov).click()
  await expect(otazkaKroku(page)).toHaveText(otazka)
}

/** Zapne skupinu klikom na hlavičku a počká na uloženie. */
async function zapniSkupinu(page: Page, id: string): Promise<void> {
  await hlavickaDlazdice(page, id).click()
  await expect(hlavickaDlazdice(page, id)).toHaveAttribute('aria-pressed', 'true')
  await cakajNaUlozenie(page)
}

test('prázdna 02 s prácami 01: pás prác, kroky iba s prácami, „Materiál ku všetkým prácam“ jedným klikom → Vrátiť', async ({ page }, testInfo) => {
  const id = await zalozZakazku0102(nazovZakazky(ZAKLAD, testInfo))
  await nastavPrace01(id)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 1, 'stavba-material')

  await expect(page.getByRole('heading', { level: 1, name: 'Stavba – materiál' })).toBeVisible()
  await expect(page.locator('[data-rz="pas-miestnosti"]')).toHaveCount(0)
  const pas = pasPrac(page)
  await expect(pas.getByRole('heading', { name: 'Práce zo Stavby – práca' })).toBeVisible()
  await expect(pas.locator('[data-rz="suhrn-prac"]')).toHaveText(new RegExp(`^\\d+${NB}prác · materiál zatiaľ nepridaný$`))
  await expect(pas.locator('[data-praca="obklad"]')).toHaveText(/^Obklad stien \d/)
  await expect(pas.locator('[data-praca="malba"]')).toHaveCount(1)
  await expect(pas.getByRole('link', { name: 'Upraviť práce' })).toHaveAttribute('href', /\/modul\/stavba-praca/)

  // kroky: iba s prácami (Kompletná rekonštrukcia má všetky) + Ostatný materiál; rýchle štarty s odhadom
  const starty = page.locator('[data-rz="rychly-start"]')
  await expect(starty).toHaveCount(2)
  await expect(starty.first()).toHaveText(new RegExp(`^Materiál ku všetkým prácam\\d+${NB}položiek · [\\d\\s\\u00a0]+${NB}€$`))
  await expect(page.locator('[data-rz="kroky-konfiguratora"] nav').getByRole('link')).toHaveCount(6)

  await starty.first().click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText('Nastavené: Materiál ku všetkým prácam')
  await expect(page.locator('[data-rz="rychle-starty"]')).toHaveCount(0)
  await expect(pas.locator('[data-rz="suhrn-prac"]')).toHaveText(/materiál pri všetkých$/)
  const r = await otvorRozpocet(page)
  await expect(r.locator('[data-rz="riadok-rozpoctu"]').first()).toBeVisible()
  await expect(r.locator('[data-rz="riadok-rozpoctu"]').filter({ hasText: 'Lepidlo S-line LFLEX20 flex – obklad stien' })).toHaveText(obsahuje('vriec ×'))
  await zavriRozpocet(page)
  const pocet = (await riadkyModulu(id, 'stavba-material')).length
  expect(pocet).toBeGreaterThan(15)
  // odporúčaný variant pri pridaní: obklad 120 × 60 → Flexibilné
  expect((await volbyModulu(id, 'stavba-material'))?.dlazdice.matObklad?.vyskyty[0]?.parametre.lepidlo).toBe('flex')

  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await expect(page.locator('[data-rz="rychle-starty"]')).toBeVisible()
  await expect(pas.locator('[data-rz="suhrn-prac"]')).toHaveText(/materiál zatiaľ nepridaný$/)
  expect(await riadkyModulu(id, 'stavba-material')).toEqual([])
})

test('Obklad: odporúčaný variant pri pridaní, variant, rezerva, vypnutý riadok, „Ako sa to ráta“ (jedno písanie = jedno Vrátiť)', async ({ page }, testInfo) => {
  const id = await zalozZakazku0102(nazovZakazky(ZAKLAD, testInfo))
  await nastavPrace01(id)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 1, 'stavba-material')
  await naKrok(page, 'Obklady', 'Aký materiál treba na obklady?')

  await expect(hlavickaDlazdice(page, 'matObklad')).toContainText(obsahuje('120 × 60'))
  await expect(hlavickaDlazdice(page, 'matObklad')).toContainText(/asi \d+/)
  await zapniSkupinu(page, 'matObklad')
  const g = skupina(page, 'matObklad')
  expect(await sucastiSkupiny(g)).toEqual(['lepidlo', 'pen', 'hydro', 'paska'])
  const lep = riadokMaterialu(g, 'lepidlo')
  await expect(lep.locator('input[type="radio"][value="flex"]')).toBeChecked()
  await expect(lep.locator('[data-rz="odporucane"]')).toHaveText('odporúčané pre veľký formát')
  await expect(lep.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 5,5 kg ='))
  await expect(lep.locator('[data-rz="stitok-ceny"]')).toHaveText('príklad')
  const flex = await pocetVRiadku(lep)

  // variant: Štandardné (4 kg) – menej vriec, odporúčanie ostáva pri Flexibilnom
  await volba(lep, /^Štandardné/).click()
  await cakajNaUlozenie(page)
  await expect(lep.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 4 kg ='))
  expect(await pocetVRiadku(lep)).toBeLessThanOrEqual(flex)
  await expect(lep.locator('[data-rz="odporucane"]')).toBeVisible()
  await expect(lep).toContainText('Lepidlo S-line LSTAN20 standard')

  // rezerva 15 %
  await volba(g.locator('[data-rz="parameter-rezerva"]'), '15 %').click()
  await cakajNaUlozenie(page)
  await expect(lep.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('+ 15 % rezerva'))

  // vypnúť riadok – dodá klient; zapnúť späť
  const paska = riadokMaterialu(g, 'paska')
  await paska.getByRole('switch').click()
  await cakajNaUlozenie(page)
  await expect(paska.locator('[data-rz="riadok-nerata"]')).toHaveText('Neráta sa – dodá klient alebo netreba.')
  await expect(paska.locator('[data-rz="suma-riadku"]')).toHaveText(/^\+/)

  // Ako sa to ráta: spotreba 6 kg na m² – riadok sa prepočíta, predvolené hodnoty späť
  await lep.locator('[data-rz="ako-prepni"]').click()
  const ako = lep.locator('[data-rz="ako-sa-to-rata"]')
  await expect(ako).toContainText('Platí pre túto zákazku. Predvolené hodnoty sú v Správe → Konfigurátory → Stavba – materiál.')
  const spotreba = ako.locator('[data-rz="ako-spotreba"] input')
  await expect(spotreba).toHaveValue('4')
  await spotreba.click()
  await spotreba.pressSequentially('6,5')
  await spotreba.press('Enter')
  await cakajNaUlozenie(page)
  await expect(lep.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 6,5 kg ='))
  expect((await volbyModulu(id, 'stavba-material'))?.dlazdice.matObklad?.vyskyty[0]?.sucasti.lepidlo?.ako).toEqual({ stan: { spotreba: '6.5' } })
  await ako.locator('[data-rz="ako-predvolene"]').click()
  await cakajNaUlozenie(page)
  await expect(lep.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 4 kg ='))
  // Vrátiť z oznamu vráti prepis (jedno písanie = jeden krok)
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await expect(lep.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 6,5 kg ='))
})

test('zmena v 01: hrúbka nivelizácie zmení riadok hmoty v 02, priečka na Sadrokartón vymení zoznam; vypnutá práca = stíšená skupina', async ({ page }, testInfo) => {
  const id = await zalozZakazku0102(nazovZakazky(ZAKLAD, testInfo))
  await nastavPrace01(id)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, 'stavba-material')
  await expect(otazkaKroku(page)).toHaveText('Aký materiál treba na murovanie a omietky?')
  await zapniSkupinu(page, 'matNivelizacia')
  await zapniSkupinu(page, 'matPriecky')
  const hmota = riadokMaterialu(skupina(page, 'matNivelizacia'), 'hmota')
  await expect(hmota.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 3 mm'))
  const pred = await pocetVRiadku(hmota)
  expect(await sucastiSkupiny(skupina(page, 'matPriecky'))).toEqual(['ytong100', 'lepidlo'])

  // 01: nivelizácia do 10 mm, priečka na sadrokartón
  await otvorDynamicky(page, 2)
  await riadokVyskytu(vyskyty(page, 'nivelizacia').first()).click()
  await volba(editor(page), 'do 10 mm').click()
  await cakajNaUlozenie(page)
  await riadokVyskytu(vyskyty(page, 'novePriecky').first()).click()
  await volba(editor(page), 'Sadrokartón').click()
  await cakajNaUlozenie(page)

  await otvorDynamicky(page, 2, 'stavba-material')
  await expect(hmota.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 10 mm'))
  expect(await pocetVRiadku(hmota)).toBeGreaterThan(pred)
  expect(await sucastiSkupiny(skupina(page, 'matPriecky'))).toEqual(['platne', 'uw', 'cd', 'tmel', 'paska', 'spoj'])
  await expect(riadokMaterialu(skupina(page, 'matPriecky'), 'cd').locator('[data-rz="vypocet"]')).toHaveText(obsahuje('÷ 0,6 m + 1'))

  // 01: vypnúť nivelizáciu → 02 skupina stíšená → Odobrať → Vrátiť
  await otvorDynamicky(page, 2)
  await hlavickaDlazdice(page, 'nivelizacia').click()
  await expect(hlavickaDlazdice(page, 'nivelizacia')).toHaveAttribute('aria-pressed', 'false')
  await cakajNaUlozenie(page)
  expect((await riadkyModulu(id, 'stavba-material')).some((r) => r.konfigKluc?.endsWith(':hmota'))).toBe(false)
  await otvorDynamicky(page, 2, 'stavba-material')
  const niv = skupina(page, 'matNivelizacia')
  await expect(niv).toHaveAttribute('data-stisena', 'true')
  await expect(niv.locator('[data-rz="stisena-skupina"]')).toContainText('Táto práca už v zákazke nie je – materiál sa neráta.')
  await expect(hlavickaDlazdice(page, 'matNivelizacia')).toContainText('neráta sa')
  await niv.locator('[data-rz="odobrat-skupinu"]').click()
  await cakajNaUlozenie(page)
  await expect(niv).toHaveCount(0)
  await expect(lista(page).oznam).toContainText('Odobraté: Materiál na nivelizáciu')
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await expect(skupina(page, 'matNivelizacia')).toHaveAttribute('data-stisena', 'true')
})

test('Ostatný materiál: riadok bez ceny – skok „bez ceny“ do poľa ceny a doplnenie; vlastný materiál v skupine', async ({ page }, testInfo) => {
  const id = await zalozZakazku0102(nazovZakazky(ZAKLAD, testInfo))
  await nastavPrace01(id)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 6, 'stavba-material')
  await expect(otazkaKroku(page)).toHaveText('Aký ďalší materiál treba?')
  await expect(hlavickaDlazdice(page, 'vodoinst')).toContainText('bez ceny')
  await hlavickaDlazdice(page, 'vodoinst').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).bezCeny).toHaveText(obsahuje('1 bez ceny'))
  await lista(page).bezCeny.click()
  const pole = dlazdica(page, 'vodoinst').locator('[data-rz="cena-vyskytu"] input')
  await expect(pole).toBeFocused()
  await pole.pressSequentially('45')
  await pole.press('Enter')
  await cakajNaUlozenie(page)
  await expect(lista(page).bezCeny).toHaveCount(0)
  await expect(dlazdica(page, 'vodoinst').locator('[data-rz="stitok-ceny"]')).toHaveText('doplnené')

  // vlastný materiál v skupine (Obklady): názov, MJ, množstvo, cena → riadok skupiny
  await naKrok(page, 'Obklady', 'Aký materiál treba na obklady?')
  await zapniSkupinu(page, 'matObklad')
  const g = skupina(page, 'matObklad')
  await g.locator('[data-rz="vlastny-material"]').click()
  const f = g.locator('[data-rz="vlastny-material-formular"]')
  await f.getByLabel('Názov').fill('Kotvy do betónu')
  await f.getByLabel('Množstvo').fill('6')
  await f.getByLabel(/^Cena za/).fill('0,80')
  await f.locator('[data-rz="vlastny-material-pridat"]').click()
  await cakajNaUlozenie(page)
  const vlastny = g.locator('[data-rz="riadok-materialu"][data-vlastny]')
  await expect(vlastny).toContainText('Kotvy do betónu')
  await expect(vlastny.locator('[data-rz="suma-riadku"]')).toHaveText(obsahuje('4,80 €'))
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('vidí pás prác, zapnuté skupiny a riadky bez ovládania; skryté kroky bez materiálu', async ({ page }, testInfo) => {
    const id = await zalozZakazku0102(nazovZakazky(ZAKLAD, testInfo))
    await nastavPrace01(id)
    await rychlyStart02(id, 'vsetko')
    await otvorZakazku(page, id)
    await otvorDynamicky(page, 4, 'stavba-material')
    await expect(pasPrac(page)).toBeVisible()
    await expect(pasPrac(page).locator('[data-rz="suhrn-prac"]')).toHaveText(/materiál pri všetkých$/)
    await expect(page.locator('[data-rz="skladanie-dynamicke"] [aria-pressed]')).toHaveCount(0)
    await expect(page.locator('[data-rz="rychle-starty"]')).toHaveCount(0)
    const g = skupina(page, 'matObklad')
    await expect(g).toBeVisible()
    await expect(riadokMaterialu(g, 'lepidlo').getByRole('switch')).toBeDisabled()
    await expect(riadokMaterialu(g, 'lepidlo').locator('input[type="radio"]').first()).toBeDisabled()
    await expect(g.locator('[data-rz="este-sa-hodi"]')).toHaveCount(0)
    await expect(page.locator('[data-rz="cena-vyskytu"] input')).toHaveCount(0)
  })
})
