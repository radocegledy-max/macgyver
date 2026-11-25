import { expect, type Locator, type Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { otvorStranku } from './hydratacia.ts'
import { jeMobil, otvorPanel, zasuvka } from './k4.ts'

/**
 * Pomocníci E2E Správy, účtu a palety vo Vzhľade B (`e2e/k4-sprava-*.spec.ts`, `k4-ucet`, `k4-sprievodca`,
 * `k4-paleta`). Rám a roly sú v `e2e/priprava/k4.ts` (`prihlasenyAko`, `bocnyPanel`, `otvorPanel`, `ponukaUctu`).
 * Menu Správy je v bočnom paneli (navigácia „Hlavná navigácia“ – skupiny Cenník · Konfigurátory · Firma); pod
 * 1 024 px v zásuvke, ktorú otvorí `rozbalMenuSpravy`. Obrazovky Správy sú tabuľky a formuláre v boxoch.
 *
 * ```ts
 * test.use(prihlasenyAko('admin'))
 * test('…', async ({ page }) => {
 *   await otvorSpravu(page, 'dodavatelia')            // /sprava/dodavatelia a nadpis h1
 *   await prejdiVMenuSpravy(page, 'Používatelia')     // menu Správy v bočnom paneli (na mobile cez zásuvku)
 *   await expect(panelSpravy(page)).toBeVisible()      // otvorený panel (Dialog vzhlad="panel")
 * })
 * ```
 */

/** Nadpisy obrazoviek Správy podľa kľúča adresy (`/sprava/<kluc>`). */
export const NADPISY_SPRAVY = {
  cennik: 'Položky a ceny',
  dodavatelia: 'Dodávatelia',
  ceny: 'Ceny a prirážky',
  konfiguratory: 'Konfigurátory',
  ciselniky: 'Jednotky a miestnosti',
  firma: 'Firmy a ponuka',
  pouzivatelia: 'Používatelia',
  agent: 'Agent',
  historia: 'História zmien',
} as const

export type KlucSpravyE2e = keyof typeof NADPISY_SPRAVY

/** Otvorí obrazovku Správy (voliteľne s `?…`) a počká na jej nadpis. */
export async function otvorSpravu(page: Page, kluc: KlucSpravyE2e, parametre = ''): Promise<void> {
  await otvorStranku(page, `/sprava/${kluc}${parametre}`)
  await expect(page.getByRole('heading', { level: 1, name: NADPISY_SPRAVY[kluc], exact: true })).toBeVisible()
}

/**
 * Menu Správy – navigácia „Hlavná navigácia“ v bočnom paneli (Zákazky, Správa a obrazovky Správy v skupinách
 * `list` „Cenník“ / „Konfigurátory“ / „Firma“). Pod 1 024 px je v zásuvke – vidno ju až po `rozbalMenuSpravy`.
 */
export function menuSpravy(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Hlavná navigácia' })
}

/** Pod 1 024 px otvorí zásuvku s menu Správy (bočný panel), ak ešte nie je otvorená; na šírke nič nerobí. */
export async function rozbalMenuSpravy(page: Page): Promise<void> {
  if (!jeMobil(page)) return
  if ((await zasuvka(page).count()) === 0) await otvorPanel(page)
  await expect(menuSpravy(page)).toBeVisible()
}

/** Prejde na obrazovku Správy cez menu v bočnom paneli (na mobile cez zásuvku) a počká na jej nadpis. */
export async function prejdiVMenuSpravy(page: Page, nazov: (typeof NADPISY_SPRAVY)[KlucSpravyE2e]): Promise<void> {
  await rozbalMenuSpravy(page)
  await menuSpravy(page).getByRole('link', { name: nazov, exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: nazov, exact: true })).toBeVisible()
}

/** Otvorený panel Správy (`Dialog` vzhlad="panel" – dodávateľ, položka cenníka, zostava …) podľa nadpisu. */
export function panelSpravy(page: Page, nadpis?: string | RegExp): Locator {
  const panely = page.getByRole('dialog')
  return nadpis === undefined ? panely : panely.filter({ has: page.getByRole('heading', { name: nadpis }) })
}

/** Zbiera chyby konzoly a stránky (na konci testu `expect(chyby).toEqual([])`). */
export function sledujChyby(page: Page): string[] {
  const chyby: string[] = []
  page.on('console', (s) => {
    if (s.type() === 'error') chyby.push(s.text())
  })
  page.on('pageerror', (e) => chyby.push(e.message))
  return chyby
}

/** Stránka nepreteká vodorovne (široké tabuľky sa posúvajú vo vlastnom boxe). */
export async function overBezPretecenia(page: Page): Promise<void> {
  const pretecenie = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(pretecenie).toBeLessThanOrEqual(0)
}

/** Funkčný tok nezávisí od šírky okna – beží iba v projekte desk-1440. */
export function iba1440(meno: string): boolean {
  return meno === 'desk-1440'
}

// ---------------------------------------------------------------------------------------------------------------
// Testovacie dáta Správy (priamo v testovacej DB) a pomocné texty
// ---------------------------------------------------------------------------------------------------------------

/** Spojenie na testovaciu DB na jednu akciu (vždy sa zavrie). */
export async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-sprava' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/** Položka cenníka priamo v DB s voliteľnou cenou platnou od 1. 1. 2026 (`nakup: null` = bez ceny). */
export async function zalozPolozkuCennika(nazov: string, moznosti: { modul?: string; sekcia?: string; nakup?: string | null; kod?: string } = {}): Promise<string> {
  return sDatabazou(async (db) => {
    const r = await db.execute<{ id: string }>(sql`
      insert into katalog_polozka (nazov, modul_kod, sekcia, mj, kod) values (${nazov}, ${moznosti.modul ?? 'podlaha'}, ${moznosti.sekcia ?? ''}, 'm2', ${moznosti.kod ?? null})
      returning id`)
    const id = r.rows[0]!.id
    if (moznosti.nakup !== null) {
      await db.execute(sql`insert into katalog_cena (katalog_polozka_id, platnost_od, nakup_mj, zdroj) values (${id}, '2026-01-01', ${moznosti.nakup ?? '10'}, 'rucne')`)
    }
    return id
  })
}

/** Zmaže položky cenníka a dodávateľov, ktorých názov začína `predpona` (ceny a obrázky idú kaskádou). */
export async function upracCennik(predpona: string): Promise<void> {
  await sDatabazou(async (db) => {
    await db.execute(sql`delete from katalog_polozka where nazov like ${`${predpona}%`}`)
    await db.execute(sql`delete from dodavatel where nazov like ${`${predpona}%`}`)
  })
}

/** Krátka jedinečná značka do názvov testovacích dát (projekt a čas). */
export function znackaTestu(projekt: string): string {
  return `${projekt.slice(0, 4)}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`
}

/** Regulárny výraz z textu (bez špeciálnych znakov). */
export function unikni(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Text prvku s pevnými medzerami (formát súm) nahradenými obyčajnými. */
export async function textBezNb(l: Locator): Promise<string> {
  return ((await l.textContent()) ?? '').replaceAll('\u00a0', ' ')
}

/** Dátum `YYYY-MM-DD` o `dni` dní od dnes (Europe/Bratislava). */
export function datumOd(dni: number): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bratislava' }).format(new Date(Date.now() + dni * 86_400_000))
}

/** `YYYY-MM-DD` → „D. M. RRRR“. */
export function fd(iso: string): string {
  const [r, m, d] = iso.split('-').map(Number)
  return `${d}. ${m}. ${r}`
}
