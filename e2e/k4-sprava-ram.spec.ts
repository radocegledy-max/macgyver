import { prihlasenyAko, hornaLista, ponukaUctu } from './priprava/k4'
import { menuSpravy, overBezPretecenia, prejdiVMenuSpravy, rozbalMenuSpravy, sledujChyby } from './priprava/k4-sprava'
import { otvorStranku } from './priprava/hydratacia'
import { expect, test } from './priprava/test'

/**
 * Rám Správy (Koncept 3 §4.7): menu v troch tichých skupinách (Cenník · Konfigurátory · Firma) podľa roly, na mobile
 * jedno tlačidlo „Správa: …“ s rozbaľovacím menu, úvod `/sprava` presmeruje na Položky a ceny, horná lišta je mimo
 * zákazky (žiadny názov ani suma zákazky), staré adresy Nastavení presmerujú a Čitateľ Správu nevidí.
 */

const SKUPINY_ADMINA = [
  ['Cenník', ['Položky a ceny', 'Dodávatelia', 'Ceny a prirážky']],
  ['Konfigurátory', ['Konfigurátory', 'Jednotky a miestnosti']],
  ['Firma', ['Firma a ponuka', 'Používatelia', 'AI', 'História zmien']],
] as const

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('Správa z hornej lišty: úvod presmeruje na Položky a ceny, menu v troch skupinách, aria-current, bez zákazky v lište', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorStranku(page, '/zakazky')
    await hornaLista(page).getByRole('link', { name: 'Správa' }).click()
    await expect(page).toHaveURL(/\/sprava\/cennik$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Položky a ceny' })).toBeVisible()
    await expect(hornaLista(page)).toHaveAttribute('data-stav', 'mimo')
    await expect(hornaLista(page).locator('[data-rz="zakazka-spolu"], [data-rz="nazov-zakazky"]')).toHaveCount(0)
    await expect(hornaLista(page).getByRole('link', { name: 'Správa' })).toHaveAttribute('aria-current', 'page')

    await rozbalMenuSpravy(page)
    for (const [skupina, obrazovky] of SKUPINY_ADMINA) {
      const zoznam = menuSpravy(page).getByRole('list', { name: skupina })
      await expect(zoznam.getByRole('link')).toHaveText([...obrazovky])
    }
    await expect(menuSpravy(page).getByRole('link', { name: 'Položky a ceny' })).toHaveAttribute('aria-current', 'page')

    // prechod v menu (na mobile cez rozbaľovač) a aktuálna obrazovka
    await prejdiVMenuSpravy(page, 'Jednotky a miestnosti')
    await expect(page).toHaveURL(/\/sprava\/ciselniky$/)
    await rozbalMenuSpravy(page)
    await expect(menuSpravy(page).getByRole('link', { name: 'Jednotky a miestnosti' })).toHaveAttribute('aria-current', 'page')
    await expect(hornaLista(page)).toHaveAttribute('data-stav', 'mimo')
    await overBezPretecenia(page)
    expect(chyby).toEqual([])
  })

  test('na mobile je menu jedno tlačidlo nad obsahom: rozbalí sa, výber ho zbalí; od 1 024 px stĺpec vľavo', async ({ page }) => {
    await otvorStranku(page, '/sprava/dodavatelia')
    const tlacidlo = menuSpravy(page).getByRole('button', { name: /^Správa:/ })
    const sirka = page.viewportSize()?.width ?? 0
    if (sirka >= 1024) {
      await expect(tlacidlo).toBeHidden()
      await expect(menuSpravy(page).getByRole('link', { name: 'Dodávatelia' })).toBeVisible()
      const menu = await menuSpravy(page).boundingBox()
      const nadpis = await page.getByRole('heading', { level: 1 }).boundingBox()
      expect(menu && nadpis && menu.x + menu.width <= nadpis.x).toBe(true)
      return
    }
    await expect(tlacidlo).toBeVisible()
    await expect(tlacidlo).toHaveText(/Správa:\s*Dodávatelia/)
    await expect(tlacidlo).toHaveAttribute('aria-expanded', 'false')
    await expect(menuSpravy(page).getByRole('link', { name: 'Položky a ceny' })).toBeHidden()
    await tlacidlo.click()
    await expect(tlacidlo).toHaveAttribute('aria-expanded', 'true')
    await menuSpravy(page).getByRole('link', { name: 'Konfigurátory', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Konfigurátory' })).toBeVisible()
    await expect(tlacidlo).toHaveAttribute('aria-expanded', 'false')
    await expect(tlacidlo).toHaveText(/Správa:\s*Konfigurátory/)
    await overBezPretecenia(page)
  })

  test('menu klávesnicou: Tab prejde odkazy menu, Enter otvorí obrazovku', async ({ page }) => {
    test.skip(test.info().project.name !== 'desk-1440', 'klávesnica v stĺpci menu')
    await otvorStranku(page, '/sprava/cennik')
    const odkaz = menuSpravy(page).getByRole('link', { name: 'Ceny a prirážky' })
    await odkaz.focus()
    await page.keyboard.press('Tab')
    await expect(menuSpravy(page).getByRole('link', { name: 'Konfigurátory', exact: true })).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(odkaz).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1, name: 'Ceny a prirážky' })).toBeVisible()
  })

  test('staré adresy Nastavení a sekcií presmerujú na nové miesta v Správe', async ({ page }) => {
    test.skip(test.info().project.name !== 'desk-1440', 'presmerovanie nezávisí od šírky')
    await otvorStranku(page, '/nastavenia')
    await expect(page).toHaveURL(/\/sprava\/firma$/)
    await otvorStranku(page, '/nastavenia/pouzivatelia')
    await expect(page).toHaveURL(/\/sprava\/pouzivatelia$/)
    await otvorStranku(page, '/nastavenia/ai')
    await expect(page).toHaveURL(/\/sprava\/ai$/)
    await otvorStranku(page, '/nastavenia/nieco-ine')
    await expect(page).toHaveURL(/\/sprava\/cennik$/)
    await otvorStranku(page, '/sprava/ciselniky?ciselnik=sekcie&konfigurator=okna')
    await expect(page).toHaveURL(/\/sprava\/konfiguratory\/okna\?zalozka=kroky$/)
    await expect(page.getByRole('tab', { name: 'Kroky' })).toHaveAttribute('aria-selected', 'true')
  })
})

test.describe('Rozpočtár', () => {
  test.use(prihlasenyAko('rozpoctar'))

  test('menu iba s obrazovkami na čítanie; ostatné adresy „Nemáte oprávnenie“', async ({ page }) => {
    await otvorStranku(page, '/sprava')
    await expect(page).toHaveURL(/\/sprava\/cennik$/)
    await rozbalMenuSpravy(page)
    await expect(menuSpravy(page).getByRole('list', { name: 'Cenník' }).getByRole('link')).toHaveText(['Položky a ceny', 'Dodávatelia'])
    await expect(menuSpravy(page).getByRole('list', { name: 'Konfigurátory' }).getByRole('link')).toHaveText(['Jednotky a miestnosti'])
    await expect(menuSpravy(page).getByRole('list', { name: 'Firma' })).toHaveCount(0)
    for (const adresa of ['/sprava/ceny', '/sprava/konfiguratory', '/sprava/konfiguratory/okna', '/sprava/firma', '/sprava/pouzivatelia', '/sprava/ai', '/sprava/historia']) {
      await otvorStranku(page, adresa)
      await expect(page.locator('[data-rz="bez-opravnenia"]')).toContainText('Nemáte oprávnenie')
    }
  })
})

test.describe('Len na čítanie', () => {
  test.use(prihlasenyAko('citatel'))

  test('Správa nie je v lište ani v ponuke účtu; adresy Správy ukážu „Nemáte oprávnenie“ bez menu', async ({ page }) => {
    await otvorStranku(page, '/zakazky')
    await expect(hornaLista(page).getByRole('link', { name: 'Správa' })).toHaveCount(0)
    await ponukaUctu(page).click()
    await expect(page.getByRole('menuitem', { name: /Správa/ })).toHaveCount(0)
    await page.keyboard.press('Escape')
    for (const adresa of ['/sprava', '/sprava/cennik', '/sprava/ciselniky', '/sprava/dodavatelia']) {
      await otvorStranku(page, adresa)
      await expect(page.locator('[data-rz="bez-opravnenia"]')).toContainText('Nemáte oprávnenie')
      await expect(menuSpravy(page)).toHaveCount(0)
    }
  })
})
