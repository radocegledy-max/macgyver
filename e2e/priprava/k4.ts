import { expect, type Locator, type Page, type TestInfo } from '@playwright/test'
import { like } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { zakazka } from '../../lib/db/schema/zakazka.ts'
import { TRASY } from '../../lib/moduly.ts'
import { zalozTestovaciuZakazku, zalozZakazkuZoVzoru, zmazTestovacieDataPodlaNazvu, zmazTestovaciuZakazku } from './databaza.ts'
import { otvorStranku, pockajNaHydrataciu } from './hydratacia.ts'
import { STAV_PRIHLASENIA, type RolaE2e } from './stav.ts'

/**
 * Pomocníci E2E pre rám Vzhľadu B (bočný panel, horná lišta so zásuvkou pod 1 024 px, prvý riadok obsahu, spodná
 * lišta), Zákazky a kroky zákazky. Testy sú v `e2e/k4-*.spec.ts`; každý po sebe upratuje dáta (`upracZakazky`).
 *
 * Rám podľa šírky okna: od 1 024 px bočný panel (`bocnyPanel`), pod 1 024 px horná lišta s tenkým pásom krokov
 * a zásuvkou s obsahom panela (`otvorPanel`). `hornaLista` (doterajšie meno) hľadá v celom ráme okrem obsahu – v paneli
 * (na mobile v hornej lište a skrytom spodku panela) aj v nástrojoch prvého riadku obsahu (Asistent, Vrátiť zmenu,
 * Hľadať). Stav rámu (`zakazka` / `mimo`) má `ram(page)`.
 *
 * ```ts
 * test.use(prihlasenyAko('admin'))
 * test('…', async ({ page }, testInfo) => {
 *   const nazov = nazovZakazky('Krok 1', testInfo)
 *   const id = await zalozZakazku(nazov)            // priamo v DB (prázdna, bez šablóny) alebo { vzor: true }
 *   await otvorZakazku(page, id)                     // aktivuje a otvorí krok 1 (/)
 *   await prejdiNaKrok(page, 2)                      // pás krokov → Výmery
 *   await cakajNaUlozenie(page)
 * })
 * test.afterAll(() => upracZakazky('Krok 1'))
 * ```
 */

/** Kroky zákazky v páse krokov (Koncept 3 §3). */
export const KROKY_ZAKAZKY = { 1: 'Konfigurátory', 2: 'Výmery', 3: 'Skladanie', 4: 'Ponuka' } as const
export type CisloKrokuE2e = keyof typeof KROKY_ZAKAZKY

/** `test.use(prihlasenyAko('citatel'))` – test prihlásený v inej roli (predvolene rozpočtár). */
export function prihlasenyAko(rola: RolaE2e): { storageState: string } {
  return { storageState: STAV_PRIHLASENIA[rola] }
}

/** Jedinečný názov testovacej zákazky: „<základ> · <projekt> · <čas>“ – upratovanie podľa začiatku (`upracZakazky`). */
export function nazovZakazky(zaklad: string, testInfo: TestInfo): string {
  return `${zaklad} · ${testInfo.project.name} · ${Date.now().toString(36)}`
}

/**
 * Založí testovaciu zákazku priamo v databáze (bez UI) a vráti jej id: predvolene prázdnu (18 zapnutých modulov bez
 * sekcií), s `vzor: true` kópiu vzorovej zákazky (položky, výmery, ceny). Neaktivuje ju – na to `otvorZakazku`.
 */
export async function zalozZakazku(nazov: string, { vzor = false }: { vzor?: boolean } = {}): Promise<string> {
  return vzor ? zalozZakazkuZoVzoru(nazov) : zalozTestovaciuZakazku(nazov)
}

/** Zmaže testovacie zákazky, ktorých názov začína `zaklad` (aj archivované; s odoslanou verziou ich archivuje). */
export async function upracZakazky(zaklad: string): Promise<void> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
  let ids: string[]
  try {
    const vzor = `${zaklad.replace(/[\\%_]/g, (z) => `\\${z}`)}%`
    ids = (await databaza.select({ id: zakazka.id }).from(zakazka).where(like(zakazka.nazov, vzor))).map((z) => z.id)
  } finally {
    await databaza.$client.end()
  }
  for (const id of ids) await zmazTestovaciuZakazku(id)
}

/** Zmaže zákazky s presne týmto názvom (napr. založené cez dialóg „Nová zákazka“). */
export async function upracZakazkuPodlaNazvu(nazov: string): Promise<void> {
  await zmazTestovacieDataPodlaNazvu(nazov)
}

/** Otvorí zákazku ako klik v Zákazkách (aktivuje ju cookie) a počká na krok 1 (alebo zvolený krok cez pás krokov). */
export async function otvorZakazku(page: Page, id: string, krok: CisloKrokuE2e = 1): Promise<void> {
  await otvorStranku(page, TRASY.otvoritZakazku(id))
  await expect(page).toHaveURL(/\/$/)
  await pockajNaHydrataciu(page)
  await expect(pasKrokov(page)).toBeVisible()
  if (krok !== 1) await prejdiNaKrok(page, krok)
}

/** Zákazky (domov) – otvorí `/zakazky` a počká na nadpis. */
export async function otvorZakazky(page: Page): Promise<void> {
  await otvorStranku(page, TRASY.zakazky)
  await expect(page.getByRole('heading', { level: 1, name: 'Zákazky' })).toBeVisible()
}

/**
 * Založí zákazku cez UI (Zákazky → Nová zákazka → dialóg) a počká na krok 1. Po teste uprac `upracZakazkuPodlaNazvu`.
 */
export async function zalozZakazkuVUi(page: Page, udaje: { nazov: string; klient?: string; adresa?: string }): Promise<void> {
  await otvorZakazky(page)
  await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
  const d = dialogNovejZakazky(page)
  await expect(d).toBeVisible()
  await d.getByLabel('Názov zákazky').fill(udaje.nazov)
  if (udaje.klient) await d.getByLabel('Klient (nepovinné)').fill(udaje.klient)
  if (udaje.adresa) await d.getByLabel('Adresa (nepovinné)').fill(udaje.adresa)
  await d.getByRole('button', { name: 'Založiť zákazku', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(pasKrokov(page)).toBeVisible()
}

/** Dialóg „Nová zákazka“. */
export function dialogNovejZakazky(page: Page): Locator {
  return page.getByRole('dialog', { name: 'Nová zákazka' })
}

// ---------------------------------------------------------------------------------------------------------------
// Rám Vzhľadu B
// ---------------------------------------------------------------------------------------------------------------

/** Okno užšie než 1 024 px – rám je horná lišta so zásuvkou (projekt `mobil-390`), inak bočný panel. */
export function jeMobil(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1440) < 1024
}

/** Obal rámu (`data-stav` = `zakazka` / `mimo`) – jeden prvok na stránke; obsahuje aj obsah obrazovky. */
export function ram(page: Page): Locator {
  return page.locator('[data-rz="ram"]')
}

/**
 * Rám bez obsahu obrazovky (doterajšie meno z hornej lišty Konceptu 3): od 1 024 px bočný panel + nástroje prvého
 * riadku obsahu (Asistent, Vrátiť zmenu, Hľadať); pod 1 024 px horná lišta (logo, názov zákazky, Ponuka, pás krokov),
 * skrytý spodok panela (`zakazka-spolu` – text sa dá overiť, kliknúť nie) a nástroje prvého riadku. Zásuvka do neho
 * nepatrí (`otvorPanel`). Na `data-stav` použi `ram(page)` – tento lokátor má viac prvkov.
 */
export function hornaLista(page: Page): Locator {
  return jeMobil(page)
    ? page.locator('[data-rz="horna-lista"], [data-rz="bocny-panel"]:not([data-zasuvka]) [data-rz="spodok-panela"], [data-rz="nastroje-ramu"]')
    : page.locator('[data-rz="bocny-panel"]:not([data-zasuvka]), [data-rz="nastroje-ramu"]')
}

/** Bočný panel: od 1 024 px panel vľavo, pod 1 024 px obsah otvorenej zásuvky (otvor ju `otvorPanel`). */
export function bocnyPanel(page: Page): Locator {
  return jeMobil(page) ? page.locator('[data-rz="bocny-panel"][data-zasuvka]') : page.locator('[data-rz="bocny-panel"]:not([data-zasuvka])')
}

/** Zásuvka s obsahom panela pod 1 024 px (`dialog` „Ponuka“). */
export function zasuvka(page: Page): Locator {
  return page.getByRole('dialog', { name: 'Ponuka' })
}

/** Tlačidlo „Ponuka“ v hornej lište pod 1 024 px (otvorí zásuvku). */
export function tlacidloPonuky(page: Page): Locator {
  return page.locator('[data-rz="horna-lista"]').getByRole('button', { name: 'Ponuka', exact: true })
}

/** Panel na prácu: od 1 024 px rovno bočný panel, pod 1 024 px otvorí zásuvku a vráti jej panel. */
export async function otvorPanel(page: Page): Promise<Locator> {
  if (jeMobil(page)) {
    await tlacidloPonuky(page).click()
    await expect(zasuvka(page)).toBeVisible()
  }
  return bocnyPanel(page)
}

/** Zavrie zásuvku (Esc) – od 1 024 px nič nerobí. */
export async function zavriPanel(page: Page): Promise<void> {
  if (!jeMobil(page)) return
  await page.keyboard.press('Escape')
  await expect(zasuvka(page)).toHaveCount(0)
}

/** „Zákazka spolu“ v paneli (suma bez DPH a „bez DPH · N položiek“) – na mobile skrytý spodok panela (text sa overí). */
export function zakazkaSpolu(page: Page): Locator {
  return page.locator('[data-rz="bocny-panel"]:not([data-zasuvka]) [data-rz="zakazka-spolu"]')
}

/** Názov zákazky v ráme (odkaz na údaje zákazky): od 1 024 px v paneli, pod 1 024 px v hornej lište. */
export function nazovZakazkyVRame(page: Page): Locator {
  return page.locator(jeMobil(page) ? '[data-rz="horna-lista"] [data-rz="nazov-zakazky"]' : '[data-rz="bocny-panel"]:not([data-zasuvka]) [data-rz="nazov-zakazky"]')
}

/** Zapnutý konfigurátor v paneli pod krokom Skladanie (odkaz s číslom, názvom a sumou; `aria-current="page"` = otvorený). */
export function konfiguratorVPaneli(panel: Locator, kod: string): Locator {
  return panel.locator(`[data-konfigurator="${kod}"]`)
}

/** Prvý riadok obsahu (tichý kontext vľavo, nástroje vpravo). */
export function prvyRiadok(page: Page): Locator {
  return page.locator('[data-rz="riadok-ramu"]')
}

/** Tichý kontext v prvom riadku obsahu („Skladanie · konfigurátor 1 z 3“). */
export function kontextObrazovky(page: Page): Locator {
  return page.locator('[data-rz="kontext"]')
}

/** Nástroje rámu v prvom riadku obsahu (Asistent, Vrátiť zmenu, Hľadať). */
export function nastrojeRamu(page: Page): Locator {
  return page.locator('[data-rz="nastroje-ramu"]')
}

/** Tlačidlo „Asistent“ s počtom v prvom riadku obsahu (iba obrazovka, ktorá asistenta prihlásila). */
export function tlacidloAsistenta(page: Page): Locator {
  return nastrojeRamu(page).getByRole('button', { name: /^Asistent/ })
}

/** Tlačidlo „Hľadať“ (Ctrl K) v prvom riadku obsahu. */
export function tlacidloHladat(page: Page): Locator {
  return nastrojeRamu(page).getByRole('button', { name: 'Hľadať' })
}

/** Navigácia mimo zákazky v paneli (Zákazky, Správa a obrazovky Správy). */
export function hlavnaNavigacia(panel: Locator): Locator {
  return panel.getByRole('navigation', { name: 'Hlavná navigácia' })
}

/**
 * Kroky zákazky: od 1 024 px zvislé kroky v bočnom paneli, pod 1 024 px tenký pás pod hornou lištou (ten istý prístupný
 * názov „Postup zákazky“; s otvorenou zásuvkou sú dva – vtedy hľadaj v `otvorPanel`).
 */
export function pasKrokov(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Postup zákazky' })
}

/** Odkaz kroku (prístupný názov „Krok N: Názov …“, `data-stav` = `hotovy` / `aktualny` / `dalsi`). */
export function krokVPase(page: Page, cislo: CisloKrokuE2e): Locator {
  return pasKrokov(page).getByRole('link', { name: new RegExp(`^Krok ${cislo}: ${KROKY_ZAKAZKY[cislo]}`) })
}

/** Prejde na krok cez pás krokov a počká na jeho trasu. */
export async function prejdiNaKrok(page: Page, cislo: CisloKrokuE2e): Promise<void> {
  await krokVPase(page, cislo).click()
  await expect(krokVPase(page, cislo)).toHaveAttribute('aria-current', 'step')
}

/** Spodná lišta krokov a jej časti (stav vľavo; Späť a hlavné tlačidlo „Ďalej: …“ vpravo). */
export function spodnaLista(page: Page) {
  const lista = page.locator('[data-rz="spodna-lista"]')
  return {
    lista,
    spat: lista.getByRole('link', { name: /Späť/ }).or(lista.getByRole('button', { name: /Späť/ })),
    stav: lista.locator('[data-rz="stav-listy"]'),
    /** hlavné tlačidlo – posledný čin lišty („Ďalej“, „Ďalej: Výmery“, „Ďalej: Ponuka“) */
    dalej: lista.locator('a, button').last(),
  }
}

/** Tlačidlo „Vrátiť zmenu“ v prvom riadku obsahu (v zákazke). */
export function vratitZmenu(page: Page): Locator {
  return nastrojeRamu(page).getByRole('button', { name: 'Vrátiť zmenu' })
}

/**
 * Tlačidlo ponuky účtu na spodku bočného panela („Účet – meno“); položky sú `menuitem` / `menuitemcheckbox`. Pod
 * 1 024 px je v zásuvke – najprv `otvorPanel` (alebo `otvorPonukuUctu`).
 */
export function ponukaUctu(page: Page): Locator {
  return bocnyPanel(page).getByRole('button', { name: /^Účet – / })
}

/** Otvorí ponuku účtu (pod 1 024 px najprv zásuvku) a vráti ju (`menu`). */
export async function otvorPonukuUctu(page: Page): Promise<Locator> {
  await otvorPanel(page)
  await ponukaUctu(page).click()
  const menu = page.getByRole('menu')
  await expect(menu).toBeVisible()
  return menu
}

/**
 * Počká, kým obchod rozpočtu uloží všetky zmeny (atribút rámu `[data-rz="ukladanie-ramu"]` v zákazke – nezávisí od
 * obrazovky). Pri verzii iba na čítanie je stav `zamknute` / `stara` / `iba-citanie`.
 */
export async function cakajNaUlozenie(page: Page, timeout = 20_000): Promise<void> {
  await expect(page.locator('[data-rz="ukladanie-ramu"]')).toHaveAttribute('data-stav', /^(ulozene|zamknute|stara|iba-citanie)$/, { timeout })
}

/** Tabuľka Zákaziek. */
export function tabulkaZakaziek(page: Page): Locator {
  return page.getByRole('table', { name: 'Zákazky' })
}

/** Riadky zákaziek v tabuľke (bez hlavičky). */
export function riadkyZakaziek(page: Page): Locator {
  return tabulkaZakaziek(page).locator('tbody').getByRole('row')
}

/**
 * Riadok zákazky v tabuľke Zákaziek podľa názvu (`data-zakazka`, `data-stav`); čin riadku je tlačidlo s názvom
 * („VZOR – s klimatizáciami 2026-001“), štítok stavu `[data-rz="stav-zakazky"]`, číslo · klient `[data-rz="popis-zakazky"]`.
 */
export function riadokZakazky(page: Page, nazov: string): Locator {
  return riadkyZakaziek(page).filter({ has: page.getByRole('button', { name: new RegExp(`^${nazov.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }) })
}

/** Otvorí ponuku ⋯ riadku zákazky a vráti ju (`menu`). */
export async function akcieZakazky(page: Page, nazov: string): Promise<Locator> {
  await riadokZakazky(page, nazov).getByRole('button', { name: `Ďalšie akcie – ${nazov}` }).click()
  const menu = page.getByRole('menu', { name: `Ďalšie akcie – ${nazov}` })
  await expect(menu).toBeVisible()
  return menu
}
