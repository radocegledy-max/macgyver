import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { and, eq, inArray, like } from 'drizzle-orm'
import type { Page } from '@playwright/test'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { katalogPolozka } from '../lib/db/schema/katalog.ts'
import { zostava, zostavaPolozka } from '../lib/db/schema/zostavy.ts'
import { eur } from '../lib/kalkulacia/format.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { zostavHlavicku, zostavPonuku } from '../lib/klient/zostav.ts'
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
 * a jedno Späť, „už v ponuke“, „Uložiť výber ako zostavu“; Čitateľ zostavy nevidí; klient (náhľad, PDF) nič interné.
 * Testovacie zostavy a zákazky test po sebe zmaže priamo v databáze.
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

/** Zmaže testovacie zostavy (podľa predpony názvu) – aj tie, ktoré test založil cez UI. */
async function zmazTestovacieZostavy(): Promise<void> {
  await sDatabazou((db) => db.delete(zostava).where(like(zostava.nazov, `${PREDPONA}%`)))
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

    // odobrať položku, zatvoriť bez uloženia sa opýta; Esc zavrie po zahodení
    await polozka('Lišta prechodová').getByRole('button', { name: 'Odobrať Lišta prechodová zo zostavy' }).click()
    await expect(p.getByRole('heading', { name: 'Položky (2)' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(p.getByRole('alertdialog')).toContainText('Zmeny zostavy nie sú uložené.')
    await p.getByRole('alertdialog').getByRole('button', { name: 'Zahodiť zmeny' }).click()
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
    // zmazanie kópie s potvrdením
    await panel(page).getByRole('button', { name: 'Zmazať', exact: true }).click()
    await panel(page).getByRole('alertdialog').getByRole('button', { name: 'Zmazať natrvalo' }).click()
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
