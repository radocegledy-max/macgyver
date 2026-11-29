import { bocnyPanel, hlavnaNavigacia, jeMobil, otvorPanel, ponukaUctu, prihlasenyAko, ram, tlacidloPonuky, zasuvka } from './priprava/k4'
import { navigaciaSpravy, prejdiVPaneliSpravy, skupinaSpravy, SKUPINY_SPRAVY_ADMINA, zavriZasuvkuAkTreba } from './priprava/k4-nastavenia'
import { overBezPretecenia, sledujChyby } from './priprava/k4-sprava'
import { otvorStranku } from './priprava/hydratacia'
import { expect, test } from './priprava/test'

/**
 * Rám Správy vo Vzhľade B (§3, §4.7): Správa nemá vlastné menu – jej obrazovky sú v bočnom paneli (pod 1 024 px
 * v zásuvke hornej lišty) v troch skupinách (Cenník · Konfigurátory · Firma) podľa roly, aktuálna obrazovka má
 * `aria-current="page"`. Úvod `/sprava` presmeruje na Položky a ceny, rám je mimo zákazky (žiadny názov ani suma
 * zákazky), staré adresy Nastavení presmerujú a Čitateľ Správu nevidí.
 */

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('Správa z bočného panela: úvod presmeruje na Položky a ceny, skupiny v paneli, aria-current, bez zákazky v ráme', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorStranku(page, '/zakazky')
    await (await navigaciaSpravy(page)).getByRole('link', { name: 'Správa', exact: true }).click()
    await expect(page).toHaveURL(/\/sprava\/cennik$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Položky a ceny' })).toBeVisible()
    await expect(ram(page)).toHaveAttribute('data-stav', 'mimo')
    await expect(page.locator('[data-rz="bocny-panel"] [data-rz="zakazka-spolu"], [data-rz="bocny-panel"] [data-rz="nazov-zakazky"]')).toHaveCount(0)

    const nav = await navigaciaSpravy(page)
    for (const [skupina, obrazovky] of SKUPINY_SPRAVY_ADMINA) {
      await expect(skupinaSpravy(nav, skupina).getByRole('link')).toHaveText([...obrazovky])
    }
    await expect(nav.getByRole('link', { name: 'Položky a ceny' })).toHaveAttribute('aria-current', 'page')
    // Správa je časť, v ktorej som (nie práve otvorená stránka) – bez aria-current
    await expect(nav.getByRole('link', { name: 'Správa', exact: true })).not.toHaveAttribute('aria-current', /.+/)
    await zavriZasuvkuAkTreba(page)

    // prechod v paneli (na mobile cez zásuvku) a aktuálna obrazovka
    await prejdiVPaneliSpravy(page, 'Jednotky a miestnosti')
    await expect(page).toHaveURL(/\/sprava\/ciselniky$/)
    const nav2 = await navigaciaSpravy(page)
    await expect(nav2.getByRole('link', { name: 'Jednotky a miestnosti' })).toHaveAttribute('aria-current', 'page')
    await expect(nav2.getByRole('link', { name: 'Položky a ceny' })).not.toHaveAttribute('aria-current', /.+/)
    await zavriZasuvkuAkTreba(page)
    await expect(ram(page)).toHaveAttribute('data-stav', 'mimo')
    await overBezPretecenia(page)
    expect(chyby).toEqual([])
  })

  test('od 1 024 px je menu Správy panel vľavo od obsahu; na mobile v zásuvke, výber ju zavrie', async ({ page }) => {
    await otvorStranku(page, '/sprava/dodavatelia')
    if (!jeMobil(page)) {
      await expect(tlacidloPonuky(page)).toBeHidden()
      const nav = hlavnaNavigacia(bocnyPanel(page))
      await expect(nav.getByRole('link', { name: 'Dodávatelia' })).toBeVisible()
      const panel = await bocnyPanel(page).boundingBox()
      const nadpis = await page.getByRole('heading', { level: 1 }).boundingBox()
      expect(panel && nadpis && panel.x + panel.width <= nadpis.x).toBe(true)
      return
    }
    // mobil: v hornej lište iba tlačidlo Ponuka – menu Správy je v zásuvke
    await expect(skupinaSpravy(page.locator('body'), 'Cenník')).toBeHidden()
    const nav = await navigaciaSpravy(page)
    await expect(zasuvka(page)).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Dodávatelia' })).toHaveAttribute('aria-current', 'page')
    await nav.getByRole('link', { name: 'Konfigurátory', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Konfigurátory' })).toBeVisible()
    await expect(zasuvka(page)).toHaveCount(0)
    await overBezPretecenia(page)
  })

  test('menu klávesnicou: Tab prejde odkazy panela, Enter otvorí obrazovku', async ({ page }) => {
    test.skip(test.info().project.name !== 'desk-1440', 'klávesnica v bočnom paneli')
    await otvorStranku(page, '/sprava/cennik')
    const nav = hlavnaNavigacia(bocnyPanel(page))
    const odkaz = nav.getByRole('link', { name: 'Ceny a prirážky' })
    await odkaz.focus()
    await page.keyboard.press('Tab')
    await expect(nav.getByRole('link', { name: 'Konfigurátory', exact: true })).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(odkaz).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1, name: 'Ceny a prirážky' })).toBeVisible()
    await expect(odkaz).toHaveAttribute('aria-current', 'page')
  })

  test('staré adresy Nastavení a sekcií presmerujú na nové miesta v Správe', async ({ page }) => {
    test.skip(test.info().project.name !== 'desk-1440', 'presmerovanie nezávisí od šírky')
    await otvorStranku(page, '/nastavenia')
    await expect(page).toHaveURL(/\/sprava\/firma$/)
    await otvorStranku(page, '/nastavenia/pouzivatelia')
    await expect(page).toHaveURL(/\/sprava\/pouzivatelia$/)
    await otvorStranku(page, '/nastavenia/ai')
    await expect(page).toHaveURL(/\/sprava\/agent\?zalozka=ai$/)
    // Správa → AI je od kola k10 záložka „AI a kredit“ obrazovky Agent
    await otvorStranku(page, '/sprava/ai')
    await expect(page).toHaveURL(/\/sprava\/agent\?zalozka=ai$/)
    await expect(page.getByRole('tab', { name: 'AI a kredit' })).toHaveAttribute('aria-selected', 'true')
    await otvorStranku(page, '/nastavenia/nieco-ine')
    await expect(page).toHaveURL(/\/sprava\/cennik$/)
    await otvorStranku(page, '/sprava/ciselniky?ciselnik=sekcie&konfigurator=okna')
    await expect(page).toHaveURL(/\/sprava\/konfiguratory\/okna\?zalozka=kroky$/)
    // Okná majú dlaždice – sekcie sú záložka „Sekcie ponuky“ (kolo k21 B4)
    await expect(page.getByRole('tab', { name: 'Sekcie ponuky' })).toHaveAttribute('aria-selected', 'true')
  })
})

test.describe('Rozpočtár', () => {
  test.use(prihlasenyAko('rozpoctar'))

  test('panel iba s obrazovkami na čítanie; ostatné adresy „Nemáte oprávnenie“', async ({ page }) => {
    await otvorStranku(page, '/sprava')
    await expect(page).toHaveURL(/\/sprava\/cennik$/)
    const nav = await navigaciaSpravy(page)
    await expect(skupinaSpravy(nav, 'Cenník').getByRole('link')).toHaveText(['Položky a ceny', 'Dodávatelia'])
    await expect(skupinaSpravy(nav, 'Konfigurátory').getByRole('link')).toHaveText(['Jednotky a miestnosti'])
    await expect(skupinaSpravy(nav, 'Firma')).toHaveCount(0)
    await zavriZasuvkuAkTreba(page)
    for (const adresa of ['/sprava/ceny', '/sprava/konfiguratory', '/sprava/konfiguratory/okna', '/sprava/firma', '/sprava/pouzivatelia', '/sprava/ai', '/sprava/agent', '/sprava/historia']) {
      await otvorStranku(page, adresa)
      await expect(page.locator('[data-rz="bez-opravnenia"]')).toContainText('Nemáte oprávnenie')
    }
  })
})

test.describe('Len na čítanie', () => {
  test.use(prihlasenyAko('citatel'))

  test('Správa nie je v paneli ani v ponuke účtu; adresy Správy ukážu „Nemáte oprávnenie“ bez menu Správy', async ({ page }) => {
    await otvorStranku(page, '/zakazky')
    const nav = await navigaciaSpravy(page)
    await expect(nav.getByRole('link', { name: 'Zákazky', exact: true })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Správa' })).toHaveCount(0)
    await ponukaUctu(page).click()
    await expect(page.getByRole('menuitem', { name: /Správa/ })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await zavriZasuvkuAkTreba(page)
    for (const adresa of ['/sprava', '/sprava/cennik', '/sprava/ciselniky', '/sprava/dodavatelia']) {
      await otvorStranku(page, adresa)
      await expect(page.locator('[data-rz="bez-opravnenia"]')).toContainText('Nemáte oprávnenie')
      await expect(skupinaSpravy(await otvorPanel(page), 'Cenník')).toHaveCount(0)
      await zavriZasuvkuAkTreba(page)
    }
  })
})
