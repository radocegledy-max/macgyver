import { expect, test } from '@playwright/test'
import { archivujTestovaciuZakazku, zalozTestovaciuZakazku } from './priprava/databaza'
import { BEZ_PRIHLASENIA } from './priprava/stav'

/**
 * `/zakazky/[id]/otvorit` (R12, od Konceptu 2 – `/zakazky/[id]` je detail zákazky): aktivuje zákazku (cookie)
 * a presmeruje na rozcestník, s `?ciel=` na Ponuku / Výmery. Testovacia zákazka sa po teste archivuje, aby ostatné
 * testy (bez cookie = naposledy zmenená zákazka) videli vzorovú zákazku.
 */
const VZOR = '5a0e1c2d-7f3b-4c1a-9e2d-000000000001'

test.describe('aktivovanie zákazky cez /zakazky/[id]/otvorit', () => {
  let id: string

  test.beforeAll(async () => {
    id = await zalozTestovaciuZakazku(`E2E zákazka ${test.info().project.name}`)
  })

  test.afterAll(async () => {
    await archivujTestovaciuZakazku(id)
  })

  test('aktivuje zákazku a presmeruje na rozcestník; cookie platí aj ďalej; neznáma zákazka → prehľad', async ({ page, context }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/zakazky/${id}/otvorit`)
    await expect(page).toHaveURL(/\/$/)
    const lista = page.locator('header')
    await expect(lista.getByRole('link', { name: /E2E zákazka .* · verzia 1/ })).toBeVisible()
    // rozcestník (výber konfigurátora) mini súčty neukazuje – sú na ostatných obrazovkách
    await expect(lista.getByText(/bez DPH\s*0,00\s€/)).toBeHidden()
    const cookie = (await context.cookies()).find((c) => c.name === 'rozpocet.zakazka')
    expect(cookie).toMatchObject({ value: id, httpOnly: true, sameSite: 'Lax', path: '/' })

    // iná obrazovka – zákazka ostáva aktívna
    await page.goto('/vymery')
    await expect(page.getByText(/Zákazka E2E zákazka .* · verzia 1/)).toBeVisible()
    await expect(lista.getByText(/bez DPH\s*0,00\s€/)).toBeVisible()

    // detail inej zákazky ju neaktivuje
    await page.goto(`/zakazky/${VZOR}`)
    await expect(page.getByRole('heading', { level: 1, name: 'VZOR – s klimatizáciami' })).toBeVisible()
    await expect(lista.getByRole('link', { name: /E2E zákazka .* · verzia 1/ })).toBeVisible()

    // späť na vzor, rovno na Ponuku (?ciel=ponuka)
    await page.goto(`/zakazky/${VZOR}/otvorit?ciel=ponuka`)
    await expect(page).toHaveURL(/\/ponuka$/)
    await expect(lista.getByRole('link', { name: /VZOR – s klimatizáciami · verzia 1/ })).toBeVisible()
    await expect(lista.getByText(/bez DPH\s*66\s131,21\s€/)).toBeVisible()
    // neznámy cieľ = rozcestník
    await page.goto(`/zakazky/${VZOR}/otvorit?ciel=toString`)
    await expect(page).toHaveURL(/\/$/)

    // neexistujúca a neplatná zákazka → Prehľad zákaziek, aktívna zákazka sa nezmení
    await page.goto(`/zakazky/${crypto.randomUUID()}/otvorit`)
    await expect(page).toHaveURL(/\/zakazky$/)
    await expect(page.getByRole('heading', { name: 'Prehľad zákaziek' })).toBeVisible()
    await page.goto('/zakazky/nezmysel/otvorit')
    await expect(page).toHaveURL(/\/zakazky$/)
    await expect(lista.getByRole('link', { name: /VZOR – s klimatizáciami/ })).toBeVisible()
  })

  test('detail neexistujúcej zákazky = 404', async ({ page }) => {
    for (const cesta of [`/zakazky/${crypto.randomUUID()}`, '/zakazky/nezmysel']) {
      const odpoved = await page.request.get(cesta)
      expect(odpoved.status(), cesta).toBe(404)
    }
  })
})

test.describe('bez prihlásenia', () => {
  test.use({ storageState: BEZ_PRIHLASENIA })

  test('/zakazky/[id]/otvorit aj detail presmerujú na prihlásenie s návratom', async ({ page }) => {
    await page.goto(`/zakazky/${VZOR}/otvorit`)
    await expect(page).toHaveURL(/\/prihlasenie\?spat=%2Fzakazky%2F.*%2Fotvorit/)
    await page.goto(`/zakazky/${VZOR}`)
    await expect(page).toHaveURL(/\/prihlasenie\?spat=%2Fzakazky%2F/)
  })
})
