import type { Page } from '@playwright/test'
import { odosliPoslednuVerziu } from './priprava/databaza'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, prihlasenyAko, upracZakazky, zalozZakazku } from './priprava/k4'
import { upracSkripty, zalozSkript } from './priprava/k10-agent-zaklad'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami, type MiestnostE2e } from './priprava/k7'
import { lista, otvorDynamicky } from './priprava/k7-skladanie'
import { KOD_09, stavModulu } from './priprava/k17-agent'
import { expect, test } from './priprava/test'

/**
 * Zákazka kola k21, balík B3 (docs/KOLO-K21.md §4 – nálezy tretieho prechodu očami):
 * - B11 – ručná miestnosť „Pracovňa“ (bez druhu): štart 17 podľa druhu ju vynechá a karta, oznam aj panel Agent to
 *   povedia; druh jej nič nedá;
 * - B13 – 09 obklad z plôch 01 → „zmeň obklad na mozaiku“: veta šípkou, povie, ktorá práca v Stavbe – práca ostáva,
 *   a súvislosť „Obklad má montáž“ ostane;
 * - C2 – príklad karty z plôch práce menuje iba miestnosť s plochou zdroja; každý príklad v 05, 09, 10 a 17 po
 *   ťuknutí niečo urobí;
 * - C5, C6 – Čitateľ v odoslanej verzii: vety bez „vytvorte novú verziu“, názov skriptu „Skript mení zákazku …“.
 * Zákazky a skript zakladá test priamo v databáze a po sebe ich uprace. Desk 1 440 a mobil 390.
 */

const ZAKLAD = 'K21 B3'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`))
const KOD_17 = 'klimatizacie'
const skript = (projekt: string) => `${ZAKLAD} skript ${projekt}`

test.describe.configure({ mode: 'serial' })

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
})

test.afterAll(async ({}, testInfo) => {
  await upracZakazky(ZAKLAD)
  await upracSkripty(skript(testInfo.project.name))
})

const panel = (page: Page) => page.getByRole('dialog', { name: 'Agent' })
const pole = (page: Page) => panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' })
const res = (page: Page) => panel(page).locator('[data-rz="cmd-stav"] [data-rz="cmd-res"]')
const neviem = (page: Page) => panel(page).locator('[data-rz="agent-neviem"]')
const priklady = (page: Page) => panel(page).locator('[data-rz="agent-priklady"]').getByRole('button')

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

/** Miestnosti ukážky so značkami šablón firmy (Spálňa so značkou spálne – kolo k17) a ručná „Pracovňa“ bez druhu. */
const SPALNA = MIESTNOSTI_UKAZKY.map((m) => (m.nazov === 'Spálňa' ? { ...m, znacky: [...m.znacky, 'spalna'] } : m))
const PRACOVNA: MiestnostE2e = { nazov: 'Pracovňa', dlzka: '3.2', sirka: '2.8', vyska: null, dvere: 1, okna: 1, znacky: [] }
const VETA_PRACOVNE = 'Pracovňa nemá druh miestnosti – štart ju vynecháva, pridajte ju ťuknutím'

// ---------------------------------------------------------------------------------------------------------------
// B11
// ---------------------------------------------------------------------------------------------------------------

test('B11: 17 „Do každej izby“ s ručnou Pracovňou – karta, oznam aj panel povedia, že ju vynecháva; Pracovňa nič nedostane', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} B11`, testInfo), [...SPALNA, PRACOVNA], [KOD_17])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_17)

  const karta = page.locator('[data-rz="rychly-start"][data-start="izby"]')
  await expect(karta.locator('[data-rz="start-nepridane"]')).toHaveText(obsahuje(VETA_PRACOVNE))
  // jedna do obývačky – výber „prvá so značkou“ ručnú miestnosť nemá čím nahradiť
  await expect(page.locator('[data-rz="rychly-start"][data-start="obyvacka"] [data-rz="start-nepridane"]')).toHaveCount(0)
  await karta.click()
  await expect(lista(page).oznam).toContainText(obsahuje(`Nastavené: Do každej izby. ${VETA_PRACOVNE}.`))
  await cakajNaUlozenie(page)
  const s = await stavModulu(id, KOD_17)
  const kusy = s.konfig?.dlazdice.klima?.vyskyty.flatMap((v) => Object.keys(v.rozmiestnenie?.miestnosti ?? {})) ?? []
  expect(kusy.length).toBeGreaterThan(0)
  expect(kusy).not.toContain('m8')
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_17)).dlazdice).toEqual([])

  // panel Agent: názov štartu – „Obývačka a spálňa“ ide do konkrétnych miestností, ručnú Pracovňu nespomína (kolo k22 B1)
  await otvorPanel(page)
  await prikaz(page, 'obývačka a spálňa')
  await expect(res(page)).toContainText('Pridané: Klimatizácia')
  await expect(res(page)).not.toContainText(VETA_PRACOVNE)
  await cakajNaUlozenie(page)
})

// ---------------------------------------------------------------------------------------------------------------
// B13, C2
// ---------------------------------------------------------------------------------------------------------------

/** Zákazka s 01 (štart „Kúpeľňa“: dlažba Kúpeľňa a WC, obklad Kúpeľňa) a 04 (kompletná); 05, 09, 10, 17 prázdne. */
async function zakazkaSoZdrojmi(nazov: string): Promise<string> {
  const id = await zalozZakazkuSMiestnostami(nazov, SPALNA, ['stavba-praca', 'elektroinstalacia', 'podlaha', KOD_09, 'svietidla', KOD_17])
  await nastavVolbyModulu(id, 'stavba-praca', 'kupelna')
  await nastavVolbyModulu(id, 'elektroinstalacia', 'kompletna')
  return id
}

test('B13: 09 obklad z plôch 01 → „zmeň obklad na mozaiku“ – šípka, práca v Stavbe – práca ostáva, „Obklad má montáž“ ostane', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const id = await zakazkaSoZdrojmi(nazovZakazky(`${ZAKLAD} B13`, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_09)
  await otvorPanel(page)
  await prikaz(page, 'dlažba a obklad podľa stavby')
  await expect(res(page)).toContainText('Pridané')
  await cakajNaUlozenie(page)
  const montaz = panel(page).locator('li[data-pravidlo="obklad-montaz"]')
  await expect(montaz).toHaveAttribute('data-ok', 'true')
  await expect(montaz).toContainText('Obklad má montáž')

  await prikaz(page, 'zmeň obklad na mozaiku')
  await expect(res(page)).toContainText(obsahuje('Kúpeľňa: Obklad 60 × 120 → Mozaika 30 × 30.'))
  await expect(res(page)).toContainText(/V Stavbe – práca ostáva „Montáž obkladu .+“ – ak sa má zmeniť aj práca, zmeňte ju tam\./)
  await cakajNaUlozenie(page)
  const obklad = (await stavModulu(id, KOD_09)).konfig?.dlazdice.obklad?.vyskyty ?? []
  expect(obklad.map((v) => v.parametre.vyrobok)).toEqual(['mozaika'])
  // kontrola súvislosti sa po zmene na mozaiku nevypne (spúšťa ju plocha obkladu v 01, nie slovo „obklad“)
  await expect(montaz).toHaveAttribute('data-ok', 'true')
  await expect(montaz).toContainText('Obklad má montáž')
})

test('C2: 09 – príklad karty z plôch menuje miestnosť s plochou v 01 a pridá; každý príklad v 05, 09, 10 a 17 niečo urobí', async ({ page }, testInfo) => {
  test.setTimeout(420_000)
  const id = await zakazkaSoZdrojmi(nazovZakazky(`${ZAKLAD} C2`, testInfo))
  const otvor = async (kod: string) => {
    await otvorZakazku(page, id)
    await otvorDynamicky(page, undefined, kod)
    await otvorPanel(page)
  }

  // 09: dlažba sa v 01 kladie v Kúpeľni a WC – príklad nie „… do miestnosti Obývačka“
  await otvor(KOD_09)
  const texty09 = await priklady(page).allInnerTexts()
  const karta = texty09.find((t) => /^pridaj .+ do miestnosti /.test(t))
  expect(karta, texty09.join(' | ')).toMatch(/^pridaj .+ do miestnosti (Kúpeľňa|WC)$/)

  for (const kod of ['podlaha', KOD_09, 'svietidla', KOD_17]) {
    await otvor(kod)
    const texty = await priklady(page).allInnerTexts()
    expect(texty.length, kod).toBeGreaterThan(0)
    for (const text of texty) {
      // ukážkový príkaz prázdneho konfigurátora ide do AI – v E2E je to mock, nie pravidlo (overuje ho k10)
      if (text === 'pridaj položku Doprava') continue
      await otvor(kod)
      await prikaz(page, text)
      if (text === 'ponuka') {
        await expect(page).toHaveURL(/\/ponuka$/)
        continue
      }
      const vysledok = panel(page).locator('[data-rz="cmd-res"], [data-rz="agent-neviem"]').first()
      await expect(vysledok, `${kod}: ${text}`).toBeVisible()
      await expect(neviem(page), `${kod}: ${text}`).toHaveCount(0)
      await expect(res(page), `${kod}: ${text}`).not.toContainText(/nie je voľná plocha|nemá voľnú plochu|Nič sa nezmenilo|Nenašiel som/)
      // stav späť pre ďalší príklad: Vrátiť / Zamietnuť
      const vratit = res(page).getByRole('button', { name: 'Vrátiť' })
      const zamietnut = res(page).getByRole('button', { name: 'Zamietnuť' })
      await expect(vratit.or(zamietnut).first(), `${kod}: ${text} – zmena s Vrátiť alebo návrh`).toBeVisible()
      if (await vratit.count()) {
        await vratit.first().click()
        await expect(res(page)).toContainText('Vrátené')
      } else await zamietnut.first().click()
      await cakajNaUlozenie(page)
    }
  }
})

// ---------------------------------------------------------------------------------------------------------------
// C5, C6 – Čitateľ
// ---------------------------------------------------------------------------------------------------------------

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('C5 + C6: odoslaná verzia – vety bez „novej verzie“; názov skriptu „Skript mení zákazku …“', async ({ page }, testInfo) => {
    test.setTimeout(150_000)
    await upracSkripty(skript(testInfo.project.name))
    await zalozSkript(skript(testInfo.project.name), [{ druh: 'konfiguratory', kody: ['stavba-praca'] }], { popis: 'Byt.' })
    const id = await zalozZakazku(nazovZakazky(`${ZAKLAD} C5`, testInfo), { vzor: true })
    await odosliPoslednuVerziu(id)

    await otvorZakazku(page, id, 3)
    await expect(page.locator('[data-rz="ukladanie"]:visible')).toHaveText('Táto verzia je odoslaná. Máte prístup iba na čítanie.')
    await otvorZakazku(page, id, 2)
    await expect(page.locator('[data-rz="iba-na-citanie"]')).toHaveText('Táto verzia je odoslaná. Máte prístup iba na čítanie – výmery nemôžete meniť.')
    await otvorZakazku(page, id, 1)
    await expect(page.locator('[data-rz="iba-na-citanie"]')).toHaveText('Táto verzia je odoslaná. Máte prístup iba na čítanie – výber konfigurátorov nemôžete meniť.')
    await expect(page.locator('main')).not.toContainText('novej verzii')

    await otvorZakazku(page, id, 3)
    await otvorPanel(page)
    await expect(panel(page).locator('[data-rz="agent-poznamka"]')).toHaveText('Máte prístup len na čítanie – agent vám otvorí obrazovku alebo nájde zákazku, zákazku nemení.')
    await prikaz(page, 'pridaj nivelizáciu')
    await expect(panel(page)).not.toContainText('novú verziu')

    // C6: skript firmy existuje, Čitateľ ho iba nesmie spustiť
    for (const t of [skript(testInfo.project.name), `spusti skript ${skript(testInfo.project.name)}`]) {
      await prikaz(page, t)
      await expect(res(page)).toHaveText(/Skript mení zákazku – máte prístup len na čítanie\./)
      await expect(neviem(page)).toHaveCount(0)
    }
    // iný text ostáva „Toto zatiaľ neviem.“ s vetou o prístupe
    await prikaz(page, 'qwerty zxcv')
    await expect(neviem(page)).toContainText('Toto zatiaľ neviem.')
    await expect(neviem(page)).toContainText('Zákazku nemením – máte prístup len na čítanie.')
  })
})
