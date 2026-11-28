import { expect, test } from './priprava/test'
import { nazovZakazky, otvorZakazku, upracZakazky, zalozZakazku } from './priprava/k4'
import { aktivnaZalozka, konfigurator, mnozstvo, nechajZapnute, otvorSekciu, otvorSkladanie, pridat, riadokPolozky, upracCennik, zalozPolozkuCennika } from './priprava/k4-skladanie'
import { modulyBezDefinicie } from './priprava/bez-definicie'

/**
 * Obrázky položiek cenníka v skladaní (Vzhľad B §4.4): ak má obrázok aspoň jedna položka sekcie, je pred názvom náhľad
 * 40 px a ostatné riadky majú prázdne miesto tej istej šírky (názvy sú zarovnané), inak žiadny; náhľad otvorí väčší
 * náhľad (Esc ho zavrie, focus sa vráti); vybraný riadok náhľad ponechá. Nahratie obrázka v Správe testuje Správa.
 * Položky cenníka s obrázkom si test pripraví priamo v databáze (predpona „E2E Obrázky K4“) a po sebe ich zmaže.
 */

const ZAKLAD = 'K4 obrázky'
const P = 'E2E Obrázky K4'

const chyby: string[] = []

// tabuľkový konfigurátor (bez definície): po k17 má definíciu každý modul 01 – 18, tento súbor si ju zruší (docs/KOLO-K17.md K6)
modulyBezDefinicie(['calunenie'])

test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('console', (s) => {
    if (s.type() === 'error') chyby.push(s.text())
  })
  page.on('pageerror', (e) => chyby.push(e.message))
})

test.afterEach(async ({ page }) => {
  await page.waitForLoadState('networkidle').catch(() => {})
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

test.beforeAll(() => upracCennik(P))
test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
  await upracCennik(P)
})

test('riadky sekcie: náhľad 40 px s väčším náhľadom, bez obrázka prázdne miesto (názvy zarovnané); Esc vráti focus; vybraný riadok náhľad ponechá', async ({ page }, testInfo) => {
  const sekcia = `${P} sekcia ${testInfo.project.name}`
  const sObrazkom = `${P} S obrázkom ${testInfo.project.name}`
  const bezObrazka = `${P} Bez obrázka ${testInfo.project.name}`
  await zalozPolozkuCennika({ nazov: sObrazkom, modul: 'calunenie', sekcia, obrazok: { sirka: 400, vyska: 300 } })
  await zalozPolozkuCennika({ nazov: bezObrazka, modul: 'calunenie', sekcia })
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await nechajZapnute(id, ['calunenie'])
  await otvorZakazku(page, id)
  await otvorSkladanie(page, 'calunenie')

  // sekcia cenníka mimo šablóny (ďalšia záložka)
  await otvorSekciu(page, sekcia)

  const a = riadokPolozky(page, sObrazkom)
  const b = riadokPolozky(page, bezObrazka)
  const zvacsit = a.getByRole('button', { name: `Zväčšiť obrázok – ${sObrazkom}` })
  await expect(zvacsit).toBeVisible()
  const img = zvacsit.locator('img')
  await expect(img).toHaveAttribute('alt', '')
  expect(await img.evaluate(async (i: HTMLImageElement) => {
    if (!i.complete) await new Promise((r) => i.addEventListener('load', r, { once: true }))
    return i.naturalWidth
  })).toBe(400)
  const rozmer = await zvacsit.boundingBox()
  expect(Math.round(rozmer?.width ?? 0)).toBe(40)
  // riadok bez obrázka má prázdne miesto tej istej šírky – názvy sú zarovnané pod sebou
  await expect(b.getByRole('button', { name: /^Zväčšiť obrázok/ })).toHaveCount(0)
  const [xa, xb] = await Promise.all([a.locator('[data-nazov]').boundingBox(), b.locator('[data-nazov]').boundingBox()])
  expect(Math.abs((xa?.x ?? 0) - (xb?.x ?? 1))).toBeLessThan(1)

  // väčší náhľad: dialóg, Esc ho zavrie a focus sa vráti na náhľad
  await zvacsit.click()
  const nahlad = page.locator('[data-rz="vacsi-nahlad"]')
  await expect(nahlad).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(nahlad).toBeHidden()
  await expect(zvacsit).toBeFocused()

  // vybraný riadok: náhľad ostáva, pole množstva
  await pridat(a).click()
  await expect(a).toHaveAttribute('data-vybrany', 'true')
  await expect(zvacsit).toBeVisible()
  await expect(mnozstvo(a)).toHaveValue('1')
  // nič nepreteká do strany
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('sekcia, v ktorej žiadna položka obrázok nemá: bez náhľadov aj bez prázdneho miesta', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await nechajZapnute(id, ['calunenie'])
  await otvorZakazku(page, id)
  await otvorSkladanie(page, 'calunenie')
  await expect(aktivnaZalozka(page)).toHaveText('Čalúnenie')
  const riadky = konfigurator(page).locator('[data-karta]')
  await expect(riadky.first()).toBeVisible()
  await expect(konfigurator(page).locator('[data-rz="zvacsit-obrazok"]')).toHaveCount(0)
  // názov začína hneď za zaškrtnutím (bez miesta na náhľad)
  const [ck, nazov] = await Promise.all([riadky.first().locator('[data-rz="vyber-polozky"]').boundingBox(), riadky.first().locator('[data-nazov]').boundingBox()])
  expect((nazov?.x ?? 0) - (ck?.x ?? 0)).toBeLessThan(60)
})
