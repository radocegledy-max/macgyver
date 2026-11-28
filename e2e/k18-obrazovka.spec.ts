import type { Page } from '@playwright/test'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, upracZakazky, vratitZmenu } from './priprava/k4'
import { MIESTNOSTI_UKAZKY, zalozZakazkuSMiestnostami, type MiestnostE2e } from './priprava/k7'
import { bezPretecenia, kodyMiestnosti, oznamListy, poleMiestnosti, riadokMiestnosti } from './priprava/k7-miestnosti'
import { rozpocetZakazkyK7 } from './priprava/k7-sprava'
import { hlavickaDlazdice, lista, otvorDynamicky } from './priprava/k7-skladanie'
import { stavModulu } from './priprava/k17-agent'
import { expect, test } from './priprava/test'

/**
 * Obrazovka kola k18, balík B (docs/KOLO-K18.md R3 – R5):
 * - R3 – rýchly štart v staršej zákazke (miestnosti bez značiek `chodba` / `spalna` / `wc`) povie na karte aj v ozname po
 *   ťuku, čo nepridá a prečo (17 „Obývačka a spálňa“, 13 „Vstavané skrine do spální a chodby“); v zákazke so šablónami
 *   firmy veta nie je a suma je zo zlatej sady;
 * - R4 – „Vrátiť“ z oznamu odobratej miestnosti (pás miestností konfigurátora) je krok späť: Ctrl Z potom vráti
 *   predchádzajúcu zmenu a miestnosť znova neodoberie; keď medzitým pribudol iný krok (krok 2), oznam zmizne (k19 B6);
 * - R5 – otvorený panel Agent pri 1 024 px nezakryje dlaždice, spodnú lištu ani Späť / Ďalej (konfigurátor, Výmery,
 *   Ponuka); pri 1 440 px bočný panel ostane, pri 390 px je panel modálny.
 *
 * Zákazky zakladá test priamo v databáze a po sebe ich uprace. Desk 1 440, lap 1 024, mobil 390.
 */

const ZAKLAD = 'K18 obrazovka'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`)
const obsahuje = (text: string) => new RegExp(vyraz(text))

/** Miestnosti zo šablón firmy (Chodba `chodba`, Spálňa `spalna`, WC `wc`). */
const SABLONY: readonly MiestnostE2e[] = MIESTNOSTI_UKAZKY.map((m) =>
  m.nazov === 'Chodba' ? { ...m, znacky: [...m.znacky, 'chodba'] } : m.nazov === 'Spálňa' ? { ...m, znacky: [...m.znacky, 'spalna'] } : m,
)
/** Staršia zákazka – tie isté miestnosti bez značiek, ktoré šablóny dostali neskôr. */
const STARSIA: readonly MiestnostE2e[] = MIESTNOSTI_UKAZKY.map((m) => ({ ...m, znacky: m.znacky.filter((z) => !['chodba', 'spalna', 'wc'].includes(z)) }))

const chyby: string[] = []

test.describe.configure({ mode: 'serial' })

test.beforeEach(async ({ page }) => {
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

/** Suma enginu („1234.5“) ako v lište („1 234,50 €“). */
function sumaEura(predaj: string): RegExp {
  const [cele, des = '00'] = Number(predaj).toFixed(2).split('.')
  return obsahuje(`${cele!.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${des} €`)
}

const start = (page: Page, id: string) => page.locator(`[data-rz="rychly-start"][data-start="${id}"]`)
const panelAgenta = (page: Page) => page.locator('[data-rz="agent-panel"]')

async function otvorAgenta(page: Page): Promise<void> {
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  await expect(panelAgenta(page)).toBeVisible()
}

/** Pravý okraj prvku (px). */
async function pravy(page: Page, selektor: string): Promise<number> {
  const b = await page.locator(selektor).first().boundingBox()
  if (!b) throw new Error(`${selektor} nie je vidieť`)
  return b.x + b.width
}

// ---------------------------------------------------------------------------------------------------------------
// R3
// ---------------------------------------------------------------------------------------------------------------

test('R3: štart v staršej zákazke povie, čo nepridá – na karte aj v ozname po ťuku; so šablónami firmy bez vety', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const starsia = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} staršia`, testInfo), STARSIA, ['klimatizacie', 'vstavany-nabytok'])
  await otvorZakazku(page, starsia)
  await otvorDynamicky(page, undefined, 'klimatizacie')
  const veta = 'Do miestnosti Spálňa sa nepridá – nie je označená ako spálňa'
  await expect(start(page, 'obyvackaSpalna').locator('[data-rz="start-nepridane"]')).toHaveText(veta)
  await expect(start(page, 'izby').locator('[data-rz="start-nepridane"]')).toHaveCount(0)
  await bezPretecenia(page)
  await start(page, 'obyvackaSpalna').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText(`Nastavené: Obývačka a spálňa. ${veta}.`)
  const s = await stavModulu(starsia, 'klimatizacie')
  expect(s.konfig?.dlazdice.klima?.vyskyty.flatMap((v) => Object.keys(v.rozmiestnenie?.miestnosti ?? {}))).toEqual(['m1'])
  await expect(lista(page).stav).toContainText(sumaEura(s.predaj))

  await otvorDynamicky(page, undefined, 'vstavany-nabytok')
  await expect(start(page, 'skrine').locator('[data-rz="start-nepridane"]')).toHaveText('Nepridané: Chodbová skriňa – v zákazke nie je miestnosť označená ako chodba')

  // zákazka so šablónami firmy: bez vety, 17 „Obývačka a spálňa“ = zlatá sada 2 254,35 €
  const sablony = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} šablóny`, testInfo), SABLONY, ['klimatizacie', 'vstavany-nabytok'])
  await otvorZakazku(page, sablony)
  await otvorDynamicky(page, undefined, 'vstavany-nabytok')
  await expect(start(page, 'skrine')).toBeVisible()
  await expect(page.locator('[data-rz="start-nepridane"]')).toHaveCount(0)
  await otvorDynamicky(page, undefined, 'klimatizacie')
  await expect(start(page, 'obyvackaSpalna')).toBeVisible()
  await expect(page.locator('[data-rz="start-nepridane"]')).toHaveCount(0)
  await start(page, 'obyvackaSpalna').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText('Nastavené: Obývačka a spálňa')
  await expect(lista(page).oznam).not.toContainText('nepridá')
  await expect(lista(page).stav).toContainText(obsahuje('22 položiek · 2 254,35 €'))
  expect((await stavModulu(sablony, 'klimatizacie')).predaj).toBe('2254.35')
})

// ---------------------------------------------------------------------------------------------------------------
// R4
// ---------------------------------------------------------------------------------------------------------------

test('R4: „Vrátiť“ z oznamu odobratej miestnosti = krok späť, Ctrl Z potom vráti predchádzajúcu zmenu; po inom kroku oznam zmizne', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} vratit`, testInfo), SABLONY, ['stavba-praca'])
  await otvorZakazku(page, id)
  await otvorDynamicky(page)
  // 1. krok: ťuk na dlaždicu
  await hlavickaDlazdice(page, 'omietka').click()
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, 'stavba-praca')).dlazdice).toEqual(['omietka'])
  // 2. krok: odobrať Chodbu v páse miestností → Vrátiť z oznamu = krok späť
  const pas = page.locator('[data-rz="pas-miestnosti"]')
  await pas.locator('[data-rz="upravit-miestnosti"]').click()
  await pas.locator('[data-miestnost="m7"] [data-rz="odobrat-miestnost"]').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText('Odobratá miestnosť: Chodba')
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await expect(lista(page).vratit).toHaveCount(0)
  await expect(pas.locator('[data-miestnost="m7"]')).toHaveCount(1)
  // Ctrl Z pokračuje starším krokom (dlaždica) – miestnosť ostane
  await page.locator('[data-rz="nadpis-kroku"]').focus()
  await page.keyboard.press('Control+z')
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, 'stavba-praca')).dlazdice).toEqual([])
  expect((await rozpocetZakazkyK7(id)).miestnosti.map((m) => m.kod)).toContain('m7')
  // Ctrl Shift Z (znova) vráti dlaždicu, ďalší znova odoberie Chodbu – krok späť z oznamu je v histórii
  await page.keyboard.press('Control+Shift+z')
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, 'stavba-praca')).dlazdice).toEqual(['omietka'])
  await page.keyboard.press('Control+Shift+z')
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazkyK7(id)).miestnosti.map((m) => m.kod)).not.toContain('m7')
  await page.keyboard.press('Control+z')
  await cakajNaUlozenie(page)

  // krok 2: odobratie, potom iná zmena (dĺžka) – oznam s Vrátiť zmizne (kolo k19 B6: Vrátiť patrí iba poslednému
  // kroku); Vrátiť zmenu vráti najprv dĺžku, potom miestnosť
  await otvorZakazku(page, id, 2)
  await riadokMiestnosti(page, 'm6').getByRole('button', { name: 'Odobrať WC' }).click()
  await expect.poll(() => kodyMiestnosti(page)).not.toContain('m6')
  await expect(oznamListy(page).getByRole('button', { name: 'Vrátiť' })).toHaveCount(1)
  const dlzka = poleMiestnosti(page, 'm1', 'dlzka')
  const povodnaDlzka = await dlzka.inputValue()
  await dlzka.fill('6')
  await dlzka.press('Tab')
  await cakajNaUlozenie(page)
  await expect(oznamListy(page).getByRole('button', { name: 'Vrátiť' })).toHaveCount(0)
  await vratitZmenu(page).click()
  await expect(dlzka).toHaveValue(povodnaDlzka)
  await expect.poll(() => kodyMiestnosti(page)).not.toContain('m6')
  await vratitZmenu(page).click()
  await expect.poll(() => kodyMiestnosti(page)).toContain('m6')
  await cakajNaUlozenie(page)
  const r = await rozpocetZakazkyK7(id)
  expect(r.miestnosti.some((m) => m.kod === 'm6')).toBe(true)
  await bezPretecenia(page)
})

// ---------------------------------------------------------------------------------------------------------------
// R5
// ---------------------------------------------------------------------------------------------------------------

test('R5: otvorený panel Agent nezakryje dlaždice, lištu ani Späť / Ďalej (konfigurátor, Výmery, Ponuka)', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} panel`, testInfo), SABLONY, ['klimatizacie'])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'klimatizacie')
  await start(page, 'obyvackaSpalna').click()
  await cakajNaUlozenie(page)
  await otvorAgenta(page)
  const projekt = testInfo.project.name

  if (projekt === 'mobil-390') {
    // pod 768 px modálny panel cez celé okno – bez zmeny
    await expect(panelAgenta(page)).toHaveAttribute('aria-modal', 'true')
    expect((await panelAgenta(page).boundingBox())?.width).toBe(390)
    return
  }
  const panel = (await panelAgenta(page).boundingBox())!.x
  if (projekt === 'desk-1440') {
    // od 1 280 px: bočný panel ostane, miesto pre panel uvoľní Skladanie (k15) – bez zmeny
    await expect(page.locator('[data-rz="bocny-panel"]')).toBeVisible()
    await expect(page.locator('[data-rz="miesto-agenta"]')).toBeVisible()
  } else {
    // 1 024 px: bočný panel sa kým je panel otvorený skryje, obsah aj lišta končia pred panelom
    await expect(page.locator('[data-rz="bocny-panel"]')).toBeHidden()
    expect(await pravy(page, '#obsah')).toBeLessThanOrEqual(panel)
  }
  const dlazdice = page.locator('[data-rz="dlazdica"]')
  for (let i = 0; i < (await dlazdice.count()); i++) {
    const b = (await dlazdice.nth(i).boundingBox())!
    expect(b.x + b.width, `dlaždica ${i}`).toBeLessThanOrEqual(panel)
  }
  for (const sel of ['[data-rz="spodna-lista"] [data-rz="stav-listy"]', '[data-rz="spodna-lista"] :is(a, button):has-text("Späť")', '[data-rz="spodna-lista"] :is(a, button):has-text("Ďalej")']) {
    await expect(page.locator(sel).first()).toBeInViewport()
    expect(await pravy(page, sel), sel).toBeLessThanOrEqual(panel)
  }
  await bezPretecenia(page)
  // zavretie panela vráti bočný panel (1 024 px)
  await page.keyboard.press('Escape')
  await expect(panelAgenta(page)).toHaveCount(0)
  if (projekt === 'lap-1024') await expect(page.locator('[data-rz="bocny-panel"]')).toBeVisible()

  // Výmery a Ponuka s otvoreným panelom
  for (const krok of [2, 4] as const) {
    await otvorZakazku(page, id, krok)
    await otvorAgenta(page)
    const x = (await panelAgenta(page).boundingBox())!.x
    if (projekt === 'lap-1024') expect(await pravy(page, '#obsah')).toBeLessThanOrEqual(x)
    if (krok === 2) {
      const dalej = '[data-rz="spodna-lista"] :is(a, button):has-text("Ďalej")'
      await expect(page.locator(dalej).first()).toBeInViewport()
      if (projekt === 'lap-1024') expect(await pravy(page, dalej)).toBeLessThanOrEqual(x)
    }
    await bezPretecenia(page)
    await page.keyboard.press('Escape')
  }
})
