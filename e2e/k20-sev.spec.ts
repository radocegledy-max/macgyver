import type { Page } from '@playwright/test'
import type { KrokSkriptu } from '../lib/agent/kroky'
import { odosliPoslednuVerziu } from './priprava/databaza'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, prihlasenyAko, upracZakazky } from './priprava/k4'
import { otvorStranku } from './priprava/hydratacia'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './priprava/k7'
import { bezPretecenia, boxMiestnosti, poleMiestnosti } from './priprava/k7-miestnosti'
import { lista, otvorDynamicky } from './priprava/k7-skladanie'
import { upracSkripty, zalozSkript } from './priprava/k10-agent-zaklad'
import { stavModulu } from './priprava/k17-agent'
import { expect, test } from './priprava/test'

/**
 * Šev balíkov kola k20 (fáza C, docs/KOLO-K20.md §5):
 * - A + B1 – skript (štart) v zákazke bez miestností dal prácam na kusy s návrhom 0 ks; po pridaní miestností pás
 *   „Parapety, Špalety a parapety okien a Interiérové dvere majú 0 ks.“ + „Doplniť podľa návrhu“ (jeden krok, Vrátiť);
 * - A + B2 – uzamknutá verzia: veta agenta „… túto zmenu nespravím …“ po „Vytvoriť novú verziu“ v páse Skladania
 *   zmizne a príkaz sa vykoná ako v rozpracovanej verzii;
 * - A + B3 – Správa → Agent: krok skriptu s vecami „Zvoliť 2 práce a 3 veci …“ ako panel Agent, zoznam „Práce a veci
 *   (5)“, to isté v Histórii zmien.
 *
 * Zákazky a skripty zakladá test v databáze a po sebe ich uprace.
 */

const ZAKLAD = 'K20 šev'
const skriptVeci = (projekt: string) => `${ZAKLAD} skript veci ${projekt}`

test.describe.configure({ mode: 'serial' })

test.afterAll(async ({}, testInfo) => {
  await upracZakazky(ZAKLAD)
  await upracSkripty(skriptVeci(testInfo.project.name))
})

const pasKusov = (page: Page) => page.locator('[data-rz="pas-bez-kusov"]')
const doplnit = (page: Page) => pasKusov(page).locator('[data-rz="doplnit-kusy"]')
const panel = (page: Page) => page.getByRole('dialog', { name: 'Agent' })
const pole = (page: Page) => panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' })
const res = (page: Page) => panel(page).locator('[data-rz="cmd-stav"] [data-rz="cmd-res"]')

async function otvorPanel(page: Page): Promise<void> {
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  await expect(panel(page)).toBeVisible()
}

async function prikaz(page: Page, text: string): Promise<void> {
  await pole(page).fill(text)
  await pole(page).press('Enter')
}

test('A + B1: práce na kusy s 0 ks po štarte bez miestností → miestnosti vo Výmerách → „Doplniť podľa návrhu“ jedným krokom; Vrátiť', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
  test.setTimeout(180_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} kusy`, testInfo), [], ['stavba-praca'])
  // to isté, čo skript „Kompletná rekonštrukcia“ v zákazke bez miestností (štart bez miestností – návrh 0 ks)
  await nastavVolbyModulu(id, 'stavba-praca', 'kompletna')
  const pred = await stavModulu(id, 'stavba-praca')
  expect([pred.kusy.parapety, pred.kusy.spalety, pred.kusy.intDvere]).toEqual(['0', '0', '0'])

  await otvorZakazku(page, id, 2)
  const cipy = boxMiestnosti(page).getByRole('group', { name: 'Pridať miestnosť' })
  for (const [i, n] of ['Obývačka', 'Kuchyňa', 'Spálňa', 'Kúpeľňa', 'WC', 'Chodba'].entries()) {
    await cipy.getByRole('button', { name: n, exact: true }).click()
    await expect(poleMiestnosti(page, `m${i + 1}`, 'nazov')).toHaveValue(n)
  }
  await cakajNaUlozenie(page)
  // nič sa nedopĺňa samo
  expect((await stavModulu(id, 'stavba-praca')).kusy.parapety).toBe('0')

  await otvorDynamicky(page)
  await expect(pasKusov(page).locator('[data-rz="veta-bez-kusov"]')).toHaveText('Parapety, Špalety a parapety okien a Interiérové dvere majú 0 ks.')
  await expect(doplnit(page)).toHaveAccessibleName(/^Doplniť podľa návrhu – Parapety \(podľa okien: 3\), Špalety a parapety okien \(podľa okien: 3\) a Interiérové dvere \(podľa miestností: \d+\)$/)
  // pás prác bez miestností je nad ním (ten istý vzhľad)
  await expect(page.locator('[data-rz="pas-bez-miestnosti"]')).toBeVisible()
  await bezPretecenia(page)

  const predDoplnenim = await stavModulu(id, 'stavba-praca')
  await doplnit(page).click()
  await cakajNaUlozenie(page)
  await expect(pasKusov(page)).toHaveCount(0)
  await expect(lista(page).oznam).toContainText('Doplnené podľa návrhu: Parapety, Špalety a parapety okien a Interiérové dvere')
  await expect(page.locator('[data-rz="nadpis-kroku"]')).toBeFocused()
  const po = await stavModulu(id, 'stavba-praca')
  expect([po.kusy.parapety, po.kusy.spalety]).toEqual(['3', '3'])
  expect(Number(po.kusy.intDvere)).toBeGreaterThan(0)
  expect(Number(po.predaj)).toBeGreaterThan(Number(predDoplnenim.predaj))

  // Vrátiť z oznamu = jeden krok späť – pás sa vráti, suma ako pred doplnením
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await expect(pasKusov(page)).toBeVisible()
  const spat = await stavModulu(id, 'stavba-praca')
  expect(spat.predaj).toBe(predDoplnenim.predaj)
  expect(spat.kusy.parapety).toBe('0')
})

test('A + B2: odoslaná verzia – veta agenta „túto zmenu nespravím“ po „Vytvoriť novú verziu“ zmizne, príkaz sa vykoná', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
  test.setTimeout(150_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} verzia`, testInfo), MIESTNOSTI_UKAZKY, ['stavba-praca'])
  await nastavVolbyModulu(id, 'stavba-praca', 'kompletna')
  await odosliPoslednuVerziu(id)
  await otvorZakazku(page, id)
  await otvorDynamicky(page)

  await otvorPanel(page)
  await prikaz(page, 'odober omietku')
  await expect(res(page)).toContainText('Verzia je odoslaná – túto zmenu nespravím. Vytvorte novú verziu.')
  await page.keyboard.press('Escape')
  await expect(panel(page)).toHaveCount(0)

  const pas = page.locator('[data-rz="ukladanie"]:visible')
  await pas.getByRole('button', { name: 'Vytvoriť novú verziu' }).click()
  await expect(pas).toContainText('Vytvorená verzia 2 (kópia poslednej) – je otvorená na úpravy.')
  await expect(pas.getByRole('button', { name: 'Vytvoriť novú verziu' })).toHaveCount(0)

  // panel ako v rozpracovanej verzii: stará veta je preč, príkaz sa vykoná (otázka, odkiaľ odobrať)
  await otvorPanel(page)
  await expect(panel(page)).not.toContainText('túto zmenu nespravím')
  await prikaz(page, 'odober omietku')
  await expect(res(page)).toContainText('omietku')
  await expect(res(page)).not.toContainText('nespravím')
})

test.describe('A + B3 – Správa → Agent: kroky s vecami ako panel Agent', () => {
  test.use(prihlasenyAko('admin'))

  test('editor skriptu „Zvoliť 2 práce a 3 veci …“ a „Práce a veci (5)“; História zmien rovnako', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desk-1440', 'Správa – desk 1 440')
    const nazov = skriptVeci(testInfo.project.name)
    await upracSkripty(nazov)
    const vyskyty = ['merace', 'wc', 'umyvadlo', 'sprcha', 'pomocny'].map((dlazdica) => ({ dlazdica, miestnosti: null, parametre: {}, mnozstvo: null }))
    const kroky: KrokSkriptu[] = [
      { druh: 'konfiguratory', kody: ['zdravotechnika'] },
      { druh: 'rychlyStart', modul: 'zdravotechnika', nazov: 'Zdravotechnika', start: { druh: 'vyskyty', vyskyty } },
    ]
    const id = await zalozSkript(nazov, kroky)
    await otvorStranku(page, `/sprava/agent/${id}`)
    const krok = page.locator('main li[data-krok="rychlyStart"]')
    await expect(krok).toContainText('Zvoliť 2 práce a 3 veci v konfigurátore Zdravotechnika')
    await krok.getByRole('button', { name: 'Práce a veci (5)' }).click()
    await expect(krok).toContainText('WC závesné')

    // zmena krokov → História zmien hovorí tými istými slovami
    await page.getByRole('button', { name: 'Posunúť krok 2 vyššie' }).click()
    await expect(page.locator('main li[data-krok]').first()).toContainText('Zvoliť 2 práce a 3 veci')
    await otvorStranku(page, '/sprava/historia?druh=agent')
    await expect(page.locator('main')).toContainText('Zvoliť 2 práce a 3 veci v konfigurátore Zdravotechnika')
  })
})
