import { expect, test } from './priprava/test'
import { cakajNaUlozenie, nazovZakazky, otvorZakazku, spodnaLista, upracZakazky, zalozZakazku } from './priprava/k4'
import {
  dialog,
  kartaPolozky,
  mnozstvo,
  nadpisKroku,
  nechajZapnute,
  otvorPonukuKroku,
  otvorSkladanie,
  riadokPostupu,
  SANITA,
  upracCennik,
  zalozPolozkuCennika,
  zalozZostavu,
} from './priprava/k4-skladanie'
import { rozpocetZakazky } from './priprava/plan'

/**
 * Zostavy v skladaní (Koncept 3 §4.4): tichý blok „Hotová zostava: …“ iba v kroku, kde má zostava položku, panel zostavy v dialógu – výber, počet, alternatívy, chýbajúca výmera doplnená v paneli –, jedna
 * dávka a jedno Vrátiť zmenu, zostavy mimo kroku v prehľade krokov a „Uložiť výber ako zostavu“ z ponuky ⋯.
 * Testovacie zostavy a položky cenníka (predpona „E2E Zostavy K4“) a zákazky sa po teste zmažú.
 */

const ZAKLAD = 'K4 zostavy'
const P = 'E2E Zostavy K4'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB))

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

const WC = 'WC závesné – komplet'
const UMYVADLO = 'Umývadlo s podomietkovou batériou'

test('zostava v kroku: blok iba v kroku s jej položkou (aj v prázdnom konfigurátore), panel s počtom, jedna dávka a jedno Vrátiť zmenu; ostatné v prehľade', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await nechajZapnute(id, [SANITA])
  await otvorZakazku(page, id)
  await otvorSkladanie(page, SANITA)
  const blok = page.locator('[data-rz="zostavy-kroku"]')
  // prázdny konfigurátor, prvý krok (Dlažba / Obklad): žiadna zostava tu nemá položku – blok nie je
  await expect(nadpisKroku(page)).toHaveText('Dlažba / Obklad – čo pôjde do ponuky?')
  await expect(blok).toHaveCount(0)
  // krok bez položky zostáv: blok nie je
  await otvorSkladanie(page, SANITA, 3)
  await expect(blok).toHaveCount(0)
  // krok WC: iba zostava s položkou v ňom
  await otvorSkladanie(page, SANITA, 5)
  await expect(blok.locator('[data-zostava]')).toHaveCount(1)
  await expect(blok).toContainText(`Hotová zostava: ${WC}`)
  const otvor = blok.getByRole('button', { name: `Pridať celú zostavu ${WC}` })
  await otvor.click()
  const panel = dialog(page, `Hotová zostava: ${WC}`)
  await expect(panel).toBeVisible()
  await expect(panel.locator('[data-riadok-zostavy]')).toHaveCount(5)
  for (const c of await panel.locator('[data-riadok-zostavy] input[type="checkbox"]').all()) await expect(c).toBeChecked()
  // počet zostáv: 2 × (množstvá z cenníka a pevné sa násobia)
  await panel.getByRole('button', { name: `Viac – počet zostáv ${WC}` }).click()
  await expect(panel.getByRole('textbox', { name: 'Počet' })).toHaveValue('2')
  await panel.getByRole('button', { name: 'Pridať do ponuky (5 položiek)' }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.locator('[data-rz="zostava-pridana"]')).toContainText(`Pridaná zostava „${WC}“ (2×) – 5 položiek.`)
  await expect(mnozstvo(kartaPolozky(page, 'Závesné WC'))).toHaveValue('2')
  await expect(spodnaLista(page).stav).toContainText(obsahuje('· 5 položiek'))
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === SANITA)?.polozky).toHaveLength(5)

  // jedno Vrátiť zmenu vráti celú zostavu
  await nadpisKroku(page).click()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(kartaPolozky(page, 'Závesné WC').getByRole('button', { name: 'Pridať Závesné WC' })).toBeVisible()
  await expect(spodnaLista(page).stav).toContainText(obsahuje('· 0 položiek'))

  // zostava, ktorá v kroku nie je, sa otvorí z prehľadu krokov
  await riadokPostupu(page).click()
  const prehlad = page.locator('[data-rz="prehlad-krokov"]')
  await prehlad.getByRole('list', { name: 'Zostavy konfigurátora' }).getByRole('button', { name: new RegExp(`Hotová zostava: ${UMYVADLO}`) }).click()
  await expect(dialog(page, `Hotová zostava: ${UMYVADLO}`)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page, `Hotová zostava: ${UMYVADLO}`)).toHaveCount(0)
  await cakajNaUlozenie(page)
})

test('panel zostavy: chýbajúca výmera doplnená v paneli, alternatívy „vyberte jednu“, nepredvolená položka; pridá sa aj výmera', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const sekcia = `${P} Práce ${testInfo.project.name}`
  const nazvy = { a: `${P} Penetrácia ${testInfo.project.name}`, b: `${P} Zakrývanie ${testInfo.project.name}`, c: `${P} Čistenie hrubé ${testInfo.project.name}`, d: `${P} Čistenie jemné ${testInfo.project.name}`, e: `${P} Odvoz ${testInfo.project.name}` }
  const a = await zalozPolozkuCennika({ nazov: nazvy.a, modul: 'calunenie', sekcia, mj: 'm2', nakup: '2' })
  const b = await zalozPolozkuCennika({ nazov: nazvy.b, modul: 'calunenie', sekcia, nakup: '10' })
  const c = await zalozPolozkuCennika({ nazov: nazvy.c, modul: 'calunenie', sekcia, nakup: '50' })
  const d = await zalozPolozkuCennika({ nazov: nazvy.d, modul: 'calunenie', sekcia, nakup: '80' })
  const e = await zalozPolozkuCennika({ nazov: nazvy.e, modul: 'calunenie', sekcia, nakup: '100' })
  const nazovZostavy = `${P} Maľovanie ${testInfo.project.name}`
  await zalozZostavu({
    modul: 'calunenie',
    nazov: nazovZostavy,
    polozky: [
      { id: a, pravidlo: 'vymera', vymera: 'steny' },
      { id: b, pravidlo: 'pevne', mnozstvo: '2' },
      { id: c, pravidlo: 'pevne', mnozstvo: '1', skupina: 'Čistenie' },
      { id: d, pravidlo: 'pevne', mnozstvo: '1', skupina: 'Čistenie', predvolena: false },
      { id: e, pravidlo: 'pevne', mnozstvo: '1', predvolena: false },
    ],
  })
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await nechajZapnute(id, ['calunenie'])
  await otvorZakazku(page, id)
  await otvorSkladanie(page, 'calunenie')
  // krok so sekciou zostavy (sekcia mimo šablóny je ďalším krokom)
  await riadokPostupu(page).click()
  await page.locator('[data-rz="prehlad-krokov"]').getByRole('button', { name: new RegExp(sekcia) }).click()
  await expect(nadpisKroku(page)).toHaveText(`${sekcia} – čo pôjde do ponuky?`)
  await page.locator('[data-rz="zostavy-kroku"]').getByRole('button', { name: `Pridať celú zostavu ${nazovZostavy}` }).click()
  const panel = dialog(page, `Hotová zostava: ${nazovZostavy}`)
  await expect(panel).toBeVisible()
  // výmera, ktorú zákazka nemá: pole v paneli (focus naň)
  const vymery = panel.locator('[data-rz="chybajuce-vymery"]')
  await expect(vymery).toBeVisible()
  const poleVymery = vymery.getByLabel(/^Plocha stien/)
  await expect(poleVymery).toBeFocused()
  await poleVymery.fill('30')
  await expect(panel.locator('[data-riadok-zostavy]').filter({ hasText: nazvy.a })).toContainText(obsahuje('30,00'))
  // alternatívy: hrubé čistenie predvolené, výber jemného ho zruší
  const skupina = panel.getByRole('group', { name: 'Vyberte jednu: Čistenie' })
  await expect(skupina.getByRole('radio', { name: nazvy.c })).toBeChecked()
  await skupina.getByRole('radio', { name: nazvy.d }).check()
  await expect(skupina.getByRole('radio', { name: nazvy.c })).not.toBeChecked()
  await expect(panel.getByRole('checkbox', { name: nazvy.e })).not.toBeChecked()
  await panel.getByRole('button', { name: 'Pridať do ponuky (3 položky)' }).click()
  await expect(panel).toHaveCount(0)
  await expect(kartaPolozky(page, nazvy.a)).toContainText('z výmery')
  await expect(mnozstvo(kartaPolozky(page, nazvy.b))).toHaveValue('2')
  await expect(mnozstvo(kartaPolozky(page, nazvy.d))).toHaveValue('1')
  await expect(kartaPolozky(page, nazvy.c).getByRole('button', { name: `Pridať ${nazvy.c}` })).toBeVisible()
  await expect(kartaPolozky(page, nazvy.e).getByRole('button', { name: `Pridať ${nazvy.e}` })).toBeVisible()
  await cakajNaUlozenie(page)
  const r = await rozpocetZakazky(id)
  expect(Number(r.vymery.find((v) => v.kod === 'steny')?.hodnota)).toBe(30)
})

test('Uložiť výber ako zostavu (ponuka ⋯): položka mimo cenníka sa vynechá, nová zostava je hneď v kroku', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await nechajZapnute(id, [SANITA])
  await otvorZakazku(page, id)
  await otvorSkladanie(page, SANITA)
  for (const n of ['Dlažba', 'Silikón']) await kartaPolozky(page, n).getByRole('button', { name: `Pridať ${n}` }).click()
  // položka mimo cenníka
  await page.locator('button[data-rz="vlastna-polozka"]').click()
  const v = dialog(page, 'Vlastná položka')
  await v.getByLabel('Názov').fill(`${P} mimo cenníka ${testInfo.project.name}`)
  await v.getByRole('button', { name: 'Pridať položku' }).click()
  await expect(v).toHaveCount(0)

  const menu = await otvorPonukuKroku(page)
  await menu.getByRole('menuitem', { name: 'Uložiť výber ako zostavu' }).click()
  const d = dialog(page, 'Uložiť výber ako zostavu')
  await expect(d).toBeVisible()
  await expect(d.getByLabel('Názov zostavy')).toBeFocused()
  await expect(d.locator('[data-rz="vynechane-z-vyberu"]')).toContainText('1 položka mimo cenníka sa vynechá')
  await expect(d.getByRole('heading', { name: 'Položky zostavy (2)' })).toBeVisible()
  // prázdny názov – hláška pri poli
  await d.getByRole('button', { name: 'Uložiť zostavu' }).click()
  await expect(d.getByText('Zadajte názov zostavy')).toBeVisible()
  const nazov = `${P} Moja zostava ${testInfo.project.name}`
  await d.getByLabel('Názov zostavy').fill(nazov)
  await d.getByRole('button', { name: 'Uložiť zostavu' }).click()
  await expect(d).toHaveCount(0)
  await expect(page.locator('[data-rz="zostavy-kroku"]')).toContainText(`Hotová zostava: ${nazov}`)
  await cakajNaUlozenie(page)
})
