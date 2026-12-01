import type { Page } from '@playwright/test'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, upracZakazky } from './priprava/k4'
import { bezPretecenia } from './priprava/k4-kroky12'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami, type MiestnostE2e } from './priprava/k7'
import { otvorDynamicky } from './priprava/k7-skladanie'
import { stavModulu } from './priprava/k17-agent'
import { expect, test } from './priprava/test'

/**
 * Kolo k24, fáza C – šev balíkov B1 – B4 (docs/KOLO-K24.md §5):
 * - a-A1 × panel Agent – štart frázou, ktorý dal veci iba do prvej Kúpeľne a WC, ponúkne vo výsledku ten istý čin
 *   „Pridať to isté aj do miestností Kúpeľňa 2 a WC 2“ ako oznam a Kontrola (jedna zmena s Vrátiť);
 * - šev 8 – 05 Podlaha v dome: pás prepojenia pod 768 px s počtom miestností namiesto mien (pás o dva riadky nižší);
 *   pri 1 024 a 1 440 celá veta.
 * Zákazky zakladá test priamo v databáze a po sebe ich uprace.
 */

const ZAKLAD = 'K24 C'
const KOD_03 = 'zdravotechnika'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`))
const ako = (sablona: string, nazov: string): MiestnostE2e => ({ ...(MIESTNOSTI_UKAZKY.find((m) => m.nazov === sablona) as MiestnostE2e), nazov })
const vlastna = (nazov: string): MiestnostE2e => ({ nazov, dlzka: '2', sirka: '1.6', vyska: null, dvere: 1, okna: 0, znacky: [] })
const DOM: MiestnostE2e[] = [...MIESTNOSTI_UKAZKY, ako('Kúpeľňa', 'Kúpeľňa 2'), ako('WC', 'WC 2')]
const panel = (page: Page) => page.getByRole('dialog', { name: 'Agent' })
const jeMobil = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768

test.describe.configure({ mode: 'serial' })

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
})

test('a-A1 × panel Agent: štart frázou ponúkne „Pridať to isté aj do …“ – jedna zmena s Vrátiť', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
  test.setTimeout(120_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} panel`, testInfo), DOM, [KOD_03])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_03)
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  await expect(panel(page)).toBeVisible()
  const pole = panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' })
  await pole.fill('kompletná zdravotechnika bytu')
  await pole.press('Enter')
  const stav = panel(page).locator('[data-rz="cmd-stav"]')
  await expect(stav).toContainText(obsahuje('Kúpeľňa 2 a WC 2 nedostali nič – štart dáva veci iba do prvej miestnosti rovnakého druhu.'))
  const cin = stav.locator('[data-rz="cin-vysledku"]')
  await expect(cin).toHaveText('Pridať to isté aj do miestností Kúpeľňa 2 a WC 2')
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_03)).konfig?.dlazdice.umyvadlo?.vyskyty[0]?.rozmiestnenie?.miestnosti).toEqual({ m5: '1' })
  await cin.click()
  await expect(stav).toContainText(obsahuje('Pridané aj do miestností Kúpeľňa 2 a WC 2: WC závesné, Umývadlo, Sprchový kút a ďalšie 2.'))
  await expect(stav.locator('[data-rz="cin-vysledku"]')).toHaveCount(0)
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_03)).konfig?.dlazdice.umyvadlo?.vyskyty[0]?.rozmiestnenie?.miestnosti).toEqual({ m5: '1', m8: '1' })
  // Vrátiť vráti iba „Pridať to isté“ – štart ostane
  await stav.getByRole('button', { name: 'Vrátiť' }).click()
  await expect(stav).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_03)).konfig?.dlazdice.umyvadlo?.vyskyty[0]?.rozmiestnenie?.miestnosti).toEqual({ m5: '1' })
  await bezPretecenia(page)
})

test('šev 8: 05 Podlaha v dome – pod 768 px pás prepojenia s počtom miestností (nižší pás)', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const dom = [...DOM, vlastna('Technická miestnosť'), vlastna('Šatník')]
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} podlaha`, testInfo), dom, ['stavba-praca', 'podlaha'])
  await nastavVolbyModulu(id, 'stavba-praca', 'kompletna')
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'podlaha')
  const pas = page.locator('[data-rz="pas-prepojenia"]')
  const veta = pas.locator('[data-rz="veta-prepojenia"]')
  const kratko = pas.locator('[data-rz="veta-prepojenia-kratko"]')
  // celá veta ostáva v DOM (čítačka) – menuje miestnosti
  await expect(veta).toHaveText(/^V Stavbe – práca sa kladie plávajúca podlaha v miestnostiach Obývačka, Spálňa, .+ \([\d\s,]+m²\)\.$/)
  if (jeMobil(page)) {
    await expect(kratko).toBeVisible()
    await expect(kratko).toHaveText(/^V Stavbe – práca sa kladie plávajúca podlaha v \d+\smiestnostiach \([\d\s,]+m²\)\.$/)
    await expect(kratko).toHaveAttribute('aria-hidden', 'true')
    // pás má dva riadky vety a tlačidlo (s menami 6 miestností mal štyri) – prvá karta začína pri spodnej lište
    const vyska = (await pas.boundingBox())?.height ?? 0
    expect(vyska).toBeGreaterThan(0)
    expect(vyska).toBeLessThan(120)
  } else {
    await expect(kratko).toBeHidden()
    await expect(veta).toBeVisible()
  }
  await bezPretecenia(page)
})
