import { expect, test, type Locator, type Page } from '@playwright/test'
import { inArray } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { katalogCena, katalogPolozka } from '../lib/db/schema/katalog.ts'
import { eur } from '../lib/kalkulacia/format.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { aplikujDavku } from '../lib/operacie/aplikuj.ts'
import { doplnCenu } from '../lib/operacie/bunka.ts'
import { odstranPolozkuZakazky, zalozZakazkuZoVzoru, zmazTestovaciuZakazku } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { adresaModulu, otvorTabulku } from './priprava/modul'
import { rozpocetZakazky } from './priprava/plan'

// Asistent a kontrola mimo Stavby (ANALYZA R41, R56): návrh ceny z mocku AI (e2e/ai-mock.json) → Prijať → súčet
// modulu presne podľa enginu → Späť (Batérie a sanita, Svietidlá); súvislosť cez dva konfigurátory (Dvere bez osadenia
// v Stavbe – práca) = tichá poznámka bez „Pridať položku“; číslo na tlačidle = počet riadkov panela, ktoré žiadajú
// pozornosť (upozornenia, súvislosti „!“, čakajúci výsledok príkazu); ukážkový príkaz podľa súčtu modulu (placeholder,
// prázdne pole, odmietnutý cieľ v Podlahe). Každý test má vlastnú kópiu vzoru, ktorá sa po teste zmaže.

const SANITA = 'baterie-sanita-obklad-dlazba-radiatory'
/** odpovede servera, ktoré čítajú katalóg a históriu zákaziek (a AI mock) */
const SERVER = { timeout: 20_000 }
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)
/** text výsledku príkazu – medzi bunkami (dt / dd) medzera v texte nie je */
const volne = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]+/g, `${NB}*`))

/**
 * Katalógové záznamy, ktoré AI (mock) spáruje s položkou bez ceny – iný názov než položka, preto ich hľadanie bez AI
 * nenájde. Katalóg je spoločný pre celú testovaciu DB: založia sa pred súborom a po ňom zmažú.
 */
const KATALOG = [
  { nazov: 'Revízne dvierka plastové 200 × 200 mm', mj: 'ks', modulKod: SANITA, nakupMj: '18.9' },
  { nazov: 'LED pás do kúpeľne IP65, 5 m', mj: 'ks', modulKod: 'svietidla', nakupMj: '24.9' },
] as const

async function sDatabazou<T>(akcia: (db: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const db = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-asistent' })
  try {
    return await akcia(db)
  } finally {
    await db.$client.end()
  }
}

async function zmazKatalog() {
  await sDatabazou((db) => db.delete(katalogPolozka).where(inArray(katalogPolozka.nazov, KATALOG.map((k) => k.nazov))))
}

test.beforeAll(async () => {
  await zmazKatalog()
  await sDatabazou(async (db) => {
    for (const k of KATALOG) {
      const [p] = await db.insert(katalogPolozka).values({ nazov: k.nazov, mj: k.mj, modulKod: k.modulKod }).returning({ id: katalogPolozka.id })
      await db.insert(katalogCena).values({ katalogPolozkaId: p!.id, platnostOd: '2026-06-01', nakupMj: k.nakupMj, zdroj: 'cennik', zdrojPopis: 'cenník E2E' })
    }
  })
})

test.afterAll(zmazKatalog)

const chyby: string[] = []
let zakazkaId: string | null = null

test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('console', (sprava) => {
    if (sprava.type() === 'error') chyby.push(sprava.text())
  })
  page.on('pageerror', (chyba) => chyby.push(chyba.message))
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(`CSP: ${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`)
    })
  })
  zakazkaId = await zalozZakazkuZoVzoru(`E2E Asistent v moduloch ${test.info().project.name} ${test.info().title}`.slice(0, 200))
})

test.afterEach(async ({ page }) => {
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.close()
  if (zakazkaId) await zmazTestovaciuZakazku(zakazkaId)
  zakazkaId = null
  expect(chyby, 'chyby a porušenia CSP v konzole prehliadača').toEqual([])
})

const fab = (page: Page) => page.locator('[data-rz="fab"]')
const pocetNaTlacidle = (page: Page) => fab(page).getByRole('img')
const panel = (page: Page) => page.getByRole('dialog', { name: 'Asistent a kontrola' })
const prikaz = (page: Page) => panel(page).getByRole('textbox', { name: 'Príkaz' })
const vysledok = (page: Page) => panel(page).locator('[data-rz="cmd-res"]')
const stavPrikazu = (page: Page) => panel(page).locator('[data-rz="cmd-stav"]')
const navrhCeny = (page: Page, predmet: string) => panel(page).locator('li[data-navrh-ceny]').filter({ has: page.locator('p', { hasText: presne(predmet) }) })
const pravidlo = (page: Page, kod: string) => panel(page).locator(`li[data-pravidlo="${kod}"]`)
const sucet = (page: Page, popis: string) =>
  page.locator('[data-rz="ovl"] dl > div').filter({ has: page.locator('dt', { hasText: presne(popis) }) }).locator('dd')
const ulozene = (page: Page) => expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene')
const spat = (page: Page) => page.locator('[data-rz="konfigurator"]').getByRole('button', { name: /^Späť/ })

async function otvorModul(page: Page, kod: string) {
  await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
  await expect(page).toHaveURL(/\/$/)
  await otvorStranku(page, adresaModulu(kod))
  await pockajNaHydrataciu(page)
  await expect(page.locator(`[data-rz="konfigurator"][data-modul="${kod}"][data-pripravene]`)).toBeVisible()
}

async function otvorPanel(page: Page) {
  await fab(page).click()
  await expect(panel(page)).toBeVisible()
  await expect(prikaz(page)).toBeFocused()
}

async function zavriPanel(page: Page) {
  await page.keyboard.press('Escape')
  await expect(panel(page)).toHaveCount(0)
  await expect(fab(page)).toBeFocused()
}

/**
 * Riadky panela, ktoré žiadajú pozornosť (pravidlo `pocetNaTlacidle`, lib/asistent/pohlad.ts): položky a upozornenia
 * zoznamu Upozornenia, súvislosti „!“ a čakajúci výsledok príkazu.
 */
async function pocetVPaneli(page: Page): Promise<number> {
  const upozornenia = await panel(page).locator('section[aria-labelledby="rz-a4"] li').count()
  const suvislosti = await panel(page).locator('li[data-pravidlo][data-ok="false"]').count()
  const prikazy = await vysledok(page).count()
  return upozornenia + suvislosti + prikazy
}

/** Číslo na tlačidle (po dobehnutí kontroly modulu) = počet riadkov v paneli; panel ostane otvorený. */
async function overPocet(page: Page, ocakavany: number): Promise<void> {
  await expect(pocetNaTlacidle(page)).toHaveText(String(ocakavany), SERVER)
  await otvorPanel(page)
  await expect(panel(page).getByRole('heading', { name: /^Upozornenia \(\d+\)$/ })).toBeVisible()
  expect(await pocetVPaneli(page)).toBe(ocakavany)
}

async function klikni(tlacidlo: Locator) {
  await expect(tlacidlo).toBeEnabled()
  await tlacidlo.click()
}

/** Predaj modulu po doplnení ceny položke (engine nad rozpočtom z DB – nič natvrdo). */
async function predajPoCene(kod: string, predmet: string, nakupMj: string): Promise<{ pred: string; po: string }> {
  const r = await rozpocetZakazky(zakazkaId as string)
  const p = r.moduly.find((m) => m.kod === kod)!.polozky.find((x) => x.predmet === predmet)!
  const a = aplikujDavku(r, doplnCenu(r, kod, p.id, nakupMj))
  if (!a.ok) throw new Error(a.chyba.dovod)
  return { pred: eur(vypocitajZakazku(r).moduly[kod]!.predaj.zaokruhlene), po: eur(vypocitajZakazku(a.rozpocet).moduly[kod]!.predaj.zaokruhlene) }
}

test.describe('asistent mimo Stavby', () => {
  test.skip(process.env.E2E_AI === 'bez', 'beží s mockom AI')

  test('Batérie a sanita: počet 8 = panel; návrh ceny z mocku → Prijať → súčet podľa enginu → Späť; ukážka na prirážku (5 000 € by chcelo 165,79 %)', async ({ page }) => {
    await otvorModul(page, SANITA)
    // 2 bez ceny + 6 mimo súčtu, súvislosti splnené
    await overPocet(page, 8)
    await expect(prikaz(page)).toHaveAttribute('placeholder', 'zvýš prirážku na 25 %')
    const dvierka = navrhCeny(page, 'Revízne dvierka')
    await expect(dvierka).toHaveAttribute('data-stav', 'navrh', SERVER)
    await expect(dvierka).toContainText(volne('18,90 €/ks – posledná cena z katalógu (cenník – cenník E2E, platná od 1. 6. 2026)'))
    await expect(navrhCeny(page, 'Ukončovacie profily jolly')).toContainText('cena sa nenavrhla', SERVER)

    const { pred, po } = await predajPoCene(SANITA, 'Revízne dvierka', '18.9')
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(pred))
    await klikni(dvierka.getByRole('button', { name: 'Prijať' }))
    await expect(dvierka).toHaveCount(0)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(po))
    await ulozene(page)
    await zavriPanel(page)
    await overPocet(page, 7)
    await zavriPanel(page)

    await klikni(spat(page))
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(pred))
    await ulozene(page)
    await expect(pocetNaTlacidle(page)).toHaveText('8')
  })

  test('Svietidlá: návrh ceny z mocku → Prijať v paneli → súčet → Späť klávesom; Zamietnuť druhý návrh nič nezmení', async ({ page }) => {
    await otvorModul(page, 'svietidla')
    await overPocet(page, 2)
    await expect(prikaz(page)).toHaveAttribute('placeholder', 'zaokrúhli predaj na 1 000 €')
    const kupelna = navrhCeny(page, 'LED pás kúpeľňa')
    await expect(kupelna).toHaveAttribute('data-stav', 'navrh', SERVER)
    await expect(kupelna).toContainText(volne('24,90 €/ks'))
    await expect(navrhCeny(page, 'LED pás izba')).toContainText('cena sa nenavrhla', SERVER)
    const { pred, po } = await predajPoCene('svietidla', 'LED pás kúpeľňa', '24.9')
    await klikni(kupelna.getByRole('button', { name: 'Prijať' }))
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(po))
    await ulozene(page)
    await zavriPanel(page)
    await expect(pocetNaTlacidle(page)).toHaveText('1')
    await page.keyboard.press('ControlOrMeta+z')
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(pred))
    await ulozene(page)
    // po Späť je položka znova bez ceny a návrh sa ponúkne znova; zamietnutie ho zruší a súčet nezmení
    await otvorPanel(page)
    await expect(kupelna).toHaveAttribute('data-stav', 'navrh', SERVER)
    await klikni(kupelna.getByRole('button', { name: 'Zamietnuť' }))
    await expect(kupelna).toHaveCount(0)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(pred))
    await zavriPanel(page)
    await expect(pocetNaTlacidle(page)).toHaveText('2')
  })

  test('Dvere bez osadenia v Stavbe – práca: poznámka bez „Pridať položku“, počet 1; ukážkový príkaz na prirážku z prázdneho poľa', async ({ page }) => {
    expect(await odstranPolozkuZakazky(zakazkaId as string, 'Osadenie interiérových dverí')).toBe(1)
    expect(await odstranPolozkuZakazky(zakazkaId as string, 'Osadenie a nastavenie bezpečnostných dverí')).toBe(1)
    await otvorModul(page, 'dvere')
    await overPocet(page, 1)
    const dvere = pravidlo(page, 'dvere-zarubna-kovanie-osadenie')
    await expect(dvere).toHaveAttribute('data-ok', 'false')
    await expect(dvere).toContainText('Dvere nemajú osadenie')
    await expect(dvere).toContainText('Osadenie patrí do konfigurátora „Stavba – práca“ – doplňte položku tam.')
    await expect(panel(page).getByRole('button', { name: 'Pridať položku' })).toHaveCount(0)
    await expect(panel(page).getByRole('heading', { name: 'Upozornenia (0)' })).toBeVisible()

    // prázdne pole spustí ukážku modulu (2 500 € by vyžadovalo zápornú prirážku, 3 000 € prirážku 127,49 % – nad 100 %
    // to nie je príklad, preto príkaz na prirážku)
    await expect(prikaz(page)).toHaveAttribute('placeholder', 'zvýš prirážku na 30 %')
    await klikni(panel(page).getByRole('button', { name: 'Spustiť' }))
    await expect(prikaz(page)).toHaveValue('zvýš prirážku na 30 %')
    await expect(vysledok(page)).toContainText(volne('prirážka 25,0 % → 30,00 %'), SERVER)
    await expect(vysledok(page)).toContainText(volne('predaj 2 739,80 € → 2 752,50 €'))
    await expect(vysledok(page)).toContainText(volne('10 položiek s vlastnou cenou sa nemení (5 s pevnou cenou, 4 s vlastnou prirážkou a 1 s cenníkovou cenou).'))
    await expect(vysledok(page)).toContainText(volne('Prirážku modulu dedia iba 4 zo 14 nacenených položiek.'))
    // čakajúci výsledok príkazu je riadok na pozornosť: tlačidlo 2 = panel 2
    await zavriPanel(page)
    await overPocet(page, 2)
    await klikni(vysledok(page).getByRole('button', { name: 'Prijať' }))
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(eur('2752.50')))
    await ulozene(page)
    await zavriPanel(page)
    await expect(pocetNaTlacidle(page)).toHaveText('1')
    await klikni(spat(page))
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(eur('2739.80')))
    await ulozene(page)
  })

  test('ukážkový príkaz podľa modulu: Stavba podľa dizajnu, Klimatizácie prirážka, Podlaha bez zdedenej prirážky; odmietnutý cieľ', async ({ page }) => {
    await otvorModul(page, 'stavba-praca')
    await otvorPanel(page)
    await expect(prikaz(page)).toHaveAttribute('placeholder', 'zaokrúhli predaj na 9 000 €')
    await zavriPanel(page)

    await otvorModul(page, 'klimatizacie')
    // 36 položiek bez množstva (6 z nich aj bez ceny – každá raz)
    await overPocet(page, 36)
    await expect(prikaz(page)).toHaveAttribute('placeholder', 'zvýš prirážku na 15 %')
    await klikni(panel(page).getByRole('button', { name: 'Spustiť' }))
    await expect(vysledok(page)).toContainText(volne('prirážka 10,0 % → 15,00 %'), SERVER)
    await expect(vysledok(page)).toContainText('Predaj sa teraz nezmení')
    await klikni(vysledok(page).getByRole('button', { name: 'Zamietnuť' }))
    await expect(vysledok(page)).toHaveCount(0)
    await zavriPanel(page)

    await otvorModul(page, 'podlaha')
    await overPocet(page, 0)
    await expect(prikaz(page)).toHaveAttribute('placeholder', 'pridaj položku Doprava')
    await prikaz(page).fill('zaokrúhli predaj na 1 000 €')
    await prikaz(page).press('Enter')
    await expect(stavPrikazu(page)).toContainText(
      volne('Cieľ sa nedá dosiahnuť zmenou prirážky modulu: žiadna položka ju nededí – 4 položky majú vlastnú cenu (1 s pevnou cenou a 3 s vlastnou prirážkou). Ceny upravte v detaile položiek.'),
      SERVER,
    )
    await expect(vysledok(page)).toHaveCount(0)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(eur('955.04')))
  })
})
