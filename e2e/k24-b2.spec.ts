import type { Page } from '@playwright/test'
import { eq, sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { konfiguratorDefinicia, nastavenieModulu } from '../lib/db/schema/index.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/index.ts'
import type { DefiniciaKonfiguratora } from '../lib/kalkulacia/konfigurator/typy.ts'
import { rozdielOznamu, rozdielPonuky } from '../lib/pohlady/vyber.ts'
import { otvorStranku } from './priprava/hydratacia'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, upracZakazky, zalozZakazku } from './priprava/k4'
import { akcieKonfiguratora, otvorPonuku, ponuka, vysledokZakazky } from './priprava/k4-ponuka'
import { bezPretecenia, oznamVypnutia } from './priprava/k4-kroky12'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami, type MiestnostE2e } from './priprava/k7'
import { hlavickaDlazdice, lista, otazkaKroku, otvorDynamicky } from './priprava/k7-skladanie'
import { aktivnaDefinicia, obnovDefiniciu, zalohaDefinicie } from './priprava/k7-sprava'
import { KOD_09, stavModulu } from './priprava/k17-agent'
import { rozpocetZakazky } from './priprava/plan'
import { expect, test } from './priprava/test'

/**
 * Kolo k24, balík B2 – Skladanie a štarty (docs/KOLO-K24.md §1 R3, R6, R8, §4):
 * - a-A1 – dom s Kúpeľňou, WC, Kúpeľňou 2 a WC 2: karta štartu 03 aj 09 ich menuje, oznam po štarte „… nedostali nič“
 *   s „Pridať to isté aj do miestností Kúpeľňa 2 a WC 2“ (jedna zmena s Vrátiť), Kontrola pred odoslaním tichý bod
 *   s tým istým činom;
 * - a-B1 – vypnutie a zapnutie konfigurátora povie, čo urobilo, s rozdielom ponuky (krok 1 aj Ponuka; 390 – oznam
 *   vidno);
 * - a-B2 – dlaždica, ktorej položka už je medzi pôvodnými (VZOR, 02 Zrkadlo) – oznam „… teraz je v ponuke dvakrát“,
 *   Kontrola oddelí nové bez ceny od pôvodných;
 * - a-B3 – druh vlastnej miestnosti vo Výmerách → štart „Do každej izby“ ju zoberie;
 * - a-B4 – 14 miestností pri 390: pás v jednom riadku, prvá dlaždica nad spodnou lištou; 1 440 a 1 024 bez zmeny;
 * - a-B7 – „zmeň penetráciu na hĺbkovú“ v 02 povie, v ktorej dlaždici je, nie „PUR pena“;
 * - b-B3 – nová podoba v Správe: prázdny konfigurátor ju má (a uloží), plný nie; „Začať odznova“ na ňu prejde, Vrátiť
 *   vráti aj pôvodnú.
 * Zákazky zakladá test priamo v databáze a po sebe ich uprace. Desk 1 440 a mobil 390 (a-B4 aj lap 1 024).
 */

const ZAKLAD = 'K24 B2'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`))
const SNIMKY = 'podklady/k24/b2/snimky'
const KOD_03 = 'zdravotechnika'
const KOD_17 = 'klimatizacie'

test.describe.configure({ mode: 'serial' })

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
})

const iba1440a390 = () => test.skip(test.info().project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok nezávisí od šírky okna')
const jeMobil = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768

/** Miestnosť ako zo šablóny ukážky s iným názvom (Kúpeľňa 2 – rovnaké značky ako Kúpeľňa). */
const ako = (sablona: string, nazov: string): MiestnostE2e => ({ ...(MIESTNOSTI_UKAZKY.find((m) => m.nazov === sablona) as MiestnostE2e), nazov })
const vlastna = (nazov: string): MiestnostE2e => ({ nazov, dlzka: '2', sirka: '1.6', vyska: null, dvere: 1, okna: 0, znacky: [] })
/** dom: 7 miestností ukážky + Kúpeľňa 2 (m8) a WC 2 (m9) */
const DOM: MiestnostE2e[] = [...MIESTNOSTI_UKAZKY, ako('Kúpeľňa', 'Kúpeľňa 2'), ako('WC', 'WC 2')]

const karta = (page: Page, id: string) => page.locator(`[data-rz="rychly-start"][data-start="${id}"]`)
const panel = (page: Page) => page.getByRole('dialog', { name: 'Agent' })

async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-k24-b2' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/** Nová podoba (revízia) aktívnej definície – ako uloženie v Správe, keď starú používa zákazka; vráti jej id. */
async function novaPodoba(kod: string, zmena: (d: DefiniciaKonfiguratora) => DefiniciaKonfiguratora): Promise<string> {
  const aktivna = await aktivnaDefinicia(kod)
  return sDatabazou(async (db) => {
    const [m] = await db.select({ m: sql<number>`coalesce(max(${konfiguratorDefinicia.revizia}), 0)::int` }).from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.modulKod, kod))
    const [nova] = await db
      .insert(konfiguratorDefinicia)
      .values({ modulKod: kod, revizia: (m?.m ?? 0) + 1, format: 1, dokument: zmena(aktivna.definicia) as unknown as Record<string, unknown> })
      .returning({ id: konfiguratorDefinicia.id })
    await db.update(nastavenieModulu).set({ definiciaId: nova!.id }).where(eq(nastavenieModulu.modulKod, kod))
    return nova!.id
  })
}

async function otvorPanel(page: Page): Promise<void> {
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  await expect(panel(page)).toBeVisible()
}

// ---------------------------------------------------------------------------------------------------------------
// a-A1
// ---------------------------------------------------------------------------------------------------------------

test('a-A1: dve kúpeľne – karta 03 aj 09 ich menuje, oznam s „Pridať to isté aj do …“ a Vrátiť, Kontrola s tým istým činom', async ({ page }, testInfo) => {
  iba1440a390()
  test.setTimeout(180_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} a-A1`, testInfo), DOM, [KOD_03, KOD_09])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_03)

  // karta štartu (budúci čas) – pravidlo „prvá miestnosť kritéria“ ostáva
  const VETA = 'štart dáva veci iba do prvej miestnosti rovnakého druhu'
  await expect(karta(page, 'kompletna').locator('[data-rz="start-nepridane"]')).toHaveText(obsahuje(`Kúpeľňa 2 a WC 2 nedostanú nič – ${VETA}`))
  await expect(karta(page, 'kupelna').locator('[data-rz="start-nepridane"]')).toHaveText(obsahuje(`Kúpeľňa 2 a WC 2 nedostanú nič – ${VETA}`))
  await karta(page, 'kompletna').click()
  await expect(lista(page).oznam).toContainText(obsahuje(`Nastavené: Kompletná zdravotechnika bytu. Kúpeľňa 2 a WC 2 nedostali nič – ${VETA}.`))
  const pridat = lista(page).oznam.getByRole('button', { name: 'Pridať to isté aj do miestností Kúpeľňa 2 a WC 2' })
  await expect(pridat).toBeVisible()
  await expect(pridat).toBeInViewport()
  await page.screenshot({ path: `${SNIMKY}/e2e-a-A1-oznam-${testInfo.project.name}.png` })
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_03)).konfig?.dlazdice.umyvadlo?.vyskyty[0]?.rozmiestnenie?.miestnosti).toEqual({ m5: '1' })

  // jedna zmena: tie isté výskyty a kusy do Kúpeľne 2 (m8) a WC 2 (m9); veta ich menuje
  await pridat.click()
  await expect(lista(page).oznam).toContainText(obsahuje('Pridané aj do miestností Kúpeľňa 2 a WC 2: WC závesné, Umývadlo, Sprchový kút a ďalšie 2'))
  await cakajNaUlozenie(page)
  const po = (await stavModulu(id, KOD_03)).konfig
  expect(po?.dlazdice.umyvadlo?.vyskyty[0]?.rozmiestnenie?.miestnosti).toEqual({ m5: '1', m8: '1' })
  expect(po?.dlazdice.wc?.vyskyty[0]?.rozmiestnenie?.miestnosti).toEqual({ m6: '1', m9: '1' })
  // Vrátiť = krok späť
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_03)).konfig?.dlazdice.umyvadlo?.vyskyty[0]?.rozmiestnenie?.miestnosti).toEqual({ m5: '1' })
  await bezPretecenia(page)

  // 09 „Kúpeľňa so sprchou“ – ten istý tvar definície, tá istá veta
  await otvorDynamicky(page, undefined, KOD_09)
  await expect(karta(page, 'sprcha').locator('[data-rz="start-nepridane"]')).toContainText(obsahuje('Kúpeľňa 2 a WC 2 nedostanú'))

  // Kontrola pred odoslaním: tichý bod s činom (nebrzdí „Ponuka je pripravená“), Vrátiť ho vráti
  await otvorPonuku(page, id)
  // po doplnení k25 má 03 aj bod „príklad“ nových položiek (typ 22) – bod dvoch kúpeľní podľa textu
  const bod = ponuka(page).kontrola.locator('[data-nalez="zdravotechnika"]').filter({ hasText: 'Kúpeľňa 2' })
  await expect(bod).toContainText(obsahuje('Zdravotechnika: Kúpeľňa 2 a WC 2 nemajú to, čo Kúpeľňa a WC: WC závesné, Umývadlo, Sprchový kút a ďalšie 2.'))
  await bod.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${SNIMKY}/e2e-a-A1-kontrola-${testInfo.project.name}.png` })
  await bod.getByRole('button', { name: 'Pridať to isté aj do miestností Kúpeľňa 2 a WC 2' }).click()
  const hlasenie = page.locator('[data-rz="hlasenie-ponuky"]')
  await expect(hlasenie).toContainText(obsahuje('Zdravotechnika: Pridané aj do miestností Kúpeľňa 2 a WC 2'))
  await expect(bod).toHaveCount(0)
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_03)).konfig?.dlazdice.wc?.vyskyty[0]?.rozmiestnenie?.miestnosti).toEqual({ m6: '1', m9: '1' })
  await hlasenie.getByRole('button', { name: 'Vrátiť' }).click()
  await expect(bod).toHaveCount(1)
  await cakajNaUlozenie(page)
  await bezPretecenia(page)
})

// ---------------------------------------------------------------------------------------------------------------
// a-B1
// ---------------------------------------------------------------------------------------------------------------

test('a-B1: vypnutie a zapnutie 01 povie, čo urobilo, s rozdielom ponuky – krok 1 aj Ponuka; pri 390 oznam vidno', async ({ page }, testInfo) => {
  iba1440a390()
  test.setTimeout(120_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} a-B1`, testInfo), MIESTNOSTI_UKAZKY, ['stavba-praca', 'okna'])
  await nastavVolbyModulu(id, 'stavba-praca', 'kompletna')
  const { rozpocet } = await vysledokZakazky(id)
  const zap = vypocitajZakazku(rozpocet)
  const vyp = vypocitajZakazku({ ...rozpocet, moduly: rozpocet.moduly.map((m) => (m.kod === 'stavba-praca' ? { ...m, zapnuty: false } : m)) })
  const minus = rozdielOznamu(rozdielPonuky(zap, vyp))
  const plus = rozdielOznamu(rozdielPonuky(vyp, zap))

  await otvorZakazku(page, id)
  const p01 = page.locator('[data-rz="vyber-konfiguratorov"] [data-kod="stavba-praca"]')
  const o = oznamVypnutia(page)
  await p01.click()
  await expect(p01).toHaveAttribute('aria-pressed', 'false')
  await expect(o.text).toHaveText(obsahuje(`Konfigurátor Stavba – práca nepôjde do ponuky ani PDF (${minus}) · položky ostávajú uložené`))
  await expect(o.oznam).toBeInViewport()
  await page.screenshot({ path: `${SNIMKY}/e2e-a-B1-krok1-${testInfo.project.name}.png` })
  await p01.click()
  await expect(p01).toHaveAttribute('aria-pressed', 'true')
  await expect(o.text).toHaveText(obsahuje(`Konfigurátor Stavba – práca je znova v ponuke (${plus})`))
  await expect(o.oznam).toBeInViewport()
  // Vrátiť zapnutia ho znova vypne
  await o.vratit.click()
  await expect(p01).toHaveAttribute('aria-pressed', 'false')
  await expect(o.oznam).toHaveText('')
  await p01.click()
  await cakajNaUlozenie(page)
  await bezPretecenia(page)

  // Ponuka → ⋯ → Vypnúť: tie isté slová, oznam pri spodku okna s Vrátiť
  await otvorPonuku(page, id)
  await (await akcieKonfiguratora(page, 'Stavba – práca')).getByRole('menuitem', { name: 'Vypnúť' }).click()
  const oznam = page.getByRole('status').filter({ hasText: 'Konfigurátor Stavba – práca nepôjde do ponuky ani PDF' })
  await expect(oznam).toHaveText(obsahuje(`Konfigurátor Stavba – práca nepôjde do ponuky ani PDF (${minus}) · položky ostávajú uložené`))
  await expect(oznam).toBeInViewport()
  await page.screenshot({ path: `${SNIMKY}/e2e-a-B1-ponuka-${testInfo.project.name}.png` })
  await cakajNaUlozenie(page)
  await ponuka(page).vypnute.getByRole('button', { name: 'Vypnuté konfigurátory (1)' }).click()
  await ponuka(page).vypnute.getByRole('button', { name: 'Zapnúť Stavba – práca' }).click()
  const zapnute = page.getByRole('status').filter({ hasText: 'Konfigurátor Stavba – práca je znova v ponuke' })
  await expect(zapnute).toHaveText(obsahuje(`Konfigurátor Stavba – práca je znova v ponuke (${plus})`))
  await expect(zapnute).toBeInViewport()
  // Vrátiť = krok späť (znova vypnutý)
  await zapnute.getByRole('button', { name: 'Vrátiť' }).click()
  await expect(ponuka(page).vypnute).toBeVisible()
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'stavba-praca')?.zapnuty).toBe(false)
  await bezPretecenia(page)
})

// ---------------------------------------------------------------------------------------------------------------
// a-B2
// ---------------------------------------------------------------------------------------------------------------

test('a-B2: VZOR 02 – Zrkadlo už je medzi pôvodnými („teraz je v ponuke dvakrát“ · Vrátiť); Kontrola oddelí nové bez ceny', async ({ page }, testInfo) => {
  iba1440a390()
  test.setTimeout(120_000)
  const id = await zalozZakazku(nazovZakazky(`${ZAKLAD} a-B2`, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 6, 'stavba-material')
  await hlavickaDlazdice(page, 'zrkadlo').click()
  await expect(lista(page).oznam).toContainText(obsahuje('Zrkadlo Float s opracovaním už je medzi pôvodnými položkami (4,02 m²) – teraz je v ponuke dvakrát'))
  await expect(lista(page).vratit).toBeVisible()
  await page.screenshot({ path: `${SNIMKY}/e2e-a-B2-oznam-${testInfo.project.name}.png` })
  await cakajNaUlozenie(page)

  await otvorPonuku(page, id)
  await expect(ponuka(page).kontrola.locator('[data-nalez="stavba-material"]')).toContainText(obsahuje('1 nová bez ceny – Zrkadlo Float s opracovaním ·'))
  await expect(ponuka(page).kontrola.locator('[data-nalez="stavba-material"]')).toContainText(/pôvodn(á|é|ých) bez ceny/)
})

// ---------------------------------------------------------------------------------------------------------------
// a-B3
// ---------------------------------------------------------------------------------------------------------------

test('a-B3: druh vlastnej miestnosti vo Výmerách – nič predoznačené, zmena s Vrátiť; štart „Do každej izby“ ju potom zoberie', async ({ page }, testInfo) => {
  iba1440a390()
  test.setTimeout(120_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} a-B3`, testInfo), [...MIESTNOSTI_UKAZKY, vlastna('Šatník')], [KOD_17])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_17)
  await expect(karta(page, 'izby').locator('[data-rz="start-nepridane"]')).toHaveText(obsahuje('Šatník nemá druh – štart ju vynecháva. Druh nastavíte vo Výmerách'))

  await otvorStranku(page, '/vymery')
  const druh = page.locator('[data-miestnost="m8"] [data-rz="druh-miestnosti"]')
  await expect(druh).toContainText('Ako s ňou majú počítať štarty?')
  await expect(druh.locator('[data-zvolena]')).toHaveCount(0)
  // zo šablón – Chodba bez značiek ani Komora nie sú druh, „nijako“ áno
  await expect(druh.locator('label', { hasText: 'nijako' })).toBeVisible()
  await druh.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${SNIMKY}/e2e-a-B3-druh-${testInfo.project.name}.png` })
  // druh izby (šablóna Spálňa, ak má vlastnú sadu značiek, inak „Izba“ pre Spálňu aj Detskú izbu)
  const izba = druh.locator('label').filter({ hasText: /^(Spálňa|Izba)$/ }).first()
  await izba.click()
  await expect(izba).toHaveAttribute('data-zvolena', 'true')
  const oznam = page.locator('[data-rz="spodna-lista"] [data-rz="oznam-listy"]')
  await expect(oznam).toContainText(/Šatník – štarty s ňou počítajú ako: (Spálňa|Izba)/)
  await cakajNaUlozenie(page)
  const znacky = (await rozpocetZakazky(id)).miestnosti.find((m) => m.kod === 'm8')?.znacky
  expect(znacky).toContain('izba')
  await bezPretecenia(page)

  // štart ju teraz zoberie – veta zmizla, klimatizácia je aj v Šatníku
  await otvorDynamicky(page, undefined, KOD_17)
  await expect(karta(page, 'izby').locator('[data-rz="start-nepridane"]')).toHaveCount(0)
  await karta(page, 'izby').click()
  await cakajNaUlozenie(page)
  const k = (await stavModulu(id, KOD_17)).konfig
  expect(Object.values(k?.dlazdice ?? {}).some((s) => s.vyskyty.some((v) => v.rozmiestnenie?.miestnosti.m8 !== undefined))).toBe(true)
})

// ---------------------------------------------------------------------------------------------------------------
// a-B4
// ---------------------------------------------------------------------------------------------------------------

test('a-B4: dom so 14 miestnosťami – pod 768 px pás v jednom riadku a prvá dlaždica nad spodnou lištou; 1 440 a 1 024 bez zmeny', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const dom14 = [...DOM, ako('Spálňa', 'Spálňa 2'), ako('Detská izba', 'Detská izba 2'), vlastna('Technická miestnosť'), vlastna('Schodisko'), vlastna('Šatník')]
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} a-B4`, testInfo), dom14, ['podlaha'])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'podlaha')
  const pas = page.locator('[data-rz="pas-miestnosti"]')
  const riadok = pas.locator('[data-rz="miestnosti-riadok"]')
  const upravit = pas.getByRole('button', { name: 'Upraviť miestnosti' })
  if (jeMobil(page)) {
    await expect(riadok).toBeVisible()
    await expect(riadok).toHaveText(/^14\smiestností · [\d\s,]+m²$/)
    await expect(upravit).toHaveText('Upraviť miestnosti')
    await expect(upravit).toBeVisible()
    await expect(pas.locator('[data-rz="suhrn-miestnosti"]')).toBeHidden()
    // prvá dlaždica kroku (v 05 karta podlahy)
    const dlazdica = await page.locator('[data-rz="dlazdica"], [data-rz="karta"]').first().boundingBox()
    const spodna = await page.locator('[data-rz="spodna-lista"]').boundingBox()
    expect(dlazdica && spodna && dlazdica.y < spodna.y).toBe(true)
    await page.screenshot({ path: `${SNIMKY}/e2e-a-B4-390.png` })
    // Upraviť otvorí editor so všetkými miestnosťami
    await upravit.click()
    await expect(pas.locator('[data-miestnost]')).toHaveCount(14)
    await expect(riadok).toHaveCount(0)
  } else {
    await expect(riadok).toBeHidden()
    await expect(pas.locator('[data-rz="suhrn-miestnosti"]')).toBeVisible()
    await expect(pas.getByRole('listitem')).toHaveCount(14)
    await expect(upravit).toBeVisible()
  }
  await bezPretecenia(page)
})

// ---------------------------------------------------------------------------------------------------------------
// a-B7
// ---------------------------------------------------------------------------------------------------------------

test('a-B7: „zmeň penetráciu na hĺbkovú“ v 02 – v ktorej dlaždici je a Otvoriť, nie „PUR pena“', async ({ page }, testInfo) => {
  iba1440a390()
  test.setTimeout(120_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} a-B7`, testInfo), MIESTNOSTI_UKAZKY, ['stavba-praca', 'stavba-material'])
  await nastavVolbyModulu(id, 'stavba-praca', 'kompletna')
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'stavba-material')
  await otvorPanel(page)
  const pole = panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' })
  await pole.fill('zmeň penetráciu na hĺbkovú')
  await pole.press('Enter')
  const vysledok = panel(page).locator('[data-rz="cmd-stav"]')
  await expect(vysledok).toContainText(obsahuje('Penetrácia je v dlaždiciach Materiál na stierkovanie'))
  await expect(vysledok).toContainText('zmeníte ju tam.')
  await expect(vysledok).not.toContainText('PUR pena')
  await expect(vysledok.getByRole('link', { name: 'Otvoriť' })).toBeVisible()
  await page.screenshot({ path: `${SNIMKY}/e2e-a-B7-${testInfo.project.name}.png` })
})

// ---------------------------------------------------------------------------------------------------------------
// b-B3
// ---------------------------------------------------------------------------------------------------------------

test('b-B3: nová podoba v Správe – prázdny konfigurátor ju má a uloží, plný nie; Začať odznova na ňu prejde, Vrátiť vráti pôvodnú', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(180_000)
  const OTAZKA = 'Čo bude v kúpeľni a na WC?'
  const NOVA = 'Čo bude v kúpeľni a na WC? (nová podoba)'
  const zaloha = await zalohaDefinicie(KOD_03)
  const predpona = `${ZAKLAD} b-B3`
  try {
    // prázdny konfigurátor s voľbami v starej podobe; plný so štartom
    const prazdna = await zalozZakazkuSMiestnostami(nazovZakazky(`${predpona} prázdna`, testInfo), MIESTNOSTI_UKAZKY, [KOD_03])
    await nastavVolbyModulu(prazdna, KOD_03, (k) => k)
    const plna = await zalozZakazkuSMiestnostami(nazovZakazky(`${predpona} plná`, testInfo), MIESTNOSTI_UKAZKY, [KOD_03])
    await nastavVolbyModulu(plna, KOD_03, 'kupelna')
    expect((await stavModulu(prazdna, KOD_03)).konfig?.definiciaId).toBe(zaloha.id)
    const nova = await novaPodoba(KOD_03, (d) => ({ ...d, kroky: d.kroky.map((k) => (k.id === 'kupelna' ? { ...k, otazka: NOVA } : k)) }))

    // prázdny: ukáže novú podobu a pri prvej zmene ju uloží
    await otvorZakazku(page, prazdna)
    await otvorDynamicky(page, 2, KOD_03)
    await expect(otazkaKroku(page)).toHaveText(NOVA)
    await hlavickaDlazdice(page, 'wc').click()
    await cakajNaUlozenie(page)
    expect((await stavModulu(prazdna, KOD_03)).konfig?.definiciaId).toBe(nova)

    // plný: drží si svoju podobu
    await otvorZakazku(page, plna)
    await otvorDynamicky(page, 2, KOD_03)
    await expect(otazkaKroku(page)).toHaveText(OTAZKA)
    // Začať odznova → prázdny → najnovšia podoba; Vrátiť vráti voľby aj pôvodnú podobu
    await page.getByRole('button', { name: /Ďalšie akcie – Zdravotechnika/ }).click()
    await page.getByRole('menuitem', { name: 'Začať odznova' }).click()
    await expect(otazkaKroku(page)).toHaveText(NOVA)
    await cakajNaUlozenie(page)
    let s = await stavModulu(plna, KOD_03)
    expect(s.konfig?.definiciaId).toBe(nova)
    expect(s.dlazdice).toEqual([])
    await lista(page).vratit.click()
    await expect(otazkaKroku(page)).toHaveText(OTAZKA)
    await cakajNaUlozenie(page)
    s = await stavModulu(plna, KOD_03)
    expect(s.konfig?.definiciaId).toBe(zaloha.id)
    expect(s.dlazdice.length).toBeGreaterThan(0)
  } finally {
    await upracZakazky(predpona)
    await obnovDefiniciu(zaloha)
  }
})
