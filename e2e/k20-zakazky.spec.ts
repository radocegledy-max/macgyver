import type { Locator, Page } from '@playwright/test'
import { and, eq, gte, inArray, isNotNull, notInArray, sql } from 'drizzle-orm'
import { novaVerziaDb, poslednaVerzia } from '../lib/data/jadro/zakazky.ts'
import { overTestovaciuDatabazu, vytvorDatabazu, type Databaza } from '../lib/db/klient.ts'
import { auditLog } from '../lib/db/schema/audit.ts'
import { modul, polozka, sekcia } from '../lib/db/schema/rozpocet.ts'
import { eur } from '../lib/kalkulacia/format.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { zapniDlazdicu } from '../lib/konfigurator/dynamicky/akcie.ts'
import { odosliPoslednuVerziu } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { dialogNovejZakazky, jeMobil, nazovZakazky, otvorZakazku, otvorZakazky, prihlasenyAko, upracZakazky, upracZakazkuPodlaNazvu, zakazkaSpolu, zalozZakazku } from './priprava/k4'
import { otvorPonuku, ponuka } from './priprava/k4-ponuka'
import { iba1440, overBezPretecenia, sledujChyby } from './priprava/k4-sprava'
import { nastavVolbyModulu, upracK7, zalozZakazkuSMiestnostami } from './priprava/k7'
import { boxMiestnosti } from './priprava/k7-miestnosti'
import { rozpocetZakazky, zakazkaPodlaNazvu } from './priprava/plan'
import { expect, test } from './priprava/test'

/**
 * Zákazky kola k20, balík B2 (docs/KOLO-K20.md §4 – druhý prechod očami nad dátami firmy):
 * - A1 – pôvodný firemný `ROZPOCET_VZOR.xlsx` sa dá založiť (pevná cena z opravy vzorca na 4 desatinné miesta), súčet
 *   = náhľad; C4 – náhľad importu bez riadku Zisk pri vypnutých interných údajoch; C12 – veta „Prázdna“;
 * - A2 – „S AI sprievodcom“ založí zákazku, aj keď má VZOR v 01 dlaždicu (ako ostrá od 28. 11. 2026); „Zo vzoru“
 *   kopíruje modul aj s voľbami; B1 – odhad sumy sa zmení vypnutím konfigurátora; C1 – ľudská veta pod odhadom;
 * - B3 – „Odoslať klientovi“: veta „uzamknutá ako odoslaná … PDF pošlite klientovi“, dialóg „PDF klientovi pošlete sami.“;
 * - B4 – pás odoslanej verzie v Skladaní a vo Výmerách s „Vytvoriť novú verziu“ (Čitateľ bez tlačidla);
 * - C11 – zoznam zákaziek a hlavička údajov „odoslaná · rozpracovaná v2“;
 * - C4 – porovnanie verzií bez zisku a nákupu, kým nie sú zapnuté interné údaje; čísla konfigurátorov „08“;
 * - C6 – Posledné zmeny: „Zmenené voľby konfigurátora 01 Stavba – práca“, „Pridaná miestnosť · „Kuchyňa““.
 *
 * Zákazky zakladá test v databáze (okrem tých z dialógu a sprievodcu) a po sebe ich uprace; VZOR, ktorý test A2 zmení,
 * vráti do pôvodného stavu. Desk 1 440 (toky), obrazovky aj lap 1 024 a mobil 390.
 */

const ZAKLAD = 'K20 zakazky'
const VZOR = '5a0e1c2d-7f3b-4c1a-9e2d-000000000001'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`)
const obsahuje = (text: string) => new RegExp(vyraz(text))

const ibaDesk = () => test.skip(!iba1440(test.info().project.name), 'funkčný tok nezávisí od šírky okna')

let chyby: string[] = []

test.describe.configure({ mode: 'serial' })

test.beforeEach(async ({ page }) => {
  chyby = sledujChyby(page)
})

test.afterEach(async ({ page }) => {
  await page.waitForLoadState('networkidle').catch(() => {})
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
  await upracK7(ZAKLAD)
})

async function sDatabazou<T>(akcia: (databaza: Databaza) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-k20' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/**
 * Snímka modulu 01 vzoru pred zmenou: id modulu, jeho sekcie a čas – `vratVzor01` potom zmaže generované riadky,
 * nové sekcie a záznamy AuditLogu a vráti modul bez volieb (VZOR je spoločný pre všetky testy).
 */
async function snimkaVzoru01(): Promise<{ modulId: string; sekcie: string[]; od: Date }> {
  return sDatabazou(async (databaza) => {
    const v = await poslednaVerzia(databaza, VZOR)
    if (!v) throw new Error('VZOR nemá verziu.')
    const [m] = await databaza.select({ id: modul.id, definiciaId: modul.definiciaId }).from(modul).where(and(eq(modul.verziaId, v.id), eq(modul.kod, 'stavba-praca')))
    if (!m) throw new Error('VZOR nemá 01.')
    if (m.definiciaId !== null) throw new Error('VZOR 01 už má voľby – predchádzajúci beh ho nevrátil.')
    const s = await databaza.select({ id: sekcia.id }).from(sekcia).where(eq(sekcia.modulId, m.id))
    const [cas] = (await databaza.execute<{ teraz: Date }>(sql`select now() as teraz`)).rows
    return { modulId: m.id, sekcie: s.map((x) => x.id), od: new Date(cas?.teraz ?? Date.now()) }
  })
}

async function vratVzor01(s: { modulId: string; sekcie: string[]; od: Date }): Promise<void> {
  await sDatabazou((databaza) =>
    databaza.transaction(async (tx) => {
      await tx.delete(polozka).where(and(eq(polozka.modulId, s.modulId), isNotNull(polozka.konfigKluc)))
      if (s.sekcie.length > 0) await tx.delete(sekcia).where(and(eq(sekcia.modulId, s.modulId), notInArray(sekcia.id, s.sekcie)))
      await tx.update(modul).set({ definiciaId: null, volby: null }).where(eq(modul.id, s.modulId))
      await tx.delete(auditLog).where(and(eq(auditLog.zakazkaId, VZOR), gte(auditLog.kedy, s.od)))
    }),
  )
}

/** Nová (rozpracovaná) verzia zákazky ako „Vytvoriť novú verziu“ – kópia poslednej. */
async function novaVerzia(zakazkaId: string): Promise<void> {
  await sDatabazou((databaza) => databaza.transaction((tx) => novaVerziaDb(tx, zakazkaId, null).then(() => undefined)))
}

/** Zmení nákup prvej nacenenej položky konfigurátora v poslednej verzii (interný údaj v porovnaní verzií). */
async function zmenNakup(zakazkaId: string, kod: string): Promise<void> {
  await sDatabazou(async (databaza) => {
    const v = await poslednaVerzia(databaza, zakazkaId)
    const [m] = await databaza.select({ id: modul.id }).from(modul).where(and(eq(modul.verziaId, v!.id), eq(modul.kod, kod)))
    const [p] = await databaza.select({ id: polozka.id }).from(polozka).where(and(eq(polozka.modulId, m!.id), isNotNull(polozka.nakupMj))).orderBy(polozka.poradie).limit(1)
    await databaza.update(polozka).set({ nakupMj: sql`${polozka.nakupMj} + 1` }).where(inArray(polozka.id, [p!.id]))
  })
}

async function zapniInterneUdaje(page: Page, zapnute: boolean): Promise<void> {
  await page.evaluate((z) => window.localStorage.setItem('macguyver.interne-udaje', z ? '1' : '0'), zapnute)
}

/** Súčet zákazky bez DPH z enginu nad uloženými dátami („65 651,15 €“). */
async function sumaZakazky(nazov: string): Promise<string> {
  const z = await zakazkaPodlaNazvu(nazov)
  if (!z) throw new Error(`Zákazka „${nazov}“ nevznikla.`)
  return eur(vypocitajZakazku(await rozpocetZakazky(z.zakazkaId)).dph.zaklad)
}

const plan = (page: Page) => page.locator('[data-rz="plan"]')
const odhad = (page: Page) => plan(page).locator('[data-rz="odhad-sumy"]')
const stredOdhadu = async (page: Page) => ((await odhad(page).innerText()).split('±')[0] ?? '').trim()
const pasUkladania = (page: Page) => page.locator('[data-rz="ukladanie"]:visible')
const tlacidloNovejVerzie = (koren: Locator) => koren.getByRole('button', { name: 'Vytvoriť novú verziu' })

// ---------------------------------------------------------------------------------------------------------------
// A1, C4 (náhľad importu), C12
// ---------------------------------------------------------------------------------------------------------------

test('A1 + C4 + C12: pôvodný ROZPOCET_VZOR.xlsx sa založí so súčtom z náhľadu; náhľad bez zisku; veta „Prázdna“', async ({ page }, testInfo) => {
  ibaDesk()
  test.setTimeout(150_000)
  const nazov = nazovZakazky(`${ZAKLAD} A1`, testInfo)
  try {
    await otvorZakazky(page)
    await pockajNaHydrataciu(page)
    await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
    const d = dialogNovejZakazky(page)
    await d.getByRole('button', { name: 'Iný spôsob založenia' }).click()
    const sposob = d.getByRole('group', { name: 'Spôsob založenia' })
    await sposob.getByRole('button', { name: 'Prázdna' }).click()
    await expect(d).toContainText('Konfigurátory s krokmi, prirážkami a textami zo Správy, zatiaľ prázdne – poskladáte ich dlaždicami.')
    await sposob.getByRole('button', { name: 'Z Excelu' }).click()
    await d.getByLabel('Názov zákazky').fill(nazov)
    await d.getByLabel('Súbor Excelu').setInputFiles('docs/zdroj/ROZPOCET_VZOR.xlsx')
    await d.getByRole('button', { name: 'Skontrolovať súbor' }).click()
    const nahlad = d.locator('[data-rz="nahlad-importu"]')
    await expect(nahlad).toContainText(/365\spoložiek · 18\shárkov/, { timeout: 30_000 })
    await expect(nahlad).toContainText(obsahuje('Spolu bez DPH65 651,15 €'))
    // zisk je interný údaj – bez „Zobraziť náklad a zisk“ ho náhľad neukáže (kolo k20 C4)
    await expect(nahlad.locator('dl')).not.toContainText('Zisk')
    await expect(nahlad).toContainText(obsahuje('pevnou cenou 30,80 €/MJ'))
    await d.getByRole('button', { name: 'Založiť zákazku z Excelu' }).click()
    await expect(page).toHaveURL(/\/$/, { timeout: 30_000 })
    await expect(zakazkaSpolu(page)).toContainText(obsahuje('65 651,15 €'))
    expect(await sumaZakazky(nazov)).toBe(eur('65651.15'))
  } finally {
    await upracZakazkuPodlaNazvu(nazov)
  }
})

test('C4: náhľad importu so zapnutými internými údajmi ukáže zisk', async ({ page }) => {
  ibaDesk()
  await otvorZakazky(page)
  await zapniInterneUdaje(page, true)
  try {
    await page.reload()
    await pockajNaHydrataciu(page)
    await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
    const d = dialogNovejZakazky(page)
    await d.getByRole('button', { name: 'Iný spôsob založenia' }).click()
    await d.getByRole('group', { name: 'Spôsob založenia' }).getByRole('button', { name: 'Z Excelu' }).click()
    await d.getByLabel('Súbor Excelu').setInputFiles('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx')
    await d.getByRole('button', { name: 'Skontrolovať súbor' }).click()
    await expect(d.locator('[data-rz="nahlad-importu"] dl')).toContainText(obsahuje('Zisk10 659,20 €'), { timeout: 30_000 })
  } finally {
    await zapniInterneUdaje(page, false)
  }
})

// ---------------------------------------------------------------------------------------------------------------
// A2, B1, C1
// ---------------------------------------------------------------------------------------------------------------

test('A2 + B1 + C1: VZOR s dlaždicou v 01 – sprievodca založí zákazku; odhad podľa zapnutých; Zo vzoru kopíruje voľby', async ({ page }, testInfo) => {
  ibaDesk()
  test.setTimeout(180_000)
  const nazov = nazovZakazky(`${ZAKLAD} A2`, testInfo)
  const snimka = await snimkaVzoru01()
  try {
    // VZOR ako v ostrej od 28. 11. 2026: v 01 dlaždica Bezpečnostné vchodové dvere (3 riadky z volieb)
    await nastavVolbyModulu(VZOR, 'stavba-praca', (konfig, k) =>
      zapniDlazdicu({ definicia: k.definicia, miestnosti: k.rozpocet.miestnosti, vypocet: k.rozpocet.vypocetMiestnosti, noveId: k.noveId }, konfig, 'bezpDvere').konfig,
    )
    const vzor01 = (await rozpocetZakazky(VZOR)).moduly.find((m) => m.kod === 'stavba-praca')
    expect(vzor01?.polozky.filter((p) => p.konfigKluc !== null).length).toBeGreaterThan(0)

    await otvorStranku(page, '/novy')
    await expect(page.getByRole('heading', { level: 1, name: 'Čo sa bude rekonštruovať?' })).toBeVisible()
    for (const [kluc, hodnota] of [['typ', 'byt'], ['rozsah', 'kompletná rekonštrukcia'], ['plocha', '68'], ['standard', 'stredný']] as const) {
      await page.locator(`[data-w="${kluc}"]`).fill(hodnota)
    }
    await page.getByRole('button', { name: 'Navrhnúť plán', exact: true }).click()
    await expect(plan(page)).toBeVisible({ timeout: 30_000 })

    // C1: ľudská veta pod odhadom
    const box = page.locator('#rz-w-odhad')
    await expect(box).toContainText('Súčet úvodných položiek pri odhadnutých výmerách. Rozptyl: ak budú výmery o 10 % menšie alebo o 15 % väčšie')
    await expect(box).not.toContainText(/engine|prepočtu/)

    // B1: vypnutie konfigurátora odhad zníži, zapnutie ho vráti
    const sVsetkymi = await stredOdhadu(page)
    const stavba = plan(page).getByRole('checkbox', { name: /^0?1\s*Stavba – práca$/ })
    await stavba.uncheck()
    await expect(odhad(page)).not.toContainText(sVsetkymi)
    const bez01 = await stredOdhadu(page)
    expect(Number(bez01.replace(/[^\d,]/g, '').replace(',', '.'))).toBeLessThan(Number(sVsetkymi.replace(/[^\d,]/g, '').replace(',', '.')))
    await stavba.check()
    await expect(odhad(page)).toContainText(sVsetkymi)

    // A2: s 01 sa zákazka založí (riadky z volieb vzoru sa nekopírujú) a súčet = odhad
    await plan(page).getByLabel('Názov zákazky').fill(nazov)
    await plan(page).getByRole('button', { name: 'Založiť zákazku' }).click()
    await expect(page).toHaveURL(/\/$/, { timeout: 20_000 })
    await expect(page.locator('[data-rz="hlaska-planu"]')).toContainText('Zákazka je založená podľa plánu.')
    expect(await sumaZakazky(nazov)).toBe(sVsetkymi)
    const z = await zakazkaPodlaNazvu(nazov)
    const nova01 = (await rozpocetZakazky(z!.zakazkaId)).moduly.find((m) => m.kod === 'stavba-praca')
    expect(nova01?.polozky.length).toBeGreaterThan(0)
    expect(nova01?.polozky.every((p) => p.konfigKluc === null)).toBe(true)

    // „Zo vzoru“ sa nemení: kópia celého modulu aj s voľbami a riadkami z nich
    const kopia = await zalozZakazku(nazovZakazky(`${ZAKLAD} A2 zo vzoru`, testInfo), { vzor: true })
    const kopia01 = (await rozpocetZakazky(kopia)).moduly.find((m) => m.kod === 'stavba-praca')
    expect(Object.keys(kopia01?.konfig?.dlazdice ?? {})).toEqual(['bezpDvere'])
    expect(kopia01?.polozky.filter((p) => p.konfigKluc !== null).map((p) => p.predmet)).toEqual(vzor01?.polozky.filter((p) => p.konfigKluc !== null).map((p) => p.predmet))
  } finally {
    await vratVzor01(snimka)
    await upracZakazkuPodlaNazvu(nazov)
  }
  expect((await rozpocetZakazky(VZOR)).moduly.find((m) => m.kod === 'stavba-praca')?.konfig).toBeNull()
})

// ---------------------------------------------------------------------------------------------------------------
// B3, B4, C11
// ---------------------------------------------------------------------------------------------------------------

test('B3 + B4 + C11: odoslanie uzamkne s pravdivou vetou; pás v Skladaní a Výmerách vytvorí novú verziu; „odoslaná · rozpracovaná v2“', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const nazov = nazovZakazky(`${ZAKLAD} B4`, testInfo)
  const id = await zalozZakazku(nazov, { vzor: true })
  await otvorPonuku(page, id)
  const p = ponuka(page)

  // B3: dialóg aj veta po odoslaní povedia, že aplikácia nič neposiela
  await p.ciny.getByRole('button', { name: 'Odoslať klientovi' }).click()
  const potvrdenie = page.getByRole('alertdialog')
  await expect(potvrdenie).toHaveAccessibleDescription(/^PDF klientovi pošlete sami\. Uzamknutie sa nedá vrátiť\./)
  await potvrdenie.getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
  await expect(p.stavVerzie).toContainText(/^Verzia 1 je uzamknutá ako odoslaná \(\d+\. \d+\. \d{4}\)\. PDF pošlite klientovi – stiahnete ho tlačidlom Stiahnuť ponuku \(PDF\)\./)
  await expect(p.ciny.getByRole('link', { name: 'Stiahnuť ponuku (PDF)' })).toBeVisible()
  await expect(p.stavVerzie).not.toContainText('odoslaná klientovi')
  await overBezPretecenia(page)

  // B4: pás v Skladaní s tlačidlom (ten istý čin ako Ponuka)
  await otvorZakazku(page, id, 3)
  const pas = pasUkladania(page)
  await expect(pas).toContainText('Táto verzia rozpočtu je odoslaná a je iba na čítanie. Zmeny urobte v novej verzii.')
  await expect(tlacidloNovejVerzie(pas)).toBeVisible()
  await overBezPretecenia(page)

  // vo Výmerách veta s tlačidlom; klik vytvorí verziu 2 – veta zmizne, focus na nadpise
  await otvorZakazku(page, id, 2)
  await expect(page.locator('[data-rz="iba-na-citanie"]')).toHaveText('Táto verzia je odoslaná (uzamknutá), preto sa výmery nedajú meniť. Zmeny urobte v novej verzii.')
  const vymery = page.locator('[data-rz="vymery"]')
  await overBezPretecenia(page)
  await tlacidloNovejVerzie(vymery).click()
  await expect(page.getByRole('status').getByText('Vytvorená verzia 2 (kópia poslednej) – je otvorená na úpravy.')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('[data-rz="iba-na-citanie"]')).toHaveCount(0)
  await expect(vymery).toHaveAttribute('data-rezim', 'uprava')
  await expect(page.locator('main h1')).toBeFocused()
  expect((await rozpocetZakazky(id)).moduly.length).toBe(18)

  // C11: zákazka ostáva „odoslaná“, ale vidno, že sa pracuje na verzii 2
  await otvorZakazky(page)
  const riadok = page.locator(`tr[data-zakazka="${id}"]`)
  await expect(riadok.locator('[data-rz="stav-zakazky"]:visible')).toHaveText('odoslaná')
  await expect(riadok.locator('[data-rz="rozpracovana-verzia"]:visible')).toHaveText(obsahuje('· rozpracovaná v2'))
  await overBezPretecenia(page)
  await otvorStranku(page, `/zakazky/${id}`)
  await expect(page.locator('[data-rz="stav-zakazky-text"]')).toHaveText(obsahuje(' · odoslaná · rozpracovaná v2'))

  // Skladanie: odoslaná verzia 2 → klik v páse → verzia 3, pás zmizne
  await odosliPoslednuVerziu(id)
  await otvorZakazku(page, id, 3)
  await tlacidloNovejVerzie(pasUkladania(page)).click()
  await expect(pasUkladania(page).getByText('Vytvorená verzia 3 (kópia poslednej) – je otvorená na úpravy.')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('[data-rz="ukladanie"][data-stav="zamknute"]')).toHaveCount(0)
  await expect(tlacidloNovejVerzie(page.locator('main'))).toHaveCount(0)
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('B4: pás odoslanej verzie v Skladaní aj vo Výmerách bez tlačidla', async ({ page }, testInfo) => {
    const id = await zalozZakazku(nazovZakazky(`${ZAKLAD} B4 citatel`, testInfo), { vzor: true })
    await odosliPoslednuVerziu(id)
    await otvorZakazku(page, id, 3)
    // kolo k21 C5: Čitateľa veta neposiela vytvoriť novú verziu
    await expect(pasUkladania(page)).toHaveText('Táto verzia je odoslaná. Máte prístup iba na čítanie.')
    await expect(tlacidloNovejVerzie(page.locator('main'))).toHaveCount(0)
    await otvorZakazku(page, id, 2)
    await expect(page.locator('[data-rz="iba-na-citanie"]')).toBeVisible()
    await expect(tlacidloNovejVerzie(page.locator('main'))).toHaveCount(0)
  })
})

// ---------------------------------------------------------------------------------------------------------------
// C4 (porovnanie verzií), C6
// ---------------------------------------------------------------------------------------------------------------

test('C4: porovnanie verzií bez zisku a nákupu pri vypnutých interných údajoch; čísla konfigurátorov na dve miesta', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(`${ZAKLAD} C4`, testInfo), { vzor: true })
  await odosliPoslednuVerziu(id)
  await novaVerzia(id)
  await zmenNakup(id, 'kovovyroba')

  const porovnaj = async () => {
    await otvorStranku(page, `/zakazky/${id}`)
    await page.getByRole('button', { name: 'Porovnať verzie' }).click()
    await page.getByRole('group', { name: 'Porovnanie verzií' }).getByRole('button', { name: 'Porovnať' }).click()
    const p = page.locator('[data-rz="porovnanie"]')
    await expect(p).toContainText('Verzia 1 → Verzia 2')
    return p
  }
  let p = await porovnaj()
  await expect(p).toContainText('Kovovýroba')
  await expect(p).toContainText('08 Kovovýroba')
  await expect(p).not.toContainText(/Zisk|Nákup \/ MJ/)
  if (!jeMobil(page)) await expect(p.getByText('08', { exact: true })).toBeVisible()
  await overBezPretecenia(page)

  await zapniInterneUdaje(page, true)
  try {
    p = await porovnaj()
    await expect(p).toContainText('Zisk')
    await expect(p).toContainText('Nákup / MJ')
  } finally {
    await zapniInterneUdaje(page, false)
  }
})

test('C6: Posledné zmeny pomenujú voľby konfigurátora a pridanú miestnosť', async ({ page }, testInfo) => {
  ibaDesk()
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} C6`, testInfo))
  await nastavVolbyModulu(id, 'stavba-praca', 'kompletna')
  await otvorZakazku(page, id, 2)
  const box = boxMiestnosti(page)
  await box.getByRole('button', { name: 'Pridať miestnosť', exact: true }).click()
  await box.getByRole('group', { name: 'Pridať miestnosť' }).getByRole('button', { name: 'Vlastný názov' }).click()
  await page.keyboard.type('Šatník')
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-rz="ukladanie-ramu"]')).toHaveAttribute('data-stav', 'ulozene', { timeout: 20_000 })

  await otvorStranku(page, `/zakazky/${id}`)
  const zmeny = page.locator('[data-rz="posledne-zmeny"]')
  await zmeny.getByRole('button', { name: /^Posledné zmeny \(\d+\)$/ }).click()
  await expect(zmeny).toContainText('Zmenené voľby konfigurátora 01 Stavba – práca')
  await expect(zmeny).toContainText('Pridaná miestnosť')
  await expect(zmeny).toContainText(/Upravená miestnosť · „Šatník“|Pridaná miestnosť · „Šatník“/)
  await expect(zmeny).not.toContainText('Zmena zákazky')
})
