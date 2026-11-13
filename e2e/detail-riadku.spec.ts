import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { zalozZakazkuZImportuDb } from '../lib/data/jadro/zakazky.ts'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { importujExcel } from '../lib/import/importer.ts'
import { eur, fq } from '../lib/kalkulacia/format.ts'
import type { Rozpocet } from '../lib/kalkulacia/typy.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { aplikujDavku } from '../lib/operacie/aplikuj.ts'
import { nastavVazbuPolozky, odstranPolozku } from '../lib/operacie/polozky.ts'
import type { Operacia } from '../lib/operacie/typy.ts'
import { zalozZakazkuZoVzoru, zmazTestovaciuZakazku } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { adresaModulu, otvorTabulku, polozkaVKonfiguratore } from './priprava/modul'
import { rozpocetZakazky } from './priprava/plan'
import { STAV_PRIHLASENIA } from './priprava/stav'

// Detail riadku nad rámec dizajnu (ANALYZA R53, R54, R58) v moduloch mimo Stavby: ďalšie údaje položky v riadku
// a ich úprava (uloženie po obnovení, export XLSX), väzba množstva na výmeru (pás výmer, množstvo = výmera, nesúlad
// MJ, stránka Výmery, zrušenie, Späť), odstránenie a presun položky (focus, oznámenie, Späť), návrh AI na odstránenej
// položke, zákazka bez výmer a Len na čítanie. Jadro beží vo všetkých šírkach, hlbšie testy iba pri 1440 px.
// Každý test, ktorý ukladá, pracuje na vlastnej kópii vzorovej zákazky.

const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)

const chyby: string[] = []

test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('console', (sprava) => {
    if (sprava.type() === 'error') chyby.push(sprava.text())
  })
  page.on('pageerror', (chyba) => chyby.push(chyba.message))
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(`CSP: ${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`)
    })
  })
})

test.afterEach(() => {
  expect(chyby, 'chyby a porušenia CSP v konzole prehliadača').toEqual([])
})

const PODLAHA = 'podlaha'
const SANITA = 'baterie-sanita-obklad-dlazba-radiatory'
const LAMINAT = 'Podlaha laminátová HOME Classic, klik sys.'
const PODLOZKA = 'Podložka Silenzio Duo'
const SOKEL = 'Soklová lišta'
const PRECHOD = 'Lišta prechodová'

const konfigurator = (page: Page, kod: string) => page.locator(`[data-rz="konfigurator"][data-modul="${kod}"]`)
const pripraveny = (page: Page, kod: string) => expect(page.locator(`[data-rz="konfigurator"][data-modul="${kod}"][data-pripravene]`)).toBeVisible()
const riadok = (page: Page, predmet: string) => page.locator('[data-row]').filter({ has: page.locator('p', { hasText: presne(predmet) }) })
const detail = (r: Locator) => r.locator('[data-detail]')
const sekcia = (page: Page, nazov: string) => page.getByRole('region', { name: nazov, exact: true })
const sucet = (page: Page, popis: string) =>
  page.locator('[data-rz="ovl"] dl > div').filter({ has: page.locator('dt', { hasText: presne(popis) }) }).locator('dd')
const spat = (page: Page, kod: string) => konfigurator(page, kod).getByRole('button', { name: /^Späť/ })
const ulozene = (page: Page) => expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene')
const vazba = (r: Locator) => detail(r).getByRole('combobox', { name: 'Väzba na výmeru' })
// textové pole údaja; pole s návrhmi z číselníka (Miestnosť) má rolu combobox
const pole = (r: Locator, popis: string) =>
  detail(r).getByRole('textbox', { name: popis, exact: true }).or(detail(r).getByRole('combobox', { name: popis, exact: true }))
const pretecenie = (page: Page) => page.locator('[data-rz="ovl-scroll"]').evaluate((el) => el.scrollWidth - el.clientWidth)
const fokusRiadku = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement
    const predmet = el?.closest('[data-row]')?.querySelector('p')?.textContent ?? null
    return `${predmet ?? ''}|${el?.tagName ?? ''}|${el?.getAttribute('aria-label') ?? el?.textContent?.trim() ?? ''}`
  })

async function otvorModul(page: Page, zakazkaId: string, kod: string) {
  await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
  await expect(page).toHaveURL(/\/$/)
  await otvorStranku(page, adresaModulu(kod))
  await pripraveny(page, kod)
}

async function otvorDetail(page: Page, predmet: string): Promise<Locator> {
  const r = riadok(page, predmet)
  await r.getByRole('button', { name: `Detail položky ${predmet}` }).click()
  await expect(detail(r)).toBeVisible()
  return r
}

async function zapis(p: Locator, text: string) {
  await p.click()
  await p.fill(text)
  await p.press('Tab')
}

/** Výsledok enginu nad rozpočtom z DB po operáciách (očakávané hodnoty – nič natvrdo). */
function poOperaciach(r: Rozpocet, operacie: (r: Rozpocet) => Operacia[]) {
  const v = aplikujDavku(r, operacie(r))
  if (!v.ok) throw new Error(v.chyba.dovod)
  return { rozpocet: v.rozpocet, vysledok: vypocitajZakazku(v.rozpocet) }
}

const idPolozky = (r: Rozpocet, kod: string, predmet: string) => r.moduly.find((m) => m.kod === kod)!.polozky.find((p) => p.predmet === predmet)!.id

test.describe('detail riadku – jadro', () => {
  let zakazkaId = ''
  test.beforeEach(async ({}, info) => {
    zakazkaId = await zalozZakazkuZoVzoru(`E2E Detail ${info.project.name} ${info.title}`.slice(0, 200))
  })
  test.afterEach(async () => {
    if (zakazkaId) await zmazTestovaciuZakazku(zakazkaId)
  })

  test('Podlaha: údaje pod názvom, úprava v detaile (aj viacriadkový popis), Späť, uloženie po obnovení', async ({ page }) => {
    await otvorModul(page, zakazkaId, PODLAHA)
    const r = riadok(page, LAMINAT)
    await expect(r.locator('[data-udaje="kratke"]')).toHaveText('Miestnosť 1.03, 1.04 · Výrobca EGGER · Rozmer (mm) 1292x193x10 · Kód produktu EHL085')
    await expect(r.locator('[data-udaje="popis"]')).toHaveText('Dub Lausanne svetlý')
    // položka s údajmi bez popisu: iba krátky riadok
    await expect(riadok(page, PODLOZKA).locator('[data-udaje="popis"]')).toHaveCount(0)

    await otvorDetail(page, LAMINAT)
    // polia hárku Podlahy v poradí stĺpcov
    await expect(detail(r).locator('label > span')).toContainText(['Výkres', 'Dodávateľ', 'Miestnosť', 'Výrobca', 'Materiál / popis', 'Rozmer (mm)', 'Kód produktu', 'Poznámka'])
    await expect(pole(r, 'Výrobca')).toHaveValue('EGGER')
    await expect(pole(r, 'Materiál / popis')).toHaveValue('Dub Lausanne svetlý')

    await zapis(pole(r, 'Výrobca'), 'Hansgrohe')
    await expect(r.locator('[data-udaje="kratke"]')).toContainText('Výrobca Hansgrohe')
    await zapis(pole(r, 'Rozmer (mm)'), '')
    await expect(r.locator('[data-udaje="kratke"]')).toHaveText('Miestnosť 1.03, 1.04 · Výrobca Hansgrohe · Kód produktu EHL085')
    // popis: Enter = nový riadok, uloží sa pri opustení poľa (Tab)
    const popis = pole(r, 'Materiál / popis')
    await popis.click()
    await popis.press('End')
    await popis.press('Enter')
    await popis.pressSequentially('olejovaný')
    await popis.press('Tab')
    await expect(r.locator('[data-udaje="popis"]')).toHaveText('Dub Lausanne svetlý olejovaný')
    // dlhý kód produktu bez medzier: riadok aj detail sa zalomia, nič nepreteká do strany
    const dlhyKod = 'EHL085-' + 'X'.repeat(140)
    await zapis(pole(r, 'Kód produktu'), dlhyKod)
    await expect(r.locator('[data-udaje="kratke"]')).toContainText(dlhyKod)
    expect(await pretecenie(page)).toBeLessThanOrEqual(0)

    // Späť: jeden krok = jedna úprava údaja
    await r.getByRole('button', { name: `Detail položky ${LAMINAT}` }).click()
    await expect(detail(r)).toHaveCount(0)
    await spat(page, PODLAHA).click()
    await expect(r.locator('[data-udaje="kratke"]')).toContainText('Kód produktu EHL085')
    await expect(r.locator('[data-udaje="kratke"]')).not.toContainText('XXXX')
    await expect(spat(page, PODLAHA)).toContainText('3')

    await ulozene(page)
    await page.reload()
    await pockajNaHydrataciu(page)
    await pripraveny(page, PODLAHA)
    await expect(r.locator('[data-udaje="kratke"]')).toHaveText('Miestnosť 1.03, 1.04 · Výrobca Hansgrohe · Kód produktu EHL085')
    await otvorDetail(page, LAMINAT)
    await expect(pole(r, 'Materiál / popis')).toHaveValue('Dub Lausanne svetlý\nolejovaný')
    await expect(pole(r, 'Rozmer (mm)')).toHaveValue('')
    const db = (await rozpocetZakazky(zakazkaId)).moduly.find((m) => m.kod === PODLAHA)!.polozky.find((p) => p.predmet === LAMINAT)!
    // interné kľúče (cislo) ostali
    expect(db.udaje).toEqual({ cislo: '1', miestnost: '1.03, 1.04', vyrobca: 'Hansgrohe', kodProduktu: 'EHL085', popis: 'Dub Lausanne svetlý\nolejovaný' })

    // export XLSX (existujúci) dá upravenú hodnotu
    if (page.viewportSize()?.width === 1440) {
      const [stiahnutie] = await Promise.all([page.waitForEvent('download'), page.goto('/api/export/xlsx').catch(() => null)])
      const import_ = await importujExcel(new Uint8Array(readFileSync(await stiahnutie.path())))
      const p = import_.rozpocet.moduly.find((m) => m.kod === PODLAHA)!.polozky.find((x) => x.predmet === LAMINAT)!
      expect(p.udaje).toMatchObject({ vyrobca: 'Hansgrohe', kodProduktu: 'EHL085', popis: 'Dub Lausanne svetlý\nolejovaný' })
      expect(p.udaje.rozmer).toBeUndefined()
    }
  })

  test('Podlaha: väzba na výmeru – pás výmer, množstvo = výmera, nesúlad MJ, Výmery a skok späť, Bez väzby, Späť', async ({ page }) => {
    await otvorModul(page, zakazkaId, PODLAHA)
    const koren = konfigurator(page, PODLAHA)
    const pas = koren.getByRole('heading', { name: 'Výmery bytu' })
    await expect(pas).toHaveCount(0)
    const rozpocet = await rozpocetZakazky(zakazkaId)
    const id = idPolozky(rozpocet, PODLAHA, LAMINAT)
    const pred = vypocitajZakazku(rozpocet).moduly[PODLAHA]!
    const naviazane = poOperaciach(rozpocet, (x) => nastavVazbuPolozky(x, PODLAHA, id, 'podlaha_laminat'))
    const mnozstvo = r0(naviazane.vysledok.moduly[PODLAHA]!.polozky[id]!.mnozstvo)

    const r = await otvorDetail(page, LAMINAT)
    await expect(detail(r)).toContainText('Množstvo nie je naviazané na výmeru.')
    // voľby: Bez väzby + 9 výmer zákazky (zadané aj odvodené) s hodnotou a jednotkou
    const volby = vazba(r).locator('option')
    await expect(volby).toHaveCount(10)
    await expect(volby.first()).toHaveText('Bez väzby')
    await expect(vazba(r)).toHaveValue('')
    await expect(volby.filter({ hasText: /^Podlaha – laminát/ })).toHaveText(presne('Podlaha – laminát · 30,24 m²'))
    await expect(volby.filter({ hasText: /^Podlahy spolu/ })).toHaveText(presne('Podlahy spolu · 36,64 m²'))

    await vazba(r).selectOption('podlaha_laminat')
    await expect(pas).toBeVisible()
    await expect(r.locator('input[data-c="0"]')).toHaveValue(mnozstvo)
    await expect(r).toContainText('↔ Podlaha – laminát')
    await expect(detail(r)).toContainText('Množstvo je naviazané na výmeru „Podlaha – laminát“. Prepísaním množstva sa väzba preruší.')
    await expect(detail(r).getByText(/^MJ nesedí/)).toHaveCount(0)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(eur(naviazane.vysledok.moduly[PODLAHA]!.predaj.zaokruhlene)))
    const cip = koren.locator('li').filter({ hasText: /^Podlaha – laminát/ })
    await expect(cip).toContainText('1 položka')
    // čip výmery zvýrazní naviazaný riadok
    await cip.hover()
    await expect(r).toHaveClass(/bg-\(--g-soft\)/)
    await expect(riadok(page, SOKEL)).not.toHaveClass(/bg-\(--g-soft\)/)

    // položka s inou MJ: tiché upozornenie, MJ sa nemení
    await page.keyboard.press('Escape')
    const podlozka = await otvorDetail(page, PODLOZKA)
    await vazba(podlozka).selectOption('podlaha_laminat')
    await expect(detail(podlozka).getByRole('status').filter({ hasText: 'MJ nesedí' })).toHaveText('MJ nesedí: položka „bal“, výmera „m²“.')
    await expect(podlozka.getByText('bal', { exact: true }).first()).toBeAttached()
    await spat(page, PODLAHA).click()
    await expect(detail(podlozka).getByText(/^MJ nesedí/)).toHaveCount(0)
    await expect(vazba(podlozka)).toHaveValue('')
    await ulozene(page)

    // stránka Výmery ukáže položku medzi naviazanými, skok z nej otvorí Podlahu na riadku (R52)
    await koren.getByRole('link', { name: 'Výmery zákazky' }).click()
    await expect(page).toHaveURL('/vymery')
    await pockajNaHydrataciu(page)
    const karta = page.getByRole('region', { name: 'Podlaha – laminát', exact: true })
    await karta.getByRole('button', { name: new RegExp(`^${vyraz(LAMINAT)}`) }).click()
    await expect(page).toHaveURL(`/modul/${PODLAHA}`)
    await pripraveny(page, PODLAHA)
    // skok otvorí Konfigurátor na položke; ďalej v Tabuľke (riadok s detailom)
    await expect(polozkaVKonfiguratore(page, LAMINAT)).toBeInViewport()
    await otvorTabulku(page)
    await r.scrollIntoViewIfNeeded()
    await expect(r).toBeInViewport()

    // Bez väzby: množstvo ostane také, aké bolo z výmery; pás zmizne s poslednou väzbou
    await r.getByRole('button', { name: `Detail položky ${LAMINAT}` }).click()
    await expect(vazba(r)).toHaveValue('podlaha_laminat')
    await vazba(r).selectOption('')
    await expect(pas).toHaveCount(0)
    await expect(r.locator('input[data-c="0"]')).toHaveValue(mnozstvo)
    await expect(detail(r)).toContainText('Množstvo nie je naviazané na výmeru.')
    await expect(r).not.toContainText('↔')

    // Späť: väzba späť (jeden krok), ďalšie Späť: pôvodné vlastné množstvo
    await spat(page, PODLAHA).click()
    await expect(pas).toBeVisible()
    await expect(vazba(r)).toHaveValue('podlaha_laminat')
    await spat(page, PODLAHA).click()
    await expect(pas).toHaveCount(0)
    await expect(r.locator('input[data-c="0"]')).toHaveValue(r0(pred.polozky[id]!.mnozstvo))
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(eur(pred.predaj.zaokruhlene)))
  })

  test('Podlaha: odstránenie položky – focus na ďalší riadok, oznámenie, Späť na pôvodné miesto, posledná → Pridať položku', async ({ page }) => {
    await otvorModul(page, zakazkaId, PODLAHA)
    const rozpocet = await rozpocetZakazky(zakazkaId)
    const bez = poOperaciach(rozpocet, (x) => odstranPolozku(x, PODLAHA, idPolozky(x, PODLAHA, PODLOZKA)))
    const pred = vypocitajZakazku(rozpocet).moduly[PODLAHA]!
    const riadky = konfigurator(page, PODLAHA).locator('[data-row]')
    await expect(riadky).toHaveCount(4)

    const r = await otvorDetail(page, PODLOZKA)
    await detail(r).getByRole('button', { name: 'Odstrániť položku' }).click()
    await expect(riadky).toHaveCount(3)
    await expect(r).toHaveCount(0)
    await expect.poll(() => fokusRiadku(page)).toBe(`${SOKEL}|BUTTON|Detail položky ${SOKEL}`)
    await expect(page.locator('[data-rz="oznamenie"]')).toHaveText(`Položka „${PODLOZKA}“ je odstránená.`)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(eur(bez.vysledok.moduly[PODLAHA]!.predaj.zaokruhlene)))
    await expect(sekcia(page, 'Materiál')).toContainText(/3\spoložky/)

    await spat(page, PODLAHA).click()
    await expect(riadky).toHaveCount(4)
    await expect(riadky.nth(1)).toContainText(PODLOZKA)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne(eur(pred.predaj.zaokruhlene)))
    await expect(spat(page, PODLAHA)).toBeDisabled()

    // posledná položka sekcie → focus na „Pridať položku“; uloží sa
    const posledna = await otvorDetail(page, PRECHOD)
    await detail(posledna).getByRole('button', { name: 'Odstrániť položku' }).click()
    await expect(riadky).toHaveCount(3)
    await expect(sekcia(page, 'Materiál').getByRole('button', { name: 'Pridať položku' })).toBeFocused()
    await ulozene(page)
    await page.reload()
    await pockajNaHydrataciu(page)
    await pripraveny(page, PODLAHA)
    await expect(riadky).toHaveCount(3)
    await expect(riadok(page, PRECHOD)).toHaveCount(0)
  })
})

/** Množstvo v bunke mriežky tak, ako ho formátuje riadok (MJ položky nie je pre počet desatinných miest podstatná). */
function r0(q: string | null): string {
  return q === null ? '' : fq(q, 'm2')
}

test.describe('detail riadku pri 1440 px', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440, 'správanie nezávisí od šírky okna')

  let zakazkaId = ''
  test.afterEach(async () => {
    if (zakazkaId) await zmazTestovaciuZakazku(zakazkaId)
    zakazkaId = ''
  })

  test('Batérie a sanita: presun do inej sekcie – sekcia sa otvorí, detail ostane, Späť vráti miesto; uloží sa', async ({ page }) => {
    zakazkaId = await zalozZakazkuZoVzoru('E2E Detail presun')
    await otvorModul(page, zakazkaId, SANITA)
    const silikon = riadok(page, 'Silikón')
    const dlazba = sekcia(page, 'Dlažba / Obklad')
    const doplnky = sekcia(page, 'Doplnky')
    await expect(dlazba.getByRole('button').first()).toHaveAttribute('aria-expanded', 'true')
    await expect(doplnky.getByRole('button').first()).toHaveAttribute('aria-expanded', 'false')
    const predaj = await sucet(page, 'Predaj bez DPH').textContent()

    await otvorDetail(page, 'Silikón')
    const ciel = detail(silikon).getByRole('combobox', { name: 'Presunúť do sekcie' })
    // ostatné sekcie s číslom ako v hlavičke, bez aktuálnej
    await expect(ciel.locator('option')).toHaveText([
      'Vyberte sekciu',
      '02 Umývadlá / Batérie',
      '03 Sprchový kút / Batéria',
      '04 Vaňa / Batéria',
      '05 WC',
      '06 Radiátor / Ventilátor',
      '07 Doplnky',
    ])
    const presunut = detail(silikon).getByRole('button', { name: 'Presunúť', exact: true })
    await expect(presunut).toBeDisabled()
    await ciel.selectOption({ label: '07 Doplnky' })
    // samotný výber nič nepresúva
    await expect(dlazba.locator('[data-row]')).toHaveCount(7)
    await presunut.click()

    await expect(doplnky.getByRole('button').first()).toHaveAttribute('aria-expanded', 'true')
    await expect(doplnky.locator('[data-row]')).toHaveCount(3)
    await expect(doplnky.locator('[data-row]').last()).toContainText('Silikón')
    await expect(dlazba.locator('[data-row]')).toHaveCount(6)
    await expect(detail(doplnky.locator('[data-row]').last())).toBeVisible()
    await expect(doplnky.getByRole('combobox', { name: 'Presunúť do sekcie' })).toBeFocused()
    await expect(doplnky.getByRole('combobox', { name: 'Presunúť do sekcie' }).locator('option')).toContainText(['01 Dlažba / Obklad'])
    await expect(page.locator('[data-rz="oznamenie"]')).toHaveText('Položka „Silikón“ je presunutá do sekcie „07 Doplnky“.')
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(predaj!)

    await spat(page, SANITA).click()
    await expect(dlazba.locator('[data-row]')).toHaveCount(7)
    await expect(dlazba.locator('[data-row]').nth(4)).toContainText('Silikón')
    await expect(doplnky.locator('[data-row]')).toHaveCount(2)

    // Znova (Ctrl+Shift+Z mimo poľa) a uloženie po obnovení
    await page.keyboard.press('ControlOrMeta+Shift+z')
    await expect(doplnky.locator('[data-row]').last()).toContainText('Silikón')
    await ulozene(page)
    await page.reload()
    await pockajNaHydrataciu(page)
    await pripraveny(page, SANITA)
    await doplnky.getByRole('button').first().click()
    await expect(doplnky.locator('[data-row]').last()).toContainText('Silikón')
    await expect(sekcia(page, 'Dlažba / Obklad')).toContainText(/6\spoložiek/)
  })

  test('Stavba: návrh ceny AI na odstránenej položke nič nezhodí; Späť vráti položku aj duchový riadok', async ({ page }) => {
    zakazkaId = await zalozZakazkuZoVzoru('E2E Detail návrh AI')
    const predmet = 'Osadenie interiérových dverí'
    await otvorModul(page, zakazkaId, 'stavba-praca')
    // položky bez údajov sú bez zmeny (Stavba nemá vo vzore žiadne ďalšie údaje)
    await expect(konfigurator(page, 'stavba-praca').locator('[data-udaje]')).toHaveCount(0)
    const panel = page.getByRole('dialog', { name: 'Asistent a kontrola' })
    await page.locator('[data-rz="fab"]').click()
    await expect(panel).toBeVisible()
    const navrh = panel.locator('li[data-navrh-ceny]').filter({ has: page.locator('p', { hasText: presne(predmet) }) })
    await expect(navrh).toHaveAttribute('data-stav', 'navrh', { timeout: 20_000 })
    await page.keyboard.press('Escape')
    const r = riadok(page, predmet)
    await expect(r.locator('[data-ghost]')).toBeVisible()

    await otvorDetail(page, predmet)
    await detail(r).getByRole('button', { name: 'Odstrániť položku' }).click()
    await expect(r).toHaveCount(0)
    await expect(page.locator('[data-ghost]')).toHaveCount(0)
    await page.locator('[data-rz="fab"]').click()
    await expect(panel.getByRole('heading', { name: 'Návrhy cien pre položky bez ceny (3)' })).toBeVisible()
    await expect(navrh).toHaveCount(0)
    await page.keyboard.press('Escape')

    await spat(page, 'stavba-praca').click()
    await expect(r).toHaveCount(1)
    await expect(r.locator('[data-ghost]')).toBeVisible()
    await expect(r.locator('[data-ghost]').getByRole('button', { name: 'Prijať' })).toBeEnabled()
  })

  test('zákazka bez výmer: namiesto výberu veta s odkazom na Výmery zákazky', async ({ page }) => {
    zakazkaId = await zalozZakazkuZImportu('E2E Detail bez výmer')
    await otvorModul(page, zakazkaId, PODLAHA)
    const r = await otvorDetail(page, LAMINAT)
    await expect(vazba(r)).toHaveCount(0)
    await expect(detail(r)).toContainText('Zákazka zatiaľ nemá žiadne výmery. Pridáte ich na stránke Výmery zákazky.')
    await expect(detail(r)).toContainText('Množstvo nie je naviazané na výmeru.')
    await detail(r).getByRole('link', { name: 'Výmery zákazky' }).click()
    // odkaz nesie návrat na položku a jej jednotku: formulár novej výmery je otvorený s m², cesta späť je hore
    await expect(page).toHaveURL(/\/vymery\?z=podlaha&polozka=[^&]+&mj=m2$/)
    await expect(page.getByText('Zákazka zatiaľ nemá žiadne výmery.')).toBeVisible()
    await expect(page.locator('[data-rz="nova-vymera"]').getByLabel('Jednotka')).toHaveValue('m2')
    await expect(page.locator('[data-rz="spat-do-konfiguratora"]')).toHaveText(/Späť do konfigurátora \d{2} Podlaha/)
  })
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })
  test.skip(({ viewport }) => viewport?.width !== 1440, 'správanie nezávisí od šírky okna')

  test('Podlaha: údaje vidno v riadku aj detaile, polia nejdú meniť, väzba ani akcie nie sú', async ({ page }) => {
    await otvorStranku(page, adresaModulu(PODLAHA))
    await pripraveny(page, PODLAHA)
    await expect(page.getByRole('status').filter({ hasText: 'Máte prístup iba na čítanie' })).toBeVisible()
    const r = riadok(page, LAMINAT)
    await expect(r.locator('[data-udaje="kratke"]')).toContainText('Výrobca EGGER')
    await otvorDetail(page, LAMINAT)
    await expect(pole(r, 'Výrobca')).toHaveValue('EGGER')
    await expect(pole(r, 'Výrobca')).not.toBeEditable()
    await expect(pole(r, 'Materiál / popis')).not.toBeEditable()
    const editovatelne = await detail(r)
      .locator('input, textarea, select')
      .evaluateAll((polia) => polia.filter((el) => !(el as HTMLInputElement).readOnly && !(el as HTMLInputElement).disabled).map((el) => el.getAttribute('data-k') ?? el.tagName))
    expect(editovatelne).toEqual([])
    await expect(detail(r).getByRole('combobox')).toHaveCount(0)
    await expect(detail(r).getByRole('button', { name: /^(Odstrániť položku|Presunúť)$/ })).toHaveCount(0)
    await expect(detail(r)).toContainText('Množstvo nie je naviazané na výmeru.')
  })
})

/** Zákazka z importu Excelu – bez výmer (vzorová zákazka ich má z dizajnu, import nie). */
async function zalozZakazkuZImportu(nazov: string): Promise<string> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
  try {
    const vysledok = await importujExcel(new Uint8Array(readFileSync('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx')))
    expect(vysledok.rozpocet.vymery).toEqual([])
    return (await databaza.transaction((tx) => zalozZakazkuZImportuDb(tx, vysledok, { nazov }, null))).zakazkaId
  } finally {
    await databaza.$client.end()
  }
}
