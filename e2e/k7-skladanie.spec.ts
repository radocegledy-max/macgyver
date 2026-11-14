import { expect, test } from './priprava/test'
import { cakajNaUlozenie, nazovZakazky, otvorZakazku, prihlasenyAko, zalozZakazku } from './priprava/k4'
import { nastavVolbyModulu, upracK7, zalozZakazkuSMiestnostami } from './priprava/k7'
import {
  dlazdica,
  editor,
  hlavickaDlazdice,
  jeUzkeOkno,
  krok,
  lista,
  miestnostKde,
  otazkaKroku,
  otvorDynamicky,
  otvorRozpocet,
  riadokVyskytu,
  volba,
  vyskyty,
  zavriRozpocet,
} from './priprava/k7-skladanie'

/**
 * Krok 3 – dynamický konfigurátor 01 Stavba – práca (docs/KONFIGURATOR-DYNAMICKY.md §6, schválená ukážka): prázdna
 * zákazka so 7 miestnosťami (pás miestností, rýchle štarty, dlaždice), dlažba v dvoch výskytoch s presunom miestnosti
 * (oznam s Vrátiť, Ctrl Z), vlastný formát 90 × 90 za 50 € diagonálne = 57,50 € / m², súčasť, rýchly štart Kompletná
 * rekonštrukcia (30 položiek, 2 bez ceny) so skokom do poľa ceny, vzorová zákazka v novom ovládaní so skupinou
 * „Pôvodné položky (51)“ (Odobrať všetky → Vrátiť), Čitateľ a rozpočet naživo v dialógu pod 1 280 px.
 */

const ZAKLAD = 'K7 skladanie'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
/** obsahuje text (medzery aj pevné) */
const obsahuje = (text: string) => new RegExp(vyraz(text))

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

test.afterAll(async () => {
  await upracK7(ZAKLAD)
})

test('prázdna zákazka so 7 miestnosťami: miestnosti, rýchle štarty, kroky, dlaždice, prázdny rozpočet – bez starej tabuľky', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page)

  await expect(page.locator('[data-rz="tabulka-poloziek"]')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: 'Stavba – práca' })).toBeVisible()
  const mi = page.locator('[data-rz="pas-miestnosti"]')
  await expect(mi.locator('[data-rz="suhrn-miestnosti"]')).toHaveText(obsahuje('7 miestností · 68,4 m² podlahy · 195 m² stien'))
  await expect(mi.getByRole('listitem')).toHaveCount(7)
  await expect(mi.getByRole('listitem').first()).toHaveText(obsahuje('Obývačka 21,8 m²'))

  const starty = page.locator('[data-rz="rychly-start"]')
  await expect(starty).toHaveCount(3)
  await expect(starty.first()).toHaveText(obsahuje('Kompletná rekonštrukcia bytu30 položiek · 11 479 €'))

  await expect(page.locator('[data-rz="kroky-konfiguratora"] nav').getByRole('link')).toHaveCount(7)
  await expect(krok(page, 'Búranie')).toHaveAttribute('aria-current', 'step')
  await expect(otazkaKroku(page)).toHaveText('Čo sa bude búrať a odstraňovať?')
  await expect(hlavickaDlazdice(page, 'priecky')).toHaveAttribute('aria-pressed', 'false')
  await expect(hlavickaDlazdice(page, 'priecky')).toContainText(obsahuje('od 60,00 € / m²'))
  await expect(hlavickaDlazdice(page, 'omietka')).toContainText(obsahuje('4,80 € / m²'))

  const r = await otvorRozpocet(page)
  await expect(r.locator('[data-rz="rozpocet-prazdny"]')).toContainText('Zatiaľ nič.')
  await zavriRozpocet(page)
  await expect(lista(page).stav).toHaveText(obsahuje('0 položiek · 0,00 €'))
  await expect(lista(page).dalej).toHaveText(/Ďalej: Murovanie a omietky/)
})

test('dlažba v dvoch výskytoch: presun miestnosti s Vrátiť a Ctrl Z, 90 × 90 za 50 € diagonálne = 57,50 € / m², súčasť', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 4)
  await expect(otazkaKroku(page)).toHaveText('Aké podlahy sa budú klásť?')

  // zapnutie: prvý výskyt s mokrými miestnosťami, rozbalený editor
  await hlavickaDlazdice(page, 'dlazba').click()
  await expect(hlavickaDlazdice(page, 'dlazba')).toHaveAttribute('aria-pressed', 'true')
  const prvy = vyskyty(page, 'dlazba').first()
  await expect(riadokVyskytu(prvy)).toHaveAttribute('aria-expanded', 'true')
  await expect(riadokVyskytu(prvy)).toContainText(obsahuje('60 × 60 · Kúpeľňa, WC5,67 m²258,55 €'))
  await expect(editor(page).locator('[data-rz="rozpis"]')).toHaveText(obsahuje('Kúpeľňa 4,32 + WC 1,35 = 5,67 m²'))
  await expect(editor(page).locator('[data-rz="stitok-ceny"]')).toHaveText('z cenníka')
  await expect(page.locator('[data-rz="cena-vyskytu"] input')).toHaveValue('42,00')
  await cakajNaUlozenie(page)

  // vlastný formát 90 × 90 za 50 € a diagonálne = 57,50 € / m²
  await editor(page).locator('[data-rz="parameter-format"] [data-rz="pridat-vlastnu-volbu"]').click()
  const f = page.locator('[data-rz="vlastna-volba"]')
  await expect(f.getByLabel('Šírka')).toBeFocused()
  await f.getByRole('button', { name: 'Pridať' }).click()
  await expect(f.getByText('Doplňte šírku v cm.')).toBeVisible()
  await f.getByLabel('Šírka').fill('90')
  await f.getByLabel('Výška').fill('90')
  await f.getByLabel(/Cena za/).fill('50')
  await f.getByLabel(/Cena za/).press('Enter')
  await expect(lista(page).oznam).toContainText('Nová voľba „90 × 90“ – ponúkne sa aj pri ďalších')
  await expect(editor(page).getByRole('radio', { name: '90 × 90' })).toBeChecked()
  await volba(editor(page), 'Diagonálne').click()
  await expect(editor(page).locator('[data-rz="cena-po-priplatku"]')).toHaveText(obsahuje('= 57,50 € / m²'))
  await expect(editor(page).locator('[data-rz="stitok-ceny"]')).toHaveText('vaša cena')
  const r = await otvorRozpocet(page)
  await expect(r.locator('[data-rz="riadok-rozpoctu"]').first()).toContainText(obsahuje('Pokládka dlažby 90 × 90 cm, diagonálne – Kúpeľňa, WC'))
  await expect(r.locator('[data-rz="riadok-rozpoctu"]').first()).toContainText(obsahuje('5,67 m² × 57,50 €'))
  await zavriRozpocet(page)

  // súčasť: sokel z dlažby (vypnutý „+ 139,20 €“) → zapnutý riadok
  const sokel = editor(page).locator('[data-rz="sucast"][data-sucast="sokel"]')
  await expect(sokel.locator('[data-rz="suma-sucasti"]')).toHaveText(obsahuje('+ 139,20 €'))
  await sokel.getByRole('switch', { name: 'Sokel z dlažby' }).click()
  await expect(sokel.getByRole('switch', { name: 'Sokel z dlažby' })).toHaveAttribute('aria-checked', 'true')
  await expect(sokel.locator('[data-rz="suma-sucasti"]')).toHaveText(obsahuje('139,20 €'))
  await sokel.getByRole('switch', { name: 'Sokel z dlažby' }).click()
  await expect(sokel.getByRole('switch', { name: 'Sokel z dlažby' })).toHaveAttribute('aria-checked', 'false')

  // druhý výskyt: bez miestností, Kúpeľňa je v inej podlahe – klik ju presunie (oznam s Vrátiť)
  await dlazdica(page, 'dlazba').locator('[data-rz="pridat-vyskyt"]').click()
  await expect(vyskyty(page, 'dlazba')).toHaveCount(2)
  const druhy = vyskyty(page, 'dlazba').nth(1)
  await expect(riadokVyskytu(druhy)).toHaveAttribute('aria-expanded', 'true')
  await expect(miestnostKde(editor(page), 'Kúpeľňa')).toContainText('teraz v inej podlahe')
  await miestnostKde(editor(page), 'Kúpeľňa').click()
  await expect(lista(page).oznam).toContainText('Kúpeľňa presunutá z „Dlažba – 90 × 90“')
  await expect(riadokVyskytu(prvy)).toContainText(obsahuje('90 × 90 · Diagonálne · WC'))
  await expect(riadokVyskytu(druhy)).toContainText(obsahuje('60 × 60 · Kúpeľňa'))
  await lista(page).vratit.click()
  await expect(riadokVyskytu(prvy)).toContainText(obsahuje('90 × 90 · Diagonálne · Kúpeľňa, WC'))
  await expect(lista(page).oznam).not.toContainText('presunutá')

  // ešte raz a Ctrl Z (focus mimo poľa)
  await miestnostKde(editor(page), 'Kúpeľňa').click()
  await expect(riadokVyskytu(prvy)).toContainText(obsahuje('90 × 90 · Diagonálne · WC'))
  await page.locator('[data-rz="nadpis-konfiguratora"]').focus()
  await page.keyboard.press('Control+z')
  await expect(riadokVyskytu(prvy)).toContainText(obsahuje('90 × 90 · Diagonálne · Kúpeľňa, WC'))

  // ✕ druhého výskytu – oznam s Vrátiť
  await druhy.locator('[data-rz="odobrat-vyskyt"]').click()
  await expect(vyskyty(page, 'dlazba')).toHaveCount(1)
  await expect(lista(page).oznam).toContainText('Odobraté: Dlažba – 60 × 60')
  await lista(page).vratit.click()
  await expect(vyskyty(page, 'dlazba')).toHaveCount(2)
  await cakajNaUlozenie(page)
})

test('rýchly štart Kompletná rekonštrukcia: 30 položiek, 2 bez ceny, skok „bez ceny“ do poľa ceny, doplnenie; Začať odznova', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page)
  await page.locator('[data-rz="rychly-start"][data-start="kompletna"]').click()
  await expect(lista(page).oznam).toContainText('Nastavené: Kompletná rekonštrukcia bytu')
  await expect(page.locator('[data-rz="rychle-starty"]')).toHaveCount(0)
  await expect(lista(page).stav).toHaveText(obsahuje('30 položiek · 11 478,86 € · 2 bez ceny'))
  await expect(krok(page, 'Búranie')).toContainText(obsahuje('3 · 1 244 €'))
  await cakajNaUlozenie(page)

  // „bez ceny“ v lište → krok Dvere, focus do poľa ceny interiérových dverí
  await lista(page).bezCeny.click()
  await expect(page).toHaveURL(/krok=3/)
  const pole = page.locator(':focus')
  await expect(pole).toHaveAttribute('data-k', /^cena:/)
  await expect(pole).toHaveAttribute('placeholder', 'doplňte')
  await pole.fill('120')
  await pole.press('Enter')
  await expect(lista(page).stav).toHaveText(obsahuje('1 bez ceny'))
  await expect(dlazdica(page, 'intDvere').locator('[data-rz="stitok-ceny"]')).toHaveText('doplnené')

  // rozpočet: upozornenie skočí na súčasť bez ceny (kovanie)
  const r = await otvorRozpocet(page)
  await r.locator('[data-rz="rozpocet-bez-ceny"]').click()
  await expect(page.locator(':focus')).toHaveAttribute('data-k', /^cena:.+:kov$/)

  // Začať odznova (⋯) – bez potvrdenia, oznam s Vrátiť
  await page.getByRole('button', { name: /Ďalšie akcie – Stavba – práca/ }).click()
  await page.getByRole('menuitem', { name: 'Začať odznova' }).click()
  await expect(lista(page).stav).toHaveText(obsahuje('0 položiek · 0,00 €'))
  await expect(lista(page).oznam).toContainText('Všetko odobraté')
  await lista(page).vratit.click()
  await expect(lista(page).stav).toHaveText(obsahuje('30 položiek'))
  await cakajNaUlozenie(page)
})

test('vzorová zákazka: modul 01 v novom ovládaní so skupinou „Pôvodné položky (51)“, Odobrať všetky → Vrátiť', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  await otvorDynamicky(page)
  await expect(page.locator('[data-rz="tabulka-poloziek"]')).toHaveCount(0)
  await expect(page.locator('[data-rz="rychle-starty"]')).toBeVisible()

  let r = await otvorRozpocet(page)
  const skupina = r.locator('[data-rz="povodne-polozky"]')
  await expect(skupina.locator('[data-rz="povodne-prepni"]')).toHaveText(obsahuje('Pôvodné položky (51)8 893,58 €'))
  await expect(skupina.locator('[data-rz="povodne-prepni"]')).toHaveAttribute('aria-expanded', 'false')
  await skupina.locator('[data-rz="povodne-prepni"]').click()
  await expect(skupina.locator('[data-rz="riadok-povodny"]')).toHaveCount(51)
  await skupina.locator('[data-rz="odobrat-vsetky-povodne"]').click()
  await expect(r.locator('[data-rz="povodne-polozky"]')).toHaveCount(0)
  await expect(r.locator('[data-rz="rozpocet-prazdny"]')).toBeVisible()
  await zavriRozpocet(page)
  await expect(lista(page).oznam).toContainText('Odobraté pôvodné položky (51)')
  await expect(lista(page).stav).toHaveText(obsahuje('0 položiek · 0,00 €'))
  await lista(page).vratit.click()
  await expect(lista(page).stav).toHaveText(obsahuje('51 položiek · 8 893,58 €'))
  r = await otvorRozpocet(page)
  await expect(r.locator('[data-rz="povodne-prepni"]')).toHaveText(obsahuje('Pôvodné položky (51)'))
  await zavriRozpocet(page)
  await cakajNaUlozenie(page)
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('vidí zapnuté dlaždice a výskyty bez ovládania, bez rýchlych štartov a Začať odznova', async ({ page }, testInfo) => {
    const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo))
    await nastavVolbyModulu(id, 'stavba-praca', 'kompletna')
    await otvorZakazku(page, id)
    await otvorDynamicky(page, 4)
    await expect(page.locator('[data-rz="skladanie-dynamicke"] [aria-pressed]')).toHaveCount(0)
    await expect(page.locator('[data-rz="rychle-starty"]')).toHaveCount(0)
    await expect(dlazdica(page, 'plavajuca')).toBeVisible()
    await expect(dlazdica(page, 'dlazba')).toBeVisible()
    await expect(page.locator('[data-rz="vlastna-praca"]')).toHaveCount(0)
    await expect(riadokVyskytu(vyskyty(page, 'dlazba').first())).not.toHaveAttribute('aria-expanded', /.*/)
    await expect(page.locator('[data-rz="odobrat-vyskyt"]')).toHaveCount(0)
    await page.getByRole('button', { name: /Ďalšie akcie – Stavba – práca/ }).click()
    await expect(page.getByRole('menuitem', { name: 'Upraviť v tabuľke' })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Začať odznova' })).toHaveCount(0)
    await page.keyboard.press('Escape')
    const r = await otvorRozpocet(page)
    await expect(r.locator('[data-rz="odobrat-riadok"]')).toHaveCount(0)
    await expect(r.locator('[data-rz="krok-rozpoctu"]').first()).toContainText('Búranie')
  })
})

test('rozpočet naživo: pod 1 280 px dialóg zo spodnej lišty (Esc vráti focus), od 1 280 px pravý stĺpec; Ďalej prejde krokom', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo))
  await nastavVolbyModulu(id, 'stavba-praca', 'kupelna')
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 4)
  if (jeUzkeOkno(page)) {
    await expect(page.locator('[data-rz="rozpocet-stlpec"]')).toBeHidden()
    await expect(lista(page).rozpocet).toHaveText(/^Rozpočet \(\d+\)$/)
    await lista(page).rozpocet.click()
    const d = page.getByRole('dialog', { name: 'Rozpočet naživo' })
    await expect(d).toBeVisible()
    await expect(d.locator('[data-rz="krok-rozpoctu"]').first()).toContainText('Podlahy')
    await expect(d.locator('[data-rz="odobrat-riadok"]').first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(d).toBeHidden()
    await expect(lista(page).rozpocet).toBeFocused()
  } else {
    await expect(page.locator('[data-rz="rozpocet-stlpec"]')).toBeVisible()
    await expect(lista(page).rozpocet).toBeHidden()
  }
  await lista(page).dalej.click()
  await expect(page).toHaveURL(/krok=5/)
  await expect(otazkaKroku(page)).toBeFocused()
  await expect(otazkaKroku(page)).toHaveText('Kde budú obklady?')
  await expect(page.locator('[data-rz="detaily-kroku"]')).toContainText('Detaily k obkladu')
})
