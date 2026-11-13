import { expect, type Locator, type Page } from '@playwright/test'
import { otvorStranku } from './hydratacia.ts'

/**
 * Pomocníci E2E Správy, účtu a palety v Koncepte 3 (`e2e/k4-sprava-*.spec.ts`, `k4-ucet`, `k4-sprievodca`,
 * `k4-paleta`). Rám a roly sú v `e2e/priprava/k4.ts` (`prihlasenyAko`, `hornaLista`, `ponukaUctu`).
 *
 * ```ts
 * test.use(prihlasenyAko('admin'))
 * test('…', async ({ page }) => {
 *   await otvorSpravu(page, 'dodavatelia')            // /sprava/dodavatelia a nadpis h1
 *   await prejdiVMenuSpravy(page, 'Používatelia')     // menu Správy (na mobile cez tlačidlo „Správa: …“)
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
  firma: 'Firma a ponuka',
  pouzivatelia: 'Používatelia',
  ai: 'AI',
  historia: 'História zmien',
} as const

export type KlucSpravyE2e = keyof typeof NADPISY_SPRAVY

/** Otvorí obrazovku Správy (voliteľne s `?…`) a počká na jej nadpis. */
export async function otvorSpravu(page: Page, kluc: KlucSpravyE2e, parametre = ''): Promise<void> {
  await otvorStranku(page, `/sprava/${kluc}${parametre}`)
  await expect(page.getByRole('heading', { level: 1, name: NADPISY_SPRAVY[kluc], exact: true })).toBeVisible()
}

/** Menu Správy (`nav` „Správa“). */
export function menuSpravy(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Správa' })
}

/** Na úzkej obrazovke je menu zbalené pod tlačidlom „Správa: …“ – rozbalí ho (široká obrazovka nič nerobí). */
export async function rozbalMenuSpravy(page: Page): Promise<void> {
  const tlacidlo = menuSpravy(page).getByRole('button', { name: /^Správa:/ })
  if (await tlacidlo.isVisible()) {
    if ((await tlacidlo.getAttribute('aria-expanded')) !== 'true') await tlacidlo.click()
    await expect(tlacidlo).toHaveAttribute('aria-expanded', 'true')
  }
}

/** Prejde na obrazovku Správy cez menu (na mobile ho najprv rozbalí) a počká na jej nadpis. */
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
