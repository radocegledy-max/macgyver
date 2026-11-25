import type { Page } from '@playwright/test'
import { otvorStranku } from './priprava/hydratacia'
import { nazovZakazky, otvorZakazku, prihlasenyAko, upracZakazky, zalozZakazku } from './priprava/k4'
import { sledujChyby } from './priprava/k4-sprava'
import { zalozSVolbami } from './priprava/k7-integracie'
import { expect, test } from './priprava/test'

/**
 * Príkazová paleta Ctrl K (Vzhľad B §4.8; výsledky v skupinách so štítkom): na začiatku Zákazky a Nová zákazka, v otvorenej zákazke jej štyri kroky
 * a zapnuté konfigurátory; pri hľadaní obrazovky Správy po skupinách menu („Správa · Cenník“ …), Môj účet a Odhlásiť
 * sa. Rozcestník ani Zhrnutie v nej nie sú. Ovládanie klávesnicou (šípky dookola, Enter, Esc s návratom focusu),
 * Čitateľ bez Novej zákazky a Správy.
 */

const ZAKLAD = 'E2E K4 Paleta'
const ZAKLAD_K7 = 'E2E K7 Paleta'
const paleta = (page: Page) => page.getByRole('dialog', { name: 'Hľadať' })
const pole = (page: Page) => paleta(page).getByRole('combobox')
const moznosti = (page: Page) => paleta(page).getByRole('option')

async function otvorPaletu(page: Page) {
  await page.keyboard.press('Control+k')
  await expect(paleta(page)).toBeVisible()
  await expect(pole(page)).toBeFocused()
}

test.afterAll(() => upracZakazky(ZAKLAD))

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('mimo zákazky: Zákazky a Nová zákazka; hľadanie nájde Správu po skupinách, Môj účet a Odhlásiť sa', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorStranku(page, '/sprava/cennik')
    const predtym = page.getByRole('button', { name: 'Pridať položku' })
    await predtym.focus()
    await otvorPaletu(page)
    await expect(moznosti(page).first()).toContainText('Zákazky')
    await expect(paleta(page).getByRole('option', { name: /Nová zákazka/ })).toHaveCount(1)
    await expect(paleta(page).getByRole('option', { name: /Zhrnutie|Rozcestník/ })).toHaveCount(0)

    await pole(page).fill('sprava')
    // výsledky v skupinách so štítkom (Vzhľad B): obrazovky Správy sú jedna skupina
    await expect(paleta(page).getByRole('group', { name: 'Správa' }).getByRole('option')).toHaveCount(9)
    await expect(moznosti(page)).toHaveText([
      /Položky a ceny/,
      /Dodávatelia/,
      /Ceny a prirážky/,
      /Konfigurátory/,
      /Jednotky a miestnosti/,
      /Firmy a ponuka/,
      /Používatelia/,
      /Agent/,
      /História zmien/,
    ])
    if (test.info().project.name === 'desk-1440') {
      await expect(moznosti(page).first()).toContainText('Správa · Cenník')
      await expect(moznosti(page).nth(5)).toContainText('Správa · Firma')
    }
    await pole(page).fill('ucet')
    await expect(moznosti(page)).toHaveText([/Môj účet/])
    await pole(page).fill('odhlas')
    await expect(moznosti(page)).toHaveText([/Odhlásiť sa/])
    await pole(page).fill('xyzzy')
    await expect(paleta(page).getByRole('status')).toContainText('Nič sa nenašlo')

    // Esc zavrie a vráti focus tam, kde bol
    await page.keyboard.press('Escape')
    await expect(paleta(page)).toBeHidden()
    await expect(predtym).toBeFocused()

    // výber Enterom otvorí obrazovku Správy
    await otvorPaletu(page)
    await pole(page).fill('jednotky')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/sprava\/ciselniky$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Jednotky a miestnosti' })).toBeVisible()
    expect(chyby).toEqual([])
  })

  test('v zákazke: štyri kroky a zapnuté konfigurátory; šípky dookola, Enter otvorí krok', async ({ page }, testInfo) => {
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
    await otvorZakazku(page, id)
    await otvorPaletu(page)
    await expect(paleta(page).getByRole('group')).toHaveText([/^Kroky zákazky/, /^Konfigurátory zákazky/, /^Zákazky/])
    await expect(moznosti(page).first()).toHaveCSS('min-height', '44px')
    const texty = await moznosti(page).allTextContents()
    expect(texty.slice(0, 4).map((t) => t.replace(/Krok zákazky$/, '').trim())).toEqual(['1Konfigurátory', '2Výmery', '3Skladanie', '4Ponuka'])
    // prázdna testovacia zákazka má zapnutých 18 konfigurátorov – za krokmi idú v poradí skladania
    await expect(paleta(page).getByRole('option', { name: /^Stavba – práca/ })).toHaveCount(1)
    await pole(page).fill('krok')
    await expect(moznosti(page)).toHaveCount(4)
    await expect(moznosti(page).first()).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('ArrowUp')
    await expect(moznosti(page).nth(3)).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('ArrowDown')
    await expect(moznosti(page).first()).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/vymery$/)
  })
})

test.describe('dynamický konfigurátor', () => {
  test.afterAll(() => upracZakazky(ZAKLAD_K7))

  test('generovaný riadok otvorí krok svojho výskytu; dlaždica „Dlažba“ otvorí krok Podlahy', async ({ page }, testInfo) => {
    const chyby = sledujChyby(page)
    const id = await zalozSVolbami(nazovZakazky(ZAKLAD_K7, testInfo))
    await otvorZakazku(page, id)
    // generovaný riadok (položka) z kroku 1 – konfigurátor sa otvorí na kroku jeho výskytu (Maľovanie = 6) a výskyt
    // prevezme obrazovka dynamického konfigurátora
    await otvorPaletu(page)
    await pole(page).fill('maľovanie – biela')
    const polozky = paleta(page).getByRole('group', { name: 'Položky konfigurátorov' })
    await expect(polozky.getByRole('option')).toHaveCount(1)
    await polozky.getByRole('option').click()
    await expect(page).toHaveURL(/\/modul\/stavba-praca\?krok=6$/)
    // dlaždica (skupina „Dlaždice konfigurátorov“; druh „Dlaždica · Stavba – práca“ je pod 640 px skrytý) – hľadá sa aj
    // podľa kroku; otvorí krok Podlahy aj z otvoreného konfigurátora
    await otvorPaletu(page)
    await pole(page).fill('dlažba')
    const dlazdice = paleta(page).getByRole('group', { name: 'Dlaždice konfigurátorov' })
    await expect(dlazdice.getByRole('option')).toHaveCount(1)
    await expect(dlazdice.getByRole('option')).toContainText(/01\s*Dlažba/)
    await dlazdice.getByRole('option').click()
    await expect(page).toHaveURL(/\/modul\/stavba-praca\?krok=4$/)
    await otvorPaletu(page)
    await pole(page).fill('podlahy')
    await expect(paleta(page).getByRole('group', { name: 'Dlaždice konfigurátorov' }).getByRole('option')).toHaveText([/Plávajúca podlaha/, /Dlažba/])
    expect(chyby).toEqual([])
  })
})

test.describe('Len na čítanie', () => {
  test.use(prihlasenyAko('citatel'))

  test('bez Novej zákazky a bez obrazoviek Správy', async ({ page }) => {
    await otvorStranku(page, '/zakazky')
    await otvorPaletu(page)
    await expect(paleta(page).getByRole('option', { name: /Nová zákazka/ })).toHaveCount(0)
    await pole(page).fill('sprava')
    await expect(paleta(page).getByRole('status')).toContainText('Nič sa nenašlo')
    await pole(page).fill('ucet')
    await expect(moznosti(page)).toHaveText([/Môj účet/])
  })
})
