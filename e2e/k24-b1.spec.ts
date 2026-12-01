import type { Browser, Page, TestInfo } from '@playwright/test'
import { eq, sql } from 'drizzle-orm'
import { vytvorAuth } from '../lib/auth/konfiguracia.ts'
import { nastaveniaZProstredia } from '../lib/auth/server.ts'
import { VZOR_ZAKAZKA_ID } from '../lib/data/vzor.ts'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { relacia } from '../lib/db/schema/auth.ts'
import { zakazkaKlient } from '../lib/db/schema/zakazka.ts'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { cakajNaUlozenie, dialogNovejZakazky, jeMobil, nazovZakazky, otvorPanel, otvorZakazku, otvorZakazky, prihlasenyAko, upracZakazky, zalozZakazku, zasuvka } from './priprava/k4'
import { sDatabazou } from './priprava/k4-sprava'
import { zalozZakazkuSMiestnostami } from './priprava/k7'
import { miestnostiVDb, poleMiestnosti } from './priprava/k7-miestnosti'
import { BEZ_PRIHLASENIA, HESLO_E2E } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Kolo k24, balík B1 – účet, prihlásenie a zákazky (docs/KOLO-K24.md R4, R5, R9):
 * - a-A3 – relácia počas práce zanikne (zmazaná v DB, cookie vypršala): ťuk nepresmeruje, zmena ostane, pri lište
 *   „Prihlásenie skončilo – zmeny sa neuložili · Prihlásiť sa“; prihlásenie v novej karte s dôvodom a e-mailom, po
 *   návrate do karty sa zmeny uložia; stránka s neplatnou reláciou presmeruje s dôvodom;
 * - a-A2 – vzor firmy: štítok v zozname, pás v otvorenom vzore, archivovať ho smie iba správca;
 * - a-B5 – dočasné heslo s adresou aplikácie a „Kopírovať prihlásenie“; a-C1 – rola bez predvoľby;
 * - a-C5 – vynútená zmena hesla: veta pri dočasnom hesle, „Heslo je nastavené.“ iba pri prvom príchode;
 * - a-B6 – našepkávanie klienta v Novej zákazke a v Údajoch zákazky;
 * - a-C4, b-C9 – zásuvka na telefóne: zoznam konfigurátorov bez vlastného boxu, ☰ „Otvoriť menu“, zásuvka „Menu“.
 * Vlastní používatelia e2e-k24b1-*@test.sk (globálna príprava ich pri ďalšom behu zmaže), zákazky „K24 B1 …“ test
 * uprace.
 */

const ZAKLAD = 'K24 B1'
const RIADOK_KONCA = /^Prihlásenie skončilo – zmeny sa neuložili\s*·\s*Prihlásiť sa/

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
})

// ——— vlastní používatelia ———

async function sAuth<T>(akcia: (a: ReturnType<typeof vytvorAuth>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const baseURL = test.info().project.use.baseURL
  if (!baseURL) throw new Error('Chýba baseURL.')
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
  try {
    return await akcia(vytvorAuth({ db: databaza, ...nastaveniaZProstredia({ ...process.env, NODE_ENV: 'production', APP_URL: baseURL, BETTER_AUTH_URL: baseURL }) }))
  } finally {
    await databaza.$client.end()
  }
}

function novyEmail(zaklad: string): string {
  return `e2e-k24b1-${zaklad}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@test.sk`
}

/** Nový Rozpočtár s heslom HESLO_E2E (voliteľne s dočasným heslom). */
async function zalozPouzivatela(zaklad: string, { docasne = false }: { docasne?: boolean } = {}): Promise<{ email: string; id: string }> {
  const email = novyEmail(zaklad)
  const { user } = await sAuth((a) =>
    a.api.createUser({ body: { email, name: 'E2E Brat Testovací', password: HESLO_E2E, role: 'rozpoctar', data: { emailVerified: true, musiZmenitHeslo: docasne } } }),
  )
  return { email, id: user.id }
}

/** Nový prehliadač bez prihlásenia so šírkou projektu (vlastná IP kvôli obmedzeniu pokusov prihlásenia). */
async function novyPrehliadac(browser: Browser, testInfo: TestInfo): Promise<Page> {
  const { viewport, deviceScaleFactor, isMobile, hasTouch, baseURL, locale, timezoneId } = testInfo.project.use
  const bajt = () => Math.floor(Math.random() * 254) + 1
  const kontext = await browser.newContext({
    viewport,
    deviceScaleFactor,
    isMobile,
    hasTouch,
    baseURL,
    locale,
    timezoneId,
    storageState: BEZ_PRIHLASENIA,
    extraHTTPHeaders: { 'x-forwarded-for': `10.${bajt()}.${bajt()}.${bajt()}` },
  })
  return kontext.newPage()
}

async function prihlasVUi(page: Page, email: string): Promise<void> {
  await otvorStranku(page, '/prihlasenie')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Heslo', { exact: true }).fill(HESLO_E2E)
  await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
  await expect(page).toHaveURL(/\/(zakazky|zmena-hesla)$/)
}

async function zmazRelacie(id: string): Promise<void> {
  await sDatabazou((db) => db.delete(relacia).where(eq(relacia.userId, id)))
}

async function nastavRozmer(page: Page, kod: string, pole: 'dlzka' | 'sirka' | 'vyska', hodnota: string): Promise<void> {
  const p = poleMiestnosti(page, kod, pole)
  await p.fill(hodnota)
  await p.press('Tab')
}

/** „Prihlásiť sa“ pri lište otvorí prihlásenie v novej karte; prihlási sa v nej a vráti sa do pôvodnej karty. */
async function prihlasVNovejKarte(page: Page, email: string): Promise<void> {
  const stav = page.locator('[data-rz="spodna-lista"] [data-rz="stav-ulozenia"]')
  const [karta] = await Promise.all([page.context().waitForEvent('page'), stav.getByRole('link', { name: /^Prihlásiť sa/ }).click()])
  await karta.waitForLoadState()
  await pockajNaHydrataciu(karta)
  expect(new URL(karta.url()).searchParams.get('dovod')).toBe('koniec')
  expect(new URL(karta.url()).searchParams.get('karta')).toBe('nova')
  await expect(karta.getByText('Prihlásenie skončilo – prihláste sa znova.')).toBeVisible()
  // e-mail predvyplnený, focus v hesle
  await expect(karta.getByLabel('E-mail')).toHaveValue(email)
  await expect(karta.getByLabel('Heslo', { exact: true })).toBeFocused()
  await karta.getByLabel('Heslo', { exact: true }).fill(HESLO_E2E)
  await karta.getByRole('button', { name: 'Prihlásiť sa' }).click()
  // karta povie, že je človek prihlásený (alebo sa sama zavrie)
  await expect
    .poll(async () => karta.isClosed() || (await karta.getByText('Ste prihlásený – vráťte sa do pôvodnej karty, zmeny sa uložia.').isVisible().catch(() => false)))
    .toBe(true)
  if (!karta.isClosed()) await karta.close()
  // návrat do pôvodnej karty (bez prehliadača v popredí udalosť pošle test)
  await page.bringToFront()
  await page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('focus'))
  })
}

// ——— a-A3 ———

test('a-A3: relácia zanikne počas práce – zmeny ostanú, „Prihlásiť sa“ v novej karte, po návrate sa uložia; vypršaná cookie rovnako; stránka povie dôvod', async ({ browser }, testInfo) => {
  test.setTimeout(150_000)
  const brat = await zalozPouzivatela('koniec')
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo))
  const page = await novyPrehliadac(browser, testInfo)
  await prihlasVUi(page, brat.email)
  await otvorZakazku(page, id, 2)
  const stav = page.locator('[data-rz="spodna-lista"] [data-rz="stav-ulozenia"]')
  await nastavRozmer(page, 'm1', 'dlzka', '5,5')
  await cakajNaUlozenie(page)

  // správca bratovi zrušil prihlásenia (reset hesla, deaktivácia, „Odhlásiť z ostatných zariadení“)
  await zmazRelacie(brat.id)
  await nastavRozmer(page, 'm1', 'dlzka', '6,1')
  await expect(stav).toHaveText(RIADOK_KONCA)
  await expect(page.locator('[data-rz="ukladanie-ramu"]')).toHaveAttribute('data-stav', 'neprihlaseny')
  // nič nepresmerovalo, zmena je na obrazovke
  await expect(page).toHaveURL(/\/vymery$/)
  await expect(poleMiestnosti(page, 'm1', 'dlzka')).toHaveValue('6,10')
  // ďalšia zmena sa pridá – stav to hovorí ďalej
  await nastavRozmer(page, 'm2', 'sirka', '3,3')
  await expect(stav).toHaveText(RIADOK_KONCA)
  expect((await miestnostiVDb(id)).find((m) => m.kod === 'm1')?.dlzka).toBe(5.5)

  await prihlasVNovejKarte(page, brat.email)
  await expect(stav).toHaveText('Uložené')
  await cakajNaUlozenie(page)
  const ulozene = await miestnostiVDb(id)
  expect(ulozene.find((m) => m.kod === 'm1')?.dlzka).toBe(6.1)
  expect(ulozene.find((m) => m.kod === 'm2')?.sirka).toBe(3.3)

  // cookie relácie vypršala (7 dní) – server action ide ďalej k stráži, ktorá vráti „neprihlaseny“
  await page.context().clearCookies({ name: 'rozpocet.session_token' })
  await nastavRozmer(page, 'm3', 'vyska', '2,7')
  await expect(stav).toHaveText(RIADOK_KONCA)
  await expect(page).toHaveURL(/\/vymery$/)
  await prihlasVNovejKarte(page, brat.email)
  await expect(stav).toHaveText('Uložené')
  await cakajNaUlozenie(page)
  expect((await miestnostiVDb(id)).find((m) => m.kod === 'm3')?.vyska).toBe(2.7)

  // bez neuložených zmien: prechod na inú stránku s reláciou, ktorá už neplatí, povie dôvod
  await zmazRelacie(brat.id)
  await otvorStranku(page, '/zakazky')
  await expect(page).toHaveURL(/\/prihlasenie\?spat=%2Fzakazky&dovod=koniec$/)
  await expect(page.getByText('Prihlásenie skončilo – prihláste sa znova.')).toBeVisible()
  await page.context().close()
})

// ——— a-A2 ———

test.describe('a-A2 vzor firmy – rozpočtár', () => {
  test('štítok v zozname, pás v otvorenom vzore; archivovať vzor nesmie (iná zákazka áno)', async ({ page }, testInfo) => {
    const ina = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
    await otvorZakazky(page)
    await pockajNaHydrataciu(page)
    const vzor = page.locator(`[data-zakazka="${VZOR_ZAKAZKA_ID}"]`)
    await expect(vzor.locator('[data-rz="stitok-vzoru"]')).toHaveText('vzor firmy')
    await expect(page.locator(`[data-zakazka="${ina}"] [data-rz="stitok-vzoru"]`)).toHaveCount(0)
    await vzor.getByRole('button', { name: /^Ďalšie akcie – / }).click()
    const menu = page.getByRole('menu', { name: /^Ďalšie akcie – VZOR/ })
    await expect(menu.getByRole('menuitem', { name: 'Zmeniť stav' })).toBeVisible()
    await expect(menu.getByRole('menuitem', { name: 'Archivovať' })).toHaveCount(0)
    await page.keyboard.press('Escape')
    const riadokIny = page.locator(`[data-zakazka="${ina}"]`)
    await riadokIny.getByRole('button', { name: /^Ďalšie akcie – / }).click()
    await expect(page.getByRole('menu', { name: /^Ďalšie akcie – K24 B1/ }).getByRole('menuitem', { name: 'Archivovať' })).toBeVisible()
    await page.keyboard.press('Escape')

    // otvorený vzor: tichý pás pod prvým riadkom; iná zákazka ho nemá
    await otvorZakazku(page, VZOR_ZAKAZKA_ID)
    await expect(page.locator('[data-rz="pas-vzoru"]')).toHaveText('Toto je vzor firmy – zmeny pôjdu do každej novej zákazky Zo vzoru.')
    await otvorZakazku(page, ina)
    await expect(page.locator('[data-rz="pas-vzoru"]')).toHaveCount(0)
  })
})

test.describe('a-A2 vzor firmy – správca', () => {
  test.use(prihlasenyAko('admin'))
  test('správca vzor archivovať smie (Archivovať je v ponuke)', async ({ page }) => {
    await otvorZakazky(page)
    await pockajNaHydrataciu(page)
    const vzor = page.locator(`[data-zakazka="${VZOR_ZAKAZKA_ID}"]`)
    await vzor.getByRole('button', { name: /^Ďalšie akcie – / }).click()
    await expect(page.getByRole('menu', { name: /^Ďalšie akcie – / }).getByRole('menuitem', { name: 'Archivovať' })).toBeVisible()
    await page.keyboard.press('Escape')
  })
})

// ——— a-C1, a-B5 ———

test.describe('a-C1, a-B5 – nový používateľ (správca)', () => {
  test.use(prihlasenyAko('admin'))
  test('rola bez predvoľby (Založiť nečinné s vetou), dočasné heslo s adresou aplikácie a „Kopírovať prihlásenie“', async ({ page, context, baseURL }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await otvorStranku(page, '/sprava/pouzivatelia')
    await page.getByRole('button', { name: 'Nový používateľ', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Nový používateľ' })
    const rola = dialog.getByLabel('Rola', { exact: true })
    await expect(rola).toHaveValue('')
    await expect(rola).toHaveAccessibleDescription('Vyberte, čo smie robiť – bez roly sa používateľ nezaloží.')
    const zalozit = dialog.getByRole('button', { name: 'Založiť používateľa' })
    await expect(zalozit).toHaveAttribute('aria-disabled', 'true')
    const email = novyEmail('novy')
    await dialog.getByLabel('Meno a priezvisko').fill('E2E Brat Nový')
    await dialog.getByLabel('E-mail').fill(email)
    // nečinné tlačidlo (aria-disabled) – ťuk naň ukáže hlášku pri Role a nič nezaloží
    await zalozit.click({ force: true })
    await expect(rola).toHaveAccessibleDescription('Vyberte rolu.')
    await expect(dialog).toBeVisible()
    await rola.selectOption('rozpoctar')
    await expect(zalozit).not.toHaveAttribute('aria-disabled', 'true')
    await zalozit.click()
    const blok = page.locator('[data-rz="docasne-heslo"]')
    await expect(blok).toBeFocused()
    const adresa = (baseURL ?? '').replace(/^https:\/\//, '')
    await expect(blok.locator('[data-rz="adresa-aplikacie"]')).toHaveText(`Adresa aplikácie: ${adresa}`)
    await expect(blok).toContainText('Heslo povedzte osobne alebo telefonicky, nie v tom istom e-maile ako adresu.')
    const heslo = (await blok.locator('[data-rz="heslo"]').textContent())?.trim() ?? ''
    await blok.getByRole('button', { name: 'Kopírovať prihlásenie' }).click()
    await expect(blok.getByRole('button', { name: 'Prihlásenie skopírované' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`Adresa: ${baseURL}\nE-mail: ${email}\nDočasné heslo: ${heslo}`)
    await page.getByRole('button', { name: 'Hotovo, heslo som odovzdal' }).click()
    await expect(blok).toHaveCount(0)
  })
})

// ——— a-C5 ———

test('a-C5: vynútená zmena hesla – veta pri dočasnom hesle; „Heslo je nastavené.“ na Zákazkách iba pri prvom príchode', async ({ browser }, testInfo) => {
  const novy = await zalozPouzivatela('docasne', { docasne: true })
  const page = await novyPrehliadac(browser, testInfo)
  await prihlasVUi(page, novy.email)
  await expect(page).toHaveURL(/\/zmena-hesla$/)
  const docasne = page.getByLabel('Dočasné heslo', { exact: true })
  await expect(docasne).toHaveAccessibleDescription('Heslo, ktorým ste sa práve prihlásili.')
  await docasne.fill(HESLO_E2E)
  await page.getByLabel('Nové heslo', { exact: true }).fill('Bratovo-nove-heslo-2026')
  await page.getByLabel('Nové heslo znova', { exact: true }).fill('Bratovo-nove-heslo-2026')
  await page.getByRole('button', { name: 'Nastaviť heslo a pokračovať' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Heslo je nastavené. Začnite tlačidlom Nová zákazka.' })).toBeVisible()
  // parameter z adresy zmizne – ďalší príchod vetu nemá
  await expect(page).toHaveURL(/\/zakazky$/)
  await page.reload()
  await pockajNaHydrataciu(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Zákazky' })).toBeVisible()
  await expect(page.getByText('Heslo je nastavené.')).toHaveCount(0)
  await page.context().close()
})

// ——— a-B6 ———

test('a-B6: Nová zákazka našepká klienta z predošlých zákaziek a prevezme kontakty; Údaje zákazky tiež', async ({ page }, testInfo) => {
  const klient = `Ján Hrubý ${testInfo.project.name} ${Date.now().toString(36)}`
  for (const [nazov, kontakt] of [
    ['Garáž', { telefon: '0905 111 222' }],
    ['Chata', { email: 'jan@hruby.sk' }],
  ] as const) {
    const id = await zalozZakazku(nazovZakazky(`${ZAKLAD} ${nazov}`, testInfo))
    await sDatabazou((db) => db.update(zakazkaKlient).set({ meno: klient, adresa: 'Hlavná 1, Senec', ...kontakt }).where(eq(zakazkaKlient.zakazkaId, id)))
  }
  await otvorZakazky(page)
  await pockajNaHydrataciu(page)
  await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
  const d = dialogNovejZakazky(page)
  const nazov = nazovZakazky(`${ZAKLAD} Dom`, testInfo)
  await d.getByLabel('Názov zákazky').fill(nazov)
  const pole = d.getByLabel('Klient (nepovinné)')
  await pole.fill(klient.slice(0, 9).replace('á', 'a'))
  // nič sa nepredvyplní bez výberu
  await expect(d.getByLabel('Adresa (nepovinné)')).toHaveValue('')
  const navrhy = d.getByRole('list', { name: 'Klienti z predošlých zákaziek' })
  const vyraz = new RegExp(`^${klient.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
  const navrh = navrhy.getByRole('button', { name: vyraz })
  await expect(navrh).toHaveCount(1)
  await expect(navrh).toContainText('Hlavná 1, Senec · 0905 111 222')
  await navrh.click()
  await expect(pole).toHaveValue(klient)
  await expect(d.getByLabel('Adresa (nepovinné)')).toHaveValue('Hlavná 1, Senec')
  await expect(d.locator('[data-rz="prevzate-kontakty"]')).toHaveText('Z predošlej zákazky sa prevezme aj telefón a e-mail.')
  await expect(navrhy).toHaveCount(0)
  await d.getByRole('button', { name: 'Založiť zákazku' }).click()
  await expect(page).toHaveURL(/\/$/)
  const [nova] = await sDatabazou((db) =>
    db.execute<{ telefon: string; email: string; adresa: string }>(sql`select k.telefon, k.email, k.adresa from zakazka z join zakazka_klient k on k.zakazka_id = z.id where z.nazov = ${nazov}`),
  ).then((r) => r.rows)
  expect(nova).toMatchObject({ telefon: '0905 111 222', email: 'jan@hruby.sk', adresa: 'Hlavná 1, Senec' })

  // Údaje zákazky: výber vyplní všetky polia klienta, uloží sa až Uložiť
  const prazdna = await zalozZakazku(nazovZakazky(`${ZAKLAD} Údaje`, testInfo))
  await otvorStranku(page, `/zakazky/${prazdna}`)
  await page.locator('[data-rz="klient-zakazky"]').getByRole('button', { name: 'Upraviť klienta a adresu' }).click()
  const dialog = page.getByRole('dialog', { name: 'Klient a adresa' })
  await dialog.getByLabel('Klient', { exact: true }).fill(klient.slice(0, 6))
  await dialog.getByRole('list', { name: 'Klienti z predošlých zákaziek' }).getByRole('button', { name: vyraz }).click()
  await expect(dialog.getByLabel('Adresa', { exact: true })).toHaveValue('Hlavná 1, Senec')
  await expect(dialog.getByLabel('Telefón')).toHaveValue('0905 111 222')
  await expect(dialog.getByLabel('E-mail')).toHaveValue('jan@hruby.sk')
  await dialog.getByRole('button', { name: 'Uložiť' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('[data-rz="klient-zakazky"]')).toContainText(/Telefón\s*0905 111 222/)
})

// ——— a-C4, b-C9 ———

test('a-C4, b-C9: zásuvka na telefóne – ☰ „Otvoriť menu“, zásuvka „Menu“, zoznam 18 konfigurátorov bez vlastného boxu; od 1 024 px panel bez zmeny', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  const zoznam = (await otvorPanel(page)).getByRole('list', { name: 'Zapnuté konfigurátory' })
  await expect(zoznam.getByRole('listitem')).toHaveCount(18)
  const prete = await zoznam.evaluate((z) => ({ posun: z.scrollHeight - z.clientHeight, pretecenie: getComputedStyle(z).overflowY }))
  if (!jeMobil(page)) {
    // k19 C5: dlhý zoznam sa posúva vo vlastnom boxe (bočný panel)
    expect(prete.pretecenie).toBe('auto')
    return
  }
  await expect(page.locator('[data-rz="horna-lista"]').getByRole('button', { name: 'Otvoriť menu', exact: true })).toHaveAttribute('aria-expanded', 'true')
  await expect(zasuvka(page)).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Menu' }).getByRole('button', { name: 'Zavrieť menu' })).toBeFocused()
  expect(prete).toEqual({ posun: 0, pretecenie: 'visible' })
  await expect(zasuvka(page).locator('[data-rz="dalsie-konfiguratory"]')).toHaveCount(0)
  // posledný konfigurátor je na dosah posunom zásuvky
  const posledny = zoznam.getByRole('listitem').last()
  await posledny.scrollIntoViewIfNeeded()
  await expect(posledny).toBeInViewport()
})
