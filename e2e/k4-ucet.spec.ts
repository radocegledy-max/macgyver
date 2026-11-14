import type { Page } from '@playwright/test'
import { eq } from 'drizzle-orm'
import { vytvorAuth } from '../lib/auth/konfiguracia.ts'
import { nastaveniaZProstredia } from '../lib/auth/server.ts'
import { totpKod } from '../lib/auth/testy/totp.ts'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { pouzivatel } from '../lib/db/schema/auth.ts'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { hlavnaNavigacia, hornaLista, jeMobil, otvorPanel, ponukaUctu, prihlasenyAko, ram } from './priprava/k4'
import { overBox } from './priprava/k4-nastavenia'
import { iba1440, overBezPretecenia, sledujChyby } from './priprava/k4-sprava'
import { BEZ_PRIHLASENIA, emailZmenyHesla, HESLO_E2E, POUZIVATELIA_E2E } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Prihlásenie, zmena hesla, dvojstupňové overenie a Môj účet vo Vzhľade B (§4.8): mimo rámu aplikácie – vľavo tmavý
 * panel s logom a jednou vetou, vpravo formulár (na mobile iba formulár s logom; logo nie je odkaz, prepínač témy), chyby pri poli a v riadku stavu, vynútená zmena hesla, zmena hesla v účte,
 * 2FA (zapnutie s QR a záložnými kódmi → prihlásenie kódom → vypnutie), zariadenia, odhlásenie, stráž trás a CSP.
 *
 * Toky, ktoré menia heslo alebo 2FA, majú vlastného používateľa e2e-ucet-*@test.sk založeného priamo cez Better Auth
 * (ako globálna príprava) a po teste ho zmažú; zdieľaných používateľov rol (e2e/priprava/stav.ts) iba čítajú.
 * Funkčné toky bežia v desk-1440, rozloženie (pretečenie, cieľ dotyku) vo všetkých projektoch.
 */

const preskocMimo1440 = () => test.skip(!iba1440(test.info().project.name), 'funkčný tok nezávisí od šírky okna')

// ——— vlastní používatelia testu ———

async function sAuth<T>(akcia: (a: ReturnType<typeof vytvorAuth>, databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const baseURL = test.info().project.use.baseURL
  if (!baseURL) throw new Error('Chýba baseURL.')
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
  try {
    const a = vytvorAuth({ db: databaza, ...nastaveniaZProstredia({ ...process.env, NODE_ENV: 'production', APP_URL: baseURL, BETTER_AUTH_URL: baseURL }) })
    return await akcia(a, databaza)
  } finally {
    await databaza.$client.end()
  }
}

/** Nový Rozpočtár s heslom HESLO_E2E (e2e-ucet-*@test.sk – globálna príprava ich pri ďalšom behu aj tak zmaže). */
async function zalozPouzivatela(zaklad: string): Promise<{ email: string; meno: string }> {
  const email = `e2e-ucet-${zaklad}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@test.sk`
  const meno = 'E2E Účet Testovací'
  await sAuth((a) => a.api.createUser({ body: { email, name: meno, password: HESLO_E2E, role: 'rozpoctar', data: { emailVerified: true } } }))
  return { email, meno }
}

async function zmazPouzivatela(email: string): Promise<void> {
  await sAuth((_a, databaza) => databaza.delete(pouzivatel).where(eq(pouzivatel.email, email)))
}

// ——— lokátory a kroky ———

const formular = (page: Page) => page.getByRole('main').locator('form')
const stavFormulara = (page: Page) => formular(page).getByRole('status')
const poleHesla = (page: Page, popis = 'Heslo') => page.getByLabel(popis, { exact: true })

async function prihlas(page: Page, email: string, heslo = HESLO_E2E): Promise<void> {
  await otvorStranku(page, '/prihlasenie')
  await page.getByLabel('E-mail').fill(email)
  await poleHesla(page).fill(heslo)
  await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
}

async function otvorUcet(page: Page): Promise<void> {
  await otvorStranku(page, '/ucet')
  await expect(page.getByRole('heading', { level: 1, name: 'Môj účet' })).toBeVisible()
}

const cast = (page: Page, nadpis: string) => page.getByRole('region', { name: nadpis })

test.describe('bez prihlásenia', () => {
  test.use({ storageState: BEZ_PRIHLASENIA })

  test('neprihlásený je presmerovaný na /prihlasenie z ľubovoľnej trasy, API vráti 401, /api/zdravie odpovie', async ({ page, request }) => {
    preskocMimo1440()
    for (const cesta of ['/', '/modul/stavba-praca', '/zakazky', '/ucet', '/novy', '/zmena-hesla', '/neexistujuca/trasa?x=1']) {
      await page.goto(cesta)
      await expect(page, cesta).toHaveURL(/\/prihlasenie(\?|$)/)
      expect(new URL(page.url()).searchParams.get('spat') ?? '/', cesta).toBe(cesta)
      await expect(page.getByRole('heading', { level: 1, name: 'Prihlásenie' })).toBeVisible()
    }
    expect((await request.get('/api/zakazky')).status()).toBe(401)
    const zdravie = await request.get('/api/zdravie')
    expect(zdravie.status()).toBe(200)
    expect(await zdravie.json()).toMatchObject({ ok: true, db: true })
  })

  test('prihlásenie: tmavý panel s vetou a formulár mimo rámu, logo nie je odkaz, nadpis, jedna veta, dve polia a jedno hlavné tlačidlo', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorStranku(page, '/prihlasenie')
    await expect(hornaLista(page)).toHaveCount(0)
    await expect(page.getByRole('link')).toHaveCount(0)
    // od 1 024 px tmavý panel s logom a jednou vetou vľavo; na mobile iba formulár s logom
    const panel = page.getByRole('complementary', { name: 'MacGuyver' })
    if (jeMobil(page)) {
      await expect(panel).toBeHidden()
      await expect(page.getByRole('main').getByText('macguyver', { exact: true })).toBeVisible()
    } else {
      await expect(panel).toBeVisible()
      await expect(panel).toContainText('macguyver')
      await expect(panel).toContainText('Rozpočty a ponuky rekonštrukcií – od výmer po PDF.')
      expect(await panel.evaluate((p) => getComputedStyle(p).backgroundColor)).toBe('rgb(14, 16, 32)')
      await expect(page.getByRole('main').getByText('macguyver', { exact: true })).toBeHidden()
    }
    await expect(page.getByRole('heading', { level: 1, name: 'Prihlásenie' })).toBeVisible()
    await expect(page.getByText('Prihláste sa svojím e-mailom a heslom.')).toBeVisible()
    // e-mail má focus hneď po načítaní, polia 44 px, hlavné tlačidlo 48 px cez celú šírku stĺpca (~400 px)
    await expect(page.getByLabel('E-mail')).toBeFocused()
    expect((await page.getByLabel('E-mail').boundingBox())?.height).toBeGreaterThanOrEqual(44)
    const tlacidlo = await page.getByRole('button', { name: 'Prihlásiť sa' }).boundingBox()
    const pole = await page.getByLabel('E-mail').boundingBox()
    expect(tlacidlo?.width).toBeCloseTo(pole?.width ?? 0, 0)
    expect(tlacidlo?.width ?? 0).toBeLessThanOrEqual(400)
    expect(tlacidlo?.height ?? 0).toBeGreaterThanOrEqual(48)
    // hlavné tlačidlo plným akcentom; plocha stránky #F6F7FB, bez tieňa a kariet; ciele dotyku ≥ 44 px
    expect(await page.getByRole('button', { name: 'Prihlásiť sa' }).evaluate((b) => getComputedStyle(b).backgroundColor)).toBe('rgb(91, 91, 240)')
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(246, 247, 251)')
    expect(await page.getByRole('main').evaluate((m) => [...m.querySelectorAll('*')].filter((e) => !/^none$|inset/.test(getComputedStyle(e).boxShadow)).length)).toBe(0)
    for (const b of await page.getByRole('button').all()) expect((await b.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
    await overBezPretecenia(page)
    expect(chyby).toEqual([])
  })

  test('tmavý režim na prihlásení: prepínač vpravo hore prepne tokeny', async ({ page }) => {
    await otvorStranku(page, '/prihlasenie')
    await page.getByRole('button', { name: 'Prepnúť na tmavý režim' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(11, 13, 26)')
    await expect(page.getByRole('button', { name: 'Prepnúť na svetlý režim' })).toBeFocused()
    await overBezPretecenia(page)
  })

  test('prázdne polia: hláška pri poli a focus naň; chybné heslo v riadku stavu a neprezradí, či účet existuje', async ({ page }) => {
    preskocMimo1440()
    await otvorStranku(page, '/prihlasenie')
    await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
    await expect(page.getByLabel('E-mail')).toBeFocused()
    await expect(page.getByLabel('E-mail')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByLabel('E-mail')).toHaveAccessibleDescription('Zadajte e-mail.')
    await expect(poleHesla(page)).toHaveAccessibleDescription('Zadajte heslo.')
    // písanie hlášku pri poli zruší
    await page.getByLabel('E-mail').fill(POUZIVATELIA_E2E.rozpoctar.email)
    await expect(page.getByLabel('E-mail')).not.toHaveAttribute('aria-invalid', 'true')

    await poleHesla(page).fill('Nespravne-heslo-123')
    await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
    await expect(stavFormulara(page)).toHaveText('Nesprávny e-mail alebo heslo.')
    // focus späť v poli hesla, aby sa dalo hneď prepísať
    await expect(poleHesla(page)).toBeFocused()

    await page.getByLabel('E-mail').fill('nikto-taky@test.sk')
    await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
    await expect(stavFormulara(page)).toHaveText('Nesprávny e-mail alebo heslo.')
    await expect(page).toHaveURL(/\/prihlasenie$/)
  })

  test('iba klávesnicou: e-mail → heslo → Zobraziť heslo → Prihlásiť sa; po prihlásení na pôvodnú stránku', async ({ page }) => {
    preskocMimo1440()
    await otvorStranku(page, '/ucet')
    await expect(page).toHaveURL(/\/prihlasenie\?spat=%2Fucet/)
    await expect(page.getByLabel('E-mail')).toBeFocused()
    await page.keyboard.type(POUZIVATELIA_E2E.citatel.email)
    await page.keyboard.press('Tab')
    await expect(poleHesla(page)).toBeFocused()
    await page.keyboard.type(HESLO_E2E)
    await page.keyboard.press('Tab')
    const zobrazit = page.getByRole('button', { name: 'Zobraziť heslo – Heslo' })
    await expect(zobrazit).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(poleHesla(page)).toHaveAttribute('type', 'text')
    await expect(page.getByRole('button', { name: 'Skryť heslo – Heslo' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Prihlásiť sa' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/ucet$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Môj účet' })).toBeVisible()
    await expect(page.getByRole('main').getByText(`${POUZIVATELIA_E2E.citatel.meno} · Len na čítanie`)).toBeVisible()
    // Čitateľ Správu nevidí – na účte ani odkaz
    await expect(page.getByRole('main').getByRole('link', { name: 'Otvoriť Správu' })).toHaveCount(0)
  })

  test('vynútená zmena hesla: pustí iba na zmenu hesla, chyby pri poli, potom pokračuje do aplikácie', async ({ page }, testInfo) => {
    preskocMimo1440()
    await prihlas(page, emailZmenyHesla(testInfo.project.name))
    await expect(page).toHaveURL(/\/zmena-hesla$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Nastavte si heslo' })).toBeVisible()
    await expect(hornaLista(page)).toHaveCount(0)
    await expect(poleHesla(page, 'Dočasné heslo')).toBeFocused()

    // iná stránka ho vráti na zmenu hesla
    await otvorStranku(page, '/ucet')
    await expect(page).toHaveURL(/\/zmena-hesla$/)

    // krátke heslo pri poli Nové heslo, nezhoda pri poli znova (focus na chybné pole)
    await poleHesla(page, 'Dočasné heslo').fill(HESLO_E2E)
    await poleHesla(page, 'Nové heslo').fill('kratke')
    await page.getByRole('button', { name: 'Nastaviť heslo a pokračovať' }).click()
    await expect(poleHesla(page, 'Nové heslo')).toBeFocused()
    await expect(poleHesla(page, 'Nové heslo')).toHaveAccessibleDescription(/^Heslo musí mať aspoň \d+ znakov\.$/)
    await poleHesla(page, 'Nové heslo').fill('Moje-nove-heslo-2026')
    await poleHesla(page, 'Nové heslo znova').fill('Ine-heslo-2026-xx')
    await page.getByRole('button', { name: 'Nastaviť heslo a pokračovať' }).click()
    await expect(poleHesla(page, 'Nové heslo znova')).toBeFocused()
    await expect(poleHesla(page, 'Nové heslo znova')).toHaveAccessibleDescription('Heslá sa nezhodujú.')

    await poleHesla(page, 'Nové heslo znova').fill('Moje-nove-heslo-2026')
    await page.getByRole('button', { name: 'Nastaviť heslo a pokračovať' }).click()
    await expect(page).toHaveURL(/\/zakazky$/)
    await otvorUcet(page)
  })

  test('vynútená zmena hesla na mobile: jeden stĺpec bez pretečenia, tiché Odhlásiť sa', async ({ page }, testInfo) => {
    test.skip(iba1440(testInfo.project.name), 'v desk-1440 heslo mení funkčný test')
    await prihlas(page, emailZmenyHesla(testInfo.project.name))
    await expect(page).toHaveURL(/\/zmena-hesla$/)
    await pockajNaHydrataciu(page)
    await overBezPretecenia(page)
    const tlacidlo = await page.getByRole('button', { name: 'Nastaviť heslo a pokračovať' }).boundingBox()
    expect(tlacidlo?.height ?? 0).toBeGreaterThanOrEqual(44)
    await page.getByRole('button', { name: 'Odhlásiť sa' }).click()
    await expect(page).toHaveURL(/\/prihlasenie$/)
  })

  test('stránka prihlásenia má CSP s nonce a nič ju neporušuje', async ({ page }) => {
    preskocMimo1440()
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
    expect((await odpoved?.text()) ?? '').toContain(`nonce="${nonce}"`)
    await page.getByLabel('E-mail').fill('a@b.sk')
    await page.waitForLoadState('networkidle')
    expect(porusenia).toEqual([])
  })
})

test.describe('vlastný používateľ (mení heslo a 2FA)', () => {
  test.use({ storageState: BEZ_PRIHLASENIA })
  let email = ''

  test.afterEach(async () => {
    if (email) await zmazPouzivatela(email)
    email = ''
  })

  test('zmena hesla v Mojom účte: zbalená za tlačidlom, chyby pri poli a v riadku stavu, nové heslo platí', async ({ page }) => {
    preskocMimo1440()
    email = (await zalozPouzivatela('heslo')).email
    await prihlas(page, email)
    await expect(page).toHaveURL(/\/zakazky$/)
    await otvorUcet(page)
    const heslo = cast(page, 'Zmena hesla')
    await expect(heslo.locator('input[type="password"]')).toHaveCount(0)

    // otvorenie a Zrušiť: focus do poľa a späť na tlačidlo
    await heslo.getByRole('button', { name: 'Zmeniť heslo' }).click()
    await expect(poleHesla(page, 'Súčasné heslo')).toBeFocused()
    await heslo.getByRole('button', { name: 'Zrušiť' }).click()
    await expect(heslo.getByRole('button', { name: 'Zmeniť heslo' })).toBeFocused()

    await heslo.getByRole('button', { name: 'Zmeniť heslo' }).click()
    await expect(heslo.getByLabel('Odhlásiť sa aj z ostatných zariadení')).toBeChecked()
    // prázdne súčasné heslo pri poli
    await heslo.getByRole('button', { name: 'Uložiť nové heslo' }).click()
    await expect(poleHesla(page, 'Súčasné heslo')).toHaveAccessibleDescription('Zadajte súčasné heslo.')
    // zlé súčasné heslo: hláška servera v riadku stavu, focus späť do poľa súčasného hesla
    await poleHesla(page, 'Súčasné heslo').fill('Zle-sucasne-heslo-2026')
    await poleHesla(page, 'Nové heslo').fill('Uplne-nove-heslo-2026')
    await poleHesla(page, 'Nové heslo znova').fill('Uplne-nove-heslo-2026')
    await heslo.getByRole('button', { name: 'Uložiť nové heslo' }).click()
    await expect(heslo.getByRole('status')).toHaveText('Heslo nie je správne.')
    await expect(poleHesla(page, 'Súčasné heslo')).toBeFocused()

    await poleHesla(page, 'Súčasné heslo').fill(HESLO_E2E)
    await heslo.getByRole('button', { name: 'Uložiť nové heslo' }).click()
    await expect(heslo.getByRole('status')).toHaveText('Heslo je zmenené.')
    await expect(heslo.getByRole('button', { name: 'Zmeniť heslo' })).toBeFocused()
    await expect(heslo.locator('input[type="password"]')).toHaveCount(0)

    // odhlásenie a staré heslo už neplatí, nové áno
    await page.getByRole('main').getByRole('button', { name: 'Odhlásiť sa', exact: true }).click()
    await expect(page).toHaveURL(/\/prihlasenie$/)
    await prihlas(page, email)
    await expect(stavFormulara(page)).toHaveText('Nesprávny e-mail alebo heslo.')
    await poleHesla(page).fill('Uplne-nove-heslo-2026')
    await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
    await expect(page).toHaveURL(/\/zakazky$/)
  })

  test('2FA: zapnutie s QR, kľúčom a záložnými kódmi → prihlásenie (zlý kód, záložný kód) → vypnutie', async ({ page }) => {
    preskocMimo1440()
    email = (await zalozPouzivatela('2fa')).email
    await prihlas(page, email)
    await expect(page).toHaveURL(/\/zakazky$/)
    await otvorUcet(page)
    const dvaf = cast(page, 'Dvojstupňové overenie')
    await expect(dvaf).toContainText('Vypnuté.')

    // Zrušiť vráti focus na tlačidlo, ktorým sa začalo
    await dvaf.getByRole('button', { name: 'Zapnúť dvojstupňové overenie' }).click()
    await expect(poleHesla(page)).toBeFocused()
    await dvaf.getByRole('button', { name: 'Zrušiť' }).click()
    await expect(dvaf.getByRole('button', { name: 'Zapnúť dvojstupňové overenie' })).toBeFocused()

    // zlé heslo pri poli, správne → QR, kľúč, 10 záložných kódov a pole na kód
    await dvaf.getByRole('button', { name: 'Zapnúť dvojstupňové overenie' }).click()
    await poleHesla(page).fill('Zle-heslo-2026-xx')
    await dvaf.getByRole('button', { name: 'Pokračovať' }).click()
    await expect(poleHesla(page)).toHaveAccessibleDescription('Heslo nie je správne.')
    await poleHesla(page).fill(HESLO_E2E)
    await dvaf.getByRole('button', { name: 'Pokračovať' }).click()
    await expect(dvaf.getByRole('img', { name: 'QR kód pre aplikáciu na overovanie' })).toBeVisible()
    await expect(dvaf.getByRole('list', { name: 'Zapnutie dvojstupňového overenia' })).toBeFocused()
    const kluc = ((await dvaf.locator('[data-rz="kluc-2fa"]').textContent()) ?? '').replace(/\s+/g, '')
    expect(kluc).toMatch(/^[A-Z2-7]{16,}$/)
    const zalozne = await dvaf.getByRole('list', { name: 'Záložné kódy' }).getByRole('listitem').allTextContents()
    expect(zalozne.length).toBeGreaterThanOrEqual(8)
    await dvaf.getByLabel('Kód z aplikácie').fill(totpKod(kluc))
    await dvaf.getByRole('button', { name: 'Overiť a zapnúť' }).click()
    await expect(dvaf.getByRole('status')).toContainText('Dvojstupňové overenie je zapnuté.')
    await expect(dvaf).toContainText('Zapnuté.')
    await expect(dvaf.getByRole('button', { name: 'Nové záložné kódy' })).toBeFocused()

    // prihlásenie: po hesle krok kódu v tom istom vzhľade; zlý kód → riadok stavu; záložný kód prihlási
    await page.getByRole('main').getByRole('button', { name: 'Odhlásiť sa', exact: true }).click()
    await expect(page).toHaveURL(/\/prihlasenie$/)
    await prihlas(page, email)
    await expect(page.getByRole('heading', { level: 1, name: 'Dvojstupňové overenie' })).toBeVisible()
    await expect(page.getByLabel('Kód z aplikácie')).toBeFocused()
    await expect(page.getByLabel('Kód z aplikácie')).toHaveAccessibleDescription('Zadajte 6-miestny kód z aplikácie na overovanie.')
    await page.getByRole('button', { name: 'Overiť' }).click()
    await expect(page.getByLabel('Kód z aplikácie')).toHaveAccessibleDescription(/^Zadajte kód\./)
    await page.getByLabel('Kód z aplikácie').fill('000000')
    await page.getByRole('button', { name: 'Overiť' }).click()
    await expect(stavFormulara(page)).toHaveText('Kód nie je správny. Skúste to znova.')
    await page.getByRole('button', { name: 'Použiť záložný kód' }).click()
    await expect(page.getByLabel('Záložný kód')).toBeFocused()
    await page.getByLabel('Záložný kód').fill(zalozne[0]!)
    await page.getByRole('button', { name: 'Overiť' }).click()
    await expect(page).toHaveURL(/\/zakazky$/)

    // vypnutie heslom; focus na „Zapnúť“, keď sa prehľad obnoví
    await otvorUcet(page)
    await cast(page, 'Dvojstupňové overenie').getByRole('button', { name: 'Vypnúť' }).click()
    await poleHesla(page).fill(HESLO_E2E)
    await cast(page, 'Dvojstupňové overenie').getByRole('button', { name: 'Pokračovať' }).click()
    await expect(cast(page, 'Dvojstupňové overenie').getByRole('status')).toHaveText('Dvojstupňové overenie je vypnuté.')
    await expect(cast(page, 'Dvojstupňové overenie').getByRole('button', { name: 'Zapnúť dvojstupňové overenie' })).toBeFocused()
  })

  test('odhlásenie z Môjho účtu zruší reláciu', async ({ page }) => {
    preskocMimo1440()
    email = (await zalozPouzivatela('odhlasenie')).email
    await prihlas(page, email)
    await expect(page).toHaveURL(/\/zakazky$/)
    await otvorUcet(page)
    await page.getByRole('main').getByRole('button', { name: 'Odhlásiť sa', exact: true }).click()
    await expect(page).toHaveURL(/\/prihlasenie$/)
    await page.goto('/ucet')
    await expect(page).toHaveURL(/\/prihlasenie\?spat=%2Fucet/)
  })
})

test.describe('Môj účet (zdieľaný Rozpočtár – iba číta)', () => {
  test('časti v boxoch: meno · rola, prihlasovacie údaje, zmena hesla, 2FA, zariadenia ako tabuľka; bez prepínača témy', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorUcet(page)
    const main = page.getByRole('main')
    await expect(main.getByText(`${POUZIVATELIA_E2E.rozpoctar.meno} · Rozpočtár`)).toBeVisible()
    await expect(main.getByRole('heading', { level: 2 })).toHaveText(['Prihlasovacie údaje', 'Zmena hesla', 'Dvojstupňové overenie', 'Prihlásené zariadenia'])
    const udaje = cast(page, 'Prihlasovacie údaje')
    await expect(udaje.getByText(POUZIVATELIA_E2E.rozpoctar.email)).toBeVisible()
    await expect(udaje.getByText('Rozpočtár', { exact: true })).toBeVisible()
    const zariadenia = cast(page, 'Prihlásené zariadenia')
    await expect(zariadenia.getByRole('table', { name: 'Prihlásené zariadenia' }).locator('[data-relacia="aktualna"]')).toContainText('toto zariadenie')
    await expect(zariadenia.getByRole('button', { name: 'Odhlásiť z ostatných zariadení' })).toBeVisible()
    await expect(main.getByRole('button', { name: 'Odhlásiť sa', exact: true })).toBeVisible()
    // tmavý režim je iba v ponuke účtu v bočnom paneli
    await expect(main.getByRole('button', { name: /režim/ })).toHaveCount(0)
    await expect(ram(page)).toHaveAttribute('data-stav', 'mimo')
    // každá časť má nadpis a box (rámik 1 px, polomer 12 px); prihlasovacie údaje od 1 280 px v úzkom stĺpci vpravo
    for (const nadpis of ['Prihlasovacie údaje', 'Zmena hesla', 'Dvojstupňové overenie', 'Prihlásené zariadenia']) await overBox(cast(page, nadpis).locator(':scope > div').last())
    const udajeBox = await udaje.boundingBox()
    const hesloBox = await cast(page, 'Zmena hesla').boundingBox()
    if (udajeBox && hesloBox && (page.viewportSize()?.width ?? 0) >= 1280) {
      expect(udajeBox.x).toBeGreaterThan(hesloBox.x + hesloBox.width)
      expect(udajeBox.width).toBeLessThanOrEqual(341)
    }
    await overBezPretecenia(page)
    expect(chyby).toEqual([])
  })

  test('klávesnica: Zmeniť heslo a Zapnúť 2FA sa otvoria s focusom v poli, Zrušiť ho vráti na tlačidlo (nič sa nezmení)', async ({ page }) => {
    preskocMimo1440()
    await otvorUcet(page)
    const heslo = cast(page, 'Zmena hesla')
    await heslo.getByRole('button', { name: 'Zmeniť heslo' }).focus()
    await page.keyboard.press('Enter')
    await expect(poleHesla(page, 'Súčasné heslo')).toBeFocused()
    await heslo.getByRole('button', { name: 'Zrušiť' }).focus()
    await page.keyboard.press('Enter')
    await expect(heslo.getByRole('button', { name: 'Zmeniť heslo' })).toBeFocused()

    const dvaf = cast(page, 'Dvojstupňové overenie')
    const zapnut = dvaf.getByRole('button', { name: 'Zapnúť dvojstupňové overenie' })
    await zapnut.focus()
    await page.keyboard.press('Enter')
    await expect(poleHesla(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(dvaf.getByRole('button', { name: 'Zobraziť heslo – Heslo' })).toBeFocused()
    await dvaf.getByRole('button', { name: 'Zrušiť' }).focus()
    await page.keyboard.press('Enter')
    await expect(zapnut).toBeFocused()
  })

  test('ponuka účtu → Môj účet; prihlásený na /prihlasenie je presmerovaný preč', async ({ page }) => {
    preskocMimo1440()
    await otvorStranku(page, '/zakazky')
    await ponukaUctu(page).click()
    await page.getByRole('menuitem', { name: 'Môj účet' }).click()
    await expect(page).toHaveURL(/\/ucet$/)
    await page.goto('/prihlasenie?spat=%2Fucet')
    await expect(page).toHaveURL(/\/ucet$/)
  })
})

test.describe('Môj účet – Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('Správa je iba v bočnom paneli (Môj účet ju neopakuje)', async ({ page }) => {
    await otvorUcet(page)
    await expect(page.getByRole('main').getByRole('link', { name: 'Otvoriť Správu' })).toHaveCount(0)
    await overBezPretecenia(page)
    await pockajNaHydrataciu(page)
    await expect(hlavnaNavigacia(await otvorPanel(page)).getByRole('link', { name: 'Správa' })).toHaveAttribute('href', '/sprava')
  })
})
