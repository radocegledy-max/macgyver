import type { Page } from '@playwright/test'
import { konfigZRychlehoStartu } from '../lib/kalkulacia/konfigurator/volby.ts'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, upracZakazky, zalozZakazku } from './priprava/k4'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './priprava/k7'
import { bezPretecenia } from './priprava/k7-miestnosti'
import { hlavickaDlazdice, lista, otvorDynamicky, otvorRozpocet, zavriRozpocet } from './priprava/k7-skladanie'
import { stavModulu } from './priprava/k17-agent'
import { expect, test } from './priprava/test'

/**
 * Konfigurátor kola k19, balík B1 (docs/KOLO-K19.md §4 – nálezy prechodu očami nad dátami firmy):
 * - A1 – kópia vzorovej zákazky VZOR (všetky položky pôvodné): veta o pôvodných položkách pri štartoch 01, oznam po
 *   štarte aj po prvej dlaždici;
 * - A2 – v paneli Agent spätná súvislosť pri cieli s pôvodnými položkami („V konfigurátore Okná sú pôvodné položky –
 *   skontrolujte tam …“), odporúčanie v 07 povie, že návrh sa pridá k nim;
 * - B3 – 17 Klimatizácie: „36 bez množstva“ v lište a v rozpočte naživo, skok do Množstva prvej položky;
 * - A3 – nová zákazka: po „Kúpeľňa so sprchou“ fráza „kúpeľňa s vaňou“ nepovie „Nepridané: Dlažba a Obklad“;
 * - A5 – nová zákazka: miestnosť, ktorá nie je v žiadnej práci, kým iné práce majú celý byt – pás „Chodba zatiaľ nie
 *   je v: …“, Pridať (jeden krok), Vrátiť z oznamu pás vráti; popis výskytu „celý byt okrem: Chodba“.
 *
 * Zákazky zakladá test priamo v databáze a po sebe ich uprace. Desk 1 440 a mobil 390.
 */

const ZAKLAD = 'K19 konfigurátor'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`))
const SERVER = { timeout: 20_000 }
const KOD_09 = 'baterie-sanita-obklad-dlazba-radiatory'

const chyby: string[] = []

test.describe.configure({ mode: 'serial' })

test.beforeEach(({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'obrazovka konfigurátora – desk 1 440 a mobil 390')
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

const panel = (page: Page) => page.getByRole('dialog', { name: 'Agent' })
const pole = (page: Page) => panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' })
const res = (page: Page) => panel(page).locator('[data-rz="cmd-stav"] [data-rz="cmd-res"]')
const start = (page: Page, id: string) => page.locator(`[data-rz="rychly-start"][data-start="${id}"]`)

/** Suma enginu („1234.5“) ako v texte („1 234,50 €“). */
function sumaEura(predaj: string): string {
  const [cele, des = '00'] = Number(predaj).toFixed(2).split('.')
  return `${cele!.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${des} €`
}

async function otvorPanel(page: Page): Promise<void> {
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  await expect(panel(page)).toBeVisible()
}

async function zavriPanel(page: Page): Promise<void> {
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()
}

// ---------------------------------------------------------------------------------------------------------------
// Kópia VZOR – pôvodné položky
// ---------------------------------------------------------------------------------------------------------------

test('A1, A2, B3: staršia zákazka (VZOR) – pôvodné položky pri štartoch, v ozname, v paneli a „bez množstva“', async ({ page }, testInfo) => {
  test.setTimeout(180_000)
  const id = await zalozZakazku(nazovZakazky(`${ZAKLAD} vzor`, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  await otvorDynamicky(page)

  // A1: veta nad kartami štartov – počet a suma pôvodných položiek (modul má iba pôvodné – suma modulu z enginu)
  const suma = sumaEura((await stavModulu(id, 'stavba-praca')).predaj)
  const veta = `V tomto konfigurátore sú pôvodné položky (51 · ${suma}). Štart sa pridá k nim – ak ich chcete nahradiť, najprv ich odoberte.`
  await expect(page.locator('[data-rz="starty-povodne"]')).toHaveText(obsahuje(veta))
  await bezPretecenia(page)
  await start(page, 'kompletna').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText(obsahuje(`Nastavené: Kompletná rekonštrukcia bytu. Pôvodné položky (51 · ${suma}) ostali – ak ich chcete nahradiť, odoberte ich.`))
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, 'stavba-praca')).dlazdice).toEqual([])

  // A1: prvá dlaždica povie o pôvodných položkách; ďalšia už bez nich. Kolo k24 (a-B2): Parapety sú vo VZOR-e medzi
  // pôvodnými položkami (tá istá položka cenníka) – oznam povie, že sú teraz v ponuke dvakrát (prednosť pred dovetkom k19)
  await hlavickaDlazdice(page, 'parapety').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText(obsahuje('Parapety už je medzi pôvodnými položkami (2 ks) – teraz je v ponuke dvakrát'))
  await expect(page.locator('[data-rz="rychle-starty"]')).toHaveCount(0)

  // A2: spätná súvislosť pri Oknách (cieľ má pôvodné položky) netvrdí „chýba“
  await otvorPanel(page)
  const spatna = panel(page).locator('[data-rz="suvislost-prepojenia"][data-pravidlo="spatne:okna"]')
  await expect(spatna).toContainText('V konfigurátore Okná sú pôvodné položky – skontrolujte tam, či je medzi nimi: okno.', SERVER)
  await expect(panel(page)).not.toContainText('Okná ešte chýba')
  await spatna.getByRole('link', { name: 'Otvoriť konfigurátor Okná' }).click()
  await expect(page).toHaveURL(/\/modul\/okna$/, SERVER)
  if (await panel(page).isVisible()) await zavriPanel(page)
  // odporúčanie z 01 v Oknách: návrh sa pridá k pôvodným položkám
  await expect(page.locator('[data-rz="odporucanie-povodne"]')).toHaveText('V tomto konfigurátore sú pôvodné položky – návrh sa pridá k nim.')
  await bezPretecenia(page)

  // B3: 17 – 36 položiek bez množstva v lište aj v rozpočte naživo, skok do Množstva prvej z nich
  await otvorDynamicky(page, undefined, 'klimatizacie')
  await expect(lista(page).lista.locator('[data-rz="skok-bez-mnozstva"]')).toHaveText(obsahuje('36 bez množstva'))
  const rozpocet = await otvorRozpocet(page)
  await expect(rozpocet.locator('[data-rz="rozpocet-bez-mnozstva"]')).toHaveText(obsahuje('36 položiek bez množstva – doplňte ho'))
  await zavriRozpocet(page)
  await lista(page).lista.locator('[data-rz="skok-bez-mnozstva"]').click()
  await expect(page.locator(':focus')).toHaveAttribute('data-k', /^q:/)
})

// ---------------------------------------------------------------------------------------------------------------
// Nová zákazka – A3, A5
// ---------------------------------------------------------------------------------------------------------------

test('A3: „kúpeľňa s vaňou“ po štarte Kúpeľňa so sprchou – Dlažba a Obklad nie sú „Nepridané“', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} vana`, testInfo), MIESTNOSTI_UKAZKY, ['stavba-praca', KOD_09])
  await nastavVolbyModulu(id, 'stavba-praca', 'kupelna')
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_09)
  await start(page, 'sprcha').click()
  await cakajNaUlozenie(page)
  const pred = await stavModulu(id, KOD_09)
  expect(pred.dlazdice).toEqual(expect.arrayContaining(['dlazba', 'obklad']))
  await otvorPanel(page)
  await pole(page).fill('kúpeľňa s vaňou')
  await pole(page).press('Enter')
  await expect(res(page)).toContainText('Pridané: Vaňa', SERVER)
  await expect(res(page)).not.toContainText('Dlažba a Obklad –')
  await expect(res(page)).not.toContainText('nie je nič, podľa čoho')
  // fáza C: zapnuté karty prepojenia patria do „Už sú v zákazke“ ako na karte (AgentKontext – NepridaneZoStartu.uz)
  await expect(res(page)).toContainText(/Už sú v zákazke: .*Dlažba a Obklad\./)
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_09)).dlazdice).toEqual(expect.arrayContaining(['vana', 'dlazba', 'obklad']))
})

test('A5: miestnosť mimo všetkých prác – pás „Chodba zatiaľ nie je v: …“, Pridať jedným krokom, Vrátiť pás vráti', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} miestnost`, testInfo), MIESTNOSTI_UKAZKY, ['stavba-praca'])
  // Kompletná rekonštrukcia nad miestnosťami bez Chodby (m7) – Chodba je ako pridaná neskôr
  await nastavVolbyModulu(id, 'stavba-praca', (konfig, { definicia, rozpocet, noveId }) =>
    konfigZRychlehoStartu(definicia, definicia.rychleStarty.find((s) => s.id === 'kompletna')!, konfig, rozpocet.miestnosti.filter((m) => m.kod !== 'm7'), rozpocet.vypocetMiestnosti, noveId),
  )
  await otvorZakazku(page, id)
  await otvorDynamicky(page)
  const pas = page.locator('[data-rz="pas-novej-miestnosti"]')
  await expect(pas.locator('[data-rz="veta-novej-miestnosti"]')).toHaveText(/^Chodba zatiaľ nie je v: .+\.$/)
  await bezPretecenia(page)
  // popis výskytu s celým bytom okrem Chodby (krok Búranie – Stará omietka)
  await hlavickaDlazdice(page, 'omietka').scrollIntoViewIfNeeded()
  await expect(page.locator('[data-rz="dlazdica"][data-dlazdica="omietka"] [data-rz="kratko"]').first()).toHaveText(/celý byt okrem: Chodba$/)
  const vyskytyPred = (await stavModulu(id, 'stavba-praca')).konfig?.dlazdice.omietka?.vyskyty.map((v) => v.miestnosti.length)

  await pas.getByRole('button', { name: /^Pridať/ }).click()
  await cakajNaUlozenie(page)
  await expect(pas).toHaveCount(0)
  await expect(lista(page).oznam).toContainText(/^Pridané: Chodba – /)
  const po = (await stavModulu(id, 'stavba-praca')).konfig?.dlazdice.omietka?.vyskyty ?? []
  expect(po.every((v) => v.miestnosti.includes('m7'))).toBe(true)
  await expect(page.locator('[data-rz="dlazdica"][data-dlazdica="omietka"] [data-rz="kratko"]').first()).toHaveText(/celý byt$/)

  // Vrátiť z oznamu = krok späť – pás sa vráti, miestnosti výskytov ako predtým
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await expect(pas).toBeVisible()
  expect((await stavModulu(id, 'stavba-praca')).konfig?.dlazdice.omietka?.vyskyty.map((v) => v.miestnosti.length)).toEqual(vyskytyPred)
})
