import { createHash } from 'node:crypto'
import { sql } from 'drizzle-orm'
import type { Locator, Page } from '@playwright/test'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { png } from '../lib/testy/obrazky.ts'
import { zalozTestovaciuZakazku, zmazTestovaciuZakazku } from './priprava/databaza'
import { otvorStranku } from './priprava/hydratacia'
import { STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Obrázky položiek cenníka: Admin v paneli položky nahrá obrázok (výber súboru, pretiahnutie, Ctrl V), vidí ho
 * v zozname cenníka aj v konfigurátore (zmiešané karty kroku so zástupným štvorcom, väčší náhľad s Esc a návratom
 * focusu, vybraná položka), vymení ho a odstráni; nesprávny, podvrhnutý a príliš veľký súbor dostane hlášku, veľká
 * fotka sa v prehliadači zmenší; kópia položky má ten istý obrázok. Rozpočtár obrázok vidí, nahrať nemôže;
 * neprihlásený a Čitateľ obrázok nedostanú. Test si položky zakladá v konfigurátore Čalúnenie vo vlastnej sekcii
 * (vlastný krok) s predponou „E2E Obrázky“ a po sebe ich zmaže aj s nepoužitými obrázkami a zákazkami.
 */

const PREDPONA = 'E2E Obrázky'
const MODUL = 'calunenie'
const znacka = () => `${test.info().project.name.slice(0, 4)}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`
const zakazky: string[] = []

async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-obrazky' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/** Položka cenníka v konfigurátore Čalúnenie v sekcii `sekcia` s cenou. */
async function zalozPolozku(nazov: string, sekcia: string): Promise<string> {
  return sDatabazou(async (db) => {
    const r = await db.execute<{ id: string }>(sql`
      insert into katalog_polozka (nazov, modul_kod, sekcia, mj) values (${nazov}, ${MODUL}, ${sekcia}, 'ks') returning id`)
    const id = r.rows[0]!.id
    await db.execute(sql`insert into katalog_cena (katalog_polozka_id, platnost_od, nakup_mj, zdroj) values (${id}, '2026-01-01', '120', 'rucne')`)
    return id
  })
}

const sha = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')

/** Obrázok položky priamo v DB (príprava stavu pre Rozpočtára). */
async function dajObrazok(polozkaId: string, data: Buffer, sirka: number, vyska: number): Promise<string> {
  const id = sha(data)
  await sDatabazou(async (db) => {
    await db.execute(sql`insert into obrazok_cennika (id, typ, data, sirka, vyska, velkost) values (${id}, 'image/png', ${data}, ${sirka}, ${vyska}, ${data.byteLength}) on conflict do nothing`)
    await db.execute(sql`update katalog_polozka set obrazok_id = ${id} where id = ${polozkaId}`)
  })
  return id
}

async function obrazokPolozky(id: string): Promise<string | null> {
  return sDatabazou(async (db) => (await db.execute<{ o: string | null }>(sql`select obrazok_id as o from katalog_polozka where id = ${id}`)).rows[0]?.o ?? null)
}

/** Zmaže položky testu, nepoužité obrázky a zákazky testu. */
async function uprac(): Promise<void> {
  for (const id of zakazky.splice(0)) await zmazTestovaciuZakazku(id)
  await sDatabazou(async (db) => {
    await db.execute(sql`delete from katalog_polozka where nazov like ${`${PREDPONA}%`}`)
    await db.execute(sql`delete from obrazok_cennika o where not exists (select 1 from katalog_polozka k where k.obrazok_id = o.id)`)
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

const panel = (page: Page) => page.getByRole('dialog')
const castObrazka = (page: Page) => panel(page).locator('[data-rz="obrazok-polozky"]')
const konfigurator = (page: Page) => page.locator('[data-rz="konfigurator"][data-pripravene]')
const vyber = (page: Page) => page.locator('[data-rz="vyber"]')
const karta = (page: Page, nazov: string) => vyber(page).locator('[data-karta]').filter({ has: page.getByRole('heading', { name: nazov, exact: true }) })
const krok = (page: Page, nazov: string) => page.getByRole('navigation', { name: 'Sekcie konfigurátora' }).getByRole('button', { name: new RegExp(nazov) })
const vacsi = (page: Page) => page.locator('[data-rz="vacsi-nahlad"]')
/**
 * Riadok (od 1 280 px) alebo karta (pod tým) položky v zozname cenníka – iba v obsahu stránky (`#obsah`): kým server
 * ešte streamuje, môže byť ten istý zoznam aj v skrytom kontajneri hranice Suspense (`div[hidden][id^="S:"]` v `body`).
 */
const vZozname = (page: Page, id: string) =>
  page.locator(test.info().project.name === 'desk-1440' ? `#obsah [data-rz="tabulka-cennika"] [data-polozka="${id}"]` : `#obsah [data-rz="karty-cennika"] [data-polozka="${id}"]`)

/** Obrázok sa naozaj načítal (trasa ho vydala) – šírka podľa súboru. */
async function nacitany(img: Locator): Promise<number> {
  return img.evaluate(async (i: HTMLImageElement) => {
    if (!i.complete) await new Promise((r) => i.addEventListener('load', r, { once: true }))
    return i.naturalWidth
  })
}

async function nahrajVyberom(page: Page, tlacidlo: string, subor: { name: string; mimeType: string; buffer: Buffer }) {
  const [vyberSuboru] = await Promise.all([page.waitForEvent('filechooser'), castObrazka(page).getByRole('button', { name: tlacidlo, exact: true }).click()])
  await vyberSuboru.setFiles(subor)
}

/** Pretiahne súbor na časť Obrázok (DataTransfer so súborom vytvorený v prehliadači). */
async function pretiahni(page: Page, subor: { name: string; mimeType: string; buffer: Buffer }) {
  const prenos = await page.evaluateHandle(
    ({ b64, name, type }) => {
      const dt = new DataTransfer()
      dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name, { type }))
      return dt
    },
    { b64: subor.buffer.toString('base64'), name: subor.name, type: subor.mimeType },
  )
  await castObrazka(page).dispatchEvent('dragenter', { dataTransfer: prenos })
  await castObrazka(page).dispatchEvent('dragover', { dataTransfer: prenos })
  await castObrazka(page).dispatchEvent('drop', { dataTransfer: prenos })
}

/** Vloží súbor zo „schránky“ (udalosť paste s DataTransfer) do panela. */
async function vloz(page: Page, subor: { name: string; mimeType: string; buffer: Buffer }) {
  await page.evaluate(
    ({ b64, name, type }) => {
      const dt = new DataTransfer()
      dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name, { type }))
      const ciel = document.activeElement ?? document.body
      ciel.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
    },
    { b64: subor.buffer.toString('base64'), name: subor.name, type: subor.mimeType },
  )
}

// skúšobné obrázky: kreslo (640 × 480), široký pás (1 200 × 150) a vysoký (150 × 900) s priehľadným pozadím
const KRESLO = png(640, 480, (x, y) => [40 + (x % 200), 80 + (y % 150), 200, 255])
const SIROKY = png(1200, 150, (x) => [x % 255, 120, 90, 255])
const VYSOKY = png(150, 900, (x, y) => ((x - 75) ** 2 + ((y % 150) - 75) ** 2 < 2500 ? [20, 20, 30, 255] : [0, 0, 0, 0]))

test.describe('Admin', () => {
  test.use({ storageState: STAV_PRIHLASENIA.admin })

  test('nahratie → zoznam cenníka a konfigurátor (zmiešané karty, väčší náhľad, vybraná položka), výmena pretiahnutím, odstránenie', async ({ page }) => {
    test.setTimeout(180_000)
    const chyby = sledujChyby(page)
    const tag = znacka()
    const sekcia = `${PREDPONA} krok ${tag}`
    const kreslo = `${PREDPONA} Kreslo ${tag}`
    const taburet = `${PREDPONA} Taburet ${tag}`
    const sObrazkom = await zalozPolozku(kreslo, sekcia)
    const bezObrazka = await zalozPolozku(taburet, sekcia)

    // panel položky: prázdna časť Obrázok → Nahrať obrázok (výber súboru)
    await otvorStranku(page, `/sprava/cennik?polozka=${sObrazkom}`)
    await expect(panel(page).getByRole('heading', { name: kreslo })).toBeVisible()
    await expect(castObrazka(page).getByRole('heading', { name: 'Obrázok' })).toBeVisible()
    await expect(castObrazka(page).locator('img')).toHaveCount(0)
    await nahrajVyberom(page, 'Nahrať obrázok', { name: 'kreslo.png', mimeType: 'image/png', buffer: KRESLO })
    await expect(castObrazka(page).getByText('Obrázok je uložený – konfigurátor ho ukáže pri položke.')).toBeVisible()
    await expect(castObrazka(page).locator('[data-rz="udaje-obrazka"]')).toHaveText(/^640 × 480 px · PNG · \d+ kB$/)
    expect(await obrazokPolozky(sObrazkom)).toBe(sha(KRESLO))
    const nahlad = castObrazka(page).locator('img')
    await expect(nahlad).toHaveAttribute('src', `/api/cennik/obrazok/${sha(KRESLO)}`)
    expect(await nacitany(nahlad)).toBe(640)
    await expect(castObrazka(page).getByRole('button', { name: 'Vymeniť obrázok' })).toBeVisible()

    // zoznam cenníka: náhľad iba pri položke s obrázkom
    await page.keyboard.press('Escape')
    await expect(panel(page)).toBeHidden()
    await otvorStranku(page, `/sprava/cennik?modul=${MODUL}&hladat=${encodeURIComponent(tag)}`)
    await expect(vZozname(page, sObrazkom).locator('img')).toHaveAttribute('src', `/api/cennik/obrazok/${sha(KRESLO)}`)
    expect(await nacitany(vZozname(page, sObrazkom).locator('img'))).toBe(640)
    await expect(vZozname(page, bezObrazka)).toBeVisible()
    await expect(vZozname(page, bezObrazka).locator('img')).toHaveCount(0)

    // konfigurátor: krok s obrázkom má náhľad pri každej karte (bez obrázka zástupný štvorec), iný krok nič
    const zakazka = await zalozTestovaciuZakazku(`${PREDPONA} zákazka ${tag}`)
    zakazky.push(zakazka)
    await otvorStranku(page, `/zakazky/${zakazka}/otvorit`)
    await otvorStranku(page, `/modul/${MODUL}`)
    await expect(konfigurator(page)).toBeVisible()
    await expect(vyber(page).locator('[data-rz="nahlad-obrazka"], [data-rz="nahlad-zastupny"]')).toHaveCount(0)
    await krok(page, sekcia).click()
    const zvacsit = karta(page, kreslo).getByRole('button', { name: `Zväčšiť obrázok – ${kreslo}` })
    await expect(zvacsit).toBeVisible()
    expect(await nacitany(zvacsit.locator('img'))).toBe(640)
    await expect(karta(page, taburet).locator('[data-rz="nahlad-zastupny"]')).toBeVisible()
    await expect(karta(page, taburet).getByRole('button', { name: /Zväčšiť obrázok/ })).toHaveCount(0)
    const rozmer = await zvacsit.boundingBox()
    expect(Math.round(rozmer!.width)).toBe(test.info().project.name === 'mobil-390' ? 56 : 80)

    // väčší náhľad: klik → dialóg s názvom, Esc ho zavrie (konfigurátor ostane) a focus je späť na náhľade
    await zvacsit.click()
    await expect(vacsi(page).getByRole('heading', { name: kreslo })).toBeVisible()
    expect(await nacitany(vacsi(page).locator('img'))).toBe(640)
    await expect(vacsi(page).getByRole('button', { name: 'Zavrieť náhľad' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(vacsi(page)).toHaveCount(0)
    await expect(konfigurator(page)).toBeVisible()
    await expect(zvacsit).toBeFocused()
    // Enter na náhľade otvorí, krížik zavrie
    await page.keyboard.press('Enter')
    await expect(vacsi(page)).toBeVisible()
    await vacsi(page).getByRole('button', { name: 'Zavrieť náhľad' }).click()
    await expect(vacsi(page)).toHaveCount(0)
    await expect(zvacsit).toBeFocused()

    // vybraná položka (stepper) má náhľad tiež
    await karta(page, kreslo).getByRole('button', { name: `Pridať ${kreslo}` }).click()
    await expect(karta(page, kreslo).getByRole('button', { name: `Odobrať ${kreslo}` })).toBeVisible()
    await expect(karta(page, kreslo).getByRole('button', { name: `Zväčšiť obrázok – ${kreslo}` })).toBeVisible()
    await expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene', { timeout: 20_000 })

    // výmena pretiahnutím súboru na časť Obrázok
    await otvorStranku(page, `/sprava/cennik?polozka=${sObrazkom}`)
    await expect(castObrazka(page).locator('img')).toBeVisible()
    await pretiahni(page, { name: 'pas.png', mimeType: 'image/png', buffer: SIROKY })
    await expect(castObrazka(page).getByText('Obrázok je vymenený.')).toBeVisible()
    await expect(castObrazka(page).locator('[data-rz="udaje-obrazka"]')).toHaveText(/^1\s200 × 150 px · PNG · \d+ kB$/)
    await expect(castObrazka(page).locator('img')).toHaveAttribute('src', `/api/cennik/obrazok/${sha(SIROKY)}`)
    expect(await obrazokPolozky(sObrazkom)).toBe(sha(SIROKY))

    // odstránenie: späť „Nahrať obrázok“, v zozname ani v konfigurátore nič
    await castObrazka(page).getByRole('button', { name: 'Odstrániť obrázok' }).click()
    await expect(castObrazka(page).getByText('Obrázok je odstránený.')).toBeVisible()
    await expect(castObrazka(page).getByRole('button', { name: 'Nahrať obrázok' })).toBeVisible()
    await expect(castObrazka(page).locator('img')).toHaveCount(0)
    expect(await obrazokPolozky(sObrazkom)).toBeNull()
    await page.keyboard.press('Escape')
    await otvorStranku(page, `/modul/${MODUL}`)
    await krok(page, sekcia).click()
    await expect(karta(page, kreslo)).toBeVisible()
    await expect(vyber(page).locator('[data-rz="nahlad-obrazka"], [data-rz="nahlad-zastupny"]')).toHaveCount(0)
    expect(chyby).toEqual([])
  })

  test('nesprávny, podvrhnutý a príliš veľký súbor dostane hlášku; veľká fotka sa zmenší (Ctrl V); kópia má ten istý obrázok', async ({ page }) => {
    test.setTimeout(120_000)
    const chyby = sledujChyby(page)
    const tag = znacka()
    const nazov = `${PREDPONA} Pohovka ${tag}`
    const id = await zalozPolozku(nazov, `${PREDPONA} krok ${tag}`)
    await otvorStranku(page, `/sprava/cennik?polozka=${id}`)
    await expect(panel(page).getByRole('heading', { name: nazov })).toBeVisible()
    const subor = castObrazka(page).locator('input[type="file"]')
    const hlaska = castObrazka(page).getByRole('status')

    // HTML s príponou .png, SVG, GIF a 26 MB – typ rozhodne obsah, nie prípona
    await subor.setInputFiles({ name: 'fotka.png', mimeType: 'image/png', buffer: Buffer.from('<!doctype html><html><body><script>alert(1)</script></body></html>') })
    await expect(hlaska).toHaveText('Obrázok musí byť JPEG, PNG alebo WebP. Iný súbor sa do cenníka nahrať nedá.')
    await subor.setInputFiles({ name: 'logo.png', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>') })
    await expect(hlaska).toHaveText('Obrázok SVG sa z bezpečnostných dôvodov nahrať nedá. Uložte ho ako PNG alebo JPEG.')
    await subor.setInputFiles({ name: 'animacia.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;') })
    await expect(hlaska).toHaveText(/^Obrázok musí byť JPEG, PNG alebo WebP/)
    const obrovsky = Buffer.alloc(26 * 1024 * 1024)
    KRESLO.copy(obrovsky)
    await subor.setInputFiles({ name: 'obrovsky.png', mimeType: 'image/png', buffer: obrovsky })
    await expect(hlaska).toHaveText('Súbor je väčší ako 25 MB. Vyberte menšiu fotku.')
    expect(await obrazokPolozky(id)).toBeNull()

    // veľká fotka (3 200 × 2 400 JPEG, niekoľko MB) vložená zo schránky → zmenšená na 1 200 × 900 WebP pod 1 MB
    const fotka = Buffer.from(
      await page.evaluate(async () => {
        const c = document.createElement('canvas')
        c.width = 3200
        c.height = 2400
        const x = c.getContext('2d')!
        const d = x.createImageData(c.width, c.height)
        for (let i = 0; i < d.data.length; i += 4) {
          const p = i / 4
          const n = Math.random() * 40
          d.data[i] = ((p % 3200) / 3200) * 200 + n
          d.data[i + 1] = (Math.floor(p / 3200) / 2400) * 200 + n
          d.data[i + 2] = 120 + n
          d.data[i + 3] = 255
        }
        x.putImageData(d, 0, 0)
        const b = await new Promise<Blob>((r) => c.toBlob((v) => r(v!), 'image/jpeg', 0.95))
        const bajty = new Uint8Array(await b.arrayBuffer())
        let s = ''
        for (let i = 0; i < bajty.length; i += 0x8000) s += String.fromCharCode(...bajty.subarray(i, i + 0x8000))
        return btoa(s)
      }),
      'base64',
    )
    expect(fotka.byteLength).toBeGreaterThan(1024 * 1024)
    await vloz(page, { name: 'image.jpg', mimeType: 'image/jpeg', buffer: fotka })
    await expect(castObrazka(page).getByText('Obrázok je uložený – konfigurátor ho ukáže pri položke.')).toBeVisible({ timeout: 30_000 })
    await expect(castObrazka(page).locator('[data-rz="udaje-obrazka"]')).toHaveText(/^1\s200 × 900 px · WebP · \d+ kB$/)
    const velkost = await sDatabazou(async (db) => (await db.execute<{ v: number }>(sql`select o.velkost as v from obrazok_cennika o join katalog_polozka k on k.obrazok_id = o.id where k.id = ${id}`)).rows[0]!.v)
    expect(velkost).toBeLessThanOrEqual(1024 * 1024)

    // kópia položky má ten istý obrázok (rovnaké id)
    const src = await castObrazka(page).locator('img').getAttribute('src')
    await panel(page).getByRole('button', { name: 'Duplikovať' }).click()
    await expect(panel(page).getByRole('heading', { name: `${nazov} (kópia)` })).toBeVisible()
    await expect(castObrazka(page).locator('img')).toHaveAttribute('src', src!)
    expect(chyby).toEqual([])
  })
})

test.describe('Rozpočtár', () => {
  test.use({ storageState: STAV_PRIHLASENIA.rozpoctar })

  test('obrázok vidí v cenníku aj v konfigurátore, nahrať nemôže; trasa: neprihlásený 401, Čitateľ 403', async ({ page, playwright }) => {
    test.setTimeout(120_000)
    const chyby = sledujChyby(page)
    const tag = znacka()
    const sekcia = `${PREDPONA} krok ${tag}`
    const nazov = `${PREDPONA} Lampa ${tag}`
    const id = await zalozPolozku(nazov, sekcia)
    await zalozPolozku(`${PREDPONA} Stolík ${tag}`, sekcia)
    const obrazok = await dajObrazok(id, VYSOKY, 150, 900)

    await otvorStranku(page, `/sprava/cennik?polozka=${id}`)
    await expect(panel(page).getByRole('heading', { name: nazov })).toBeVisible()
    await expect(castObrazka(page).locator('img')).toHaveAttribute('src', `/api/cennik/obrazok/${obrazok}`)
    await expect(castObrazka(page).locator('[data-rz="udaje-obrazka"]')).toHaveText(/^150 × 900 px · PNG · \d+ kB$/)
    await expect(castObrazka(page).getByRole('button')).toHaveCount(0)
    await expect(castObrazka(page).locator('input[type="file"]')).toHaveCount(0)
    await page.keyboard.press('Escape')

    const zakazka = await zalozTestovaciuZakazku(`${PREDPONA} zákazka ${tag}`)
    zakazky.push(zakazka)
    await otvorStranku(page, `/zakazky/${zakazka}/otvorit`)
    await otvorStranku(page, `/modul/${MODUL}`)
    await expect(konfigurator(page)).toBeVisible()
    await krok(page, sekcia).click()
    const zvacsit = karta(page, nazov).getByRole('button', { name: `Zväčšiť obrázok – ${nazov}` })
    expect(await nacitany(zvacsit.locator('img'))).toBe(150)
    await expect(karta(page, `${PREDPONA} Stolík ${tag}`).locator('[data-rz="nahlad-zastupny"]')).toBeVisible()

    // trasa: Rozpočtár áno (hlavičky), neprihlásený 401, Čitateľ 403, neznáme id 404
    const r = await page.request.get(`/api/cennik/obrazok/${obrazok}`)
    expect(r.status()).toBe(200)
    expect(r.headers()).toMatchObject({
      'content-type': 'image/png',
      'x-content-type-options': 'nosniff',
      'content-disposition': 'inline',
      'cache-control': 'private, max-age=31536000, immutable',
    })
    expect(Buffer.from(await r.body()).equals(VYSOKY)).toBe(true)
    expect((await page.request.get(`/api/cennik/obrazok/${'0'.repeat(64)}`)).status()).toBe(404)
    const baseURL = new URL(page.url()).origin
    const nikto = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } })
    const citatel = await playwright.request.newContext({ baseURL, storageState: STAV_PRIHLASENIA.citatel })
    try {
      const anonym = await nikto.get(`/api/cennik/obrazok/${obrazok}`)
      expect(anonym.status()).toBe(401)
      expect(anonym.headers()['content-type']).toContain('application/json')
      expect((await citatel.get(`/api/cennik/obrazok/${obrazok}`)).status()).toBe(403)
    } finally {
      await nikto.dispose()
      await citatel.dispose()
    }
    expect(chyby).toEqual([])
  })
})
