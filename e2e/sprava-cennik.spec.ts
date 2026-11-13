import { readFileSync } from 'node:fs'
import { sql } from 'drizzle-orm'
import type { Locator, Page } from '@playwright/test'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { otvorStranku } from './priprava/hydratacia'
import { overModalnePotvrdenie } from './priprava/potvrdenie'
import { STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Správa → Cenník (Koncept 2 §4): Admin – hľadanie a filtre v adrese (Späť, priamy odkaz, stránkovanie), založenie
 * položky s cenou, nová cena s platnosťou a história, zmena ceny zo zoznamu na dva kliky, úprava údajov so súbežnou
 * zmenou, duplikovanie, archivácia a obnova, hromadná zmena o %, presun do sekcie, export a import s náhľadom;
 * Rozpočtár vidí všetko a nič nemení; Čitateľ nemá prístup. Funkčné toky pri 1 440 px, rozloženie vo všetkých
 * projektoch. Test si položky zakladá s predponou „E2E Cenník“ a po sebe ich zmaže (aj ich ceny a dodávateľov).
 */

const PREDPONA = 'E2E Cenník'
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const znacka = () => `${test.info().project.name.slice(0, 4)}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`
const unikni = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** pevná medzera z formátovania súm → obyčajná (porovnanie textov) */
const NB = ' '

async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-cennik' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/** Položka cenníka priamo v DB (príprava stavu) s voliteľnou cenou platnou od 1. 1. 2026. */
async function zalozPolozku(nazov: string, moznosti: { modul?: string; sekcia?: string; nakup?: string | null; kod?: string } = {}): Promise<string> {
  return sDatabazou(async (db) => {
    const r = await db.execute<{ id: string }>(sql`
      insert into katalog_polozka (nazov, modul_kod, sekcia, mj, kod) values (${nazov}, ${moznosti.modul ?? 'podlaha'}, ${moznosti.sekcia ?? ''}, 'm2', ${moznosti.kod ?? null})
      returning id`)
    const id = r.rows[0]!.id
    if (moznosti.nakup !== null) {
      await db.execute(sql`insert into katalog_cena (katalog_polozka_id, platnost_od, nakup_mj, zdroj) values (${id}, '2026-01-01', ${moznosti.nakup ?? '10'}, 'rucne')`)
    }
    return id
  })
}

/** Zmaže položky a dodávateľov s predponou testu (ceny idú kaskádou). */
async function uprac(): Promise<void> {
  await sDatabazou(async (db) => {
    await db.execute(sql`delete from katalog_polozka where nazov like ${`${PREDPONA}%`}`)
    await db.execute(sql`delete from dodavatel where nazov like ${`${PREDPONA}%`}`)
  })
}

test.beforeAll(uprac)
test.afterAll(uprac)

function sledujChyby(page: Page): string[] {
  const chyby: string[] = []
  page.on('console', (s) => {
    if (s.type() === 'error' && !s.text().startsWith('Encountered a script tag')) chyby.push(s.text())
  })
  page.on('pageerror', (e) => chyby.push(e.message))
  return chyby
}

const rozsah = (page: Page) => page.locator('[data-rz="rozsah-cennika"]')
const tabulka = (page: Page) => page.getByRole('table', { name: 'Položky cenníka podľa konfigurátora a sekcie' })
const panel = (page: Page) => page.getByRole('dialog')
const hlavna = (page: Page) => page.getByRole('navigation', { name: 'Obrazovky' }).filter({ visible: true })
const riadok = (page: Page, nazov: string) => tabulka(page).getByRole('row').filter({ has: page.getByRole('rowheader', { name: new RegExp(`^${unikni(nazov)}`) }) })
const historia = (page: Page) => panel(page).locator('[data-rz="historia-cien"] tbody tr')
const text = async (l: Locator) => ((await l.textContent()) ?? '').replaceAll(NB, ' ')

async function otvorCennik(page: Page, adresa = '/sprava/cennik') {
  await otvorStranku(page, adresa)
  await expect(page.getByRole('heading', { level: 1, name: 'Cenník' })).toBeVisible()
}

/** Dátum `YYYY-MM-DD` o `dni` dní od dnes (Europe/Bratislava). */
function datumOd(dni: number): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bratislava' }).format(new Date(Date.now() + dni * 86_400_000))
}
const fd = (iso: string) => {
  const [r, m, d] = iso.split('-').map(Number)
  return `${d}. ${m}. ${r}`
}

test.describe('Admin', () => {
  test.use({ storageState: STAV_PRIHLASENIA.admin })

  test('hľadanie a filtre s počtami v adrese: Späť, priamy odkaz, stránkovanie, zrušenie filtrov', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    await otvorCennik(page)
    await expect(rozsah(page)).toHaveText(/^1–50 z \d+\spoložiek$/)
    const konfigurator = page.getByLabel('Konfigurátor', { exact: true })
    await expect(konfigurator.locator('option', { hasText: /^07 Okná \(2\)$/ })).toHaveCount(1)

    // konfigurátor → sekcie jeho šablóny s počtami
    await konfigurator.selectOption('okna')
    await expect(page).toHaveURL(/\/sprava\/cennik\?modul=okna$/)
    await expect(rozsah(page)).toHaveText(/^2\spoložky$/)
    await expect(tabulka(page).getByRole('rowheader', { name: /^Okná/ })).toBeVisible()
    await expect(tabulka(page).getByRole('rowheader', { name: /^Stavba/ })).toHaveCount(0)
    const sekcia = page.getByLabel('Sekcia', { exact: true })
    await expect(sekcia).toBeEnabled()
    await sekcia.selectOption('Materiál a montáž')
    await expect(page).toHaveURL(/modul=okna&sekcia=Materi%C3%A1l\+a\+mont%C3%A1%C5%BE$/)

    // hľadanie bez diakritiky; Späť vráti predchádzajúci filter aj pole
    const hladat = page.getByRole('searchbox', { name: /Hľadať v cenníku/ })
    await hladat.fill('plastove')
    await expect(page).toHaveURL(/hladat=plastove/)
    await expect(rozsah(page)).toHaveText(/^1\spoložka$/)
    await expect(riadok(page, 'Plastové okno')).toHaveCount(1)
    await page.getByRole('group', { name: 'Zobraziť' }).getByRole('button', { name: /^Bez ceny/ }).click()
    await expect(page).toHaveURL(/zobrazit=bez-ceny/)
    await expect(page.locator('[data-rz="prazdny-cennik"]')).toContainText('„plastove“ sa v cenníku nenašlo')
    await page.goBack()
    await expect(page).not.toHaveURL(/zobrazit=/)
    await expect(page.getByRole('group', { name: 'Zobraziť' }).getByRole('button', { name: /^Aktívne/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(rozsah(page)).toHaveText(/^1\spoložka$/)

    // dodávateľ „bez dodávateľa“ a zrušenie filtrov
    await page.getByLabel('Dodávateľ', { exact: true }).selectOption('bez')
    await expect(page).toHaveURL(/dodavatel=bez/)
    await page.getByRole('button', { name: 'Zrušiť filtre' }).first().click()
    await expect(page).toHaveURL(/\/sprava\/cennik$/)
    await expect(hladat).toHaveValue('')
    await expect(konfigurator).toHaveValue('')

    // priamy odkaz s filtrami
    await otvorCennik(page, '/sprava/cennik?modul=okna&hladat=plast')
    await expect(konfigurator).toHaveValue('okna')
    await expect(hladat).toHaveValue('plast')
    await expect(rozsah(page)).toHaveText(/^1\spoložka$/)

    // stránkovanie (odkazy) a Späť
    await otvorCennik(page)
    const strany = page.getByRole('navigation', { name: 'Strany cenníka' })
    await strany.getByRole('link', { name: 'Strana 2' }).click()
    await expect(page).toHaveURL(/strana=2$/)
    await expect(rozsah(page)).toHaveText(/^51–100 z/)
    await expect(strany.getByRole('link', { name: 'Strana 2' })).toHaveAttribute('aria-current', 'page')
    await page.goBack()
    await expect(rozsah(page)).toHaveText(/^1–50 z/)
    expect(chyby).toEqual([])
  })

  test('založenie položky s cenou, nová cena s platnosťou a história, zmena ceny zo zoznamu na dva kliky', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    const nazov = `${PREDPONA} Dlažba ${znacka()}`
    await otvorCennik(page)
    const pridat = page.getByRole('button', { name: 'Pridať položku' })
    await pridat.click()
    await expect(panel(page)).toBeVisible()
    await expect(panel(page).getByRole('heading', { name: 'Nová položka' })).toBeVisible()
    await expect(panel(page).getByLabel('Názov položky', { exact: true })).toBeFocused()

    // chyby pri poliach ešte pred odoslaním
    await panel(page).getByRole('button', { name: 'Pridať do cenníka' }).click()
    await expect(panel(page).getByLabel('Názov položky', { exact: true })).toHaveAttribute('aria-invalid', 'true')
    await expect(panel(page).getByText('Zadajte názov položky.')).toBeVisible()
    await expect(panel(page).getByText('Vyberte konfigurátor.')).toBeVisible()

    await panel(page).getByLabel('Názov položky', { exact: true }).fill(nazov)
    await panel(page).getByLabel('Konfigurátor', { exact: true }).selectOption('podlaha')
    await panel(page).getByLabel('MJ', { exact: true }).selectOption('m²')
    await panel(page).getByLabel('Výrobca', { exact: true }).fill('Rako')
    await panel(page).getByLabel('Nákup / m²', { exact: true }).fill('20')
    await expect(panel(page).getByText(/Predaj bude .* pri prirážke/)).toBeVisible()
    await panel(page).getByRole('button', { name: 'Pridať do cenníka' }).click()

    // panel ukáže založenú položku s cenou a históriou
    await expect(panel(page).getByRole('heading', { name: nazov })).toBeVisible()
    await expect(page).toHaveURL(/polozka=[0-9a-f-]{36}/)
    const suhrn = panel(page).locator('[data-rz="suhrn-ceny"]')
    await expect(suhrn).toContainText('Predaj / MJ pri prirážke')
    expect(await text(suhrn)).toContain('20,00 €')
    await expect(historia(page)).toHaveCount(1)
    await expect(historia(page).first()).toHaveAttribute('data-platna', 'true')

    // nová cena dnes → platí hneď; neplatná suma → chyba pri poli
    const nakup = panel(page).getByLabel('Nákup / m²', { exact: true })
    await nakup.fill('abc')
    await panel(page).getByRole('button', { name: 'Uložiť cenu' }).click()
    await expect(nakup).toHaveAttribute('aria-invalid', 'true')
    await expect(panel(page).getByText(/Nákup \/ MJ musí byť nezáporná suma/)).toBeVisible()
    await nakup.fill('22,5')
    await panel(page).getByRole('button', { name: 'Uložiť cenu' }).click()
    await expect(panel(page).getByText(`Nová cena je uložená a platí od ${fd(datumOd(0))}.`)).toBeVisible()
    await expect(historia(page)).toHaveCount(2)
    expect(await text(historia(page).first())).toContain('22,50 €')
    await expect(historia(page).first()).toHaveAttribute('data-platna', 'true')

    // budúca cena: zapíše sa, ale platná ostáva dnešná; dátum sa píše D. M. RRRR (aj bez medzier), neplatný má hlášku
    const buduca = datumOd(30)
    const platiOd = panel(page).getByLabel('Platí od', { exact: true })
    await expect(platiOd).toHaveValue(fd(datumOd(0)))
    await expect(platiOd).toHaveAttribute('placeholder', 'D. M. RRRR')
    await panel(page).getByLabel('Nákup / m²', { exact: true }).fill('25')
    await platiOd.fill('31.2.2027')
    await platiOd.press('Tab')
    await expect(platiOd).toHaveAttribute('aria-invalid', 'true')
    await expect(platiOd).toHaveAccessibleDescription('Dátum zadajte v tvare D. M. RRRR, napríklad 1. 3. 2026.')
    await expect(panel(page).getByRole('button', { name: 'Vybrať dátum v kalendári' })).toBeFocused()
    const [rok, mesiac, den] = buduca.split('-').map(Number)
    await platiOd.fill(`${den}.${mesiac}.${rok}`)
    await platiOd.press('Tab')
    await expect(platiOd).toHaveValue(fd(buduca))
    await expect(platiOd).not.toHaveAttribute('aria-invalid', 'true')
    await panel(page).getByLabel('Zdroj (nepovinné)', { exact: true }).fill('cenník 2027')
    await panel(page).getByRole('button', { name: 'Uložiť cenu' }).click()
    await expect(panel(page).getByText(`Nová cena je uložená a začne platiť ${fd(buduca)}.`)).toBeVisible()
    await expect(historia(page)).toHaveCount(3)
    await expect(historia(page).first()).toContainText('začne platiť')
    await expect(historia(page).first()).toContainText('cenník 2027')
    await expect(historia(page).first()).toContainText('E2E Admin')
    await expect(historia(page).nth(1)).toHaveAttribute('data-platna', 'true')
    await expect(suhrn).toContainText(`Od ${fd(buduca)} platí nová cena`)

    // Esc zavrie panel, adresa bez položky, focus späť na „Pridať položku“
    await page.keyboard.press('Escape')
    await expect(panel(page)).toBeHidden()
    await expect(page).not.toHaveURL(/polozka=/)
    await expect(pridat).toBeFocused()

    // zmena ceny zo zoznamu: klik na predaj → pole ceny má focus → Enter
    await page.getByRole('searchbox', { name: /Hľadať v cenníku/ }).fill(nazov)
    await expect(rozsah(page)).toHaveText(/^1\spoložka$/)
    await expect(riadok(page, nazov)).toContainText('Rako')
    await riadok(page, nazov).getByRole('button', { name: /zmeniť cenu/ }).click()
    await expect(panel(page).getByLabel('Nákup / m²', { exact: true })).toBeFocused()
    await page.keyboard.type('30')
    await page.keyboard.press('Enter')
    await expect(historia(page)).toHaveCount(4)
    // Späť v prehliadači zavrie panel (otvorenie pridalo záznam histórie); zoznam má novú cenu
    await page.goBack()
    await expect(panel(page)).toBeHidden()
    await expect(page).toHaveURL(new RegExp(`hladat=`))
    await expect(riadok(page, nazov)).toContainText(`30,00${NB}€`)
    expect(chyby).toEqual([])
  })

  test('import: výber súboru po slovensky (Vybrať súbor, názov alebo „Nie je vybraný žiadny súbor“), ovládanie klávesnicou', async ({ page }) => {
    await otvorCennik(page)
    await page.getByRole('button', { name: 'Import', exact: true }).click()
    const vyber = panel(page).locator('[data-rz="vyber-importu"]')
    const pole = vyber.getByLabel('Súbor cenníka')
    await expect(pole).toHaveAttribute('type', 'file')
    await expect(pole).toHaveAttribute('accept', /\.xlsx/)
    await expect(vyber).toContainText('Vybrať súbor')
    await expect(vyber).toContainText('Nie je vybraný žiadny súbor')
    await expect(pole).toHaveAccessibleDescription(/Môžete ho sem aj potiahnuť\. Nie je vybraný žiadny súbor$/)
    // Shift+Tab zo „Stiahnuť vzor“ na pole súboru – focus na ňom, obrys má viditeľné tlačidlo
    await panel(page).getByRole('button', { name: 'Stiahnuť vzor' }).focus()
    await page.keyboard.press('Shift+Tab')
    await expect(pole).toBeFocused()
    const obrys = await vyber.getByText('Vybrať súbor', { exact: true }).evaluate((el) => getComputedStyle(el).outlineStyle)
    expect(obrys).toBe('solid')
  })

  test('zmazanie položky: potvrdenie je modálne, Esc aj Nechať zavrú iba potvrdenie (panel ostane) a vrátia focus na „Zmazať“', async ({ page }) => {
    const chyby = sledujChyby(page)
    const nazov = `${PREDPONA} Zmazanie ${znacka()}`
    const id = await zalozPolozku(nazov, { nakup: '5' })
    await otvorCennik(page, `/sprava/cennik?polozka=${id}`)
    await expect(panel(page).getByRole('heading', { name: nazov })).toBeVisible()
    const akcie = panel(page).locator('[data-rz="akcie-polozky"]')
    const zmazat = akcie.getByRole('button', { name: 'Zmazať', exact: true })
    await zmazat.click()
    const potvrdenie = akcie.getByRole('alertdialog')
    await overModalnePotvrdenie(page, potvrdenie, {
      nazov: `Zmazať položku „${nazov}“ natrvalo aj s históriou cien?`,
      popis: 'Nepoužíva ju žiadna zákazka ani zostava. Ak ju chcete iba skryť, archivujte ju.',
      tlacidla: ['Zmazať natrvalo', 'Nechať'],
    })
    // Esc zavrie potvrdenie, nie panel; „Zmazať“ (potvrdenie ho nahradilo) dostane focus späť
    await page.keyboard.press('Escape')
    await expect(potvrdenie).toHaveCount(0)
    await expect(panel(page)).toBeVisible()
    await expect(zmazat).toBeFocused()
    await zmazat.click()
    await potvrdenie.getByRole('button', { name: 'Nechať' }).click()
    await expect(potvrdenie).toHaveCount(0)
    await expect(zmazat).toBeFocused()
    await zmazat.click()
    await potvrdenie.getByRole('button', { name: 'Zmazať natrvalo' }).click()
    await expect(panel(page)).toBeHidden()
    const zvysne = await sDatabazou((db) => db.execute<{ n: number }>(sql`select count(*)::int as n from katalog_polozka where id = ${id}`))
    expect(zvysne.rows[0]?.n).toBe(0)
    expect(chyby).toEqual([])
  })

  test('úprava údajov so súbežnou zmenou, duplikovanie, archivácia a obnova', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    const tag = znacka()
    const nazov = `${PREDPONA} Lišta ${tag}`
    const id = await zalozPolozku(nazov, { nakup: '8' })
    await otvorCennik(page, `/sprava/cennik?polozka=${id}`)
    await expect(panel(page).getByRole('heading', { name: nazov })).toBeVisible()
    await expect(panel(page).locator('[data-rz="pouzitie-polozky"]')).toContainText('Zatiaľ nie je v žiadnej zákazke')

    // kód, ktorý už má iná položka → hláška servera pri poli Kód
    await zalozPolozku(`${PREDPONA} Iná ${tag}`, { kod: `E2E-DUP-${tag}` })
    const udaje = panel(page).getByRole('form', { name: 'Údaje položky' })
    const kod = udaje.getByLabel('Kód v cenníku', { exact: true })
    await kod.fill(`E2E-DUP-${tag}`)
    await udaje.getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(udaje.getByText(`Kód „E2E-DUP-${tag}“ už má položka cenníka „${PREDPONA} Iná ${tag}“.`)).toBeVisible()
    await expect(kod).toHaveAttribute('aria-invalid', 'true')

    // úprava kódu, popisu (viacriadkový, pre asistenta) a poznámky
    await kod.fill(`E2E-${tag}`)
    await udaje.getByLabel('Popis', { exact: true }).fill('Lišta k plávajúcej podlahe.\nDo chodby aj izieb.')
    await udaje.getByLabel('Interná poznámka', { exact: true }).fill('Iba pre nás')
    await udaje.getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(udaje.getByText('Údaje položky sú uložené.')).toBeVisible()
    await expect(udaje.getByRole('button', { name: 'Uložiť zmeny' })).toBeDisabled()
    const [ulozena] = await sDatabazou((db) => db.execute<{ popis: string }>(sql`select popis from katalog_polozka where id = ${id}`)).then((r) => r.rows)
    expect(ulozena?.popis).toBe('Lišta k plávajúcej podlahe.\nDo chodby aj izieb.')

    // súbežná zmena: niekto iný medzitým položku premenoval
    await sDatabazou((db) => db.execute(sql`update katalog_polozka set nazov = ${`${nazov} B`} where id = ${id}`))
    await udaje.getByLabel('Interná poznámka', { exact: true }).fill('Moja zmena')
    await udaje.getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(udaje.getByText(/medzitým zmenil/)).toBeVisible()
    await udaje.getByRole('button', { name: 'Načítať aktuálne údaje' }).click()
    await expect(panel(page).getByRole('heading', { name: `${nazov} B` })).toBeVisible()
    await expect(udaje.getByLabel('Názov položky', { exact: true })).toHaveValue(`${nazov} B`)
    await expect(udaje.getByLabel('Interná poznámka', { exact: true })).toHaveValue('Iba pre nás')

    // duplikovať → panel kópie s focusom v názve
    await panel(page).getByRole('button', { name: 'Duplikovať' }).click()
    await expect(panel(page).getByRole('heading', { name: `${nazov} B (kópia)` })).toBeVisible()
    await expect(panel(page).getByRole('form', { name: 'Údaje položky' }).getByLabel('Názov položky', { exact: true })).toBeFocused()
    await expect(historia(page)).toHaveCount(1)

    // archivovať a obnoviť
    await panel(page).getByRole('button', { name: 'Archivovať' }).click()
    await expect(panel(page).getByText(/Položka je archivovaná/)).toBeVisible()
    await expect(panel(page).getByText('archivovaná – konfigurátor ju neponúka')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(panel(page)).toBeHidden()
    await page.getByRole('searchbox', { name: /Hľadať v cenníku/ }).fill(`Lišta ${tag}`)
    await expect(rozsah(page)).toHaveText(/^1\spoložka$/)
    await page.getByRole('group', { name: 'Zobraziť' }).getByRole('button', { name: /^Archív/ }).click()
    await expect(rozsah(page)).toHaveText(/^1\spoložka$/)
    await riadok(page, `${nazov} B (kópia)`).getByRole('button', { name: `${nazov} B (kópia)`, exact: true }).click()
    await panel(page).getByRole('button', { name: 'Obnoviť' }).click()
    await expect(panel(page).getByText(/Položka je obnovená/)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-rz="prazdny-cennik"]')).toBeVisible()
    expect(chyby).toEqual([])
  })

  test('hromadne: zmena ceny o % s náhľadom, presun do sekcie, archivácia s vrátením', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    const tag = znacka()
    await zalozPolozku(`${PREDPONA} Hromadne A ${tag}`, { nakup: '10' })
    await zalozPolozku(`${PREDPONA} Hromadne B ${tag}`, { nakup: '20' })
    await zalozPolozku(`${PREDPONA} Hromadne C ${tag}`, { nakup: null })
    await otvorCennik(page, `/sprava/cennik?hladat=${tag}`)
    await expect(rozsah(page)).toHaveText(/^3\spoložky$/)
    const pas = page.locator('[data-rz="hromadne-akcie"]')
    await tabulka(page).getByRole('checkbox', { name: 'Vybrať všetky položky na strane' }).check()
    await expect(pas.getByRole('heading', { name: /Vybrané: 3\spoložky/ })).toBeVisible()

    // zmena o %: pred potvrdením počet a príklad
    await pas.getByRole('button', { name: 'Zmeniť cenu o %' }).click()
    await pas.getByRole('textbox', { name: 'Zmena ceny' }).fill('10')
    const nahlad = pas.locator('[data-rz="nahlad-zmeny-cien"]')
    await expect(nahlad).toContainText('Zmení sa cena 2 položiek')
    await expect(nahlad).toContainText(/1\spoložka bez ceny sa preskočí/)
    expect(await text(nahlad)).toMatch(/Napríklad E2E Cenník Hromadne A .*: nákup 10,00 € → 11,00 €/)
    await pas.getByRole('button', { name: 'Zmeniť ceny' }).click()
    const oznam = page.locator('[data-rz="oznam-cennika"]')
    await expect(oznam).toContainText(`Nová cena platí od ${fd(datumOd(0))} pri 2 položkách.`)
    await expect(oznam).toContainText('Preskočené')
    await expect(riadok(page, `${PREDPONA} Hromadne A ${tag}`)).toContainText(`11,00${NB}€`)
    await expect(riadok(page, `${PREDPONA} Hromadne B ${tag}`)).toContainText(`22,00${NB}€`)

    // presun do vlastnej sekcie
    await tabulka(page).getByRole('checkbox', { name: 'Vybrať všetky položky na strane' }).check()
    await pas.getByRole('button', { name: 'Presunúť do sekcie' }).click()
    await pas.getByLabel('Sekcia', { exact: true }).selectOption({ label: 'Vlastná sekcia…' })
    await pas.getByLabel('Názov sekcie', { exact: true }).fill(`${PREDPONA} sekcia`)
    await pas.getByRole('button', { name: /^Presunúť 3/ }).click()
    await expect(oznam).toContainText(`Do sekcie „${PREDPONA} sekcia“ sa presunulo: 3`)
    await expect(tabulka(page).getByRole('rowheader', { name: new RegExp(`^${PREDPONA} sekcia · 3`) })).toBeVisible()

    // archivovať všetky, potom Vrátiť
    await tabulka(page).getByRole('checkbox', { name: 'Vybrať všetky položky na strane' }).check()
    await pas.getByRole('button', { name: 'Archivovať' }).click()
    await expect(oznam).toContainText(/Archivované: 3\spoložky/)
    await expect(page.locator('[data-rz="prazdny-cennik"]')).toBeVisible()
    await oznam.getByRole('button', { name: 'Vrátiť' }).click()
    await expect(oznam).toContainText('Vrátené.')
    await expect(rozsah(page)).toHaveText(/^3\spoložky$/)
    expect(chyby).toEqual([])
  })

  test('export XLSX a CSV aktuálneho filtra, vzor a import s náhľadom', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    const tag = znacka()
    const kod = `E2E-IMP-${tag}`
    await zalozPolozku(`${PREDPONA} Import ${tag}`, { nakup: '10', kod })
    await otvorCennik(page, `/sprava/cennik?hladat=${tag}`)

    // export aktuálneho filtra
    await page.getByRole('button', { name: 'Export' }).click()
    const [xlsx] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Excel (.xlsx)' }).click()])
    expect(xlsx.suggestedFilename()).toMatch(/^cennik-\d{4}-\d{2}-\d{2}\.xlsx$/)
    expect(readFileSync(await xlsx.path()).subarray(0, 2).toString()).toBe('PK')
    await page.getByRole('button', { name: 'Export' }).click()
    const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^CSV/ }).click()])
    const riadky = readFileSync(await csv.path(), 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/)
    expect(riadky[0]).toContain('Názov')
    expect(riadky).toHaveLength(2) // hlavička + položka vo filtri
    expect(riadky[1]).toContain(kod)

    // import: vzor, súbor → náhľad → potvrdenie → výsledok
    await page.getByRole('button', { name: 'Import', exact: true }).click()
    await expect(panel(page).getByRole('heading', { name: 'Import z Excelu alebo CSV' })).toBeVisible()
    const [vzor] = await Promise.all([page.waitForEvent('download'), panel(page).getByRole('button', { name: 'Stiahnuť vzor' }).click()])
    expect(vzor.suggestedFilename()).toBe('cennik-vzor-importu.xlsx')
    // vzor sa dá hneď naimportovať: náhľad 2 nové položky bez chýb (nepoužije sa)
    await panel(page)
      .getByLabel('Súbor cenníka')
      .setInputFiles({ name: vzor.suggestedFilename(), mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: readFileSync(await vzor.path()) })
    const nahladVzoru = panel(page).locator('[data-rz="nahlad-importu"]')
    await expect(nahladVzoru.locator('[data-pocet="nove"] dd')).toHaveText('2')
    await expect(nahladVzoru.locator('[data-rz="import-chybne"]')).toHaveCount(0)
    await panel(page).getByRole('button', { name: 'Vybrať iný súbor' }).click()
    const subor = [
      'Kód;Názov;Konfigurátor;MJ;Nákup / MJ;Dodávateľ',
      `${kod};${PREDPONA} Import ${tag};Podlaha;m2;12,5;`,
      `;${PREDPONA} Nová ${tag};Podlaha;m2;7,9;`,
      `;${PREDPONA} Zlá ${tag};Neexistuje;ks;1;`,
      `;${PREDPONA} S dodávateľom ${tag};Podlaha;ks;3;${PREDPONA} Dodávateľ ${tag}`,
    ].join('\r\n')
    await panel(page)
      .getByLabel('Súbor cenníka')
      .setInputFiles({ name: `cennik-${tag}.csv`, mimeType: 'text/csv', buffer: Buffer.from(`﻿${subor}\r\n`, 'utf8') })
    const nahlad = panel(page).locator('[data-rz="nahlad-importu"]')
    await expect(nahlad).toBeVisible()
    await expect(nahlad.locator('[data-pocet="zmenene"] dd')).toHaveText('1')
    await expect(nahlad.locator('[data-rz="import-chybne"]')).toContainText('Neexistuje')
    const zmenene = nahlad.locator('[data-rz="import-zmenene"]')
    expect(await text(zmenene)).toMatch(/nákup 10,00 €\s*→\s*na\s*nákup 12,50 €/)
    await expect(nahlad.locator('[data-rz="import-nove"]')).toContainText(`${PREDPONA} Nová ${tag}`)
    // neznámy dodávateľ sa pri importe založí – náhľad ho vypíše s počtom riadkov
    await expect(nahlad.locator('[data-rz="import-dodavatelia"]')).toContainText(`${PREDPONA} Dodávateľ ${tag}`)
    await expect(nahlad.locator('[data-rz="import-dodavatelia"]')).toContainText(/1\sriadok/)
    await expect(nahlad.locator('[data-pocet="nove"] dd')).toHaveText('2')
    await expect(nahlad.locator('[data-pocet="chybne"] dd')).toHaveText('1')
    await nahlad.getByRole('button', { name: 'Použiť import' }).click()
    await expect(panel(page).locator('[data-rz="vysledok-importu"] [role="status"]')).toHaveText(/^Import je hotový: 2\snové položky, 1\szmenená položka, .*1\snový dodávateľ\. 1\schybný riadok sa preskočil\.$/)
    await page.keyboard.press('Escape')
    await otvorCennik(page, `/sprava/cennik?hladat=${tag}`)
    await expect(riadok(page, `${PREDPONA} Import ${tag}`)).toContainText(`12,50${NB}€`)
    await expect(riadok(page, `${PREDPONA} Nová ${tag}`)).toHaveCount(1)
    await expect(riadok(page, `${PREDPONA} S dodávateľom ${tag}`)).toContainText(`${PREDPONA} Dodávateľ ${tag}`)
    expect(chyby).toEqual([])
  })

  test('mobil: karty po sekciách, hľadanie, nová cena z karty v paneli cez celú obrazovku', async ({ page }) => {
    test.skip(test.info().project.name !== 'mobil-390', 'jadro na mobile')
    const chyby = sledujChyby(page)
    const tag = znacka()
    const nazov = `${PREDPONA} Mobil ${tag}`
    await zalozPolozku(nazov, { nakup: '10' })
    await otvorCennik(page)
    await expect(page.locator('[data-rz="karty-cennika"]')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Pridať položku' })).toBeVisible()
    await page.getByRole('searchbox', { name: /Hľadať v cenníku/ }).fill(`mobil ${tag}`)
    await expect(rozsah(page)).toHaveText(/^1\spoložka$/)
    const karta = page.locator('[data-rz="karty-cennika"] li[data-polozka]')
    await expect(karta).toHaveCount(1)
    await expect(karta).toContainText(nazov)
    await karta.getByRole('button', { name: /zmeniť cenu/ }).click()
    const dialog = panel(page)
    await expect(dialog).toBeVisible()
    expect(Math.round((await dialog.locator(':scope > div').boundingBox())?.width ?? 0)).toBe(page.viewportSize()?.width)
    await expect(dialog.getByLabel('Nákup / m²', { exact: true })).toBeFocused()
    await page.keyboard.type('12')
    await dialog.getByRole('button', { name: 'Uložiť cenu' }).click()
    await expect(historia(page)).toHaveCount(2)
    await dialog.getByRole('button', { name: 'Zavrieť panel' }).click()
    await expect(dialog).toBeHidden()
    await expect(karta).toContainText(`12,00${NB}€`)
    expect(chyby).toEqual([])
  })

  test('rozloženie: tabuľka od 1 280 px, inak karty; panel cez celú šírku na mobile; bez vodorovného posuvu', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorCennik(page)
    const sirka = page.viewportSize()?.width ?? 0
    if (sirka >= 1280) {
      await expect(tabulka(page)).toBeVisible()
      await expect(page.locator('[data-rz="karty-cennika"]')).toBeHidden()
    } else {
      await expect(tabulka(page)).toBeHidden()
      await expect(page.locator('[data-rz="karty-cennika"]')).toBeVisible()
    }
    const [sirkaDok, okno] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
    expect(sirkaDok).toBeLessThanOrEqual(okno as number)
    await page.locator('[data-polozka]').filter({ visible: true }).first().getByRole('button').first().click()
    await expect(panel(page)).toBeVisible()
    const box = await panel(page).locator(':scope > div').boundingBox()
    if (sirka < 768) expect(Math.round(box?.width ?? 0)).toBe(sirka)
    else expect(Math.round(box?.width ?? 0)).toBeLessThanOrEqual(560)
    expect(chyby).toEqual([])
  })
})

test.describe('Rozpočtár', () => {
  test.use({ storageState: STAV_PRIHLASENIA.rozpoctar })

  test('vidí Správu s Cenníkom, cenník aj nákup a históriu, ale nič nemení', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    await otvorStranku(page, '/zakazky')
    await hlavna(page).getByRole('link', { name: 'Správa' }).click()
    await expect(page).toHaveURL(/\/sprava$/)
    const karty = page.getByRole('list', { name: 'Obrazovky Správy' }).getByRole('link')
    // Rozpočtár číta Cenník, Dodávateľov a Číselníky (Cenník prvý)
    await expect(karty).toHaveCount(3)
    await expect(karty.first()).toContainText('Cenník')
    await expect(karty.first()).toContainText(/\d+\spoložiek/)
    await karty.first().click()
    await expect(page.getByRole('heading', { level: 1, name: 'Cenník' })).toBeVisible()
    await expect(page.locator('[data-rz="suhrn-cennika"]')).toContainText('iba na čítanie')
    await expect(page.getByRole('button', { name: 'Pridať položku' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Import', exact: true })).toHaveCount(0)
    await expect(page.getByRole('checkbox')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /zmeniť cenu|Doplniť cenu/ })).toHaveCount(0)
    await expect(tabulka(page).getByRole('columnheader', { name: 'Nákup / MJ' })).toBeVisible()

    await tabulka(page).getByRole('rowheader').filter({ has: page.getByRole('button') }).first().getByRole('button').click()
    await expect(panel(page)).toBeVisible()
    await expect(panel(page).locator('[data-rz="suhrn-ceny"]')).toContainText('Nákup / MJ')
    await expect(historia(page).first()).toBeVisible()
    await expect(panel(page).getByText('Cenník upravuje administrátor.')).toBeVisible()
    await expect(panel(page).getByRole('textbox')).toHaveCount(0)
    await expect(panel(page).getByRole('button', { name: /Uložiť|Duplikovať|Archivovať/ })).toHaveCount(0)
    await page.keyboard.press('Escape')

    // export smie aj Rozpočtár
    await page.getByRole('button', { name: 'Export' }).click()
    const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^CSV/ }).click()])
    expect(csv.suggestedFilename()).toMatch(/\.csv$/)
    // adresa novej položky Rozpočtárovi panel neotvorí
    await otvorCennik(page, '/sprava/cennik?polozka=nova')
    await expect(panel(page)).toHaveCount(0)
    expect(chyby).toEqual([])
  })
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('Cenník nevidí: „Nemáte oprávnenie“, bez tabuľky a bez Správy v navigácii', async ({ page }) => {
    iba1440()
    const odpoved = await otvorStranku(page, '/sprava/cennik')
    expect(odpoved?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: 'Cenník' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Nemáte oprávnenie' })).toBeVisible()
    await expect(page.getByRole('table')).toHaveCount(0)
    await expect(hlavna(page).getByRole('link', { name: 'Správa' })).toHaveCount(0)
  })
})
