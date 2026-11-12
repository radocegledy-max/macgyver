import { BEZ_PRIHLASENIA, emailZmenyHesla, HESLO_E2E, POUZIVATELIA_E2E } from './priprava/stav'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { expect, test } from './priprava/test'

// Prihlásenie, stráž trás a CSP. Používateľov zakladá globálna príprava (e2e/priprava).

test.describe('bez prihlásenia', () => {
  test.use({ storageState: BEZ_PRIHLASENIA })

  test('neprihlásený je presmerovaný na /prihlasenie z ľubovoľnej trasy', async ({ page, request }) => {
    for (const cesta of ['/', '/modul/stavba-praca', '/zakazky', '/ucet', '/zmena-hesla', '/neexistujuca/trasa?x=1']) {
      await page.goto(cesta)
      await expect(page, cesta).toHaveURL(/\/prihlasenie(\?|$)/)
      const spat = new URL(page.url()).searchParams.get('spat')
      expect(spat ?? '/', cesta).toBe(cesta)
      await expect(page.getByRole('heading', { name: 'Prihlásenie' })).toBeVisible()
    }
    // API bez prihlásenia: 401, nie presmerovanie
    const api = await request.get('/api/zakazky')
    expect(api.status()).toBe(401)
  })

  test('/api/zdravie je dostupné bez prihlásenia a kontroluje databázu', async ({ request }) => {
    const odpoved = await request.get('/api/zdravie')
    expect(odpoved.status()).toBe(200)
    expect(await odpoved.json()).toMatchObject({ ok: true, db: true })
  })

  test('zlé heslo ukáže slovenskú hlášku a neprezradí, či účet existuje', async ({ page }) => {
    await otvorStranku(page, '/prihlasenie')
    await page.getByLabel('E-mail').fill(POUZIVATELIA_E2E.rozpoctar.email)
    await page.getByLabel('Heslo', { exact: true }).fill('Nespravne-heslo-123')
    await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
    const hlaska = page.locator('form [role="alert"]')
    await expect(hlaska).toHaveText('Nesprávny e-mail alebo heslo.')

    await page.getByLabel('E-mail').fill('nikto-taky@test.sk')
    await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
    await expect(hlaska).toHaveText('Nesprávny e-mail alebo heslo.')
    await expect(page).toHaveURL(/\/prihlasenie/)
  })

  test('prázdny formulár ukáže slovenskú hlášku', async ({ page }) => {
    await otvorStranku(page, '/prihlasenie')
    await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
    await expect(page.locator('form [role="alert"]')).toHaveText('Zadajte e-mail.')
  })

  test('prihlásenie vráti používateľa na pôvodnú stránku', async ({ page }) => {
    await otvorStranku(page, '/ucet')
    await expect(page).toHaveURL(/\/prihlasenie\?spat=%2Fucet/)
    await page.getByLabel('E-mail').fill(POUZIVATELIA_E2E.citatel.email)
    await page.getByLabel('Heslo', { exact: true }).fill(HESLO_E2E)
    await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
    await expect(page).toHaveURL(/\/ucet$/)
    await expect(page.getByRole('heading', { name: 'Môj účet' })).toBeVisible()
    // rola v karte Prihlasovacie údaje (to isté je aj nad nadpisom a v pätičke shellu)
    await expect(page.getByRole('main').getByText('Len na čítanie', { exact: true })).toBeVisible()
  })

  test('vynútená zmena hesla: kým ho nezmení, pustí ho iba na zmenu hesla', async ({ page }, testInfo) => {
    const email = emailZmenyHesla(testInfo.project.name)
    await otvorStranku(page, '/prihlasenie')
    await page.getByLabel('E-mail').fill(email)
    await page.getByLabel('Heslo', { exact: true }).fill(HESLO_E2E)
    await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
    await expect(page).toHaveURL(/\/zmena-hesla$/)
    await expect(page.getByRole('heading', { name: 'Nastavte si heslo' })).toBeVisible()

    // iná stránka ho vráti na zmenu hesla
    await otvorStranku(page, '/ucet')
    await expect(page).toHaveURL(/\/zmena-hesla$/)

    // rovnaké heslo nestačí, nezhoda hesiel sa ohlási po slovensky
    await page.getByLabel('Dočasné heslo', { exact: true }).fill(HESLO_E2E)
    await page.getByLabel('Nové heslo', { exact: true }).fill('Moje-nove-heslo-2026')
    await page.getByLabel('Nové heslo znova', { exact: true }).fill('Ine-heslo-2026-xx')
    await page.getByRole('button', { name: 'Nastaviť heslo a pokračovať' }).click()
    await expect(page.locator('form [role="alert"]')).toHaveText('Heslá sa nezhodujú.')

    await page.getByLabel('Nové heslo znova', { exact: true }).fill('Moje-nove-heslo-2026')
    await page.getByRole('button', { name: 'Nastaviť heslo a pokračovať' }).click()
    await expect(page).not.toHaveURL(/\/zmena-hesla/)
    await page.goto('/ucet')
    await expect(page.getByRole('heading', { name: 'Môj účet' })).toBeVisible()
  })

  test('odhlásenie zruší reláciu', async ({ page }) => {
    await otvorStranku(page, '/prihlasenie?spat=%2Fucet')
    await page.getByLabel('E-mail').fill(POUZIVATELIA_E2E.admin.email)
    await page.getByLabel('Heslo', { exact: true }).fill(HESLO_E2E)
    await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
    await expect(page.getByRole('heading', { name: 'Môj účet' })).toBeVisible()

    // tlačidlo karty „Prihlásené zariadenia“ (to isté je aj v pätičke shellu – e2e/nastavenia.spec.ts)
    await pockajNaHydrataciu(page)
    await page.getByRole('main').getByRole('button', { name: 'Odhlásiť sa', exact: true }).click()
    await expect(page).toHaveURL(/\/prihlasenie$/)
    await page.goto('/ucet')
    await expect(page).toHaveURL(/\/prihlasenie\?spat=%2Fucet/)
  })

  test('stránka prihlásenia má CSP s nonce a nič ju neporušuje', async ({ page }) => {
    const porusenia: string[] = []
    page.on('console', (sprava) => {
      if (/Content.Security.Policy/i.test(sprava.text())) porusenia.push(sprava.text())
    })
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => console.error(`Content-Security-Policy: ${e.violatedDirective} ${e.blockedURI}`))
    })
    const odpoved = await page.goto('/prihlasenie')
    const csp = odpoved?.headers()['content-security-policy'] ?? ''
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1]
    expect(nonce).toBeTruthy()
    expect(csp).toContain("'strict-dynamic'")
    expect(csp).not.toContain('unsafe-eval')
    expect(csp).toContain("frame-ancestors 'self'")
    // skript témy v <head> má ten istý nonce (prehliadač ho po načítaní z DOM skryje, preto z HTML)
    const html = (await odpoved?.text()) ?? ''
    expect(html).toContain(`nonce="${nonce}"`)
    await page.getByLabel('E-mail').fill('a@b.sk')
    await page.waitForLoadState('networkidle')
    expect(porusenia).toEqual([])
  })
})

test.describe('prihlásený rozpočtár (spoločná príprava)', () => {
  test('Môj účet ukáže meno, rolu a toto zariadenie', async ({ page }) => {
    await page.goto('/ucet')
    await expect(page.getByRole('heading', { name: 'Môj účet' })).toBeVisible()
    await expect(page.getByText(POUZIVATELIA_E2E.rozpoctar.email)).toBeVisible()
    await expect(page.getByText('Rozpočtár', { exact: true })).toBeVisible()
    await expect(page.getByText('toto zariadenie')).toBeVisible()
  })

  test('prihlásený na /prihlasenie je presmerovaný preč', async ({ page }) => {
    await page.goto('/prihlasenie?spat=%2Fucet')
    await expect(page).toHaveURL(/\/ucet$/)
  })
})
