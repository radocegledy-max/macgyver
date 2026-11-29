import type { Page } from '@playwright/test'
import { eur } from '../lib/kalkulacia/format.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { expect, test } from './priprava/test'
import { pockajNaHydrataciu } from './priprava/hydratacia'
import {
  cakajNaUlozenie,
  hornaLista,
  kontextObrazovky,
  nazovZakazky,
  otvorZakazku,
  prejdiNaKrok,
  prihlasenyAko,
  spodnaLista,
  upracZakazky,
  vratitZmenu,
  zalozZakazku,
} from './priprava/k4'
import {
  aktivnaZalozka,
  dialog,
  GENERICKY,
  konfigurator,
  mnozstvo,
  nadpisKroku,
  nastavInterne,
  nechajZapnute,
  otvorPonukuKroku,
  otvorSekciu,
  otvorSkladanie,
  pridat,
  pridajVymeru,
  riadokPolozky,
  SANITA,
  upracCennik,
  upravit,
  zalozka,
  zalozkySekcii,
  zaskrtnutie,
} from './priprava/k4-skladanie'
import { rozpocetZakazky } from './priprava/plan'
import { modulyBezDefinicie } from './priprava/bez-definicie'

/**
 * Krok 3 Skladanie (Vzhľad B §4.4): záložky sekcií (počet, bodka nálezu, adresa `?krok=<n>`, klávesnica), tabuľka
 * položiek (zaškrtnutie a „+ Pridať“, pole množstva – písanie, šípky, Esc –, „z výmery“, Upraviť – Podrobnosti, Pridať
 * ďalšiu, odškrtnutie), mimo cenníka, vlastná položka, hľadanie v celom cenníku, ponuka ⋯ (náklad a zisk, správa
 * sekcií), spodná lišta „Ďalej: <čo nasleduje>“ cez sekcie a konfigurátory až na Ponuku, Vrátiť zmenu, Späť / Vpred
 * prehliadača, Čitateľ, vypnutý konfigurátor. Zákazky a položky cenníka z testu sa po ňom zmažú.
 *
 * Kolo k16: Podlaha je dynamický konfigurátor 05 – starý tabuľkový konfigurátor s jednou sekciou overujú Režijné
 * náklady (`GENERICKY`, posledné v poradí – idú za Batériami / sanitou), položka „Koordinácia a kontrola pri kladení
 * podlahy“ (17,50 € / hod × 1,2 = 21,00 €).
 */

const ZAKLAD = 'K4 skladanie'
const PREDPONA = 'E2E Skladanie K4'
/** položka konfigurátora s jednou sekciou (`GENERICKY`, sekcia „Práca“) */
const POLOZKA = 'Koordinácia a kontrola pri kladení podlahy'
const GENERICKY_NAZOV = 'Režijné náklady'
const SANITA_NAZOV = 'Batérie / sanita / obklad / dlažba / radiátory'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
/** presný text (medzery aj pevné) */
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)
/** obsahuje text (medzery aj pevné) */
const obsahuje = (text: string) => new RegExp(vyraz(text))

const chyby: string[] = []

// tabuľkový konfigurátor (bez definície): po k17 má definíciu každý modul 01 – 18, tento súbor si ju zruší (docs/KOLO-K17.md K6)
modulyBezDefinicie([GENERICKY, SANITA, 'okna'])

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

/** Prázdna zákazka so zapnutými konfigurátormi Batérie / sanita a Režijné náklady (`GENERICKY`), otvorená na kroku 1. */
async function zakazkaSoSkladanim(page: Page, nazov: string, zapnute: readonly string[] = [GENERICKY, SANITA]): Promise<string> {
  const id = await zalozZakazku(nazov)
  await nechajZapnute(id, zapnute)
  await otvorZakazku(page, id)
  return id
}

/** Nič nepreteká do strany. */
async function bezPretecenia(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
}

test('prázdna zákazka: sekcia za sekciou cez dva konfigurátory až na ponuku („Ďalej: <čo nasleduje>“); Späť cez konfigurátory na Výmery', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await prejdiNaKrok(page, 3)
  // prvý zapnutý v poradí: Batérie / sanita (7 sekcií); Režijné náklady (jedna sekcia) idú za ním
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}$`))
  await expect(konfigurator(page)).toBeVisible()
  await expect(kontextObrazovky(page)).toHaveText(`Skladanie · 09 ${SANITA_NAZOV} · 1. z 2`)
  // nadpis = názov konfigurátora (pre čítačku aj so sekciou), sekcia je aktuálna záložka
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${SANITA_NAZOV} – Dlažba / Obklad`)
  await expect(aktivnaZalozka(page)).toHaveText('Dlažba / Obklad')
  const s = spodnaLista(page)
  await expect(s.stav).toHaveText(presne('V tomto konfigurátore 0 položiek · 0,00 €'))
  await expect(s.lista.getByRole('link', { name: 'Späť' })).toHaveAttribute('href', '/vymery')
  await expect(zalozkySekcii(page).getByRole('link')).toHaveCount(7)

  // Ďalej po sekciách (adresa ?krok=n), focus na nadpise
  const nadpisy = ['Umývadlá / Batérie', 'Sprchový kút / Batéria', 'Vaňa / Batéria', 'WC', 'Radiátor / Ventilátor', 'Doplnky']
  for (const [i, nazov] of nadpisy.entries()) {
    await expect(s.dalej).toHaveText(`Ďalej: ${nazov}`)
    await s.dalej.click()
    await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=${i + 2}$`))
    await expect(aktivnaZalozka(page)).toHaveText(nazov)
    await expect(nadpisKroku(page)).toHaveText(`${SANITA_NAZOV} – ${nazov}`)
    // focus na nadpise (čítačka prečíta konfigurátor aj sekciu)
    await expect(nadpisKroku(page)).toBeFocused()
  }

  // Ďalej z poslednej sekcie: ďalší konfigurátor (jeho prvá a jediná sekcia)
  await expect(s.dalej).toHaveText(`Ďalej: ${GENERICKY_NAZOV}`)
  await s.dalej.click()
  await expect(page).toHaveURL(new RegExp(`/modul/${GENERICKY}$`))
  await expect(kontextObrazovky(page)).toHaveText(`Skladanie · 18 ${GENERICKY_NAZOV} · 2. z 2`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${GENERICKY_NAZOV} – Práca`)
  await expect(aktivnaZalozka(page)).toHaveText('Práca')
  await expect(s.stav).toHaveText(presne('V tomto konfigurátore 0 položiek · 0,00 €'))

  // „+ Pridať“ → pole množstva s množstvom z cenníka (focus), suma v lište
  const polozka = riadokPolozky(page, POLOZKA)
  await expect(polozka).toContainText('—')
  await pridat(polozka).click()
  await expect(mnozstvo(polozka)).toBeFocused()
  // MJ hod – množstvo bez desatinných miest navyše (laminát v m² mal „1,00“)
  await expect(mnozstvo(polozka)).toHaveValue('1')
  await expect(zaskrtnutie(polozka)).toBeChecked()
  await expect(s.stav).toHaveText(presne('V tomto konfigurátore 1 položka · 21,00 €'))
  await cakajNaUlozenie(page)
  // jediná sekcia posledného konfigurátora: na ponuku
  await expect(s.dalej).toHaveText('Ďalej: Ponuka')
  await expect(s.lista.getByRole('link', { name: 'Ďalej: Ponuka' })).toHaveAttribute('href', '/ponuka')

  // Späť: z prvej sekcie na poslednú sekciu predošlého konfigurátora, sekcia dozadu, z prvého konfigurátora na Výmery
  await expect(s.lista.getByRole('link', { name: 'Späť' })).toHaveAttribute('href', `/modul/${SANITA}?krok=posledny`)
  await s.spat.click()
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=7$`))
  await expect(aktivnaZalozka(page)).toHaveText('Doplnky')
  await s.spat.click()
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=6$`))
  await otvorSkladanie(page, SANITA)
  await s.spat.click()
  await expect(page).toHaveURL(/\/vymery$/)

  // konfigurátor s jednou sekciou: „posledný“ krok – adresa sa opraví na prvú bez parametra; z nej na ponuku
  await page.goto(`/modul/${GENERICKY}?krok=posledny`)
  await expect(page).toHaveURL(new RegExp(`/modul/${GENERICKY}$`))
  await expect(nadpisKroku(page)).toHaveText(`${GENERICKY_NAZOV} – Práca`)
  await spodnaLista(page).dalej.click()
  await expect(page).toHaveURL(/\/ponuka$/)

  // uložené: položka z cenníka s cenou z cenníka
  const r = await rozpocetZakazky(id)
  expect(r.moduly.find((m) => m.kod === GENERICKY)?.polozky.map((p) => [p.predmet, p.katalogPolozkaId !== null])).toEqual([[POLOZKA, true]])
  expect(vypocitajZakazku(r).moduly[GENERICKY]?.predaj.zaokruhlene).toBe('21.00')
  await bezPretecenia(page)
})

test('tabuľka položiek: zaškrtnutie, pole množstva (písanie, šípky, Esc), z výmery s návratom z Výmer, Upraviť – Podrobnosti, Pridať ďalšiu, odškrtnutie', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await pridajVymeru(id, { kod: 'podlaha_kupelne', nazov: 'Podlaha kúpeľne', hodnota: '6.5' })
  await otvorSkladanie(page, SANITA)
  await expect(page.getByRole('table', { name: 'Položky – Dlažba / Obklad' })).toBeVisible()
  const dlazba = riadokPolozky(page, 'Dlažba')
  // nevybraný riadok: názov, tichý riadok údajov, cena / MJ, „+ Pridať“, spolu „—“
  await expect(dlazba).toContainText(obsahuje('RAKO · 600 x 600'))
  await expect(dlazba).toContainText(obsahuje('33,22 € / m²'))
  await expect(pridat(dlazba)).toBeVisible()
  await expect(upravit(dlazba)).toHaveCount(0)

  // zaškrtnutie pridá položku s predvoleným množstvom; focus ostane na zaškrtnutí
  await zaskrtnutie(dlazba).check()
  await expect(dlazba).toHaveAttribute('data-vybrany', 'true')
  await expect(zaskrtnutie(dlazba)).toBeFocused()
  const pole = mnozstvo(dlazba)
  await expect(pole).toHaveValue('1,00')
  await expect(pridat(dlazba)).toHaveCount(0)
  // písanie (Enter potvrdí), šípky ± 1, Esc vráti rozpísané
  await pole.click()
  await page.keyboard.type('2')
  await page.keyboard.press('Enter')
  await expect(pole).toHaveValue('2,00')
  await page.keyboard.press('ArrowUp')
  await expect(pole).toHaveValue('3,00')
  await page.keyboard.press('ArrowDown')
  await expect(pole).toHaveValue('2,00')
  await pole.fill('9')
  await page.keyboard.press('Escape')
  await expect(pole).toHaveValue('2,00')
  await expect(dlazba).toContainText(obsahuje('66,44 €'))

  // z výmery: štítok otvorí výmery zákazky pod riadkom → väzba (štítok „z výmery“ akcentom, množstvo z výmery)
  const zVymery = dlazba.locator('[data-rz="z-vymery"]')
  await expect(zVymery).toHaveAccessibleName('z výmery – Dlažba')
  await zVymery.click()
  await dlazba.getByRole('group', { name: 'Výmery zákazky' }).getByRole('button', { name: /^Podlaha kúpeľne/ }).click()
  await expect(zVymery).toHaveAttribute('data-naviazana', 'true')
  await expect(zVymery).toHaveAccessibleName('z výmery Podlaha kúpeľne – Dlažba')
  await expect(zVymery).toBeFocused()
  await expect(pole).toHaveValue('6,50')
  // zrušenie väzby: v tom istom výbere; focus na pole množstva
  await zVymery.click()
  await dlazba.getByRole('button', { name: 'Zrušiť väzbu na výmeru – Dlažba' }).click()
  await expect(pole).toBeFocused()
  await expect(zVymery).not.toHaveAttribute('data-naviazana', 'true')

  // „Pridať výmeru“ → Výmery zákazky → „Späť do konfigurátora“ otvorí tú istú sekciu s výberom výmery
  await zVymery.click()
  await dlazba.locator('[data-rz="pridat-vymeru"]').click()
  await expect(page).toHaveURL(/\/vymery\?z=/)
  await pockajNaHydrataciu(page)
  await page.locator('[data-rz="spat-do-konfiguratora"]').click()
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}`))
  await expect(dlazba.getByRole('group', { name: 'Výmery zákazky' })).toBeVisible()
  await expect(dlazba.getByRole('group', { name: 'Výmery zákazky' }).getByRole('button').first()).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dlazba.getByRole('group', { name: 'Výmery zákazky' })).toHaveCount(0)
  await expect(zVymery).toBeFocused()

  // Upraviť (ceruzka) → Podrobnosti v dialógu; miestnosť → štítok v riadku; Hotovo aj Esc vrátia focus
  const tlacidlo = upravit(dlazba)
  await expect(tlacidlo).toHaveAccessibleName('Upraviť – Dlažba')
  await tlacidlo.click()
  const podrobnosti = dialog(page, 'Dlažba')
  await expect(podrobnosti).toBeVisible()
  await expect(podrobnosti.getByRole('group', { name: 'Režim ceny' })).toBeVisible()
  await podrobnosti.getByLabel('Miestnosť').fill('1.01 Kúpeľňa')
  await podrobnosti.getByLabel('Miestnosť').press('Enter')
  await podrobnosti.getByRole('button', { name: 'Hotovo' }).click()
  await expect(podrobnosti).toHaveCount(0)
  await expect(tlacidlo).toBeFocused()
  await expect(dlazba).toContainText('Miestnosť 1.01 Kúpeľňa')
  await tlacidlo.click()
  await expect(dialog(page, 'Dlažba')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page, 'Dlažba')).toHaveCount(0)
  await expect(tlacidlo).toBeFocused()

  // Pridať ďalšiu: tá istá položka cenníka ešte raz – druhý riadok, focus na jeho množstve
  await tlacidlo.click()
  await dialog(page, 'Dlažba').getByRole('button', { name: 'Pridať ďalšiu' }).click()
  await expect(dialog(page, 'Dlažba')).toHaveCount(0)
  await expect(dlazba).toHaveCount(2)
  await expect(mnozstvo(dlazba.nth(1))).toBeFocused()

  // Odobrať z ponuky (Podrobnosti) jednu a odškrtnutie druhú – riadok znova nevybraný, focus na zaškrtnutí
  await upravit(dlazba.nth(1)).click()
  await page.locator('[data-rz="podrobnosti-polozky"]').getByRole('button', { name: 'Odobrať z ponuky' }).click()
  await expect(page.locator('[data-rz="podrobnosti-polozky"]')).toHaveCount(0)
  await expect(dlazba).toHaveCount(1)
  await zaskrtnutie(dlazba).uncheck()
  await expect(zaskrtnutie(dlazba)).not.toBeChecked()
  await expect(zaskrtnutie(dlazba)).toBeFocused()
  await expect(pridat(dlazba)).toBeVisible()
  await cakajNaUlozenie(page)
  const r = await rozpocetZakazky(id)
  expect(r.moduly.find((m) => m.kod === SANITA)?.polozky ?? []).toEqual([])
  await bezPretecenia(page)
})

test('mimo cenníka a vlastná položka (aj uloženie do cenníka), hľadanie v celom cenníku s filtrom dodávateľa', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const nazovVlastnej = `${PREDPONA} Zrkadlo ${testInfo.project.name}`
  await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await otvorSkladanie(page, SANITA, 3)

  // „+ Vlastná položka“ v päte tabuľky: našepkávanie z cenníka firmy; nová položka mimo cenníka s nákupom
  const tlacidlo = page.locator('button[data-rz="vlastna-polozka"]')
  await expect(tlacidlo).toHaveText('+ Vlastná položka')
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
  const zrkadlo = riadokPolozky(page, nazovVlastnej)
  await expect(zrkadlo).toContainText('mimo cenníka')
  await expect(zrkadlo).toContainText(obsahuje('54,00 € / ks'))
  await expect(zaskrtnutie(zrkadlo)).toBeChecked()
  await expect(mnozstvo(zrkadlo)).toBeFocused()

  // Upraviť → Uložiť do cenníka (rozpočtár smie)
  await upravit(zrkadlo).click()
  const podrobnosti = dialog(page, nazovVlastnej)
  await expect(podrobnosti).toContainText('Položka mimo cenníka')
  await podrobnosti.getByRole('button', { name: 'Uložiť do cenníka' }).click()
  await expect(podrobnosti.getByRole('button', { name: /Uložiť do cenníka|Ukladá sa/ })).toHaveCount(0, { timeout: 20_000 })
  await podrobnosti.getByRole('button', { name: 'Hotovo' }).click()
  await cakajNaUlozenie(page)

  // Hľadať v celom cenníku: výsledky ako tabuľky po sekciách; „+ Pridať“ pridá do sekcie položky (riadok ostane vybraný)
  await page.locator('[data-rz="hladat-v-cenniku"]').click()
  const h = dialog(page, 'Hľadať v celom cenníku')
  await expect(h.getByLabel('Čo hľadáte')).toBeFocused()
  await expect(h).toContainText('Napíšte názov, výrobcu alebo kód položky.')
  await h.getByLabel('Čo hľadáte').fill('umývadlo na dosku')
  await expect(h.getByRole('heading', { name: 'Umývadlá / Batérie – sekcia 2' })).toBeVisible()
  const umyvadlo = riadokPolozky(page, 'Umývadlo na dosku', h)
  await pridat(umyvadlo).click()
  await expect(mnozstvo(umyvadlo)).toBeFocused()
  await expect(umyvadlo).toHaveAttribute('data-vybrany', 'true')
  await h.getByLabel('Čo hľadáte').fill('xyz-nič-také')
  await expect(h).toContainText('V cenníku tohto konfigurátora nič také nie je.')
  await h.getByRole('button', { name: 'Zavrieť' }).click()
  await expect(h).toHaveCount(0)
  await expect(page.locator('[data-rz="hladat-v-cenniku"]')).toBeFocused()

  // sekcia 2 má umývadlo vybrané (počet na záložke)
  await expect(zalozka(page, 'Umývadlá / Batérie')).toHaveAccessibleName('Umývadlá / Batérie 1')
  await otvorSkladanie(page, SANITA, 2)
  await expect(mnozstvo(riadokPolozky(page, 'Umývadlo na dosku'))).toHaveValue('1')
})

test('záložky sekcií: počet vybraných, klik aj Enter (focus ostane na záložke), adresa ?krok=n, Späť / Vpred prehliadača; neplatný a „posledný“ krok', async ({ page }, testInfo) => {
  await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await otvorSkladanie(page, SANITA)
  await expect(zalozka(page, 'Dlažba / Obklad')).toHaveAttribute('aria-current', 'step')
  await expect(zalozka(page, 'Dlažba / Obklad')).toHaveAccessibleName('Dlažba / Obklad')
  await zaskrtnutie(riadokPolozky(page, 'Silikón')).check()
  await expect(zalozka(page, 'Dlažba / Obklad')).toHaveAccessibleName('Dlažba / Obklad 1')
  await zaskrtnutie(riadokPolozky(page, 'Dlažba')).check()
  await expect(zalozka(page, 'Dlažba / Obklad')).toHaveAccessibleName('Dlažba / Obklad 2')

  // klik: sekcia sa prepne bez načítania stránky, focus ostane na záložke
  await zalozka(page, 'WC').click()
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=5$`))
  await expect(aktivnaZalozka(page)).toHaveText('WC')
  await expect(zalozka(page, 'WC')).toBeFocused()
  await expect(nadpisKroku(page)).toHaveText(`${SANITA_NAZOV} – WC`)
  await expect(page.getByRole('table', { name: 'Položky – WC' })).toBeVisible()
  // klávesnica: Tab na ďalšiu záložku a Enter
  await page.keyboard.press('Tab')
  await expect(zalozka(page, 'Radiátor / Ventilátor')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=6$`))
  await expect(aktivnaZalozka(page)).toHaveText('Radiátor / Ventilátor')
  await expect(zalozka(page, 'Radiátor / Ventilátor')).toBeFocused()
  // odkaz záložky je adresa sekcie (nová karta prehliadača)
  await expect(zalozka(page, 'Doplnky')).toHaveAttribute('href', `/modul/${SANITA}?krok=7`)

  await page.goBack()
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=5$`))
  await expect(aktivnaZalozka(page)).toHaveText('WC')
  await page.goBack()
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}$`))
  await expect(aktivnaZalozka(page)).toHaveText(/^Dlažba \/ Obklad/)
  await page.goForward()
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=5$`))
  await expect(nadpisKroku(page)).toHaveText(`${SANITA_NAZOV} – WC`)

  // neplatný krok → prvý (adresa sa opraví), „posledny“ → posledný (adresa s číslom)
  await otvorSkladanie(page, SANITA, 99)
  await expect(aktivnaZalozka(page)).toHaveText(/^Dlažba \/ Obklad/)
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}$`))
  await page.goto(`/modul/${SANITA}?krok=posledny`)
  await expect(aktivnaZalozka(page)).toHaveText('Doplnky')
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=7$`))
  await cakajNaUlozenie(page)
  await bezPretecenia(page)
})

test('bodka nálezu na záložke sekcie s upozornením; „bez ceny“ v lište skočí na položku a otvorí Nákup / MJ', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  // konfigurátor bez definície (modul 01 má dynamický konfigurátor – §8.2): vzor má v Batériách / sanite položku bez
  // ceny v sekcii Dlažba / Obklad (Ukončovacie profily jolly) a v Radiátor / Ventilátor (Revízne dvierka), WC nič
  await otvorSkladanie(page, SANITA)
  await expect(zalozka(page, 'Radiátor / Ventilátor')).toHaveAccessibleName(/^Radiátor \/ Ventilátor \d+ – nález agenta$/)
  await expect(zalozka(page, 'WC')).toHaveAccessibleName(/^WC \d+$/)
  // skrytý text bodky („– nález agenta“) ostáva v posúvanom riadku záložiek – stránka nepretečie ani na mobile
  await bezPretecenia(page)
  await spodnaLista(page).lista.getByRole('button', { name: obsahuje('2 bez ceny') }).click()
  await expect(page.locator('[data-rz="podrobnosti-polozky"]').getByRole('textbox', { name: /Nákup/ }).first()).toBeFocused()
  await expect(aktivnaZalozka(page)).toHaveAccessibleName(/nález agenta$/)
})

test('ponuka ⋯ v riadku záložiek: poradie volieb; Pridať, Premenovať a Odstrániť sekciu (Vrátiť zmenu ju vráti)', async ({ page }, testInfo) => {
  await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  // konfigurátor s jednou sekciou (Režijné náklady – kolo k16, Podlaha je dynamická)
  await otvorSkladanie(page, GENERICKY)
  let menu = await otvorPonukuKroku(page)
  await expect(menu.locator('[role^="menuitem"]')).toHaveText(['Upraviť v tabuľke', /^Zobraziť náklad a zisk/, 'Pridať sekciu'])
  await menu.getByRole('menuitem', { name: 'Pridať sekciu' }).click()
  const d = dialog(page, 'Pridať sekciu')
  await expect(d.getByLabel('Názov sekcie')).toBeFocused()
  await d.getByLabel('Názov sekcie').fill('Lišty navyše')
  await d.getByRole('button', { name: 'Pridať sekciu' }).click()
  await expect(d).toHaveCount(0)
  await expect(aktivnaZalozka(page)).toHaveText('Lišty navyše')
  await expect(page).toHaveURL(new RegExp(`/modul/${GENERICKY}\\?krok=2$`))

  menu = await otvorPonukuKroku(page)
  await menu.getByRole('menuitem', { name: 'Premenovať sekciu' }).click()
  const p = dialog(page, 'Premenovať sekciu')
  await p.getByLabel('Názov sekcie').fill('Lišty a prechody')
  await p.getByRole('button', { name: 'Uložiť' }).click()
  await expect(aktivnaZalozka(page)).toHaveText('Lišty a prechody')

  // prázdna sekcia sa odstráni hneď; Vrátiť zmenu ju vráti
  menu = await otvorPonukuKroku(page)
  await menu.getByRole('menuitem', { name: 'Odstrániť sekciu' }).click()
  await expect(zalozka(page, 'Lišty a prechody')).toHaveCount(0)
  await expect(zalozkySekcii(page).getByRole('link')).toHaveCount(1)
  await vratitZmenu(page).click()
  await expect(zalozka(page, 'Lišty a prechody')).toBeVisible()
  await cakajNaUlozenie(page)
})

test('interné údaje: predvolene nič interné; zapnuté – stĺpce Nákup / MJ a Zisk (užšie tichý riadok), zisk a prirážka v lište (dialóg); prehliadač si voľbu pamätá', async ({ page }, testInfo) => {
  await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await otvorSkladanie(page, SANITA)
  const dlazba = riadokPolozky(page, 'Dlažba')
  const s = spodnaLista(page)
  await pridat(dlazba).click()
  await expect(page.locator('[data-rz="nakup-riadku"], [data-rz="interne-riadku"]')).toHaveCount(0)
  await expect(page.getByRole('columnheader', { name: 'Nákup / MJ' })).toHaveCount(0)
  await expect(s.stav).not.toContainText('zisk')

  await nastavInterne(page, true)
  if (testInfo.project.name === 'desk-1440') {
    // na šírku stĺpce Nákup / MJ a Zisk
    await expect(page.getByRole('columnheader', { name: 'Nákup / MJ' })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Zisk' })).toBeVisible()
    await expect(dlazba.locator('[data-rz="nakup-riadku"]')).toHaveText(obsahuje('27,68 €prirážka 20,0 % · IBV'))
    await expect(dlazba.locator('[data-rz="zisk-riadku"]')).toHaveText(obsahuje('5,54 €'))
    await expect(dlazba.locator('[data-rz="interne-riadku"]')).toBeHidden()
  } else {
    // užší box: tichý riadok pod názvom
    await expect(dlazba.locator('[data-rz="interne-riadku"]')).toHaveText(obsahuje('nákup 27,68 € · prirážka 20,0 % · IBV · zisk 5,54 €'))
    await expect(dlazba.locator('[data-rz="nakup-riadku"]')).toBeHidden()
  }
  const interneListy = s.lista.locator('[data-rz="interne-listy"]')
  if (testInfo.project.name === 'mobil-390') {
    // na mobile má stav najviac dva riadky – zisk a prirážka konfigurátora sú v Ponuke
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
  await expect(riadokPolozky(page, 'Dlažba').locator('[data-rz="zisk-riadku"]')).toHaveCount(1)
  await nastavInterne(page, false)
  await expect(page.locator('[data-rz="nakup-riadku"], [data-rz="interne-riadku"]')).toHaveCount(0)
  await expect(spodnaLista(page).stav).not.toContainText('zisk')
  await bezPretecenia(page)
})

test('Vrátiť zmenu: Ctrl Z / Ctrl Shift Z mimo poľa aj tlačidlo v prvom riadku', async ({ page }, testInfo) => {
  await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await otvorSkladanie(page, SANITA)
  const obklad = riadokPolozky(page, 'Obklad')
  await pridat(obklad).click()
  await expect(mnozstvo(obklad)).toBeFocused()
  // v poli Ctrl Z patrí poľu – focus preč z poľa
  await nadpisKroku(page).click()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(pridat(obklad)).toBeVisible()
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(mnozstvo(obklad)).toHaveValue('1,00')
  await expect(vratitZmenu(page)).toBeEnabled()
  await vratitZmenu(page).click()
  await expect(pridat(obklad)).toBeVisible()
  await expect(spodnaLista(page).stav).toContainText(obsahuje('0 položiek · 0,00 €'))
  await cakajNaUlozenie(page)
})

test('vypnutý konfigurátor otvorený adresou: jedna veta, „Zapnúť v zákazke“ otvorí jeho prvú sekciu', async ({ page }, testInfo) => {
  await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await otvorSkladanie(page, 'okna')
  await expect(konfigurator(page)).toHaveAttribute('data-pohlad', 'vypnuty')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tento konfigurátor je v zákazke vypnutý')
  await expect(page.getByRole('link', { name: 'Späť na krok 1' })).toHaveAttribute('href', '/')
  // kolo k22 C6: spodná lišta ako pri ostatných – Ďalej na ďalší zapnutý v poradí (09), Späť na Výmery (pred 07 nič)
  await expect(spodnaLista(page).dalej).toHaveAccessibleName(`Ďalej: ${SANITA_NAZOV}`)
  await expect(spodnaLista(page).dalej).toHaveAttribute('href', `/modul/${SANITA}`)
  await expect(spodnaLista(page).spat).toHaveAttribute('href', '/vymery')
  // Agent je na každej obrazovke – vypnutý konfigurátor nemá kontroly, tlačidlo je bez počtu
  await expect(hornaLista(page).getByRole('button', { name: /^Agent/ }).first().getByRole('img')).toHaveCount(0)
  await page.getByRole('button', { name: 'Zapnúť v zákazke' }).click()
  await expect(nadpisKroku(page)).toHaveText('Okná – Materiál a montáž')
  await expect(spodnaLista(page).stav).toHaveText(presne('V tomto konfigurátore 0 položiek · 0,00 €'))
  await cakajNaUlozenie(page)
})

test('klávesnica: Medzera na zaškrtnutí, písanie množstva, Upraviť a Esc, ponuka ⋯ a Ďalej iba z klávesnice', async ({ page }, testInfo) => {
  await zakazkaSoSkladanim(page, nazovZakazky(ZAKLAD, testInfo))
  await otvorSkladanie(page, GENERICKY)
  const polozka = riadokPolozky(page, POLOZKA)
  await zaskrtnutie(polozka).focus()
  await page.keyboard.press('Space')
  await expect(zaskrtnutie(polozka)).toBeChecked()
  await expect(zaskrtnutie(polozka)).toBeFocused()
  // Tab do poľa množstva, písanie a Enter
  await page.keyboard.press('Tab')
  await expect(mnozstvo(polozka)).toBeFocused()
  await page.keyboard.type('12,5')
  await page.keyboard.press('Enter')
  await expect(mnozstvo(polozka)).toHaveValue('12,5')
  // Upraviť → Enter otvorí Podrobnosti, Esc ich zavrie a vráti focus
  await upravit(polozka).focus()
  await page.keyboard.press('Enter')
  await expect(dialog(page, POLOZKA)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(upravit(polozka)).toBeFocused()
  // ponuka ⋯: Enter otvorí, Esc vráti focus
  const ponuka = page.locator('[data-rz="ponuka-kroku"] > button')
  await ponuka.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-rz="ponuka-kroku"] [role="menu"]')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(ponuka).toBeFocused()
  // Medzera na zaškrtnutí položku aj odoberie (focus ostáva) a znova pridá
  await zaskrtnutie(polozka).focus()
  await page.keyboard.press('Space')
  await expect(zaskrtnutie(polozka)).not.toBeChecked()
  await expect(zaskrtnutie(polozka)).toBeFocused()
  await page.keyboard.press('Space')
  await expect(zaskrtnutie(polozka)).toBeChecked()
  // spodná lišta: hlavné tlačidlo a Enter (posledný konfigurátor s jednou sekciou – na ponuku)
  await cakajNaUlozenie(page)
  await expect(spodnaLista(page).dalej).toHaveText('Ďalej: Ponuka')
  await spodnaLista(page).dalej.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/ponuka$/)
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('prejde sekcie iba na čítanie: vybrané položky, zaškrtnutia neaktívne, Podrobnosti bez úprav, žiadne „+ Pridať“, polia, päta ani zostavy', async ({ page }, testInfo) => {
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
    await otvorZakazku(page, id)
    // konfigurátor bez definície (Čitateľa modulu 01 s dynamickým konfigurátorom overuje k7-skladanie)
    await otvorSkladanie(page, SANITA)
    await expect(nadpisKroku(page)).toBeVisible()
    const riadky = konfigurator(page).locator('[data-karta], [data-karta-mimo]')
    await expect(riadky.first()).toBeVisible()
    await expect(zaskrtnutie(riadky.first())).toBeDisabled()
    await expect(zaskrtnutie(riadky.first())).toBeChecked()
    // iba vybrané položky
    await expect(konfigurator(page).locator('[data-karta]:not([data-vybrany])')).toHaveCount(0)
    await expect(konfigurator(page).getByRole('button', { name: /^Pridať/ })).toHaveCount(0)
    await expect(konfigurator(page).getByRole('textbox')).toHaveCount(0)
    await expect(page.locator('[data-rz="zostavy-kroku"]')).toHaveCount(0)
    await expect(page.locator('[data-rz="hladat-v-cenniku"], button[data-rz="vlastna-polozka"]')).toHaveCount(0)
    // Podrobnosti iba na čítanie
    await riadky.first().getByRole('button', { name: /^Podrobnosti/ }).click()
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
    // záložky, Späť / Ďalej fungujú
    await otvorSekciu(page, 'Umývadlá / Batérie')
    await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=2$`))
    const s = spodnaLista(page)
    await s.spat.click()
    await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}$`))
    await s.dalej.click()
    await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=2$`))
    await bezPretecenia(page)
  })

  test('vypnutý konfigurátor: iba veta a Späť na krok 1, bez zapnutia', async ({ page }, testInfo) => {
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
    await nechajZapnute(id, [GENERICKY])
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
  for (const n of ['Dlažba', 'Silikón', 'Škárovacia hmota']) await zaskrtnutie(riadokPolozky(page, n)).check()
  await cakajNaUlozenie(page)
  const predaj = vypocitajZakazku(await rozpocetZakazky(id)).moduly[SANITA]?.predaj.zaokruhlene ?? '0'
  await expect(spodnaLista(page).stav).toContainText(obsahuje(`3 položky · ${eur(predaj)}`))
})
