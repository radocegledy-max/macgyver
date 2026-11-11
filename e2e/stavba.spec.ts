import { expect, test, type Locator, type Page } from '@playwright/test'
import { STAV_PRIHLASENIA } from './priprava/stav'

// Konfigurátor „1 · Stavba – práca“: súčty zo zlatých testov, výmery a väzby, mriežka a klávesnica, detail s režimami
// ceny, posuvník a história, schránka, pridanie položky, splátky, rola Len na čítanie, rozloženie 1440 / 1024 / 390.
// Vzorová zákazka = Excel (ANALYZA R1): všetky položky Stavby `inherit`, r25 naviazaná.

const sirka = (page: Page) => page.viewportSize()?.width ?? 0
const ID = (riadok: number) => `stavba-praca-r${riadok}`
/** „8 893,58 €“ s ľubovoľnou (aj pevnou) medzerou */
const suma = (text: string) => new RegExp(`^${text.replace(/ /g, '\\s')}$`)

const chyby: string[] = []
test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('console', (sprava) => {
    if (sprava.type() === 'error') chyby.push(sprava.text())
  })
  page.on('pageerror', (chyba) => chyby.push(chyba.message))
  // porušenia CSP (napr. `new Function` v Zod) – prehliadač ich hlási udalosťou aj keď výnimku niekto zachytí
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(`CSP: ${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`)
    })
  })
})
test.afterEach(() => {
  expect(chyby, 'chyby a porušenia CSP v konzole prehliadača').toEqual([])
})

async function otvor(page: Page) {
  await page.goto('/modul/stavba-praca')
  // hydratácia: obsah Stavby je pripravený na klikanie
  await expect(page.locator('[data-rz="stavba"][data-pripravene]')).toBeVisible()
}

const stavba = (page: Page) => page.locator('[data-rz="stavba"]')
/** Viditeľné pole s kľúčom `data-k` (bunka mriežky alebo pole detailu). */
const pole = (page: Page, kluc: string) => page.locator(`[data-rz="ovl"] [data-k="${kluc}"]:visible`)
const riadok = (page: Page, r: number) => page.locator(`[data-row="${ID(r)}"]`)
/** Hodnota v hlavičke modulu podľa popisu (Predaj bez DPH, Náklad, Zisk, S DPH 23 %, …). */
const sucet = (page: Page, popis: string) =>
  page.locator('[data-rz="ovl"] dl > div').filter({ has: page.locator('dt', { hasText: new RegExp(`^${popis}$`) }) }).locator('dd')
const sekcia = (page: Page, nazov: string) => page.getByRole('region', { name: nazov, exact: true })

async function otvorSekciu(page: Page, nazov: string) {
  const tlacidlo = sekcia(page, nazov).getByRole('button').first()
  if ((await tlacidlo.getAttribute('aria-expanded')) !== 'true') await tlacidlo.click()
  await expect(tlacidlo).toHaveAttribute('aria-expanded', 'true')
}

async function zapis(bunka: Locator, text: string) {
  await bunka.click()
  await bunka.fill(text)
  await bunka.press('Tab')
}

async function aktivnyKluc(page: Page): Promise<string | null> {
  return page.evaluate(() => document.activeElement?.getAttribute('data-k') ?? null)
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
    await expect(page.getByRole('button', { name: /4\spoložky bez ceny/ })).toBeVisible()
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
    for (const r of [10, 25, 26, 27, 70]) await expect(pole(page, `q:${ID(r)}`)).toHaveValue('80,00')
    await expect(pole(page, `q:${ID(72)}`)).toHaveValue('102,80')
    await expect(page.locator('li').filter({ hasText: /^Maľba biela/ })).toContainText(/102,80/)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(suma('9 134,05 €'))
    await expect(sucet(page, 'Náklad')).toHaveText(suma('7 611,70 €'))
    await expect(sucet(page, 'Zisk')).toHaveText(suma('1 522,34 €'))
    await expect(sucet(page, 'S DPH 23 %')).toHaveText(suma('11 234,88 €'))
    if (sirka(page) >= 1360) {
      await expect(page.locator('header dl dd')).toHaveText([/66\s371,67\s€/, /81\s637,15\s€/, /10\s699,28\s€/])
    }
  })

  test('úprava množstva preruší väzbu, „vrátiť väzbu“ ju obnoví', async ({ page }) => {
    await otvor(page)
    await zapis(pole(page, `q:${ID(26)}`), '70')
    await expect(riadok(page, 26)).toContainText('ručne prepísané')
    await expect(page.locator('li').filter({ hasText: /^Plocha stien/ })).toContainText(/4\spoložky · 1\sprepísaná/)
    await riadok(page, 26).getByRole('button', { name: 'vrátiť väzbu ↔ Plocha stien' }).click()
    await expect(riadok(page, 26)).toContainText('↔ Plocha stien')
    await expect(riadok(page, 26)).not.toContainText('ručne prepísané')
    await expect(pole(page, `q:${ID(26)}`)).toHaveValue('72,80')
  })

  test('čip výmery zvýrazní naviazané riadky (aj cez odvodenú výmeru)', async ({ page }) => {
    await otvor(page)
    await page.locator('li').filter({ hasText: /^Dlažba 60 × 60/ }).hover()
    // Nivelizácia (r29) je naviazaná na Podlahy spolu = Laminát + Dlažba
    await expect(riadok(page, 29)).toHaveClass(/bg-\(--g-soft\)/)
    await expect(riadok(page, 27)).not.toHaveClass(/bg-\(--g-soft\)/)
  })
})

test.describe('mriežka a detail', () => {
  test('nákupná cena pri položke bez ceny zníži počet „bez ceny“ (Doplniť cenu, ďalšia bez ceny)', async ({ page }) => {
    await otvor(page)
    await page.getByRole('button', { name: /4\spoložky bez ceny/ }).click()
    expect(await aktivnyKluc(page)).toBe(`c:${ID(28)}`)
    await page.keyboard.type('50')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: /3\spoložky bez ceny/ })).toBeVisible()
    await expect(sekcia(page, 'Práce murárske')).not.toContainText('bez ceny')
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(suma('9 013,58 €'))
    // „Doplniť cenu“ pri ďalšej
    await riadok(page, 39).getByRole('button', { name: 'Doplniť cenu' }).click()
    expect(await aktivnyKluc(page)).toBe(`c:${ID(39)}`)
  })

  test('pevná cena a cenník − rabat v detaile', async ({ page }) => {
    await otvor(page)
    await riadok(page, 19).getByRole('button', { name: 'Detail položky Murovanie do hrúbky 100 mm' }).click()
    const detail = riadok(page, 19).locator('[data-detail]')
    await expect(detail).toContainText('Množstvo nie je naviazané na výmeru.')
    await detail.getByRole('button', { name: 'Pevná predajná' }).click()
    await expect(riadok(page, 19)).toContainText('pevná predajná cena')
    await zapis(pole(page, `fp:${ID(19)}`), '20')
    await expect(riadok(page, 19).locator('p.text-right')).toHaveText(/160,00\s€/)
    await expect(pole(page, `x2:${ID(19)}`)).toHaveValue('29,03')
    await detail.getByRole('button', { name: 'Cenník − rabat' }).click()
    await expect(riadok(page, 19)).toContainText(/cenník − rabat 22,5\s%/)
    await zapis(pole(page, `rb:${ID(19)}`), '10')
    await expect(riadok(page, 19)).toContainText(/cenník − rabat 10,0\s%/)
    await expect(pole(page, `x3:${ID(19)}`)).toHaveValue('18,00')
    await expect(detail).toContainText(/Zisk na položke\s*16,00\s€/)
    await detail.getByRole('button', { name: 'Nákup + prirážka' }).click()
    await expect(pole(page, `om:${ID(19)}`)).toHaveValue('20')
    await expect(riadok(page, 19)).not.toContainText('cenník')
    // Esc zavrie detail
    await page.locator('body').click({ position: { x: 2, y: 300 } })
    await page.keyboard.press('Escape')
    await expect(detail).toHaveCount(0)
  })

  test('Enter, šípky, Esc a F2 v mriežke', async ({ page }) => {
    await otvor(page)
    await pole(page, `q:${ID(18)}`).click()
    await page.keyboard.type('4')
    await page.keyboard.press('Enter')
    expect(await aktivnyKluc(page)).toBe(`q:${ID(19)}`)
    await expect(pole(page, `q:${ID(18)}`)).toHaveValue('4,00')
    await page.keyboard.press('ArrowUp')
    expect(await aktivnyKluc(page)).toBe(`q:${ID(18)}`)
    await page.keyboard.press('ArrowRight')
    // pod 1 280 px je Nákup / MJ skrytý – šípka ho preskočí
    expect(await aktivnyKluc(page)).toBe(sirka(page) >= 1280 ? `c:${ID(18)}` : `s:${ID(18)}`)
    await page.keyboard.press('ArrowLeft')
    expect(await aktivnyKluc(page)).toBe(`q:${ID(18)}`)
    // Esc zahodí rozpracovanú hodnotu a opustí pole, prekrytie ostane otvorené
    await page.keyboard.type('99')
    await page.keyboard.press('Escape')
    expect(await aktivnyKluc(page)).toBeNull()
    await expect(pole(page, `q:${ID(18)}`)).toHaveValue('4,00')
    await expect(page.locator('[data-rz="ovl"]')).toBeVisible()
    // F2: kurzor na koniec, šípky ← → ostávajú v poli
    await pole(page, `q:${ID(19)}`).click()
    await page.keyboard.press('F2')
    await page.keyboard.press('ArrowLeft')
    expect(await aktivnyKluc(page)).toBe(`q:${ID(19)}`)
    await page.keyboard.press('ArrowRight')
    expect(await aktivnyKluc(page)).toBe(`q:${ID(19)}`)
    await page.keyboard.press('ArrowDown')
    expect(await aktivnyKluc(page)).toBe(`q:${ID(20)}`)
  })

  test('vloženie troch hodnôt zo schránky = jeden krok Späť', async ({ page }) => {
    await otvor(page)
    await pole(page, `q:${ID(18)}`).click()
    await pole(page, `q:${ID(18)}`).evaluate((el) => {
      const data = new DataTransfer()
      data.setData('text/plain', '5\n6,5\n7\n')
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    })
    await expect(pole(page, `q:${ID(18)}`)).toHaveValue('5,00')
    await expect(pole(page, `q:${ID(19)}`)).toHaveValue('6,50')
    await expect(pole(page, `q:${ID(20)}`)).toHaveValue('7')
    const spat = stavba(page).getByRole('button', { name: /^Späť/ })
    await expect(spat).toContainText('1')
    await spat.click()
    await expect(pole(page, `q:${ID(18)}`)).toHaveValue('2,30')
    await expect(pole(page, `q:${ID(19)}`)).toHaveValue('8,00')
    await expect(pole(page, `q:${ID(20)}`)).toHaveValue('1')
  })

  test('pridanie položky na konci sekcie', async ({ page }) => {
    await otvor(page)
    await sekcia(page, 'Práce murárske').getByRole('button', { name: 'Pridať položku' }).click()
    expect(await aktivnyKluc(page)).toMatch(/^pr:/)
    await page.keyboard.type('Hydroizolácia sprchového kúta')
    await page.keyboard.press('Enter')
    await expect(sekcia(page, 'Práce murárske')).toContainText('13 položiek')
    await expect(sekcia(page, 'Práce murárske')).toContainText(/2\sbez ceny/)
    await expect(page.locator('[data-row]').filter({ hasText: 'Hydroizolácia sprchového kúta' })).toBeVisible()
    await expect(page.getByRole('button', { name: /5\spoložiek bez ceny/ })).toBeVisible()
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
    const spat = stavba(page).getByRole('button', { name: /^Späť/ })
    await expect(spat).toContainText('1')
    await spat.click()
    await expect(pole(page, 'mk:m')).toHaveValue('20')
    await expect(spat).toBeDisabled()
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(suma('8 893,58 €'))
  })

  test('Ctrl+Z späť a Ctrl+Shift+Z znova (mimo poľa)', async ({ page }) => {
    await otvor(page)
    await zapis(pole(page, `q:${ID(18)}`), '3')
    await page.keyboard.press('Escape') // opustí pole, kam sa dostal focus Tabom
    await page.keyboard.press('ControlOrMeta+z')
    await expect(pole(page, `q:${ID(18)}`)).toHaveValue('2,30')
    await page.keyboard.press('ControlOrMeta+Shift+z')
    await expect(pole(page, `q:${ID(18)}`)).toHaveValue('3,00')
    // v poli patrí Ctrl+Z poľu (natívne späť), nie histórii
    await pole(page, `q:${ID(19)}`).click()
    await page.keyboard.press('ControlOrMeta+z')
    await expect(pole(page, `q:${ID(18)}`)).toHaveValue('3,00')
  })

  test('splátky 40 + 50 → chyba súčtu; poznámky a termín', async ({ page }) => {
    await otvor(page)
    await zapis(pole(page, 'pl:0'), '40')
    await expect(page.getByRole('alert')).toHaveText('Súčet splátok je 90 %, musí byť 100 %.')
    await expect(page.getByRole('region', { name: 'Platobné podmienky' }).locator('li').first()).toContainText(/4\s375,64\s€/)
    await zapis(pole(page, 'pl:0'), '50')
    await expect(page.getByRole('alert')).toHaveCount(0)

    const termin = page.getByRole('region', { name: 'Termín' })
    await expect(termin).toContainText('Termín bude určený vzájomnou dohodou.')
    await termin.getByRole('button', { name: 'Dátumy' }).click()
    await expect(termin.getByLabel('Začiatok')).toBeVisible()
    await termin.getByRole('button', { name: 'Dohodou' }).click()

    const poznamka = page.getByRole('textbox', { name: 'Poznámka 2' })
    await poznamka.fill('Nivelácia do hrúbky 5 mm.')
    await poznamka.press('Tab')
    await expect(poznamka).toHaveValue('Nivelácia do hrúbky 5 mm.')
  })

  test('Pre klienta skryje výmery, mriežku a karty; paleta skočí na položku', async ({ page }) => {
    await otvor(page)
    await page.getByRole('group', { name: 'Zobrazenie' }).getByRole('button', { name: 'Pre klienta' }).click()
    await expect(page.getByRole('heading', { name: 'Výmery bytu' })).toHaveCount(0)
    await expect(page.locator('[data-row]')).toHaveCount(0)
    await expect(page.locator('[data-rz="nahlad-pre-klienta"]')).toBeVisible()
    // paleta: položka zo zbalenej sekcie prepne na Interné, otvorí sekciu a zvýrazní riadok
    await page.keyboard.press('ControlOrMeta+k')
    await page.getByRole('combobox').fill('pokladka dlazby')
    await page.keyboard.press('Enter')
    await expect(sekcia(page, 'Montáž podláh').getByRole('button').first()).toHaveAttribute('aria-expanded', 'true')
    await expect(riadok(page, 50)).toBeInViewport()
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
      await expect(pole(page, `c:${ID(18)}`)).toBeVisible()
    } else if (w >= 768) {
      await expect(hlavicka).toBeVisible()
      await expect(hlavicka.getByText('Nákup / MJ')).toBeHidden()
      await expect(pole(page, `c:${ID(18)}`)).toHaveCount(0)
      await riadok(page, 18).getByRole('button', { name: /^Detail položky/ }).click()
      await expect(pole(page, `c:${ID(18)}`)).toHaveValue('15,00')
    } else {
      await expect(hlavicka).toBeHidden()
      await expect(riadok(page, 18).getByText('Množstvo (m²)')).toBeVisible()
      await expect(riadok(page, 18).getByText('Spolu', { exact: true })).toBeVisible()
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
    await expect(stavba(page).getByRole('button', { name: /^Späť/ })).toBeDisabled()
  })
})
