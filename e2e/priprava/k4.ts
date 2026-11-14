import { expect, type Locator, type Page, type TestInfo } from '@playwright/test'
import { like } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { zakazka } from '../../lib/db/schema/zakazka.ts'
import { TRASY } from '../../lib/moduly.ts'
import { zalozTestovaciuZakazku, zalozZakazkuZoVzoru, zmazTestovacieDataPodlaNazvu, zmazTestovaciuZakazku } from './databaza.ts'
import { otvorStranku, pockajNaHydrataciu } from './hydratacia.ts'
import { STAV_PRIHLASENIA, type RolaE2e } from './stav.ts'

/**
 * Pomocníci E2E pre novú cestu Konceptu 3 (rám aplikácie, Zákazky, kroky zákazky). Testy novej cesty sú v
 * `e2e/k4-*.spec.ts`; každý po sebe upratuje dáta (`upracZakazky`).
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

/** Horná lišta (`data-stav` = `zakazka` / `mimo`). */
export function hornaLista(page: Page): Locator {
  return page.locator('[data-rz="horna-lista"]')
}

/** Pás krokov zákazky. */
export function pasKrokov(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Postup zákazky' })
}

/** Odkaz kroku v páse krokov (prístupný názov „Krok N: Názov“). */
export function krokVPase(page: Page, cislo: CisloKrokuE2e): Locator {
  return pasKrokov(page).getByRole('link', { name: new RegExp(`^Krok ${cislo}: ${KROKY_ZAKAZKY[cislo]}`) })
}

/** Prejde na krok cez pás krokov a počká na jeho trasu. */
export async function prejdiNaKrok(page: Page, cislo: CisloKrokuE2e): Promise<void> {
  await krokVPase(page, cislo).click()
  await expect(krokVPase(page, cislo)).toHaveAttribute('aria-current', 'step')
}

/** Spodná lišta krokov a jej časti (Späť, stav, hlavné tlačidlo). */
export function spodnaLista(page: Page) {
  const lista = page.locator('[data-rz="spodna-lista"]')
  return {
    lista,
    spat: lista.getByRole('link', { name: /Späť/ }).or(lista.getByRole('button', { name: /Späť/ })),
    stav: lista.locator('[data-rz="stav-listy"]'),
    /** hlavné tlačidlo – posledný čin lišty („Ďalej“, „Ďalší konfigurátor“, „Na ponuku“) */
    dalej: lista.locator('a, button').last(),
  }
}

/** Tlačidlo „Vrátiť zmenu“ v hornej lište (v zákazke). */
export function vratitZmenu(page: Page): Locator {
  return hornaLista(page).getByRole('button', { name: 'Vrátiť zmenu' })
}

/** Ponuka účtu v hornej lište (mimo zákazky) – tlačidlo s menom; položky sú `menuitem` / `menuitemcheckbox`. */
export function ponukaUctu(page: Page): Locator {
  return hornaLista(page).getByRole('button', { name: /^Účet – / })
}

/**
 * Počká, kým obchod rozpočtu uloží všetky zmeny (atribút rámu `[data-rz="ukladanie-ramu"]` v zákazke – nezávisí od
 * obrazovky). Pri verzii iba na čítanie je stav `zamknute` / `stara` / `iba-citanie`.
 */
export async function cakajNaUlozenie(page: Page, timeout = 20_000): Promise<void> {
  await expect(page.locator('[data-rz="ukladanie-ramu"]')).toHaveAttribute('data-stav', /^(ulozene|zamknute|stara|iba-citanie)$/, { timeout })
}

/** Riadok zákazky v zozname Zákaziek podľa názvu. */
export function riadokZakazky(page: Page, nazov: string): Locator {
  return page.getByRole('list', { name: 'Zákazky' }).getByRole('listitem').filter({ has: page.getByRole('button', { name: new RegExp(`^${nazov.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }) })
}

/** Otvorí ponuku ⋯ riadku zákazky a vráti ju (`menu`). */
export async function akcieZakazky(page: Page, nazov: string): Promise<Locator> {
  await riadokZakazky(page, nazov).getByRole('button', { name: `Ďalšie akcie – ${nazov}` }).click()
  const menu = page.getByRole('menu', { name: `Ďalšie akcie – ${nazov}` })
  await expect(menu).toBeVisible()
  return menu
}
