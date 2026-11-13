import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Potvrdenie ako modálny `alertdialog` (components/ui/Potvrdenie.tsx): `aria-modal`, názov z otázky a popis
 * z vysvetlenia, focus na prvom tlačidle (ako doteraz) a pasca focusu – Tab prejde tlačidlá a z posledného sa vráti
 * na prvé, Shift+Tab z prvého ide na posledné. Na konci je focus znova na prvom tlačidle.
 */
export async function overModalnePotvrdenie(
  page: Page,
  potvrdenie: Locator,
  o: { nazov: string | RegExp; popis?: string | RegExp; tlacidla: readonly [string, ...string[]] },
): Promise<void> {
  await expect(potvrdenie).toBeVisible()
  await expect(potvrdenie).toHaveAttribute('aria-modal', 'true')
  await expect(potvrdenie).toHaveAccessibleName(o.nazov)
  if (o.popis !== undefined) await expect(potvrdenie).toHaveAccessibleDescription(o.popis)
  const tlacidlo = (nazov: string) => potvrdenie.getByRole('button', { name: nazov, exact: true })
  const [prve] = o.tlacidla
  const posledne = o.tlacidla[o.tlacidla.length - 1] as string
  await expect(tlacidlo(prve)).toBeFocused()
  for (const nazov of [...o.tlacidla.slice(1), prve]) {
    await page.keyboard.press('Tab')
    await expect(tlacidlo(nazov)).toBeFocused()
  }
  await page.keyboard.press('Shift+Tab')
  await expect(tlacidlo(posledne)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(tlacidlo(prve)).toBeFocused()
}
