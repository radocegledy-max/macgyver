import type { Page } from '@playwright/test'
import { usd } from '../lib/kalkulacia/format.ts'
import { odosliPoslednuVerziu } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, prihlasenyAko, upracZakazky } from './priprava/k4'
import { MIESTNOSTI_UKAZKY, zalozZakazkuSMiestnostami } from './priprava/k7'
import { dlazdica, otvorDynamicky } from './priprava/k7-skladanie'
import { nakladAiTentoMesiac } from './priprava/k11'
import { rozpocetZakazky } from './priprava/plan'
import { expect, test } from './priprava/test'

/**
 * Práce z voľného textu v dynamickom konfigurátore (kolo k11, docs/AGENT.md §10): v Skladaní 01 príkaz vetou → AI
 * (mock e2e/ai-mock.json, nástroj navrhni_prace) navrhne práce ľudskou rečou so sumami z enginu → Prijať → práce sú
 * v konfigurátore ako naklikané → jedno Vrátiť. Agent vo Výmerach: nová miestnosť a práca v nej v jednom návrhu.
 * Pravidlo bez AI „pridaj <práca>“ (aj čipy pri nejasnosti a príklad pod poľom), Čitateľ a odoslaná verzia nič
 * nezmenia, Správa → Agent → AI a kredit povie, čo AI tento mesiac stála. Desk 1 440 a mobil 390; testy idú za sebou
 * a po sebe upracú zákazky.
 */

const ZAKLAD = 'K11 agent práce'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB))
const SERVER = { timeout: 20_000 }
/** zákazka s tromi miestnosťami ukážky (Obývačka m1, Spálňa m2, Kúpeľňa m3) a zapnutým 01 bez volieb */
const MIESTNOSTI = MIESTNOSTI_UKAZKY.filter((m) => ['Obývačka', 'Spálňa', 'Kúpeľňa'].includes(m.nazov))

test.describe.configure({ mode: 'serial' })

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
})

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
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

/** Voľby modulu 01 v uloženej zákazke (null = bez volieb). */
async function volby01(id: string) {
  return (await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'stavba-praca')?.konfig ?? null
}
const vyskyty = (k: Awaited<ReturnType<typeof volby01>>, dl: string) => (k?.dlazdice[dl]?.zapnuta ? k.dlazdice[dl].vyskyty : [])

/** Žiadne vodorovné pretečenie stránky ani panela (390 px). */
async function bezPretecenia(page: Page): Promise<void> {
  const sirka = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(sirka).toBeLessThanOrEqual(0)
  const p = await panel(page).evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(p).toBeLessThanOrEqual(0)
}

test('Skladanie 01: príkaz vetou → návrh prác ľudskou rečou (AI) → Prijať → práce v konfigurátore → Vrátiť', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI)
  await otvorZakazku(page, id)
  await otvorDynamicky(page)
  await otvorPanel(page)
  await prikaz(page, 'vymaľuj obývačku a spálňu na bielo, v kúpeľni obklad a dlažba')

  // návrh: práce ľudskou rečou (žiadne kódy), sumy z enginu, značka AI, veta modelu pod zoznamom
  const prace = res(page).locator('[data-rz="prace-navrhu"]')
  await expect(prace).toBeVisible(SERVER)
  await expect(prace.locator('li')).toHaveText([obsahuje('Dlažba – Kúpeľňa · 60 × 60'), obsahuje('Obklad stien – Kúpeľňa · 120 × 60, po strop'), obsahuje('Maľba – Obývačka, Spálňa · biela')])
  await expect(res(page).getByText('AI', { exact: true })).toBeVisible()
  await expect(res(page)).toContainText('predaj')
  await expect(res(page)).toContainText(obsahuje('0,00 € →'))
  await expect(res(page)).toContainText('Formát obkladu (120 × 60, po strop) a dlažby (60 × 60) ostal predvolený')
  await expect(res(page)).not.toContainText(/f60x60|malba|dlazba|navrhni_/)
  if (testInfo.project.name === 'mobil-390') await bezPretecenia(page)
  // návrh zákazku ešte nemení
  expect(await volby01(id)).toBeNull()

  await res(page).getByRole('button', { name: 'Prijať' }).click()
  await expect(res(page)).toContainText('Prijaté')
  await cakajNaUlozenie(page)
  const k = await volby01(id)
  expect(vyskyty(k, 'malba')).toMatchObject([{ miestnosti: ['m1', 'm2'], parametre: { farba: 'biela', co: 'oboje' } }])
  expect(vyskyty(k, 'obklad')).toMatchObject([{ miestnosti: ['m3'], parametre: { format: 'f120x60', vyska: 'strop' } }])
  expect(vyskyty(k, 'dlazba')).toMatchObject([{ miestnosti: ['m3'], parametre: { format: 'f60x60', klad: 'rovno' } }])
  expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'stavba-praca')!.polozky.filter((p) => p.konfigKluc !== null).length).toBeGreaterThan(4)
  // konkrétne miestnosti sa do skriptu nedajú preniesť bez straty → bez „Uložiť ako skript“
  await expect(panel(page).locator('[data-rz="ulozit-ako-skript"]')).toHaveCount(0)

  // práce sú v konfigurátore ako naklikané (konfigurátor ukáže prvú pridanú prácu v jej kroku)
  await page.keyboard.press('Escape')
  await expect(panel(page)).toHaveCount(0)
  await expect(dlazdica(page, 'dlazba')).toHaveAttribute('data-zapnuta', 'true', SERVER)
  await expect(dlazdica(page, 'dlazba').locator('[data-rz="vyskyt"]')).toHaveCount(1)

  // jedno Vrátiť vráti celý návrh
  await otvorPanel(page)
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené – zákazka je ako predtým.')
  await cakajNaUlozenie(page)
  const po = await volby01(id)
  expect([vyskyty(po, 'malba'), vyskyty(po, 'obklad'), vyskyty(po, 'dlazba')]).toEqual([[], [], []])
})

test('agent vo Výmerach: nová miestnosť s rozmermi a práca v nej v jednom návrhu', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI)
  await otvorZakazku(page, id, 2)
  await otvorPanel(page)
  await prikaz(page, 'pribudne druhá kúpeľňa 2 × 2,5 m, daj do nej dlažbu')
  const prace = res(page).locator('[data-rz="prace-navrhu"]')
  await expect(prace.locator('li')).toHaveText([obsahuje('Nová miestnosť: Kúpeľňa 2 (2 × 2,5 m)'), obsahuje('Dlažba – Kúpeľňa 2 · 60 × 60')], SERVER)
  await expect(res(page)).toContainText('miestnosti')
  await res(page).getByRole('button', { name: 'Prijať' }).click()
  await expect(res(page)).toContainText('Prijaté')
  await cakajNaUlozenie(page)
  const r = await rozpocetZakazky(id)
  const nova = r.miestnosti.find((m) => m.nazov === 'Kúpeľňa 2')
  expect(nova).toMatchObject({ dlzka: '2', sirka: '2.5', znacky: expect.arrayContaining(['mokra', 'kupelna']) })
  expect(vyskyty(r.moduly.find((m) => m.kod === 'stavba-praca')!.konfig, 'dlazba')).toMatchObject([{ miestnosti: [nova!.kod] }])
  // nová miestnosť je aj vo Výmerach (rovnaký stav)
  await page.keyboard.press('Escape')
  await expect(page.getByText('Kúpeľňa 2').first()).toBeVisible()
  await otvorPanel(page)
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).miestnosti.map((m) => m.nazov)).toEqual(['Obývačka', 'Spálňa', 'Kúpeľňa'])
})

test('neexistujúca voľba aj miestnosť: nič sa nevymyslí a veta povie, čo je na výber', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI)
  await otvorZakazku(page, id)
  await otvorDynamicky(page)
  await otvorPanel(page)
  await prikaz(page, 'v kúpeľni daj dlažbu 100 × 100 a vymaľuj terasu na bielo')
  await expect(res(page)).toContainText(obsahuje('Formát dlažby 100 × 100 v konfigurátore nie je – na výber je 30 × 30'), SERVER)
  await expect(res(page)).toContainText('Terasa v zákazke nie je')
  await expect(res(page).getByRole('button', { name: 'Prijať' })).toHaveCount(0)
  expect(await volby01(id)).toBeNull()
})

test('pridaj <práca> bez AI: zapne dlaždicu ako klik, jedno Vrátiť; nejasná → čipy; už zapnutá → pokojná veta; príklad pod poľom', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI)
  await otvorZakazku(page, id)
  await otvorDynamicky(page)
  await otvorPanel(page)
  // príklad pod poľom: skutočná dlaždica otvoreného kroku (Búranie) – klik ju zapne
  const priklady = panel(page).locator('[data-rz="agent-priklady"] button')
  await expect(priklady.filter({ hasText: /^pridaj / })).toHaveText(['pridaj priečky'])

  await prikaz(page, 'pridaj nivelizáciu')
  await expect(res(page)).toContainText('Pridaná práca: Nivelizácia (Murovanie a omietky).')
  await expect(res(page)).toContainText('Predvolené voľby ostali: Hrúbka – do 3 mm. Zmeníte ich pri práci v konfigurátore.')
  await expect(res(page)).toContainText('bez AI')
  await expect(res(page).getByText('AI', { exact: true })).toHaveCount(0)
  await cakajNaUlozenie(page)
  // ako klik: prvý výskyt s predvolenými miestnosťami (všetky) a voľbou
  expect(vyskyty(await volby01(id), 'nivelizacia')).toMatchObject([{ miestnosti: ['m1', 'm2', 'm3'], parametre: { hr: 'h3' } }])
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await cakajNaUlozenie(page)
  expect(vyskyty(await volby01(id), 'nivelizacia')).toEqual([])

  // nejasné: „zárubňu“ = Oceľové zárubne aj Vchodové dvere so zárubňou → čipy, nič sa nezapne samo
  await prikaz(page, 'pridaj zárubňu')
  const otazka = vysledok(page).locator('[data-rz="cmd-res"]')
  await expect(otazka).toContainText('Ktorú prácu myslíte pri „zárubňu“?')
  await expect(otazka.getByRole('button')).toHaveText([/^Vchodové dvere so zárubňou/, /^Oceľové zárubne/])
  expect(await volby01(id)).toBeNull()
  await otazka.getByRole('button', { name: /^Oceľové zárubne/ }).click()
  await expect(res(page)).toContainText('Pridaná práca: Oceľové zárubne (Búranie).')
  await cakajNaUlozenie(page)
  expect(vyskyty(await volby01(id), 'zarubne')).toHaveLength(1)
  // už zapnutá → pokojná veta, nič sa nemení
  await prikaz(page, 'pridaj oceľové zárubne')
  await expect(res(page)).toContainText('Už je v zákazke: Oceľové zárubne (Búranie).')
  await expect(res(page).getByRole('button', { name: 'Vrátiť' })).toHaveCount(0)
  // klik na príklad pod poľom
  await pole(page).fill('')
  await priklady.filter({ hasText: /^pridaj / }).click()
  await expect(res(page)).toContainText('Pridaná práca: Priečky (Búranie).')
  await cakajNaUlozenie(page)
  expect(vyskyty(await volby01(id), 'priecky')).toHaveLength(1)
  if (testInfo.project.name === 'mobil-390') await bezPretecenia(page)
})

test('pridaj dlažbu: sedí na prácu aj na konfigurátor → otázka čipmi, nič sa nehádá', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI)
  await otvorZakazku(page, id)
  await otvorDynamicky(page)
  await otvorPanel(page)
  // príklad, na ktorý by sa panel musel spýtať („zapni podlahy“ = práca Plávajúca podlaha aj konfigurátor Podlaha), pod poľom nie je
  const priklady = panel(page).locator('[data-rz="agent-priklady"] button')
  await expect(priklady.filter({ hasText: /^pridaj / })).toHaveCount(1)
  await expect(priklady.filter({ hasText: 'zapni podlahy' })).toHaveCount(0)

  await prikaz(page, 'pridaj dlažbu')
  await expect(res(page)).toContainText('Myslíte pri „dlažbu“ prácu v tomto konfigurátore, alebo konfigurátor?')
  await expect(res(page).getByRole('button')).toHaveText([/^Práca: Dlažba/, /^Konfigurátor: Batérie \/ sanita \/ obklad \/ dlažba \/ radiátory/])
  await expect(res(page)).toContainText('bez AI')
  // otázka nič nemení
  expect(await volby01(id)).toBeNull()
  await res(page).getByRole('button', { name: /^Práca: Dlažba/ }).click()
  await expect(res(page)).toContainText('Pridaná práca: Dlažba (Podlahy).')
  await cakajNaUlozenie(page)
  expect(vyskyty(await volby01(id), 'dlazba')).toHaveLength(1)
  expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'baterie-sanita-obklad-dlazba-radiatory')?.zapnuty).toBe(false)

  // druhý čip zapne konfigurátor; práca ostane, ako bola
  await prikaz(page, 'pridaj dlažbu')
  await res(page).getByRole('button', { name: /^Konfigurátor: Batérie/ }).click()
  await expect(res(page)).toContainText('Zapnuté: Batérie / sanita / obklad / dlažba / radiátory.')
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'baterie-sanita-obklad-dlazba-radiatory')?.zapnuty).toBe(true)
  expect(vyskyty(await volby01(id), 'dlazba')).toHaveLength(1)
  if (testInfo.project.name === 'mobil-390') await bezPretecenia(page)
})

test('odoslaná verzia: pridaj <práca> ani voľný príkaz nič nezmenia', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI)
  await odosliPoslednuVerziu(id)
  await otvorZakazku(page, id)
  await otvorDynamicky(page)
  await otvorPanel(page)
  await expect(panel(page).locator('[data-rz="agent-priklady"] button').filter({ hasText: /^pridaj / })).toHaveCount(0)
  await prikaz(page, 'pridaj nivelizáciu')
  await expect(vysledok(page)).toContainText('Verzia je odoslaná – túto zmenu nespravím. Vytvorte novú verziu.')
  await prikaz(page, 'vymaľuj obývačku a spálňu na bielo, v kúpeľni obklad a dlažba')
  await expect(vysledok(page)).toContainText('Verzia je odoslaná – túto zmenu nespravím.')
  await expect(vysledok(page).getByRole('button', { name: 'Prijať' })).toHaveCount(0)
  expect(await volby01(id)).toBeNull()
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('pridaj <práca> ani voľný príkaz nič nezmenia; príklad „pridaj …“ nedostane', async ({ page }, testInfo) => {
    const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI)
    await otvorZakazku(page, id)
    await otvorDynamicky(page)
    await otvorPanel(page)
    await expect(panel(page).locator('[data-rz="agent-priklady"] button').filter({ hasText: /^pridaj / })).toHaveCount(0)
    await prikaz(page, 'pridaj nivelizáciu')
    await expect(vysledok(page)).toContainText('Zákazku nemením – máte prístup len na čítanie.')
    await prikaz(page, 'vymaľuj obývačku a spálňu na bielo, v kúpeľni obklad a dlažba')
    await expect(vysledok(page)).toContainText('Zákazku nemením – máte prístup len na čítanie.')
    expect(await volby01(id)).toBeNull()
  })
})

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('Správa → Agent → AI a kredit: pod úlohami mesiaca veta, čo AI tento mesiac stála (súčet spotreby)', async ({ page }) => {
    await otvorStranku(page, '/sprava/agent?zalozka=ai')
    await pockajNaHydrataciu(page)
    const naklad = await nakladAiTentoMesiac()
    // kolo k22: za čo – rozpis podľa účelu so súčtom („… stála 0,27 USD: sprievodca novej zákazky 0,20 USD, …“)
    const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const veta = Number(naklad) === 0 ? /^AI tento mesiac nestála nič\.$/ : new RegExp(`^${esc(`AI tento mesiac stála ${usd(naklad)}`)}: .+\\s\\d[\\d,]*\\sUSD\\.$`)
    const blok = page.locator('[data-rz="statistika-agenta"]')
    await expect(blok.locator('p').first()).toContainText('Tento mesiac')
    await expect(blok.locator('[data-rz="naklad-ai"]')).toHaveText(veta)
    // mock AI v predošlých testoch niečo stál – suma nie je nula
    expect(Number(naklad)).toBeGreaterThan(0)
  })
})
