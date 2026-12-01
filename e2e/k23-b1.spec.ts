import type { Browser, BrowserContext, Page, TestInfo } from '@playwright/test'
import { and, eq, sql } from 'drizzle-orm'
import { novaVerziaDb, odosliVerziuDb, poslednaVerzia } from '../lib/data/jadro/zakazky.ts'
import { modul, polozka } from '../lib/db/schema/rozpocet.ts'
import { pouzivatel } from '../lib/db/schema/auth.ts'
import { eur } from '../lib/kalkulacia/format.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { modulyBezDefinicie } from './priprava/bez-definicie'
import { otvorStranku } from './priprava/hydratacia'
import { cakajNaUlozenie, jeMobil, nastrojeRamu, nazovZakazky, otvorZakazku, prejdiNaKrok, upracZakazky, vratitZmenu, zalozZakazku } from './priprava/k4'
import { nastavZapnuteModuly } from './priprava/k4-kroky12'
import { ponuka } from './priprava/k4-ponuka'
import { konfigurator, mnozstvo, otvorSkladanie, riadokPolozky, SANITA } from './priprava/k4-skladanie'
import { sDatabazou } from './priprava/k4-sprava'
import { zalozZakazkuSMiestnostami } from './priprava/k7'
import { miestnostiVDb, poleMiestnosti, riadokMiestnosti } from './priprava/k7-miestnosti'
import { rozpocetZakazky } from './priprava/plan'
import { POUZIVATELIA_E2E, STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Kolo k23, balík B1 – ukladanie a dvaja naraz (docs/KOLO-K23.md R3, R4, R5, R9):
 * - a-A2 – bez signálu: „Neuložené (3) – bez pripojenia · Skúsiť znova“ pri spodnej lište, `beforeunload`, po návrate
 *   siete sa zmeny uložia samy (bez ďalšieho ťuku) a obnovenie ich ukáže;
 * - a-A3 – dvaja naraz: po prechode na inú obrazovku čerstvý stav (súčty sedia), „upravoval aj“ v hlavičke zákazky,
 *   konflikt ako oznam pri lište, Vrátiť po zmene druhého povie pravdu;
 * - a-B6 – druhý odošle verziu a vytvorí novú: oznam „Verziu 2 medzitým vytvoril … · Otvoriť verziu 2“, hlavička Ponuky
 *   ukazuje verziu, ktorú obrazovka naozaj ukazuje;
 * - a-B7 – „148“ v Dĺžke: „148 m – nemysleli ste 1,48 m? · Opraviť“, Opraviť s Vrátiť;
 * - a-C1, b-C8 – Náhľad pre klienta bez Vrátiť a Agenta, dokument svetlý aj v tmavom režime;
 * - a-C5 – „Zapnúť“ na obrazovke vypnutého konfigurátora s oznamom „Zapnuté: Okná · Vrátiť“;
 * - a-A1 – riadok s pevnou predajnou cenou bez nákupu: „chýba nákup – bez neho sa riadok neráta“, formulár to povie.
 * Desk 1 440 a mobil 390. Zákazky zakladá test v databáze a po sebe ich uprace.
 */

const ZAKLAD = 'K23 B1'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`)
const obsahuje = (text: string) => new RegExp(vyraz(text))

const ADMIN = POUZIVATELIA_E2E.admin.meno
const NAZOV_SANITY = 'Batérie / sanita / obklad / dlažba / radiátory'
const WC = 'Závesné WC'

// tabuľkový konfigurátor (bez definície) – pole množstva v karte skladania, ako súbeh v k4-bezpecnost
modulyBezDefinicie([SANITA])

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
})

/** Hláška obchodu pri spodnej lište (Skladanie, Výmery) alebo v páse pri spodku okna (Ponuka, Tabuľka). */
const hlaskaPriListe = (page: Page) => page.locator('[data-rz="spodna-lista"] [data-rz="hlaska-ukladania"], [data-rz="pas-ukladania"] [data-rz="hlaska-ukladania"]')
/** Riadok „upravoval aj“ v hlavičke zákazky (bočný panel od 1 024 px, horná lišta pod ním). */
const upravovalAj = (page: Page) => page.locator('[data-rz="upravoval-aj"]:visible')

async function idAdmina(): Promise<string> {
  return sDatabazou(async (databaza) => {
    const [u] = await databaza.select({ id: pouzivatel.id }).from(pouzivatel).where(eq(pouzivatel.email, POUZIVATELIA_E2E.admin.email))
    if (!u) throw new Error('Chýba E2E admin.')
    return u.id
  })
}

/** Druhý človek na tej istej zákazke: admin v novom kontexte s rovnakou šírkou ako projekt. */
async function druhyClovek(browser: Browser, testInfo: TestInfo): Promise<{ kontext: BrowserContext; page: Page }> {
  const { viewport, deviceScaleFactor, isMobile, hasTouch, baseURL, locale, timezoneId } = testInfo.project.use
  const kontext = await browser.newContext({ viewport, deviceScaleFactor, isMobile, hasTouch, baseURL, locale, timezoneId, storageState: STAV_PRIHLASENIA.admin })
  return { kontext, page: await kontext.newPage() }
}

/** Zapíše množstvo do poľa karty a potvrdí ho Enterom. */
async function nastavMnozstvo(page: Page, nazov: string, hodnota: string): Promise<void> {
  const pole = mnozstvo(riadokPolozky(page, nazov))
  await pole.fill(hodnota)
  await pole.press('Enter')
}

/** Zapíše rozmer miestnosti a opustí pole. */
async function nastavRozmer(page: Page, kod: string, pole: 'dlzka' | 'sirka' | 'vyska', hodnota: string): Promise<void> {
  const p = poleMiestnosti(page, kod, pole)
  await p.fill(hodnota)
  await p.press('Tab')
}

async function mnozstvoVDb(zakazkaId: string, nazov: string): Promise<string | null | undefined> {
  return (await rozpocetZakazky(zakazkaId)).moduly.find((m) => m.kod === SANITA)?.polozky.find((p) => p.predmet === nazov)?.mnozstvo
}

test('a-A2 bez signálu: 3 zmeny, „Neuložené (3)“ pri lište, beforeunload; po návrate siete sa uložia samy a obnovenie ich ukáže', async ({ page, context }, testInfo) => {
  test.setTimeout(90_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id, 2)
  await expect(poleMiestnosti(page, 'm1', 'dlzka')).toBeVisible()
  // posunutý obsah – stav musí byť vidno pri spodnej lište, nie navrchu stránky
  await riadokMiestnosti(page, 'm3').scrollIntoViewIfNeeded()

  await context.setOffline(true)
  await nastavRozmer(page, 'm1', 'dlzka', '6,1')
  await nastavRozmer(page, 'm2', 'sirka', '3,3')
  await nastavRozmer(page, 'm3', 'vyska', '2,7')
  const stav = page.locator('[data-rz="spodna-lista"] [data-rz="stav-ulozenia"]')
  await expect(stav).toHaveText(/^Neuložené \(3\) – bez pripojenia\s*·\s*Skúsiť znova$/)
  await expect(stav.getByRole('button', { name: 'Skúsiť znova' })).toBeInViewport()
  // navrchu žiadna veta o chybe (bola mimo obrazovky na telefóne)
  await expect(page.locator('[data-rz="ukladanie"]')).not.toContainText('nepodarilo')

  // obnovenie stránky sa opýta (beforeunload) – zostať na stránke
  const dialog = page.waitForEvent('dialog')
  void page.reload({ timeout: 3_000 }).catch(() => {})
  const d = await dialog
  expect(d.type()).toBe('beforeunload')
  await d.dismiss()
  await expect(poleMiestnosti(page, 'm1', 'dlzka')).toHaveValue('6,10')

  // sieť späť – uloží sa samo, bez ďalšieho ťuku
  await context.setOffline(false)
  await expect(stav).toHaveText('Uložené')
  await cakajNaUlozenie(page)
  const m = await miestnostiVDb(id)
  expect([m[0]?.dlzka, m[1]?.sirka, m[2]?.vyska]).toEqual([6.1, 3.3, 2.7])
  await page.reload()
  await expect(poleMiestnosti(page, 'm1', 'dlzka')).toHaveValue('6,10')
  await expect(poleMiestnosti(page, 'm2', 'sirka')).toHaveValue('3,30')
  await expect(poleMiestnosti(page, 'm3', 'vyska')).toHaveValue('2,70')
  // „Uložené“ je iba krátko
  await expect(stav).toHaveText('')
})

test('a-A3 dvaja naraz: čerstvý stav po prechode, „upravoval aj“, konflikt ako oznam pri lište, Vrátiť po zmene druhého', async ({ page, browser }, testInfo) => {
  test.setTimeout(150_000)
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  await otvorSkladanie(page, SANITA, 5)
  const druhy = await druhyClovek(browser, testInfo)
  try {
    const b = druhy.page
    await otvorZakazku(b, id)
    await otvorSkladanie(b, SANITA, 5)

    // 1. druhý zmení – rozpočtár po prechode na Ponuku vidí jeho zmenu bez obnovenia a súčet sedí so serverom
    await nastavMnozstvo(b, WC, '3')
    await cakajNaUlozenie(b)
    await prejdiNaKrok(page, 4)
    const sucet = vypocitajZakazku(await rozpocetZakazky(id)).dph.zaklad
    await expect(ponuka(page).sucty).toContainText(obsahuje(eur(sucet)))
    await expect(upravovalAj(page)).toHaveText(`Zákazku pred chvíľou upravoval aj používateľ ${ADMIN} (${NAZOV_SANITY})`)
    // späť do sanity klientskym prechodom – čerstvé množstvo
    await page.goBack()
    await expect(konfigurator(page)).toBeVisible()
    await expect(mnozstvo(riadokPolozky(page, WC))).toHaveValue('3')

    // 2. súbeh v tej istej veci: oznam pri lište povie kto, čo a že moja zmena sa neuložila
    await b.reload()
    await expect(konfigurator(b)).toBeVisible()
    await nastavMnozstvo(b, WC, '5')
    await cakajNaUlozenie(b)
    await nastavMnozstvo(page, WC, '4')
    const hlaska = hlaskaPriListe(page)
    await expect(hlaska).toContainText(`Položku „${WC}“ medzitým zmenil používateľ ${ADMIN}`)
    await expect(hlaska).toContainText('Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila.')
    await expect(hlaska.locator('p').first()).toBeInViewport()
    await expect(mnozstvo(riadokPolozky(page, WC))).toHaveValue('5')
    await expect(page.locator('[data-rz="ukladanie"]')).not.toContainText('medzitým zmenil')
    expect(await mnozstvoVDb(id, WC)).toBe('5')

    // 3. Vrátiť po zmene druhého povie pravdu (nie ticho)
    await nastavMnozstvo(page, WC, '6')
    await cakajNaUlozenie(page)
    await expect(hlaska).toHaveCount(0)
    await b.reload()
    await expect(konfigurator(b)).toBeVisible()
    await nastavMnozstvo(b, WC, '7')
    await cakajNaUlozenie(b)
    await vratitZmenu(page).click()
    await expect(hlaska).toContainText(`Vrátiť sa nedalo: položku „${WC}“ medzitým zmenil používateľ ${ADMIN}`)
    await expect(mnozstvo(riadokPolozky(page, WC))).toHaveValue('7')
    expect(await mnozstvoVDb(id, WC)).toBe('7')
    await hlaska.getByRole('button', { name: 'Zavrieť' }).click()
    await expect(hlaska).toHaveCount(0)
  } finally {
    await druhy.kontext.close()
  }
})

test('a-B6 druhý odošle a vytvorí novú verziu: „Verziu 2 medzitým vytvoril … · Otvoriť verziu 2“, hlavička Ponuky = ukazovaná verzia', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  await otvorSkladanie(page, SANITA, 5)
  const admin = await idAdmina()
  await sDatabazou((databaza) =>
    databaza.transaction(async (tx) => {
      const v = await poslednaVerzia(tx, id)
      await odosliVerziuDb(tx, v!.id, admin)
      await novaVerziaDb(tx, id, admin)
    }),
  )
  await nastavMnozstvo(page, WC, '4')
  const hlaska = hlaskaPriListe(page)
  await expect(hlaska).toContainText(`Verziu 2 medzitým vytvoril používateľ ${ADMIN} – vaša posledná zmena sa neuložila.`)
  await expect(hlaska.locator('p').first()).toBeInViewport()
  // pás navrchu: odoslaná verzia s odkazom na najnovšiu (nie „vytvorte novú verziu“)
  await expect(page.locator('[data-rz="ukladanie"]:visible')).toContainText('Zmeny sa robia v najnovšej verzii.')
  await expect(page.getByRole('button', { name: 'Otvoriť verziu 2 (rozpracovaná)' })).toBeVisible()

  // Ponuka: hlavička verzie 1 (obrazovka ju ukazuje), stav odoslaná, oznam ostáva
  await prejdiNaKrok(page, 4)
  await expect(ponuka(page).hlavicka).toContainText('/1')
  await expect(ponuka(page).koren).toHaveAttribute('data-verzia', '1')
  await hlaska.getByRole('button', { name: 'Otvoriť verziu 2' }).click()
  await expect(ponuka(page).koren).toHaveAttribute('data-verzia', '2')
  await expect(ponuka(page).hlavicka).toContainText('/2')
  await expect(ponuka(page).koren).not.toHaveAttribute('data-uzamknuta', /.*/)
  await expect(hlaska).toHaveCount(0)
})

test('a-B7 rozmer v centimetroch: „148 m – nemysleli ste 1,48 m? · Opraviť“, Opraviť s Vrátiť', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id, 2)
  await nastavRozmer(page, 'm2', 'dlzka', '148')
  const veta = riadokMiestnosti(page, 'm2').locator('[data-rz="nezvycajny-rozmer"]')
  await expect(veta).toHaveText(obsahuje('Dĺžka 148 m – nemysleli ste 1,48 m?·Opraviť'))
  // nič neblokuje – uložené je 148
  await cakajNaUlozenie(page)
  expect((await miestnostiVDb(id))[1]?.dlzka).toBe(148)
  await veta.getByRole('button', { name: /^Opraviť/ }).click()
  await expect(poleMiestnosti(page, 'm2', 'dlzka')).toHaveValue('1,48')
  await expect(veta).toHaveCount(0)
  const hlaska = hlaskaPriListe(page)
  await expect(hlaska).toContainText(/^Opravené: .+ – dĺžka 1,48 m/)
  await cakajNaUlozenie(page)
  expect((await miestnostiVDb(id))[1]?.dlzka).toBe(1.48)
  // Vrátiť = jeden krok späť
  await hlaska.getByRole('button', { name: 'Vrátiť' }).click()
  await expect(poleMiestnosti(page, 'm2', 'dlzka')).toHaveValue('148,00')
  await cakajNaUlozenie(page)
  expect((await miestnostiVDb(id))[1]?.dlzka).toBe(148)
  // výška nad 5 m tiež
  await nastavRozmer(page, 'm1', 'vyska', '260')
  await expect(riadokMiestnosti(page, 'm1').locator('[data-rz="nezvycajny-rozmer"][data-rozmer="vyska"]')).toContainText(obsahuje('nemysleli ste 2,6 m?'))
  await cakajNaUlozenie(page)
})

test('a-C1, b-C8 Náhľad pre klienta je papier: bez Vrátiť a Agenta, „Späť na ponuku“, dokument svetlý aj v tme', async ({ page }, testInfo) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id, 4)
  await expect(nastrojeRamu(page).first().getByRole('button', { name: 'Vrátiť zmenu' })).toBeVisible()
  if (!jeMobil(page)) {
    // otvorený panel Agent sa pri náhľade zavrie
    await nastrojeRamu(page).first().getByRole('button', { name: /^Agent/ }).click()
    await expect(page.locator('[data-rz="agent-panel"]')).toBeVisible()
  }
  // klientsky prechod (aj keď otvorený panel Agent prekrýva pravý stĺpec Ponuky)
  await ponuka(page).ciny.getByRole('link', { name: 'Náhľad pre klienta' }).dispatchEvent('click')
  await expect(page).toHaveURL(/\/ponuka\?nahlad=1$/)
  const nastroje = page.locator('[data-rz="stranka-nahladu"] [data-rz="nastroje-ramu"]')
  await expect(nastroje.getByRole('button', { name: 'Hľadať' })).toBeVisible()
  await expect(nastroje.getByRole('button', { name: 'Vrátiť zmenu' })).toHaveCount(0)
  await expect(nastroje.getByRole('button', { name: /^Agent/ })).toHaveCount(0)
  await expect(page.locator('[data-rz="agent-panel"]')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Späť na ponuku' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  const dokument = page.locator('[data-rz="nahlad-ponuky"]:not([aria-busy]) article').first()
  await expect(dokument).toBeVisible({ timeout: 20_000 })
  const farby = await dokument.evaluate((e) => ({ pozadie: getComputedStyle(e).backgroundColor, text: getComputedStyle(e).color, stranka: getComputedStyle(document.body).backgroundColor }))
  expect(farby).toEqual({ pozadie: 'rgb(255, 255, 255)', text: 'rgb(43, 43, 48)', stranka: 'rgb(19, 20, 24)' })
})

test('a-C5 vypnutý konfigurátor: „Zapnúť“ s oznamom „Zapnuté: Okná · Vrátiť“, Vrátiť ho vypne', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await nastavZapnuteModuly(id, ['stavba-praca'])
  await otvorZakazku(page, id)
  await otvorStranku(page, '/modul/okna')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tento konfigurátor je vypnutý')
  await page.getByRole('button', { name: 'Zapnúť', exact: true }).click()
  const hlaska = hlaskaPriListe(page)
  await expect(hlaska).toContainText('Zapnuté: Okná')
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'okna')?.zapnuty).toBe(true)
  await hlaska.getByRole('button', { name: 'Vrátiť' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tento konfigurátor je vypnutý')
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'okna')?.zapnuty).toBe(false)
})

test('a-A1 pevná predajná bez nákupu: štítok „chýba nákup – bez neho sa riadok neráta“, Doplniť cenu povie, že nákup treba', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  const nazov = 'Demontáž parapetných dosiek'
  await sDatabazou(async (databaza) => {
    const v = await poslednaVerzia(databaza, id)
    const [m] = await databaza.select({ id: modul.id }).from(modul).where(and(eq(modul.verziaId, v!.id), eq(modul.kod, 'stavba-praca')))
    await databaza.update(polozka).set({ rezim: 'fixed', pevnaCena: '15', nakupMj: sql`null` }).where(and(eq(polozka.modulId, m!.id), eq(polozka.predmet, nazov)))
  })
  await otvorZakazku(page, id)
  await otvorStranku(page, '/modul/stavba-praca?pohlad=tabulka')
  await expect(konfigurator(page)).toHaveAttribute('data-pohlad', 'tabulka')
  const sekcia = page.getByRole('region', { name: 'Práce búracie', exact: true })
  const hlavicka = sekcia.getByRole('button').first()
  if ((await hlavicka.getAttribute('aria-expanded')) !== 'true') await hlavicka.click()
  const riadok = page.locator('[data-row]').filter({ hasText: nazov })
  await expect(riadok).toContainText('chýba nákup – bez neho sa riadok neráta')
  await expect(riadok).not.toContainText('bez ceny')
  // štítok sekcie ich ráta zvlášť – „1 bez nákupu“, nie „bez ceny“
  await expect(hlavicka).toContainText(obsahuje('1 bez nákupu'))
  await expect(hlavicka).not.toContainText('bez ceny')
  // Doplniť cenu: focus do Nákup / MJ – bunka riadku, keď ju mriežka ukazuje (box od @lap: desk 1 440), inak pole v detaile
  // riadku, ktorý sa otvorí (lap 1 024 s bočným panelom aj mobil – fáza C k23)
  await riadok.getByRole('button', { name: 'Doplniť cenu' }).click()
  const bunka = page.getByRole('textbox', { name: `Nákup za MJ – ${nazov}` })
  const vBunke = await bunka.isVisible()
  await expect(vBunke ? bunka : page.locator('[data-detail]').getByRole('textbox', { name: /^Nákup \/ MJ/ })).toBeFocused()
  if (vBunke) await page.getByRole('button', { name: `Detail položky ${nazov}` }).click()
  const veta = page.locator('[data-rz="chyba-nakup"]')
  await expect(veta).toHaveText('Bez nákupu sa riadok do súčtu neráta – doplňte aj Nákup / MJ.')
  // pole Nákup / MJ má vetu ako popis
  await expect(page.locator('[data-detail]').getByRole('textbox', { name: /^Nákup \/ MJ/ })).toHaveAccessibleDescription('Bez nákupu sa riadok do súčtu neráta – doplňte aj Nákup / MJ.')
})
