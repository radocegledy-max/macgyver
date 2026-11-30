import type { Page } from '@playwright/test'
import { zapniDlazdicu } from '../lib/konfigurator/dynamicky/akcie.ts'
import { nastavAiZakazky } from './priprava/databaza'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, prihlasenyAko, upracZakazky } from './priprava/k4'
import { otvorSkladanie, SANITA } from './priprava/k4-skladanie'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './priprava/k7'
import { dlazdica, hlavickaDlazdice, otvorDynamicky, riadokVyskytu, vyskyty as vyskytyNaObrazovke } from './priprava/k7-skladanie'
import { pocetNavrhovAi, pridajRucnuPolozku } from './priprava/k12'
import { rozpocetZakazky } from './priprava/plan'
import { expect, test } from './priprava/test'
import { modulyBezDefinicie } from './priprava/bez-definicie'

/**
 * Kontrola súvislostí v dynamickom konfigurátore ponúkne prácu, nie položku (kolo k12, docs/AGENT.md §11): v Skladaní
 * 01 „Obklad nemá silikón“ / „Dlažba nemá niveláciu“ → „Pridať prácu“ zapne dlaždicu Silikónovanie / Nivelizácia ako
 * klik (jedna dávka, jedno Vrátiť, veta vo výsledku panela, bez AI), riadok je splnený, ručná položka ani návrh AI
 * nevzniknú; pravidlo bez dlaždice má ďalej „Pridať položku“; Čitateľ tlačidlá nemá; konfigurátor bez definície sa
 * správa ako doteraz. B: poznámka pri vypnutej AI povie aj skripty firmy a pravidlá bez AI. Desk 1 440 a mobil 390;
 * testy po sebe upracú zákazky.
 */

const ZAKLAD = 'K12 súvislosti práce'
const SERVER = { timeout: 20_000 }
/** zákazka s tromi miestnosťami ukážky (Obývačka m1, Spálňa m2, Kúpeľňa m3) a zapnutým 01 bez volieb */
const MIESTNOSTI = MIESTNOSTI_UKAZKY.filter((m) => ['Obývačka', 'Spálňa', 'Kúpeľňa'].includes(m.nazov))

// tabuľkový konfigurátor (bez definície): po k17 má definíciu každý modul 01 – 18, tento súbor si ju zruší (docs/KOLO-K17.md K6)
modulyBezDefinicie([SANITA])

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
const riadok = (page: Page, pravidlo: string) => panel(page).locator(`li[data-pravidlo="${pravidlo}"]`)
const popisPrace = (page: Page, pravidlo: string) => riadok(page, pravidlo).locator('[data-rz="praca-suvislosti"]')

async function otvorPanel(page: Page): Promise<void> {
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  await expect(panel(page)).toBeVisible()
  // pod 768 px focus na nadpis panela – klávesnica telefónu nezakryje Kontrolu súvislostí (kolo k23 a-C2)
  await expect((page.viewportSize()?.width ?? 1440) < 768 ? panel(page).getByRole('heading', { name: 'Agent' }) : pole(page)).toBeFocused()
}

/** Voľby modulu 01 v uloženej zákazke (null = bez volieb). */
async function volby01(id: string) {
  return (await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'stavba-praca')?.konfig ?? null
}
const vyskyty = (k: Awaited<ReturnType<typeof volby01>>, dl: string) => (k?.dlazdice[dl]?.zapnuta ? k.dlazdice[dl].vyskyty : [])
const rucne = async (id: string, kod = 'stavba-praca') => (await rozpocetZakazky(id)).moduly.find((m) => m.kod === kod)!.polozky.filter((p) => p.konfigKluc === null)

/** Pravidlá, pre ktoré si panel vyžiadal zo servera návrh „Pridať položku“ (`POST /api/ai/asistent`). */
function sledujZiadostiNavrhov(page: Page): string[][] {
  const out: string[][] = []
  page.on('request', (r) => {
    if (r.method() !== 'POST' || !r.url().endsWith('/api/ai/asistent')) return
    const telo = r.postDataJSON() as { suvislosti?: unknown }
    if (Array.isArray(telo.suvislosti)) out.push(telo.suvislosti as string[])
    else if (telo.suvislosti === true) out.push(['všetky'])
  })
  return out
}

/** Žiadne vodorovné pretečenie stránky ani panela (390 px). */
async function bezPretecenia(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  expect(await panel(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
}

/** Zapne dlaždicu klikom na jej hlavičku (konfigurátor je na jej kroku). */
async function zapniNaObrazovke(page: Page, id: string): Promise<void> {
  await hlavickaDlazdice(page, id).click()
  await expect(hlavickaDlazdice(page, id)).toHaveAttribute('aria-pressed', 'true')
  await cakajNaUlozenie(page)
}

test('Obklad stien bez silikónu: „Pridať prácu“ zapne Silikónovanie ako klik, riadok je splnený, bez ručnej položky a návrhu AI → Vrátiť', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI)
  const ziadosti = sledujZiadostiNavrhov(page)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 5)
  await zapniNaObrazovke(page, 'obklad')
  await otvorPanel(page)

  const r = riadok(page, 'obklad-sparovanie')
  await expect(r).toContainText('Obklad nemá silikón')
  await expect(r).toHaveAttribute('data-ok', 'false')
  // pri riadku je vidno, ktorá práca to bude; tlačidlo je jedno – „Pridať prácu“
  await expect(popisPrace(page, 'obklad-sparovanie')).toHaveText('Práca: Silikónovanie (Obklady)')
  await expect(r.getByRole('button')).toHaveText(['Pridať prácu'])
  if (testInfo.project.name === 'mobil-390') await bezPretecenia(page)
  const navrhyPred = await pocetNavrhovAi(id)

  await r.getByRole('button', { name: 'Pridať prácu' }).click()
  // ako pravidlo „pridaj <práca>“: veta s Vrátiť vo výsledku panela, bez AI; kolo k23 (a-B3): veta povie, odkiaľ sa
  // práca ráta, pole ostane prázdne (nejde o napísaný príkaz)
  await expect(res(page)).toContainText('Pridaná práca: Silikónovanie – ráta sa z miestností, kde je obklad stien.')
  await expect(res(page)).toContainText('bez AI')
  await expect(res(page).getByText('AI', { exact: true })).toHaveCount(0)
  await expect(pole(page)).toHaveValue('')
  // riadok sa sám zmení na splnený; focus ostane pri ňom (tlačidlo zmizlo)
  await expect(r).toHaveAttribute('data-ok', 'true')
  await expect(r).toContainText('Obklad má špárovanie a silikón')
  await expect(popisPrace(page, 'obklad-sparovanie')).toHaveCount(0)
  await expect(r.getByRole('button')).toHaveCount(0)
  await expect(r).toBeFocused()
  await cakajNaUlozenie(page)
  // uložené: dlaždica Silikónovanie je zapnutá (ako klik), ručná položka ani návrh AI nevznikli
  expect(vyskyty(await volby01(id), 'silikon')).toHaveLength(1)
  expect(await rucne(id)).toEqual([])
  expect(await pocetNavrhovAi(id)).toBe(navrhyPred)
  await expect(dlazdica(page, 'silikon')).toHaveAttribute('data-zapnuta', 'true')

  // jedno Vrátiť vráti prácu; riadok znova ponúkne „Pridať prácu“
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené – zákazka je ako predtým.')
  await cakajNaUlozenie(page)
  expect(vyskyty(await volby01(id), 'silikon')).toEqual([])
  await expect(r).toHaveAttribute('data-ok', 'false')
  await expect(r.getByRole('button')).toHaveText(['Pridať prácu'])
  // server dostal žiadosť o návrh „Pridať položku“ iba pre pravidlá bez práce – pre obklad nikdy
  expect(ziadosti.flat()).not.toContain('obklad-sparovanie')
  expect(ziadosti.flat()).not.toContain('všetky')
  expect(await pocetNavrhovAi(id)).toBe(navrhyPred)
})

test('Dlažba bez nivelizácie: „Pridať prácu“ zapne Nivelizáciu, konfigurátor prejde na jej krok a rozbalí ju → Vrátiť', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 4)
  await zapniNaObrazovke(page, 'dlazba')
  await otvorPanel(page)

  const r = riadok(page, 'dlazba-nivelizacia')
  await expect(r).toContainText('Dlažba nemá niveláciu')
  await expect(popisPrace(page, 'dlazba-nivelizacia')).toHaveText('Práca: Nivelizácia (Murovanie a omietky)')
  await r.getByRole('button', { name: 'Pridať prácu' }).click()
  // kolo k23 (R6, a-B3): do miestností výskytu, ktorý súvislosť spustil (dlažba je iba v Kúpeľni), veta ich menuje
  await expect(res(page)).toContainText('Pridaná práca: Nivelizácia – Kúpeľňa.')
  await expect(res(page)).toContainText('Predvolené voľby ostali: Hrúbka – do 3 mm.')
  await expect(r).toHaveAttribute('data-ok', 'true')
  await expect(r).toContainText('Dlažba má niveláciu')
  // konfigurátor je na kroku práce s rozbaleným výskytom (ako po kliku na zloženú dlaždicu)
  await expect(page.locator('[data-rz="konfigurator"]')).toHaveAttribute('data-krok', '2')
  await expect(riadokVyskytu(vyskytyNaObrazovke(page, 'nivelizacia').first())).toHaveAttribute('aria-expanded', 'true')
  await cakajNaUlozenie(page)
  // kolo k23 (R6, a-B3): výskyt v miestnostiach dlažby (Kúpeľňa m3), nie predvolené miestnosti dlaždice (všetky)
  expect(vyskyty(await volby01(id), 'nivelizacia')).toMatchObject([{ miestnosti: ['m3'], parametre: { hr: 'h3' } }])
  expect(await rucne(id)).toEqual([])
  if (testInfo.project.name === 'mobil-390') await bezPretecenia(page)

  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await cakajNaUlozenie(page)
  expect(vyskyty(await volby01(id), 'nivelizacia')).toEqual([])
  await expect(r).toContainText('Dlažba nemá niveláciu')
})

test('Obklad bez prepínača Špárovanie: „nemá špárovanie a silikón“ → „Pridať prácu“ Silikónovanie → zvyšok „Pridať položku“ (súčasti sa nezapínajú)', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 5)
  await zapniNaObrazovke(page, 'obklad')
  const spar = page.locator('[data-rz="editor-vyskytu"] [data-rz="sucast"][data-sucast="spar"]').getByRole('switch', { name: 'Špárovanie' })
  await spar.click()
  await expect(spar).toHaveAttribute('aria-checked', 'false')
  await cakajNaUlozenie(page)
  await otvorPanel(page)

  const r = riadok(page, 'obklad-sparovanie')
  await expect(r).toContainText('Obklad nemá špárovanie a silikón')
  // práca je iba na silikón; Dlažba (súčasť „Špárovanie dlažby“) sa neponúkne
  await expect(popisPrace(page, 'obklad-sparovanie')).toHaveText('Práca: Silikónovanie (Obklady)')
  await r.getByRole('button', { name: 'Pridať prácu' }).click()
  await expect(res(page)).toContainText('Pridaná práca: Silikónovanie – ráta sa z miestností, kde je obklad stien.')
  await expect(r).toContainText('Obklad nemá špárovanie')
  await expect(r).not.toContainText('silikón')
  await expect(r.getByRole('button')).toHaveText(['Pridať položku'])
  await expect(popisPrace(page, 'obklad-sparovanie')).toHaveCount(0)
  await cakajNaUlozenie(page)
  expect(vyskyty(await volby01(id), 'silikon')).toHaveLength(1)
  expect(vyskyty(await volby01(id), 'dlazba')).toEqual([])
  if (testInfo.project.name === 'mobil-390') await bezPretecenia(page)
})

test('pravidlo bez dlaždice (polička v sprchovom kúte → hydroizolácia) má ďalej „Pridať položku“ a návrh zo servera', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI)
  const ziadosti = sledujZiadostiNavrhov(page)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 5)
  await zapniNaObrazovke(page, 'obklad')
  await zapniNaObrazovke(page, 'policka')
  await otvorPanel(page)

  const sprcha = riadok(page, 'sprcha-hydroizolacia')
  await expect(sprcha).toContainText('Sprchový kút nemá hydroizoláciu')
  await expect(sprcha.getByRole('button')).toHaveText(['Pridať položku'])
  await expect(popisPrace(page, 'sprcha-hydroizolacia')).toHaveCount(0)
  // v tom istom paneli obklad ponúka prácu
  await expect(riadok(page, 'obklad-sparovanie').getByRole('button')).toHaveText(['Pridať prácu'])
  // návrh „Pridať položku“ zo servera iba pre pravidlo bez práce
  await expect.poll(() => ziadosti.flat(), SERVER).toContain('sprcha-hydroizolacia')
  expect(ziadosti.flat()).not.toContain('obklad-sparovanie')
  if (testInfo.project.name === 'mobil-390') await bezPretecenia(page)
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('vidí súvislosti, ale „Pridať prácu“ ani „Pridať položku“ nemá', async ({ page }, testInfo) => {
    const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI)
    await nastavVolbyModulu(id, 'stavba-praca', (konfig, k) => zapniDlazdicu({ definicia: k.definicia, miestnosti: k.rozpocet.miestnosti, vypocet: k.rozpocet.vypocetMiestnosti, noveId: k.noveId }, konfig, 'obklad').konfig)
    await otvorZakazku(page, id)
    await otvorDynamicky(page, 5)
    await otvorPanel(page)
    const r = riadok(page, 'obklad-sparovanie')
    await expect(r).toContainText('Obklad nemá silikón', SERVER)
    await expect(r.getByRole('button')).toHaveCount(0)
    await expect(popisPrace(page, 'obklad-sparovanie')).toHaveCount(0)
  })
})

test('konfigurátor bez definície (Batérie / sanita) sa správa ako doteraz: „Pridať položku“ pridá ručné položky', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI, ['stavba-praca', SANITA])
  // s množstvom – spúšťač bez množstva súvislosť nespustí (kolo k19 C9)
  await pridajRucnuPolozku(id, SANITA, 'Umývadlo keramické 60 cm', '1')
  await otvorZakazku(page, id)
  await otvorSkladanie(page, SANITA)
  await otvorPanel(page)
  const r = riadok(page, 'umyvadlo-bateria-sifon')
  await expect(r).toContainText('Umývadlo nemá batériu a sifón', SERVER)
  await expect(r.getByRole('button')).toHaveText(['Pridať položku'])
  await expect(popisPrace(page, 'umyvadlo-bateria-sifon')).toHaveCount(0)
  await expect(panel(page).getByRole('button', { name: 'Pridať prácu' })).toHaveCount(0)
  const navrhyPred = await pocetNavrhovAi(id)
  await r.getByRole('button', { name: 'Pridať položku' }).click()
  await expect(r).toHaveAttribute('data-ok', 'true', SERVER)
  await cakajNaUlozenie(page)
  expect((await rucne(id, SANITA)).map((p) => p.predmet)).toEqual(['Umývadlo keramické 60 cm', 'Batéria umývadlová', 'Sifón umývadlový'])
  // ako doteraz: návrh „Pridať položku“ zo servera, prijatý
  expect(await pocetNavrhovAi(id)).toBeGreaterThan(navrhyPred)
})

test('B: AI vypnutá pre zákazku – poznámka v Skladaní povie, že skripty firmy a pravidlá bez AI fungujú ďalej', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI)
  await nastavAiZakazky(id, false)
  await otvorZakazku(page, id)
  await otvorDynamicky(page)
  await otvorPanel(page)
  const VETA = 'AI je pre túto zákazku vypnutá. Skripty firmy, pravidlá bez AI aj výpočty fungujú ďalej.'
  await expect(panel(page).locator('[data-rz="agent-poznamka"]')).toHaveText(VETA, SERVER)
  // voľný príkaz bez AI: tá istá veta pod „Toto zatiaľ neviem.“
  await pole(page).fill('navrhni niečo pekné do kúpeľne')
  await pole(page).press('Enter')
  const neviem = panel(page).locator('[data-rz="agent-neviem"]')
  await expect(neviem).toContainText('Toto zatiaľ neviem.', SERVER)
  await expect(neviem).toContainText(VETA)
  if (testInfo.project.name === 'mobil-390') await bezPretecenia(page)
})
