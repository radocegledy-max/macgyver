import type { Page, TestInfo } from '@playwright/test'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, upracZakazky } from './priprava/k4'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './priprava/k7'
import { otvorDynamicky } from './priprava/k7-skladanie'
import { KOD_05, pokladka01 } from './priprava/k16-integracie'
import { stavModulu } from './priprava/k17-agent'
import { expect, test } from './priprava/test'

/**
 * Agent odoberie a zmení bez AI (kolo k18 / A, docs/KOLO-K18.md R1) a spätná súvislosť prepojenia (R2): „odober
 * 2 zásuvky z kuchyne“ v mriežke 04 → Vrátiť; „zmeň výkon klimatizácie v spálni na 5 kW“ v 17 → Vrátiť; „odober
 * klimatizáciu“ (dve miestnosti) = otázka čipmi miestností, kde je, + Všade – čip zopakuje príkaz; v paneli 01 veta
 * „V konfigurátore Podlaha ešte chýba: podlaha …“ s odkazom do 05, kde čaká pás návrhu. Obrazovku stavia iný balík –
 * testy sa opierajú o panel Agent a stav uloženej zákazky (strážca dávku prijal). Desk 1 440 a mobil 390; testy po
 * sebe upracú.
 */

const ZAKLAD = 'K18 agent'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB))
const SERVER = { timeout: 20_000 }
const SNIMKY = 'podklady/k18/a/snimky'
const KOD_04 = 'elektroinstalacia'
const KOD_17 = 'klimatizacie'

test.describe.configure({ mode: 'serial' })

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
})

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
})

const panel = (page: Page) => page.getByRole('dialog', { name: 'Agent' })
const pole = (page: Page) => panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' })
const res = (page: Page) => panel(page).locator('[data-rz="cmd-stav"] [data-rz="cmd-res"]')

async function otvorPanel(page: Page): Promise<void> {
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  await expect(panel(page)).toBeVisible()
  // pod 768 px focus na nadpis panela – klávesnica telefónu nezakryje Kontrolu súvislostí (kolo k23 a-C2)
  await expect((page.viewportSize()?.width ?? 1440) < 768 ? panel(page).getByRole('heading', { name: 'Agent' }) : pole(page)).toBeFocused()
}

async function prikaz(page: Page, text: string): Promise<void> {
  await pole(page).fill(text)
  await pole(page).press('Enter')
}

const zakazka = (testInfo: TestInfo, zapnute: readonly string[]) => zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI_UKAZKY, zapnute)

/** Kusy prvého výskytu veci v miestnosti (kód m1 – m7). */
async function kusy(id: string, kod: string, dlazdica: string, miestnost: string): Promise<string | undefined> {
  return (await stavModulu(id, kod)).konfig?.dlazdice[dlazdica]?.vyskyty[0]?.rozmiestnenie?.miestnosti[miestnost]
}

test('04: „odober 2 zásuvky z kuchyne“ → o dve menej, jedno Vrátiť vráti', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zakazka(testInfo, [KOD_04])
  await nastavVolbyModulu(id, KOD_04, 'kompletna')
  const pred = Number(await kusy(id, KOD_04, 'zasuvky', 'm2'))
  expect(pred).toBeGreaterThan(2)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_04)
  await otvorPanel(page)

  await prikaz(page, 'odober 2 zásuvky z kuchyne')
  await expect(res(page)).toContainText(obsahuje(`Odobraté: 2 zásuvky – Kuchyňa (${pred - 2 >= 2 && pred - 2 <= 4 ? 'zostávajú' : 'zostáva'} ${pred - 2}).`))
  await expect(res(page)).toContainText('bez AI')
  await cakajNaUlozenie(page)
  expect(await kusy(id, KOD_04, 'zasuvky', 'm2')).toBe(String(pred - 2))
  await page.screenshot({ path: `${SNIMKY}/e2e-01-odober-zasuvky-${testInfo.project.name}.png` })

  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  expect(await kusy(id, KOD_04, 'zasuvky', 'm2')).toBe(String(pred))
})

test('17: „zmeň výkon klimatizácie v spálni na 5 kW“ → Vrátiť; „odober klimatizáciu“ = otázka čipmi → Spálňa', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zakazka(testInfo, [KOD_17])
  // klimatizácia v obývačke a spálni (jeden výskyt, 3,5 kW)
  await nastavVolbyModulu(id, KOD_17, (k, { noveId }) => ({
    ...k,
    dlazdice: { klima: { zapnuta: true, vyskyty: [{ id: noveId(), parametre: { vykon: 'k35' }, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, rozmiestnenie: { miestnosti: { m1: '1', m3: '1' }, inde: '0' } }] } },
  }))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_17)
  await otvorPanel(page)
  const vyskyty = async () => ((await stavModulu(id, KOD_17)).konfig?.dlazdice.klima?.vyskyty ?? []).map((v) => [v.parametre.vykon, v.rozmiestnenie?.miestnosti])

  await prikaz(page, 'zmeň výkon klimatizácie v spálni na 5 kW')
  await expect(res(page)).toContainText(obsahuje('Klimatizácia – Spálňa: výkon do 3,5 kW → do 5 kW.'))
  await expect(res(page)).toContainText('bez AI')
  await cakajNaUlozenie(page)
  expect(await vyskyty()).toEqual([
    ['k35', { m1: '1' }],
    ['k5', { m3: '1' }],
  ])
  await page.screenshot({ path: `${SNIMKY}/e2e-02-zmen-vykon-${testInfo.project.name}.png` })
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  expect(await vyskyty()).toEqual([['k35', { m1: '1', m3: '1' }]])

  // dve miestnosti bez miestnosti v príkaze: nič sa nehádá – čipy miestností, kde je, + Všade; nič sa nezmení
  await prikaz(page, 'odober klimatizáciu')
  await expect(res(page)).toContainText('Odkiaľ mám odobrať klimatizáciu?')
  await expect(res(page).getByRole('button')).toHaveText([obsahuje('Obývačka · 1 ks'), obsahuje('Spálňa · 1 ks'), 'Všade'])
  expect(await vyskyty()).toEqual([['k35', { m1: '1', m3: '1' }]])
  await page.screenshot({ path: `${SNIMKY}/e2e-03-otazka-cipmi-${testInfo.project.name}.png` })
  await res(page).getByRole('button', { name: /^Spálňa/ }).click()
  // príkaz, ktorý zákazku zmenil, je vo vete výsledku a pole je prázdne – dvojťuk ho nezopakuje (kolo k23 a-B5)
  await expect(res(page).locator('[data-rz="cmd-prikaz"]')).toHaveText('„odober klimatizáciu z miestnosti Spálňa“')
  await expect(pole(page)).toHaveValue('')
  await expect(res(page)).toContainText('Odobraté: Klimatizácia – Spálňa.')
  await cakajNaUlozenie(page)
  expect(await vyskyty()).toEqual([['k35', { m1: '1' }]])
})

test('R2: v paneli 01 spätná súvislosť „V konfigurátore Podlaha ešte chýba: podlaha …“ → odkaz do 05, kde čaká pás návrhu', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zakazka(testInfo, ['stavba-praca', KOD_05])
  await nastavVolbyModulu(id, 'stavba-praca', pokladka01)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'stavba-praca')
  await otvorPanel(page)
  const veta = panel(page).locator('[data-rz="suvislost-prepojenia"][data-pravidlo="spatne:podlaha"]')
  await expect(veta).toContainText('V konfigurátore Podlaha ešte chýba: podlaha – podľa toho, čo je tu (Plávajúca podlaha).', SERVER)
  await page.screenshot({ path: `${SNIMKY}/e2e-04-spatna-suvislost-${testInfo.project.name}.png` })
  await veta.getByRole('link', { name: 'Otvoriť konfigurátor Podlaha' }).click()
  await expect(page).toHaveURL(new RegExp(`/modul/${KOD_05}$`), SERVER)
  await expect(page.locator('[data-rz="pas-prepojenia"]')).toBeVisible(SERVER)
})
