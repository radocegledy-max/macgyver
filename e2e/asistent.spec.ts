import { expect, test, type Locator, type Page } from '@playwright/test'
import { HLASKY } from '../lib/ai/hlasky'
import { textBezCeny } from '../lib/konfigurator/riadok'
import { nastavAiZakazky, odosliPoslednuVerziu, odstranPolozkuZakazky, zalozZakazkuZoVzoru, zmazTestovaciuZakazku } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { adresaModulu, otvorTabulku } from './priprava/modul'
import { STAV_PRIHLASENIA } from './priprava/stav'

// Asistent a kontrola v Stavbe (Main:743–832): tlačidlo s počtom, panel (Esc, focus, rozloženie), príkazový riadok
// (cieľ 9 000 € bez AI, AI návrh z mocku, nerozpoznaný príkaz), návrhy cien (duchový riadok, Prijať všetky, Ukázať
// riadok), kontrola súvislostí (Pridať položku), upozornenia, stavy AI (vypnutá, bez kľúča), rola Len na čítanie.
// AI = nahrané odpovede e2e/ai-mock.json (playwright.config.ts); `E2E_AI=bez` = server bez kľúča aj mocku.
// Každý test má vlastnú kópiu vzoru, ktorá sa po teste zmaže (ceny z nej nesmú prejsť do „histórie zákaziek“).

const BEZ_AI = process.env.E2E_AI === 'bez'
/** odpovede servera, ktoré čítajú katalóg a históriu zákaziek (testovacia DB s mnohými kópiami vzoru je pomalšia) */
const SERVER = { timeout: 20_000 }
const sirka = (page: Page) => page.viewportSize()?.width ?? 0
/** text s ľubovoľnou (aj pevnou) medzerou; medzi bunkami (dt / dd) medzera v texte nie je */
const t = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*'))
const presne = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s')}$`)

const P = {
  vzduchotechnika: 'Montáž rozvodov - vzduchotechnika',
  interierDvere: 'Osadenie interiérových dverí',
  kovanie: 'Montáž kovania',
  /** položka, ktorej cenu žiadny test neprijíma (história zákaziek ju nemá) */
  skratenie: 'Skrátenie/úprava dverí',
  penetraciaMur: 'Penetrovanie stien murárske práce',
  hydro: 'Hydroizolácia sprchového kúta',
  novaPenetracia: 'Penetrovanie stien pod stierku',
} as const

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
  zakazkaId = await zalozZakazkuZoVzoru(`E2E Asistent ${test.info().project.name} ${test.info().title}`.slice(0, 200))
})

test.afterEach(async ({ page }) => {
  // stránka sa zatvorí skôr, než sa zákazka zmaže (nič už neukladá); dobehnú požiadavky na server
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.close()
  if (zakazkaId) await zmazTestovaciuZakazku(zakazkaId)
  zakazkaId = null
  expect(chyby, 'chyby a porušenia CSP v konzole prehliadača').toEqual([])
})

async function otvor(page: Page) {
  await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
  await expect(page).toHaveURL(/\/$/)
  await otvorStranku(page, adresaModulu('stavba-praca'))
  await pockajNaHydrataciu(page)
  await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toBeVisible()
}

const fab = (page: Page) => page.locator('[data-rz="fab"]')
const panel = (page: Page) => page.getByRole('dialog', { name: 'Asistent a kontrola' })
const prikaz = (page: Page) => panel(page).getByRole('textbox', { name: 'Príkaz' })
const vysledok = (page: Page) => panel(page).locator('[data-rz="cmd-res"]')
const riadok = (page: Page, predmet: string) => page.locator('[data-row]').filter({ has: page.locator('p', { hasText: presne(predmet) }) })
const sekcia = (page: Page, nazov: string) => page.getByRole('region', { name: nazov, exact: true })
const sucet = (page: Page, popis: string) =>
  page.locator('[data-rz="ovl"] dl > div').filter({ has: page.locator('dt', { hasText: presne(popis) }) }).locator('dd')
const bezCeny = (page: Page, pocet: string) => page.locator('[data-rz="ovl"]').getByRole('button', { name: new RegExp(`^${pocet.replace(/\s/g, '\\s')}`) })
const navrhCeny = (page: Page, predmet: string) => panel(page).locator('li[data-navrh-ceny]').filter({ has: page.locator('p', { hasText: presne(predmet) }) })
const pravidlo = (page: Page, kod: string) => panel(page).locator(`li[data-pravidlo="${kod}"]`)
const ulozene = (page: Page) => expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene')

async function otvorPanel(page: Page) {
  await fab(page).click()
  await expect(panel(page)).toBeVisible()
  await expect(prikaz(page)).toBeFocused()
}

/** Spustí príkaz z poľa (Enter). */
async function spusti(page: Page, text: string) {
  await prikaz(page).fill(text)
  await prikaz(page).press('Enter')
}

/** Ctrl+Z mimo poľa: zavrie panel (focus na tlačidlo) a vráti posledný krok. */
async function spatMimoPola(page: Page) {
  if (await panel(page).isVisible()) await page.keyboard.press('Escape')
  await expect(fab(page)).toBeFocused()
  await page.keyboard.press('ControlOrMeta+z')
}

async function klikni(tlacidlo: Locator) {
  await expect(tlacidlo).toBeEnabled()
  await tlacidlo.click()
}

test.describe('panel a tlačidlo', () => {
  test.skip(BEZ_AI, 'beží s mockom AI')

  test('tlačidlo s počtom 5 (4 bez ceny + hydroizolácia); otvorenie, krížik, Esc a focus; poradie Esc s detailom', async ({ page }) => {
    await otvor(page)
    await expect(fab(page)).toHaveText(t('Asistent a kontrola 5'))
    await expect(fab(page).getByRole('img', { name: t('5 upozornení') })).toBeVisible()
    await otvorPanel(page)
    await expect(fab(page)).toHaveCount(0)
    await expect(panel(page).getByRole('heading', { name: 'Asistent a kontrola' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(panel(page)).toHaveCount(0)
    await expect(fab(page)).toBeFocused()
    await otvorPanel(page)
    await panel(page).getByRole('button', { name: 'Zavrieť panel' }).click()
    await expect(fab(page)).toBeFocused()
    // Esc: najprv panel, potom detail riadku, potom modul (§5.9)
    await riadok(page, P.kovanie).getByRole('button', { name: `Detail položky ${P.kovanie}` }).click()
    await expect(riadok(page, P.kovanie).locator('[data-detail]')).toBeVisible()
    await otvorPanel(page)
    await page.keyboard.press('Escape')
    await expect(panel(page)).toHaveCount(0)
    await expect(riadok(page, P.kovanie).locator('[data-detail]')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(riadok(page, P.kovanie).locator('[data-detail]')).toHaveCount(0)
    await expect(page).toHaveURL(/\/modul\/stavba-praca$/)
  })

  test('rozloženie: 1440 a 1024 panel 460 px vpravo (nemodálny), 390 cez celé prekrytie (modálny)', async ({ page }) => {
    await otvor(page)
    await otvorPanel(page)
    // po nábehu (x 36 → 0, 240 ms) – poloha sa ustáli
    await expect.poll(() => panel(page).evaluate((el) => `${getComputedStyle(el).transform} ${getComputedStyle(el).opacity}`)).toBe('none 1')
    const box = await panel(page).boundingBox()
    const ovl = await page.locator('[data-rz="ovl"]').boundingBox()
    if (!box || !ovl) throw new Error('chýba panel')
    const w = sirka(page)
    if (w >= 768) {
      expect(Math.abs(box.width - 460)).toBeLessThanOrEqual(1)
      expect(Math.abs(box.x + box.width - (w - 12))).toBeLessThanOrEqual(1)
      expect(Math.abs(box.y - (ovl.y + 12))).toBeLessThanOrEqual(1)
      await expect(panel(page)).not.toHaveAttribute('aria-modal', 'true')
    } else {
      expect([Math.round(box.x), Math.round(box.width), Math.round(box.y)]).toEqual([0, w, Math.round(ovl.y)])
      await expect(panel(page)).toHaveAttribute('aria-modal', 'true')
      await expect(page.locator('[data-rz="ovl-scroll"]')).toHaveAttribute('inert', '')
      // Tab ostáva v paneli
      for (let i = 0; i < 40; i++) await page.keyboard.press('Tab')
      expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[data-rz="asst"]')))).toBe(true)
    }
  })

  test('akcia „Asistent a kontrola“ v palete Ctrl K; Pre klienta skryje tlačidlo', async ({ page }) => {
    await otvor(page)
    await page.keyboard.press('ControlOrMeta+k')
    await page.getByRole('combobox').fill('asistent')
    await expect(page.getByRole('option', { name: /Asistent a kontrola/ })).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(panel(page)).toBeVisible()
    await expect(prikaz(page)).toBeFocused()
    await page.keyboard.press('Escape')
    await page.getByRole('group', { name: 'Zobrazenie' }).getByRole('button', { name: 'Pre klienta' }).click()
    await expect(fab(page)).toHaveCount(0)
    await page.getByRole('group', { name: 'Zobrazenie' }).getByRole('button', { name: 'Interné' }).click()
    await expect(fab(page)).toBeVisible()
  })
})

test.describe('príkazový riadok', () => {
  test.skip(BEZ_AI, 'beží s mockom AI')

  test('„zaokrúhli predaj na 9 000 €“ → prirážka 21,44 % → Prijať → 9 000,00 € → Ctrl+Z 8 893,58 €', async ({ page }) => {
    await otvor(page)
    await otvorPanel(page)
    await spusti(page, 'zaokrúhli predaj na 9 000 €')
    const res = vysledok(page)
    await expect(res).toContainText(t('prirážka 20,0 % → 21,44 %'), SERVER)
    await expect(res).toContainText(t('predaj 8 893,58 € → 9 000,00 €'))
    await expect(res).toContainText(t('rozdiel +106,42 €'))
    await expect(res).toContainText(t('Prirážka zdedených položiek sa prepočíta tak, aby predaj modulu vyšiel presne na 9 000,00 €. Zdroj: výpočtový engine.'))
    await klikni(res.getByRole('button', { name: 'Prijať' }))
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne('9 000,00 €'))
    await expect(sucet(page, 'Prirážka')).toHaveText(presne('21,4 %'))
    await expect(res).toHaveCount(0)
    await expect(prikaz(page)).toHaveValue('')
    await ulozene(page)
    await spatMimoPola(page)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne('8 893,58 €'))
    await ulozene(page)
  })

  test('prázdne pole spustí ukážkový príkaz; Zamietnuť nič nezmení', async ({ page }) => {
    await otvor(page)
    await otvorPanel(page)
    await panel(page).getByRole('button', { name: 'Spustiť' }).click()
    await expect(prikaz(page)).toHaveValue('zaokrúhli predaj na 9 000 €')
    await expect(vysledok(page)).toContainText(t('9 000,00 €'), SERVER)
    await vysledok(page).getByRole('button', { name: 'Zamietnuť' }).click()
    await expect(vysledok(page)).toHaveCount(0)
    await expect(prikaz(page)).toHaveValue('')
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne('8 893,58 €'))
    await expect(page.locator('[data-rz="konfigurator"]').getByRole('button', { name: /^Späť/ })).toBeDisabled()
  })

  test('nerozpoznaný príkaz – veta z R27', async ({ page }) => {
    await otvor(page)
    await otvorPanel(page)
    await spusti(page, 'qwerty')
    await expect(panel(page).locator('[data-rz="cmd-stav"]')).toHaveText(HLASKY.nerozpoznany, SERVER)
    await expect(vysledok(page)).toHaveCount(0)
  })

  test('AI príkaz „pridaj hydroizoláciu do sprchového kúta“ (mock) → návrh → Prijať → riadok v sekcii → Ctrl+Z', async ({ page }) => {
    await otvor(page)
    await otvorPanel(page)
    await spusti(page, 'pridaj hydroizoláciu do sprchového kúta')
    const res = vysledok(page)
    await expect(res).toContainText(t(`pridať ${P.hydro} · Práce obkladačské`), SERVER)
    await expect(res).toContainText(t('bez ceny 4 → 5'))
    await expect(res).toContainText('Navrhujem pridať hydroizoláciu sprchového kúta do sekcie Práce obkladačské.')
    await klikni(res.getByRole('button', { name: 'Prijať' }))
    // nová položka je bez ceny aj množstva – hlavička modulu hlási „chýbajú množstvá“
    await expect(panel(page).getByRole('heading', { name: 'Upozornenia (5)' })).toBeVisible()
    await expect(panel(page).getByRole('button', { name: new RegExp(`^${P.hydro}`) })).toContainText('bez ceny, bez množstva · Práce obkladačské')
    await expect(sekcia(page, 'Práce obkladačské').locator('[data-row]').filter({ hasText: P.hydro })).toHaveCount(1)
    await expect(pravidlo(page, 'sprcha-hydroizolacia')).toContainText('Sprchový kút má hydroizoláciu')
    await ulozene(page)
    await spatMimoPola(page)
    await expect(riadok(page, P.hydro)).toHaveCount(0)
    await expect(bezCeny(page, '4 položky bez ceny')).toBeVisible()
  })
})

test.describe('návrhy cien', () => {
  test.skip(BEZ_AI, 'beží s mockom AI')

  test('návrh z mocku → duchový riadok → Prijať → bez ceny 3, predaj presne +160,92 €', async ({ page }) => {
    await otvor(page)
    await otvorPanel(page)
    // AI spáruje „Osadenie interiérových dverí“ s „Osadenie a nastavenie bezpečnostných dverí“ (katalóg, 44,70 €/ks)
    const navrh = navrhCeny(page, P.interierDvere)
    await expect(navrh).toHaveAttribute('data-stav', 'navrh', SERVER)
    await expect(navrh).toContainText(t('44,70 €/ks –'))
    await expect(navrhCeny(page, P.skratenie)).toContainText('cena sa nenavrhla – v katalógu ani v histórii zákaziek nie je podklad', SERVER)
    await expect(panel(page).getByRole('heading', { name: 'Návrhy cien pre položky bez ceny (4)' })).toBeVisible()
    await page.keyboard.press('Escape')
    const duch = riadok(page, P.interierDvere).locator('[data-ghost]')
    await expect(duch).toContainText(t('nákup / MJ — → 44,70 €/ks'))
    await expect(duch).toContainText(t('predaj / MJ — → 53,64 €/ks'))
    await expect(duch).toContainText(t('rozdiel +160,92 €'))
    await expect(duch).toContainText('Zdroj: ')
    await klikni(duch.getByRole('button', { name: 'Prijať' }))
    await expect(bezCeny(page, '3 položky bez ceny')).toBeVisible()
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne('9 054,50 €'))
    await expect(duch).toHaveCount(0)
    await expect(fab(page)).toHaveText(t('Asistent a kontrola 4'))
    await ulozene(page)
  })

  test('„Ukázať riadok“ a „Prijať všetky“ = jedno Späť; zamietnutý návrh sa už neukáže', async ({ page }) => {
    await otvor(page)
    await otvorPanel(page)
    await expect(navrhCeny(page, P.interierDvere)).toHaveAttribute('data-stav', 'navrh', SERVER)
    await navrhCeny(page, P.kovanie).getByRole('button', { name: 'Ukázať riadok' }).click()
    await expect(sekcia(page, 'Montáž dverí').getByRole('button').first()).toHaveAttribute('aria-expanded', 'true')
    await expect(riadok(page, P.kovanie)).toBeInViewport()
    if (sirka(page) < 768) {
      await expect(panel(page)).toHaveCount(0)
      await otvorPanel(page)
    }
    const sNavrhom = await panel(page).locator('li[data-navrh-ceny][data-stav="navrh"]').count()
    expect(sNavrhom).toBeGreaterThanOrEqual(1)
    await klikni(panel(page).getByRole('button', { name: 'Prijať všetky' }))
    if (sNavrhom < 4) await expect(bezCeny(page, textBezCeny(4 - sNavrhom))).toBeVisible()
    await expect(panel(page).locator('li[data-navrh-ceny][data-stav="navrh"]')).toHaveCount(0)
    await expect(panel(page).getByRole('button', { name: 'Prijať všetky' })).toBeDisabled()
    await ulozene(page)
    await spatMimoPola(page)
    await expect(bezCeny(page, '4 položky bez ceny')).toBeVisible()
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne('8 893,58 €'))
    await ulozene(page)
    // zamietnutie: zo zoznamu aj z mriežky, na serveri „zamietnutý“
    await otvorPanel(page)
    await expect(navrhCeny(page, P.interierDvere)).toHaveAttribute('data-stav', 'navrh', SERVER)
    await navrhCeny(page, P.interierDvere).getByRole('button', { name: 'Zamietnuť' }).click()
    await expect(navrhCeny(page, P.interierDvere)).toHaveCount(0)
    await expect(riadok(page, P.interierDvere).locator('[data-ghost]')).toHaveCount(0)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne('8 893,58 €'))
  })
})

test.describe('kontrola súvislostí a upozornenia', () => {
  test.skip(BEZ_AI, 'beží s mockom AI')

  test('bez penetrácie: „Stierkovanie nemá penetráciu“ → Pridať položku; hydroizolácia ako v dizajne; Ctrl+Z', async ({ page }) => {
    expect(await odstranPolozkuZakazky(zakazkaId as string, P.penetraciaMur)).toBe(1)
    await otvor(page)
    // 4 bez ceny + chýba penetrácia + chýba hydroizolácia
    await expect(fab(page)).toHaveText(t('Asistent a kontrola 6'))
    await otvorPanel(page)
    const stierka = pravidlo(page, 'stierkovanie-penetracia')
    await expect(stierka).toContainText('Stierkovanie nemá penetráciu')
    await expect(pravidlo(page, 'obklad-sparovanie')).toContainText('Obklad má špárovanie a silikón')
    await expect(pravidlo(page, 'dlazba-nivelizacia')).toContainText('Dlažba má niveláciu')
    await klikni(stierka.getByRole('button', { name: 'Pridať položku' }))
    await expect(stierka).toContainText('Stierkovanie má penetráciu', SERVER)
    await expect(stierka).toContainText('Penetrácia nemá zadané množstvo.')
    await expect(stierka.getByRole('button', { name: 'Pridať položku' })).toHaveCount(0)
    await expect(sekcia(page, 'Práce murárske').locator('[data-row]').filter({ hasText: P.novaPenetracia })).toHaveCount(1)
    const sprcha = pravidlo(page, 'sprcha-hydroizolacia')
    await expect(sprcha).toContainText('Sprchový kút nemá hydroizoláciu')
    await klikni(sprcha.getByRole('button', { name: 'Pridať položku' }))
    await expect(sprcha).toContainText('Sprchový kút má hydroizoláciu', SERVER)
    await expect(sekcia(page, 'Práce obkladačské').locator('[data-row]').filter({ hasText: P.hydro })).toHaveCount(1)
    await ulozene(page)
    // nové položky sú bez ceny a množstva: 6 položiek v zozname upozornení, žiadna chýbajúca súvislosť
    await expect(panel(page).getByRole('heading', { name: 'Upozornenia (6)' })).toBeVisible()
    await spatMimoPola(page)
    await expect(fab(page)).toHaveText(t('Asistent a kontrola 6'))
    await expect(riadok(page, P.hydro)).toHaveCount(0)
    await ulozene(page)
  })

  test('upozornenia: bez ceny so sekciou, klik skočí na riadok (pod 768 px zavrie panel)', async ({ page }) => {
    await otvor(page)
    await otvorPanel(page)
    await expect(panel(page).getByRole('heading', { name: 'Upozornenia (4)' })).toBeVisible()
    const kovanie = panel(page).getByRole('button', { name: new RegExp(`^${P.kovanie}`) })
    await expect(kovanie).toContainText('bez ceny · Montáž dverí')
    await kovanie.click()
    await expect(riadok(page, P.kovanie)).toBeInViewport()
    await expect(panel(page)).toHaveCount(sirka(page) < 768 ? 0 : 1)
  })
})

test.describe('stavy AI a práva', () => {
  test('AI vypnutá pre zákazku: pokojná veta, cieľový príkaz funguje, ceny bez AI', async ({ page }) => {
    test.skip(BEZ_AI, 'beží s mockom AI')
    await nastavAiZakazky(zakazkaId as string, false)
    await otvor(page)
    await otvorPanel(page)
    await expect(panel(page).locator('[data-rz="cmd-stav"]')).toHaveText(HLASKY.vypnuteZakazka, SERVER)
    await expect(navrhCeny(page, P.skratenie)).toContainText('cena sa nenavrhla', SERVER)
    await spusti(page, 'zaokrúhli predaj na 9 000 €')
    await expect(vysledok(page)).toBeVisible(SERVER)
    await klikni(vysledok(page).getByRole('button', { name: 'Prijať' }))
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne('9 000,00 €'))
    await ulozene(page)
  })

  test('AI nedostupná (server bez kľúča a mocku): pokojná veta, cieľový príkaz funguje', async ({ page }) => {
    test.skip(!BEZ_AI, 'iba so serverom bez AI: E2E_AI=bez')
    await otvor(page)
    await otvorPanel(page)
    await expect(panel(page).locator('[data-rz="cmd-stav"]')).toHaveText(HLASKY.bezKluca, SERVER)
    await expect(navrhCeny(page, P.skratenie)).toContainText('cena sa nenavrhla', SERVER)
    await spusti(page, 'pridaj hydroizoláciu do sprchového kúta')
    await expect(panel(page).locator('[data-rz="cmd-stav"]')).toHaveText(`${HLASKY.bezKluca} ${HLASKY.nerozpoznany}`, SERVER)
    await spusti(page, 'zaokrúhli predaj na 9 000 €')
    await expect(vysledok(page)).toContainText(t('prirážka 20,0 % → 21,44 %'), SERVER)
    await klikni(vysledok(page).getByRole('button', { name: 'Prijať' }))
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne('9 000,00 €'))
    await ulozene(page)
  })

  /** Panel bez akcií na zápis: kontroly a upozornenia áno, príkaz neaktívny, Prijať / Zamietnuť / Pridať položku nie. */
  async function panelBezZapisu(page: Page, dovod: string) {
    await expect(fab(page)).toHaveText(t('Asistent a kontrola 5'))
    await fab(page).click()
    await expect(panel(page)).toBeVisible()
    await expect(prikaz(page)).toBeDisabled()
    await expect(panel(page).getByRole('button', { name: 'Spustiť' })).toBeDisabled()
    await expect(panel(page)).toContainText(dovod, SERVER)
    await expect(pravidlo(page, 'sprcha-hydroizolacia')).toContainText('Sprchový kút nemá hydroizoláciu')
    await expect(panel(page).getByRole('heading', { name: 'Návrhy cien pre položky bez ceny (4)' })).toBeVisible()
    await expect(panel(page).getByRole('button', { name: /^(Prijať|Prijať všetky|Zamietnuť|Pridať položku)$/ })).toHaveCount(0)
    await expect(page.locator('[data-ghost]').getByRole('button')).toHaveCount(0)
    await panel(page).getByRole('button', { name: new RegExp(`^${P.kovanie}`) }).click()
    await expect(riadok(page, P.kovanie)).toBeInViewport()
  }

  test('odoslaná (uzamknutá) verzia: panel ukazuje kontroly, ale žiadne akcie na zápis', async ({ page }) => {
    await odosliPoslednuVerziu(zakazkaId as string)
    await otvor(page)
    await panelBezZapisu(page, HLASKY.zamknute)
  })

  test.describe('Len na čítanie', () => {
    test.use({ storageState: STAV_PRIHLASENIA.citatel })

    test('panel ukazuje kontroly a upozornenia, ale žiadne akcie na zápis', async ({ page }) => {
      await otvor(page)
      await panelBezZapisu(page, HLASKY.pristup)
    })
  })
})
