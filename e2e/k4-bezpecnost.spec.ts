import { request as novyRequest, type Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { odosliPoslednuVerziu } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { cakajNaUlozenie, hornaLista, nazovZakazky, otvorZakazku, ponukaUctu, prihlasenyAko, upracZakazky, vratitZmenu, zalozZakazku } from './priprava/k4'
import { akcieKonfiguratora, otvorPonuku, ponuka, textPdf, zalozZakazkuPonuky } from './priprava/k4-ponuka'
import { riadokPolozky, konfigurator, mnozstvo, otvorSkladanie, SANITA, upracCennik, zalozPolozkuCennika } from './priprava/k4-skladanie'
import { sDatabazou } from './priprava/k4-sprava'
import { BEZ_PRIHLASENIA, HESLO_E2E, POUZIVATELIA_E2E, STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'
import { modulyBezDefinicie } from './priprava/bez-definicie'

/**
 * Bezpečnosť a celistvosť dát naprieč novou cestou (doplnky z auditu zmazaných testov starého rozhrania):
 * obrázky cenníka iba pre prihláseného Admina a Rozpočtára, cookie aktívnej zákazky, odhlásenie z ponuky účtu aj
 * z palety, odoslaná verzia iba na čítanie v skladaní aj v tabuľke, súbežná úprava tej istej položky v dvoch kartách
 * (hláška o konflikte a stav zo servera), Čitateľ v tabuľke bez ovládania. Porušenia CSP, cudzie domény a odkazy
 * prototypu stráži spoločná príprava (`e2e/priprava/test.ts`).
 */

const ZAKLAD = 'K4 bezpečnosť'
const CENNIK = 'E2E bezpečnosť'
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'správanie nezávisí od šírky okna')

// tabuľkový konfigurátor (bez definície): po k17 má definíciu každý modul 01 – 18, tento súbor si ju zruší (docs/KOLO-K17.md K6)
modulyBezDefinicie([SANITA])

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
  await upracCennik(CENNIK)
})

test('obrázok cenníka: Rozpočtár ho dostane s bezpečnými hlavičkami, neznámy 404, bez prihlásenia 401, Čitateľ 403', async ({ page, baseURL }) => {
  iba1440()
  const id = await zalozPolozkuCennika({ nazov: `${CENNIK} obrázok`, modul: 'calunenie', sekcia: 'Doplnky', obrazok: { sirka: 150, vyska: 90 } })
  const sha = await sDatabazou(async (db) => (await db.execute<{ obrazok_id: string }>(sql`select obrazok_id from katalog_polozka where id = ${id}`)).rows[0]?.obrazok_id)
  expect(sha).toMatch(/^[0-9a-f]{64}$/)
  const adresa = `/api/cennik/obrazok/${sha}`

  const ok = await page.request.get(adresa)
  expect(ok.status()).toBe(200)
  expect(ok.headers()['content-type']).toBe('image/png')
  expect(ok.headers()['x-content-type-options']).toBe('nosniff')
  expect(ok.headers()['content-disposition']).toMatch(/^inline/)
  expect(ok.headers()['cache-control']).toContain('private')
  expect((await page.request.get(`/api/cennik/obrazok/${'0'.repeat(64)}`)).status()).toBe(404)
  expect((await page.request.get('/api/cennik/obrazok/nezmysel')).status()).toBe(404)

  const bezPrihlasenia = await novyRequest.newContext({ baseURL, storageState: BEZ_PRIHLASENIA })
  const citatel = await novyRequest.newContext({ baseURL, storageState: STAV_PRIHLASENIA.citatel })
  try {
    expect((await bezPrihlasenia.get(adresa)).status()).toBe(401)
    expect((await citatel.get(adresa)).status()).toBe(403)
  } finally {
    await bezPrihlasenia.dispose()
    await citatel.dispose()
  }
})

test('cookie aktívnej zákazky: iba pre server (httpOnly, SameSite Lax, cesta /); údaje inej zákazky aktívnu nemenia; neznámy cieľ → krok 1', async ({ page, context }, testInfo) => {
  iba1440()
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  const id = await zalozZakazku(nazov)
  await otvorZakazku(page, id)
  const cookie = (await context.cookies()).find((c) => c.name === 'rozpocet.zakazka')
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' })
  expect(cookie?.value).toContain(id)
  // údaje inej zákazky (vzor) sa otvoria bez aktivácie – aktívna ostáva
  await otvorStranku(page, '/zakazky/5a0e1c2d-7f3b-4c1a-9e2d-000000000001')
  await otvorStranku(page, '/vymery')
  await expect(hornaLista(page).locator('[data-rz="nazov-zakazky"]')).toHaveText(nazov)
  // neznámy cieľ (aj zdedená vlastnosť objektu) → krok 1
  await page.goto(`/zakazky/${id}/otvorit?ciel=toString`)
  await expect(page).toHaveURL(/\/$/)
})

test.describe('odhlásenie (vlastná relácia)', () => {
  test.use({ storageState: BEZ_PRIHLASENIA })

  async function prihlas(page: Page): Promise<void> {
    await otvorStranku(page, '/prihlasenie')
    await page.getByLabel('E-mail').fill(POUZIVATELIA_E2E.rozpoctar.email)
    await page.getByLabel('Heslo', { exact: true }).fill(HESLO_E2E)
    await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
    await expect(page).toHaveURL(/\/zakazky$/)
    await pockajNaHydrataciu(page)
  }

  test('z ponuky účtu aj z palety (Ctrl K): relácia zanikne, chránená stránka vedie na prihlásenie s návratom', async ({ page }) => {
    iba1440()
    await prihlas(page)
    await ponukaUctu(page).click()
    await page.getByRole('menuitem', { name: 'Odhlásiť sa' }).click()
    await expect(page).toHaveURL(/\/prihlasenie/)
    await page.goto('/zakazky')
    await expect(page).toHaveURL(/\/prihlasenie\?spat=%2Fzakazky$/)

    await prihlas(page)
    await page.keyboard.press('ControlOrMeta+k')
    const paleta = page.getByRole('dialog', { name: 'Hľadať' })
    await expect(paleta).toBeVisible()
    await paleta.getByRole('combobox').fill('odhlas')
    await expect(paleta.getByRole('option')).toHaveCount(1)
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/prihlasenie/)
    await page.goto('/ucet')
    await expect(page).toHaveURL(/\/prihlasenie\?spat=%2Fucet$/)
  })
})

test('odoslaná verzia: skladanie aj tabuľka iba na čítanie – bez Pridať, zostáv, hľadania a vlastnej položky; polia len na čítanie', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await odosliPoslednuVerziu(id)
  await otvorZakazku(page, id)
  await otvorSkladanie(page, 'stavba-praca', 2)
  await expect(page.locator('[data-rz="ukladanie-ramu"]')).toHaveAttribute('data-stav', 'zamknute')
  const k = konfigurator(page)
  await expect(k.getByRole('button', { name: /^Pridať/ })).toHaveCount(0)
  await expect(page.locator('[data-rz="zostavy-kroku"], [data-rz="hladat-v-cenniku"], [data-rz="vlastna-polozka"]')).toHaveCount(0)
  for (const pole of await k.locator('input[type="text"], input:not([type]), textarea').all()) await expect(pole).not.toBeEditable()
  await expect(vratitZmenu(page)).toBeDisabled()
  await otvorStranku(page, '/modul/stavba-praca?pohlad=tabulka')
  await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toHaveAttribute('data-pohlad', 'tabulka')
  for (const pole of await konfigurator(page).locator('input, textarea, select').all()) await expect(pole).not.toBeEditable()
})

test('súbežná úprava tej istej položky v dvoch kartách: druhá dostane hlášku s menom a stav zo servera', async ({ page, context }, testInfo) => {
  iba1440()
  test.setTimeout(90_000)
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  const druha = await context.newPage()
  // pole množstva v karte skladania z cenníka (modul 01 má dynamický konfigurátor – §8.2): Batérie / sanita, sekcia WC
  await otvorSkladanie(page, SANITA, 5)
  await otvorSkladanie(druha, SANITA, 5)
  const nazov = 'Závesné WC'
  // prvá karta uloží 3
  await mnozstvo(riadokPolozky(page, nazov)).fill('3')
  await mnozstvo(riadokPolozky(page, nazov)).press('Enter')
  await cakajNaUlozenie(page)
  // druhá (so starým stavom) zapíše 4 → konflikt, platí stav servera
  await mnozstvo(riadokPolozky(druha, nazov)).fill('4')
  await mnozstvo(riadokPolozky(druha, nazov)).press('Enter')
  await expect(druha.locator('[data-rz="ukladanie"]')).toContainText(`medzitým zmenil používateľ ${POUZIVATELIA_E2E.rozpoctar.meno}`)
  await expect(mnozstvo(riadokPolozky(druha, nazov))).toHaveValue('3')
  await druha.close()
})

test('vypnutý konfigurátor nejde klientovi: nie je v náhľade pre klienta ani v PDF ponuky', async ({ page }, testInfo) => {
  iba1440()
  const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: ['stavba-praca', 'okna'] })
  await otvorPonuku(page, id)
  expect(await textPdf(page, '/api/export/pdf')).toContain('Okná')
  await (await akcieKonfiguratora(page, 'Okná')).getByRole('menuitem', { name: 'Vypnúť z ponuky' }).click()
  await expect(ponuka(page).riadky).toHaveCount(1)
  await cakajNaUlozenie(page)
  expect(await textPdf(page, '/api/export/pdf')).not.toContain('Okná')
  await otvorStranku(page, '/ponuka?nahlad=1')
  const nahlad = page.locator('[data-rz="nahlad-ponuky"]:not([aria-busy])')
  await expect(nahlad).toBeVisible({ timeout: 20_000 })
  await expect(nahlad).toContainText('Stavba – práca')
  await expect(nahlad).not.toContainText('Okná')
})

test('agent v odoslanej verzii: kontroly vidno, príkaz zákazku nezmení a návrh sa nedá prijať', async ({ page }, testInfo) => {
  iba1440()
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await odosliPoslednuVerziu(id)
  await otvorZakazku(page, id)
  await otvorSkladanie(page, 'stavba-praca')
  await hornaLista(page).getByRole('button', { name: /^Agent/ }).first().click()
  const panel = page.getByRole('dialog', { name: 'Agent' })
  await expect(panel).toBeVisible()
  await expect(panel).toContainText(/odoslaná|uzamknutá/)
  // pole funguje (prechody, hľadanie), ale príkaz, ktorý by menil zákazku, povie pokojnou vetou, prečo nie
  const pole = panel.getByRole('textbox', { name: 'Čo mám spraviť?' })
  await pole.fill('zaokrúhli predaj na 9 000 €')
  await pole.press('Enter')
  await expect(panel.locator('[data-rz="cmd-res"]')).toContainText('Verzia je odoslaná')
  await expect(panel.getByRole('button', { name: /^(Prijať|Prijať všetky|Pridať položku)$/ })).toHaveCount(0)
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('tabuľka konfigurátora bez ovládania: žiadne pole na úpravu, Pridať ani Vrátiť zmenu; Podrobnosti iba na čítanie', async ({ page }, testInfo) => {
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
    await otvorZakazku(page, id)
    for (const kod of ['podlaha', 'baterie-sanita-obklad-dlazba-radiatory']) {
      await otvorStranku(page, `/modul/${kod}?pohlad=tabulka`)
      const k = konfigurator(page)
      await expect(k).toHaveAttribute('data-pohlad', 'tabulka')
      for (const pole of await k.locator('input, textarea, select').all()) await expect(pole).not.toBeEditable()
      await expect(k.getByRole('button', { name: /^(Pridať sekciu|Pridať položku|Odstrániť položku|Doplniť cenu)/ })).toHaveCount(0)
      await expect(vratitZmenu(page)).toBeDisabled()
    }
  })
})
