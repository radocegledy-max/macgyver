import { eq, inArray, like, sql } from 'drizzle-orm'
import { expect, test, type Page } from '@playwright/test'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { katalogCena, katalogPolozka } from '../lib/db/schema/katalog.ts'
import { eur } from '../lib/kalkulacia/format.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { zalozZakazkuZoVzoru, zmazTestovaciuZakazku } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { adresaModulu, prepniPohlad } from './priprava/modul'
import { rozpocetZakazky, zakazkaPodlaNazvu } from './priprava/plan'
import { STAV_PRIHLASENIA } from './priprava/stav'

// Pohľad Konfigurátor (KONCEPT-2 §3): rozpočtár na novej prázdnej zákazke vyberá z cenníka firmy, nepíše. Kroky =
// sekcie, karty cenníka s Pridať / stepperom / z výmery / Pridať ďalšiu / Odobrať, hľadanie naprieč sekciami,
// vlastná položka a uloženie do cenníka (Admin), Len na čítanie, preskok z rozcestníka na položku bez ceny a pohľad
// v adrese (?pohlad=). Súčty sa porovnávajú s enginom nad rozpočtom z databázy – nič natvrdo.

const SANITA = 'baterie-sanita-obklad-dlazba-radiatory'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)

const chyby: string[] = []
const zakazky: string[] = []

test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('console', (sprava) => {
    if (sprava.type() === 'error') chyby.push(sprava.text())
  })
  page.on('pageerror', (chyba) => chyby.push(chyba.message))
})

test.afterEach(async ({ page }) => {
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.close()
  for (const id of zakazky.splice(0)) await zmazTestovaciuZakazku(id)
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

async function sDatabazou<T>(akcia: (db: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const db = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-konfigurator' })
  try {
    return await akcia(db)
  } finally {
    await db.$client.end()
  }
}

const konfigurator = (page: Page) => page.locator('[data-rz="konfigurator"][data-pripravene]')
const vyber = (page: Page) => page.locator('[data-rz="vyber"]')
const krok = (page: Page, nazov: string | RegExp) => page.getByRole('navigation', { name: 'Sekcie konfigurátora' }).getByRole('button', { name: nazov })
const karta = (page: Page, nazov: string) => vyber(page).locator('[data-karta]').filter({ has: page.getByRole('heading', { name: nazov, exact: true }) })
const spat = (page: Page) => page.locator('[data-rz="ovl"]').getByRole('button', { name: /^Späť/ })
const ulozene = (page: Page) => expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene', { timeout: 20_000 })
/** Predaj bez DPH v hlavičke modulu (dl > dt / dd). */
const predajHlavicky = (page: Page) => page.locator('[data-rz="ovl"] header dl > div').filter({ has: page.locator('dt', { hasText: presne('Predaj bez DPH') }) }).locator('dd')

/** Nová prázdna zákazka cez UI (bez AI) – sekcie modulov zo šablóny Správy. */
async function novaZakazka(page: Page, nazov: string): Promise<string> {
  await otvorStranku(page, '/zakazky')
  await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
  const f = page.locator('[data-rz="nova-zakazka"]')
  await f.getByRole('button', { name: 'Prázdna' }).click()
  await f.getByLabel('Názov zákazky').fill(nazov)
  await f.getByRole('button', { name: 'Založiť zákazku' }).click()
  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 })
  const z = await zakazkaPodlaNazvu(nazov)
  if (!z) throw new Error(`Zákazka ${nazov} sa nezaložila.`)
  zakazky.push(z.zakazkaId)
  return z.zakazkaId
}

async function otvorModul(page: Page, kod: string, pohlad: Parameters<typeof adresaModulu>[1] = 'konfigurator') {
  await otvorStranku(page, adresaModulu(kod, pohlad))
  await expect(konfigurator(page)).toBeVisible()
}

/** Predaj modulu z enginu nad rozpočtom zákazky v databáze. */
async function predajZDb(zakazkaId: string, kod: string): Promise<string> {
  const r = await rozpocetZakazky(zakazkaId)
  return vypocitajZakazku(r).moduly[kod]!.predaj.zaokruhlene
}

test.describe('nová prázdna zákazka', () => {
  test('Batérie a sanita: výber troch položiek z dvoch sekcií (jedna z výmery), súčet z cenníka a prirážky, Späť krok po kroku, uloženie', async ({ page }, info) => {
    test.setTimeout(180_000)
    const nazov = `E2E Konfigurátor výber ${info.project.name}`
    const zakazkaId = await novaZakazka(page, nazov)

    // výmera zákazky (stránka Výmery) – z nej sa vezme množstvo dlažby
    await otvorStranku(page, '/vymery')
    await page.getByRole('button', { name: 'Pridať výmeru' }).click()
    const formular = page.locator('[data-rz="nova-vymera"]')
    await formular.getByLabel('Názov').fill('Podlaha kúpeľne')
    await formular.getByLabel(/^Hodnota/).fill('6,5')
    await formular.getByRole('button', { name: 'Pridať výmeru' }).click()
    await expect(page.getByRole('region', { name: 'Podlaha kúpeľne', exact: true })).toBeVisible()
    await ulozene(page)

    await otvorModul(page, SANITA)
    await expect(konfigurator(page)).toHaveAttribute('data-pohlad', 'konfigurator')
    await expect(page).toHaveURL(`/modul/${SANITA}`)
    // prázdny konfigurátor: veta, kroky zo šablóny a cenník prvej sekcie
    await expect(page.getByText('Vyberte z cenníka, čo patrí do ponuky – suma sa počíta sama.')).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Sekcie konfigurátora' }).getByRole('listitem')).toHaveCount(7)
    await expect(krok(page, /^01 Dlažba \/ Obklad/)).toHaveAttribute('aria-current', 'step')
    await expect(krok(page, /^01 Dlažba \/ Obklad/)).toContainText('Nič nevybrané')
    await expect(vyber(page).getByRole('heading', { level: 2 })).toHaveText('Dlažba / Obklad')
    await expect(karta(page, 'Dlažba').getByRole('button', { name: 'Pridať Dlažba' })).toBeVisible()
    // cena z cenníka: predaj / MJ výrazne, nákup a dodávateľ menšie
    await expect(karta(page, 'Dlažba')).toContainText(/33,22\s€\s\/ m²/)
    await expect(karta(page, 'Dlažba')).toContainText(/nákup\s27,68\s€\s·\sIBV/)

    // 1) Dlažba – Pridať (klávesnicou: Enter), potom množstvo z výmery
    await karta(page, 'Dlažba').getByRole('button', { name: 'Pridať Dlažba' }).focus()
    await page.keyboard.press('Enter')
    const dlazba = karta(page, 'Dlažba')
    await expect(dlazba.getByRole('textbox', { name: /^Množstvo \(m²\) – Dlažba/ })).toBeFocused()
    await expect(dlazba.getByRole('textbox', { name: /^Množstvo/ })).toHaveValue('1,00')
    await dlazba.getByRole('button', { name: 'z výmery', exact: true }).click()
    await dlazba.getByRole('group', { name: 'Výmery zákazky' }).getByRole('button', { name: /^Podlaha kúpeľne/ }).click()
    await expect(dlazba).toContainText(/↔ Podlaha kúpeľne\s*6,50\sm²/)
    await expect(dlazba.getByRole('button', { name: 'Zrušiť väzbu na výmeru – Dlažba' })).toBeFocused()

    // 2) Silikón – Pridať, + na steppri (aj kláves +)
    await karta(page, 'Silikón').getByRole('button', { name: 'Pridať Silikón' }).click()
    const silikon = karta(page, 'Silikón')
    const poleSilikonu = silikon.getByRole('textbox', { name: /^Množstvo/ })
    await expect(poleSilikonu).toBeFocused()
    await page.keyboard.press('+')
    await expect(poleSilikonu).toHaveValue('2')
    await silikon.getByRole('button', { name: 'Viac – Silikón' }).click()
    await expect(poleSilikonu).toHaveValue('3')
    await silikon.getByRole('button', { name: 'Menej – Silikón' }).click()
    await expect(poleSilikonu).toHaveValue('2')

    // 3) druhá sekcia – Umývadlo
    await krok(page, /^02 Umývadlá \/ Batérie/).click()
    await expect(krok(page, /^02 Umývadlá/)).toHaveAttribute('aria-current', 'step')
    await expect(krok(page, /^01 Dlažba/)).toContainText(/2\spoložky/)
    await karta(page, 'Umývadlo na dosku').getByRole('button', { name: 'Pridať Umývadlo na dosku' }).click()
    await expect(karta(page, 'Umývadlo na dosku').getByRole('textbox', { name: /^Množstvo/ })).toHaveValue('1')

    // súčet = engine nad uloženým rozpočtom; položky majú cenu z cenníka a odkaz naň
    await ulozene(page)
    const r = await rozpocetZakazky(zakazkaId)
    const m = r.moduly.find((x) => x.kod === SANITA)!
    expect(m.polozky.map((p) => [p.predmet, p.katalogPolozkaId !== null, p.vazba !== null])).toEqual([
      ['Dlažba', true, true],
      ['Silikón', true, false],
      ['Umývadlo na dosku', true, false],
    ])
    expect(m.polozky.map((p) => Number(p.nakupMj))).toEqual([27.683, 7.86, 69.62])
    const predaj = await predajZDb(zakazkaId, SANITA)
    expect(Number(predaj)).toBeGreaterThan(0)
    await expect(predajHlavicky(page)).toHaveText(presne(eur(predaj)))
    // predaj = nákup × množstvo × (1 + prirážka modulu 20 %) – kontrola cez engine aj ručne
    const ocakavany = (27.683 * 6.5 + 7.86 * 2 + 69.62 * 1) * 1.2
    expect(Number(predaj)).toBeCloseTo(ocakavany, 2)
    await expect(page.getByRole('region', { name: 'Súhrn konfigurátora' }).or(page.getByRole('complementary', { name: 'Súhrn konfigurátora' }))).toContainText(
      new RegExp(vyraz(eur(predaj))),
    )

    // Späť krok po kroku (5 krokov: Dlažba, výmera, Silikón, +, +, −, Umývadlo → 7)
    await expect(spat(page)).toContainText('7')
    await spat(page).click()
    await expect(karta(page, 'Umývadlo na dosku').getByRole('button', { name: 'Pridať Umývadlo na dosku' })).toBeVisible()
    await krok(page, /^01 Dlažba/).click()
    await spat(page).click()
    await expect(karta(page, 'Silikón').getByRole('textbox', { name: /^Množstvo/ })).toHaveValue('3')
    await spat(page).click()
    await spat(page).click()
    await expect(karta(page, 'Silikón').getByRole('textbox', { name: /^Množstvo/ })).toHaveValue('1')
    await spat(page).click()
    await expect(karta(page, 'Silikón').getByRole('button', { name: 'Pridať Silikón' })).toBeVisible()
    await spat(page).click()
    await expect(karta(page, 'Dlažba').getByRole('textbox', { name: /^Množstvo/ })).toHaveValue('1,00')
    await spat(page).click()
    await expect(karta(page, 'Dlažba').getByRole('button', { name: 'Pridať Dlažba' })).toBeVisible()
    await expect(spat(page)).toBeDisabled()
    await expect(predajHlavicky(page)).toHaveText(presne(eur('0')))
    await expect(krok(page, /^01 Dlažba/)).toContainText('Nič nevybrané')

    // znova vybrať a po obnovení stránky je výber uložený
    await karta(page, 'Obklad').getByRole('button', { name: 'Pridať Obklad' }).click()
    const poleObkladu = karta(page, 'Obklad').getByRole('textbox', { name: /^Množstvo/ })
    await poleObkladu.fill('12,5')
    await poleObkladu.press('Enter')
    await expect(poleObkladu).toHaveValue('12,50')
    await ulozene(page)
    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(konfigurator(page)).toBeVisible()
    await expect(karta(page, 'Obklad').getByRole('textbox', { name: /^Množstvo/ })).toHaveValue('12,50')
    await expect(krok(page, /^01 Dlažba/)).toContainText(/1\spoložka/)
    await expect(predajHlavicky(page)).toHaveText(presne(eur(await predajZDb(zakazkaId, SANITA))))

    // množstvo 0 položku z ponuky vyradí (Späť ju vráti)
    await karta(page, 'Obklad').getByRole('textbox', { name: /^Množstvo/ }).fill('0')
    await page.keyboard.press('Enter')
    await expect(karta(page, 'Obklad').getByRole('button', { name: 'Pridať Obklad' })).toBeFocused()
    await page.keyboard.press('ControlOrMeta+z')
    await expect(karta(page, 'Obklad').getByRole('textbox', { name: /^Množstvo/ })).toHaveValue('12,50')
    await ulozene(page)
    // nič nepreteká do strany
    expect(await page.locator('[data-rz="ovl-scroll"]').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  })

  test('hľadanie naprieč sekciami, Pridať ďalšiu, Podrobnosti (Esc), Odobrať', async ({ page }, info) => {
    test.setTimeout(120_000)
    const zakazkaId = await novaZakazka(page, `E2E Konfigurátor hľadanie ${info.project.name}`)
    await otvorModul(page, SANITA)
    // hľadanie v celom cenníku modulu – výsledky s názvom sekcie
    await vyber(page).getByRole('searchbox', { name: 'Hľadať v cenníku' }).fill('sapho')
    await expect(vyber(page).getByRole('heading', { level: 2 })).toHaveText('Hľadanie v cenníku')
    await expect(vyber(page).getByRole('heading', { level: 3, name: /^02 · Umývadlá \/ Batérie$/ })).toBeVisible()
    await expect(vyber(page).getByRole('heading', { level: 3, name: /^04 · Vaňa \/ Batéria$/ })).toBeVisible()
    await karta(page, 'Vaňa').getByRole('button', { name: 'Pridať Vaňa' }).click()
    // položka ide do svojej sekcie (krok 04), nie do otvoreného kroku
    await expect(krok(page, /^04 Vaňa \/ Batéria/)).toContainText(/1\spoložka/)
    await expect(krok(page, /^01 Dlažba/)).toContainText('Nič nevybrané')

    // Esc vymaže hľadanie; krok Vaňa
    await vyber(page).getByRole('searchbox', { name: 'Hľadať v cenníku' }).press('Escape')
    await krok(page, /^04 Vaňa/).click()
    const vana = karta(page, 'Vaňa')
    await vana.getByRole('button', { name: 'Pridať ďalšiu Vaňa' }).click()
    await expect(vana.locator('[data-row]')).toHaveCount(2)
    await expect(krok(page, /^04 Vaňa/)).toContainText(/2\spoložky/)

    // Podrobnosti = detail riadku (Esc zavrie, focus ostane na Podrobnosti)
    const podrobnosti = vana.getByRole('button', { name: /^Podrobnosti – Vaňa/ }).first()
    await podrobnosti.click()
    await expect(vana.locator('[data-detail]')).toBeVisible()
    await expect(vana.locator('[data-detail]').getByRole('group', { name: 'Režim ceny' })).toBeVisible()
    await expect(vana.locator('[data-detail]').getByRole('textbox', { name: 'Výkres' })).toBeEditable()
    await page.keyboard.press('Escape')
    await expect(vana.locator('[data-detail]')).toHaveCount(0)
    await expect(podrobnosti).toBeFocused()

    // Odobrať: jedna, potom druhá – karta je znova nevybraná s Pridať
    await vana.getByRole('button', { name: 'Odobrať Vaňa' }).first().click()
    await expect(vana.locator('[data-row]')).toHaveCount(1)
    await vana.getByRole('button', { name: 'Odobrať Vaňa' }).click()
    await expect(vana.getByRole('button', { name: 'Pridať Vaňa' })).toBeFocused()
    await expect(krok(page, /^04 Vaňa/)).toContainText('Nič nevybrané')
    await ulozene(page)
    expect(Number(await predajZDb(zakazkaId, SANITA))).toBe(0)
  })
})

test.describe('vlastná položka (Admin)', () => {
  test.use({ storageState: STAV_PRIHLASENIA.admin })
  const ZACIATOK = 'E2E vlastná položka'
  test.afterAll(async () => {
    await sDatabazou((db) => db.delete(katalogPolozka).where(like(katalogPolozka.nazov, `${ZACIATOK}%`)))
  })

  test('našepkávanie z cenníka firmy, nová položka mimo cenníka, Uložiť do cenníka a Uložiť aj do cenníka', async ({ page }, info) => {
    test.setTimeout(150_000)
    const zakazkaId = await novaZakazka(page, `E2E Konfigurátor vlastná ${info.project.name}`)
    await otvorModul(page, SANITA)
    // sekcia, ktorú cenník nemá: veta a pre Admina odkaz do Správy → Cenník (existujúca obrazovka)
    await page.getByRole('navigation', { name: 'Sekcie konfigurátora' }).getByRole('button', { name: 'Pridať sekciu' }).click()
    await page.getByRole('textbox', { name: 'Názov sekcie' }).fill('Montáž na mieru')
    await page.getByRole('textbox', { name: 'Názov sekcie' }).press('Enter')
    await expect(krok(page, /^08 Montáž na mieru/)).toHaveAttribute('aria-current', 'step')
    await expect(vyber(page)).toContainText('V tejto sekcii zatiaľ nie je nič z cenníka.')
    const doplnit = vyber(page).getByRole('link', { name: 'Doplniť cenník' })
    await expect(doplnit).toHaveAttribute('href', '/sprava/cennik')
    await spat(page).click()
    await expect(krok(page, /Montáž na mieru/)).toHaveCount(0)
    await krok(page, /^07 Doplnky/).click()
    const vlastna = vyber(page).getByRole('textbox', { name: 'Vlastná položka', exact: true })

    // našepkávanie z cenníka celej firmy – položka iného modulu
    await vlastna.fill('penetrovanie')
    const navrhy = vyber(page).getByRole('list', { name: 'Návrhy z cenníka' })
    await expect(navrhy.getByRole('button', { name: /Stavba – práca/ }).first()).toBeVisible()

    // nič nesedí → Pridať ako novú položku
    const meno1 = `${ZACIATOK} zrkadlo ${info.project.name}`
    await vlastna.fill(meno1)
    await vyber(page).getByRole('button', { name: `Pridať ako novú položku „${meno1}“` }).click()
    const novaForm = vyber(page).getByRole('form', { name: 'Nová položka' })
    await expect(novaForm.getByRole('textbox', { name: 'Názov' })).toBeFocused()
    await expect(novaForm.getByRole('textbox', { name: 'Názov' })).toHaveValue(meno1)
    await novaForm.getByRole('combobox', { name: 'MJ' }).selectOption('ks')
    await novaForm.getByRole('textbox', { name: /^Množstvo/ }).fill('2')
    await novaForm.getByRole('textbox', { name: 'Nákup / MJ (€)' }).fill('15')
    await novaForm.getByRole('button', { name: 'Pridať položku' }).click()
    const mimo = vyber(page).locator('[data-karta-mimo]').filter({ hasText: meno1 })
    await expect(mimo).toContainText('mimo cenníka')
    await expect(mimo.getByRole('textbox', { name: /^Množstvo/ })).toHaveValue('2')
    // predaj = 15 × 2 × 1,2
    await expect(mimo).toContainText(new RegExp(vyraz(eur('36'))))

    // Uložiť do cenníka → položka cenníka v sekcii Doplnky, karta už nie je mimo cenníka
    await mimo.getByRole('button', { name: 'Uložiť do cenníka' }).click()
    await expect(karta(page, meno1)).toBeVisible({ timeout: 20_000 })
    await expect(vyber(page).locator('[data-karta-mimo]').filter({ hasText: meno1 })).toHaveCount(0)
    await expect(karta(page, meno1).getByRole('textbox', { name: /^Množstvo/ })).toHaveValue('2')

    // Uložiť aj do cenníka priamo pri pridaní
    const meno2 = `${ZACIATOK} vešiak ${info.project.name}`
    await vlastna.fill(meno2)
    await vyber(page).getByRole('button', { name: `Pridať ako novú položku „${meno2}“` }).click()
    await novaForm.getByRole('textbox', { name: 'Nákup / MJ (€)' }).fill('8,40')
    await novaForm.getByRole('checkbox', { name: 'Uložiť aj do cenníka' }).check()
    await novaForm.getByRole('button', { name: 'Pridať položku' }).click()
    await expect(vyber(page).getByRole('status').filter({ hasText: 'Položka je uložená aj v cenníku.' })).toBeVisible({ timeout: 20_000 })
    await expect(karta(page, meno2)).toBeVisible()
    await ulozene(page)

    const ulozeneVCenniku = await sDatabazou((db) =>
      db.select({ nazov: katalogPolozka.nazov, sekcia: katalogPolozka.sekcia, modul: katalogPolozka.modulKod }).from(katalogPolozka).where(inArray(katalogPolozka.nazov, [meno1, meno2])),
    )
    expect(ulozeneVCenniku.sort((a, b) => a.nazov.localeCompare(b.nazov))).toEqual(
      [meno1, meno2].sort((a, b) => a.localeCompare(b)).map((n) => ({ nazov: n, sekcia: 'Doplnky', modul: SANITA })),
    )
    const r = await rozpocetZakazky(zakazkaId)
    expect(r.moduly.find((m) => m.kod === SANITA)!.polozky.every((p) => p.katalogPolozkaId !== null)).toBe(true)
  })
})

test.describe('Uložiť do cenníka – Rozpočtár áno, Čitateľ nie', () => {
  const ZACIATOK = 'E2E rozpočtár do cenníka'
  test.afterAll(async () => {
    await sDatabazou((db) => db.delete(katalogPolozka).where(like(katalogPolozka.nazov, `${ZACIATOK}%`)))
  })

  test('Rozpočtár uloží položku mimo cenníka do cenníka; Čitateľ akciu nevidí', async ({ page, browser }, info) => {
    test.setTimeout(150_000)
    const zakazkaId = await novaZakazka(page, `E2E Konfigurátor rozpočtár cenník ${info.project.name}`)
    await otvorModul(page, SANITA)
    await krok(page, /^07 Doplnky/).click()
    const vlastna = vyber(page).getByRole('textbox', { name: 'Vlastná položka', exact: true })
    const formular = vyber(page).getByRole('form', { name: 'Nová položka' })
    const pridajNovu = async (meno: string, nakup: string) => {
      await vlastna.fill(meno)
      await vyber(page).getByRole('button', { name: `Pridať ako novú položku „${meno}“` }).click()
      await formular.getByRole('textbox', { name: 'Nákup / MJ (€)' }).fill(nakup)
      await formular.getByRole('button', { name: 'Pridať položku' }).click()
      await expect(vyber(page).locator('[data-karta-mimo]').filter({ hasText: meno })).toBeVisible()
    }
    const ulozena = `${ZACIATOK} háčik ${info.project.name}`
    const mimo = `${ZACIATOK} lišta ${info.project.name}`
    await pridajNovu(ulozena, '4')
    // Rozpočtár: „Uložiť aj do cenníka“ aj „Uložiť do cenníka“ ponúknuté
    await vlastna.fill(mimo)
    await vyber(page).getByRole('button', { name: `Pridať ako novú položku „${mimo}“` }).click()
    await expect(formular.getByRole('checkbox', { name: 'Uložiť aj do cenníka' })).toBeVisible()
    await formular.getByRole('textbox', { name: 'Nákup / MJ (€)' }).fill('3')
    await formular.getByRole('button', { name: 'Pridať položku' }).click()
    const kartaUlozenej = vyber(page).locator('[data-karta-mimo]').filter({ hasText: ulozena })
    await kartaUlozenej.getByRole('button', { name: 'Uložiť do cenníka' }).click()
    await expect(karta(page, ulozena)).toBeVisible({ timeout: 20_000 })
    await expect(vyber(page).locator('[data-karta-mimo]').filter({ hasText: mimo })).toContainText('mimo cenníka')
    await ulozene(page)
    const vCenniku = await sDatabazou((db) => db.select({ nazov: katalogPolozka.nazov }).from(katalogPolozka).where(like(katalogPolozka.nazov, `${ZACIATOK}%`)))
    expect(vCenniku.map((x) => x.nazov)).toEqual([ulozena])

    // Čitateľ tej istej zákazky: položka mimo cenníka bez akcie (a bez označenia), žiadne ovládanie
    const citatel = await browser.newContext({ storageState: STAV_PRIHLASENIA.citatel, baseURL: info.project.use.baseURL, viewport: page.viewportSize(), locale: 'sk-SK' })
    const stranka = await citatel.newPage()
    try {
      await otvorStranku(stranka, `/zakazky/${zakazkaId}/otvorit`)
      await otvorStranku(stranka, adresaModulu(SANITA, 'konfigurator'))
      await expect(konfigurator(stranka)).toBeVisible()
      await krok(stranka, /^07 Doplnky/).click()
      await expect(vyber(stranka).locator('[data-karta-mimo]').filter({ hasText: mimo })).toBeVisible()
      await expect(vyber(stranka).getByRole('button', { name: /Uložiť do cenníka|Aktualizovať cenník/ })).toHaveCount(0)
      await expect(vyber(stranka)).not.toContainText('mimo cenníka')
    } finally {
      await citatel.close()
    }
  })
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('Čitateľ: kroky a vybrané položky bez ovládania, Podrobnosti iba na čítanie', async ({ page }) => {
    await otvorModul(page, SANITA)
    await expect(page.getByRole('status').filter({ hasText: 'Máte prístup iba na čítanie' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Sekcie konfigurátora' }).getByRole('listitem')).toHaveCount(7)
    await expect(krok(page, /^01 Dlažba/)).toHaveAttribute('aria-current', 'step')
    await expect(vyber(page).locator('[data-row]').first()).toBeVisible()
    for (const nazov of [/^Pridať/, /^Odobrať/, /^Viac –/, /^Menej –/, 'z výmery', 'Pridať sekciu']) {
      await expect(konfigurator(page).getByRole('button', { name: nazov })).toHaveCount(0)
    }
    await expect(vyber(page).getByRole('searchbox')).toHaveCount(0)
    await expect(vyber(page).getByRole('textbox', { name: 'Vlastná položka', exact: true })).toHaveCount(0)
    await expect(vyber(page).locator('input:not([readonly]), textarea:not([readonly])')).toHaveCount(0)
    await vyber(page).getByRole('button', { name: /^Podrobnosti/ }).first().click()
    await expect(vyber(page).locator('[data-detail]')).toBeVisible()
    await expect(vyber(page).locator('[data-detail] input:not([readonly])')).toHaveCount(0)
  })
})

test.describe('preskoky a pohľady', () => {
  let zakazkaId = ''
  test.beforeEach(async ({}, info) => {
    zakazkaId = await zalozZakazkuZoVzoru(`E2E Konfigurátor preskok ${info.project.name}`)
    zakazky.push(zakazkaId)
  })

  test('kontrola pred odoslaním (Ponuka) otvorí Konfigurátor na kroku položky bez ceny, zvýrazní ju a dá focus do Nákup / MJ', async ({ page }) => {
    test.setTimeout(90_000)
    await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
    await expect(page).toHaveURL(/\/$/)
    await otvorStranku(page, '/ponuka')
    await page.locator('[data-rz="brzdy-ponuky"]').getByRole('button', { name: /^Doplniť – Stavba – práca/ }).click()
    await expect(page).toHaveURL('/modul/stavba-praca')
    await expect(konfigurator(page)).toHaveAttribute('data-pohlad', 'konfigurator')
    await expect(krok(page, /^02 Práce murárske/)).toHaveAttribute('aria-current', 'step')
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-k')?.slice(0, 2) ?? null)).toBe('c:')
    const riadok = page.locator('[data-row]').filter({ has: page.locator(':focus') })
    await expect(riadok).toBeInViewport()
    await expect(riadok.locator('[data-detail]')).toBeVisible()
    // doplnenie ceny zníži počet bez ceny v kroku aj v hlavičke
    await page.keyboard.type('12')
    await page.keyboard.press('Enter')
    await expect(krok(page, /^02 Práce murárske/)).not.toContainText('bez ceny')
    await expect(page.locator('[data-rz="ovl"]').getByRole('button', { name: /^3 položky bez ceny/ })).toBeVisible()
    // štítok v hlavičke skočí na ďalšiu položku bez ceny – krok Montáž dverí
    await page.locator('[data-rz="ovl"]').getByRole('button', { name: /^3 položky bez ceny/ }).click()
    await expect(krok(page, /^03 Montáž dverí/)).toHaveAttribute('aria-current', 'step')
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-k')?.slice(0, 2) ?? null)).toBe('c:')
    await ulozene(page)
  })

  test('nová cena v cenníku sa v otvorenom konfigurátore ukáže po návrate na kartu – bez obnovenia stránky, hľadanie ostane', async ({ page }) => {
    test.setTimeout(60_000)
    await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
    await otvorModul(page, 'svietidla')
    const nazov = 'Závesné stropné – IDEAL LUX 232690 A-LINE SP1 D13'
    const hladat = vyber(page).getByRole('searchbox', { name: 'Hľadať v cenníku' })
    await hladat.fill('IDEAL LUX 232690')
    const k = karta(page, nazov)
    await expect(k).toBeVisible()
    await expect(k).not.toContainText(/nákup 77,70\s€/)
    // Admin medzitým v Správe zapíše novú cenu (tu priamo v DB, platí od dnes)
    const cenaId = await sDatabazou(async (db) => {
      const [p] = await db.select({ id: katalogPolozka.id }).from(katalogPolozka).where(eq(katalogPolozka.nazov, nazov))
      const [c] = await db
        .insert(katalogCena)
        .values({ katalogPolozkaId: p!.id, platnostOd: sql`(now() at time zone 'Europe/Bratislava')::date`, nakupMj: '77.7', zdroj: 'rucne' })
        .returning({ id: katalogCena.id })
      return c!.id
    })
    try {
      // bez návratu na kartu ostáva cenník z otvorenia stránky
      await page.waitForTimeout(1_200)
      await expect(k).not.toContainText(/nákup 77,70\s€/)
      // návrat na kartu prehliadača (viditeľnosť) cenník obnoví
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
      await expect(k).toContainText(/nákup 77,70\s€/)
      await expect(hladat).toHaveValue('IDEAL LUX 232690')
    } finally {
      await sDatabazou((db) => db.delete(katalogCena).where(eq(katalogCena.id, cenaId)))
    }
  })

  test('súhrn vpravo nikdy nie je pod tlačidlom asistenta (1440 × 900, 1280 × 720, 1920 × 1080, pri každom posune) a dá sa v ňom na všetko kliknúť', async ({ page }) => {
    test.skip(test.info().project.name !== 'desk-1440', 'okná od 1 280 px nastaví test sám')
    test.setTimeout(90_000)
    await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
    const suhrn = page.locator('[data-rz="suhrn-konfiguratora"]')
    const fab = page.locator('[data-rz="fab"]')
    const posun = page.locator('[data-rz="ovl-scroll"]')
    /** súhrn a tlačidlo asistenta sa prekrývajú (aj o 1 px) */
    const prekryva = () =>
      page.evaluate(() => {
        const r = document.querySelector('[data-rz="suhrn-konfiguratora"]')!.getBoundingClientRect()
        const t = document.querySelector('[data-rz="fab"]')!.getBoundingClientRect()
        return r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top
      })
    for (const [sirka, vyska] of [[1440, 900], [1280, 720], [1920, 1080]] as const) {
      await page.setViewportSize({ width: sirka, height: vyska })
      await otvorModul(page, 'stavba-praca')
      await expect(suhrn).toBeVisible()
      await expect(fab).toBeVisible()
      const koniec = await posun.evaluate((el) => el.scrollHeight - el.clientHeight)
      for (const y of [0, 30, 100, 250, 600, koniec]) {
        await posun.evaluate((el, y) => el.scrollTo(0, y), y)
        await expect.poll(prekryva, { message: `${sirka} × ${vyska}, posun ${y} px` }).toBe(false)
      }
      // pri prvom zobrazení (posun 0) sa dá kliknúť aj na spodok súhrnu – náhľad tohto konfigurátora
      await posun.evaluate((el) => el.scrollTo(0, 0))
      await expect.poll(prekryva).toBe(false)
      await suhrn.getByRole('button', { name: 'Náhľad tohto konfigurátora' }).click()
      await expect(konfigurator(page)).toHaveAttribute('data-pohlad', 'klient')
    }
  })

  test('prepínanie pohľadov a adresa ?pohlad=', async ({ page }) => {
    test.setTimeout(90_000)
    await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
    await otvorModul(page, 'svietidla')
    await expect(konfigurator(page)).toHaveAttribute('data-pohlad', 'konfigurator')
    await prepniPohlad(page, 'tabulka')
    await expect(page).toHaveURL('/modul/svietidla?pohlad=tabulka')
    await expect(page.locator('[data-sec]')).toHaveCount(1)
    await prepniPohlad(page, 'klient')
    await expect(page).toHaveURL('/modul/svietidla?pohlad=klient')
    await expect(page.locator('[data-rz="nahlad-pre-klienta"]')).toBeVisible()
    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(konfigurator(page)).toHaveAttribute('data-pohlad', 'klient')
    await otvorModul(page, 'svietidla', 'tabulka')
    await expect(konfigurator(page)).toHaveAttribute('data-pohlad', 'tabulka')
    await prepniPohlad(page, 'konfigurator')
    await expect(page).toHaveURL('/modul/svietidla')
    // súhrn: Ponuka pre klienta vedie na obrazovku Ponuka, náhľad prepne na Pre klienta
    await expect(page.getByRole('link', { name: /^Ponuka pre klienta/ })).toHaveAttribute('href', '/ponuka')
    // náhľad tohto konfigurátora zo súhrnu (od 1 024 px; užšie je iba prepínač pohľadu)
    if ((page.viewportSize()?.width ?? 0) >= 1024) await page.getByRole('button', { name: /^Náhľad/ }).click()
    else await prepniPohlad(page, 'klient')
    await expect(konfigurator(page)).toHaveAttribute('data-pohlad', 'klient')
    await expect(page).toHaveURL('/modul/svietidla?pohlad=klient')
  })
})
