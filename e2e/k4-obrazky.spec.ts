import { expect, test } from './priprava/test'
import { nazovZakazky, otvorZakazku, upracZakazky, zalozZakazku } from './priprava/k4'
import { kartaPolozky, konfigurator, mnozstvo, nadpisKroku, nechajZapnute, otvorSkladanie, riadokPostupu, upracCennik, zalozPolozkuCennika } from './priprava/k4-skladanie'

/**
 * Obrázky položiek cenníka v skladaní (Koncept 3 §4.4, časť konfigurátora): ak má obrázok aspoň jedna karta kroku,
 * plochu 96 px majú všetky (bez obrázka tichá zástupná plocha), inak žiadna; obrázok otvorí väčší náhľad (Esc ho
 * zavrie, focus sa vráti); vybraná karta obrázok ponechá. Nahratie obrázka v Správe testuje Správa. Položky cenníka
 * s obrázkom si test pripraví priamo v databáze (predpona „E2E Obrázky K4“) a po sebe ich zmaže.
 */

const ZAKLAD = 'K4 obrázky'
const P = 'E2E Obrázky K4'

const chyby: string[] = []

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

test('karty kroku: obrázok s väčším náhľadom, bez obrázka zástupná plocha; Esc vráti focus; vybraná karta obrázok ponechá', async ({ page }, testInfo) => {
  const sekcia = `${P} sekcia ${testInfo.project.name}`
  const sObrazkom = `${P} S obrázkom ${testInfo.project.name}`
  const bezObrazka = `${P} Bez obrázka ${testInfo.project.name}`
  await zalozPolozkuCennika({ nazov: sObrazkom, modul: 'calunenie', sekcia, obrazok: { sirka: 400, vyska: 300 } })
  await zalozPolozkuCennika({ nazov: bezObrazka, modul: 'calunenie', sekcia })
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await nechajZapnute(id, ['calunenie'])
  await otvorZakazku(page, id)
  await otvorSkladanie(page, 'calunenie')

  // krok zo sekcie cenníka mimo šablóny (z prehľadu krokov)
  await riadokPostupu(page).click()
  await page.locator('[data-rz="prehlad-krokov"]').getByRole('button', { name: new RegExp(sekcia) }).click()
  await expect(nadpisKroku(page)).toHaveText(`${sekcia} – čo pôjde do ponuky?`)

  const a = kartaPolozky(page, sObrazkom)
  const b = kartaPolozky(page, bezObrazka)
  const zvacsit = a.getByRole('button', { name: `Zväčšiť obrázok – ${sObrazkom}` })
  await expect(zvacsit).toBeVisible()
  const img = zvacsit.locator('img')
  await expect(img).toHaveAttribute('alt', '')
  expect(await img.evaluate(async (i: HTMLImageElement) => {
    if (!i.complete) await new Promise((r) => i.addEventListener('load', r, { once: true }))
    return i.naturalWidth
  })).toBe(400)
  // karta bez obrázka má tichú zástupnú plochu rovnakej výšky – názvy sú v rade zarovnané
  const plocha = b.locator('div[aria-hidden="true"].h-24')
  await expect(plocha).toBeVisible()
  await expect(b.getByRole('button', { name: /^Zväčšiť obrázok/ })).toHaveCount(0)
  const [ya, yb] = await Promise.all([a.getByRole('heading').boundingBox(), b.getByRole('heading').boundingBox()])
  const vRade = ya && yb && Math.abs(ya.x - yb.x) > 10
  if (vRade) expect(Math.abs((ya?.y ?? 0) - (yb?.y ?? 0))).toBeLessThan(2)

  // väčší náhľad: dialóg, Esc ho zavrie a focus sa vráti na obrázok
  await zvacsit.click()
  const nahlad = page.locator('[data-rz="vacsi-nahlad"]')
  await expect(nahlad).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(nahlad).toBeHidden()
  await expect(zvacsit).toBeFocused()

  // vybraná karta: obrázok ostáva, pod ním stepper
  await a.getByRole('button', { name: `Pridať ${sObrazkom}` }).click()
  await expect(a).toHaveClass(/ramik-vybrany/)
  await expect(zvacsit).toBeVisible()
  await expect(mnozstvo(a)).toHaveValue('1')
  // nič nepreteká do strany
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('krok, v ktorom žiadna karta obrázok nemá: bez plôch obrázka (karty sú nižšie)', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await nechajZapnute(id, ['calunenie'])
  await otvorZakazku(page, id)
  await otvorSkladanie(page, 'calunenie')
  await expect(nadpisKroku(page)).toHaveText('Čalúnenie – čo pôjde do ponuky?')
  const karty = konfigurator(page).locator('[data-karta]')
  await expect(karty.first()).toBeVisible()
  await expect(konfigurator(page).locator('[data-rz="zvacsit-obrazok"]')).toHaveCount(0)
  await expect(konfigurator(page).locator('[data-karta] div[aria-hidden="true"].h-24')).toHaveCount(0)
})
