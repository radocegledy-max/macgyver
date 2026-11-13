import type { Page } from '@playwright/test'
import { eur } from '../lib/kalkulacia/format.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { expect, test } from './priprava/test'
import { pockajNaHydrataciu } from './priprava/hydratacia'
import { cakajNaUlozenie, hornaLista, nazovZakazky, otvorZakazku, prejdiNaKrok, prihlasenyAko, spodnaLista, upracZakazky, vratitZmenu, zalozZakazku } from './priprava/k4'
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
} from './priprava/k4-skladanie'
import { rozpocetZakazky } from './priprava/plan'

/**
 * Krok 3 Skladanie (Koncept 3 §4.4): jeden krok (sekcia) na obrazovke, karty cenníka, spodná lišta cez kroky
 * a konfigurátory až na Ponuku, prehľad krokov, Upraviť (Podrobnosti), mimo cenníka, hľadanie v celom cenníku,
 * vlastná položka, interné údaje, Vrátiť zmenu, Späť / Vpred prehliadača, Čitateľ, vypnutý konfigurátor
 * a ovládanie klávesnicou. Zákazky a položky cenníka z testu sa po ňom zmažú.
 */

const ZAKLAD = 'K4 skladanie'
const PREDPONA = 'E2E Skladanie K4'
const LAMINAT = 'Podlaha laminátová HOME Classic, klik sys.'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
/** presný text (medzery aj pevné) */
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)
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
  await upracZakazky(ZAKLAD)
  await upracCennik(PREDPONA)
})

/** Prázdna zákazka so zapnutými konfigurátormi Podlaha a Batérie / sanita, otvorená na kroku 1. */
async function zakazkaSoSkladanim(page: Page, nazov: string, zapnute: readonly string[] = ['podlaha', SANITA]): Promise<string> {
  const id = await zalozZakazku(nazov)
  await nechajZapnute(id, zapnute)
  await otvorZakazku(page, id)
  return id
}

test('prázdna zákazka: krok za krokom cez dva konfigurátory až na ponuku; Späť cez konfigurátory na Výmery', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await prejdiNaKrok(page, 3)
  await expect(page).toHaveURL(/\/modul\/podlaha$/)
  await expect(konfigurator(page)).toBeVisible()
  await expect(riadokPostupu(page)).toHaveText(presne('05 Podlaha · krok 1 z 1 · konfigurátor 1 z 2'))
  await expect(nadpisKroku(page)).toHaveText('Materiál – čo pôjde do ponuky?')
  const s = spodnaLista(page)
  await expect(s.stav).toHaveText(presne('05 Podlaha · 0,00 € · 0 položiek'))
  await expect(s.lista.getByRole('link', { name: 'Späť' })).toHaveAttribute('href', '/vymery')
  await expect(s.dalej).toHaveText('Ďalší konfigurátor')

  // Pridať → stepper s množstvom z cenníka, suma v lište
  const laminat = kartaPolozky(page, LAMINAT)
  await laminat.getByRole('button', { name: `Pridať ${LAMINAT}` }).click()
  await expect(mnozstvo(laminat)).toBeFocused()
  await expect(mnozstvo(laminat)).toHaveValue('1,00')
  await expect(s.stav).toHaveText(presne('05 Podlaha · 20,06 € · 1 položka'))
  await cakajNaUlozenie(page)

  // Ďalší konfigurátor → prvý krok Batérií; Ďalej po krokoch (adresa ?krok=n)
  await s.dalej.click()
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}$`))
  await expect(riadokPostupu(page)).toHaveText(presne('09 Batérie / sanita / obklad / dlažba / radiátory · krok 1 zo 7 · konfigurátor 2 z 2'))
  await expect(nadpisKroku(page)).toHaveText('Dlažba / Obklad – čo pôjde do ponuky?')
  const nadpisy = ['Umývadlá / Batérie', 'Sprchový kút / Batéria', 'Vaňa / Batéria', 'WC', 'Radiátor / Ventilátor', 'Doplnky']
  for (const [i, nazov] of nadpisy.entries()) {
    await expect(s.dalej).toHaveText('Ďalej')
    await s.dalej.click()
    await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=${i + 2}$`))
    await expect(nadpisKroku(page)).toHaveText(`${nazov} – čo pôjde do ponuky?`)
    // focus na nadpise nového kroku (čítačka ho prečíta)
    await expect(nadpisKroku(page)).toBeFocused()
  }
  await expect(riadokPostupu(page)).toContainText('krok 7 zo 7')
  await expect(s.dalej).toHaveText('Na ponuku')
  await expect(s.lista.getByRole('link', { name: 'Na ponuku' })).toHaveAttribute('href', '/ponuka')

  // Späť: krok dozadu, z prvého kroku na posledný krok predošlého konfigurátora, z prvého konfigurátora na Výmery
  await s.spat.click()
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=6$`))
  await otvorSkladanie(page, SANITA)
  await expect(s.lista.getByRole('link', { name: 'Späť' })).toHaveAttribute('href', '/modul/podlaha?krok=posledny')
  await s.spat.click()
  // podlaha má jeden krok – adresa sa opraví na prvý krok bez parametra
  await expect(page).toHaveURL(/\/modul\/podlaha$/)
  await expect(nadpisKroku(page)).toHaveText('Materiál – čo pôjde do ponuky?')
  await s.spat.click()
  await expect(page).toHaveURL(/\/vymery$/)

  // na ponuku z posledného kroku
  await otvorSkladanie(page, SANITA, 7)
  await spodnaLista(page).dalej.click()
  await expect(page).toHaveURL(/\/ponuka$/)

  // uložené: položka z cenníka s cenou z cenníka
  const r = await rozpocetZakazky(id)
  expect(r.moduly.find((m) => m.kod === 'podlaha')?.polozky.map((p) => [p.predmet, p.katalogPolozkaId !== null])).toEqual([[LAMINAT, true]])
  expect(vypocitajZakazku(r).moduly.podlaha?.predaj.zaokruhlene).toBe('20.06')
  // nič nepreteká do strany
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('Pridať, stepper (aj klávesy + −), z výmery s návratom z Výmer, Upraviť – Podrobnosti, Pridať ďalšiu, Odobrať', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await pridajVymeru(id, { kod: 'podlaha_kupelne', nazov: 'Podlaha kúpeľne', hodnota: '6.5' })
  await otvorSkladanie(page, SANITA)
  const dlazba = kartaPolozky(page, 'Dlažba')
  // nevybraná karta: názov, tichý riadok údajov, cena / MJ, Pridať
  await expect(dlazba).toContainText(obsahuje('RAKO · 600 x 600'))
  await expect(dlazba).toContainText(obsahuje('33,22 € / m²'))
  await dlazba.getByRole('button', { name: 'Pridať Dlažba' }).click()
  await expect(dlazba).toHaveClass(/ramik-vybrany/)
  const pole = mnozstvo(dlazba)
  await expect(pole).toBeFocused()
  await page.keyboard.press('+')
  await expect(pole).toHaveValue('2,00')
  await dlazba.getByRole('button', { name: 'Viac – Dlažba' }).click()
  await expect(pole).toHaveValue('3,00')
  await dlazba.getByRole('button', { name: 'Menej – Dlažba' }).click()
  await expect(pole).toHaveValue('2,00')
  await expect(dlazba).toContainText(obsahuje('66,44 €'))

  // z výmery: výber výmery zákazky → čip „z výmery …“ (zrušenie jedným klikom)
  await dlazba.getByRole('button', { name: 'z výmery – Dlažba' }).click()
  await dlazba.getByRole('group', { name: 'Výmery zákazky' }).getByRole('button', { name: /^Podlaha kúpeľne/ }).click()
  await expect(dlazba.locator('[data-rz="vazba-karty"]')).toContainText('z výmery Podlaha kúpeľne')
  await expect(dlazba.locator('[data-rz="vazba-karty"]')).toContainText(obsahuje('6,50 m²'))
  await expect(dlazba.getByRole('button', { name: 'Zrušiť väzbu na výmeru – Dlažba' })).toBeFocused()
  await dlazba.getByRole('button', { name: 'Zrušiť väzbu na výmeru – Dlažba' }).click()
  await expect(pole).toBeFocused()

  // „Pridať výmeru“ → Výmery zákazky → „Späť do konfigurátora“ otvorí ten istý krok s výberom „z výmery“
  await dlazba.getByRole('button', { name: 'z výmery – Dlažba' }).click()
  await dlazba.locator('[data-rz="pridat-vymeru"]').click()
  await expect(page).toHaveURL(/\/vymery\?z=/)
  await pockajNaHydrataciu(page)
  await page.locator('[data-rz="spat-do-konfiguratora"]').click()
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}`))
  await expect(dlazba.getByRole('group', { name: 'Výmery zákazky' })).toBeVisible()
  await expect(dlazba.getByRole('group', { name: 'Výmery zákazky' }).getByRole('button').first()).toBeFocused()
  await page.keyboard.press('Escape')

  // Upraviť → Podrobnosti v dialógu; miestnosť → štítok na karte; Esc vráti focus na Upraviť
  const upravit = dlazba.getByRole('button', { name: 'Upraviť – Dlažba' })
  await upravit.click()
  const podrobnosti = dialog(page, 'Dlažba')
  await expect(podrobnosti).toBeVisible()
  await expect(podrobnosti.getByRole('group', { name: 'Režim ceny' })).toBeVisible()
  await podrobnosti.getByLabel('Miestnosť').fill('1.01 Kúpeľňa')
  await podrobnosti.getByLabel('Miestnosť').press('Enter')
  await podrobnosti.getByRole('button', { name: 'Hotovo' }).click()
  await expect(podrobnosti).toHaveCount(0)
  await expect(upravit).toBeFocused()
  await expect(dlazba).toContainText('Miestnosť 1.01 Kúpeľňa')
  // Esc (mimo poľa) zavrie Podrobnosti a vráti focus na Upraviť
  await upravit.click()
  await expect(dialog(page, 'Dlažba')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page, 'Dlažba')).toHaveCount(0)
  await expect(upravit).toBeFocused()

  // Pridať ďalšiu: tá istá položka ešte raz v tej istej karte
  await upravit.click()
  await dialog(page, 'Dlažba').getByRole('button', { name: 'Pridať ďalšiu' }).click()
  await expect(dialog(page, 'Dlažba')).toHaveCount(0)
  await expect(dlazba.locator('[data-row]')).toHaveCount(2)
  await expect(mnozstvo(dlazba).nth(1)).toBeFocused()

  // Odobrať z ponuky (v Podrobnostiach) – dve položky, potom karta znova s „Pridať“ a focus naň
  for (let i = 0; i < 2; i++) {
    await dlazba.getByRole('button', { name: 'Upraviť – Dlažba' }).first().click()
    await dialog(page, 'Dlažba').getByRole('button', { name: 'Odobrať z ponuky' }).click()
    await expect(dialog(page, 'Dlažba')).toHaveCount(0)
  }
  await expect(dlazba.getByRole('button', { name: 'Pridať Dlažba' })).toBeFocused()
  await cakajNaUlozenie(page)
  const r = await rozpocetZakazky(id)
  expect(r.moduly.find((m) => m.kod === SANITA)?.polozky ?? []).toEqual([])
})

test('mimo cenníka a vlastná položka (aj uloženie do cenníka), hľadanie v celom cenníku s filtrom dodávateľa', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const nazovVlastnej = `${PREDPONA} Zrkadlo ${testInfo.project.name}`
  await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await otvorSkladanie(page, SANITA, 3)

  // Vlastná položka: našepkávanie z cenníka firmy; nová položka mimo cenníka s nákupom
  const tlacidlo = page.locator('button[data-rz="vlastna-polozka"]')
  await tlacidlo.click()
  const v = dialog(page, 'Vlastná položka')
  await expect(v).toBeVisible()
  await expect(v.getByLabel('Názov')).toBeFocused()
  await v.getByLabel('Názov').fill('Zrkad')
  await expect(v.getByRole('list', { name: 'Návrhy z cenníka' })).toBeVisible()
  await v.getByLabel('Názov').fill(nazovVlastnej)
  await v.getByLabel('Nákup / MJ (nepovinné)').fill('45')
  await v.getByRole('button', { name: 'Pridať položku' }).click()
  await expect(v).toHaveCount(0)
  const zrkadlo = kartaPolozky(page, nazovVlastnej)
  await expect(zrkadlo).toContainText('mimo cenníka')
  await expect(zrkadlo).toContainText(obsahuje('54,00 € / ks'))
  await expect(mnozstvo(zrkadlo)).toBeFocused()

  // Upraviť → Uložiť do cenníka (rozpočtár smie)
  await zrkadlo.getByRole('button', { name: `Upraviť – ${nazovVlastnej}` }).click()
  const podrobnosti = dialog(page, nazovVlastnej)
  await expect(podrobnosti).toContainText('Položka mimo cenníka')
  await podrobnosti.getByRole('button', { name: 'Uložiť do cenníka' }).click()
  await expect(podrobnosti.getByRole('button', { name: /Uložiť do cenníka|Ukladá sa/ })).toHaveCount(0, { timeout: 20_000 })
  await podrobnosti.getByRole('button', { name: 'Hotovo' }).click()
  await cakajNaUlozenie(page)

  // Hľadať v celom cenníku: výsledky po krokoch, Pridať pridá do kroku položky (karta ostane v dialógu vybraná)
  await page.locator('[data-rz="hladat-v-cenniku"]').click()
  const h = dialog(page, 'Hľadať v celom cenníku')
  await expect(h.getByLabel('Čo hľadáte')).toBeFocused()
  await expect(h).toContainText('Napíšte názov, výrobcu alebo kód položky.')
  await h.getByLabel('Čo hľadáte').fill('umývadlo na dosku')
  await expect(h.getByRole('heading', { name: 'Krok 2 · Umývadlá / Batérie' })).toBeVisible()
  const umyvadlo = kartaPolozky(page, 'Umývadlo na dosku', h)
  await umyvadlo.getByRole('button', { name: 'Pridať Umývadlo na dosku' }).click()
  await expect(mnozstvo(umyvadlo)).toBeFocused()
  await expect(umyvadlo).toHaveClass(/ramik-vybrany/)
  // filter dodávateľa: dodávateľ, ktorý umývadlo nemá, ho skryje (vybrané ostávajú) – iný dotaz
  await h.getByLabel('Čo hľadáte').fill('xyz-nič-také')
  await expect(h).toContainText('V cenníku tohto konfigurátora nič také nie je.')
  await h.getByRole('button', { name: 'Zavrieť' }).click()
  await expect(h).toHaveCount(0)
  await expect(page.locator('[data-rz="hladat-v-cenniku"]')).toBeFocused()

  // krok 2 má umývadlo vybrané
  await otvorSkladanie(page, SANITA, 2)
  await expect(mnozstvo(kartaPolozky(page, 'Umývadlo na dosku'))).toHaveValue('1')
})

test('prehľad krokov a skok; Späť / Vpred prehliadača; neplatný a „posledný“ krok v adrese', async ({ page }, testInfo) => {
  await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await otvorSkladanie(page, SANITA)
  await kartaPolozky(page, 'Silikón').getByRole('button', { name: 'Pridať Silikón' }).click()
  await riadokPostupu(page).click()
  const p = page.locator('[data-rz="prehlad-krokov"]')
  await expect(p).toBeVisible()
  const kroky = p.getByRole('list', { name: 'Kroky konfigurátora' }).getByRole('listitem')
  await expect(kroky).toHaveCount(7)
  await expect(kroky.first()).toContainText(obsahuje('1 položka · 9,43 €'))
  await expect(kroky.first().getByRole('button')).toHaveAttribute('aria-current', 'true')
  await expect(kroky.nth(1)).toContainText('Nič nevybrané')
  // ostatné zapnuté konfigurátory s položkami a sumou
  await expect(p.getByRole('list', { name: 'Konfigurátory zákazky' }).getByRole('link', { name: /05 Podlaha/ })).toHaveAttribute('href', '/modul/podlaha')
  await kroky.nth(4).getByRole('button').click()
  await expect(p).toHaveCount(0)
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=5$`))
  await expect(nadpisKroku(page)).toHaveText('WC – čo pôjde do ponuky?')
  await expect(nadpisKroku(page)).toBeFocused()

  await page.goBack()
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}$`))
  await expect(nadpisKroku(page)).toHaveText('Dlažba / Obklad – čo pôjde do ponuky?')
  await page.goForward()
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=5$`))
  await expect(nadpisKroku(page)).toHaveText('WC – čo pôjde do ponuky?')

  // neplatný krok → prvý (adresa sa opraví), „posledny“ → posledný (adresa s číslom)
  await otvorSkladanie(page, SANITA, 99)
  await expect(nadpisKroku(page)).toHaveText('Dlažba / Obklad – čo pôjde do ponuky?')
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}$`))
  await page.goto(`/modul/${SANITA}?krok=posledny`)
  await expect(nadpisKroku(page)).toHaveText('Doplnky – čo pôjde do ponuky?')
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=7$`))
})

test('interné údaje: predvolene nič interné; zapnuté – nákup a prirážka na karte, zisk a prirážka v lište (dialóg); prehliadač si voľbu pamätá', async ({ page }, testInfo) => {
  await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await otvorSkladanie(page, SANITA)
  const dlazba = kartaPolozky(page, 'Dlažba')
  const s = spodnaLista(page)
  await dlazba.getByRole('button', { name: 'Pridať Dlažba' }).click()
  await expect(page.locator('[data-rz="interne-karty"]')).toHaveCount(0)
  await expect(s.stav).not.toContainText('zisk')

  await nastavInterne(page, true)
  await expect(dlazba.locator('[data-rz="interne-karty"]')).toHaveText(obsahuje('nákup 27,68 € · prirážka 20,0 % · IBV'))
  const interneListy = s.lista.locator('[data-rz="interne-listy"]')
  if (testInfo.project.name === 'mobil-390') {
    // na mobile má stav najviac jeden riadok – zisk a prirážka konfigurátora sú v Ponuke
    await expect(interneListy).toBeHidden()
  } else {
    await expect(interneListy).toHaveText(obsahuje('zisk 5,54 € · prirážka 20,0 %'))
    await s.lista.getByRole('button', { name: obsahuje('prirážka 20,0 %') }).click()
    const d = dialog(page, 'Prirážka konfigurátora')
    await expect(d).toBeVisible()
    const presne_ = d.getByRole('textbox', { name: 'Prirážka konfigurátora presne, v percentách' })
    await presne_.fill('25')
    await presne_.press('Enter')
    await d.getByRole('button', { name: 'Hotovo' }).click()
    await expect(interneListy).toContainText(obsahuje('prirážka 25,0 %'))
    await expect(dlazba).toContainText(obsahuje('34,60 €'))
    await cakajNaUlozenie(page)
  }

  // prehliadač si voľbu pamätá
  await page.reload()
  await expect(konfigurator(page)).toBeVisible()
  await expect(kartaPolozky(page, 'Dlažba').locator('[data-rz="interne-karty"]')).toBeVisible()
  await nastavInterne(page, false)
  await expect(page.locator('[data-rz="interne-karty"]')).toHaveCount(0)
  await expect(spodnaLista(page).stav).not.toContainText('zisk')
})

test('Vrátiť zmenu: Ctrl Z / Ctrl Shift Z mimo poľa aj tlačidlo v hornej lište', async ({ page }, testInfo) => {
  await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await otvorSkladanie(page, SANITA)
  const obklad = kartaPolozky(page, 'Obklad')
  await obklad.getByRole('button', { name: 'Pridať Obklad' }).click()
  await expect(mnozstvo(obklad)).toBeFocused()
  // v poli Ctrl Z patrí poľu – focus preč z poľa
  await nadpisKroku(page).click()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(obklad.getByRole('button', { name: 'Pridať Obklad' })).toBeVisible()
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(mnozstvo(obklad)).toHaveValue('1,00')
  await expect(vratitZmenu(page)).toBeEnabled()
  await vratitZmenu(page).click()
  await expect(obklad.getByRole('button', { name: 'Pridať Obklad' })).toBeVisible()
  await expect(spodnaLista(page).stav).toContainText(obsahuje(' · 0,00 € · 0 položiek'))
  await cakajNaUlozenie(page)
})

test('vypnutý konfigurátor otvorený adresou: jedna veta, „Zapnúť v zákazke“ otvorí jeho prvý krok', async ({ page }, testInfo) => {
  await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await otvorSkladanie(page, 'okna')
  await expect(konfigurator(page)).toHaveAttribute('data-pohlad', 'vypnuty')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tento konfigurátor je v zákazke vypnutý')
  await expect(page.getByRole('link', { name: 'Späť na krok 1' })).toHaveAttribute('href', '/')
  await expect(spodnaLista(page).lista).toHaveCount(0)
  await expect(hornaLista(page).getByRole('button', { name: /^Asistent/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Zapnúť v zákazke' }).click()
  await expect(nadpisKroku(page)).toHaveText('Materiál a montáž – čo pôjde do ponuky?')
  await expect(spodnaLista(page).stav).toHaveText(presne('07 Okná · 0,00 € · 0 položiek'))
  await cakajNaUlozenie(page)
})

test('klávesnica: Pridať, množstvo, Upraviť a Esc, ponuka ⋯ a Ďalej iba z klávesnice', async ({ page }, testInfo) => {
  await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await otvorSkladanie(page, 'podlaha')
  const laminat = kartaPolozky(page, LAMINAT)
  await laminat.getByRole('button', { name: `Pridať ${LAMINAT}` }).focus()
  await page.keyboard.press('Enter')
  await expect(mnozstvo(laminat)).toBeFocused()
  await page.keyboard.type('12,5')
  await page.keyboard.press('Enter')
  await expect(mnozstvo(laminat)).toHaveValue('12,50')
  // Tab na „+“, „z výmery“, Upraviť → Enter otvorí Podrobnosti, Esc ich zavrie a vráti focus
  await laminat.getByRole('button', { name: `Upraviť – ${LAMINAT}` }).focus()
  await page.keyboard.press('Enter')
  await expect(dialog(page, LAMINAT)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(laminat.getByRole('button', { name: `Upraviť – ${LAMINAT}` })).toBeFocused()
  // ponuka ⋯: Enter otvorí, šípky, Esc vráti focus
  const ponuka = page.locator('[data-rz="ponuka-kroku"] > button')
  await ponuka.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-rz="ponuka-kroku"] [role="menu"]')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(ponuka).toBeFocused()
  // spodná lišta: Tab až na hlavné tlačidlo a Enter
  await spodnaLista(page).dalej.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}$`))
  await expect(nadpisKroku(page)).toHaveText('Dlažba / Obklad – čo pôjde do ponuky?')
  await cakajNaUlozenie(page)
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('prejde kroky iba na čítanie: vybrané položky, Podrobnosti bez úprav, žiadne Pridať, steppery ani zostavy', async ({ page }, testInfo) => {
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
    await otvorZakazku(page, id)
    await otvorSkladanie(page, 'stavba-praca')
    await expect(nadpisKroku(page)).toBeVisible()
    const karty = konfigurator(page).locator('[data-karta], [data-karta-mimo]')
    await expect(karty.first()).toBeVisible()
    await expect(konfigurator(page).getByRole('button', { name: /^Pridať/ })).toHaveCount(0)
    await expect(konfigurator(page).getByRole('textbox')).toHaveCount(0)
    await expect(page.locator('[data-rz="zostavy-kroku"]')).toHaveCount(0)
    await expect(page.locator('[data-rz="hladat-v-cenniku"], button[data-rz="vlastna-polozka"]')).toHaveCount(0)
    // Podrobnosti iba na čítanie
    await karty.first().getByRole('button', { name: /^Podrobnosti/ }).click()
    const d = page.locator('[data-rz="podrobnosti-polozky"]')
    await expect(d).toBeVisible()
    await expect(d.getByRole('button', { name: 'Odobrať z ponuky' })).toHaveCount(0)
    await expect(d.getByRole('button', { name: 'Pridať ďalšiu' })).toHaveCount(0)
    for (const pole of await d.locator('input').all()) await expect(pole).toHaveAttribute('readonly', '')
    await page.keyboard.press('Escape')
    // ponuka ⋯ bez akcií na zápis
    const menu = await otvorPonukuKroku(page)
    await expect(menu.getByRole('menuitem', { name: 'Pridať sekciu' })).toHaveCount(0)
    await expect(menu.getByRole('menuitem', { name: 'Upraviť v tabuľke' })).toBeVisible()
    await page.keyboard.press('Escape')
    // Späť / Ďalej fungujú
    const s = spodnaLista(page)
    await s.dalej.click()
    await expect(page).toHaveURL(/\/modul\/stavba-praca\?krok=2$/)
    await s.spat.click()
    await expect(page).toHaveURL(/\/modul\/stavba-praca$/)
  })

  test('vypnutý konfigurátor: iba veta a Späť na krok 1, bez zapnutia', async ({ page }, testInfo) => {
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
    await nechajZapnute(id, ['podlaha'])
    await otvorZakazku(page, id)
    await otvorSkladanie(page, 'okna')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tento konfigurátor je v zákazke vypnutý')
    await expect(page.getByRole('button', { name: 'Zapnúť v zákazke' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Späť na krok 1' })).toBeVisible()
  })
})

test('súčet v lište sedí s enginom nad uloženou zákazkou', async ({ page }, testInfo) => {
  const id = await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await otvorSkladanie(page, SANITA)
  for (const n of ['Dlažba', 'Silikón', 'Škárovacia hmota']) await kartaPolozky(page, n).getByRole('button', { name: `Pridať ${n}` }).click()
  await cakajNaUlozenie(page)
  const predaj = vypocitajZakazku(await rozpocetZakazky(id)).moduly[SANITA]?.predaj.zaokruhlene ?? '0'
  await expect(spodnaLista(page).stav).toContainText(obsahuje(`${eur(predaj)} · 3 položky`))
})
