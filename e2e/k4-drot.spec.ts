import type { Page } from '@playwright/test'
import { NB } from '../lib/kalkulacia/format.ts'
import { nastavAiZakazky } from './priprava/databaza'
import { cakajNaUlozenie, hornaLista, nazovZakazky, otvorZakazku, spodnaLista, upracZakazky, vratitZmenu, zalozZakazku } from './priprava/k4'
import {
  dialog,
  kartaPolozky,
  konfigurator,
  mnozstvo,
  nadpisKroku,
  nastavInterne,
  nechajZapnute,
  otvorPonukuKroku,
  otvorSkladanie,
  pridajVymeru,
  riadokPostupu,
  SANITA,
  upracCennik,
  zalozPolozkuCennika,
  zalozZostavu,
} from './priprava/k4-skladanie'
import { rozpocetZakazky } from './priprava/plan'
import { expect, test } from './priprava/test'

/**
 * Drôty novej cesty (Koncept 3) – správanie, ktoré prestavba rozhrania nesmela pokaziť, overené na desktope (nejde
 * o rozloženie): Vrátiť zmenu po krokoch až po prázdnu zákazku a Znova, dialóg prirážky s Vrátiť zmenu, zostava
 * s počtom a s koeficientom (číslo bez väzby), asistent (Prijať všetky, Zamietnuť, AI vypnutá pre zákazku, konfigurátor
 * mimo Stavby) a Tabuľka (odstránenie sekcie, presun položky, väzba na výmeru, režim ceny, vloženie zo schránky – každé
 * s Vrátiť zmenu). Limity tela `/api/ai/import` a `/api/ai/sprievodca` (413) overuje `lib/ai/trasy.db.test.ts`.
 */

const ZAKLAD = 'K4 drôty'
const CENNIK = 'E2E drôty'
const SERVER = { timeout: 20_000 }
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `[ ${NB}\u202f]`))

test.beforeEach(async ({ page }, testInfo) => {
  void page
  test.skip(testInfo.project.name !== 'desk-1440', 'drôty nezávisia od šírky okna')
})
test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
  await upracCennik(CENNIK)
})

const polozkyModulu = async (id: string, kod: string) => (await rozpocetZakazky(id)).moduly.find((m) => m.kod === kod)?.polozky ?? []

test('Vrátiť zmenu po krokoch až po prázdnu zákazku, potom Znova (Ctrl Shift Z) všetko vráti', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await nechajZapnute(id, [SANITA])
  await otvorZakazku(page, id)
  await otvorSkladanie(page, SANITA)
  const dlazba = kartaPolozky(page, 'Dlažba')
  const obklad = kartaPolozky(page, 'Obklad')
  await dlazba.getByRole('button', { name: 'Pridať Dlažba' }).click()
  await cakajNaUlozenie(page)
  await dlazba.getByRole('button', { name: 'Viac – Dlažba' }).click()
  await expect(mnozstvo(dlazba)).toHaveValue('2,00')
  await cakajNaUlozenie(page)
  await obklad.getByRole('button', { name: 'Pridať Obklad' }).click()
  await cakajNaUlozenie(page)
  expect(await polozkyModulu(id, SANITA)).toHaveLength(2)

  await vratitZmenu(page).click()
  await expect(obklad.getByRole('button', { name: 'Pridať Obklad' })).toBeVisible()
  await vratitZmenu(page).click()
  await expect(mnozstvo(dlazba)).toHaveValue('1,00')
  await vratitZmenu(page).click()
  await expect(dlazba.getByRole('button', { name: 'Pridať Dlažba' })).toBeVisible()
  await expect(vratitZmenu(page)).toBeDisabled()
  await expect(spodnaLista(page).stav).toContainText(obsahuje('0,00 € · 0 položiek'))
  await cakajNaUlozenie(page)
  expect(await polozkyModulu(id, SANITA)).toHaveLength(0)

  await nadpisKroku(page).click()
  for (let i = 0; i < 3; i++) await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(mnozstvo(dlazba)).toHaveValue('2,00')
  await expect(mnozstvo(obklad)).toHaveValue('1,00')
  await cakajNaUlozenie(page)
  expect((await polozkyModulu(id, SANITA)).map((p) => [p.predmet, p.mnozstvo])).toEqual([
    ['Dlažba', '2'],
    ['Obklad', '1'],
  ])
})

test('dialóg prirážky konfigurátora (interné údaje): nová prirážka v lište aj v súčtoch, Vrátiť zmenu ju vráti', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  await otvorSkladanie(page, 'stavba-praca')
  await nastavInterne(page, true)
  const lista = spodnaLista(page).lista
  await expect(lista.locator('[data-rz="interne-listy"]')).toContainText(obsahuje('prirážka 20,0 %'))
  const spolu = hornaLista(page).locator('[data-rz="zakazka-spolu"]')
  const pred = await spolu.textContent()
  await lista.locator('[data-rz="prirazka-listy"]').click()
  const d = dialog(page, 'Prirážka konfigurátora')
  const presne = d.getByRole('textbox', { name: 'Prirážka konfigurátora presne, v percentách' })
  await presne.fill('30')
  await presne.press('Enter')
  await d.getByRole('button', { name: 'Hotovo' }).click()
  await expect(lista.locator('[data-rz="interne-listy"]')).toContainText(obsahuje('prirážka 30,0 %'))
  await expect(spolu).not.toHaveText(pred ?? '')
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'stavba-praca')?.prirazka).toBe('0.3')
  await vratitZmenu(page).click()
  await expect(lista.locator('[data-rz="interne-listy"]')).toContainText(obsahuje('prirážka 20,0 %'))
  await expect(spolu).toHaveText(pred ?? '')
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'stavba-praca')?.prirazka).toBe('0.2')
})

test('zostava s počtom a koeficientom: pevné množstvo × počet, výmera × koeficient ako číslo bez väzby (nenásobí sa)', async ({ page }, testInfo) => {
  const sekcia = `${CENNIK} Práce`
  const a = await zalozPolozkuCennika({ nazov: `${CENNIK} Stierka`, modul: 'calunenie', sekcia, mj: 'm2', nakup: '3' })
  const b = await zalozPolozkuCennika({ nazov: `${CENNIK} Vrecia`, modul: 'calunenie', sekcia, nakup: '5' })
  const nazovZostavy = `${CENNIK} Stierkovanie`
  await zalozZostavu({
    modul: 'calunenie',
    nazov: nazovZostavy,
    polozky: [
      { id: a, pravidlo: 'vymera', vymera: 'steny', koeficient: '1.1' },
      { id: b, pravidlo: 'pevne', mnozstvo: '2' },
    ],
  })
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await nechajZapnute(id, ['calunenie'])
  await pridajVymeru(id, { kod: 'steny', nazov: 'Plocha stien', hodnota: '30' })
  await otvorZakazku(page, id)
  await otvorSkladanie(page, 'calunenie')
  await riadokPostupu(page).click()
  await page.locator('[data-rz="prehlad-krokov"]').getByRole('button', { name: new RegExp(sekcia) }).click()
  await expect(nadpisKroku(page)).toHaveText(`${sekcia} – čo pôjde do ponuky?`)
  await page.locator('[data-rz="zostavy-kroku"]').getByRole('button', { name: `Pridať celú zostavu ${nazovZostavy}` }).click()
  const panel = dialog(page, `Hotová zostava: ${nazovZostavy}`)
  await panel.getByRole('button', { name: `Viac – počet zostáv ${nazovZostavy}` }).click()
  await expect(panel.getByRole('textbox', { name: 'Počet' })).toHaveValue('2')
  await panel.getByRole('button', { name: /^Pridať do ponuky/ }).click()
  await expect(panel).toHaveCount(0)
  await expect(mnozstvo(kartaPolozky(page, `${CENNIK} Vrecia`))).toHaveValue('4')
  await expect(mnozstvo(kartaPolozky(page, `${CENNIK} Stierka`))).toHaveValue('33,00')
  await cakajNaUlozenie(page)
  const p = await polozkyModulu(id, 'calunenie')
  expect(p.find((x) => x.predmet === `${CENNIK} Stierka`)).toMatchObject({ vazba: null, mnozstvo: '33' })
  expect(p.find((x) => x.predmet === `${CENNIK} Vrecia`)).toMatchObject({ mnozstvo: '4' })
  // jedno Vrátiť zmenu vráti celú zostavu
  await vratitZmenu(page).click()
  await cakajNaUlozenie(page)
  expect(await polozkyModulu(id, 'calunenie')).toHaveLength(0)
})

test.describe('asistent (mock AI)', () => {
  const panel = (page: Page) => page.getByRole('dialog', { name: 'Asistent a kontrola' })
  const otvorPanel = async (page: Page) => {
    await hornaLista(page).getByRole('button', { name: /^Asistent/ }).click()
    await expect(panel(page)).toBeVisible()
  }

  test('návrhy cien: Prijať všetky (počet bez ceny klesne, jedno Vrátiť zmenu), Zamietnuť (návrh zmizne, cena ostane)', async ({ page }, testInfo) => {
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
    await otvorZakazku(page, id)
    await otvorSkladanie(page, 'stavba-praca')
    const bezCeny = (n: number) => spodnaLista(page).lista.getByRole('button', { name: obsahuje(`${n} bez ceny`) })
    await expect(bezCeny(4)).toBeVisible()
    await otvorPanel(page)
    const navrh = panel(page).locator('li[data-navrh-ceny]').filter({ hasText: 'Osadenie interiérových dverí' })
    await expect(navrh).toHaveAttribute('data-stav', 'navrh', SERVER)
    // Zamietnuť: návrh zmizne, nič sa nezmení
    await navrh.getByRole('button', { name: 'Zamietnuť' }).click()
    await expect(navrh).toHaveCount(0)
    await expect(bezCeny(4)).toBeVisible()
    await expect(vratitZmenu(page)).toBeDisabled()
    await page.keyboard.press('Escape')

    // nová kópia: Prijať všetky
    const id2 = await zalozZakazku(nazovZakazky(`${ZAKLAD} prijať`, testInfo), { vzor: true })
    await otvorZakazku(page, id2)
    await otvorSkladanie(page, 'stavba-praca')
    await otvorPanel(page)
    const navrh2 = panel(page).locator('li[data-navrh-ceny]').filter({ hasText: 'Osadenie interiérových dverí' })
    await expect(navrh2).toHaveAttribute('data-stav', 'navrh', SERVER)
    const n = await panel(page).locator('li[data-navrh-ceny][data-stav="navrh"]').count()
    await panel(page).getByRole('button', { name: 'Prijať všetky' }).click()
    await expect(panel(page).locator('li[data-navrh-ceny][data-stav="navrh"]')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(bezCeny(4 - n)).toBeVisible()
    await cakajNaUlozenie(page)
    expect((await polozkyModulu(id2, 'stavba-praca')).find((p) => p.predmet === 'Osadenie interiérových dverí')?.nakupMj).not.toBeNull()
    await vratitZmenu(page).click()
    await expect(bezCeny(4)).toBeVisible()
    await cakajNaUlozenie(page)
    expect(id).not.toBe(id2)
  })

  test('AI vypnutá pre zákazku: panel to povie, kontroly a cieľový príkaz fungujú ďalej', async ({ page }, testInfo) => {
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
    await nastavAiZakazky(id, false)
    await otvorZakazku(page, id)
    await otvorSkladanie(page, 'stavba-praca')
    await otvorPanel(page)
    await expect(panel(page)).toContainText('AI asistent je pre túto zákazku vypnutý.', SERVER)
    await expect(panel(page).locator('li[data-navrh-ceny][data-stav="navrh"]')).toHaveCount(0)
    const prikaz = panel(page).getByRole('textbox', { name: 'Príkaz' })
    await prikaz.fill('zaokrúhli predaj na 9 000 €')
    await prikaz.press('Enter')
    const vysledok = panel(page).locator('[data-rz="cmd-res"]')
    await expect(vysledok).toContainText(obsahuje('9 000,00 €'), SERVER)
    await vysledok.getByRole('button', { name: 'Prijať' }).click()
    await page.keyboard.press('Escape')
    await expect(spodnaLista(page).stav).toContainText(obsahuje('9 000,00 €'))
    await cakajNaUlozenie(page)
  })

  test('asistent v konfigurátore mimo Stavby (09): súvislosti konfigurátora a cieľový príkaz na prirážku', async ({ page }, testInfo) => {
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
    await otvorZakazku(page, id)
    await otvorSkladanie(page, SANITA)
    await otvorPanel(page)
    await expect(panel(page).locator('li[data-pravidlo]').first()).toBeVisible(SERVER)
    const prikaz = panel(page).getByRole('textbox', { name: 'Príkaz' })
    await prikaz.fill('zvýš prirážku na 35 %')
    await prikaz.press('Enter')
    const vysledok = panel(page).locator('[data-rz="cmd-res"]')
    await expect(vysledok).toContainText(obsahuje('35,00 %'), SERVER)
    await vysledok.getByRole('button', { name: 'Prijať' }).click()
    await cakajNaUlozenie(page)
    expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === SANITA)?.prirazka).toBe('0.35')
  })
})

test.describe('tabuľka', () => {
  const PARAPETY = 'Demontáž parapetných dosiek'
  const DVERE = 'Demontáž pôvodných vchodových dverí a zárubne (výsek zárubne a príprava staveb. otvoru)'
  const STENY = 'Demontáž časti nenosných murovaných stien do hr. 100cm'
  const sekcia = (page: Page, nazov: string) => page.getByRole('region', { name: nazov, exact: true })

  async function otvorTabulku(page: Page, nazov: string): Promise<string> {
    const id = await zalozZakazku(nazov, { vzor: true })
    await otvorZakazku(page, id)
    await otvorSkladanie(page, 'stavba-praca')
    await (await otvorPonukuKroku(page)).getByRole('menuitem', { name: 'Upraviť v tabuľke' }).click()
    await expect(konfigurator(page)).toHaveAttribute('data-pohlad', 'tabulka')
    const hlavicka = sekcia(page, 'Práce búracie').getByRole('button').first()
    if ((await hlavicka.getAttribute('aria-expanded')) !== 'true') await hlavicka.click()
    return id
  }
  const otvorDetail = async (page: Page, nazov: string) => {
    await page.getByRole('button', { name: `Detail položky ${nazov}` }).click()
    const d = page.locator('[data-row] [data-detail]')
    await expect(d).toBeVisible()
    return d
  }

  test('odstránenie sekcie s položkami (potvrdenie) a presun položky do inej sekcie – každé jedným Vrátiť zmenu späť', async ({ page }, testInfo) => {
    const id = await otvorTabulku(page, nazovZakazky(ZAKLAD, testInfo))
    const pocet = (await polozkyModulu(id, 'stavba-praca')).length
    await sekcia(page, 'Práce búracie').getByRole('button', { name: 'Ďalšie akcie – Práce búracie' }).click()
    await page.getByRole('menu', { name: 'Ďalšie akcie – Práce búracie' }).getByRole('menuitem', { name: 'Odstrániť sekciu' }).click()
    const potvrdenie = page.getByRole('alertdialog')
    await expect(potvrdenie).toContainText('Práce búracie')
    await potvrdenie.getByRole('button', { name: 'Odstrániť sekciu' }).click()
    await expect(sekcia(page, 'Práce búracie')).toHaveCount(0)
    await cakajNaUlozenie(page)
    const po = (await polozkyModulu(id, 'stavba-praca')).length
    expect(po).toBeLessThan(pocet)
    await vratitZmenu(page).click()
    await expect(sekcia(page, 'Práce búracie')).toBeVisible()
    await cakajNaUlozenie(page)
    expect((await polozkyModulu(id, 'stavba-praca')).length).toBe(pocet)

    // presun položky do sekcie „Práce murárske“
    const hlavicka = sekcia(page, 'Práce búracie').getByRole('button').first()
    if ((await hlavicka.getAttribute('aria-expanded')) !== 'true') await hlavicka.click()
    const d = await otvorDetail(page, PARAPETY)
    const vyber = d.locator('[data-rz="presun"]')
    const ciel = await vyber.locator('option', { hasText: 'Práce murárske' }).first().getAttribute('value')
    await vyber.selectOption(ciel as string)
    await d.getByRole('button', { name: 'Presunúť' }).click()
    await cakajNaUlozenie(page)
    const r = await rozpocetZakazky(id)
    const stavba = r.moduly.find((m) => m.kod === 'stavba-praca')!
    const murarske = stavba.sekcie.find((s) => s.nazov === 'Práce murárske')!.id
    expect(stavba.polozky.find((p) => p.predmet === PARAPETY)?.sekciaId).toBe(murarske)
    await page.keyboard.press('Escape')
    await vratitZmenu(page).click()
    await cakajNaUlozenie(page)
    const r2 = (await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'stavba-praca')!
    expect(r2.polozky.find((p) => p.predmet === PARAPETY)?.sekciaId).not.toBe(murarske)
  })

  test('detail riadku: väzba na výmeru a režim ceny (pevná predajná) – Vrátiť zmenu po krokoch', async ({ page }, testInfo) => {
    const id = await otvorTabulku(page, nazovZakazky(ZAKLAD, testInfo))
    const d = await otvorDetail(page, STENY)
    const vazba = d.locator('[data-rz="vazba"]')
    const steny = await vazba.locator('option', { hasText: 'Plocha stien' }).first().getAttribute('value')
    await vazba.selectOption(steny as string)
    await expect(page.getByRole('textbox', { name: `Množstvo – ${STENY}` })).toHaveValue(/^72,80?$/)
    await cakajNaUlozenie(page)
    let p = (await polozkyModulu(id, 'stavba-praca')).find((x) => x.predmet === STENY)!
    expect(p.vazba).toBe('steny')

    await d.getByRole('group', { name: 'Režim ceny' }).getByRole('button', { name: 'Pevná predajná' }).click()
    await cakajNaUlozenie(page)
    p = (await polozkyModulu(id, 'stavba-praca')).find((x) => x.predmet === STENY)!
    expect(p.rezim).toBe('fixed')

    await page.keyboard.press('Escape')
    await vratitZmenu(page).click()
    await cakajNaUlozenie(page)
    p = (await polozkyModulu(id, 'stavba-praca')).find((x) => x.predmet === STENY)!
    expect(p.rezim).not.toBe('fixed')
    expect(p.vazba).toBe('steny')
    await vratitZmenu(page).click()
    await cakajNaUlozenie(page)
    p = (await polozkyModulu(id, 'stavba-praca')).find((x) => x.predmet === STENY)!
    expect(p.vazba).toBeNull()
  })

  test('vloženie stĺpca zo schránky do množstiev – jedna dávka, jedno Vrátiť zmenu', async ({ page }, testInfo) => {
    const id = await otvorTabulku(page, nazovZakazky(ZAKLAD, testInfo))
    const bunka = page.getByRole('textbox', { name: `Množstvo – ${PARAPETY}` })
    const dalsia = page.getByRole('textbox', { name: `Množstvo – ${DVERE}` })
    const povodne = [await bunka.inputValue(), await dalsia.inputValue()]
    await bunka.focus()
    await bunka.evaluate((el) => {
      const dt = new DataTransfer()
      dt.setData('text/plain', '5\n6\n')
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
    })
    await expect(bunka).toHaveValue('5')
    await expect(dalsia).toHaveValue('6')
    await cakajNaUlozenie(page)
    const p = await polozkyModulu(id, 'stavba-praca')
    expect([p.find((x) => x.predmet === PARAPETY)?.mnozstvo, p.find((x) => x.predmet === DVERE)?.mnozstvo]).toEqual(['5', '6'])
    await nadpisKroku(page).click()
    await page.keyboard.press('ControlOrMeta+z')
    await expect(bunka).toHaveValue(povodne[0] as string)
    await expect(dalsia).toHaveValue(povodne[1] as string)
    await cakajNaUlozenie(page)
  })
})
