import { expect, test, type Locator, type Page } from '@playwright/test'
import { archivujTestovaciuZakazku, zalozZakazkuZoVzoru } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { adresaModulu, krokKonfiguratora, polozkaVKonfiguratore } from './priprava/modul'
import { STAV_PRIHLASENIA } from './priprava/stav'

// Konfigurátor „1 · Stavba – práca“: súčty zo zlatých testov, výmery a väzby, mriežka a klávesnica, detail s režimami
// ceny, posuvník a história, schránka, pridanie položky, splátky, ukladanie do DB a konflikt, rola Len na čítanie,
// rozloženie 1440 / 1024 / 390. Každý test pracuje na vlastnej kópii vzorovej zákazky (zmeny sa ukladajú do DB);
// vzorová zákazka = Excel (ANALYZA R1): všetky položky Stavby `inherit`, „Penetrovanie stien“ naviazané.

const sirka = (page: Page) => page.viewportSize()?.width ?? 0
/** „8 893,58 €“ s ľubovoľnou (aj pevnou) medzerou */
const suma = (text: string) => new RegExp(`^${text.replace(/ /g, '\\s')}$`)
const presne = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`)

const P = {
  omietka: 'Odstránenie starej omietky vo všetkých miestnostiach',
  mur50: 'Murovanie do hrúbky 50 mm',
  mur100: 'Murovanie do hrúbky 100 mm',
  dvernyOtvor: 'Úprava dverného otvoru',
  penetraciaMur: 'Penetrovanie stien murárske práce',
  sietka: 'Montáž podomietkovej sieťky steny',
  stierka: 'Stierkovanie stien - sadrová omietka',
  vzduchotechnika: 'Montáž rozvodov - vzduchotechnika',
  nivelizacia: 'Nivelizácia do hr. 3 mm',
  interierDvere: 'Osadenie interiérových dverí',
  dlazba: 'Pokládka dlažby 60 x 60cm',
  penetraciaMal: 'Penetrovanie maliarske, steny',
  biela: 'Maľovanie jednofarebne steny a stropy, DULUX GN.01.89 biela',
} as const

const chyby: string[] = []
let zakazkaId: string | null = null

test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('console', (sprava) => {
    if (sprava.type() === 'error') chyby.push(sprava.text())
  })
  page.on('pageerror', (chyba) => chyby.push(chyba.message))
  // porušenia CSP (napr. `new Function` v Zod) – prehliadač ich hlási udalosťou, aj keď výnimku niekto zachytí
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(`CSP: ${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`)
    })
  })
  zakazkaId = await zalozZakazkuZoVzoru(`E2E Stavba ${test.info().project.name} ${test.info().title}`.slice(0, 200))
})

test.afterEach(async () => {
  if (zakazkaId) await archivujTestovaciuZakazku(zakazkaId)
  zakazkaId = null
  expect(chyby, 'chyby a porušenia CSP v konzole prehliadača').toEqual([])
})

/** Aktivuje testovaciu zákazku (cookie) a otvorí Stavbu; počká na hydratáciu. */
async function otvor(page: Page) {
  await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
  await expect(page).toHaveURL(/\/$/)
  await otvorStranku(page, adresaModulu('stavba-praca'))
  await pripravena(page)
}

async function pripravena(page: Page) {
  await pockajNaHydrataciu(page)
  await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toBeVisible()
}

const stavba = (page: Page) => page.locator('[data-rz="konfigurator"]')
/** Pole s kľúčom bez id položky (`v:steny`, `mk:m`, `pl:0`). */
const pole = (page: Page, kluc: string) => page.locator(`[data-rz="ovl"] [data-k="${kluc}"]:visible`)
const riadok = (page: Page, predmet: string) =>
  page.locator('[data-row]').filter({ has: page.locator('p', { hasText: presne(predmet) }) })
/** Bunka mriežky riadku: 0 množstvo, 1 nákup / MJ, 2 predaj / MJ. */
const bunka = (page: Page, predmet: string, stlpec: 0 | 1 | 2) => riadok(page, predmet).locator(`input[data-c="${stlpec}"]`)
/** Pole detailu riadku podľa typu kľúča (`fp`, `rb`, `x2`, `om`, `c` …). */
const poleDetailu = (page: Page, predmet: string, typ: string) => riadok(page, predmet).locator(`[data-detail] [data-k^="${typ}:"]`)
/** Hodnota v hlavičke modulu podľa popisu (Predaj bez DPH, Náklad, Zisk, S DPH 23 %, …). */
const sucet = (page: Page, popis: string) =>
  page.locator('[data-rz="ovl"] dl > div').filter({ has: page.locator('dt', { hasText: presne(popis) }) }).locator('dd')
const sekcia = (page: Page, nazov: string) => page.getByRole('region', { name: nazov, exact: true })
/** Tlačidlo „N položiek bez ceny ↓“ v hlavičke modulu. */
const bezCeny = (page: Page, text: string) => page.locator('[data-rz="ovl"]').getByRole('button', { name: new RegExp(`^${text.replace(' ', '\\s')}`) })
const spat = (page: Page) => stavba(page).getByRole('button', { name: /^Späť/ })
const ulozene = (page: Page) => expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene')

async function otvorSekciu(page: Page, nazov: string) {
  const tlacidlo = sekcia(page, nazov).getByRole('button').first()
  if ((await tlacidlo.getAttribute('aria-expanded')) !== 'true') await tlacidlo.click()
  await expect(tlacidlo).toHaveAttribute('aria-expanded', 'true')
}

async function zapis(pole: Locator, text: string) {
  await pole.click()
  await pole.fill(text)
  await pole.press('Tab')
}

/** Kde je focus: „predmet riadku|stĺpec“ (bunka mriežky), „predmet|typ kľúča“ (pole detailu) alebo kľúč poľa. */
async function focus(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    const kluc = el?.getAttribute('data-k')
    if (!el || !kluc) return null
    const predmet = el.closest('[data-row]')?.querySelector('p')?.textContent
    if (!predmet) return kluc
    return `${predmet}|${el.dataset.c ?? kluc.slice(0, kluc.indexOf(':'))}`
  })
}

test.describe('súčty a výmery', () => {
  test('súčty Stavby zo zlatých testov a splátky 5 469,55 € + 5 469,56 €', async ({ page }) => {
    await otvor(page)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(suma('8 893,58 €'))
    await expect(sucet(page, 'Náklad')).toHaveText(suma('7 411,32 €'))
    await expect(sucet(page, 'Zisk')).toHaveText(suma('1 482,26 €'))
    await expect(sucet(page, 'S DPH 23 %')).toHaveText(suma('10 939,11 €'))
    await expect(sucet(page, 'Prirážka')).toHaveText(suma('20,0 %'))
    await expect(sucet(page, 'Marža')).toHaveText(suma('16,7 %'))
    const platby = page.getByRole('region', { name: 'Platobné podmienky' })
    await expect(platby.locator('li')).toHaveText([/5\s469,55\s€/, /5\s469,56\s€/])
    await expect(bezCeny(page, '4 položky bez ceny')).toBeVisible()
    // predvolene otvorené sekcie s upozornením
    await expect(sekcia(page, 'Práce murárske').getByRole('button').first()).toHaveAttribute('aria-expanded', 'true')
    await expect(sekcia(page, 'Montáž dverí').getByRole('button').first()).toHaveAttribute('aria-expanded', 'true')
    await expect(sekcia(page, 'Práce búracie').getByRole('button').first()).toHaveAttribute('aria-expanded', 'false')
  })

  test('zmena výmery „Plocha stien“ na 80 prepočíta 5 riadkov, bielu maľbu a súčty (aj v lište)', async ({ page }) => {
    await otvor(page)
    await otvorSekciu(page, 'Práce búracie')
    await otvorSekciu(page, 'Práce maliarske')
    await zapis(pole(page, 'v:steny'), '80')
    for (const p of [P.omietka, P.penetraciaMur, P.sietka, P.stierka, P.penetraciaMal]) await expect(bunka(page, p, 0)).toHaveValue('80,00')
    await expect(bunka(page, P.biela, 0)).toHaveValue('102,80')
    await expect(page.locator('li').filter({ hasText: /^Maľba biela/ })).toContainText(/102,80/)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(suma('9 134,05 €'))
    await expect(sucet(page, 'Náklad')).toHaveText(suma('7 611,70 €'))
    await expect(sucet(page, 'Zisk')).toHaveText(suma('1 522,34 €'))
    await expect(sucet(page, 'S DPH 23 %')).toHaveText(suma('11 234,88 €'))
    if (sirka(page) >= 1360) {
      await expect(page.locator('header').first().locator('dl dd')).toHaveText([/66\s371,67\s€/, /81\s637,15\s€/, /10\s699,28\s€/])
    }
    // uložené do DB: po obnovení stránky ostáva
    await ulozene(page)
    await page.reload()
    await pripravena(page)
    await expect(pole(page, 'v:steny')).toHaveValue('80,00')
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(suma('9 134,05 €'))
  })

  test('úprava množstva preruší väzbu, „vrátiť väzbu“ ju obnoví', async ({ page }) => {
    await otvor(page)
    await zapis(bunka(page, P.sietka, 0), '70')
    await expect(riadok(page, P.sietka)).toContainText('ručne prepísané')
    await expect(page.locator('li').filter({ hasText: /^Plocha stien/ })).toContainText(/4\spoložky · 1\sprepísaná/)
    await riadok(page, P.sietka).getByRole('button', { name: 'vrátiť väzbu ↔ Plocha stien' }).click()
    await expect(riadok(page, P.sietka)).toContainText('↔ Plocha stien')
    await expect(riadok(page, P.sietka)).not.toContainText('ručne prepísané')
    await expect(bunka(page, P.sietka, 0)).toHaveValue('72,80')
  })

  test('čip výmery zvýrazní naviazané riadky (aj cez odvodenú výmeru)', async ({ page }) => {
    await otvor(page)
    await page.locator('li').filter({ hasText: /^Dlažba 60 × 60/ }).hover()
    // Nivelizácia je naviazaná na Podlahy spolu = Laminát + Dlažba
    await expect(riadok(page, P.nivelizacia)).toHaveClass(/bg-\(--g-soft\)/)
    await expect(riadok(page, P.stierka)).not.toHaveClass(/bg-\(--g-soft\)/)
  })
})

test.describe('mriežka a detail', () => {
  test('nákupná cena pri položke bez ceny zníži počet „bez ceny“ (ďalšia bez ceny, Doplniť cenu)', async ({ page }) => {
    await otvor(page)
    await bezCeny(page, '4 položky bez ceny').click()
    // od 1 280 px bunka Nákup / MJ v mriežke, pod ním pole v detaile riadku
    expect(await focus(page)).toBe(sirka(page) >= 1280 ? `${P.vzduchotechnika}|1` : `${P.vzduchotechnika}|c`)
    await page.keyboard.type('50')
    await page.keyboard.press('Enter')
    await expect(bezCeny(page, '3 položky bez ceny')).toBeVisible()
    await expect(sekcia(page, 'Práce murárske')).not.toContainText('bez ceny')
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(suma('9 013,58 €'))
    await riadok(page, P.interierDvere).getByRole('button', { name: 'Doplniť cenu' }).click()
    expect(await focus(page)).toMatch(new RegExp(`^${P.interierDvere}\\|(1|c)$`))
  })

  test('pevná cena a cenník − rabat v detaile', async ({ page }) => {
    await otvor(page)
    const r = riadok(page, P.mur100)
    await r.getByRole('button', { name: `Detail položky ${P.mur100}` }).click()
    const detail = r.locator('[data-detail]')
    await expect(detail).toContainText('Množstvo nie je naviazané na výmeru.')
    await detail.getByRole('button', { name: 'Pevná predajná' }).click()
    await expect(r).toContainText('pevná predajná cena')
    await zapis(poleDetailu(page, P.mur100, 'fp'), '20')
    await expect(r.locator('p.text-right').first()).toHaveText(/160,00\s€/)
    await expect(poleDetailu(page, P.mur100, 'x2')).toHaveValue('29,03')
    await detail.getByRole('button', { name: 'Cenník − rabat' }).click()
    await expect(r).toContainText(/cenník − rabat 22,5\s%/)
    await zapis(poleDetailu(page, P.mur100, 'rb'), '10')
    await expect(r).toContainText(/cenník − rabat 10,0\s%/)
    await expect(poleDetailu(page, P.mur100, 'x3')).toHaveValue('18,00')
    await expect(detail).toContainText(/Zisk na položke\s*16,00\s€/)
    await detail.getByRole('button', { name: 'Nákup + prirážka' }).click()
    await expect(poleDetailu(page, P.mur100, 'om')).toHaveValue('20')
    await expect(r).not.toContainText('cenník')
    // Esc (mimo poľa) zavrie detail
    await page.getByRole('heading', { name: 'Výmery bytu' }).click()
    await page.keyboard.press('Escape')
    await expect(detail).toHaveCount(0)
  })

  test('Enter, šípky, Esc a F2 v mriežke', async ({ page }) => {
    await otvor(page)
    await bunka(page, P.mur50, 0).click()
    await page.keyboard.type('4')
    await page.keyboard.press('Enter')
    expect(await focus(page)).toBe(`${P.mur100}|0`)
    await expect(bunka(page, P.mur50, 0)).toHaveValue('4,00')
    await page.keyboard.press('ArrowUp')
    expect(await focus(page)).toBe(`${P.mur50}|0`)
    await page.keyboard.press('ArrowRight')
    // pod 1 280 px je Nákup / MJ skrytý – šípka ho preskočí
    expect(await focus(page)).toBe(sirka(page) >= 1280 ? `${P.mur50}|1` : `${P.mur50}|2`)
    await page.keyboard.press('ArrowLeft')
    expect(await focus(page)).toBe(`${P.mur50}|0`)
    // Esc zahodí rozpracovanú hodnotu a opustí pole, prekrytie ostane otvorené
    await page.keyboard.type('99')
    await page.keyboard.press('Escape')
    expect(await focus(page)).toBeNull()
    await expect(bunka(page, P.mur50, 0)).toHaveValue('4,00')
    await expect(page.locator('[data-rz="ovl"]')).toBeVisible()
    // F2: kurzor na koniec, šípky ← → ostávajú v poli, ↓ ide o riadok
    await bunka(page, P.mur100, 0).click()
    await page.keyboard.press('F2')
    await page.keyboard.press('ArrowLeft')
    expect(await focus(page)).toBe(`${P.mur100}|0`)
    await page.keyboard.press('ArrowRight')
    expect(await focus(page)).toBe(`${P.mur100}|0`)
    await page.keyboard.press('ArrowDown')
    expect(await focus(page)).toBe(`${P.dvernyOtvor}|0`)
  })

  test('vloženie troch hodnôt zo schránky = jeden krok Späť', async ({ page }) => {
    await otvor(page)
    await bunka(page, P.mur50, 0).click()
    await bunka(page, P.mur50, 0).evaluate((el) => {
      const data = new DataTransfer()
      data.setData('text/plain', '5\n6,5\n7\n')
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    })
    await expect(bunka(page, P.mur50, 0)).toHaveValue('5,00')
    await expect(bunka(page, P.mur100, 0)).toHaveValue('6,50')
    await expect(bunka(page, P.dvernyOtvor, 0)).toHaveValue('7')
    await expect(spat(page)).toContainText('1')
    await spat(page).click()
    await expect(bunka(page, P.mur50, 0)).toHaveValue('2,30')
    await expect(bunka(page, P.mur100, 0)).toHaveValue('8,00')
    await expect(bunka(page, P.dvernyOtvor, 0)).toHaveValue('1')
  })

  test('pridanie položky na konci sekcie (uloží sa)', async ({ page }) => {
    await otvor(page)
    await sekcia(page, 'Práce murárske').getByRole('button', { name: 'Pridať položku' }).click()
    expect(await focus(page)).toBe('Nová položka|pr')
    await page.keyboard.type('Hydroizolácia sprchového kúta')
    await page.keyboard.press('Enter')
    await expect(sekcia(page, 'Práce murárske')).toContainText('13 položiek')
    await expect(sekcia(page, 'Práce murárske')).toContainText(/2\sbez ceny/)
    await expect(riadok(page, 'Hydroizolácia sprchového kúta')).toBeVisible()
    // nová položka nemá ani množstvo – stav modulu z enginu má prednosť „chýbajú množstvá“
    await expect(page.locator('[data-rz="ovl"] header')).toContainText('chýbajú množstvá')
    await ulozene(page)
    await page.reload()
    await pripravena(page)
    await expect(riadok(page, 'Hydroizolácia sprchového kúta')).toBeVisible()
  })
})

test.describe('prirážka, história, spodné karty', () => {
  test('posuvník prirážky: celé ťahanie = jeden krok Späť', async ({ page }) => {
    await otvor(page)
    const posuvnik = page.getByRole('slider', { name: 'Prirážka modulu' })
    await posuvnik.focus()
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
    await expect(pole(page, 'mk:m')).toHaveValue('22')
    await expect(sucet(page, 'Prirážka')).toHaveText(suma('22,0 %'))
    await expect(spat(page)).toContainText('1')
    await spat(page).click()
    await expect(pole(page, 'mk:m')).toHaveValue('20')
    await expect(spat(page)).toBeDisabled()
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(suma('8 893,58 €'))
  })

  test('Ctrl+Z späť a Ctrl+Shift+Z znova (mimo poľa)', async ({ page }) => {
    await otvor(page)
    await zapis(bunka(page, P.mur50, 0), '3')
    await page.keyboard.press('Escape') // opustí pole, kam sa dostal focus Tabom
    await page.keyboard.press('ControlOrMeta+z')
    await expect(bunka(page, P.mur50, 0)).toHaveValue('2,30')
    await page.keyboard.press('ControlOrMeta+Shift+z')
    await expect(bunka(page, P.mur50, 0)).toHaveValue('3,00')
    // v poli patrí Ctrl+Z poľu (natívne späť), nie histórii
    await bunka(page, P.mur100, 0).click()
    await page.keyboard.press('ControlOrMeta+z')
    await expect(bunka(page, P.mur50, 0)).toHaveValue('3,00')
  })

  test('splátky 40 + 50 → chyba súčtu; termín a poznámky', async ({ page }) => {
    await otvor(page)
    await zapis(pole(page, 'pl:0'), '40')
    const platby = page.getByRole('region', { name: 'Platobné podmienky' })
    await expect(platby.getByRole('alert')).toHaveText('Súčet splátok je 90 %, musí byť 100 %.')
    await expect(platby.locator('li').first()).toContainText(/4\s375,64\s€/)
    await zapis(pole(page, 'pl:0'), '50')
    await expect(platby.getByRole('alert')).toHaveCount(0)

    const termin = page.getByRole('region', { name: 'Termín' })
    await expect(termin).toContainText('Termín bude určený vzájomnou dohodou.')
    await termin.getByRole('button', { name: 'Dátumy' }).click()
    // dátum D. M. RRRR bez ohľadu na jazyk prehliadača; po opustení poľa v slovenskom tvare, Späť ho vráti
    const zaciatok = termin.getByLabel('Začiatok', { exact: true })
    const ukoncenie = termin.getByLabel('Ukončenie', { exact: true })
    await expect(zaciatok).toBeVisible()
    await expect(zaciatok).toHaveAttribute('placeholder', 'D. M. RRRR')
    await zaciatok.fill('1.3.2027')
    await zaciatok.press('Tab')
    await expect(zaciatok).toHaveValue('1. 3. 2027')
    await expect(termin.getByRole('button', { name: 'Vybrať začiatok v kalendári' })).toBeFocused()
    await ukoncenie.fill('28. 2. 2027')
    await ukoncenie.press('Enter')
    await expect(ukoncenie).toHaveAttribute('aria-invalid', 'true')
    await expect(ukoncenie).toHaveAccessibleDescription('Dátum musí byť 1. 3. 2027 alebo neskôr.')
    await ukoncenie.fill('2027-04-30')
    await ukoncenie.press('Tab')
    await expect(ukoncenie).toHaveValue('30. 4. 2027')
    await expect(ukoncenie).not.toHaveAttribute('aria-invalid', 'true')
    await page.keyboard.press('ControlOrMeta+z')
    await expect(ukoncenie).toHaveValue('')
    await expect(zaciatok).toHaveValue('1. 3. 2027')
    await termin.getByRole('button', { name: 'Dohodou' }).click()

    const poznamka = page.getByRole('textbox', { name: 'Poznámka 2' })
    await poznamka.fill('Nivelácia do hrúbky 5 mm.')
    await poznamka.press('Tab')
    await expect(poznamka).toHaveValue('Nivelácia do hrúbky 5 mm.')
  })

  test('poznámky a splátky: pridať, odobrať, udalosť splátky, súčet 100 %, Späť (uloží sa)', async ({ page }) => {
    await otvor(page)
    const platby = page.getByRole('region', { name: 'Platobné podmienky' })
    const udalost = platby.getByRole('textbox', { name: 'Kedy sa platí 2. splátka' })
    await expect(platby.locator('li')).toHaveCount(2)
    const povodnaUdalost = await udalost.inputValue()
    // odobratie 2. splátky → súčet 50 %, focus na „Pridať splátku“
    await platby.getByRole('button', { name: 'Odstrániť 2. splátku' }).click()
    await expect(platby.locator('li')).toHaveCount(1)
    await expect(platby.getByRole('alert')).toHaveText('Súčet splátok je 50 %, musí byť 100 %.')
    await expect(platby.getByRole('button', { name: 'Pridať splátku' })).toBeFocused()
    // nová splátka dostane zvyšok do 100 %, focus do jej podielu
    await platby.getByRole('button', { name: 'Pridať splátku' }).click()
    await expect(pole(page, 'pl:1')).toHaveValue('50')
    await expect(pole(page, 'pl:1')).toBeFocused()
    await expect(platby.getByRole('alert')).toHaveCount(0)
    await expect(platby.locator('li').nth(1)).toContainText(/5\s469,56\s€/)
    await expect(udalost).toHaveValue('')
    await zapis(udalost, 'po odovzdaní diela')
    await expect(udalost).toHaveValue('po odovzdaní diela')

    // poznámky: pridať (focus do novej), odobrať prvú
    const poznamky = page.getByRole('region', { name: 'Poznámky' })
    const druha = await poznamky.getByRole('textbox', { name: 'Poznámka 2' }).inputValue()
    await poznamky.getByRole('button', { name: 'Pridať poznámku' }).click()
    const nova = poznamky.getByRole('textbox', { name: 'Poznámka 3' })
    await expect(nova).toBeFocused()
    await page.keyboard.type('Cena nezahŕňa odvoz sute.')
    await page.keyboard.press('Tab')
    await poznamky.getByRole('button', { name: 'Odstrániť poznámku 1' }).click()
    await expect(poznamky.getByRole('textbox')).toHaveCount(2)
    await expect(poznamky.getByRole('textbox', { name: 'Poznámka 1' })).toHaveValue(druha)
    await expect(poznamky.getByRole('textbox', { name: 'Poznámka 2' })).toHaveValue('Cena nezahŕňa odvoz sute.')

    // Späť: odobratie poznámky, potom text novej poznámky, nová poznámka …
    await spat(page).click()
    await expect(poznamky.getByRole('textbox')).toHaveCount(3)
    await expect(poznamky.getByRole('textbox', { name: 'Poznámka 2' })).toHaveValue(druha)
    await spat(page).click()
    await spat(page).click()
    await expect(poznamky.getByRole('textbox')).toHaveCount(2)
    // … udalosť splátky, pridaná splátka, odobratá splátka sa vráti aj s udalosťou
    await spat(page).click()
    await expect(udalost).toHaveValue('')
    await spat(page).click()
    await expect(platby.locator('li')).toHaveCount(1)
    await expect(platby.getByRole('alert')).toHaveText('Súčet splátok je 50 %, musí byť 100 %.')
    await spat(page).click()
    await expect(platby.locator('li')).toHaveCount(2)
    await expect(udalost).toHaveValue(povodnaUdalost)
    await expect(platby.getByRole('alert')).toHaveCount(0)
    await expect(spat(page)).toBeDisabled()

    // uloží sa: nová splátka a poznámka prežijú obnovenie stránky
    await zapis(pole(page, 'pl:1'), '30')
    await platby.getByRole('button', { name: 'Pridať splátku' }).click()
    await expect(pole(page, 'pl:2')).toHaveValue('20')
    await zapis(platby.getByRole('textbox', { name: 'Kedy sa platí 3. splátka' }), 'po kolaudácii')
    await poznamky.getByRole('button', { name: 'Pridať poznámku' }).click()
    await page.keyboard.type('Termín podľa dodania okien.')
    await page.keyboard.press('Tab')
    await ulozene(page)
    await page.reload()
    await pripravena(page)
    await expect(platby.locator('li')).toHaveCount(3)
    await expect(platby.getByRole('textbox', { name: 'Kedy sa platí 3. splátka' })).toHaveValue('po kolaudácii')
    await expect(platby.getByRole('alert')).toHaveCount(0)
    await expect(poznamky.getByRole('textbox', { name: 'Poznámka 3' })).toHaveValue('Termín podľa dodania okien.')
  })

  test('Pre klienta skryje výmery, mriežku a karty; paleta skočí na položku', async ({ page }) => {
    await otvor(page)
    await page.getByRole('group', { name: 'Zobrazenie' }).getByRole('button', { name: 'Pre klienta' }).click()
    await expect(page.getByRole('heading', { name: 'Výmery bytu' })).toHaveCount(0)
    await expect(page.locator('[data-row]')).toHaveCount(0)
    const nahlad = page.locator('[data-rz="nahlad-pre-klienta"]')
    await expect(nahlad).toBeVisible()
    // náhľad zostavuje server: predajné sumy áno, nákup, zisk ani prirážka nie
    await expect(nahlad).toContainText('8 893,58 €')
    await expect(nahlad).toContainText('10 939,11 €')
    await expect(nahlad).not.toContainText('7 411,32')
    await expect(nahlad).not.toContainText('1 482,26')
    await expect(nahlad).not.toContainText(/prirážka|nákup|zisk/i)
    // paleta: položka zo zbalenej sekcie prepne na Interné, otvorí sekciu a zvýrazní riadok
    await page.keyboard.press('ControlOrMeta+k')
    await page.getByRole('combobox').fill('pokladka dlazby')
    await page.keyboard.press('Enter')
    await expect(sekcia(page, 'Montáž podláh').getByRole('button').first()).toHaveAttribute('aria-expanded', 'true')
    await expect(riadok(page, P.dlazba)).toBeInViewport()
  })
})

test.describe('ukladanie', () => {
  test('súbežná úprava: druhá karta uvidí, kto a kedy riadok zmenil', async ({ page, context }) => {
    await otvor(page)
    const druha = await context.newPage()
    await otvorStranku(druha, adresaModulu('stavba-praca'))
    await pripravena(druha)
    await zapis(bunka(page, P.mur50, 0), '3')
    await ulozene(page)
    // druhá karta ešte vidí pôvodnú verziu riadku
    await zapis(bunka(druha, P.mur50, 0), '4')
    const hlaska = druha.locator('[data-rz="ukladanie"]')
    await expect(hlaska).toContainText(`Položku „${P.mur50}“ medzitým zmenil používateľ E2E Rozpočtár`)
    // obchod prevzal stav servera
    await expect(bunka(druha, P.mur50, 0)).toHaveValue('3,00')
    await hlaska.getByRole('button', { name: 'Zavrieť' }).click()
    await expect(hlaska).not.toContainText('medzitým')
    await druha.close()
  })
})

test.describe('rozcestník, Zhrnutie a Ponuka', () => {
  test('zmeny zo Stavby sa prejavia v Zhrnutí a v kontrole Ponuky; rozcestník ostáva bez súm', async ({ page }) => {
    await otvor(page)
    await zapis(pole(page, 'v:steny'), '80')
    await bezCeny(page, '4 položky bez ceny').click()
    await page.keyboard.type('50')
    await page.keyboard.press('Enter')
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(suma('9 254,05 €'))
    await page.getByRole('button', { name: /^Rozcestník/ }).click()
    await expect(page).toHaveURL(/\/$/)
    // rozcestník = výber konfigurátora: dlaždica bez sumy, iba počet položiek v ponuke
    const dlazdica = page.locator('[data-rz="hub"] [data-tile="1"]')
    await expect(dlazdica).toContainText(/51\spoložiek v ponuke/)
    await expect(dlazdica).not.toContainText('€')
    // súčty zákazky a modulu sa prejavili v Zhrnutí (z rozcestníka cez dlaždicu Zhrnutie)
    await page.locator('[data-rz="hub"] [data-tile="19"]').click()
    await expect(page).toHaveURL(/\/zhrnutie$/)
    await expect(page.locator('[data-rz="zhrnutie"] [data-stat="Spolu bez DPH"] p').nth(1)).toHaveText(suma('66 491,67 €'))
    await expect(page.locator('[data-rz="zhrnutie"] button[data-modul="1"]')).toContainText(/9\s254,05\s€/)
    // kontrola pred odoslaním na obrazovke Ponuka: o jednu položku bez ceny menej
    await ulozene(page)
    await otvorStranku(page, '/ponuka')
    await expect(page.locator('[data-rz="brzdy-ponuky"]').getByRole('listitem').filter({ hasText: 'Stavba – práca' })).toContainText(/3\spoložky bez ceny/)
  })

  test('kontrola pred odoslaním (Ponuka) otvorí Stavbu na prvej položke bez ceny', async ({ page }) => {
    await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
    await otvorStranku(page, '/ponuka')
    await page.locator('[data-rz="brzdy-ponuky"]').getByRole('button', { name: /^Doplniť – Stavba – práca/ }).click()
    await expect(page).toHaveURL(/\/modul\/stavba-praca$/)
    // skok otvorí pohľad Konfigurátor na kroku položky; Nákup / MJ je v jej Podrobnostiach
    await expect(stavba(page)).toHaveAttribute('data-pohlad', 'konfigurator')
    await expect(krokKonfiguratora(page, /^02 Práce murárske/)).toHaveAttribute('aria-current', 'step')
    await expect(polozkaVKonfiguratore(page, P.vzduchotechnika).locator('[data-detail] [data-k^="c:"]')).toBeFocused()
    await expect(polozkaVKonfiguratore(page, P.vzduchotechnika)).toBeInViewport()
  })
})

test.describe('rozloženie', () => {
  test('1440: 8 stĺpcov s Nákup / MJ · 1024: 7 stĺpcov, nákup v detaile · 390: riadky ako karty', async ({ page }) => {
    await otvor(page)
    const hlavicka = sekcia(page, 'Práce murárske').locator('[aria-hidden="true"]').filter({ hasText: 'Položka' })
    const w = sirka(page)
    if (w >= 1280) {
      await expect(hlavicka).toBeVisible()
      await expect(hlavicka.getByText('Nákup / MJ')).toBeVisible()
      await expect(bunka(page, P.mur50, 1)).toBeVisible()
    } else if (w >= 768) {
      await expect(hlavicka).toBeVisible()
      await expect(hlavicka.getByText('Nákup / MJ')).toBeHidden()
      await expect(bunka(page, P.mur50, 1)).toBeHidden()
      await riadok(page, P.mur50).getByRole('button', { name: /^Detail položky/ }).click()
      await expect(poleDetailu(page, P.mur50, 'c')).toHaveValue('15,00')
    } else {
      await expect(hlavicka).toBeHidden()
      await expect(riadok(page, P.mur50).getByText('Množstvo (m²)')).toBeVisible()
      await expect(riadok(page, P.mur50).getByText('Spolu', { exact: true })).toBeVisible()
    }
  })
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('rola Len na čítanie nemá editovateľné polia', async ({ page }) => {
    await otvor(page)
    await expect(page.getByRole('status').filter({ hasText: 'Máte prístup iba na čítanie' })).toBeVisible()
    const editovatelne = await stavba(page)
      .locator('input, textarea')
      .evaluateAll((polia) =>
        polia
          .filter((el) => !(el as HTMLInputElement).readOnly && !(el as HTMLInputElement).disabled)
          .map((el) => el.getAttribute('data-k') ?? el.getAttribute('type') ?? el.tagName),
      )
    expect(editovatelne).toEqual([])
    await expect(page.getByRole('button', { name: 'Doplniť cenu' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Pridať položku' })).toHaveCount(0)
    // spodné karty: bez pridania a odobratia poznámok a splátok, udalosť splátky je iba text
    await expect(page.getByRole('button', { name: /^(Pridať poznámku|Pridať splátku|Odstrániť poznámku \d+|Odstrániť \d+\. splátku)$/ })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Platobné podmienky' }).getByRole('textbox', { name: /Kedy sa platí/ })).toHaveCount(0)
    await expect(spat(page)).toBeDisabled()
  })
})
