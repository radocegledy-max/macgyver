import { expect, test, type Page } from '@playwright/test'
import { otvorStranku } from './priprava/hydratacia'

// Shell: horná lišta, navigácia medzi trasami, rozcestník pod prekrytím, téma, paleta Ctrl K,
// rozloženie lišty podľa šírky (projekty 1440 / 1024 / 390) a pretáčanie súčtov.

const sirka = (page: Page) => page.viewportSize()?.width ?? 0

/** Viditeľná navigácia „Obrazovky“ (v lište od 1 024 px, pod lištou pod 1 024 px). */
const navigacia = (page: Page) => page.getByRole('navigation', { name: 'Obrazovky' })

const chyby: string[] = []
test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('console', (sprava) => {
    // zámerne zablokované skripty v testoch „bez JavaScriptu“ nie sú chyba aplikácie
    if (sprava.type() === 'error' && !sprava.text().startsWith('Failed to load resource')) chyby.push(sprava.text())
  })
  page.on('pageerror', (chyba) => chyby.push(chyba.message))
})
test.afterEach(() => {
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

test.describe('navigácia', () => {
  test('obrazovky a aria-current; rozcestník ostáva pripojený pod prekrytím', async ({ page }) => {
    await otvorStranku(page, '/')
    const nav = navigacia(page)
    await expect(nav.getByRole('link', { name: 'Rozcestník' })).toHaveAttribute('aria-current', 'page')
    await expect(nav.locator('[aria-current]')).toHaveCount(1)

    // značka priamo na DOM uzle rozcestníka: ak by sa layout (hub) pri navigácii znova pripojil, zmizne
    const rozcestnik = page.locator('[data-rz="hub"]')
    await rozcestnik.evaluate((el) => {
      ;(el as HTMLElement).dataset.znacka = 'povodny'
    })

    await nav.getByRole('link', { name: 'Zhrnutie' }).click()
    await expect(page).toHaveURL('/zhrnutie')
    await expect(page.getByRole('heading', { level: 1, name: 'Zhrnutie' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Zhrnutie' })).toHaveAttribute('aria-current', 'page')
    await expect(nav.getByRole('link', { name: 'Rozcestník' })).not.toHaveAttribute('aria-current', 'page')
    await expect(rozcestnik).toHaveAttribute('data-znacka', 'povodny')
    await expect(page.locator('[data-rz="pod-prekrytim"]')).toHaveAttribute('inert', '')
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden')

    // /zhrnutie → /modul/okna (cez paletu) → / (logo): stále ten istý rozcestník
    await page.keyboard.press('Control+k')
    await page.getByRole('combobox').fill('okna')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/modul/okna')
    await expect(page.getByRole('heading', { level: 1, name: 'Okná' })).toBeVisible()
    await expect(nav.locator('[aria-current]')).toHaveCount(0)
    await expect(rozcestnik).toHaveAttribute('data-znacka', 'povodny')

    await page.getByRole('link', { name: 'rozpočet – späť na rozcestník' }).click()
    await expect(page).toHaveURL('/')
    await expect(rozcestnik).toHaveAttribute('data-znacka', 'povodny')
    await expect(page.locator('[data-rz="pod-prekrytim"]')).not.toHaveAttribute('inert')
    await expect(page.locator('[data-rz="ovl"]')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('')
    await expect(nav.getByRole('link', { name: 'Rozcestník' })).toHaveAttribute('aria-current', 'page')
  })

  test('stránky mimo rozcestníka', async ({ page }) => {
    await otvorStranku(page, '/')
    const nav = navigacia(page)
    // „Nová zákazka“ otvorí formulár na Prehľade zákaziek (aktívne sú Zákazky)
    for (const [odkaz, url, nadpis, aktivny] of [
      ['Výmery', '/vymery', 'Výmery zákazky', 'Výmery'],
      ['Ponuka', '/ponuka', 'Ponuka pre klienta', 'Ponuka'],
      ['Zákazky', '/zakazky', 'Prehľad zákaziek', 'Zákazky'],
      ['Nová zákazka', '/zakazky?nova=1', 'Prehľad zákaziek', 'Zákazky'],
      ['Rozcestník', '/', 'Vyberte konfigurátor', 'Rozcestník'],
    ] as const) {
      await nav.getByRole('link', { name: odkaz }).click()
      await expect(page).toHaveURL(url)
      await expect(page.getByRole('heading', { level: 1, name: nadpis })).toBeAttached()
      await expect(nav.getByRole('link', { name: aktivny })).toHaveAttribute('aria-current', 'page')
      await expect(nav.locator('[aria-current]')).toHaveCount(1)
      if (odkaz === 'Nová zákazka') await expect(page.locator('[data-rz="nova-zakazka"]')).toBeVisible()
    }
  })

  test('priama URL konfigurátora: prekrytie nad rozcestníkom, neznámy kód = 404', async ({ page }) => {
    await otvorStranku(page, '/modul/stavba-praca')
    await expect(page.getByRole('heading', { level: 1, name: 'Stavba – práca' })).toBeVisible()
    await expect(page.getByText('Konfigurátor 01 · Stavebné práce a inštalácie')).toBeVisible()
    await expect(page.locator('[data-rz="hub"]')).toBeAttached()
    await expect(page.locator('[data-rz="ovl"]')).toHaveAttribute('data-g', 'stavba')
    await expect(page).toHaveTitle('Stavba – práca – Rozpočet')

    // prekrytie začína pod celou lištou (pod 768 px aj pod druhým riadkom navigácie)
    const lista = await page.getByRole('banner').boundingBox()
    const prekrytie = await page.locator('[data-rz="ovl"]').boundingBox()
    expect(lista && prekrytie && Math.round(prekrytie.y)).toBe(lista && Math.round(lista.y + lista.height))

    const odpoved = await page.request.get('/modul/neexistuje')
    expect(odpoved.status()).toBe(404)
  })

  test('preskočenie na obsah', async ({ page }) => {
    await otvorStranku(page, '/')
    await page.keyboard.press('Tab')
    const skok = page.getByRole('link', { name: 'Preskočiť na obsah' })
    await expect(skok).toBeFocused()
    await expect(skok).toBeInViewport()
    await page.keyboard.press('Enter')
    await expect(page.locator('#obsah')).toBeFocused()
  })
})

test.describe('téma', () => {
  test('prepnutie uloží cookie a po novom načítaní nebliká', async ({ page, context }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await otvorStranku(page, '/')
    const html = page.locator('html')
    await expect(html).toHaveAttribute('data-theme', 'light')
    const naTmavy = page.getByRole('button', { name: 'Prepnúť na tmavý režim' })
    await expect(naTmavy).toHaveAttribute('aria-pressed', 'false')

    await naTmavy.click()
    await expect(html).toHaveAttribute('data-theme', 'dark')
    const naSvetly = page.getByRole('button', { name: 'Prepnúť na svetlý režim' })
    await expect(naSvetly).toHaveAttribute('aria-pressed', 'true')
    expect((await context.cookies()).find((c) => c.name === 'tema')?.value).toBe('dark')

    // nové načítanie bez JavaScriptu aplikácie: tému aj ikonu (slnko) vykreslí server z cookie
    await page.route('**/_next/static/chunks/**/*.js', (r) => r.abort())
    await page.reload()
    await expect(html).toHaveAttribute('data-theme', 'dark')
    await expect(naSvetly).toBeVisible()
    await expect(naSvetly.locator('svg').nth(0)).toBeHidden()
    await expect(naSvetly.locator('svg').nth(1)).toBeVisible()
  })

  test('bez cookie podľa systému: ikona sa prepne cez CSS ešte pred hydratáciou', async ({ page }) => {
    await page.route('**/_next/static/chunks/**/*.js', (r) => r.abort())
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    const prepinac = page.locator('header button[aria-pressed]')
    await expect(prepinac.locator('svg').nth(0)).toBeHidden()
    await expect(prepinac.locator('svg').nth(1)).toBeVisible()
  })
})

test.describe('paleta Ctrl K', () => {
  test('Ctrl K, hľadanie bez diakritiky „okna“ → 7 Okná, Enter naviguje', async ({ page }) => {
    await otvorStranku(page, '/')
    await page.keyboard.press('Control+k')
    const dialog = page.getByRole('dialog', { name: 'Hľadať' })
    await expect(dialog).toBeVisible()
    const vstup = dialog.getByRole('combobox', { name: 'Hľadať konfigurátor, obrazovku alebo položku' })
    await expect(vstup).toBeFocused()
    // rozpočtár: 18 konfigurátorov, Zhrnutie, Výmery, Ponuka, Prehľad zákaziek, Správa (Cenník na čítanie), Nová zákazka
    await expect(dialog.getByRole('option')).toHaveCount(24)

    await vstup.fill('okna')
    await expect(dialog.getByRole('option')).toHaveCount(1)
    const okna = dialog.getByRole('option', { name: /7\s*Okná\s*Konfigurátor/ })
    await expect(okna).toHaveAttribute('aria-selected', 'true')
    await expect(vstup).toHaveAttribute('aria-activedescendant', (await okna.getAttribute('id')) ?? '')

    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/modul/okna')
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('heading', { level: 1, name: 'Okná' })).toBeVisible()
  })

  test('šípky cyklicky, prázdny výsledok, Esc zavrie a vráti focus', async ({ page }) => {
    await otvorStranku(page, '/')
    const tlacidlo = page.getByRole('button', { name: /Hľadať/ })
    await tlacidlo.click()
    const dialog = page.getByRole('dialog', { name: 'Hľadať' })
    await expect(tlacidlo).toHaveAttribute('aria-expanded', 'true')
    const vybrana = dialog.getByRole('option', { selected: true })
    await expect(vybrana).toContainText('Stavba – práca')

    await page.keyboard.press('ArrowUp')
    await expect(vybrana).toContainText('Nová zákazka – prázdna, zo vzoru, z Excelu, so sprievodcom AI')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await expect(vybrana).toContainText('Stavba – materiál')

    await dialog.getByRole('combobox').fill('xyz')
    await expect(dialog.getByRole('option')).toHaveCount(0)
    await expect(dialog.getByText('Nič sa nenašlo.')).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(tlacidlo).toBeFocused()
    await expect(tlacidlo).toHaveAttribute('aria-expanded', 'false')
  })

  test('Cmd K (Mac), klik na pozadie zavrie, klik na položku naviguje', async ({ page }) => {
    await otvorStranku(page, '/')
    const dialog = page.getByRole('dialog', { name: 'Hľadať' })
    await page.keyboard.press('Meta+k')
    await expect(dialog).toBeVisible()
    await page.mouse.click(5, 5)
    await expect(dialog).toBeHidden()

    await page.keyboard.press('Control+k')
    await dialog.getByRole('option', { name: /Výmery zákazky/ }).click()
    await expect(page).toHaveURL('/vymery')
    await expect(dialog).toBeHidden()
  })
})

test.describe('rozloženie lišty', () => {
  test('mini súčty od 1 360 px (mimo rozcestníka), zákazka od 1 280 px, navigácia pod lištou pod 1 024 px', async ({ page }) => {
    await otvorStranku(page, '/vymery')
    const w = sirka(page)
    const header = page.getByRole('banner')
    const sucty = header.locator('dl')
    const zakazka = header.getByRole('link', { name: /VZOR – s klimatizáciami/ })
    const navVListe = header.locator('nav').first()
    const navPodListou = header.locator('nav').last()
    const hladat = header.getByRole('button', { name: /Hľadať/ })

    if (w >= 1360) {
      await expect(sucty).toBeVisible()
      await expect(sucty).toContainText(/bez DPH\s*66\s131,21\s€/)
      await expect(sucty).toContainText(/s DPH\s*81\s341,39\s€/)
      await expect(sucty).toContainText(/zisk\s*10\s659,20\s€/)
    } else await expect(sucty).toBeHidden()

    if (w >= 1280) await expect(zakazka).toBeVisible()
    else await expect(zakazka).toBeHidden()

    if (w >= 1024) {
      await expect(navVListe).toBeVisible()
      await expect(navPodListou).toBeHidden()
      await expect(hladat.getByText('Ctrl K')).toBeVisible()
      // navigácia sa nezužuje ani pri 1 440 px s mini súčtami – žiadny odkaz nepretečie z lišty ani cez súčty
      const prekryvy = await header.evaluate((h) => {
        const nav = h.querySelector('nav') as HTMLElement
        const odkazy = [...nav.querySelectorAll('a')].map((a) => a.getBoundingClientRect())
        const suctyBox = h.querySelector('dl')?.getBoundingClientRect()
        const posledny = odkazy.at(-1) as DOMRect
        return {
          vnutri: posledny.right <= nav.getBoundingClientRect().right + 0.5,
          suctyOk: !suctyBox || suctyBox.width === 0 || posledny.right <= suctyBox.left,
          sirka: h.firstElementChild ? (h.firstElementChild as HTMLElement).scrollWidth <= (h.firstElementChild as HTMLElement).clientWidth : true,
        }
      })
      expect(prekryvy).toEqual({ vnutri: true, suctyOk: true, sirka: true })
    } else {
      await expect(navVListe).toBeHidden()
      await expect(navPodListou).toBeVisible()
      if (w < 768) await expect(hladat.getByText('Ctrl K')).toBeHidden()
      // druhý riadok sa posúva vodorovne, stránka nie
      expect(await navPodListou.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(w)
    }
    await expect(header.locator('div').first()).toHaveCSS('height', '64px')
  })

  test('rozcestník (výber konfigurátora) mini súčty neukazuje; lišta pri prechode na iné obrazovky neposkočí', async ({ page }) => {
    await otvorStranku(page, '/')
    const header = page.getByRole('banner')
    // súčty sa na rozcestníku nevidia ani ich nečíta čítačka; v texte lišty ani rozcestníka nie je „€“
    await expect(header.locator('dl')).toBeHidden()
    expect(await header.innerText()).not.toContain('€')
    await expect(page.getByRole('heading', { level: 1, name: 'Vyberte konfigurátor' })).toBeVisible()
    const poloha = () =>
      header.evaluate((h) => {
        const box = (el: Element | null | undefined) => (el ? [Math.round(el.getBoundingClientRect().left), Math.round(el.getBoundingClientRect().width)] : null)
        const nav = h.querySelector('nav')
        return {
          vyska: Math.round(h.getBoundingClientRect().height),
          logo: box(h.querySelector('a')),
          zakazka: box(h.querySelector('a[href="/zakazky"]')),
          odkazy: nav && getComputedStyle(nav).display !== 'none' ? [...nav.querySelectorAll('a')].map((a) => box(a)) : null,
          hladat: box(h.querySelector('button[aria-haspopup="dialog"]')),
        }
      })
    const naRozcestniku = await poloha()
    // konfigurátor v prekrytí (súčty sa ukážu na tom istom mieste) a obyčajná obrazovka
    await page.locator('[data-rz="hub"] [data-tile="7"]').click()
    await expect(page).toHaveURL('/modul/okna')
    if (sirka(page) >= 1360) await expect(header.locator('dl')).toBeVisible()
    expect(await poloha()).toEqual(naRozcestniku)
    await page.getByRole('button', { name: /^Rozcestník/ }).click()
    await expect(page).toHaveURL('/')
    await expect(header.locator('dl')).toBeHidden()
    expect(await poloha()).toEqual(naRozcestniku)
    await navigacia(page).getByRole('link', { name: 'Výmery' }).click()
    await expect(page).toHaveURL('/vymery')
    expect(await poloha()).toEqual(naRozcestniku)
  })

  test('medzi 1 280 a 1 360 px: zákazka áno, mini súčty nie', async ({ page }) => {
    test.skip(sirka(page) < 1280, 'iba desktopový projekt')
    await page.setViewportSize({ width: 1300, height: 900 })
    await otvorStranku(page, '/')
    await expect(page.locator('header dl')).toBeHidden()
    await expect(page.locator('header').getByRole('link', { name: /VZOR – s klimatizáciami/ })).toBeVisible()
  })
})

test.describe('pretáčanie súčtov v lište', () => {
  for (const pohyb of ['no-preference', 'reduce'] as const) {
    test(`prefers-reduced-motion: ${pohyb}`, async ({ page }) => {
      test.skip(sirka(page) < 1360, 'mini súčty sú iba od 1 360 px')
      await page.emulateMedia({ reducedMotion: pohyb })
      await page.addInitScript(() => {
        window.__rzE2E = true
      })
      // mimo rozcestníka (tam sa súčty neukazujú)
      await otvorStranku(page, '/vymery')
      await page.waitForFunction(() => typeof window.__rzE2E === 'object')

      const suma = page.locator('header dl dd').first()
      await expect(suma).toHaveText(/66\s131,21\s€/)
      // všetky texty, ktoré prvok počas zmeny ukázal
      await suma.evaluate((el) => {
        const texty: string[] = []
        ;(window as unknown as { __texty: string[] }).__texty = texty
        new MutationObserver(() => texty.push(el.textContent ?? '')).observe(el, { characterData: true, childList: true, subtree: true })
      })
      await page.evaluate(() => {
        const hacik = window.__rzE2E
        if (typeof hacik === 'object') hacik.nastavSumy({ bezDph: '70000.00', sDph: '86100.00', zisk: '13868.79' })
      })
      await expect(suma).toHaveText(/70\s000,00\s€/)
      await page.waitForTimeout(400)
      const texty = await page.evaluate(() => (window as unknown as { __texty: string[] }).__texty)
      const medzihodnoty = texty.filter((t) => !/70\s000,00/.test(t) && !/66\s131,21/.test(t))
      if (pohyb === 'reduce') {
        expect(texty.length).toBeGreaterThan(0)
        expect(medzihodnoty).toEqual([])
      } else {
        expect(medzihodnoty.length).toBeGreaterThan(0)
      }
      await expect(suma).toHaveText(/70\s000,00\s€/)
    })
  }
})
