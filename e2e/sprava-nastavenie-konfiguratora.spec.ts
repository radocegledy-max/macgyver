import type { Page } from '@playwright/test'
import { eq } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { katalogPolozka } from '../lib/db/schema/katalog.ts'
import { nastavenieModulu } from '../lib/db/schema/sprava.ts'
import { archivujZakazkyPodlaNazvu, zalozZakazkuZoVzoru, zmazTestovaciuZakazku } from './priprava/databaza'
import { otvorStranku } from './priprava/hydratacia'
import { rozpocetZakazky, zakazkaPodlaNazvu } from './priprava/plan'
import { STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Správa · Konfigurátory · jeden konfigurátor (KONCEPT-2 §7.2, iba Admin): zo zoznamu na stránku konfigurátora,
 * popis na dlaždici, predvolené poznámky, termín a splátky v novej prázdnej zákazke (existujúca sa nezmení),
 * minimálna prirážka konfigurátora v upozornení zákazky, cenník konfigurátora (ten istý zoznam a panel ako Cenník),
 * skratky z pohľadu Konfigurátor (iba Admin) a oprávnenia. Nastavenia konfigurátorov test po sebe vráti priamo
 * v databáze (aj keď zlyhá).
 */

const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const jadro = () => test.skip(test.info().project.name === 'lap-1024', 'jadro: 1440 a 390')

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

type RiadokNastavenia = typeof nastavenieModulu.$inferSelect
let zaloha: RiadokNastavenia[] = []
const zakazky: string[] = []
const NOVA = 'E2E Nastavenie konfigurátora – nová'

test.beforeAll(async () => {
  zaloha = await sDatabazou((db) => db.select().from(nastavenieModulu))
})

test.afterAll(async () => {
  for (const id of zakazky.splice(0)) await zmazTestovaciuZakazku(id)
  await archivujZakazkyPodlaNazvu(NOVA)
  await sDatabazou(async (db) => {
    for (const r of zaloha) {
      await db
        .update(nastavenieModulu)
        .set({
          poradie: r.poradie,
          skryty: r.skryty,
          predvoleneZapnuty: r.predvoleneZapnuty,
          predvolenaPrirazka: r.predvolenaPrirazka,
          popis: r.popis,
          minimalnaPrirazka: r.minimalnaPrirazka,
          predvolenePoznamky: r.predvolenePoznamky,
          predvolenyTermin: r.predvolenyTermin,
          predvolenePlatby: r.predvolenePlatby,
        })
        .where(eq(nastavenieModulu.modulKod, r.modulKod))
    }
  })
})

const stav = (page: Page, karta: string) => page.locator(`#${karta}`).getByRole('status').filter({ hasText: /\S/ }).first()

async function otvorNastavenia(page: Page, kod: string) {
  await otvorStranku(page, `/sprava/konfiguratory/${kod}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

test.describe('Admin', () => {
  test.use({ storageState: STAV_PRIHLASENIA.admin })

  test('zo zoznamu na stránku konfigurátora; popis na dlaždici sa uloží a vráti; navigácia ďalší / späť; neznámy kód 404', async ({ page }) => {
    jadro()
    await otvorStranku(page, '/sprava/konfiguratory')
    await page.locator('[data-konfigurator="podlaha"]').getByRole('link', { name: 'Podlaha', exact: true }).click()
    await expect(page).toHaveURL(/\/sprava\/konfiguratory\/podlaha$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Podlaha' })).toBeVisible()
    for (const nadpis of ['Základ', 'Ceny', 'Kroky (sekcie)', 'Položky a ceny', 'Predvolené texty novej zákazky']) {
      await expect(page.getByRole('heading', { level: 2, name: nadpis, exact: true })).toBeVisible()
    }
    // bez vodorovného posuvu
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    const popis = page.getByLabel('Popis na dlaždici')
    await popis.fill('Laminát, vinyl, lišty a prechodové profily')
    await expect(page.locator('#zaklad [data-rz="neulozene"]')).toBeVisible()
    await page.getByRole('button', { name: 'Uložiť základ' }).click()
    await expect(stav(page, 'zaklad')).toHaveText('Základ konfigurátora je uložený.')
    await page.reload()
    await expect(page.getByLabel('Popis na dlaždici')).toHaveValue('Laminát, vinyl, lišty a prechodové profily')
    expect((await sDatabazou((db) => db.select().from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, 'podlaha'))))[0]?.popis).toBe(
      'Laminát, vinyl, lišty a prechodové profily',
    )
    // príliš dlhý popis: chyba pri poli
    await page.getByLabel('Popis na dlaždici').fill('x'.repeat(170))
    await page.getByRole('button', { name: 'Uložiť základ' }).click()
    await expect(page.getByLabel('Popis na dlaždici')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.locator('#zaklad')).toContainText('Popis smie mať najviac 160 znakov.')
    // vrátiť (prázdny = predvolený text)
    await page.getByLabel('Popis na dlaždici').fill('')
    await page.getByRole('button', { name: 'Uložiť základ' }).click()
    await expect(stav(page, 'zaklad')).toHaveText('Základ konfigurátora je uložený.')

    // navigácia medzi konfigurátormi a späť na zoznam
    await page.getByRole('link', { name: /^Ďalší konfigurátor: 06 Kamenárstvo/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Kamenárstvo' })).toBeVisible()
    await page.getByRole('link', { name: 'Správa · Konfigurátory' }).click()
    await expect(page).toHaveURL(/\/sprava\/konfiguratory$/)

    expect((await page.request.get('/sprava/konfiguratory/nic-take')).status()).toBe(404)
  })

  test('predvolené poznámky, termín a splátky sa prejavia v novej prázdnej zákazke; existujúca zákazka sa nezmení', async ({ page }) => {
    iba1440()
    test.slow()
    const existujuca = await zalozZakazkuZoVzoru('E2E Nastavenie konfigurátora – existujúca')
    zakazky.push(existujuca)
    const pred = (await rozpocetZakazky(existujuca)).moduly.find((m) => m.kod === 'podlaha')!

    await otvorNastavenia(page, 'podlaha')
    const texty = page.locator('#texty')
    await texty.getByRole('button', { name: 'Pridať poznámku' }).click()
    await expect(texty.getByRole('textbox', { name: 'Poznámka 1' })).toBeFocused()
    await texty.getByRole('textbox', { name: 'Poznámka 1' }).fill('Podklad musí byť suchý a rovný.')
    await texty.getByRole('button', { name: 'Pridať poznámku' }).click()
    await texty.getByRole('textbox', { name: 'Poznámka 2' }).fill('Lišty sú v cene.')
    // poradie klávesnicou s oznámením
    await texty.getByRole('button', { name: 'Posunúť poznámku 2 vyššie' }).focus()
    await page.keyboard.press('Enter')
    await expect(texty.getByRole('textbox', { name: 'Poznámka 1' })).toHaveValue('Lišty sú v cene.')
    await expect(texty.getByText('„Poznámka 2“ je na 1. mieste z 2.')).toBeAttached()
    await texty.getByLabel('Text termínu (nepovinné)').fill('do 3 týždňov od objednávky')
    await expect(texty).toContainText('V ponuke bude: „do 3 týždňov od objednávky“')

    // splátky: súčet ≠ 100 % → chyba, potom 30 + 70
    const podiel = (i: number) => texty.getByRole('textbox', { name: `Podiel ${i}. splátky v percentách` })
    await podiel(1).fill('30')
    await texty.getByRole('textbox', { name: 'Kedy sa platí 1. splátka' }).fill('záloha pri objednávke')
    await expect(texty.locator('[data-rz="sucet-splatok"]')).toContainText('súčet musí byť 100 %')
    await texty.getByRole('button', { name: 'Uložiť texty novej zákazky' }).click()
    await expect(texty).toContainText('Súčet splátok je 30 %, musí byť 100 %')
    await texty.getByRole('button', { name: 'Pridať splátku' }).click()
    await expect(podiel(2)).toHaveValue('70')
    await texty.getByRole('textbox', { name: 'Kedy sa platí 2. splátka' }).fill('po pokládke')
    await expect(texty.locator('[data-rz="sucet-splatok"]')).toHaveText(/^Spolu 100\s%$/)
    await texty.getByRole('button', { name: 'Uložiť texty novej zákazky' }).click()
    await expect(texty.getByRole('status').filter({ hasText: 'Predvolené texty sú uložené. Dostane ich každá nová zákazka.' })).toBeVisible()

    // nová prázdna zákazka
    await otvorStranku(page, '/zakazky')
    await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
    const formular = page.locator('[data-rz="nova-zakazka"]')
    await formular.getByRole('button', { name: 'Prázdna' }).click()
    await formular.getByLabel('Názov zákazky').fill(NOVA)
    await formular.getByRole('button', { name: 'Založiť zákazku' }).click()
    await expect(page).toHaveURL(/\/$/)
    const nova = await zakazkaPodlaNazvu(NOVA)
    if (nova) zakazky.push(nova.zakazkaId)
    await otvorStranku(page, '/modul/podlaha')
    const poznamky = page.locator('section[aria-labelledby="rz-pozn"]')
    await expect(poznamky.getByRole('textbox')).toHaveCount(2)
    await expect(poznamky.getByRole('textbox', { name: 'Poznámka 1' })).toHaveValue('Lišty sú v cene.')
    await expect(page.locator('section[aria-labelledby="rz-term"]')).toContainText('do 3 týždňov od objednávky')
    const platby = page.locator('section[aria-labelledby="rz-plat"]')
    await expect(platby.getByRole('textbox', { name: 'Podiel 1. splátky v percentách' })).toHaveValue('30')
    await expect(platby.getByRole('textbox', { name: 'Podiel 2. splátky v percentách' })).toHaveValue('70')
    await expect(platby.getByRole('textbox', { name: 'Kedy sa platí 2. splátka' })).toHaveValue('po pokládke')

    // existujúca zákazka ostala bez zmeny
    const po = (await rozpocetZakazky(existujuca)).moduly.find((m) => m.kod === 'podlaha')!
    expect({ poznamky: po.poznamky, termin: po.termin, platby: po.platby }).toEqual({ poznamky: pred.poznamky, termin: pred.termin, platby: pred.platby })
  })

  test('minimálna prirážka konfigurátora zmení upozornenie „pod minimom“ v zákazke (iba v ňom)', async ({ page }) => {
    iba1440()
    test.slow()
    const id = await zalozZakazkuZoVzoru('E2E Nastavenie konfigurátora – minimum')
    zakazky.push(id)
    await otvorStranku(page, `/zakazky/${id}/otvorit`)
    await otvorStranku(page, '/modul/stavba-praca')
    await expect(page.locator('[data-rz="prirazka-pod-minimom"]')).toBeEmpty()

    await otvorNastavenia(page, 'stavba-praca')
    const ceny = page.locator('#ceny')
    await ceny.getByLabel('Minimálna prirážka').fill('25')
    await ceny.getByRole('button', { name: 'Uložiť prirážky' }).click()
    await expect(stav(page, 'ceny')).toHaveText('Prirážky konfigurátora sú uložené.')

    await otvorStranku(page, '/modul/stavba-praca')
    await expect(page.locator('[data-rz="prirazka-pod-minimom"]')).toHaveText(/^Prirážka modulu je 20,0\s%, minimum je 25,0\s%\.$/)
    // iný konfigurátor má spoločné minimum (bez kontroly)
    await otvorStranku(page, '/modul/zdravotechnika')
    await expect(page.locator('[data-rz="prirazka-pod-minimom"]')).toBeEmpty()

    await otvorNastavenia(page, 'stavba-praca')
    await page.locator('#ceny').getByLabel('Minimálna prirážka').fill('')
    await page.locator('#ceny').getByRole('button', { name: 'Uložiť prirážky' }).click()
    await expect(stav(page, 'ceny')).toHaveText('Prirážky konfigurátora sú uložené.')
  })

  test('kroky a položky: tie isté zoznamy ako Číselníky a Cenník, filtrované na konfigurátor; nová položka má konfigurátor', async ({ page }) => {
    iba1440()
    await otvorNastavenia(page, 'dvere')
    await expect(page.locator('#kroky [data-sekcia]')).toHaveCount(5)
    await expect(page.locator('#kroky [data-sekcia]').first()).toContainText('Vstupné dvere bezpečnostné')

    const polozky = page.locator('#polozky')
    await expect(polozky.locator('[data-rz="tabulka-cennika"] tbody[data-g]').first()).toBeVisible()
    // iba konfigurátor 11 Dvere
    const skupiny = await polozky.locator('[data-rz="tabulka-cennika"] tbody[data-skupina]').evaluateAll((el) => el.map((x) => x.getAttribute('data-skupina') ?? ''))
    expect(skupiny.length).toBeGreaterThan(1)
    expect(skupiny.every((x) => x.startsWith('dvere'))).toBe(true)
    // filter sekcie ide do adresy stránky (konfigurátor je v trase)
    await polozky.getByLabel('Sekcia').selectOption('Kovanie')
    await expect(page).toHaveURL(/\/sprava\/konfiguratory\/dvere\?sekcia=Kovanie$/)
    await expect(polozky.locator('[data-rz="tabulka-cennika"] tbody[data-skupina]')).toHaveCount(1)
    // panel položky ako v Cenníku; nová položka predvyplní konfigurátor
    await polozky.getByRole('button', { name: 'Pridať položku' }).click()
    const panel = page.getByRole('dialog')
    await expect(panel.getByLabel('Konfigurátor')).toHaveValue('dvere')
    await panel.getByRole('button', { name: 'Zavrieť panel' }).click()
    await expect(panel).toHaveCount(0)
  })

  test('skratky z pohľadu Konfigurátor: Nastavenia konfigurátora a Upraviť v cenníku (panel položky)', async ({ page }) => {
    iba1440()
    const id = await zalozZakazkuZoVzoru('E2E Nastavenie konfigurátora – skratky')
    zakazky.push(id)
    await otvorStranku(page, `/zakazky/${id}/otvorit`)
    await otvorStranku(page, '/modul/podlaha')
    await page.locator('[data-rz="nastavenia-konfiguratora"]').click()
    await expect(page).toHaveURL(/\/sprava\/konfiguratory\/podlaha$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Podlaha' })).toBeVisible()

    await otvorStranku(page, '/modul/podlaha')
    const karta = page.locator('[data-karta]').first()
    const nazov = (await karta.getByRole('heading').first().textContent())?.trim() ?? ''
    const katalogId = await karta.getAttribute('data-karta')
    await karta.getByRole('button', { name: `Ďalšie akcie – ${nazov}` }).click()
    await expect(karta.getByRole('button', { name: `Ďalšie akcie – ${nazov}` })).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Escape')
    await expect(karta.getByRole('link', { name: 'Upraviť v cenníku' })).toHaveCount(0)
    await karta.getByRole('button', { name: `Ďalšie akcie – ${nazov}` }).click()
    await karta.getByRole('link', { name: 'Upraviť v cenníku' }).click()
    await expect(page).toHaveURL(new RegExp(`/sprava/cennik\\?polozka=${katalogId}$`))
    await expect(page.getByRole('dialog').getByRole('heading', { level: 2, name: nazov })).toBeVisible()
    const [k] = await sDatabazou((db) => db.select({ nazov: katalogPolozka.nazov }).from(katalogPolozka).where(eq(katalogPolozka.id, katalogId as string)))
    expect(k?.nazov).toBe(nazov)
  })
})

test.describe('Rozpočtár', () => {
  test.use({ storageState: STAV_PRIHLASENIA.rozpoctar })

  test('nastavenia konfigurátora nevidí; v konfigurátore nemá skratky do Správy', async ({ page }) => {
    jadro()
    await otvorStranku(page, '/sprava/konfiguratory/podlaha')
    await expect(page.getByRole('heading', { name: 'Nemáte oprávnenie' })).toBeVisible()
    await expect(page.locator('#zaklad')).toHaveCount(0)

    const id = await zalozZakazkuZoVzoru('E2E Nastavenie konfigurátora – rozpočtár')
    zakazky.push(id)
    await otvorStranku(page, `/zakazky/${id}/otvorit`)
    await otvorStranku(page, '/modul/podlaha')
    await expect(page.locator('[data-karta]').first()).toBeVisible()
    await expect(page.locator('[data-rz="nastavenia-konfiguratora"]')).toHaveCount(0)
    await expect(page.locator('[data-rz="viac-karty"]')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Upraviť v cenníku' })).toHaveCount(0)
  })
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('nastavenia konfigurátora nevidí', async ({ page }) => {
    jadro()
    await otvorStranku(page, '/sprava/konfiguratory/podlaha')
    await expect(page.getByRole('heading', { name: 'Nemáte oprávnenie' })).toBeVisible()
    await expect(page.locator('#zaklad')).toHaveCount(0)
  })
})
