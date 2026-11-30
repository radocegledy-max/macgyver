import type { Page, TestInfo } from '@playwright/test'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, prihlasenyAko, upracZakazky, zalozZakazku } from './priprava/k4'
import { MIESTNOSTI_UKAZKY, zalozZakazkuSMiestnostami } from './priprava/k7'
import { otvorDynamicky } from './priprava/k7-skladanie'
import { stavModulu } from './priprava/k17-agent'
import { rozpocetZakazky } from './priprava/plan'
import { expect, test } from './priprava/test'

/**
 * Agent kola k19 / A (docs/KOLO-K19.md S1, S2): štart aj podľa názvu – v 17 „obývačka a spálňa“ (štart bez fráz)
 * spustí štart ako klik na kartu, jedno Vrátiť; pôvodné položky vo vzorovej zákazke (14 Elektrospotrebiče 7 riadkov,
 * 17 Klimatizácie 36) – „odober umývačku“ (jedna zhoda – od k20 B6 čipom) odoberie riadok ako ✕ v zozname a Vrátiť ho vráti, „odober
 * hadicu“ (štyri zhody) = otázka čipmi + „Všetky (4)“ a čip odoberie vybraný riadok; Čitateľ nič neodoberie. Testy sa
 * opierajú o panel Agent a stav uloženej zákazky. Desk 1 440 a mobil 390; testy po sebe upracú.
 */

const ZAKLAD = 'K19 agent'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB))
const SNIMKY = 'podklady/k19/a/snimky'
const KOD_14 = 'elektrospotrebice'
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

/** Pôvodné položky modulu v uloženej zákazke (id a názov v poradí riadkov). */
async function povodne(id: string, kod: string): Promise<{ id: string; predmet: string }[]> {
  const r = await rozpocetZakazky(id)
  return (r.moduly.find((m) => m.kod === kod)?.polozky ?? []).filter((p) => p.konfigKluc === null).map((p) => ({ id: p.id, predmet: p.predmet }))
}

const vzor = (testInfo: TestInfo) => zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })

test('S1: 17 „obývačka a spálňa“ = názov štartu (bez fráz) → ako klik na kartu, jedno Vrátiť', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  // miestnosti so značkami šablón firmy (Spálňa so značkou spálne – kolo k17)
  const miestnosti = MIESTNOSTI_UKAZKY.map((m) => (m.nazov === 'Spálňa' ? { ...m, znacky: [...m.znacky, 'spalna'] } : m))
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), miestnosti, [KOD_17])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_17)
  await otvorPanel(page)

  await prikaz(page, 'obývačka a spálňa')
  await expect(res(page)).toContainText('Pridané: Klimatizácia')
  await expect(res(page)).toContainText('bez AI')
  await cakajNaUlozenie(page)
  const s = await stavModulu(id, KOD_17)
  expect(s.konfig?.dlazdice.klima?.vyskyty.map((v) => v.rozmiestnenie?.miestnosti)).toEqual([{ m1: '1', m3: '1' }])
  await page.screenshot({ path: `${SNIMKY}/e2e-01-start-nazvom-${testInfo.project.name}.png` })

  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_17)).dlazdice).toEqual([])
})

test('S2: vzor 14 – „odober umývačku“ (jedna pôvodná položka) → čip (k20 B6) → odobratá ako ✕, Vrátiť ju vráti', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await vzor(testInfo)
  const pred = await povodne(id, KOD_14)
  expect(pred).toHaveLength(7)
  const umyvacka = pred.find((p) => p.predmet.startsWith('Vstavaná umývačka riadu'))
  expect(umyvacka).toBeDefined()
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_14)
  await otvorPanel(page)

  // kolo k20 (B6): riadok nemá položku cenníka dlaždice Umývačka riadu – zhoda iba slovom = čip, nič sa nehádá
  await prikaz(page, 'odober umývačku')
  await expect(res(page)).toContainText('„umývačku“ spomína iba táto pôvodná položka – ak ju chcete odobrať, ťuknite na ňu:')
  expect(await povodne(id, KOD_14)).toEqual(pred)
  await res(page).getByRole('button', { name: /^Vstavaná umývačka riadu/ }).click()
  await expect(res(page)).toContainText(`Odobraté z pôvodných položiek: ${umyvacka?.predmet}.`)
  await expect(res(page)).toContainText('bez AI')
  await cakajNaUlozenie(page)
  expect(await povodne(id, KOD_14)).toEqual(pred.filter((p) => p.id !== umyvacka?.id))
  await page.screenshot({ path: `${SNIMKY}/e2e-02-povodna-jedna-${testInfo.project.name}.png` })

  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  expect(await povodne(id, KOD_14)).toEqual(pred)
})

test('S2: vzor 17 – „odober hadicu“ (štyri) → otázka čipmi + „Všetky (4)“, nič sa nemení; čip odoberie vybraný riadok', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await vzor(testInfo)
  const pred = await povodne(id, KOD_17)
  expect(pred).toHaveLength(36)
  const hadica = pred.find((p) => p.predmet.startsWith('PVC Hadica 16mm'))
  expect(hadica).toBeDefined()
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_17)
  await otvorPanel(page)

  await prikaz(page, 'odober hadicu')
  await expect(res(page)).toContainText('Ktorú pôvodnú položku mám odobrať?')
  // riadky vzoru 17 nemajú množstvo – čip ukáže to isté, čo zoznam Pôvodné položky („0 m“)
  await expect(res(page).getByRole('button')).toHaveText([
    obsahuje('PVC Hadička 6mm na odvod kondenzátu ku… 0 m'),
    obsahuje('PVC Hadica 16mm na odvod kondenzátu pre… 0 m'),
    obsahuje('PVC Hadica 20mm na odvod kondenzátu pre… 0 m'),
    obsahuje('Montáž odvodu kondenzátu (hadica /… 0 ks'),
    'Všetky (4)',
  ])
  expect(await povodne(id, KOD_17)).toEqual(pred)
  await page.screenshot({ path: `${SNIMKY}/e2e-03-povodne-cipy-${testInfo.project.name}.png` })

  await res(page).getByRole('button', { name: /^PVC Hadica 16mm/ }).click()
  // príkaz, ktorý zákazku zmenil, je vo vete výsledku a pole je prázdne – dvojťuk ho nezopakuje (kolo k23 a-B5)
  await expect(res(page).locator('[data-rz="cmd-prikaz"]')).toHaveText(`„odober ${hadica?.predmet}“`)
  await expect(pole(page)).toHaveValue('')
  await expect(res(page)).toContainText(`Odobraté z pôvodných položiek: ${hadica?.predmet}.`)
  await cakajNaUlozenie(page)
  expect(await povodne(id, KOD_17)).toEqual(pred.filter((p) => p.id !== hadica?.id))

  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  expect(await povodne(id, KOD_17)).toEqual(pred)
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('S2: „odober umývačku“ nič neodoberie – rovnaká veta ako pri iných príkazoch', async ({ page }, testInfo) => {
    test.setTimeout(120_000)
    const id = await vzor(testInfo)
    const pred = await povodne(id, KOD_14)
    await otvorZakazku(page, id)
    await otvorDynamicky(page, undefined, KOD_14)
    await otvorPanel(page)
    await prikaz(page, 'odober umývačku')
    await expect(res(page)).toContainText('Zákazku nemením – máte prístup len na čítanie.')
    expect(await povodne(id, KOD_14)).toEqual(pred)
  })
})
