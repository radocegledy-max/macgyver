import type { Page } from '@playwright/test'
import { upravZakazkuDb, type ZmenyZakazky } from '../lib/data/jadro/zakazky.ts'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { archivujTestovaciuZakazku, zalozZakazkuZoVzoru } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { overModalnePotvrdenie } from './priprava/potvrdenie'
import { STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Evidencia zákaziek (Koncept 2 §5): filtre podľa stavu s počtami (Ukončené zvlášť), hľadanie v názve, klientovi
 * a adrese bez diakritiky, triedenie, zmena stavu s potvrdením (odoslanie verzie, nová verzia), detail zákazky
 * s vydanými ponukami a poslednými zmenami, PDF vydanej verzie. Každý test má vlastné kópie vzorovej zákazky.
 */

const sirka = (page: Page) => page.viewportSize()?.width ?? 0
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')

/** Údaje zákazky priamo v testovacej DB (stav, klient) – príprava mimo UI. */
async function uprav(id: string, zmeny: ZmenyZakazky): Promise<void> {
  const adresa = process.env.DATABASE_URL_TEST as string
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-evidencia' })
  try {
    await databaza.transaction((tx) => upravZakazkuDb(tx, id, zmeny, null))
  } finally {
    await databaza.$client.end()
  }
}

const unikni = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const riadok = (page: Page, nazov: string) =>
  page.locator('li[data-zakazka]').filter({ has: page.locator('span', { hasText: new RegExp(`^${unikni(nazov)}$`) }) })
const filter = (page: Page, nazov: string) => page.getByRole('group', { name: 'Filter podľa stavu' }).getByRole('button', { name: new RegExp(`^${nazov}`) })
const hladat = (page: Page) => page.getByRole('searchbox', { name: /Hľadať zákazku/ })

let zalozene: string[] = []
let predpona = ''
const chyby: string[] = []

test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('pageerror', (e) => chyby.push(e.message))
  page.on('console', (s) => {
    if (s.type() === 'error' && !s.text().startsWith('Encountered a script tag')) chyby.push(s.text())
  })
  predpona = `E2E Evidencia ${test.info().project.name} ${test.info().title.slice(0, 20)}`
})

test.afterEach(async () => {
  for (const id of zalozene) await archivujTestovaciuZakazku(id)
  zalozene = []
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

async function zaloz(nazov: string, zmeny: ZmenyZakazky = {}): Promise<string> {
  const id = await zalozZakazkuZoVzoru(nazov)
  zalozene.push(id)
  if (Object.keys(zmeny).length > 0) await uprav(id, zmeny)
  return id
}

test('filtre podľa stavu s počtami, hľadanie bez diakritiky a triedenie', async ({ page }) => {
  iba1440()
  const a = `${predpona} Ateliér`
  const b = `${predpona} Byt hotový`
  const c = `${predpona} Chalupa`
  await zaloz(a, { stav: 'schvalene', klient: { meno: 'Ján Testovič', adresa: 'Žilinská 5, Košice' } })
  await zaloz(b, { stav: 'ukoncene' })
  await zaloz(c)
  await otvorStranku(page, '/zakazky')

  // Všetky = bez ukončených
  await expect(filter(page, 'Všetky')).toHaveAttribute('aria-pressed', 'true')
  await expect(riadok(page, a)).toBeVisible()
  await expect(riadok(page, c)).toBeVisible()
  await expect(riadok(page, b)).toHaveCount(0)
  const pocet = async (n: string) => Number((await filter(page, n).locator('span').textContent())?.trim())
  expect(await pocet('Všetky')).toBe((await pocet('Rozpracované')) + (await pocet('Odoslané')) + (await pocet('Schválené')) + (await pocet('Realizácia')))
  expect(await pocet('Ukončené')).toBeGreaterThanOrEqual(1)

  await filter(page, 'Ukončené').click()
  await expect(riadok(page, b)).toBeVisible()
  await expect(riadok(page, a)).toHaveCount(0)
  await expect(riadok(page, b)).toContainText('Ukončená')
  await filter(page, 'Schválené').click()
  await expect(riadok(page, a)).toBeVisible()
  await expect(riadok(page, c)).toHaveCount(0)

  // hľadanie podľa čísla zákazky (RRRR-NNN pod názvom)
  await filter(page, 'Všetky').click()
  const cisloA = (await riadok(page, a).locator('[data-rz="cislo-zakazky"]').textContent())?.trim() ?? ''
  expect(cisloA).toMatch(/^\d{4}-\d{3,}$/)
  await hladat(page).fill(cisloA)
  await expect(page.locator('li[data-zakazka]')).toHaveCount(1)
  await expect(riadok(page, a)).toBeVisible()

  // hľadanie: klient a adresa bez diakritiky, viac slov
  await hladat(page).fill('testovic zilinska')
  await expect(page.locator('li[data-zakazka]')).toHaveCount(1)
  await expect(riadok(page, a)).toContainText('Ján Testovič · Žilinská 5, Košice')
  await expect(page.locator('[data-rz="pocet-zakaziek"]')).toHaveText(/^1 z \d+\s(zákazky|zákaziek)$/)
  await hladat(page).fill('neexistuje-xyz')
  await expect(page.getByRole('status').filter({ hasText: 'Pre „neexistuje-xyz“ sa nenašla žiadna zákazka.' })).toBeVisible()

  // triedenie podľa názvu (Ateliér < Chalupa – „ch“ za „h“) a podľa poslednej zmeny (Chalupa najnovšia)
  await hladat(page).fill(predpona)
  await page.getByLabel('Triediť').selectOption({ label: 'Názov (A – Z)' })
  await expect(page.locator('li[data-zakazka] button[aria-describedby] > span:first-child')).toHaveText([a, c])
  await page.getByLabel('Triediť').selectOption({ label: 'Posledná zmena' })
  await expect(page.locator('li[data-zakazka] button[aria-describedby] > span:first-child')).toHaveText([c, a])
})

test('zmena stavu: voľná, s odoslaním verzie, späť do Rozpracovanej s novou verziou; detail a vydané ponuky', async ({ page }) => {
  iba1440()
  test.setTimeout(90_000)
  const n = `${predpona} Stav`
  const id = await zaloz(n)
  await otvorStranku(page, '/zakazky')
  await hladat(page).fill(n)
  const r = riadok(page, n)
  const stav = r.getByLabel(`Stav zákazky ${n}`)
  await expect(stav).toHaveValue('rozpracovane')

  // Schválená s neodoslanou verziou → potvrdenie; „Iba zmeniť stav“ verziu neodošle
  await stav.selectOption('schvalene')
  const potvrdenie = r.getByRole('alertdialog')
  await expect(potvrdenie).toContainText('Verzia 1 ešte nie je odoslaná. Odoslať ju a zmeniť stav na Schválená?')
  await expect(stav).toHaveValue('rozpracovane')
  await potvrdenie.getByRole('button', { name: 'Iba zmeniť stav' }).click()
  await expect(page.getByRole('status').filter({ hasText: `Zákazka „${n}“ je v stave Schválená.` })).toBeVisible()
  await expect(r).toHaveAttribute('data-stav', 'schvalene')

  // Realizácia: znova potvrdenie, tentoraz s odoslaním verzie 1 (uzamkne ju)
  await stav.selectOption('realizacia')
  await r.getByRole('alertdialog').getByRole('button', { name: 'Odoslať verziu 1 a zmeniť stav' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Verzia 1 je odoslaná a uzamknutá.' })).toBeVisible()
  await expect(r).toHaveAttribute('data-stav', 'realizacia')
  await expect(r.getByText('(odoslaná)')).toBeAttached()

  // Ukončená: verzia je odoslaná – bez potvrdenia, zákazka prejde do filtra Ukončené
  await stav.selectOption('ukoncene')
  await expect(page.getByRole('status').filter({ hasText: `je v stave Ukončená.` })).toBeVisible()
  await expect(riadok(page, n)).toHaveCount(0)
  await filter(page, 'Ukončené').click()
  await expect(riadok(page, n)).toBeVisible()

  // späť do Rozpracovanej: potvrdenie s novou verziou; Zrušiť nič nezmení
  await riadok(page, n).getByLabel(`Stav zákazky ${n}`).selectOption('rozpracovane')
  const spat = riadok(page, n).getByRole('alertdialog')
  await expect(spat).toContainText('Vrátiť zákazku do stavu Rozpracovaná?')
  await spat.getByRole('button', { name: 'Zrušiť' }).click()
  await expect(riadok(page, n).getByRole('alertdialog')).toHaveCount(0)
  await expect(riadok(page, n)).toHaveAttribute('data-stav', 'ukoncene')
  await riadok(page, n).getByLabel(`Stav zákazky ${n}`).selectOption('rozpracovane')
  await riadok(page, n).getByRole('alertdialog').getByRole('button', { name: 'Vytvoriť novú verziu a zmeniť stav' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Vznikla nová verzia na úpravy' })).toBeVisible()
  await filter(page, 'Všetky').click()
  await expect(riadok(page, n)).toHaveAttribute('data-stav', 'rozpracovane')

  // detail: stav, verzia 2, vydaná ponuka verzia 1 s PDF, posledné zmeny so stavmi
  await riadok(page, n).getByRole('link', { name: `Detail – ${n}` }).click()
  await expect(page).toHaveURL(new RegExp(`/zakazky/${id}$`))
  await expect(page.getByRole('heading', { level: 1, name: n })).toBeVisible()
  await expect(page.getByRole('main')).toContainText('verzia 2')
  const vydana = page.locator('[data-rz="vydane-ponuky"] li[data-vydana="1"]')
  await expect(vydana).toContainText('Verzia 1')
  await expect(vydana).toContainText('E2E Rozpočtár')
  await expect(vydana).toContainText(/66\s131,21\s€/)
  await expect(vydana).toContainText(/81\s341,39\s€/)
  const pdf = vydana.getByRole('link', { name: 'PDF ponuky – Verzia 1' })
  const href = (await pdf.getAttribute('href')) as string
  expect(href).toMatch(/^\/api\/export\/pdf\?verzia=[0-9a-f-]{36}$/)
  const odpoved = await page.request.get(href)
  expect(odpoved.status()).toBe(200)
  expect(odpoved.headers()['content-type']).toBe('application/pdf')
  expect(odpoved.headers()['content-disposition']).toMatch(/attachment/)
  const zmeny = page.locator('[data-rz="posledne-zmeny"]')
  await expect(zmeny).toContainText('Stav: Rozpracovaná')
  await expect(zmeny).toContainText('Stav: Ukončená')
  await expect(zmeny).toContainText('Verzia odoslaná a uzamknutá')
  await expect(zmeny).toContainText('Nová verzia rozpočtu')
  await pockajNaHydrataciu(page)
  // zmena stavu aj v detaile (Odoslaná s neodoslanou verziou 2 → potvrdenie)
  await page.locator('[data-rz="stav-zakazky-karta"]').getByLabel(`Stav zákazky ${n}`).selectOption('odoslane')
  await expect(page.locator('[data-rz="stav-zakazky-karta"]').getByRole('alertdialog')).toContainText('Verzia 2 ešte nie je odoslaná')
})

test('potvrdenie zmeny stavu je modálne: pasca focusu cez tri tlačidlá, Esc aj Zrušiť vrátia focus na výber stavu bez zmeny', async ({ page }) => {
  const n = `${predpona} Potvrdenie`
  await zaloz(n)
  await otvorStranku(page, '/zakazky')
  await hladat(page).fill(n)
  const r = riadok(page, n)
  const stav = r.getByLabel(`Stav zákazky ${n}`)
  // výber stavu má focus (klik alebo Tab) – Playwright selectOption focus sám nepresunie
  await stav.focus()
  await stav.selectOption('schvalene')
  const potvrdenie = r.getByRole('alertdialog')
  await overModalnePotvrdenie(page, potvrdenie, {
    nazov: 'Verzia 1 ešte nie je odoslaná. Odoslať ju a zmeniť stav na Schválená?',
    popis: /^Odoslaná verzia sa uzamkne/,
    tlacidla: ['Odoslať verziu 1 a zmeniť stav', 'Iba zmeniť stav', 'Zrušiť'],
  })
  await page.keyboard.press('Escape')
  await expect(potvrdenie).toHaveCount(0)
  await expect(stav).toBeFocused()
  await expect(stav).toHaveValue('rozpracovane')
  await stav.selectOption('schvalene')
  await expect(potvrdenie).toBeVisible()
  await potvrdenie.getByRole('button', { name: 'Zrušiť' }).click()
  await expect(potvrdenie).toHaveCount(0)
  await expect(stav).toBeFocused()
  await expect(r).toHaveAttribute('data-stav', 'rozpracovane')
})

test('PDF vydanej verzie: neplatné id 400, neznáma verzia 404, kombinácia s modulom 400', async ({ page }) => {
  iba1440()
  expect((await page.request.get('/api/export/pdf?verzia=nezmysel')).status()).toBe(400)
  expect((await page.request.get(`/api/export/pdf?verzia=${crypto.randomUUID()}`)).status()).toBe(404)
  expect((await page.request.get(`/api/export/pdf?verzia=${crypto.randomUUID()}&modul=dvere`)).status()).toBe(400)
})

test('rozloženie evidencie a detailu: tabuľka od 1 280 px, inak karty; bez vodorovného posuvu', async ({ page }) => {
  const n = `${predpona} Rozloženie`
  const id = await zaloz(n, { klient: { meno: 'Eva Dlhé-Priezvisko-Klientky', adresa: 'Veľmi dlhá ulica s dlhým názvom 123/45, 811 01 Bratislava – Staré Mesto' } })
  await otvorStranku(page, '/zakazky')
  await hladat(page).fill(n)
  const r = riadok(page, n)
  await expect(r).toBeVisible()
  const hlavicka = page.locator('[data-pcard] > div[aria-hidden="true"]').first()
  if (sirka(page) >= 1280) await expect(hlavicka).toBeVisible()
  else await expect(hlavicka).toBeHidden()
  for (const cesta of ['/zakazky', `/zakazky/${id}`]) {
    if (cesta !== '/zakazky') await otvorStranku(page, cesta)
    const [w, okno] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
    expect(w, cesta).toBeLessThanOrEqual(okno as number)
  }
  // detail: dva stĺpce od 1 024 px
  const klient = await page.locator('[data-rz="klient-zakazky"]').boundingBox()
  const stav = await page.locator('[data-rz="stav-zakazky-karta"]').boundingBox()
  if (klient && stav) {
    if (sirka(page) >= 1024) expect(stav.x).toBeGreaterThan(klient.x + klient.width - 1)
    else expect(stav.y).toBeGreaterThan(klient.y)
  }
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('stav iba ako štítok, filtre a hľadanie fungujú', async ({ page }) => {
    iba1440()
    const n = `${predpona} Čitateľ`
    await zaloz(n, { stav: 'odoslane' })
    await otvorStranku(page, '/zakazky')
    await filter(page, 'Odoslané').click()
    await hladat(page).fill(n)
    await expect(riadok(page, n)).toContainText('Odoslaná')
    await expect(riadok(page, n).locator('select')).toHaveCount(0)
  })
})
