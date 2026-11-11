import type { Page, Response } from '@playwright/test'
import { ATRIBUT_HYDRATACIE } from '../../lib/hydratacia.ts'

/**
 * Počká, kým sa stránka hydratuje (atribút na <html> z lib/hydratacia.ts). Volať pred prvým klávesom
 * alebo klikom po načítaní stránky – inak by Ctrl K, číslice či klik mohli prísť skôr, než React
 * pripojí obsluhu. Netreba pri testoch so zablokovaným JavaScriptom (tam sa hydratácia nikdy nestane).
 */
export async function pockajNaHydrataciu(page: Page): Promise<void> {
  await page.locator(`html[${ATRIBUT_HYDRATACIE}]`).waitFor({ state: 'attached' })
}

/** `page.goto` a čakanie na hydratáciu. */
export async function otvorStranku(page: Page, url: string, moznosti?: Parameters<Page['goto']>[1]): Promise<Response | null> {
  const odpoved = await page.goto(url, moznosti)
  await pockajNaHydrataciu(page)
  return odpoved
}
