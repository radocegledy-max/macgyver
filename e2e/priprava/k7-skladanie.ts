import { expect, type Locator, type Page } from '@playwright/test'
import { otvorStranku } from './hydratacia'

/**
 * Pomocníci E2E obrazovky dynamického konfigurátora (kolo k7, balík skladanie) – lokátory podľa `data-rz` a rolí.
 * Dáta pripravujú `e2e/priprava/k7.ts` (zákazka so 7 miestnosťami, voľby) a `e2e/priprava/k4.ts` (vzor, otvorenie).
 */

/** Pod 1 280 px je rozpočet naživo dialóg zo spodnej lišty, inak pravý stĺpec. */
export function jeUzkeOkno(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1440) < 1280
}

/** Koreň dynamického konfigurátora po hydratácii. */
export function dynamicky(page: Page): Locator {
  return page.locator('[data-rz="konfigurator"][data-ovladanie="dynamicke"][data-pripravene]')
}

/** Otvorí modul 01 Stavba – práca aktívnej zákazky (na kroku `krok` od 1) a počká na nové ovládanie. */
export async function otvorDynamicky(page: Page, krok?: number, kod = 'stavba-praca'): Promise<void> {
  await otvorStranku(page, krok && krok > 1 ? `/modul/${kod}?krok=${krok}` : `/modul/${kod}`)
  await expect(dynamicky(page)).toBeVisible()
}

/** Dlaždica práce podľa id definície (`dlazba`, `malba` …). */
export function dlazdica(page: Page, id: string): Locator {
  return page.locator(`[data-rz="dlazdica"][data-dlazdica="${id}"]`)
}

/** Hlavička dlaždice (prepínacie tlačidlo `aria-pressed`). */
export function hlavickaDlazdice(page: Page, id: string): Locator {
  return dlazdica(page, id).locator('[data-rz="hlavicka-dlazdice"]')
}

/** Výskyty dlaždice v poradí. */
export function vyskyty(page: Page, id: string): Locator {
  return dlazdica(page, id).locator('[data-rz="vyskyt"]')
}

/** Riadok výskytu (tlačidlo `aria-expanded` s krátkym popisom, množstvom a sumou). */
export function riadokVyskytu(vyskyt: Locator): Locator {
  return vyskyt.locator('[data-rz="riadok-vyskytu"]')
}

/** Otvorený editor výskytu (najviac jeden). */
export function editor(page: Page): Locator {
  return page.locator('[data-rz="editor-vyskytu"]')
}

/** Čip voľby (rádio v `label`) v editore podľa textu. */
export function volba(koren: Locator, text: string | RegExp): Locator {
  return koren.locator('label').filter({ hasText: text })
}

/** Čip miestnosti v „Kde“ editora. */
export function miestnostKde(koren: Locator, nazov: string): Locator {
  return koren.locator('[data-rz="kde-miestnost"]').filter({ hasText: new RegExp(`^${nazov}`) })
}

/** Spodná lišta konfigurátora: stav, „N bez ceny“, „Rozpočet (N)“, oznam s Vrátiť, Späť, Ďalej. */
export function lista(page: Page) {
  const l = page.locator('[data-rz="spodna-lista"]')
  return {
    lista: l,
    stav: l.locator('[data-rz="stav-listy"]'),
    bezCeny: l.locator('[data-rz="skok-bez-ceny"]'),
    rozpocet: l.locator('[data-rz="otvorit-rozpocet"]'),
    oznam: l.locator('[data-rz="oznam-listy"]'),
    vratit: l.locator('[data-rz="oznam-listy"]').getByRole('button', { name: 'Vrátiť' }),
    dalej: l.locator('[data-rz="dalej-kroku"]'),
    spat: l.locator('[data-rz="spat-kroku"]'),
  }
}

/** Rozpočet naživo: pravý stĺpec (od 1 280 px) alebo dialóg otvorený zo spodnej lišty. */
export async function otvorRozpocet(page: Page): Promise<Locator> {
  if (!jeUzkeOkno(page)) {
    const s = page.locator('[data-rz="rozpocet-stlpec"]')
    await expect(s).toBeVisible()
    return s
  }
  const d = page.locator('[data-rz="dialog-rozpoctu"]')
  if (!(await d.isVisible())) await lista(page).rozpocet.click()
  await expect(d).toBeVisible()
  return d
}

/** Zavrie dialóg rozpočtu (pod 1 280 px) – Esc. */
export async function zavriRozpocet(page: Page): Promise<void> {
  if (!jeUzkeOkno(page)) return
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-rz="dialog-rozpoctu"]')).toBeHidden()
}

/** Záložka kroku v páse krokov (odkaz `?krok=<n>`). */
export function krok(page: Page, nazov: string): Locator {
  return page.locator('[data-rz="kroky-konfiguratora"] nav').getByRole('link', { name: new RegExp(`^${nazov}`) })
}

/** Otázka otvoreného kroku (focus po Ďalej / Späť). */
export function otazkaKroku(page: Page): Locator {
  return page.locator('[data-rz="nadpis-kroku"]')
}
