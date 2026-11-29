import type { Locator, Page } from '@playwright/test'
import { cakajNaUlozenie, jeMobil, kontextObrazovky, nazovZakazky, otvorPanel, otvorZakazku, prihlasenyAko, spodnaLista, upracZakazky, vratitZmenu, zalozZakazku, zavriPanel } from './priprava/k4'
import { otvorPonuku, ponuka } from './priprava/k4-ponuka'
import { viacVymer } from './priprava/k4-kroky12'
import { zalozZakazkuSMiestnostami } from './priprava/k7'
import { bezPretecenia, boxMiestnosti, kodyMiestnosti, oznamListy, poleMiestnosti, riadokMiestnosti } from './priprava/k7-miestnosti'
import { editor, hlavickaDlazdice, lista, otvorDynamicky } from './priprava/k7-skladanie'
import { expect, test } from './priprava/test'

/**
 * Obrazovky kola k19, balík B2 (docs/KOLO-K19.md §4 – nálezy prechodu očami):
 * - B1 – Ponuka: tichý riadok „Zaokrúhlenie“ nad Spolu, ako v Náhľade a PDF;
 * - B4 – Ctrl Z / Ctrl Shift Z v poli bez rozpísanej zmeny (po Enter, po Tab) patrí histórii zákazky – Výmery
 *   aj Skladanie; rozpísaná zmena ostáva prehliadaču;
 * - B5 – Výmery: „Ďalšie výmery (mimo miestností) zatiaľ nie sú.“;
 * - B6 – oznam „Pridaná miestnosť: … · Vrátiť“ zmizne pri ďalšej zmene (Vrátiť iba k poslednému kroku);
 * - B9 – čipy šablón ostanú otvorené aj po pridaní miestnosti (každá ďalšia jedným klikom);
 * - C3 – bočný panel pri kroku Výmery ráta miestnosti;
 * - C4 – 390 px: kontext Skladania „1. z 18“ (kolo k22 C6) a hlavné tlačidlo lišty „Ďalej“ (celý text pre čítačku), ≥ 768 px bez zmeny;
 * - C5 – bočný panel s 18 konfigurátormi: „a ďalších N“ pod viditeľnou časťou, kým zoznam nie je na konci;
 * - C8 – Čitateľ: „Na doplnenie:“ a „Ukázať“, Tabuľka bez „upravíte“, bunky iba na čítanie tichou plochou.
 *
 * Zákazky zakladá test priamo v databáze a po sebe ich uprace. Desk 1 440, lap 1 024, mobil 390.
 */

const ZAKLAD = 'K19 obrazovky'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`)
const obsahuje = (text: string) => new RegExp(vyraz(text))

const chyby: string[] = []

test.describe.configure({ mode: 'serial' })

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
  await upracZakazky(ZAKLAD)
})

/** Focus mimo poľa (nadpis obrazovky). */
async function focusMimoPola(page: Page): Promise<void> {
  await page.locator('h1').first().click()
}

/** Prvok je na tejto šírke iba pre čítačku (`sr-only` – absolútne umiestnený, 1 px). */
async function ibaPreCitacku(l: Locator): Promise<boolean> {
  return l.evaluate((e) => getComputedStyle(e).position === 'absolute' && e.getBoundingClientRect().width <= 1)
}

// ---------------------------------------------------------------------------------------------------------------
// B1
// ---------------------------------------------------------------------------------------------------------------

test('B1: Ponuka ukáže tichý riadok „Zaokrúhlenie 0,01 €“ nad Spolu bez DPH – ten istý ako Náhľad', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(`${ZAKLAD} B1`, testInfo), { vzor: true })
  await otvorPonuku(page, id)
  const p = ponuka(page)
  const riadok = p.sucty.locator('[data-rz="zaokruhlenie"]')
  await expect(riadok).toHaveText(obsahuje('Zaokrúhlenie0,01 €'))
  // nad „Spolu bez DPH“, tichou farbou ako popis
  const [z, spolu] = await Promise.all([riadok.boundingBox(), p.sucty.getByText('Spolu bez DPH').boundingBox()])
  expect(z && spolu && z.y < spolu.y).toBe(true)
  await bezPretecenia(page)

  // Náhľad pre klienta má ten istý riadok
  await p.ciny.getByRole('link', { name: 'Náhľad pre klienta' }).click()
  const nahlad = page.locator('[data-rz="nahlad-ponuky"]:not([aria-busy])')
  await expect(nahlad.getByText('Zaokrúhlenie', { exact: true })).toHaveCount(1, { timeout: 20_000 })
  await expect(nahlad.getByText('Zaokrúhlenie', { exact: true }).locator('xpath=..')).toHaveText(obsahuje('Zaokrúhlenie0,01 €'))
})

// ---------------------------------------------------------------------------------------------------------------
// B4
// ---------------------------------------------------------------------------------------------------------------

test('B4: Výmery – Ctrl Z po Enter aj po Tab vráti zmenu zákazky, Ctrl Shift Z ju zopakuje; rozpísaná zmena patrí poľu', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} B4 vymery`, testInfo))
  await otvorZakazku(page, id, 2)
  const dlzka = poleMiestnosti(page, 'm1', 'dlzka')
  const sirka = poleMiestnosti(page, 'm1', 'sirka')
  const povodnaDlzka = await dlzka.inputValue()
  const povodnaSirka = await sirka.inputValue()

  // Enter: kurzor ostane v poli, Ctrl Z vráti písanie (jeden krok), Ctrl Shift Z ho zopakuje
  await dlzka.click()
  await page.keyboard.type('4,5')
  await page.keyboard.press('Enter')
  await expect(dlzka).toHaveValue('4,50')
  await expect(dlzka).toBeFocused()
  await page.keyboard.press('Control+z')
  await expect(dlzka).toHaveValue(povodnaDlzka)
  await page.keyboard.press('Control+Shift+z')
  await expect(dlzka).toHaveValue('4,50')

  // Tab: kurzor v ďalšom poli (bez písania) – Ctrl Z vráti šírku
  await sirka.click()
  await page.keyboard.type('3')
  await page.keyboard.press('Tab')
  await expect(sirka).toHaveValue('3,00')
  await expect(poleMiestnosti(page, 'm1', 'vyska')).toBeFocused()
  await page.keyboard.press('Control+z')
  await expect(sirka).toHaveValue(povodnaSirka)
  await expect(dlzka).toHaveValue('4,50')

  // rozpísaná zmena: Ctrl Z patrí poľu (prehliadač vráti text) – história zákazky by text poľa nechala
  await dlzka.click()
  await page.keyboard.type('12')
  await expect(dlzka).toHaveValue('12')
  await page.keyboard.press('Control+z')
  await expect(dlzka).not.toHaveValue('12')
  await page.keyboard.press('Escape')
  await focusMimoPola(page)
  await expect(dlzka).toHaveValue('4,50')
  await cakajNaUlozenie(page)
})

test('B4: Skladanie – Ctrl Z po Enter v poli ceny vráti iba cenu (dlaždica ostane), Ctrl Shift Z ju vráti', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} B4 skladanie`, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 4)
  await hlavickaDlazdice(page, 'dlazba').click()
  await expect(hlavickaDlazdice(page, 'dlazba')).toHaveAttribute('aria-pressed', 'true')
  const cena = editor(page).locator('[data-rz="cena-vyskytu"] input')
  await expect(cena).toHaveValue('42,00')
  await cena.click()
  await page.keyboard.type('50')
  await page.keyboard.press('Enter')
  await expect(cena).toHaveValue('50,00')
  await expect(cena).toBeFocused()
  await page.keyboard.press('Control+z')
  await expect(cena).toHaveValue('42,00')
  await expect(hlavickaDlazdice(page, 'dlazba')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Control+Shift+z')
  await expect(cena).toHaveValue('50,00')
  await cakajNaUlozenie(page)
})

// ---------------------------------------------------------------------------------------------------------------
// B5, B6, B9, C3
// ---------------------------------------------------------------------------------------------------------------

test('B9 + B5 + C3: čipy šablón ostanú otvorené (3 miestnosti = 3 kliky), panel ráta miestnosti, veta o ďalších výmerách', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(`${ZAKLAD} B9`, testInfo))
  await otvorZakazku(page, id, 2)
  const box = boxMiestnosti(page)
  const cipy = box.getByRole('group', { name: 'Pridať miestnosť' })
  for (const [i, n] of ['Obývačka', 'Kuchyňa', 'Spálňa'].entries()) {
    await cipy.getByRole('button', { name: n, exact: true }).click()
    await expect(poleMiestnosti(page, `m${i + 1}`, 'nazov')).toHaveValue(n)
  }
  await expect(cipy.getByRole('button', { name: 'Spálňa', exact: true })).toBeFocused()
  await expect(box.getByRole('button', { name: 'Pridať miestnosť', exact: true })).toHaveAttribute('aria-expanded', 'true')
  await cakajNaUlozenie(page)

  // C3: krok Výmery v bočnom paneli ráta miestnosti
  const panel = await otvorPanel(page)
  await expect(panel.getByRole('link', { name: /^Krok 2: Výmery/ })).toContainText(obsahuje('3 miestnosti'))
  await zavriPanel(page)

  // B5: rozbalenie „Viac výmer a úpravy“ – zákazka bez ďalších výmer
  await viacVymer(page).click()
  await expect(page.locator('[data-rz="vsetky-vymery"]')).toContainText('Ďalšie výmery (mimo miestností) zatiaľ nie sú.')
  await bezPretecenia(page)
})

test('B6: oznam „Pridaná miestnosť“ zmizne pri premenovaní; Vrátiť zmenu vráti iba názov a oznam patrí znova pridaniu', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} B6`, testInfo))
  await otvorZakazku(page, id, 2)
  const box = boxMiestnosti(page)
  await box.getByRole('button', { name: 'Pridať miestnosť', exact: true }).click()
  await box.getByRole('group', { name: 'Pridať miestnosť' }).getByRole('button', { name: 'Vlastný názov' }).click()
  const nazov = poleMiestnosti(page, 'm8', 'nazov')
  await expect(nazov).toBeFocused()
  await expect(oznamListy(page)).toContainText('Pridaná miestnosť: Miestnosť 8')
  await expect(oznamListy(page).getByRole('button', { name: 'Vrátiť' })).toHaveCount(1)

  // premenovanie je ďalšia zmena – oznam zmizne (Vrátiť by odobral celú miestnosť)
  await page.keyboard.type('Šatník')
  await expect(nazov).toHaveValue('Šatník')
  await expect(oznamListy(page).getByRole('button', { name: 'Vrátiť' })).toHaveCount(0)
  await expect(oznamListy(page)).not.toContainText('Pridaná miestnosť')
  await cakajNaUlozenie(page)

  // Vrátiť zmenu vráti iba premenovanie; pridanie je znova posledný krok – oznam s Vrátiť sa vráti
  await vratitZmenu(page).click()
  await expect(nazov).toHaveValue('Miestnosť 8')
  await expect(oznamListy(page).getByRole('button', { name: 'Vrátiť' })).toHaveCount(1)
  await oznamListy(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect.poll(() => kodyMiestnosti(page)).not.toContain('m8')
  await expect(riadokMiestnosti(page, 'm7')).toHaveCount(1)
  await cakajNaUlozenie(page)
})

// ---------------------------------------------------------------------------------------------------------------
// C4, C5
// ---------------------------------------------------------------------------------------------------------------

test('C4 + C5: kontext Skladania a „Ďalej“ (na mobile skrátené, celé pre čítačku); „a ďalších N“ konfigurátorov v paneli', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(`${ZAKLAD} C4`, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  await otvorDynamicky(page)
  const mobil = (page.viewportSize()?.width ?? 1440) < 768

  // C4: text prvku ostáva celý (title aj čítačka), pod 768 px je „Skladanie · 01 Stavba – práca ·“ iba pre čítačku
  // (kolo k22 C6: číslo konfigurátora a poradie „1. z 18“)
  const kontext = kontextObrazovky(page)
  await expect(kontext).toHaveText('Skladanie · 01 Stavba – práca · 1. z 18')
  const predpona = kontext.locator('.max-md\\:sr-only')
  expect(await ibaPreCitacku(predpona)).toBe(mobil)
  const kontextText = kontext.locator('[title]')
  expect(await kontextText.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true)

  const dalej = spodnaLista(page).dalej
  await expect(dalej).toHaveText(/^Ďalej: \S/)
  const nazovDalej = ((await dalej.textContent()) ?? '').trim()
  await expect(lista(page).lista.getByRole('link', { name: nazovDalej }).or(lista(page).lista.getByRole('button', { name: nazovDalej }))).toHaveCount(1)
  expect(await dalej.locator('.max-md\\:hidden').evaluate((e) => getComputedStyle(e).display === 'none')).toBe(mobil)
  await bezPretecenia(page)

  // C5: zoznam konfigurátorov v paneli sa posúva – pod ním „a ďalších N“, kým nie je na konci
  if (jeMobil(page)) return
  const zoznam = page.locator('[data-rz="bocny-panel"]:not([data-zasuvka]) [data-rz="konfiguratory-panela"]')
  const dalsie = page.locator('[data-rz="bocny-panel"]:not([data-zasuvka]) [data-rz="dalsie-konfiguratory"]')
  await expect(dalsie).toBeVisible()
  const skrytych = await zoznam.evaluate((z) => {
    const spodok = z.scrollTop + z.clientHeight + 1
    return Array.from(z.children).filter((li) => (li as HTMLElement).offsetTop + (li as HTMLElement).offsetHeight > spodok).length
  })
  expect(skrytych).toBeGreaterThan(4)
  await expect(dalsie).toHaveText(obsahuje(`a ďalších ${skrytych}`))
  await expect(dalsie).toHaveAttribute('aria-hidden', 'true')
  // na konci zoznamu text zmizne (riadok ostáva prázdny – výška zoznamu sa pri posune nemení)
  const vyska = (await zoznam.boundingBox())?.height
  await zoznam.evaluate((z) => z.scrollTo({ top: z.scrollHeight }))
  await expect(dalsie).toHaveText('')
  expect((await zoznam.boundingBox())?.height).toBe(vyska)
})

// ---------------------------------------------------------------------------------------------------------------
// C8
// ---------------------------------------------------------------------------------------------------------------

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('C8: Kontrola „Na doplnenie:“ s „Ukázať“, Tabuľka bez „upravíte“ a bunky iba na čítanie tichou plochou', async ({ page }, testInfo) => {
    const id = await zalozZakazku(nazovZakazky(`${ZAKLAD} C8`, testInfo), { vzor: true })
    await otvorPonuku(page, id)
    const k = ponuka(page).kontrola
    await expect(k).toContainText('Na doplnenie:')
    await expect(k).not.toContainText('Pred odoslaním doplňte')
    const nalez = k.locator('[data-nalez="stavba-praca"]')
    await expect(nalez).toContainText('Ukázať')
    await expect(nalez).not.toContainText('Doplniť')
    await nalez.getByRole('button', { name: /^Ukázať – / }).click()

    await expect(page).toHaveURL(/\/modul\/stavba-praca\?pohlad=tabulka/)
    const veta = page.getByText(/^Tabuľka všetkých riadkov konfigurátora/)
    await expect(veta).toHaveText('Tabuľka všetkých riadkov konfigurátora – Enter a šípky sa posúvajú po bunkách.')
    const bunka = page.locator(':focus')
    await expect(bunka).toHaveAttribute('readonly', '')
    // tichá plocha (card-2) bez rámika – ako polia iba na čítanie inde
    const [pozadie, card2] = await bunka.evaluate((e) => {
      const t = document.createElement('div')
      t.style.background = 'var(--color-card-2)'
      document.body.append(t)
      const c = getComputedStyle(t).backgroundColor
      t.remove()
      return [getComputedStyle(e).backgroundColor, c]
    })
    expect(pozadie).toBe(card2)
    await bezPretecenia(page)
  })
})
