import type { Page, TestInfo } from '@playwright/test'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, upracZakazky, zalozZakazku } from './priprava/k4'
import { nastavAiAplikacie, upracSkripty, zalozSkript } from './priprava/k10-agent'
import { rozpocetZakazky } from './priprava/plan'
import { expect, test } from './priprava/test'

/**
 * Agent s AI mimo Skladania (kolo k10, docs/AGENT.md §4 bod 3): voľný príkaz na kroku 1, ktorý nevyrieši skript firmy
 * ani pravidlo, ide na účel `agent` (`POST /api/ai/agent`, mock „priprav kúpeľňu“ v e2e/ai-mock.json) → návrh so
 * značkou AI a rozdielom → Prijať → „Uložiť ako skript – nabudúce bez AI“ → ten istý príkaz druhýkrát spustí skript
 * firmy bez AI. S AI vypnutou v Správe dá voľný príkaz pokojnú vetu a skript aj pravidlo fungujú. Desk 1 440 a mobil
 * 390; testy idú za sebou (vypínač AI je spoločný) a po sebe upracú zákazky a skripty.
 */

const ZAKLAD = 'K10 agent AI'
const SKRIPT = 'E2E agent AI'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB))
const SERVER = { timeout: 20_000 }
const KUPELNA = ['stavba-praca', 'baterie-sanita-obklad-dlazba-radiatory'] as const

test.describe.configure({ mode: 'serial' })

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
})

test.afterAll(async () => {
  await nastavAiAplikacie(true)
  await upracZakazky(ZAKLAD)
  await upracSkripty(SKRIPT)
})

const panel = (page: Page) => page.getByRole('dialog', { name: 'Agent' })
const pole = (page: Page) => panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' })
const vysledok = (page: Page) => panel(page).locator('[data-rz="cmd-stav"]')
const res = (page: Page) => vysledok(page).locator('[data-rz="cmd-res"]')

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

/** Zapnutie konfigurátorov kúpeľne v uloženej zákazke. */
async function kupelna(id: string): Promise<boolean[]> {
  const moduly = (await rozpocetZakazky(id)).moduly
  return KUPELNA.map((kod) => moduly.find((m) => m.kod === kod)?.zapnuty ?? false)
}

const text = (testInfo: Pick<TestInfo, 'project'>) => `priprav kúpeľňu ${testInfo.project.name}`

test('krok 1: voľný príkaz → návrh AI s rozdielom → Prijať → Uložiť ako skript → ten istý príkaz druhýkrát bez AI', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorPanel(page)
  // konfigurátory kúpeľne najprv vypnúť pravidlom (bez AI) – prázdna zákazka ich má zapnuté
  await prikaz(page, 'vypni stavba práca a batérie')
  await expect(res(page)).toContainText('Vypnuté:', SERVER)
  await expect(res(page)).toContainText('bez AI')
  await cakajNaUlozenie(page)
  expect(await kupelna(id)).toEqual([false, false])

  // voľný príkaz → AI (účel agent) → návrh so značkou AI a rozdielom
  await prikaz(page, text(testInfo))
  await expect(res(page)).toContainText(obsahuje('zapnuté konfigurátory'), SERVER)
  await expect(res(page).getByText('AI', { exact: true })).toBeVisible()
  await expect(res(page)).toContainText('Zapínam konfigurátory pre kúpeľňu')
  // návrh zákazku ešte nemení
  expect(await kupelna(id)).toEqual([false, false])
  await res(page).getByRole('button', { name: 'Prijať' }).click()
  await expect(res(page)).toContainText('Prijaté')
  await cakajNaUlozenie(page)
  expect(await kupelna(id)).toEqual([true, true])

  // „Uložiť ako skript – nabudúce bez AI“ (názov z príkazu, príkaz = fráza)
  const ulozit = panel(page).locator('[data-rz="ulozit-ako-skript"]')
  await expect(ulozit.getByLabel('Názov skriptu')).toHaveValue(`Priprav kúpeľňu ${testInfo.project.name}`)
  await ulozit.getByLabel('Názov skriptu').fill(`${SKRIPT} kúpeľňa ${testInfo.project.name}`)
  await ulozit.getByRole('button', { name: 'Uložiť ako skript – nabudúce bez AI' }).click()
  await expect(panel(page).locator('[data-rz="ulozene-ako-skript"]')).toContainText(`Nabudúce „${text(testInfo)}“ spustí skript bez AI.`, SERVER)

  // Vrátiť → konfigurátory znova vypnuté
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await cakajNaUlozenie(page)
  expect(await kupelna(id)).toEqual([false, false])

  // ten istý príkaz – teraz skript firmy, bez AI
  await prikaz(page, text(testInfo))
  await expect(res(page)).toContainText('Zapnuté:', SERVER)
  await expect(res(page)).toContainText('bez AI')
  await expect(res(page).getByText('AI', { exact: true })).toHaveCount(0)
  await cakajNaUlozenie(page)
  expect(await kupelna(id)).toEqual([true, true])
})

test('AI vypnutá v Správe: voľný príkaz dá pokojnú vetu, skript firmy a pravidlo fungujú', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  const skript = `${SKRIPT} svietidlá ${testInfo.project.name}`
  await zalozSkript({ nazov: skript, kroky: [{ druh: 'prirazka', modul: 'svietidla', prirazka: '0.31' }] })
  await nastavAiAplikacie(false)
  try {
    await otvorZakazku(page, id)
    await otvorPanel(page)
    await prikaz(page, 'navrhni niečo pekné do obývačky')
    const neviem = vysledok(page).locator('[data-rz="agent-neviem"]')
    await expect(neviem).toContainText('Toto zatiaľ neviem.', SERVER)
    await expect(neviem).toContainText('AI je v Správe vypnutá. Skripty firmy, pravidlá bez AI aj výpočty fungujú ďalej.')
    // skript firmy bez AI
    await prikaz(page, skript)
    await expect(res(page)).toContainText(obsahuje('Prirážka Svietidlá: 50 % → 31 %'), SERVER)
    await expect(res(page)).toContainText('bez AI')
    await cakajNaUlozenie(page)
    expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'svietidla')?.prirazka).toBe('0.31')
    // pravidlo bez AI
    await prikaz(page, 'vypni podlahy')
    await expect(res(page)).toContainText('Vypnuté: Podlaha.')
    await cakajNaUlozenie(page)
    expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'podlaha')?.zapnuty).toBe(false)
  } finally {
    await nastavAiAplikacie(true)
  }
})
