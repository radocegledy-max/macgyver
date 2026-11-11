import { expect, test } from '@playwright/test'
import { archivujTestovaciuZakazku, zalozTestovaciuZakazku } from './priprava/databaza'
import { BEZ_PRIHLASENIA } from './priprava/stav'

/**
 * `/zakazky/[id]` (R12): aktivuje zákazku (cookie) a presmeruje na rozcestník. Testovacia zákazka sa po teste
 * archivuje, aby ostatné testy (bez cookie = naposledy zmenená zákazka) videli vzorovú zákazku.
 */
const VZOR = '5a0e1c2d-7f3b-4c1a-9e2d-000000000001'

test.describe('aktivovanie zákazky cez /zakazky/[id]', () => {
  let id: string

  test.beforeAll(async () => {
    id = await zalozTestovaciuZakazku(`E2E zákazka ${test.info().project.name}`)
  })

  test.afterAll(async () => {
    await archivujTestovaciuZakazku(id)
  })

  test('aktivuje zákazku a presmeruje na rozcestník; cookie platí aj ďalej; neznáma zákazka → prehľad', async ({ page, context }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/zakazky/${id}`)
    await expect(page).toHaveURL(/\/$/)
    const lista = page.locator('header')
    await expect(lista.getByRole('link', { name: /E2E zákazka .* · verzia 1/ })).toBeVisible()
    await expect(lista.getByText(/bez DPH\s*0,00\s€/)).toBeVisible()
    const cookie = (await context.cookies()).find((c) => c.name === 'rozpocet.zakazka')
    expect(cookie).toMatchObject({ value: id, httpOnly: true, sameSite: 'Lax', path: '/' })

    // iná obrazovka – zákazka ostáva aktívna
    await page.goto('/vymery')
    await expect(page.getByText(/Zákazka E2E zákazka .* · verzia 1/)).toBeVisible()

    // späť na vzor
    await page.goto(`/zakazky/${VZOR}`)
    await expect(page).toHaveURL(/\/$/)
    await expect(lista.getByRole('link', { name: /VZOR – s klimatizáciami · verzia 1/ })).toBeVisible()
    await expect(lista.getByText(/bez DPH\s*66\s131,21\s€/)).toBeVisible()

    // neexistujúca a neplatná zákazka → Prehľad zákaziek, aktívna zákazka sa nezmení
    await page.goto(`/zakazky/${crypto.randomUUID()}`)
    await expect(page).toHaveURL(/\/zakazky$/)
    await expect(page.getByRole('heading', { name: 'Prehľad zákaziek' })).toBeVisible()
    await page.goto('/zakazky/nezmysel')
    await expect(page).toHaveURL(/\/zakazky$/)
    await expect(lista.getByRole('link', { name: /VZOR – s klimatizáciami/ })).toBeVisible()
  })
})

test.describe('bez prihlásenia', () => {
  test.use({ storageState: BEZ_PRIHLASENIA })

  test('/zakazky/[id] presmeruje na prihlásenie s návratom', async ({ page }) => {
    await page.goto(`/zakazky/${VZOR}`)
    await expect(page).toHaveURL(/\/prihlasenie\?spat=%2Fzakazky%2F/)
  })
})
