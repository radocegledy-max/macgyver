import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { and, eq, inArray, like, sql } from 'drizzle-orm'
import type { Page } from '@playwright/test'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { katalogPolozka } from '../lib/db/schema/katalog.ts'
import { zostava, zostavaPolozka } from '../lib/db/schema/zostavy.ts'
import { eur } from '../lib/kalkulacia/format.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { zostavHlavicku, zostavPonuku } from '../lib/klient/zostav.ts'
import { png } from '../lib/testy/obrazky.ts'
import { bezUdajov, najdiZakazane, normalizujText, textyUdajov, zakazanePodoby } from '../lib/testy/strazca.ts'
import { zmazTestovaciuZakazku } from './priprava/databaza'
import { otvorStranku } from './priprava/hydratacia'
import { prepniPohlad } from './priprava/modul'
import { rozpocetZakazky, zakazkaPodlaNazvu } from './priprava/plan'
import { STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Zostavy konfigurátorov: Správa (Admin) – zoznam, založenie, úprava položiek a pravidiel v paneli, poradie, kópia,
 * zmazanie; konfigurátor (Rozpočtár) – pás zostáv v prázdnej zákazke, panel s väzbou na výmeru, koeficientom,
 * chýbajúcou výmerou doplnenou v paneli, alternatívami, voliteľnou položkou a bez ceny, súčet z enginu, jedno pridanie
 * a jedno Späť, „už v ponuke“, „Uložiť výber ako zostavu“, počet zostáv, náhľady obrázkov v paneli, obnova zostáv pri
 * návrate na kartu; potvrdenia v Správe ako modálne `Potvrdenie`; Čitateľ zostavy nevidí; klient (náhľad, PDF) nič
 * interné. Testovacie zostavy, položky cenníka (Čalúnenie, predpona „E2E Zostava“) a zákazky test po sebe zmaže
 * priamo v databáze.
 */

const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const jadro = () => test.skip(test.info().project.name === 'lap-1024', 'jadro: 1440 a 390')

const PREDPONA = 'E2E Zostava'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
const obsahuje = (text: string) => new RegExp(vyraz(text))

const zakazky: string[] = []
const chyby: string[] = []

async function sDatabazou<T>(akcia: (db: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST as string
  overTestovaciuDatabazu(adresa)
  const db = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-zostavy' })
  try {
    return await akcia(db)
  } finally {
    await db.$client.end()
  }
}

/** Zmaže testovacie zostavy (podľa predpony názvu) – aj tie, ktoré test založil cez UI – a testovacie položky cenníka s nepoužitými obrázkami. */
async function zmazTestovacieZostavy(): Promise<void> {
  await sDatabazou(async (db) => {
    await db.delete(zostava).where(like(zostava.nazov, `${PREDPONA}%`))
    await db.execute(sql`delete from katalog_polozka where nazov like ${`${PREDPONA}%`}`)
    await db.execute(sql`delete from obrazok_cennika o where not exists (select 1 from katalog_polozka k where k.obrazok_id = o.id)`)
  })
}

/** Položka cenníka v Čalúnení (vlastná sekcia testu) s cenou, voliteľne s obrázkom (PNG priamo v DB). */
async function zalozPolozkuCennika(nazov: string, sekcia: string, mj: string, obrazok?: { sirka: number; vyska: number }): Promise<string> {
  return sDatabazou(async (db) => {
    const r = await db.execute<{ id: string }>(sql`insert into katalog_polozka (nazov, modul_kod, sekcia, mj) values (${nazov}, 'calunenie', ${sekcia}, ${mj}) returning id`)
    const id = r.rows[0]!.id
    await db.execute(sql`insert into katalog_cena (katalog_polozka_id, platnost_od, nakup_mj, zdroj) values (${id}, '2026-01-01', '100', 'rucne')`)
    if (obrazok) {
      const data = png(obrazok.sirka, obrazok.vyska)
      const sha = createHash('sha256').update(data).digest('hex')
      await db.execute(sql`insert into obrazok_cennika (id, typ, data, sirka, vyska, velkost) values (${sha}, 'image/png', ${data}, ${obrazok.sirka}, ${obrazok.vyska}, ${data.byteLength}) on conflict do nothing`)
      await db.execute(sql`update katalog_polozka set obrazok_id = ${sha} where id = ${id}`)
    }
    return id
  })
}

/** Zostava priamo v DB z položiek cenníka (id) s pravidlami. */
async function zalozZostavuZPoloziek(modulKod: string, nazov: string, polozky: { id: string; pravidlo: 'pevne' | 'vymera' | 'cennik'; mnozstvo?: string; vymera?: string }[]): Promise<string> {
  return sDatabazou(async (db) => {
    const [z] = await db.insert(zostava).values({ modulKod, nazov, popis: 'Skúšobná zostava E2E', poradie: 0 }).returning({ id: zostava.id })
    await db.insert(zostavaPolozka).values(
      polozky.map((p, i) => ({
        zostavaId: z!.id,
        katalogPolozkaId: p.id,
        poradie: i + 1,
        pravidlo: p.pravidlo,
        mnozstvo: p.mnozstvo ?? null,
        vymera: p.vymera ?? null,
        koeficient: p.pravidlo === 'vymera' ? '1' : null,
      })),
    )
    return z!.id
  })
}

/**
 * Testovacia zostava v Stavbe – práca priamo v databáze: väzba na výmeru (steny), koeficient (podlahy_spolu × 1,1),
 * pevné množstvo, alternatívy „Čistenie“, voliteľná položka a položka bez ceny.
 */
async function zalozTestovaciuZostavu(nazov: string): Promise<string> {
  return sDatabazou(async (db) => {
    const polozky = [
      { nazov: 'Penetrovanie maliarske, steny', pravidlo: 'vymera', vymera: 'steny', koeficient: '1' },
      { nazov: 'Nivelizácia do hr. 3 mm', pravidlo: 'vymera', vymera: 'podlahy_spolu', koeficient: '1.1' },
      { nazov: 'Zakrývanie', pravidlo: 'pevne', mnozstvo: '2' },
      { nazov: 'Hrubé čistenie', pravidlo: 'pevne', mnozstvo: '1', skupina: 'Čistenie' },
      { nazov: 'Vynáška materiálu', pravidlo: 'pevne', mnozstvo: '1', skupina: 'Čistenie', predvolena: false },
      { nazov: 'Prenájom a odvoz kontajnera na odpad', pravidlo: 'pevne', mnozstvo: '1', predvolena: false },
      { nazov: 'Montáž kovania', pravidlo: 'pevne', mnozstvo: '3' },
    ]
    const kp = await db
      .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov })
      .from(katalogPolozka)
      .where(and(eq(katalogPolozka.modulKod, 'stavba-praca'), inArray(katalogPolozka.nazov, polozky.map((p) => p.nazov))))
    const id = (n: string) => {
      const k = kp.find((x) => x.nazov === n)
      if (!k) throw new Error(`V cenníku chýba „${n}“.`)
      return k.id
    }
    const [z] = await db.insert(zostava).values({ modulKod: 'stavba-praca', nazov, popis: 'Skúšobná zostava E2E', poradie: 0 }).returning({ id: zostava.id })
    await db.insert(zostavaPolozka).values(
      polozky.map((p, i) => ({
        zostavaId: z!.id,
        katalogPolozkaId: id(p.nazov),
        poradie: i + 1,
        pravidlo: p.pravidlo,
        mnozstvo: p.mnozstvo ?? null,
        vymera: p.vymera ?? null,
        koeficient: p.koeficient ?? null,
        predvolenaVybrana: p.predvolena ?? true,
        skupina: p.skupina ?? '',
      })),
    )
    return z!.id
  })
}

function pdfNaText(pdf: Buffer, raw = false): string {
  const priecinok = mkdtempSync(join(tmpdir(), 'rozpocet-zostavy-'))
  try {
    const subor = join(priecinok, 'ponuka.pdf')
    writeFileSync(subor, pdf)
    return execFileSync('pdftotext', ['-enc', 'UTF-8', raw ? '-raw' : '-layout', subor, '-'], { encoding: 'utf8' })
  } finally {
    rmSync(priecinok, { recursive: true, force: true })
  }
}

const konfigurator = (page: Page) => page.locator('[data-rz="konfigurator"][data-pripravene]')
const pas = (page: Page) => page.locator('[data-rz="pas-zostav"]')
const panel = (page: Page) => page.getByRole('dialog')
const riadok = (page: Page, nazov: string) => panel(page).locator('[data-riadok-zostavy]').filter({ has: page.getByText(nazov, { exact: true }) })
const krok = (page: Page, nazov: string | RegExp) => page.getByRole('navigation', { name: 'Sekcie konfigurátora' }).getByRole('button', { name: nazov })
const karta = (page: Page, nazov: string) => page.locator('[data-rz="vyber"] [data-karta]').filter({ has: page.getByRole('heading', { name: nazov, exact: true }) })
const spat = (page: Page) => page.locator('[data-rz="ovl"]').getByRole('button', { name: /^Späť/ })
const ulozene = (page: Page) => expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene', { timeout: 20_000 })
const predajHlavicky = (page: Page) => page.locator('[data-rz="ovl"] header dl > div').filter({ has: page.locator('dt', { hasText: /^Predaj bez DPH$/ }) }).locator('dd')

/** Nová prázdna zákazka cez UI. */
async function novaZakazka(page: Page, nazov: string): Promise<string> {
  await otvorStranku(page, '/zakazky')
  await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
  const f = page.locator('[data-rz="nova-zakazka"]')
  await f.getByRole('button', { name: 'Prázdna' }).click()
  await f.getByLabel('Názov zákazky').fill(nazov)
  await f.getByRole('button', { name: 'Založiť zákazku' }).click()
  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 })
  const z = await zakazkaPodlaNazvu(nazov)
  if (!z) throw new Error(`Zákazka ${nazov} sa nezaložila.`)
  zakazky.push(z.zakazkaId)
  return z.zakazkaId
}

test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('console', (s) => {
    if (s.type() === 'error') chyby.push(s.text())
  })
  page.on('pageerror', (e) => chyby.push(e.message))
})

test.afterEach(async ({ page }) => {
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.close()
  for (const id of zakazky.splice(0)) await zmazTestovaciuZakazku(id)
  await zmazTestovacieZostavy()
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

test.describe('Správa (Admin)', () => {
  test.use({ storageState: STAV_PRIHLASENIA.admin })

  test('zoznam s úvodnou zostavou; založenie, položky z cenníka s pravidlami, alternatívy, poradie, uloženie, kópia a zmazanie', async ({ page }, info) => {
    jadro()
    test.setTimeout(180_000)
    const nazov = `${PREDPONA} lišty ${info.project.name}`
    await otvorStranku(page, '/sprava/konfiguratory/podlaha#zostavy')
    const karta = page.locator('#zostavy')
    await expect(karta.getByRole('heading', { level: 2, name: 'Zostavy' })).toBeVisible()
    await expect(karta.getByRole('list', { name: 'Zostavy konfigurátora Podlaha' })).toContainText('Laminátová podlaha – materiál')
    await expect(karta.locator('[data-zostava]').first()).toContainText(obsahuje('4 položky'))

    // nová zostava: prázdny názov = hláška pri poli, potom založenie otvorí panel s hľadaním
    await karta.getByRole('button', { name: 'Založiť zostavu' }).click()
    await expect(karta.getByText('Zadajte názov zostavy, napríklad „Maľovanie bytu“.')).toBeVisible()
    await karta.getByLabel('Názov zostavy').fill(nazov)
    await karta.getByLabel('Krátky popis (nepovinný)').fill('Soklové a prechodové lišty')
    await karta.getByRole('button', { name: 'Založiť zostavu' }).click()
    const p = panel(page)
    await expect(p.getByRole('heading', { name: nazov })).toBeVisible()
    await expect(p.getByRole('searchbox', { name: 'Hľadať v cenníku konfigurátora' })).toBeFocused()
    await expect(p).toContainText('Zostava zatiaľ nemá položky')

    // pridanie hľadaním (ten istý spôsob ako v cenníku – bez diakritiky)
    await p.getByRole('searchbox', { name: 'Hľadať v cenníku konfigurátora' }).fill('lista')
    await p.getByRole('button', { name: 'Pridať Soklová lišta' }).click()
    await p.getByRole('button', { name: 'Pridať Lišta prechodová' }).click()
    await p.getByRole('searchbox', { name: 'Hľadať v cenníku konfigurátora' }).fill('podlozka')
    await p.getByRole('button', { name: 'Pridať Podložka Silenzio Duo' }).click()
    await expect(p.getByRole('heading', { name: 'Položky (3)' })).toBeVisible()
    const polozka = (n: string) => p.locator('[data-polozka-zostavy]').filter({ has: page.getByText(n, { exact: true }) })

    // pravidlá: pevné množstvo, z výmery s koeficientom (vysvetlenie), chybný koeficient pri poli
    await polozka('Soklová lišta').getByLabel('Množstvo', { exact: true }).selectOption('pevne')
    await polozka('Soklová lišta').getByLabel('Pevné množstvo').fill('7')
    await polozka('Podložka Silenzio Duo').getByLabel('Množstvo', { exact: true }).selectOption('vymera')
    await polozka('Podložka Silenzio Duo').getByLabel('Kód výmery').fill('podlaha_laminat')
    await polozka('Podložka Silenzio Duo').getByLabel('Koeficient').fill('0')
    await p.getByRole('button', { name: 'Uložiť zostavu' }).click()
    await expect(polozka('Podložka Silenzio Duo').getByText(/^Koeficient musí byť kladné číslo/)).toBeVisible()
    await polozka('Podložka Silenzio Duo').getByLabel('Koeficient').fill('0,1')
    await expect(polozka('Podložka Silenzio Duo').locator('[data-rz="popis-pravidla"]')).toContainText('Podlaha – laminát × 0,1 – vloží sa vypočítané číslo')
    // alternatívy: obe lišty v skupine, prechodová voliteľná
    await polozka('Soklová lišta').getByLabel('Skupina alternatív').fill('Lišta')
    await polozka('Lišta prechodová').getByLabel('Skupina alternatív').fill('Lišta')
    await polozka('Lišta prechodová').getByLabel('Predvolene vybraná').uncheck()
    // poradie: podložka na začiatok
    await polozka('Podložka Silenzio Duo').getByRole('button', { name: 'Posunúť Podložka Silenzio Duo vyššie' }).click()
    await expect(polozka('Podložka Silenzio Duo').getByRole('button', { name: 'Posunúť Podložka Silenzio Duo vyššie' })).toBeFocused()
    await polozka('Podložka Silenzio Duo').getByRole('button', { name: 'Posunúť Podložka Silenzio Duo vyššie' }).click()
    await expect(p.locator('[data-rz="neulozene"]')).toBeVisible()
    await p.getByRole('button', { name: 'Uložiť zostavu' }).click()
    await expect(p.getByRole('status').filter({ hasText: 'Zostava je uložená.' })).toBeVisible()
    await expect(p.locator('[data-rz="neulozene"]')).toHaveCount(0)

    // uložené v databáze v poradí a s pravidlami
    const ulozena = await sDatabazou(async (db) => {
      const [z] = await db.select().from(zostava).where(eq(zostava.nazov, nazov))
      const pol = await db
        .select({ nazov: katalogPolozka.nazov, p: zostavaPolozka })
        .from(zostavaPolozka)
        .innerJoin(katalogPolozka, eq(katalogPolozka.id, zostavaPolozka.katalogPolozkaId))
        .where(eq(zostavaPolozka.zostavaId, z!.id))
        .orderBy(zostavaPolozka.poradie)
      return { z: z!, pol }
    })
    expect(ulozena.z).toMatchObject({ popis: 'Soklové a prechodové lišty', aktivna: true, verziaRiadku: 2 })
    expect(ulozena.pol.map((x) => [x.nazov, x.p.pravidlo, x.p.mnozstvo, x.p.vymera, x.p.koeficient, x.p.predvolenaVybrana, x.p.skupina])).toEqual([
      ['Podložka Silenzio Duo', 'vymera', null, 'podlaha_laminat', '0.1000', true, ''],
      ['Soklová lišta', 'pevne', '7.000', null, null, true, 'Lišta'],
      ['Lišta prechodová', 'cennik', null, null, null, false, 'Lišta'],
    ])

    // odobrať položku, zatvoriť bez uloženia sa opýta (modálne potvrdenie): Esc zruší iba otázku, krížik ju vráti,
    // panel sa sám nezavrie; zavrie ho až „Zahodiť zmeny“
    await polozka('Lišta prechodová').getByRole('button', { name: 'Odobrať Lišta prechodová zo zostavy' }).click()
    await expect(p.getByRole('heading', { name: 'Položky (2)' })).toBeVisible()
    await page.keyboard.press('Escape')
    const otazka = p.getByRole('alertdialog', { name: 'Zmeny zostavy nie sú uložené.' })
    await expect(otazka).toHaveAttribute('aria-modal', 'true')
    await expect(otazka.getByRole('button', { name: 'Uložiť a zavrieť' })).toBeFocused()
    for (let i = 0; i < 4; i += 1) await page.keyboard.press('Tab')
    expect(await otazka.evaluate((el) => el.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(otazka).toHaveCount(0)
    await expect(p.getByRole('heading', { name: 'Položky (2)' })).toBeVisible()
    await p.getByRole('button', { name: 'Zavrieť panel' }).click()
    await expect(otazka).toBeVisible()
    await page.keyboard.press('Escape')
    await p.getByRole('button', { name: 'Zavrieť panel' }).click()
    await otazka.getByRole('button', { name: 'Zahodiť zmeny' }).click()
    await expect(panel(page)).toHaveCount(0)
    await expect(karta.locator('[data-zostava]').filter({ hasText: nazov })).toContainText(obsahuje('3 položky'))

    // poradie v zozname (Hore) a kópia
    const riadokZoznamu = karta.locator('[data-zostava]').filter({ hasText: nazov }).first()
    await riadokZoznamu.getByRole('button', { name: `Posunúť ${nazov} vyššie` }).click()
    await expect(karta.locator('[data-zostava]').first()).toContainText(nazov)
    await karta.getByRole('button', { name: `Upraviť zostavu ${nazov}` }).click()
    await panel(page).getByRole('button', { name: 'Duplikovať' }).click()
    await expect(panel(page).getByRole('heading', { name: `${nazov} (kópia)` })).toBeVisible()
    await expect(panel(page).getByRole('heading', { name: 'Položky (3)' })).toBeVisible()
    // zmazanie kópie s potvrdením: pasca focusu, Esc zruší iba potvrdenie a vráti focus na „Zmazať“
    await panel(page).getByRole('button', { name: 'Zmazať', exact: true }).click()
    const potvrdenie = panel(page).getByRole('alertdialog')
    await expect(potvrdenie.getByRole('button', { name: 'Zmazať natrvalo' })).toBeFocused()
    for (let i = 0; i < 3; i += 1) await page.keyboard.press('Tab')
    expect(await potvrdenie.evaluate((el) => el.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(potvrdenie).toHaveCount(0)
    await expect(panel(page)).toBeVisible()
    await expect(panel(page).getByRole('button', { name: 'Zmazať', exact: true })).toBeFocused()
    await page.keyboard.press('Enter')
    await potvrdenie.getByRole('button', { name: 'Zmazať natrvalo' }).click()
    await expect(panel(page)).toHaveCount(0)
    await expect(karta.getByRole('status').filter({ hasText: `Zostava „${nazov} (kópia)“ je zmazaná.` })).toBeVisible()
    await expect(karta.locator('[data-zostava]').filter({ hasText: `${nazov} (kópia)` })).toHaveCount(0)
  })

  test('položka cenníka v zostave: panel ukáže zostavu a nedá sa zmazať (iba archivovať)', async ({ page }) => {
    iba1440()
    const id = await sDatabazou(async (db) => (await db.select({ id: katalogPolozka.id }).from(katalogPolozka).where(eq(katalogPolozka.nazov, 'Podložka Silenzio Duo')))[0]!.id)
    await otvorStranku(page, `/sprava/cennik?polozka=${id}`)
    const p = panel(page)
    await expect(p.locator('[data-rz="zostavy-polozky"]')).toContainText('V 1 zostave konfigurátorov')
    await expect(p.locator('[data-rz="zostavy-polozky"]').getByRole('link', { name: /Laminátová podlaha – materiál/ })).toHaveAttribute('href', '/sprava/konfiguratory/podlaha#zostavy')
    await expect(p.locator('[data-rz="akcie-polozky"]').getByRole('button', { name: 'Zmazať' })).toHaveCount(0)
    await expect(p.locator('[data-rz="akcie-polozky"]')).toContainText('Položka zo zostavy sa nedá zmazať')
  })
})

test.describe('Konfigurátor (Rozpočtár)', () => {
  test('prázdna zákazka: zostava s väzbou, koeficientom, doplnenou výmerou a alternatívami; súčet z enginu; jedno Späť; už v ponuke; klient bez interných údajov', async ({ page }, info) => {
    jadro()
    test.setTimeout(240_000)
    const desk = info.project.name === 'desk-1440'
    const nazovZostavy = `${PREDPONA} test ${info.project.name}`
    await zalozTestovaciuZostavu(nazovZostavy)
    const zakazkaId = await novaZakazka(page, `E2E Zostavy ${info.project.name}`)

    // výmera Steny (kód „steny“) – na ňu sa položka naviaže
    await otvorStranku(page, '/vymery')
    await page.getByRole('button', { name: 'Pridať výmeru' }).click()
    const formular = page.locator('[data-rz="nova-vymera"]')
    await formular.getByLabel('Názov').fill('Steny')
    await formular.getByLabel(/^Hodnota/).fill('72,8')
    await formular.getByRole('button', { name: 'Pridať výmeru' }).click()
    await expect(page.getByRole('region', { name: 'Steny', exact: true })).toBeVisible()
    await ulozene(page)

    // prázdny konfigurátor: veta a pás so všetkými zostavami
    await otvorStranku(page, '/modul/stavba-praca')
    await expect(konfigurator(page)).toBeVisible()
    await expect(pas(page)).toContainText('Začnite hotovou zostavou alebo vyberajte položky jednotlivo.')
    await expect(pas(page).getByRole('button', { name: /Maľovanie bytu/ })).toBeVisible()
    const kartaZostavy = pas(page).getByRole('button', { name: new RegExp(nazovZostavy) })
    await expect(kartaZostavy).toContainText(obsahuje('7 položiek'))
    if (!desk) expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

    // panel (klávesnicou): focus v paneli, Esc zavrie a vráti focus na kartu
    await kartaZostavy.focus()
    await page.keyboard.press('Enter')
    const p = panel(page)
    await expect(p.getByRole('heading', { name: nazovZostavy })).toBeVisible()
    await expect(p.getByLabel('Podlahy spolu (m²)')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(panel(page)).toHaveCount(0)
    await expect(kartaZostavy).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(p.getByRole('heading', { name: nazovZostavy })).toBeVisible()

    // väzba na výmeru: čip; koeficient s chýbajúcou výmerou: upozornenie a pole výmery
    await expect(riadok(page, 'Penetrovanie maliarske, steny').locator('[data-rz="z-vymery-zostavy"]')).toHaveText(new RegExp(`^↔ Steny${NB}*72,80${NB}m²$`))
    const niv = riadok(page, 'Nivelizácia do hr. 3 mm')
    await expect(niv.locator('[data-upozornenie="chybaVymera"]')).toContainText('Zákazka nemá výmeru Podlahy spolu')
    await expect(niv.getByRole('textbox', { name: /^Množstvo/ })).toHaveValue('')
    // alternatívy: Hrubé čistenie vybrané, Vynáška nie; voliteľná a bez ceny
    const cistenie = p.locator('[data-skupina-zostavy]')
    await expect(p.getByRole('group', { name: 'Vyberte jednu: Čistenie' })).toBeVisible()
    await expect(cistenie.getByRole('radio', { name: 'Hrubé čistenie' })).toBeChecked()
    await expect(cistenie.getByRole('radio', { name: 'Vynáška materiálu' })).not.toBeChecked()
    await expect(riadok(page, 'Prenájom a odvoz kontajnera na odpad').getByRole('checkbox')).not.toBeChecked()
    await expect(riadok(page, 'Montáž kovania')).toContainText('bez ceny')
    await expect(riadok(page, 'Montáž kovania').locator('[data-upozornenie="bezCeny"]')).toBeVisible()

    // doplnená výmera: koeficient 1,1 → 55, s vysvetlením
    await p.getByLabel('Podlahy spolu (m²)').fill('50')
    await expect(niv.getByRole('textbox', { name: /^Množstvo/ })).toHaveValue('55,00')
    await expect(niv.locator('[data-rz="vypocet-zostavy"]')).toContainText(obsahuje('Podlahy spolu 50,00 m² × 1,1'))
    await expect(niv.locator('[data-upozornenie="chybaVymera"]')).toHaveCount(0)
    // alternatíva a voliteľná, zmena množstva stepperom
    await cistenie.getByRole('radio', { name: 'Vynáška materiálu' }).check()
    await expect(cistenie.getByRole('radio', { name: 'Hrubé čistenie' })).not.toBeChecked()
    await riadok(page, 'Prenájom a odvoz kontajnera na odpad').getByRole('checkbox').check()
    await riadok(page, 'Zakrývanie').getByRole('button', { name: 'Viac – Zakrývanie' }).click()
    await expect(riadok(page, 'Zakrývanie').getByRole('textbox', { name: /^Množstvo/ })).toHaveValue('3')
    await expect(p.getByRole('button', { name: /^Pridať do ponuky/ })).toHaveText(obsahuje('Pridať do ponuky (6 položiek)'))
    const suhrn = (await p.locator('[data-rz="suhrn-zostavy"]').innerText()).replace(/\s+/g, ' ')

    await p.getByRole('button', { name: /^Pridať do ponuky/ }).click()
    await expect(panel(page)).toHaveCount(0)
    await expect(page.locator('[data-rz="zostava-pridana"]')).toContainText(`Pridaná zostava „${nazovZostavy}“ – 6 položiek. Späť (Ctrl Z) ju vráti celú.`)
    await expect(spat(page)).toContainText('1')
    await ulozene(page)

    // uložené: väzba, vypočítané číslo bez väzby, nová výmera s kódom zostavy, súčet = engine
    const r = await rozpocetZakazky(zakazkaId)
    const m = r.moduly.find((x) => x.kod === 'stavba-praca')!
    const pol = (n: string) => m.polozky.find((x) => x.predmet === n)
    expect(m.polozky).toHaveLength(6)
    expect(pol('Penetrovanie maliarske, steny')).toMatchObject({ vazba: 'steny', mnozstvo: null })
    expect(pol('Nivelizácia do hr. 3 mm')).toMatchObject({ vazba: null, mnozstvo: '55' })
    expect(pol('Zakrývanie')?.mnozstvo).toBe('3')
    expect(pol('Hrubé čistenie')).toBeUndefined()
    expect(r.vymery.find((v) => v.kod === 'podlahy_spolu')).toMatchObject({ nazov: 'Podlahy spolu', hodnota: '50' })
    const v = vypocitajZakazku(r)
    expect(suhrn).toContain(normalizujText(eur(v.moduly['stavba-praca']!.predaj.zaokruhlene)).replace(/\s+/g, ' '))
    await expect(predajHlavicky(page)).toHaveText(obsahuje(eur(v.moduly['stavba-praca']!.predaj.zaokruhlene)))
    // položky v sekciách podľa cenníka
    expect(new Set(m.polozky.map((x) => m.sekcie.find((s) => s.id === x.sekciaId)?.nazov))).toEqual(new Set(['Práce maliarske', 'Práce murárske', 'Ostatné práce', 'Iné náklady', 'Montáž dverí']))

    // jedno Späť vráti celú zostavu (aj doplnenú výmeru)
    await page.locator('[data-rz="vyber-nadpis"]').focus()
    await page.keyboard.press('ControlOrMeta+z')
    await expect(predajHlavicky(page)).toHaveText(obsahuje(eur('0')))
    await ulozene(page)
    const po = await rozpocetZakazky(zakazkaId)
    expect(po.moduly.find((x) => x.kod === 'stavba-praca')!.polozky).toHaveLength(0)
    expect(po.vymery.map((x) => x.kod)).toEqual(['steny'])

    // Znova vráti celú zostavu späť
    await page.keyboard.press('ControlOrMeta+Shift+z')
    await expect(predajHlavicky(page)).toHaveText(obsahuje(eur(v.moduly['stavba-praca']!.predaj.zaokruhlene)))
    await ulozene(page)

    // klient: náhľad a PDF bez nákupu, prirážky, zisku a dodávateľa (strážca)
    if (desk) {
      const ponukaKlienta = zostavPonuku({ rozpocet: r, hlavicka: zostavHlavicku({ firma: {}, zakazka: 'E2E', verzia: 1, datum: '2026-11-13' }) })
      const zakazane = zakazanePodoby(r, v)
      await prepniPohlad(page, 'klient')
      const nahlad = page.locator('[data-rz="nahlad-pre-klienta"]')
      await expect(nahlad).toContainText('Nivelizácia do hr. 3 mm', { timeout: 20_000 })
      await expect(nahlad).not.toContainText(/nákup|prirážk|zisk|marž/i)
      const textNahladu = bezUdajov(normalizujText(await nahlad.innerText()), textyUdajov(ponukaKlienta?.moduly ?? []))
      expect(najdiZakazane(textNahladu, zakazane).map((z) => `${z.podoba} (${z.popis})`), 'nákupné hodnoty v náhľade').toEqual([])
      await prepniPohlad(page, 'konfigurator')
      await otvorStranku(page, '/ponuka')
      const [stiahnutie] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Stiahnuť ponuku (PDF)' }).click()])
      const pdf = readFileSync(await stiahnutie.path())
      expect(normalizujText(pdfNaText(pdf))).not.toMatch(/nákupn|zisk|prirážk|marž/i)
      const uniknute = najdiZakazane(bezUdajov(normalizujText(pdfNaText(pdf, true)), textyUdajov(ponukaKlienta?.moduly ?? [])), zakazane)
      expect(uniknute.map((z) => `${z.podoba} (${z.popis})`), 'nákupné hodnoty v PDF').toEqual([])
      await otvorStranku(page, '/modul/stavba-praca')
      await expect(konfigurator(page)).toBeVisible()
    }

    // už v ponuke: Zakrývanie je v zákazke → v zostave nezaškrtnuté s vysvetlením
    await krok(page, /Ostatné práce/).click()
    await expect(pas(page).getByRole('button', { name: new RegExp(nazovZostavy) })).toBeVisible()
    await pas(page).getByRole('button', { name: new RegExp(nazovZostavy) }).click()
    await expect(riadok(page, 'Zakrývanie').getByRole('checkbox')).not.toBeChecked()
    await expect(riadok(page, 'Zakrývanie').locator('[data-upozornenie="uzVPonuke"]')).toHaveText('Už je v ponuke – zaškrtnutím pribudne ďalší riadok.')
    // väzbu na výmeru možno zrušiť a množstvo zadať ručne
    await riadok(page, 'Penetrovanie maliarske, steny').getByRole('button', { name: 'Zadať množstvo ručne – Penetrovanie maliarske, steny' }).click()
    await riadok(page, 'Penetrovanie maliarske, steny').getByRole('textbox', { name: /^Množstvo/ }).fill('12')
    await riadok(page, 'Penetrovanie maliarske, steny').getByRole('textbox', { name: /^Množstvo/ }).press('Enter')
    await expect(riadok(page, 'Penetrovanie maliarske, steny')).toContainText('Množstvo zadané ručne.')
    await expect(riadok(page, 'Penetrovanie maliarske, steny').getByRole('button', { name: /^Naviazať na výmeru/ })).toBeVisible()
    // Esc najprv opustí pole množstva, ďalší zavrie panel
    await page.keyboard.press('Escape')
    await expect(panel(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(panel(page)).toHaveCount(0)
  })

  test('počet zostáv (výmera sa nenásobí), náhľady obrázkov v paneli a väčší náhľad s Esc, obnova zostáv pri návrate na kartu', async ({ page }, info) => {
    jadro()
    test.setTimeout(180_000)
    const p0 = info.project.name
    const sekcia = `E2E Zostavy ${p0}`
    const A = `${PREDPONA} kreslo ${p0}`
    const B = `${PREDPONA} taburet ${p0}`
    const C = `${PREDPONA} poťah stien ${p0}`
    const aId = await zalozPolozkuCennika(A, sekcia, 'ks', { sirka: 240, vyska: 160 })
    const bId = await zalozPolozkuCennika(B, sekcia, 'ks')
    const cId = await zalozPolozkuCennika(C, sekcia, 'm2')
    const nazov = `${PREDPONA} počet ${p0}`
    const zId = await zalozZostavuZPoloziek('calunenie', nazov, [
      { id: aId, pravidlo: 'pevne', mnozstvo: '1' },
      { id: bId, pravidlo: 'pevne', mnozstvo: '2' },
      { id: cId, pravidlo: 'vymera', vymera: 'steny' },
    ])
    const zakazkaId = await novaZakazka(page, `E2E Zostavy počet ${p0}`)
    await otvorStranku(page, '/modul/calunenie')
    await expect(konfigurator(page)).toBeVisible()
    await pas(page).getByRole('button', { name: new RegExp(nazov) }).click()
    const p = panel(page)
    await expect(p.getByRole('heading', { name: nazov })).toBeVisible()

    // náhľady: položka s obrázkom tlačidlo, ostatné zástupný štvorec (miesto majú všetky riadky)
    const zvacsit = riadok(page, A).getByRole('button', { name: `Zväčšiť obrázok – ${A}` })
    await expect(zvacsit).toBeVisible()
    await expect(riadok(page, B).locator('[data-rz="nahlad-zastupny"]')).toHaveCount(1)
    await expect(riadok(page, C).locator('[data-rz="nahlad-zastupny"]')).toHaveCount(1)
    // väčší náhľad nad panelom: Esc zavrie iba náhľad, focus späť na náhľad v riadku
    await zvacsit.click()
    await expect(page.locator('[data-rz="vacsi-nahlad"]')).toBeVisible()
    await expect(page.locator('[data-rz="vacsi-nahlad"]').getByRole('heading', { name: A })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-rz="vacsi-nahlad"]')).toHaveCount(0)
    await expect(p).toBeVisible()
    await expect(zvacsit).toBeFocused()

    // počet: pevné množstvá × počet, výmera nie (veta to povie)
    const pocet = p.locator('[data-rz="pocet-zostavy"]')
    await expect(pocet).toContainText('položky z výmery nie')
    const mnozstvo = (n: string) => riadok(page, n).getByRole('textbox', { name: /^Množstvo/ })
    await pocet.getByRole('button', { name: `Viac – počet zostáv ${nazov}` }).click()
    await expect(pocet.getByRole('textbox', { name: 'Počet' })).toHaveValue('2')
    await expect(mnozstvo(A)).toHaveValue('2')
    await expect(mnozstvo(B)).toHaveValue('4')
    await expect(riadok(page, A).locator('[data-rz="nasobok-zostavy"]')).toHaveText(obsahuje('1 ks × 2 zostavy'))
    await pocet.getByRole('textbox', { name: 'Počet' }).fill('3')
    await expect(mnozstvo(B)).toHaveValue('6')
    await pocet.getByRole('textbox', { name: 'Počet' }).fill('0')
    await expect(pocet).toContainText('Zadajte celé číslo od 1 do 999.')
    await expect(mnozstvo(B)).toHaveValue('6')
    await pocet.getByRole('textbox', { name: 'Počet' }).press('Tab')
    await expect(pocet.getByRole('textbox', { name: 'Počet' })).toHaveValue('3')
    // výmeru doplnenú v paneli počet nenásobí
    await p.getByLabel('Plocha stien (m²)').fill('20')
    await expect(riadok(page, C).locator('[data-rz="z-vymery-zostavy"]')).toHaveText(new RegExp(`20,00${NB}m²`))
    await p.getByRole('button', { name: /^Pridať do ponuky/ }).click()
    await expect(p).toHaveCount(0)
    await expect(page.locator('[data-rz="zostava-pridana"]')).toContainText(`Pridaná zostava „${nazov}“ (3×) – 3 položky.`)
    await ulozene(page)
    const m = (await rozpocetZakazky(zakazkaId)).moduly.find((x) => x.kod === 'calunenie')!
    expect(m.polozky.map((x) => [x.predmet, x.mnozstvo, x.vazba])).toEqual([
      [A, '3', null],
      [B, '6', null],
      [C, null, 'steny'],
    ])

    // obnova pri návrate na kartu: nová zostava v páse; otvorený panel sa neprekreslí a vstupy ostanú
    const nova = `${PREDPONA} nová ${p0}`
    await zalozZostavuZPoloziek('calunenie', nova, [{ id: bId, pravidlo: 'pevne', mnozstvo: '1' }])
    await page.waitForTimeout(1_200)
    await expect(pas(page).getByRole('button', { name: new RegExp(nova) })).toHaveCount(0)
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(pas(page).getByRole('button', { name: new RegExp(nova) })).toBeVisible()
    await pas(page).getByRole('button', { name: new RegExp(nazov) }).click()
    await pocet.getByRole('button', { name: `Viac – počet zostáv ${nazov}` }).click()
    await sDatabazou((db) => db.update(zostava).set({ nazov: `${nazov} premenovaná` }).where(eq(zostava.id, zId)))
    await page.waitForTimeout(1_200)
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    // pás pod panelom (inert) už má nový názov
    await expect(pas(page).locator('[data-zostava]').filter({ hasText: 'premenovaná' })).toHaveCount(1)
    await expect(p.getByRole('heading', { name: nazov, exact: true })).toBeVisible()
    await expect(pocet.getByRole('textbox', { name: 'Počet' })).toHaveValue('2')
    await page.keyboard.press('Escape')
    await expect(p).toHaveCount(0)
  })

  test('pás: všetky zostavy aj v kroku bez ich položiek (zostavy kroku prvé), pri 8 zostavách dva riadky a „Zobraziť všetky“ (1440), vodorovný pás (390), pri hľadaní skrytý', async ({ page }, info) => {
    jadro()
    test.setTimeout(180_000)
    const p0 = info.project.name
    const desk = p0 === 'desk-1440'
    const sekciaA = `E2E Zostavy krok A ${p0}`
    const sekciaB = `E2E Zostavy krok B ${p0}`
    const A = `${PREDPONA} sedák ${p0}`
    const B = `${PREDPONA} operadlo ${p0}`
    const aId = await zalozPolozkuCennika(A, sekciaA, 'ks')
    const bId = await zalozPolozkuCennika(B, sekciaB, 'ks')
    // 7 zostáv s položkou kroku B, ôsma (poslednou podľa názvu) s položkou kroku A
    for (let i = 1; i <= 7; i += 1) await zalozZostavuZPoloziek('calunenie', `${PREDPONA} pás ${i} ${p0}`, [{ id: bId, pravidlo: 'pevne', mnozstvo: '1' }])
    const vKrokuA = `${PREDPONA} pás 8 ${p0}`
    await zalozZostavuZPoloziek('calunenie', vKrokuA, [{ id: aId, pravidlo: 'pevne', mnozstvo: '1' }])
    await novaZakazka(page, `E2E Zostavy pás ${p0}`)
    await otvorStranku(page, '/modul/calunenie')
    await expect(konfigurator(page)).toBeVisible()
    // neprázdny konfigurátor: položka A z jej kroku
    await krok(page, new RegExp(sekciaA)).click()
    await karta(page, A).getByRole('button', { name: `Pridať ${A}` }).click()
    await ulozene(page)
    const karty = pas(page).locator('[data-zostava]')
    // krok A: zostava s položkou kroku je prvá, veta to povie
    await expect(pas(page)).toContainText('najprv tie pre tento krok')
    await expect(karty.first()).toContainText(vKrokuA)
    // prvý krok (šablóna Čalúnenia) nemá položku žiadnej zostavy – pás aj tak ukáže všetky
    await page.getByRole('navigation', { name: 'Sekcie konfigurátora' }).getByRole('button').first().click()
    await expect(pas(page)).toContainText('Hotové sady položiek – klikom uvidíte, čo obsahujú, a vyberiete, čo pridať.')
    const vsetky = pas(page).getByRole('button', { name: /^Zobraziť všetky zostavy/ })
    if (desk) {
      // 1440: dva riadky kariet a tiché „Zobraziť všetky zostavy (8)“; po rozbalení všetkých 8, stránka nepreteká
      await expect(vsetky).toHaveText('Zobraziť všetky zostavy (8)')
      await expect(vsetky).toHaveAttribute('aria-expanded', 'false')
      const riadky = await karty.evaluateAll((el) => new Set(el.map((x) => Math.round(x.getBoundingClientRect().top))).size)
      expect(riadky).toBeLessThanOrEqual(2)
      expect(await karty.count()).toBeLessThan(8)
      await vsetky.click()
      await expect(karty).toHaveCount(8)
      await expect(pas(page).getByRole('button', { name: 'Zobraziť menej zostáv' })).toHaveAttribute('aria-expanded', 'true')
      expect(await pas(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    } else {
      // 390: vodorovný pás so všetkými kartami, bez „Zobraziť všetky“, stránka nepreteká
      await expect(karty).toHaveCount(8)
      await expect(vsetky).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    }
    // hľadanie v cenníku: pás sa skryje
    await page.locator('[data-rz="vyber"]').getByRole('searchbox', { name: 'Hľadať v cenníku' }).fill(B)
    await expect(pas(page)).toHaveCount(0)
  })

  test('Uložiť výber ako zostavu: z kroku, položka mimo cenníka sa vynechá, nová zostava je v páse', async ({ page }, info) => {
    jadro()
    test.setTimeout(180_000)
    await novaZakazka(page, `E2E Zostavy výber ${info.project.name}`)
    await otvorStranku(page, '/modul/stavba-praca')
    await expect(konfigurator(page)).toBeVisible()
    await krok(page, /Montáž podláh/).click()
    await karta(page, 'Montáž soklových profilov').getByRole('button', { name: 'Pridať Montáž soklových profilov' }).click()
    await page.keyboard.type('24')
    await page.keyboard.press('Enter')
    await karta(page, 'Montáž prechodových profilov').getByRole('button', { name: 'Pridať Montáž prechodových profilov' }).click()
    // vlastná položka mimo cenníka (bez uloženia do cenníka)
    const vyber = page.locator('[data-rz="vyber"]')
    const mimo = `E2E lišta na mieru ${info.project.name}`
    await vyber.getByRole('textbox', { name: 'Vlastná položka', exact: true }).fill(mimo)
    await vyber.getByRole('button', { name: `Pridať ako novú položku „${mimo}“` }).click()
    const formular = vyber.getByRole('form', { name: 'Nová položka' })
    const doCennika = formular.getByRole('checkbox', { name: 'Uložiť aj do cenníka' })
    if (await doCennika.isChecked()) await doCennika.uncheck()
    await formular.getByRole('textbox', { name: 'Nákup / MJ (€)' }).fill('3')
    await formular.getByRole('button', { name: 'Pridať položku' }).click()
    await expect(vyber.locator('[data-karta-mimo]').filter({ hasText: mimo })).toBeVisible()
    await ulozene(page)

    const nazov = `${PREDPONA} z výberu ${info.project.name}`
    await page.locator('[data-rz="ulozit-ako-zostavu"]').click()
    const p = panel(page)
    await expect(p.getByRole('heading', { name: 'Uložiť výber ako zostavu' })).toBeVisible()
    await expect(p.getByLabel('Názov zostavy')).toBeFocused()
    await expect(p.getByRole('heading', { name: 'Položky zostavy (2)' })).toBeVisible()
    await expect(p.getByRole('listitem').filter({ hasText: 'Montáž soklových profilov' })).toContainText(obsahuje('24,00 bm'))
    await expect(p.locator('[data-rz="vynechane-z-vyberu"]')).toContainText('položka mimo cenníka sa vynechá')
    await p.getByRole('button', { name: 'Uložiť zostavu' }).click()
    await expect(p.getByText('Zadajte názov zostavy, napríklad „Maľovanie bytu“.')).toBeVisible()
    await p.getByLabel('Názov zostavy').fill(nazov)
    await p.getByLabel('Názov zostavy').press('Enter')
    await expect(panel(page)).toHaveCount(0)
    await expect(page.locator('[data-rz="ulozit-ako-zostavu"]')).toBeFocused()
    await expect(pas(page).getByRole('button', { name: new RegExp(nazov) })).toContainText(obsahuje('2 položky'))
    const z = await sDatabazou(async (db) => {
      const [x] = await db.select().from(zostava).where(eq(zostava.nazov, nazov))
      return db.select({ pravidlo: zostavaPolozka.pravidlo, mnozstvo: zostavaPolozka.mnozstvo }).from(zostavaPolozka).where(eq(zostavaPolozka.zostavaId, x!.id)).orderBy(zostavaPolozka.poradie)
    })
    expect(z).toEqual([
      { pravidlo: 'pevne', mnozstvo: '24.000' },
      { pravidlo: 'pevne', mnozstvo: '1.000' },
    ])
  })
})

test.describe('Čitateľ', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('zostavy nevidí – pás, panel ani „Uložiť výber ako zostavu“', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/modul/stavba-praca')
    await expect(konfigurator(page)).toBeVisible()
    await expect(pas(page)).toHaveCount(0)
    await expect(page.locator('[data-rz="ulozit-ako-zostavu"]')).toHaveCount(0)
  })
})
