import { expect, type Page } from '@playwright/test'

/**
 * Pohľady konfigurátora (Koncept 3 §4.4): Skladanie krok za krokom (predvolené) a Tabuľka (`?pohlad=tabulka`,
 * z ponuky ⋯ kroku). Pohľad „Pre klienta“ v module už nie je (náhľad je iba v Ponuke). Nové testy skladania majú
 * pomocníkov v `k4-skladanie.ts`; tieto ostávajú pre staršie testy iných obrazoviek.
 */
export type PohladModulu = 'konfigurator' | 'tabulka'

/** Adresa modulu v danom pohľade (predvolene Tabuľka – mriežka, s ktorou rátajú staršie testy). */
export function adresaModulu(kod: string, pohlad: PohladModulu = 'tabulka'): string {
  return pohlad === 'konfigurator' ? `/modul/${kod}` : `/modul/${kod}?pohlad=${pohlad}`
}

/** Prepne pohľad otvoreného konfigurátora (ponuka ⋯ kroku „Upraviť v tabuľke“ / „Späť na skladanie“) a počká naň. */
export async function prepniPohlad(page: Page, pohlad: PohladModulu): Promise<void> {
  const koren = page.locator('[data-rz="konfigurator"][data-pripravene]')
  await expect(koren).toBeVisible()
  const ciel = pohlad === 'tabulka' ? 'tabulka' : 'skladanie'
  if ((await koren.getAttribute('data-pohlad')) !== ciel) {
    if (pohlad === 'tabulka') {
      await page.locator('[data-rz="ponuka-kroku"] > button').click()
      await page.getByRole('menuitem', { name: 'Upraviť v tabuľke' }).click()
    } else {
      await page.getByRole('button', { name: 'Späť na skladanie' }).click()
    }
  }
  await expect(page.locator(`[data-rz="konfigurator"][data-pohlad="${ciel}"]`)).toBeVisible()
}

/** Otvorený konfigurátor → Tabuľka (mriežka). */
export function otvorTabulku(page: Page): Promise<void> {
  return prepniPohlad(page, 'tabulka')
}

/**
 * Vybraná položka v skladaní (riadok `[data-row]` v karte s nadpisom položky). Skoky (paleta, Výmery, kontrola
 * v Ponuke) otvárajú krok položky.
 */
export function polozkaVKonfiguratore(page: Page, predmet: string | RegExp) {
  return page
    .locator('[data-karta], [data-karta-mimo]')
    .filter({ has: page.getByRole('heading', { name: predmet, exact: typeof predmet === 'string' }) })
    .locator('[data-row]')
}

/** Nadpis otvoreného kroku (sekcie), ak sedí na `nazov` („Práce murárske – čo pôjde do ponuky?“). */
export function krokKonfiguratora(page: Page, nazov: string | RegExp) {
  return page.locator('[data-rz="nadpis-kroku"]').filter({ hasText: nazov })
}
