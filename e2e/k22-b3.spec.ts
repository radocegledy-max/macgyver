import { readFileSync } from 'node:fs'
import type { Locator, Page } from '@playwright/test'
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm'
import { novaVerziaDb, poslednaVerzia } from '../lib/data/jadro/zakazky.ts'
import { overTestovaciuDatabazu, vytvorDatabazu, type Databaza } from '../lib/db/klient.ts'
import { modul, polozka } from '../lib/db/schema/rozpocet.ts'
import { castNazvu } from '../lib/export/subor.ts'
import { d } from '../lib/kalkulacia/desatinne.ts'
import { eur } from '../lib/kalkulacia/format.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { rozdielEur } from '../lib/pohlady/zakazky.ts'
import { odosliPoslednuVerziu } from './priprava/databaza'
import { otvorStranku } from './priprava/hydratacia'
import {
  cakajNaUlozenie,
  kontextObrazovky,
  nazovZakazky,
  otvorZakazku,
  otvorZakazky,
  prejdiNaKrok,
  prihlasenyAko,
  spodnaLista,
  upracZakazky,
  vratitZmenu,
  zalozZakazku,
} from './priprava/k4'
import { dlazdicaPodlaKodu } from './priprava/k4-kroky12'
import { otvorPonuku, otvorTextyKonfiguratora, ponuka, textPdf } from './priprava/k4-ponuka'
import { iba1440, overBezPretecenia, sledujChyby } from './priprava/k4-sprava'
import { rozpocetZakazky } from './priprava/plan'
import { expect, test } from './priprava/test'

/**
 * Zákazky a Ponuka kola k22, balík B3 (docs/KOLO-K22.md §4 – štvrtý prechod očami, celá zákazka od nuly):
 * - A2 – po „Verzia 1 · Otvoriť“ klik v zozname zákaziek otvorí najnovšiu verziu; v staršej verzii pás (krok 1,
 *   Výmery, Skladanie, Ponuka) povie „Zmeny sa robia v najnovšej verzii.“ s „Otvoriť verziu 2 (rozpracovaná)“ –
 *   rozpočtár aj Čitateľ (bez nemožného činu);
 * - B3 – termín v súhrne a po rozbalení Textov ponuky = text termínu v PDF („cca. 5 týždňov“), pravda o tom, že sa
 *   v zákazke nedá zmeniť;
 * - C6 – číslo konfigurátora na dlaždici kroku 1, kontext Skladania „Skladanie · 07 Okná · 6. zo 17“ (pod 768 px
 *   „6. zo 17“), obrazovka vypnutého konfigurátora so spodnou lištou „Ďalej: Okná“;
 * - C7 – porovnanie verzií pod 768 px „v1 … → v2 … (rozdiel)“, od 768 px stĺpce ako doteraz;
 * - C11 – PDF a XLSX verzie majú jedno meno pred odoslaním, po ňom aj vo Vydaných ponukách.
 * Zákazky zakladá test priamo v databáze a po sebe ich uprace. Desk 1 440, lap 1 024 a mobil 390 (C11 iba desk).
 */

const ZAKLAD = 'K22 B3'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`)
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)
const obsahuje = (text: string) => new RegExp(vyraz(text))

let chyby: string[] = []

test.describe.configure({ mode: 'serial' })

test.beforeEach(async ({ page }) => {
  chyby = sledujChyby(page)
})

test.afterEach(async ({ page }) => {
  await page.waitForLoadState('networkidle').catch(() => {})
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
})

async function sDatabazou<T>(akcia: (databaza: Databaza) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-k22-b3' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/** Nová (rozpracovaná) verzia zákazky ako „Vytvoriť novú verziu“ – kópia poslednej. */
async function novaVerzia(zakazkaId: string): Promise<void> {
  await sDatabazou((databaza) => databaza.transaction((tx) => novaVerziaDb(tx, zakazkaId, null).then(() => undefined)))
}

/** Zmení nákup prvej nacenenej položky konfigurátora v poslednej verzii (zmena od klienta – iný predaj). */
async function zmenNakup(zakazkaId: string, kod: string): Promise<void> {
  await sDatabazou(async (databaza) => {
    const v = await poslednaVerzia(databaza, zakazkaId)
    const [m] = await databaza.select({ id: modul.id }).from(modul).where(and(eq(modul.verziaId, v!.id), eq(modul.kod, kod)))
    const [p] = await databaza.select({ id: polozka.id }).from(polozka).where(and(eq(polozka.modulId, m!.id), isNotNull(polozka.nakupMj))).orderBy(polozka.poradie).limit(1)
    await databaza.update(polozka).set({ nakupMj: sql`${polozka.nakupMj} + 1` }).where(inArray(polozka.id, [p!.id]))
  })
}

/** Termín konfigurátora v poslednej verzii (ako z predvolených textov Správy: dohoda s textom). */
async function nastavTermin(zakazkaId: string, kod: string, termin: { rezim: 'dohoda' | 'datumy'; od: string | null; do: string | null; text: string }): Promise<void> {
  await sDatabazou(async (databaza) => {
    const v = await poslednaVerzia(databaza, zakazkaId)
    const r = await databaza.update(modul).set({ termin }).where(and(eq(modul.verziaId, v!.id), eq(modul.kod, kod)))
    if (r.rowCount !== 1) throw new Error(`Konfigurátor ${kod} sa nenašiel.`)
  })
}

/** Vypne konfigurátory v poslednej verzii (ako krok 1). */
async function vypniKonfiguratory(zakazkaId: string, kody: readonly string[]): Promise<void> {
  await sDatabazou(async (databaza) => {
    const v = await poslednaVerzia(databaza, zakazkaId)
    await databaza.update(modul).set({ zapnuty: false }).where(and(eq(modul.verziaId, v!.id), inArray(modul.kod, [...kody])))
  })
}

/** Súčet zákazky bez DPH z enginu nad poslednou verziou (desatinný reťazec). */
async function sucetBezDph(zakazkaId: string): Promise<string> {
  return vypocitajZakazku(await rozpocetZakazky(zakazkaId)).dph.zaklad
}

const odkazNaNovsiu = (koren: Locator) => koren.getByRole('button', { name: 'Otvoriť verziu 2 (rozpracovaná)' })
const pasUkladania = (page: Page) => page.locator('[data-rz="ukladanie"]:visible')
const vetaKroku = (page: Page) => page.locator('[data-rz="iba-na-citanie"]')

/** Údaje a verzie → „Otvoriť“ pri verzii 1 (staršia, odoslaná) – otvorí krok 1 v nej. */
async function otvorVerziu1(page: Page, zakazkaId: string): Promise<void> {
  await otvorStranku(page, `/zakazky/${zakazkaId}`)
  await page.locator('[data-rz="verzie"]').getByRole('button', { name: 'Otvoriť verziu 1' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('[data-rz="vyber-konfiguratorov"]')).toHaveAttribute('data-rezim', 'zamknute')
}

// ---------------------------------------------------------------------------------------------------------------
// A2
// ---------------------------------------------------------------------------------------------------------------

test('A2: staršia verzia – pás s „Otvoriť verziu 2 (rozpracovaná)“ v kroku 1, Výmerách, Skladaní a Ponuke; zoznam otvorí v2', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const id = await zalozZakazku(nazovZakazky(`${ZAKLAD} A2`, testInfo), { vzor: true })
  await odosliPoslednuVerziu(id)
  await novaVerzia(id)
  await otvorZakazku(page, id)
  await otvorVerziu1(page, id)

  // krok 1: veta neposiela robiť ďalšiu verziu, odkaz na najnovšiu
  await expect(vetaKroku(page)).toHaveText('Táto verzia je odoslaná (uzamknutá), preto sa výber konfigurátorov nedá meniť. Zmeny sa robia v najnovšej verzii.')
  await expect(odkazNaNovsiu(page.locator('main'))).toBeVisible()
  await overBezPretecenia(page)

  // Výmery
  await prejdiNaKrok(page, 2)
  await expect(vetaKroku(page)).toHaveText('Táto verzia je odoslaná (uzamknutá), preto sa výmery nedajú meniť. Zmeny sa robia v najnovšej verzii.')
  await expect(odkazNaNovsiu(page.locator('main'))).toBeVisible()
  await expect(page.locator('main').getByRole('button', { name: 'Vytvoriť novú verziu' })).toHaveCount(0)

  // Skladanie
  await prejdiNaKrok(page, 3)
  await expect(pasUkladania(page)).toContainText('Táto verzia rozpočtu je odoslaná a je iba na čítanie. Zmeny sa robia v najnovšej verzii.')
  await expect(pasUkladania(page)).not.toContainText('novej verzii')
  await expect(odkazNaNovsiu(pasUkladania(page))).toBeVisible()
  await expect(page.locator('main').getByRole('button', { name: 'Vytvoriť novú verziu' })).toHaveCount(0)
  await overBezPretecenia(page)

  // Ponuka
  await prejdiNaKrok(page, 4)
  const p = ponuka(page)
  await expect(p.koren).toHaveAttribute('data-verzia', '1')
  await expect(p.stavVerzie).toContainText(/^Verzia 1 je uzamknutá ako odoslaná.*Zmeny sa robia v najnovšej verzii zákazky\./)
  await expect(odkazNaNovsiu(p.stavVerzie)).toBeVisible()
  await overBezPretecenia(page)

  // zoznam zákaziek: klik otvorí najnovšiu verziu (aj keď je zákazka aktívna so staršou)
  await otvorZakazky(page)
  await page.locator(`tr[data-zakazka="${id}"] button`).first().click()
  await expect(page).toHaveURL(/\/ponuka$/)
  await expect(ponuka(page).koren).toHaveAttribute('data-verzia', '2')
  await expect(odkazNaNovsiu(page.locator('main'))).toHaveCount(0)

  // v2 → Údaje a verzie → v1 → pás v Skladaní → v2 (tá istá obrazovka, focus na nadpise)
  await otvorVerziu1(page, id)
  await prejdiNaKrok(page, 3)
  await odkazNaNovsiu(pasUkladania(page)).click()
  await expect(page.locator('[data-rz="ukladanie-ramu"]')).toHaveAttribute('data-stav', 'ulozene', { timeout: 20_000 })
  await expect(odkazNaNovsiu(page.locator('main'))).toHaveCount(0)
  await expect(page).toHaveURL(/\/modul\//)
  await expect(page.locator('main h1')).toBeFocused()
  await prejdiNaKrok(page, 4)
  await expect(ponuka(page).koren).toHaveAttribute('data-verzia', '2')
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('A2: staršia verzia – odkaz na najnovšiu áno, „novej verzii“ ani „Vytvoriť novú verziu“ nie', async ({ page }, testInfo) => {
    test.setTimeout(120_000)
    const id = await zalozZakazku(nazovZakazky(`${ZAKLAD} A2 citatel`, testInfo), { vzor: true })
    await odosliPoslednuVerziu(id)
    await novaVerzia(id)
    await otvorZakazku(page, id)
    await otvorVerziu1(page, id)
    await expect(vetaKroku(page)).toHaveText('Táto verzia je odoslaná. Máte prístup iba na čítanie – výber konfigurátorov nemôžete meniť.')
    await expect(odkazNaNovsiu(page.locator('main'))).toBeVisible()

    await prejdiNaKrok(page, 3)
    await expect(pasUkladania(page)).toContainText('Táto verzia je odoslaná. Máte prístup iba na čítanie.')
    await expect(page.locator('main')).not.toContainText('novej verzii')
    await expect(page.locator('main').getByRole('button', { name: 'Vytvoriť novú verziu' })).toHaveCount(0)
    await odkazNaNovsiu(pasUkladania(page)).click()
    // v2 je rozpracovaná – Čitateľ ju iba číta, odkaz zmizne
    await expect(page.locator('[data-rz="ukladanie-ramu"]')).toHaveAttribute('data-stav', 'iba-citanie', { timeout: 20_000 })
    await expect(odkazNaNovsiu(page.locator('main'))).toHaveCount(0)
    await overBezPretecenia(page)
  })
})

// ---------------------------------------------------------------------------------------------------------------
// B3
// ---------------------------------------------------------------------------------------------------------------

test('B3: termín v súhrne aj po rozbalení = text v PDF; text sa v zákazke nedá zmeniť (veta)', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zalozZakazku(nazovZakazky(`${ZAKLAD} B3`, testInfo), { vzor: true })
  await nastavTermin(id, 'podlaha', { rezim: 'dohoda', od: null, do: null, text: 'cca. 5 týždňov' })
  await otvorPonuku(page, id)
  const p = ponuka(page)
  const obsah = await otvorTextyKonfiguratora(page, '05 Podlaha')
  await expect(p.texty.getByRole('button', { name: /^05 Podlaha/ })).toContainText(obsahuje('termín cca. 5 týždňov'))
  await expect(p.texty.getByRole('button', { name: /^05 Podlaha/ })).not.toContainText('termín dohodou')
  const vPonuke = obsah.locator('[data-rz="termin-v-ponuke"]')
  await expect(vPonuke).toContainText('V ponuke bude: „cca. 5 týždňov“')
  await expect(vPonuke).toContainText('Text termínu sa v zákazke nedá zmeniť. Predvolený text pre nové zákazky nastavuje administrátor v Správe.')
  await overBezPretecenia(page)

  // klient v PDF dostane presne ten text
  expect(await textPdf(page, '/api/export/pdf?modul=podlaha')).toContain('cca. 5 týždňov')

  // Dátumy: text má v PDF prednosť – veta to povie; Vrátiť zmenu
  const termin = obsah.getByRole('region', { name: 'Termín' })
  await termin.getByRole('button', { name: 'Dátumy' }).click()
  await expect(vPonuke).toContainText('V ponuke bude text termínu „cca. 5 týždňov“, nie dátumy.')
  await expect(p.texty.getByRole('button', { name: /^05 Podlaha/ })).toContainText(obsahuje('termín cca. 5 týždňov'))
  await vratitZmenu(page).click()
  await expect(termin.getByRole('button', { name: 'Dohodou' })).toHaveAttribute('aria-pressed', 'true')
  await cakajNaUlozenie(page)

  // konfigurátor bez textu: dohoda = text dohody v PDF
  const stavba = await otvorTextyKonfiguratora(page, '01 Stavba – práca')
  const textStavby = (await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'stavba-praca')?.termin.text.trim() ?? ''
  if (textStavby === '') {
    await expect(stavba.locator('[data-rz="termin-v-ponuke"]')).toHaveText('V ponuke bude: „Termín bude určený vzájomnou dohodou.“')
    await expect(p.texty.getByRole('button', { name: /^01 Stavba – práca/ })).toContainText('termín dohodou')
  }
})

// ---------------------------------------------------------------------------------------------------------------
// C6
// ---------------------------------------------------------------------------------------------------------------

test('C6: číslo na dlaždici kroku 1; kontext „Skladanie · 07 Okná · 6. zo 17“; vypnutý konfigurátor s „Ďalej: Okná“', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zalozZakazku(nazovZakazky(`${ZAKLAD} C6`, testInfo))
  await vypniKonfiguratory(id, ['kamenarstvo'])
  await otvorZakazku(page, id)
  const mobil = (page.viewportSize()?.width ?? 1440) < 768

  // krok 1: číslo 01 – 18 vľavo hore, v prístupnom názve pred názvom
  for (const [kod, cislo, nazov] of [
    ['stavba-praca', '01', 'Stavba – práca'],
    ['podlaha', '05', 'Podlaha'],
    ['okna', '07', 'Okná'],
    ['klimatizacie', '17', 'Klimatizácie'],
    ['rezijne-naklady', '18', 'Režijné náklady'],
  ] as const) {
    await expect(dlazdicaPodlaKodu(page, kod).locator('[data-rz="cislo-dlazdice"]')).toHaveText(cislo)
    await expect(dlazdicaPodlaKodu(page, kod)).toHaveAccessibleName(new RegExp(`^${cislo} ${nazov}`))
  }
  const dlazdica = await dlazdicaPodlaKodu(page, 'podlaha').boundingBox()
  const cisloBox = await dlazdicaPodlaKodu(page, 'podlaha').locator('[data-rz="cislo-dlazdice"]').boundingBox()
  expect(cisloBox!.x - dlazdica!.x).toBeLessThan(20)
  expect(cisloBox!.y - dlazdica!.y).toBeLessThan(20)
  await overBezPretecenia(page)

  // Skladanie 07 po vypnutí 06: číslo aj poradie; pod 768 px iba „6. zo 17“
  await otvorStranku(page, '/modul/okna')
  const kontext = kontextObrazovky(page)
  await expect(kontext).toHaveText('Skladanie · 07 Okná · 6. zo 17')
  await expect(kontext.locator('.max-md\\:sr-only')).toHaveText('Skladanie · 07 Okná ·')
  expect(await kontext.locator('.max-md\\:sr-only').evaluate((e) => getComputedStyle(e).position === 'absolute')).toBe(mobil)
  await expect(kontext.locator('[title]')).toHaveAttribute('title', 'Skladanie · 07 Okná · 6. zo 17')
  await overBezPretecenia(page)

  // vypnutý 06: spodná lišta ako ostatné – Späť na 05, Ďalej na 07
  await otvorStranku(page, '/modul/kamenarstvo')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tento konfigurátor je v zákazke vypnutý')
  const s = spodnaLista(page)
  await expect(s.dalej).toHaveAccessibleName('Ďalej: Okná')
  await expect(s.dalej).toHaveAttribute('href', '/modul/okna')
  await expect(s.spat).toHaveAttribute('href', '/modul/podlaha?krok=posledny')
  // jediné hlavné tlačidlo je Ďalej – Zapnúť je vedľajšie
  await expect(page.getByRole('button', { name: 'Zapnúť v zákazke' })).toBeVisible()
  await overBezPretecenia(page)
  await s.dalej.click()
  await expect(page).toHaveURL(/\/modul\/okna$/)
  await expect(kontextObrazovky(page)).toHaveText('Skladanie · 07 Okná · 6. zo 17')
})

// ---------------------------------------------------------------------------------------------------------------
// C7
// ---------------------------------------------------------------------------------------------------------------

test('C7: porovnanie verzií – pod 768 px „v1 … → v2 … (rozdiel)“, od 768 px stĺpce Verzia 1 / Verzia 2 / Rozdiel', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zalozZakazku(nazovZakazky(`${ZAKLAD} C7`, testInfo), { vzor: true })
  await odosliPoslednuVerziu(id)
  const v1 = await sucetBezDph(id)
  await novaVerzia(id)
  await zmenNakup(id, 'kovovyroba')
  const v2 = await sucetBezDph(id)
  expect(v2).not.toBe(v1)
  const mobil = (page.viewportSize()?.width ?? 1440) < 768

  await otvorStranku(page, `/zakazky/${id}`)
  await page.getByRole('button', { name: 'Porovnať verzie' }).click()
  await page.getByRole('group', { name: 'Porovnanie verzií' }).getByRole('button', { name: 'Porovnať' }).click()
  const porovnanie = page.locator('[data-rz="porovnanie"]')
  await expect(porovnanie).toContainText('Verzia 1 → Verzia 2')
  const uzke = porovnanie.locator('[data-rz="porovnanie-uzke"]')
  const spolu = uzke.first()
  const ocakavane = `v1 ${eur(v1)} → v2 ${eur(v2)} (${rozdielEur(d(v2).minus(v1).toFixed(2))})`
  await expect(spolu).toHaveText(presne(ocakavane))
  if (mobil) {
    await expect(spolu).toBeVisible()
    // aj zmenený konfigurátor má všetky tri sumy
    await expect(porovnanie.locator('li').filter({ hasText: 'Kovovýroba' }).locator('[data-rz="porovnanie-uzke"]')).toHaveText(/^v1 .+ → v2 .+ \([+-].+\)$/)
  } else {
    await expect(spolu).toBeHidden()
    await expect(porovnanie.getByText('Rozdiel', { exact: true }).first()).toBeVisible()
  }
  await overBezPretecenia(page)
})

// ---------------------------------------------------------------------------------------------------------------
// C11
// ---------------------------------------------------------------------------------------------------------------

/** Stiahne súbor kliknutím na odkaz (ako rozpočtár) a vráti jeho meno. */
async function stiahniKlikom(page: Page, odkaz: Locator): Promise<{ nazov: string; velkost: number }> {
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), odkaz.click()])
  return { nazov: download.suggestedFilename(), velkost: readFileSync(await download.path()).length }
}

test('C11: PDF a XLSX verzie 1 – jedno meno pred odoslaním, po ňom (Ponuka → Stiahnuť) aj vo Vydaných ponukách', async ({ page }, testInfo) => {
  test.skip(!iba1440(testInfo.project.name), 'mená súborov nezávisia od šírky okna')
  test.setTimeout(180_000)
  const nazov = nazovZakazky(`${ZAKLAD} C11 Byt Kováčová 3+1`, testInfo)
  const id = await zalozZakazku(nazov, { vzor: true })
  const pdf = `Ponuka-${castNazvu(nazov)}-v1.pdf`
  const xlsx = `Rozpocet-${castNazvu(nazov)}-v1.xlsx`

  // rozpracovaná verzia (pred odoslaním)
  await otvorPonuku(page, id)
  const p = ponuka(page)
  expect((await stiahniKlikom(page, p.ciny.getByRole('link', { name: 'Stiahnuť ponuku (PDF)' }))).nazov).toBe(pdf)
  expect((await stiahniKlikom(page, p.ciny.getByRole('link', { name: /^Excel/ }))).nazov).toBe(xlsx)

  // vydaná verzia: Ponuka → Stiahnuť, Vydané ponuky na Ponuke aj v Údajoch a verziách
  await odosliPoslednuVerziu(id)
  await otvorPonuku(page, id)
  expect((await stiahniKlikom(page, p.ciny.getByRole('link', { name: 'Stiahnuť ponuku (PDF)' }))).nazov).toBe(pdf)
  expect((await stiahniKlikom(page, p.ciny.getByRole('link', { name: /^Excel/ }))).nazov).toBe(xlsx)
  expect((await stiahniKlikom(page, p.vydane.getByRole('link', { name: /^PDF ponuky/ }).first())).nazov).toBe(pdf)
  await otvorStranku(page, `/zakazky/${id}`)
  expect((await stiahniKlikom(page, page.locator('[data-rz="vydane-ponuky"]').getByRole('link', { name: /^PDF ponuky/ }).first())).nazov).toBe(pdf)
})
