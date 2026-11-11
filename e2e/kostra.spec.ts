import { expect, test } from '@playwright/test'

// Základ aplikácie: healthcheck, téma bez bliknutia, tokeny a žiadne volania na cudzie domény.
// Bežia na rozcestníku (/) a nezávisia od jeho obsahu; shell a navigáciu testuje e2e/shell.spec.ts.
// Bežia prihlásené ako rozpočtár (predvolený storageState zo spoločnej prípravy e2e/priprava).

test('GET /api/zdravie vráti ok, db, verziu a čas bez cache', async ({ request }) => {
  const odpoved = await request.get('/api/zdravie')
  expect(odpoved.status()).toBe(200)
  expect(odpoved.headers()['cache-control']).toContain('no-store')
  const telo = (await odpoved.json()) as { ok: boolean; db: boolean; verzia: string; cas: string }
  expect(telo.ok).toBe(true)
  expect(telo.db).toBe(true)
  expect(telo.verzia).toMatch(/\S/)
  expect(Number.isNaN(Date.parse(telo.cas))).toBe(false)
})

test.describe('téma', () => {
  test('bez cookie sa riadi systémom ešte pred hydratáciou', async ({ page }) => {
    // bez JavaScriptu aplikácie (React sa nenačíta) – data-theme musí nastaviť inline skript
    await page.route('**/_next/static/chunks/**/*.js', (route) => route.abort())
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

    await page.emulateMedia({ colorScheme: 'light' })
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  })

  test('uložená voľba v cookie má prednosť a server ju vyrenderuje rovno', async ({ page, context, baseURL }) => {
    // cookie témy ide do kontextu (spolu s cookie prihlásenia), nie ako ručná hlavička
    await context.addCookies([{ name: 'tema', value: 'light', url: baseURL ?? '' }])
    const html = await (await context.request.get('/')).text()
    expect(html).toMatch(/<html[^>]*data-theme="light"/)

    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  })

  test('tokeny sa prepínajú cez data-theme', async ({ page }) => {
    await page.goto('/')
    // Minifikované CSS zapisuje farby inak (#f5f6fa, #161a2d0d) – porovnáva sa hodnota, ktorú vypočíta prehliadač.
    const zhoda = (vlastnost: string, token: string, ocakavane: string) =>
      page.evaluate(
        ([v, t, o]) => {
          const prvok = document.body.appendChild(document.createElement('div'))
          prvok.style.setProperty(v, `var(${t})`)
          const skutocne = getComputedStyle(prvok).getPropertyValue(v)
          prvok.style.setProperty(v, o)
          const vzor = getComputedStyle(prvok).getPropertyValue(v)
          prvok.remove()
          return { skutocne, vzor }
        },
        [vlastnost, token, ocakavane] as const,
      )
    const over = async (vlastnost: string, token: string, ocakavane: string) => {
      const { skutocne, vzor } = await zhoda(vlastnost, token, ocakavane)
      expect(skutocne, token).toBe(vzor)
    }

    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
    await over('color', '--color-bg', '#F5F6FA')
    await over('color', '--color-stavba-ink', '#3550E6')
    await over('box-shadow', '--rz-shadow-card', '0 1px 2px rgb(22 26 45 / .05), 0 14px 34px -12px rgb(22 26 45 / .16)')

    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
    await over('color', '--color-bg', '#12141C')
    await over('color', '--color-stavba-ink', '#AEBAFF')
    await over('box-shadow', '--rz-shadow-card', '0 1px 2px rgb(0 0 0 / .4), 0 16px 36px -12px rgb(0 0 0 / .6)')
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark')
  })
})

test('písma sú lokálne a stránka nevolá žiadnu cudziu doménu', async ({ page, baseURL }) => {
  const povod = new URL(baseURL ?? '').origin
  const cudzie: string[] = []
  page.on('request', (poziadavka) => {
    const url = poziadavka.url()
    if (!url.startsWith('data:') && !url.startsWith('blob:') && new URL(url).origin !== povod) cudzie.push(url)
  })
  const pisma: string[] = []
  page.on('response', (odpoved) => {
    if (odpoved.request().resourceType() === 'font') pisma.push(odpoved.url())
  })

  await page.goto('/', { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)

  expect(cudzie).toEqual([])
  expect(pisma.length).toBeGreaterThan(0)
  expect(await page.evaluate(() => document.fonts.check('400 15px Inter'))).toBe(true)
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"?Inter"?,/)
})
