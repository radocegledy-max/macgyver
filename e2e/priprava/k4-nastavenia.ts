import { expect, type Locator, type Page } from '@playwright/test'
import { hlavnaNavigacia, jeMobil, otvorPanel, zavriPanel } from './k4.ts'

/**
 * Pomocníci E2E nastavovacích obrazoviek Vzhľadu B (agent „nastavenia“): menu Správy v bočnom paneli (na mobile
 * v zásuvke), boxy častí, tabuľka konfigurátorov, paleta Ctrl K. Rám je v `e2e/priprava/k4.ts`, obrazovky Správy
 * a testovacie dáta v `e2e/priprava/k4-sprava.ts`.
 *
 * ```ts
 * const nav = await navigaciaSpravy(page)             // panel (na mobile otvorí zásuvku) → „Hlavná navigácia“
 * await expect(skupinaSpravy(nav, 'Firma').getByRole('link')).toHaveText([...])
 * await prejdiVPaneliSpravy(page, 'Používatelia')     // klik v paneli a nadpis h1
 * await expect(castObrazovky(page, 'Údaje firmy')).toBeVisible()
 * ```
 */

/** Skupiny Správy v bočnom paneli pre Admina (Vzhľad B §3). */
export const SKUPINY_SPRAVY_ADMINA = [
  ['Cenník', ['Položky a ceny', 'Dodávatelia', 'Ceny a prirážky']],
  ['Konfigurátory', ['Konfigurátory', 'Jednotky a miestnosti']],
  ['Firma', ['Firmy a ponuka', 'Používatelia', 'Agent', 'História zmien']],
] as const

/** Navigácia v paneli (Zákazky, Správa a obrazovky Správy) – na mobile najprv otvorí zásuvku. */
export async function navigaciaSpravy(page: Page): Promise<Locator> {
  return hlavnaNavigacia(await otvorPanel(page))
}

/** Skupina obrazoviek Správy v paneli (zoznam s prístupným názvom skupiny – „Cenník“, „Konfigurátory“, „Firma“). */
export function skupinaSpravy(navigacia: Locator, nazov: string): Locator {
  return navigacia.getByRole('list', { name: nazov, exact: true })
}

/** Prejde na obrazovku Správy cez bočný panel (na mobile cez zásuvku, ktorá sa po výbere zavrie) a počká na nadpis. */
export async function prejdiVPaneliSpravy(page: Page, nazov: string): Promise<void> {
  const navigacia = await navigaciaSpravy(page)
  await navigacia.getByRole('link', { name: nazov, exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: nazov, exact: true })).toBeVisible()
}

/** Na mobile zavrie zásuvku, ak je otvorená (od 1 024 px nič). */
export async function zavriZasuvkuAkTreba(page: Page): Promise<void> {
  if (jeMobil(page) && (await page.getByRole('dialog', { name: 'Ponuka' }).count()) > 0) await zavriPanel(page)
}

/** Box časti nastavení (`section` s nadpisom – orientačný bod `region`) podľa nadpisu. */
export function castObrazovky(page: Page, nadpis: string): Locator {
  return page.getByRole('region', { name: nadpis, exact: true })
}

/** Box (biela plocha s rámikom 1 px a polomerom 12 px) – vzhľad Vzhľadu B, nie holá časť. */
export async function overBox(l: Locator): Promise<void> {
  const s = await l.evaluate((e) => {
    const c = getComputedStyle(e)
    return { polomer: c.borderTopLeftRadius, ramik: c.borderTopWidth, tien: c.boxShadow, plocha: c.backgroundColor }
  })
  expect(s.polomer).toBe('12px')
  // rámik je skutočný (1 px) alebo vnútorný tieň 1 px (`ramik`)
  expect(s.ramik === '1px' || /inset/.test(s.tien)).toBe(true)
  expect(s.plocha).not.toBe('rgba(0, 0, 0, 0)')
}

/** Tabuľka konfigurátorov v Správe a jej riadok podľa kódu (`data-konfigurator`). */
export function tabulkaKonfiguratorov(page: Page): Locator {
  return page.getByRole('table', { name: 'Konfigurátory' })
}

export function riadokKonfiguratora(page: Page, kod: string): Locator {
  return tabulkaKonfiguratorov(page).locator(`tr[data-konfigurator="${kod}"]`)
}

/** Počet hlavných tlačidiel (plný akcent #5B5BF0) v hlavnom obsahu – Vzhľad B §2: najviac jedno. */
export async function pocetHlavnychTlacidiel(page: Page): Promise<number> {
  return page
    .getByRole('main')
    .locator('button, a')
    .evaluateAll((el) => el.filter((x) => getComputedStyle(x).backgroundColor === 'rgb(91, 91, 240)' && (x as HTMLElement).offsetParent !== null).length)
}
