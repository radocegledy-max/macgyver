import { and, eq, like } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { dodavatel, katalogCena, katalogPolozka } from '../lib/db/schema/katalog.ts'
import { nastavenia } from '../lib/db/schema/nastavenia.ts'
import { modul, verziaRozpoctu } from '../lib/db/schema/rozpocet.ts'
import { nastavenieModulu } from '../lib/db/schema/sprava.ts'
import { zakazka } from '../lib/db/schema/zakazka.ts'
import { obnovNastavenia } from './priprava/databaza'
import { pockajNaHydrataciu } from './priprava/hydratacia'
import { nazovZakazky, prihlasenyAko, upracZakazky, zalozZakazkuVUi } from './priprava/k4'
import { iba1440, menuSpravy, otvorSpravu, overBezPretecenia, panelSpravy, sledujChyby } from './priprava/k4-sprava'
import { expect, test } from './priprava/test'

/**
 * Správa · Ceny a prirážky v Koncepte 3 (§4.7, iba Admin): štyri časti pod nadpismi – Spoločné prirážky a DPH (jeden
 * formulár, hlášky pri poliach), Prirážky konfigurátorov (tabuľka 18 riadkov, uloženie v riadku, chyba pri poli,
 * prázdne = spoločná), Rabaty dodávateľov (za jedným klikom, uloženie v riadku – to isté pole v Dodávateľoch) a Stará
 * cena (počet dotknutých cien naživo, odkaz do Položiek a cien). Rozpočtár ani Čitateľ obrazovku nevidia. Test po sebe
 * vráti nastavenia, prirážky konfigurátorov, rabaty a dátumy cien priamo v databáze.
 */

async function sDatabazou<T>(akcia: (db: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST as string
  overTestovaciuDatabazu(adresa)
  const db = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
  try {
    return await akcia(db)
  } finally {
    await db.$client.end()
  }
}

const LAMINAT = 'Podlaha laminátová HOME Classic%'
const ZAKLAD = 'K4 ceny a prirážky'
let prirazky: { kod: string; p: string | null; m: string | null }[] = []
let rabaty: { id: string; r: string | null }[] = []
let ceny: { id: string; od: string }[] = []

test.beforeAll(async () => {
  await sDatabazou(async (db) => {
    prirazky = await db.select({ kod: nastavenieModulu.modulKod, p: nastavenieModulu.predvolenaPrirazka, m: nastavenieModulu.minimalnaPrirazka }).from(nastavenieModulu)
    rabaty = await db.select({ id: dodavatel.id, r: dodavatel.predvolenyRabat }).from(dodavatel)
    ceny = await db
      .select({ id: katalogCena.id, od: katalogCena.platnostOd })
      .from(katalogCena)
      .innerJoin(katalogPolozka, eq(katalogPolozka.id, katalogCena.katalogPolozkaId))
      .where(like(katalogPolozka.nazov, LAMINAT))
  })
})

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
  await obnovNastavenia()
  await sDatabazou(async (db) => {
    await db.update(nastavenia).set({ staraCenaMesiacov: null }).where(eq(nastavenia.id, 1))
    for (const r of prirazky) await db.update(nastavenieModulu).set({ predvolenaPrirazka: r.p, minimalnaPrirazka: r.m }).where(eq(nastavenieModulu.modulKod, r.kod))
    for (const r of rabaty) await db.update(dodavatel).set({ predvolenyRabat: r.r }).where(eq(dodavatel.id, r.id))
    for (const c of ceny) await db.update(katalogCena).set({ platnostOd: c.od }).where(eq(katalogCena.id, c.id))
  })
})

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('časti pod nadpismi, formuláre a tabuľky v boxoch; Spoločné prirážky a DPH v jednom formulári s hláškou pri poli', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    const chyby = sledujChyby(page)
    await otvorSpravu(page, 'ceny')
    await pockajNaHydrataciu(page)
    for (const nadpis of ['Spoločné prirážky a DPH', 'Prirážky konfigurátorov', 'Rabaty dodávateľov', 'Stará cena']) {
      await expect(page.getByRole('heading', { level: 2, name: nadpis, exact: true })).toBeVisible()
    }
    await expect(page.locator('[data-rz="prirazky-konfiguratorov"] [data-konfigurator]')).toHaveCount(18)
    // žiadne hlavné (plné akcentové) tlačidlo – formuláre ukladajú vedľajšie tlačidlá
    await expect(page.getByRole('main').locator('button.bg-accent')).toHaveCount(0)

    const formular = page.getByRole('form', { name: 'Spoločné prirážky a DPH' })
    // formulár v boxe (biela plocha, rámik, polomer 12 px); tri polia vedľa seba
    expect(await formular.evaluate((el) => getComputedStyle(el).borderRadius)).toBe('12px')
    const [prve, tretie] = await Promise.all([formular.getByLabel('Predvolená prirážka').boundingBox(), formular.getByLabel('Sadzba DPH').boundingBox()])
    expect(Math.round(prve?.y ?? 0)).toBe(Math.round(tretie?.y ?? 1))
    await expect(formular.getByLabel('Sadzba DPH')).toHaveValue('23')
    // neplatná sadzba: hláška pri poli, focus naň, nič sa neuloží
    await formular.getByLabel('Sadzba DPH').fill('abc')
    await expect(formular.locator('[data-rz="neulozene"]')).toBeVisible()
    await formular.getByRole('button', { name: 'Uložiť prirážky a DPH' }).click()
    await expect(formular.getByLabel('Sadzba DPH')).toHaveAttribute('aria-invalid', 'true')
    await expect(formular.getByLabel('Sadzba DPH')).toBeFocused()
    await formular.getByLabel('Sadzba DPH').fill('23')
    await formular.getByLabel('Minimálna prirážka').fill('15')
    await formular.getByRole('button', { name: 'Uložiť prirážky a DPH' }).click()
    await expect(formular.getByRole('status').filter({ hasText: 'Spoločné prirážky a DPH sú uložené.' })).toBeVisible()
    await expect(formular.locator('[data-rz="neulozene"]')).toHaveCount(0)
    // popis tabuľky konfigurátorov ukáže novú spoločnú hodnotu
    await expect(page.locator('#konfiguratory')).toContainText(/minimum 15\s%/)
    expect((await sDatabazou((db) => db.select({ m: nastavenia.minimalnaPrirazka }).from(nastavenia).where(eq(nastavenia.id, 1))))[0]?.m).toMatch(/^0\.15/)

    // bez zmeny: „Nič sa nezmenilo.“; späť bez minima
    await formular.getByRole('button', { name: 'Uložiť prirážky a DPH' }).click()
    await expect(formular.getByRole('status').filter({ hasText: 'Nič sa nezmenilo.' })).toBeVisible()
    await formular.getByLabel('Minimálna prirážka').fill('')
    await formular.getByRole('button', { name: 'Uložiť prirážky a DPH' }).click()
    await expect(formular.getByRole('status').filter({ hasText: 'Spoločné prirážky a DPH sú uložené.' })).toBeVisible()
    await expect(page.locator('#konfiguratory')).toContainText('minimum bez kontroly')
    expect(chyby).toEqual([])
  })

  test('prirážky konfigurátorov v tabuľke: uloženie v riadku, chyba pri poli, Esc vráti hodnotu, prázdne = spoločná', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    await otvorSpravu(page, 'ceny')
    await pockajNaHydrataciu(page)
    const tabulka = page.locator('[data-rz="prirazky-konfiguratorov"]')
    const riadok = tabulka.locator('[data-konfigurator="podlaha"]')
    await expect(riadok.getByRole('link', { name: 'Podlaha' })).toHaveAttribute('href', '/sprava/konfiguratory/podlaha')
    const minimum = riadok.getByLabel('Minimálna prirážka – Podlaha')
    await minimum.fill('veľa')
    await minimum.press('Enter')
    await expect(minimum).toHaveAttribute('aria-invalid', 'true')
    await expect(minimum).toHaveAccessibleDescription(/Minimálna prirážka musí byť od 0 do 1\s000\s%/)
    // Esc vráti uloženú (prázdnu) hodnotu
    await minimum.press('Escape')
    await expect(minimum).toHaveValue('')
    await minimum.fill('30')
    await minimum.press('Tab')
    await expect(tabulka.getByRole('status')).toContainText(/Podlaha: minimálna prirážka 30,0\s%/)
    await expect(page.locator('[data-rz="pocet-vlastnych"]')).toContainText('vlastnú hodnotu')
    await expect
      .poll(async () => (await sDatabazou((db) => db.select({ m: nastavenieModulu.minimalnaPrirazka }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, 'podlaha'))))[0]?.m)
      .toMatch(/^0\.3/)
    // po obnovení stránky ostane uložené
    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(riadok.getByLabel('Minimálna prirážka – Podlaha')).toHaveValue('30')
    await riadok.getByLabel('Minimálna prirážka – Podlaha').fill('')
    await riadok.getByLabel('Minimálna prirážka – Podlaha').press('Enter')
    await expect(tabulka.getByRole('status')).toContainText('Podlaha: minimálna prirážka je spoločná.')
  })

  test('rabat dodávateľa: tabuľka za jedným klikom, uloženie v riadku; to isté pole v Dodávateľoch', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    const [polozka] = await sDatabazou((db) =>
      db
        .select({ dodavatelId: katalogPolozka.dodavatelId, dodavatel: dodavatel.nazov })
        .from(katalogPolozka)
        .innerJoin(dodavatel, eq(dodavatel.id, katalogPolozka.dodavatelId))
        .where(like(katalogPolozka.nazov, LAMINAT)),
    )
    if (!polozka) throw new Error('Položka s dodávateľom chýba.')
    await otvorSpravu(page, 'ceny')
    await pockajNaHydrataciu(page)
    await expect(page.locator('[data-rz="pocet-rabatov"]')).toContainText(/aktívn/)
    await expect(page.locator('[data-rz="rabaty-dodavatelov"]')).toHaveCount(0)
    const zobrazit = page.getByRole('button', { name: 'Zobraziť rabaty' })
    await expect(zobrazit).toHaveAttribute('aria-expanded', 'false')
    await zobrazit.click()
    await expect(page.getByRole('button', { name: 'Skryť rabaty' })).toHaveAttribute('aria-expanded', 'true')
    const rabaty = page.locator('[data-rz="rabaty-dodavatelov"]')
    const pole = rabaty.locator(`[data-dodavatel="${polozka.dodavatelId}"]`).getByLabel(`Rabat – ${polozka.dodavatel}`)
    await pole.fill('12')
    await pole.press('Enter')
    await expect(rabaty.getByRole('status')).toContainText(new RegExp(`${polozka.dodavatel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: rabat 12,0\\s%`))

    await otvorSpravu(page, 'dodavatelia')
    await pockajNaHydrataciu(page)
    await page.locator(`[data-dodavatel="${polozka.dodavatel}"]`).getByRole('button').click()
    await expect(panelSpravy(page, polozka.dodavatel).getByLabel('Predvolený rabat')).toHaveValue('12')
  })

  test('stará cena: počet dotknutých cien naživo, hláška pri poli, uloženie a vypnutie; odkaz do Položiek a cien', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    await sDatabazou(async (db) => {
      for (const c of ceny) await db.update(katalogCena).set({ platnostOd: '2024-01-15' }).where(eq(katalogCena.id, c.id))
    })
    await otvorSpravu(page, 'ceny')
    await pockajNaHydrataciu(page)
    const formular = page.getByRole('form', { name: 'Upozornenie na starú cenu' })
    const pocet = page.locator('[data-rz="pocet-starych-cien"]')
    const mesiacov = formular.getByLabel('Upozorniť na cenu staršiu než')
    await expect(pocet).toHaveText('Upozornenie je vypnuté.')
    await mesiacov.fill('6')
    await expect(pocet).toContainText(/Dnes by sa to týkalo [1-9]\d*\spolož/)
    await mesiacov.fill('0')
    await expect(pocet).toHaveText('Zadajte počet mesiacov.')
    await formular.getByRole('button', { name: 'Uložiť upozornenie' }).click()
    await expect(mesiacov).toHaveAttribute('aria-invalid', 'true')
    await expect(mesiacov).toBeFocused()
    await mesiacov.fill('6')
    await formular.getByRole('button', { name: 'Uložiť upozornenie' }).click()
    await expect(formular.getByRole('status').filter({ hasText: 'Upozornenie na starú cenu je uložené.' })).toBeVisible()
    expect((await sDatabazou((db) => db.select({ m: nastavenia.staraCenaMesiacov }).from(nastavenia).where(eq(nastavenia.id, 1))))[0]?.m).toBe(6)

    await mesiacov.fill('')
    await formular.getByRole('button', { name: 'Uložiť upozornenie' }).click()
    await expect(formular.getByRole('status').filter({ hasText: 'Upozornenie na starú cenu je vypnuté.' })).toBeVisible()
    expect((await sDatabazou((db) => db.select({ m: nastavenia.staraCenaMesiacov }).from(nastavenia).where(eq(nastavenia.id, 1))))[0]?.m).toBeNull()

    const odkaz = page.locator('[data-rz="odkaz-do-cennika"]').getByRole('link', { name: 'Položkách a cenách' })
    await expect(odkaz).toHaveAttribute('href', '/sprava/cennik')
  })
})

test.describe('Admin – nová zákazka', () => {
  test.use(prihlasenyAko('admin'))

  test('sadzba DPH a prirážka konfigurátora zo Správy sa použijú v novej zákazke (existujúce sa nemenia)', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    test.slow()
    await otvorSpravu(page, 'ceny')
    await pockajNaHydrataciu(page)
    const formular = page.getByRole('form', { name: 'Spoločné prirážky a DPH' })
    await formular.getByLabel('Sadzba DPH').fill('20')
    await formular.getByRole('button', { name: 'Uložiť prirážky a DPH' }).click()
    await expect(formular.getByRole('status').filter({ hasText: 'Spoločné prirážky a DPH sú uložené.' })).toBeVisible()
    const prirazka = page.locator('[data-rz="prirazky-konfiguratorov"] [data-konfigurator="podlaha"]').getByLabel('Predvolená prirážka – Podlaha')
    await prirazka.fill('35')
    await prirazka.press('Enter')
    await expect(page.locator('[data-rz="prirazky-konfiguratorov"]').getByRole('status')).toContainText(/Podlaha: prirážka 35,0\s%/)

    const nazov = nazovZakazky(ZAKLAD, testInfo)
    await zalozZakazkuVUi(page, { nazov })
    const [nova] = await sDatabazou((db) =>
      db
        .select({ dph: verziaRozpoctu.sadzbaDph, prirazka: modul.prirazka })
        .from(zakazka)
        .innerJoin(verziaRozpoctu, eq(verziaRozpoctu.zakazkaId, zakazka.id))
        .innerJoin(modul, and(eq(modul.verziaId, verziaRozpoctu.id), eq(modul.kod, 'podlaha')))
        .where(eq(zakazka.nazov, nazov)),
    )
    expect(Number(nova?.dph)).toBe(0.2)
    expect(Number(nova?.prirazka)).toBe(0.35)
    // vzorová zákazka si svoju sadzbu nechala
    const [vzor] = await sDatabazou((db) =>
      db
        .select({ dph: verziaRozpoctu.sadzbaDph })
        .from(zakazka)
        .innerJoin(verziaRozpoctu, eq(verziaRozpoctu.zakazkaId, zakazka.id))
        .where(eq(zakazka.nazov, 'VZOR – s klimatizáciami')),
    )
    expect(Number(vzor?.dph)).toBe(0.23)
  })
})

for (const [nazov, rola] of [
  ['Rozpočtár', 'rozpoctar'],
  ['Len na čítanie', 'citatel'],
] as const) {
  test.describe(nazov, () => {
    test.use(prihlasenyAko(rola))

    test('Ceny a prirážky nevidí (ani v menu Správy)', async ({ page }, testInfo) => {
      test.skip(!iba1440(testInfo.project.name), 'oprávnenie nezávisí od šírky okna')
      await otvorSpravu(page, 'ceny')
      await expect(page.getByText('Nemáte oprávnenie')).toBeVisible()
      await expect(page.locator('#spolocne')).toHaveCount(0)
      await expect(menuSpravy(page).getByRole('link', { name: 'Ceny a prirážky' })).toHaveCount(0)
    })
  })
}

test.describe('rozloženie', () => {
  test.use(prihlasenyAko('admin'))

  test('stránka nepreteká; tabuľka konfigurátorov sa na úzkej obrazovke posúva vo vlastnom boxe', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorSpravu(page, 'ceny')
    await pockajNaHydrataciu(page)
    await expect(page.locator('[data-rz="prirazky-konfiguratorov"] [data-konfigurator]')).toHaveCount(18)
    await overBezPretecenia(page)
    // posuvný box tabuľky (časť stránky s tým istým nadpisom je tiež „region“)
    const box = page.locator('[data-rz="prirazky-konfiguratorov"]').getByRole('region', { name: 'Tabuľka prirážok konfigurátorov' })
    await expect(box).toBeVisible()
    if ((page.viewportSize()?.width ?? 0) < 768) {
      expect(await box.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
    }
    // polia v riadku majú cieľ dotyku aspoň 44 px
    const pole = page.getByLabel('Predvolená prirážka – Podlaha')
    expect((await pole.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
    expect(chyby).toEqual([])
  })
})
