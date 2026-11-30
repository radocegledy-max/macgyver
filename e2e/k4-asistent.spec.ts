import type { Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { eur } from '../lib/kalkulacia/format.ts'
import { expect, test } from './priprava/test'
import { cakajNaUlozenie, hornaLista, nazovZakazky, otvorZakazku, spodnaLista, upracZakazky, zalozZakazku } from './priprava/k4'
import { aktivnaZalozka, konfigurator, otvorSkladanie, riadokPolozky, SANITA, upracCennik, zalozka, zalozPolozkuCennika } from './priprava/k4-skladanie'
import { otvorTabulku, riadokTabulky, zalozSVolbami } from './priprava/k7-integracie'
import { modulyBezDefinicie } from './priprava/bez-definicie'
import { sDatabazou } from './priprava/k4-sprava'

/**
 * Agent v skladaní (Vzhľad B §3, §4.4, docs/AGENT.md): tlačidlo „Agent“ v prvom riadku obsahu s počtom otvorí panel (mäkký tieň,
 * od 768 px nemodálny pri pravom okraji, pod 768 px modálny cez celé okno), cieľový príkaz a AI návrh z mocku
 * (e2e/ai-mock.json), návrh ceny ako duchový riadok pod riadkom tabuľky položiek a skoky na položku – otvoria jej
 * sekciu a riadok. Správanie AI sa nemení. Každý test má vlastnú kópiu vzorovej zákazky.
 *
 * Skladanie z cenníka (záložky sekcií, karty položiek) overujú testy na konfigurátore bez definície – Batérie /
 * sanita (2 položky vzoru bez ceny: Ukončovacie profily jolly, Revízne dvierka) a Svietidlá; modul 01 má dynamický
 * konfigurátor (docs/KONFIGURATOR-DYNAMICKY.md §8.2) – na ňom AI príkaz a „bez ceny“ pôvodnej položky vedú do
 * tabuľkového pohľadu (§6.5).
 */

const ZAKLAD = 'K4 asistent'
/** položka cenníka, ktorú nájde mock návrhu ceny pre Batérie / sanitu (začína „Revízne dvierka“) */
const CENNIK = 'Revízne dvierka E2E asistent'
const BEZ_AI = process.env.E2E_AI === 'bez'
const SERVER = { timeout: 20_000 }
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB))
const mobil = (page: Page) => (page.viewportSize()?.width ?? 0) < 768

const chyby: string[] = []

// tabuľkový konfigurátor (bez definície): po k17 má definíciu každý modul 01 – 18, tento súbor si ju zruší (docs/KOLO-K17.md K6)
modulyBezDefinicie([SANITA, 'svietidla'])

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
  await upracCennik(CENNIK)
})

const tlacidlo = (page: Page) => hornaLista(page).getByRole('button', { name: /^Agent/ }).first()
const panel = (page: Page) => page.getByRole('dialog', { name: 'Agent' })
const prikaz = (page: Page) => panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' })

/** Kópia vzoru otvorená v skladaní konfigurátora `kod` (predvolene Batérie / sanita – bez definície). */
async function otvor(page: Page, nazov: string, kod = SANITA): Promise<void> {
  const id = await zalozZakazku(nazov, { vzor: true })
  await otvorZakazku(page, id)
  await otvorSkladanie(page, kod)
}

async function otvorPanel(page: Page): Promise<void> {
  await tlacidlo(page).click()
  await expect(panel(page)).toBeVisible()
  // pod 768 px focus na nadpis panela – klávesnica telefónu nezakryje Kontrolu súvislostí (kolo k23 a-C2)
  await expect((page.viewportSize()?.width ?? 1440) < 768 ? panel(page).getByRole('heading', { name: 'Agent' }) : prikaz(page)).toBeFocused()
}

test('panel z prvého riadku obsahu: počet, Esc a návrat focusu; od 768 px nemodálny (skladanie ostáva ovládateľné), pod 768 px modálny', async ({ page }, testInfo) => {
  await otvor(page, nazovZakazky(ZAKLAD, testInfo))
  await expect(tlacidlo(page)).toHaveAttribute('aria-haspopup', 'dialog')
  await expect(tlacidlo(page).getByRole('img')).toHaveAccessibleName(/upozorn/)
  await otvorPanel(page)
  // bez plávajúceho tlačidla a farieb skupín; mäkký tieň iba na paneli (od 768 px – pod ním je panel cez celé okno)
  await expect(page.locator('[data-rz="fab"]')).toHaveCount(0)
  const tien = await panel(page).evaluate((el) => getComputedStyle(el).boxShadow)
  if (mobil(page)) expect(tien).toBe('none')
  else expect(tien).toContain('rgba(16, 18, 35')
  if (mobil(page)) {
    await expect(panel(page)).toHaveAttribute('aria-modal', 'true')
    await expect(page.locator('[data-rz="konfigurator"]').locator('xpath=ancestor-or-self::*[@inert]')).not.toHaveCount(0)
  } else {
    await expect(panel(page)).not.toHaveAttribute('aria-modal', 'true')
    // skladanie vedľa panela ostáva ovládateľné: záložka sekcie myšou, Upraviť v riadku (pod panelom) klávesnicou
    // otvorí Podrobnosti nad panelom
    await zalozka(page, 'Umývadlá / Batérie').click()
    await expect(aktivnaZalozka(page)).toHaveText(/^Umývadlá \/ Batérie/)
    await expect(panel(page)).toBeVisible()
    await konfigurator(page).locator('[data-karta], [data-karta-mimo]').first().locator('[data-rz="upravit"]').first().focus()
    await page.keyboard.press('Enter')
    const podrobnosti = page.locator('[data-rz="podrobnosti-polozky"]')
    await expect(podrobnosti).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(podrobnosti).toHaveCount(0)
    await expect(panel(page)).toBeVisible()
    await prikaz(page).focus()
  }
  await page.keyboard.press('Escape')
  await expect(panel(page)).toHaveCount(0)
  await expect(tlacidlo(page)).toBeFocused()
})

test.describe('s mockom AI', () => {
  test.skip(BEZ_AI, 'beží s mockom AI')

  test('cieľový príkaz „zaokrúhli predaj na 9 000 €“ → Prijať → stav v lište 9 000,00 € → Vrátiť zmenu', async ({ page }, testInfo) => {
    // modul 01 vzoru: dynamický konfigurátor, 51 pôvodných položiek sa rátajú do stavu v lište
    await otvor(page, nazovZakazky(ZAKLAD, testInfo), 'stavba-praca')
    const stav = spodnaLista(page).stav
    await expect(stav).toContainText(obsahuje('51 položiek · 8 893,58 €'))
    await otvorPanel(page)
    await prikaz(page).fill('zaokrúhli predaj na 9 000 €')
    await prikaz(page).press('Enter')
    const vysledok = panel(page).locator('[data-rz="cmd-res"]')
    await expect(vysledok).toContainText(obsahuje('8 893,58 € → 9 000,00 €'), SERVER)
    await vysledok.getByRole('button', { name: 'Prijať' }).click()
    await expect(stav).toContainText(obsahuje('9 000,00 €'))
    await cakajNaUlozenie(page)
    await page.keyboard.press('Escape')
    await expect(tlacidlo(page)).toBeFocused()
    await page.keyboard.press('ControlOrMeta+z')
    await expect(stav).toContainText(obsahuje('8 893,58 €'))
    await cakajNaUlozenie(page)
  })

  test('AI príkaz (mock) „pridaj montáž LED pásu“ → Prijať → sekcia novej položky s jej riadkom (konfigurátor z cenníka)', async ({ page }, testInfo) => {
    await otvor(page, nazovZakazky(ZAKLAD, testInfo), 'svietidla')
    await otvorPanel(page)
    await prikaz(page).fill('pridaj montáž LED pásu')
    await prikaz(page).press('Enter')
    const vysledok = panel(page).locator('[data-rz="cmd-res"]')
    await expect(vysledok).toContainText('Montáž LED pásu', SERVER)
    await vysledok.getByRole('button', { name: 'Prijať' }).click()
    if (mobil(page)) await page.keyboard.press('Escape')
    await expect(page).toHaveURL(/\/modul\/svietidla(\?krok=\d+)?$/)
    await expect(aktivnaZalozka(page)).toHaveText(/^Svietidlá/)
    await expect(riadokPolozky(page, 'Montáž LED pásu')).toBeVisible()
    await cakajNaUlozenie(page)
  })

  test('AI príkaz (mock) „pridaj hydroizoláciu do sprchového kúta“ v module 01 → Prijať → pôvodná položka v tabuľkovom pohľade', async ({ page }, testInfo) => {
    await otvor(page, nazovZakazky(ZAKLAD, testInfo), 'stavba-praca')
    await otvorPanel(page)
    await prikaz(page).fill('pridaj hydroizoláciu do sprchového kúta')
    await prikaz(page).press('Enter')
    const vysledok = panel(page).locator('[data-rz="cmd-res"]')
    await expect(vysledok).toContainText('Hydroizolácia sprchového kúta', SERVER)
    await vysledok.getByRole('button', { name: 'Prijať' }).click()
    if (mobil(page)) await page.keyboard.press('Escape')
    // položka z AI nie je voľba konfigurátora – je pôvodná a upravuje sa v tabuľke (§6.5)
    await expect(page).toHaveURL(/\/modul\/stavba-praca\?pohlad=tabulka/)
    await expect(konfigurator(page)).toHaveAttribute('data-pohlad', 'tabulka')
    await expect(riadokTabulky(page, 'Hydroizolácia sprchového kúta', false)).toBeVisible()
    await cakajNaUlozenie(page)
  })

  test('návrh ceny: „Ukázať položku“ otvorí sekciu a riadok s duchovým riadkom; Prijať zníži počet bez ceny', async ({ page }, testInfo) => {
    // zdroj ceny pre mock (hladaj_v_katalogu „revízne dvierka“ → prvý výsledok s cenou = K1)
    await zalozPolozkuCennika({ nazov: `${CENNIK} ${testInfo.project.name}`, modul: SANITA, sekcia: 'Radiátor / Ventilátor', mj: 'ks', nakup: '35' })
    await otvor(page, nazovZakazky(ZAKLAD, testInfo))
    await expect(spodnaLista(page).lista.getByRole('button', { name: obsahuje('2 bez ceny') })).toBeVisible()
    await otvorPanel(page)
    const navrh = panel(page).locator('li[data-navrh-ceny]').filter({ hasText: 'Revízne dvierka' })
    await expect(navrh).toHaveAttribute('data-stav', 'navrh', SERVER)
    await navrh.getByRole('button', { name: 'Ukázať položku' }).click()
    if (mobil(page)) await expect(panel(page)).toHaveCount(0)
    else await page.keyboard.press('Escape')
    const riadok = riadokPolozky(page, 'Revízne dvierka')
    await expect(riadok).toBeInViewport()
    await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=\\d+$`))
    await expect(aktivnaZalozka(page)).toHaveText(/^Radiátor \/ Ventilátor/)
    const duch = riadok.locator('[data-ghost]')
    // návrh z katalógu: od k17 má „Revízne dvierka“ cenníka cenu „príklad“ z naplnenia 09 (docs/KOLO-K17.md K4) – vtedy
    // je zdrojom ona, inak K1 (35 €)
    const priklad = await sDatabazou(async (db) =>
      (
        await db.execute<{ nakup: string | null }>(sql`
          select c.nakup_mj as nakup from katalog_cena c join katalog_polozka k on k.id = c.katalog_polozka_id
          where k.modul_kod = ${SANITA} and k.nazov = 'Revízne dvierka' and k.aktivna and c.nakup_mj is not null
          order by c.platnost_od desc, c.vytvorene desc limit 1`)
      ).rows[0]?.nakup ?? null,
    )
    await expect(duch).toContainText(obsahuje(`${eur(priklad ?? '35')}/ks`))
    await duch.getByRole('button', { name: 'Prijať' }).click()
    await expect(duch).toHaveCount(0)
    await expect(spodnaLista(page).lista.getByRole('button', { name: obsahuje('1 bez ceny') })).toBeVisible()
    await cakajNaUlozenie(page)
  })
})

test('upozornenia: klik skočí na sekciu položky; „bez ceny“ v lište skočí na ďalšiu položku bez ceny a otvorí Nákup / MJ', async ({ page }, testInfo) => {
  await otvor(page, nazovZakazky(ZAKLAD, testInfo))
  await otvorPanel(page)
  // kolo k19 (B7): položka bez ceny s návrhom ceny („Revízne dvierka“) je iba v Návrhoch cien – upozornenie mimo súčtu
  // ostáva medzi upozorneniami (nezávisí od toho, kedy dobehne hľadanie cien)
  const upozornenie = panel(page).getByRole('button', { name: /^Sifón vaňový automat/ })
  await expect(upozornenie).toBeVisible(SERVER)
  await upozornenie.click()
  if (mobil(page)) await expect(panel(page)).toHaveCount(0)
  else await page.keyboard.press('Escape')
  await expect(riadokPolozky(page, 'Sifón vaňový automat')).toBeVisible()
  await expect(aktivnaZalozka(page)).toHaveText(/^Vaňa \/ Batéria/)
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}\\?krok=\\d+$`))

  // „2 bez ceny“ v spodnej lište: Podrobnosti položky s focusom v Nákup / MJ
  await spodnaLista(page).lista.getByRole('button', { name: obsahuje('2 bez ceny') }).click()
  const pole = page.locator('[data-rz="podrobnosti-polozky"]').getByRole('textbox', { name: /Nákup/ }).first()
  await expect(pole).toBeFocused()
  await expect(konfigurator(page)).toBeVisible()
})

test('modul 01 vzoru: „bez ceny“ v lište dynamického konfigurátora vedie na pôvodnú položku v tabuľkovom pohľade', async ({ page }, testInfo) => {
  await otvor(page, nazovZakazky(ZAKLAD, testInfo), 'stavba-praca')
  await expect(konfigurator(page)).toHaveAttribute('data-ovladanie', 'dynamicke')
  await spodnaLista(page).lista.getByRole('button', { name: obsahuje('4 bez ceny') }).click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca\?pohlad=tabulka/)
  await expect(konfigurator(page)).toHaveAttribute('data-pohlad', 'tabulka')
  // focus je v riadku prvej pôvodnej položky bez ceny (upravuje sa v tabuľke)
  await expect.poll(() => page.evaluate(() => document.activeElement?.closest('[data-row]') !== null)).toBe(true)
})

test('dynamický konfigurátor: návrhy cien vynechajú generované riadky; upozornenie generovaného riadku skočí do konfigurátora', async ({ page }, testInfo) => {
  // iba generované riadky (Kompletná rekonštrukcia) – 2 bez ceny; cenu im určuje voľba, nie návrh asistenta (§5.4)
  const id = await zalozSVolbami(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorTabulku(page)
  await otvorPanel(page)
  const upozornenie = panel(page).getByRole('button', { name: /^Osadenie interiérových dverí/ })
  await expect(upozornenie).toBeVisible(SERVER)
  await expect(panel(page).getByRole('button', { name: /^Montáž kovania/ })).toBeVisible()
  await expect(panel(page).getByText(/^Návrhy cien/)).toHaveCount(0)
  await expect(panel(page).locator('[data-rz="ceny-stav"]')).toBeEmpty()
  await expect(page.locator('[data-ghost]')).toHaveCount(0)
  // skok: z tabuľky na pohľad Skladanie (žiadosť na výskyt s poľom ceny – obsluhuje obrazovka konfigurátora)
  await upozornenie.click()
  await expect(konfigurator(page)).toHaveAttribute('data-pohlad', 'skladanie')
  await expect(page).toHaveURL(/\/modul\/stavba-praca(\?krok=\d+)?$/)
})
