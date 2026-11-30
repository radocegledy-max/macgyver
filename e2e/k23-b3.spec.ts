import type { Page } from '@playwright/test'
import { and, eq, inArray } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu, type Databaza } from '../lib/db/klient.ts'
import { katalogCena } from '../lib/db/schema/katalog.ts'
import { zakazkaKlient } from '../lib/db/schema/zakazka.ts'
import { konfigZRychlehoStartu } from '../lib/kalkulacia/konfigurator/volby.ts'
import { odosliPoslednuVerziu } from './priprava/databaza'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, upracZakazky } from './priprava/k4'
import { BEZ_UPOZORNENI, otvorPonuku, ponuka, sledujChyby, zalozZakazkuPonuky } from './priprava/k4-ponuka'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami, type MiestnostE2e } from './priprava/k7'
import { lista, otvorDynamicky } from './priprava/k7-skladanie'
import { KOD_09, stavModulu } from './priprava/k17-agent'
import { rozpocetZakazky } from './priprava/plan'
import { expect, test } from './priprava/test'

/**
 * Konfigurátory a ceny v zákazke kola k23, balík B3 (docs/KOLO-K23.md §4 – piaty prechod očami):
 * - a-B1 – 10 Svietidlá, plafoniéra: „Z čoho sa to skladá“ bez tienidiel a difuzérov (nerátajú sa);
 * - a-B2 – Kúpeľňa, WC a Chodba od začiatku, štart „Kúpeľňa“: bez pásu „Chodba zatiaľ nie je v: Dlažba“; mokrá
 *   miestnosť pridaná po štarte pás má;
 * - a-B9 – klient s platným SK IČ DPH: tichý bod Kontroly „… prenesenie daňovej povinnosti · Zapnúť“ s Vrátiť;
 * - a-B10 – 01 „Začať odznova“: oznam a pás povedia, že 09 dlažba a obklad sú bez plôch (s odkazom); ten istý štart
 *   ich naviaže na nové plochy – 09 ako predtým, Vrátiť vráti;
 * - b-B2 – nová cena v cenníku: štítok „v cenníku už …“, bod Kontroly „N položiek má v cenníku inú cenu · Načítať
 *   všetky“ (jedna zmena s Vrátiť, oznam menuje zmeny), odoslaná verzia bez bodu; ⋯ → „Načítať aktuálne ceny“ bez zmeny
 *   „Ceny sú aktuálne – nič sa nezmenilo“.
 * Zákazky a ceny zakladá test priamo v databáze a po sebe ich uprace. Desk 1 440 a mobil 390.
 */

const ZAKLAD = 'K23 B3'
const POPIS_CENY = 'E2E K23 B3'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`))
const SANITA = 'Batérie / sanita / obklad / dlažba / radiátory'

let chyby: string[] = []

test.describe.configure({ mode: 'serial' })

test.beforeEach(({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
  chyby = sledujChyby(page)
})

test.afterEach(async ({ page }) => {
  await page.waitForLoadState('networkidle').catch(() => {})
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
  await zmazCeny()
})

async function sDatabazou<T>(akcia: (databaza: Databaza) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-k23-b3' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/** Ceny cenníka, ktoré test pridal (platia od dnes – nahradia doterajšie). */
async function zmazCeny(): Promise<void> {
  await sDatabazou((databaza) => databaza.delete(katalogCena).where(eq(katalogCena.zdrojPopis, POPIS_CENY)))
}

const dnes = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bratislava' }).format(new Date())

/** Nová cena položky cenníka (nákup) od dnes – ako „Uložiť cenu“ v Správe. */
async function novaCena(katalog: string, nakupMj: string): Promise<void> {
  await sDatabazou((databaza) => databaza.insert(katalogCena).values({ katalogPolozkaId: katalog, platnostOd: dnes(), nakupMj, zdroj: 'rucne', zdrojPopis: POPIS_CENY }).then(() => undefined))
}

const panel = (page: Page) => page.getByRole('dialog', { name: 'Agent' })
const polePanela = (page: Page) => panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' })

async function prikaz(page: Page, text: string): Promise<void> {
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  await expect(panel(page)).toBeVisible()
  await polePanela(page).fill(text)
  await polePanela(page).press('Enter')
}

async function menu(page: Page, nazov: string, polozka: string): Promise<void> {
  await page.getByRole('button', { name: `Ďalšie akcie – ${nazov}` }).click()
  await page.getByRole('menu', { name: `Ďalšie akcie – ${nazov}` }).getByRole('menuitem', { name: polozka }).click()
}

// ---------------------------------------------------------------------------------------------------------------
// a-B1
// ---------------------------------------------------------------------------------------------------------------

test('a-B1: plafoniéra v 10 – „Z čoho sa to skladá“ bez tienidiel a difuzérov; závesné s tienidlami ich má', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} a-B1`, testInfo), MIESTNOSTI_UKAZKY, ['svietidla'])
  await nastavVolbyModulu(id, 'svietidla', (k, { noveId }) => ({
    ...k,
    dlazdice: {
      svietidlo: {
        zapnuta: true,
        vyskyty: ['plafon', 'tienidla'].map((typ) => ({ id: noveId(), parametre: { typ }, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, rozmiestnenie: { miestnosti: { m1: '2' }, inde: '0' } })),
      },
    },
  }))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'svietidla')
  const blok = (volba: string) => page.locator(`[data-rz="vyskyt"][data-volba="${volba}"]`)
  for (const volba of ['plafon', 'tienidla']) {
    if ((await blok(volba).getAttribute('data-otvoreny')) === null) await blok(volba).locator('[data-rz="riadok-vyskytu"]').first().click()
    await expect(blok(volba)).toHaveAttribute('data-otvoreny')
    const sucasti = blok(volba).locator('[data-rz="z-coho-sa-sklada"] [data-rz="sucast"]')
    if (volba === 'plafon') {
      await expect(blok(volba).locator('[data-rz="z-coho-sa-sklada"]')).toBeVisible()
      await expect(sucasti).toHaveCount(0)
      await expect(blok(volba)).not.toContainText('Textilné tienidlá')
    } else {
      await expect(sucasti).toHaveCount(2)
      await expect(sucasti.first()).toContainText('Textilné tienidlá')
    }
  }
})

// ---------------------------------------------------------------------------------------------------------------
// a-B2
// ---------------------------------------------------------------------------------------------------------------

const miestnosti = (...nazvy: string[]): MiestnostE2e[] => nazvy.map((n) => MIESTNOSTI_UKAZKY.find((m) => m.nazov === n)!)

test('a-B2: Chodba v zákazke od začiatku – po štarte „Kúpeľňa“ bez pásu; mokrá miestnosť pridaná po štarte pás má', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} a-B2`, testInfo), miestnosti('Kúpeľňa', 'WC', 'Chodba'))
  await otvorZakazku(page, id)
  await otvorDynamicky(page)
  await page.locator('[data-rz="rychly-start"][data-start="kupelna"]').click()
  await expect(lista(page).oznam).toContainText('Nastavené: Kúpeľňa')
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, 'stavba-praca')).dlazdice).toContain('dlazba')
  await expect(page.locator('[data-rz="pas-novej-miestnosti"]')).toHaveCount(0)

  // Kúpeľňa 2 (mokrá) pribudla po štarte – dlažba v mokrých miestnostiach by ju dostala
  const kupelna2: MiestnostE2e = { ...miestnosti('Kúpeľňa')[0]!, nazov: 'Kúpeľňa 2' }
  const id2 = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} a-B2 nová`, testInfo), [...miestnosti('Kúpeľňa', 'WC'), kupelna2])
  await nastavVolbyModulu(id2, 'stavba-praca', (konfig, { definicia, rozpocet, noveId }) =>
    konfigZRychlehoStartu(definicia, definicia.rychleStarty.find((s) => s.id === 'kupelna')!, konfig, rozpocet.miestnosti.slice(0, -1), rozpocet.vypocetMiestnosti, noveId),
  )
  await otvorZakazku(page, id2)
  await otvorDynamicky(page)
  await expect(page.locator('[data-rz="veta-novej-miestnosti"]')).toHaveText('Kúpeľňa 2 zatiaľ nie je v: Dlažba.')
})

// ---------------------------------------------------------------------------------------------------------------
// a-B9
// ---------------------------------------------------------------------------------------------------------------

test('a-B9: klient s platným SK IČ DPH – tichý bod „… prenesenie daňovej povinnosti · Zapnúť“, jedna zmena s Vrátiť', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zalozZakazkuPonuky(nazovZakazky(`${ZAKLAD} a-B9`, testInfo), { konfiguratory: BEZ_UPOZORNENI, klient: 'ODBERATEĽ VZOR a. s.', adresa: 'Testovacia 5, 040 01 Košice' })
  const vies = { stav: 'platne' as const, icDph: 'SK2020000006', kedy: new Date().toISOString(), nazov: 'ODBERATEĽ VZOR a. s.', adresa: 'Testovacia 5\n040 01 Košice' }
  await sDatabazou((databaza) => databaza.update(zakazkaKlient).set({ ico: '87654321', icDph: 'SK2020000006', vies }).where(eq(zakazkaKlient.zakazkaId, id)))
  await otvorPonuku(page, id)
  const p = ponuka(page)
  const bod = p.kontrola.locator('[data-nalez="prenesenie"]')
  await expect(bod).toContainText('Klient má platné IČ DPH – pri stavebných prácach sa zvyčajne uplatní prenesenie daňovej povinnosti.')
  // tichý bod sa nepočíta medzi nálezy (bez bodky upozornenia)
  await expect(p.kontrola.locator('[data-nalez="prenesenie"] .bg-warn')).toHaveCount(0)
  await bod.getByRole('button', { name: 'Zapnúť' }).click()
  const hlasenie = page.locator('[data-rz="hlasenie-ponuky"]')
  await expect(hlasenie).toContainText('Prenesenie daňovej povinnosti je zapnuté – daň odvedie odberateľ.')
  await expect(hlasenie.getByRole('button', { name: 'Vrátiť' })).toBeFocused()
  await expect(bod).toHaveCount(0)
  await expect(p.sucty).toContainText(obsahuje('DPH 0 %'))
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).prenesenieDanovejPovinnosti).toBe(true)
  await hlasenie.getByRole('button', { name: 'Vrátiť' }).click()
  await expect(bod).toBeVisible()
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).prenesenieDanovejPovinnosti).toBe(false)
})

// ---------------------------------------------------------------------------------------------------------------
// a-B10
// ---------------------------------------------------------------------------------------------------------------

test('a-B10: 01 „Začať odznova“ – 09 dlažba a obklad bez plôch (oznam, pás s odkazom); ten istý štart ich naviaže', async ({ page }, testInfo) => {
  test.setTimeout(180_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} a-B10`, testInfo), MIESTNOSTI_UKAZKY, ['stavba-praca', KOD_09])
  await nastavVolbyModulu(id, 'stavba-praca', 'kupelna')
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_09)
  await prikaz(page, 'dlažba a obklad podľa stavby')
  await expect(panel(page).locator('[data-rz="cmd-stav"] [data-rz="cmd-res"]')).toContainText('Pridané')
  await cakajNaUlozenie(page)
  await page.keyboard.press('Escape')
  const pred = await stavModulu(id, KOD_09)
  expect(Number(pred.predaj)).toBeGreaterThan(0)

  await otvorDynamicky(page)
  await menu(page, 'Stavba – práca', 'Začať odznova')
  await expect(lista(page).oznam).toContainText(obsahuje(`Všetko odobraté. V konfigurátore ${SANITA} sú bez plôch: Dlažba a Obklad.`))
  const pas = page.locator('[data-rz="pas-ploch-inde"]')
  await expect(pas).toContainText(obsahuje(`V konfigurátore ${SANITA} sú bez plôch: Dlažba a Obklad.`))
  await expect(pas.getByRole('link', { name: `Otvoriť konfigurátor ${SANITA}` })).toHaveAttribute('href', `/modul/${KOD_09}`)
  await cakajNaUlozenie(page)
  expect(Number((await stavModulu(id, KOD_09)).predaj)).toBeLessThan(Number(pred.predaj))

  await page.locator('[data-rz="rychly-start"][data-start="kupelna"]').click()
  await expect(lista(page).oznam).toContainText(obsahuje(`V konfigurátore ${SANITA} sa Dlažba a Obklad rátajú z nových plôch.`))
  await expect(pas).toHaveCount(0)
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_09)).predaj).toBe(pred.predaj)
  // Vrátiť – štart aj previazanie jedným krokom
  await lista(page).vratit.click()
  await expect(pas).toBeVisible()
  await cakajNaUlozenie(page)
  expect(Number((await stavModulu(id, KOD_09)).predaj)).toBeLessThan(Number(pred.predaj))
  // odkaz pásu vedie do 09
  await pas.getByRole('link', { name: `Otvoriť konfigurátor ${SANITA}` }).click()
  await expect(page).toHaveURL(new RegExp(`/modul/${KOD_09}`))
})

// ---------------------------------------------------------------------------------------------------------------
// b-B2
// ---------------------------------------------------------------------------------------------------------------

test('b-B2: nová cena v cenníku – štítok „v cenníku už“, bod Kontroly „Načítať všetky“ s Vrátiť; odoslaná verzia bez bodu', async ({ page }, testInfo) => {
  test.setTimeout(180_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} b-B2`, testInfo), MIESTNOSTI_UKAZKY, ['okna'])
  await nastavVolbyModulu(id, 'okna', 'vsetky')
  const okna = (await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'okna')!
  // položka s cenou „príklad“, ktorú zákazka používa → admin jej dá skutočnú cenu (nákup + 40 €)
  const riadok = okna.polozky.find((p) => p.katalogPolozkaId !== null && okna.konfig!.ceny[p.katalogPolozkaId]?.priklad && /2-krídlové/.test(p.predmet))!
  const katalog = riadok.katalogPolozkaId!
  const snimka = okna.konfig!.ceny[katalog]!
  try {
    await novaCena(katalog, String(Number(snimka.nakupMj) + 40))
    await otvorZakazku(page, id)
    await otvorDynamicky(page, undefined, 'okna')
    await page.getByRole('button', { name: /2-krídlové/ }).first().click()
    await expect(page.locator('[data-rz="stitok-ceny"]').filter({ hasText: /^v cenníku už / }).first()).toBeVisible()

    await otvorPonuku(page, id)
    const p = ponuka(page)
    const bod = p.kontrola.locator('[data-nalez="ceny"]')
    await expect(bod).toContainText(/\d+\s(položka má|položky majú|položiek má) v cenníku inú cenu \(\+[\d\s\u00a0\u202f]+,\d{2}\s€\)\.Načítať všetky/)
    // ten istý bod raz aj v paneli Agent (R7, fáza C k23) – tá istá veta a čin
    await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
    const vPaneli = panel(page).locator('[data-rz="agent-bod-cien"] [data-nalez="ceny"]')
    await expect(vPaneli).toHaveCount(1)
    await expect(vPaneli).toContainText(/\d+\s(položka má|položky majú|položiek má) v cenníku inú cenu \(\+[\d\s\u00a0\u202f]+,\d{2}\s€\)\.Načítať všetky/)
    await page.keyboard.press('Escape')
    await expect(panel(page)).toHaveCount(0)
    const spoluPred = await p.spoluSDph.textContent()
    await bod.getByRole('button', { name: /^Načítať všetky/ }).click()
    const hlasenie = page.locator('[data-rz="hlasenie-ponuky"]')
    await expect(hlasenie).toContainText(/^Nové ceny: .+ → .+ \(\+[\d\s\u00a0\u202f]+,\d{2}\s€\)\./)
    await expect(bod).toHaveCount(0)
    await expect(p.spoluSDph).not.toHaveText(spoluPred ?? '')
    await cakajNaUlozenie(page)
    const po = (await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'okna')!
    expect(po.konfig!.ceny[katalog]).toMatchObject({ nakupMj: String(Number(snimka.nakupMj) + 40), priklad: false })
    // Vrátiť – celá verzia jednou zmenou späť
    await hlasenie.getByRole('button', { name: 'Vrátiť' }).click()
    await expect(bod).toBeVisible()
    await expect(p.spoluSDph).toHaveText(spoluPred ?? '')
    await cakajNaUlozenie(page)
    expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'okna')!.konfig!.ceny[katalog]).toMatchObject({ nakupMj: snimka.nakupMj, priklad: true })

    // konfigurátor: ⋯ → Načítať aktuálne ceny – oznam menuje zmenu, druhýkrát „Ceny sú aktuálne“
    await otvorDynamicky(page, undefined, 'okna')
    await menu(page, 'Okná', 'Načítať aktuálne ceny z cenníka')
    await expect(lista(page).oznam).toContainText(/Nové ceny: .+ → /)
    await cakajNaUlozenie(page)
    await menu(page, 'Okná', 'Načítať aktuálne ceny z cenníka')
    await expect(lista(page).oznam).toContainText('Ceny sú aktuálne – nič sa nezmenilo.')
    await expect(lista(page).vratit).toHaveCount(0)

    // odoslaná verzia sa nemení – bod nie je
    await sDatabazou((databaza) => databaza.delete(katalogCena).where(and(eq(katalogCena.zdrojPopis, POPIS_CENY), inArray(katalogCena.katalogPolozkaId, [katalog]))))
    await novaCena(katalog, String(Number(snimka.nakupMj) + 80))
    await odosliPoslednuVerziu(id)
    await otvorPonuku(page, id)
    await expect(ponuka(page).stavVerzie).toContainText('uzamknutá ako odoslaná')
    await expect(page.locator('[data-nalez="ceny"]')).toHaveCount(0)
  } finally {
    await zmazCeny()
  }
})
