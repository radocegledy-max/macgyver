import { expect, test, type Page } from '@playwright/test'
import { otvorStranku } from './priprava/hydratacia'
import { otvorTabulku } from './priprava/modul'

// Rozcestník: hodnoty z enginu, rozloženie 1440 / 1024 / 390, filtre a hľadanie, klávesnica, prechod
// dlaždica ↔ konfigurátor (klik, Esc, Späť v prehliadači), obmedzený pohyb a 3D maketa.

const sirka = (page: Page) => page.viewportSize()?.width ?? 0
const NB = '[\\s\\u00A0]'
const suma = (text: string) => new RegExp(text.replaceAll(' ', NB))

const chyby: string[] = []
const poziadavky: string[] = []
test.beforeEach(async ({ page }) => {
  chyby.length = 0
  poziadavky.length = 0
  page.on('console', (sprava) => {
    if (sprava.type() === 'error') chyby.push(sprava.text())
  })
  page.on('pageerror', (chyba) => chyby.push(chyba.message))
  page.on('request', (r) => poziadavky.push(r.url()))
})
test.afterEach(async ({ baseURL }) => {
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
  const povod = new URL(baseURL ?? '').origin
  const cudzie = poziadavky.filter((u) => !u.startsWith('data:') && !u.startsWith('blob:') && new URL(u).origin !== povod)
  expect(cudzie, 'požiadavky na cudzie domény').toEqual([])
  // prototyp odkazoval na assety cez cestu „_blob/<id>“; v aplikácii nesmie byť ani jeden taký odkaz
  expect(poziadavky.filter((u) => u.includes(`/_${'blob'}/`)), 'odkazy na blob prototypu').toEqual([])
})

const dlazdica = (page: Page, cislo: number) => page.locator(`[data-rz="hub"] [data-tile="${cislo}"]`)

test.describe('hodnoty z enginu', () => {
  test('hero: suma, štítky a rozdelenie podľa skupín', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorStranku(page, '/')
    const hero = page.locator('[data-rz="hero"]')
    await expect(hero).toContainText('Zákazka VZOR – s klimatizáciami · verzia 1')
    await expect(page.locator('[data-rz="hero-sum"]')).toHaveText(suma('66 131,21 €'))
    const stitky = hero.locator('ul').first().locator('li')
    await expect(stitky).toHaveText([suma('s DPH 23 %81 341,39 €'), suma('zisk10 659,20 €'), suma('prirážka19,2 %'), suma('marža16,1 %')])
    await expect(hero.getByRole('img', { name: /Stavebné práce a inštalácie 25,6.%, Povrchy, okná a dvere 17,2.%/ })).toBeVisible()
    await expect(hero.locator('li[data-g="interier"]')).toContainText(suma('36 027,83 €'))
    await expect(page.locator('h1')).toHaveText('Rozcestník')
  })

  test('Zostáva doriešiť a stavy dlaždíc podľa enginu (R8)', async ({ page }) => {
    await otvorStranku(page, '/')
    const karta = page.locator('[data-rz="todo"]')
    await expect(karta).toContainText('11 z 18 bez upozornení')
    await expect(karta.getByRole('img', { name: '11 z 18 konfigurátorov bez upozornení' })).toBeAttached()
    await expect(karta.getByRole('button')).toHaveCount(7)
    await expect(karta.getByRole('button').first()).toContainText(suma('Stavba – práca4 položky bez ceny'))
    // prístupný názov = viditeľný text dlaždice v jeho poradí (R44, WCAG 2.5.3), bez aria-label
    await expect(dlazdica(page, 1)).not.toHaveAttribute('aria-label')
    await expect(dlazdica(page, 1)).toHaveAccessibleName(suma('^01 13,4 % zákazky Stavba – práca 8 893,58 € 4 bez ceny$'))
    await expect(dlazdica(page, 2)).toContainText(suma('46 bez ceny'))
    await expect(dlazdica(page, 17)).toContainText('chýbajú množstvá')
    await expect(dlazdica(page, 3)).toContainText('Hotové')
    await expect(dlazdica(page, 19)).toHaveAccessibleName(suma('^Súhrn zákazky Zhrnutie Spolu bez DPH 66 131,21 € s DPH 81 341,39 € · zisk 10 659,20 €$'))
  })
})

test.describe('rozloženie', () => {
  test('počet dlaždíc a stĺpcov (5 / 3 / 1), Zhrnutie cez dva stĺpce od 1 024 px', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorStranku(page, '/')
    await expect(page.locator('[data-rz="hub"] [data-tile]')).toHaveCount(19)
    const w = sirka(page)
    const stlpce = await page
      .locator('[data-group="stavba"] [data-tile]')
      .evaluateAll((el) => new Set(el.map((x) => Math.round(x.getBoundingClientRect().left))).size)
    expect(stlpce).toBe(w >= 1280 ? 5 : w >= 1024 ? 3 : 1)
    const z = await dlazdica(page, 19).boundingBox()
    const d = await dlazdica(page, 18).boundingBox()
    if (w >= 1024) expect(z && d && z.width > d.width * 1.9).toBe(true)
    else expect(z && d && Math.round(z.width)).toBe(d && Math.round(d.width))
    // stránka sa vodorovne neposúva
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(w)
  })
})

test.describe('filtre a hľadanie (§5.7)', () => {
  test('počty, filter Hotové, „okna“ → 7 Okná, „xyz“ → prázdny stav', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorStranku(page, '/')
    const filtre = page.getByRole('group', { name: 'Filter konfigurátorov' })
    await expect(filtre.getByRole('button')).toHaveText([/Všetky\s*18/, /Rozpracované\s*7/, /S upozornením\s*7/, /Hotové\s*11/])
    await expect(filtre.getByRole('button', { name: /Všetky/ })).toHaveAttribute('aria-pressed', 'true')

    await filtre.getByRole('button', { name: /Hotové/ }).click()
    await expect(filtre.getByRole('button', { name: /Hotové/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('[data-rz="hub"] [data-tile]')).toHaveCount(11)
    await expect(dlazdica(page, 19)).toHaveCount(0)
    await filtre.getByRole('button', { name: /Všetky/ }).click()

    const hladanie = page.getByRole('searchbox', { name: 'Hľadať konfigurátor' })
    await hladanie.fill('okna')
    await expect(page.locator('[data-rz="hub"] [data-tile]')).toHaveCount(1)
    await expect(dlazdica(page, 7)).toContainText('Okná')
    await expect(page.locator('[data-group]')).toHaveCount(1)

    await hladanie.fill('xyz')
    await expect(page.locator('[data-rz="hub"] [data-tile]')).toHaveCount(0)
    await expect(page.getByRole('status').filter({ hasText: 'Filtru nezodpovedá žiadny konfigurátor.' })).toBeVisible()
  })
})

test.describe('klávesnica (§5.9)', () => {
  test('číslice otvoria modul, Esc ho zavrie a focus sa vráti na dlaždicu', async ({ page }) => {
    await otvorStranku(page, '/')
    await page.keyboard.press('7')
    await expect(page).toHaveURL('/modul/okna')
    await expect(page.getByRole('heading', { level: 1, name: 'Okná' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Rozcestník/ })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL('/')
    await expect(page.locator('[data-rz="ovl"]')).toHaveCount(0)
    await expect(dlazdica(page, 7)).toBeFocused()

    // „1“ čaká na druhú číslicu: 1 + 3 = 13
    await page.keyboard.press('1')
    await page.keyboard.press('3')
    await expect(page).toHaveURL('/modul/vstavany-nabytok')
    await page.keyboard.press('Escape')
    await expect(dlazdica(page, 13)).toBeFocused()

    // v poli hľadania sa číslice píšu, modul sa neotvorí
    await page.getByRole('searchbox', { name: 'Hľadať konfigurátor' }).fill('')
    await page.getByRole('searchbox', { name: 'Hľadať konfigurátor' }).press('5')
    await expect(page.getByRole('searchbox', { name: 'Hľadať konfigurátor' })).toHaveValue('5')
    await expect(page).toHaveURL('/')
  })

  test('šípky medzi dlaždicami, Enter otvorí', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorStranku(page, '/')
    await dlazdica(page, 1).focus()
    await page.keyboard.press('ArrowRight')
    await expect(dlazdica(page, 2)).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect(dlazdica(page, 1)).toBeFocused()
    await page.keyboard.press('ArrowDown')
    // pod dlaždicou 1 je v jednom stĺpci 2, v troch 4 (Elektroinštalácia), v piatich 5 (prvá v Povrchoch)
    const w = sirka(page)
    await expect(dlazdica(page, w >= 1280 ? 5 : w >= 1024 ? 4 : 2)).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(dlazdica(page, 1)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/modul/stavba-praca')
  })
})

test.describe('prechod dlaždica ↔ konfigurátor', () => {
  test('klik na dlaždicu: hlavička a súčty z enginu, roztiahnutie z dlaždice, Esc späť', async ({ page }) => {
    await otvorStranku(page, '/')
    const prva = dlazdica(page, 1)
    await prva.scrollIntoViewIfNeeded()
    // počas prechodu má prekrytie clip-path (inset z obdĺžnika dlaždice)
    await page.evaluate(() => {
      const z: string[] = []
      ;(window as unknown as { __clip: string[] }).__clip = z
      new MutationObserver(() => {
        const o = document.querySelector<HTMLElement>('[data-rz="ovl"]')
        if (o?.style.clipPath) z.push(o.style.clipPath)
      }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'], childList: true })
    })
    await prva.click()
    await expect(page).toHaveURL('/modul/stavba-praca')
    const ram = page.locator('[data-rz="ovl"]')
    await expect(ram.getByRole('heading', { level: 1, name: 'Stavba – práca' })).toBeVisible()
    await expect(ram).toContainText('Konfigurátor 01 · Stavebné práce a inštalácie')
    await expect(ram.locator('dl')).toContainText(suma('Predaj bez DPH8 893,58 €'))
    await expect(ram.locator('dl')).toContainText(suma('Náklad7 411,32 €'))
    await expect(ram.locator('dl')).toContainText(suma('Zisk1 482,26 €'))
    await expect(ram.locator('dl')).toContainText(suma('S DPH 23 %10 939,11 €'))
    await expect(ram.locator('dl')).toContainText(suma('Prirážka20,0 %'))
    await expect(ram.locator('dl')).toContainText(suma('Marža16,7 %'))
    await expect(ram).toContainText(suma('4 položky bez ceny'))
    // obsah konfigurátora Stavby pod hlavičkou: predvolený pohľad Konfigurátor (kroky = sekcie), v Tabuľke výmery bytu
    await expect(ram.getByRole('navigation', { name: 'Sekcie konfigurátora' })).toBeVisible()
    await otvorTabulku(page)
    await expect(ram.getByRole('heading', { level: 2, name: 'Výmery bytu' })).toBeVisible()
    const clip = await page.evaluate(() => (window as unknown as { __clip: string[] }).__clip)
    expect(clip.some((c) => /^inset\(.+round \d/.test(c)), 'clip-path počas otvárania').toBe(true)
    await expect(ram).not.toHaveAttribute('style', /clip-path/)

    await page.keyboard.press('Escape')
    await expect(page).toHaveURL('/')
    await expect(page.locator('[data-rz="ovl"], [data-rz="ovl-klon"]')).toHaveCount(0)
    await expect(prva).toBeFocused()
  })

  test('tlačidlo „Rozcestník“, Zhrnutie a modul 2 s konfigurátorom (R49)', async ({ page }) => {
    await otvorStranku(page, '/')
    await dlazdica(page, 19).click()
    await expect(page).toHaveURL('/zhrnutie')
    await expect(page.getByRole('heading', { level: 1, name: 'Zhrnutie' })).toBeVisible()
    await expect(page.locator('[data-rz="ovl"]')).toContainText('Súhrn zákazky · VZOR – s klimatizáciami · verzia 1')
    await page.getByRole('button', { name: /Rozcestník/ }).click()
    await expect(page).toHaveURL('/')
    await expect(dlazdica(page, 19)).toBeFocused()

    await dlazdica(page, 2).click()
    await expect(page).toHaveURL('/modul/stavba-material')
    const ram = page.locator('[data-rz="ovl"]')
    await expect(ram.locator('[data-rz="konfigurator"][data-modul="stavba-material"][data-pripravene]')).toBeVisible()
    await expect(ram).not.toContainText('KONFIGURÁTOR 02')
    await expect(ram.locator('dl')).toContainText(suma('Predaj bez DPH1 881,00 €'))
    await expect(ram).toContainText(suma('46 položiek bez ceny'))
  })

  test('otvorenie z palety Ctrl K: iba prelínanie (bez clip-path)', async ({ page }) => {
    await otvorStranku(page, '/')
    await page.evaluate(() => {
      const z: string[] = []
      ;(window as unknown as { __styl: string[] }).__styl = z
      new MutationObserver(() => {
        const o = document.querySelector<HTMLElement>('[data-rz="ovl"]')
        if (o) z.push(`${o.style.opacity}|${o.style.clipPath}`)
      }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'], childList: true })
    })
    await page.keyboard.press('Control+k')
    await page.getByRole('combobox').fill('okna')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/modul/okna')
    await expect(page.getByRole('heading', { level: 1, name: 'Okná' })).toBeVisible()
    await expect(page.locator('[data-rz="ovl"]')).not.toHaveAttribute('style', /opacity|clip-path/)
    const styly = await page.evaluate(() => (window as unknown as { __styl: string[] }).__styl)
    expect(styly.some((x) => /^0\.\d+\|$/.test(x)), 'prelínanie opacity 0 → 1').toBe(true)
    expect(styly.some((x) => x.includes('inset(')), 'bez clip-path').toBe(false)
  })

  test('Späť a Dopredu v prehliadači, priama URL', async ({ page }) => {
    await otvorStranku(page, '/')
    await dlazdica(page, 3).click()
    await expect(page).toHaveURL('/modul/zdravotechnika')
    await expect(page.getByRole('heading', { level: 1, name: 'Zdravotechnika' })).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL('/')
    await expect(page.locator('[data-rz="ovl"], [data-rz="ovl-klon"]')).toHaveCount(0)
    await expect(dlazdica(page, 3)).toBeFocused()
    await expect(page.locator('[data-rz="pod-prekrytim"]')).not.toHaveAttribute('inert')
    await page.goForward()
    await expect(page).toHaveURL('/modul/zdravotechnika')
    await expect(page.getByRole('heading', { level: 1, name: 'Zdravotechnika' })).toBeVisible()

    // priama URL: prekrytie nad rozcestníkom, súčty modulu (nulový náklad → prirážka a marža „—“)
    await otvorStranku(page, '/modul/klimatizacie')
    const ram = page.locator('[data-rz="ovl"]')
    await expect(ram.getByRole('heading', { level: 1, name: 'Klimatizácie' })).toBeVisible()
    await expect(ram.locator('dl')).toContainText(/Prirážka—/)
    await expect(ram).toContainText('chýbajú množstvá')
    await expect(page.locator('[data-rz="hub"]')).toBeAttached()
    await page.getByRole('button', { name: /Rozcestník/ }).click()
    await expect(page).toHaveURL('/')
    await expect(dlazdica(page, 17)).toBeFocused()
  })
})

test.describe('obmedzený pohyb a 3D', () => {
  test('prefers-reduced-motion: žiadne animácie, žiadne 3D, obrázok makety', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript(() => {
      const texty: string[] = []
      ;(window as unknown as { __texty: string[] }).__texty = texty
      document.addEventListener('DOMContentLoaded', () => {
        const el = document.querySelector('[data-rz="hero-sum"]')
        if (el) new MutationObserver(() => texty.push(el.textContent ?? '')).observe(el, { characterData: true, childList: true, subtree: true })
      })
    })
    await otvorStranku(page, '/')
    await page.waitForTimeout(1500)
    await expect(page.locator('[data-rz="hero-sum"]')).toHaveText(suma('66 131,21 €'))
    // suma sa nepretáčala (žiadna medzihodnota), nič nie je skryté ani posunuté skriptom
    const texty = await page.evaluate(() => (window as unknown as { __texty: string[] }).__texty)
    expect(texty.filter((t) => !suma('66 131,21 €').test(t))).toEqual([])
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-rz-nabeh'))).toBe(false)
    const inline = await page
      .locator('[data-hero], [data-rz="todo"], [data-group], [data-tile], [data-icon], [data-float]')
      .evaluateAll((el) => el.filter((x) => (x as HTMLElement).style.opacity !== '' || (x as HTMLElement).style.transform !== '').length)
    expect(inline).toBe(0)
    const javisko = page.locator('[data-rz="stage"]')
    await expect(javisko).toHaveAttribute('data-maketa', 'obrazok')
    await expect(javisko.getByRole('img', { name: 'Izometrická maketa bytu' })).toBeVisible()
    await expect(page.locator('[data-rz="three"]')).toHaveCount(0)
    expect(poziadavky.filter((u) => u.endsWith('.glb'))).toEqual([])

    // prechod bez animácie: prekrytie hneď bez clip-path
    await dlazdica(page, 1).click()
    await expect(page.locator('[data-rz="ovl"]')).toBeVisible()
    await expect(page.locator('[data-rz="ovl"]')).not.toHaveAttribute('style', /clip-path|opacity/)
  })

  test('nástup: suma nabehne z nuly, obsah je po nástupe viditeľný', async ({ page }) => {
    await otvorStranku(page, '/')
    await expect(page.locator('[data-rz="hero-sum"]')).toHaveText(suma('66 131,21 €'))
    await expect(page.locator('[data-rz="todo"]')).toBeVisible()
    await expect(page.locator('[data-rz="todo"]')).toHaveCSS('opacity', '1')
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-rz-nabeh'))).toBe(false)
    // skupiny pod ohybom sa vysunú až pri scrolle
    for (const s of ['stavba', 'povrchy', 'interier', 'rezia']) {
      const sekcia = page.locator(`[data-group="${s}"]`)
      await sekcia.scrollIntoViewIfNeeded()
      await expect(sekcia).toHaveCSS('opacity', '1')
      await expect(sekcia.locator('[data-tile]').first()).toHaveCSS('opacity', '1')
    }
  })

  test('3D maketa: pod 768 px sa nenačíta; inak sa načíta iba z vlastnej domény', async ({ page }) => {
    await otvorStranku(page, '/')
    await page.waitForTimeout(2500)
    const javisko = page.locator('[data-rz="stage"]')
    const stav = await javisko.getAttribute('data-maketa')
    if (sirka(page) < 768) {
      expect(stav).toBe('obrazok')
      expect(poziadavky.filter((u) => u.endsWith('.glb'))).toEqual([])
    } else {
      // headless Chromium bez GPU nemá WebGL 2 → ostane obrázok; so softvérovým WebGL sa načíta 3D
      expect(['obrazok', 'nacitava', '3d']).toContain(stav)
    }
    await expect(javisko.getByRole('img', { name: 'Izometrická maketa bytu' })).toBeAttached()
  })

  test('three.js nie je v úvodnom balíku stránky', async ({ page }) => {
    const skripty: string[] = []
    page.on('response', async (r) => {
      if (r.request().resourceType() === 'script') skripty.push(r.url())
    })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorStranku(page, '/', { waitUntil: 'networkidle' })
    const obsah = await Promise.all(skripty.map((u) => page.request.get(u).then((r) => r.text())))
    expect(obsah.some((t) => t.includes('WebGLRenderer') || t.includes('GLTFLoader'))).toBe(false)
  })
})
