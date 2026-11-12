import { expect, type Page } from '@playwright/test'

/**
 * Pohľady modulu (KONCEPT-2 §3): Konfigurátor (predvolený – výber z cenníka), Tabuľka (mriežka) a Pre klienta.
 * Staršie testy mriežky otvárajú Tabuľku adresou (`adresaModulu`) alebo prepínačom (`otvorTabulku`).
 */
export type PohladModulu = 'konfigurator' | 'tabulka' | 'klient'

const NAZVY: Record<PohladModulu, string> = { konfigurator: 'Konfigurátor', tabulka: 'Tabuľka', klient: 'Pre klienta' }

/** Adresa modulu v danom pohľade (predvolene Tabuľka – mriežka, s ktorou rátajú staršie testy). */
export function adresaModulu(kod: string, pohlad: PohladModulu = 'tabulka'): string {
  return pohlad === 'konfigurator' ? `/modul/${kod}` : `/modul/${kod}?pohlad=${pohlad}`
}

/** Prepne pohľad otvoreného modulu prepínačom „Zobrazenie“ a počká, kým sa vykreslí. */
export async function prepniPohlad(page: Page, pohlad: PohladModulu): Promise<void> {
  const koren = page.locator('[data-rz="konfigurator"][data-pripravene]')
  await expect(koren).toBeVisible()
  const tlacidlo = page.getByRole('group', { name: 'Zobrazenie' }).getByRole('button', { name: NAZVY[pohlad], exact: true })
  if ((await tlacidlo.getAttribute('aria-pressed')) !== 'true') await tlacidlo.click()
  await expect(page.locator(`[data-rz="konfigurator"][data-pohlad="${pohlad}"]`)).toBeVisible()
}

/** Otvorený modul → Tabuľka (mriežka). */
export function otvorTabulku(page: Page): Promise<void> {
  return prepniPohlad(page, 'tabulka')
}

/**
 * Vybraná položka v pohľade Konfigurátor (riadok `[data-row]` v karte s nadpisom položky). Skoky (paleta, Výmery,
 * „Zostáva doriešiť“) otvárajú Konfigurátor na kroku položky.
 */
export function polozkaVKonfiguratore(page: Page, predmet: string | RegExp) {
  return page
    .locator('[data-karta], [data-karta-mimo]')
    .filter({ has: page.getByRole('heading', { name: predmet, exact: typeof predmet === 'string' }) })
    .locator('[data-row]')
}

/** Krok (sekcia) v pohľade Konfigurátor. */
export function krokKonfiguratora(page: Page, nazov: string | RegExp) {
  return page.getByRole('navigation', { name: 'Sekcie konfigurátora' }).getByRole('button', { name: nazov })
}
