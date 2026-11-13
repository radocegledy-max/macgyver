import { expect, type Locator, type Page } from '@playwright/test'
import { eur } from '../lib/kalkulacia/format.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { otvorTabulku } from './priprava/modul'
import { archivujZakazkyPodlaNazvu, rozpocetZakazky, zakazkaPodlaNazvu } from './priprava/plan'
import { STAV_PRIHLASENIA } from './priprava/stav'
import { test } from './priprava/test'

// Sprievodca nového rozpočtu (/novy): validácia pri poliach, AI plán z mocku (e2e/ai-mock.json – nikdy skutočné API),
// vypnutie konfigurátora pred použitím, založenie → rozcestník novej zákazky (moduly a výmery podľa plánu), Späť,
// plán bez AI, PDF výkres, rola Len na čítanie, rozloženie 1440 / 1024 / 390 a žiadne chyby ani porušenia CSP.
// Zákazky, ktoré test založí, majú jedinečný názov a po teste sa archivujú (ostatné testy bez cookie vidia vzor).

const sirka = (page: Page) => page.viewportSize()?.width ?? 0
const NB = '[\\s\\u00A0]'
const presne = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll(' ', NB)}$`)

const chyby: string[] = []
let nazov = ''

test.beforeEach(async ({ page }, info) => {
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
  nazov = `E2E Sprievodca ${info.project.name} ${info.title} ${Date.now()}`.slice(0, 200)
})

test.afterEach(async () => {
  await archivujZakazkyPodlaNazvu(nazov)
  expect(chyby, 'chyby a porušenia CSP v konzole prehliadača').toEqual([])
})

const pole = (page: Page, kluc: string) => page.locator(`[data-w="${kluc}"]`)
const plan = (page: Page) => page.locator('[data-rz="plan"]')
const stavPlanu = (page: Page) => page.locator('[data-rz="stav-planu"]')
const vymera = (page: Page, kod: string) => plan(page).locator(`[data-vymera="${kod}"]`)
const konfigurator = (page: Page, cislo: number, nazovModulu: string) =>
  plan(page).getByRole('checkbox', { name: new RegExp(`^${cislo}\\s*${nazovModulu.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$`) })

/** 3-izbový byt 68 m², kompletná rekonštrukcia, stredný štandard (evaluácia zo zadania). */
async function vyplnByt(page: Page, zmeny: Partial<Record<string, string>> = {}) {
  const hodnoty: Record<string, string> = {
    typ: 'byt',
    rozsah: 'kompletná rekonštrukcia',
    plocha: '68',
    vyska: '2,65',
    izby: '3',
    kupelne: '1',
    wc: '1',
    standard: 'stredný',
    rozpocet: '60 000',
    ...zmeny,
  }
  for (const [kluc, hodnota] of Object.entries(hodnoty)) if (hodnota !== undefined) await pole(page, kluc).fill(hodnota)
}

async function otvorSprievodcu(page: Page) {
  await otvorStranku(page, '/novy')
  await expect(page.getByRole('heading', { level: 1, name: 'Sprievodca s AI plánom' })).toBeVisible()
}

async function vytvorPlan(page: Page): Promise<string> {
  const odpoved = page.waitForResponse((r) => r.url().endsWith('/api/ai/sprievodca'))
  await page.getByRole('button', { name: 'Vytvoriť AI plán' }).click()
  const telo = await (await odpoved).text()
  await expect(plan(page)).toBeVisible({ timeout: 20_000 })
  return telo
}

async function zalozRozpocet(page: Page) {
  await plan(page).getByLabel('Názov zákazky').fill(nazov)
  await plan(page).getByRole('button', { name: 'Založiť rozpočet' }).click()
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 })
  await pockajNaHydrataciu(page)
  await expect(page.locator('[data-rz="hlaska-planu"]')).toContainText('Rozpočet založený podľa plánu')
}

/** Súčet zákazky bez DPH z enginu nad uloženými dátami (nie natvrdo). */
async function sumaZakazky(): Promise<string> {
  const z = await zakazkaPodlaNazvu(nazov)
  if (!z) throw new Error(`Zákazka „${nazov}“ nevznikla.`)
  return eur(vypocitajZakazku(await rozpocetZakazky(z.zakazkaId)).dph.zaklad)
}

const stlpce = async (prvky: Locator) => prvky.evaluateAll((el) => new Set(el.map((x) => Math.round(x.getBoundingClientRect().left))).size)

test.describe('jazyk prehliadača en-US', () => {
  test.use({ locale: 'en-US' })

  test('termín a PDF výkres po slovensky: D. M. RRRR s kalendárom, „Vybrať súbor“ – natívne polia prehliadača nie sú vidieť', async ({ page }) => {
    await otvorSprievodcu(page)
    expect(await page.evaluate(() => navigator.language)).toBe('en-US')
    const termin = pole(page, 'termin')
    await expect(termin).toHaveAttribute('type', 'text')
    await expect(termin).toHaveAttribute('placeholder', 'D. M. RRRR')
    await termin.fill('01.03.2027')
    await termin.press('Tab')
    await expect(termin).toHaveValue('1. 3. 2027')
    await expect(page.getByRole('button', { name: 'Vybrať dátum v kalendári' })).toBeFocused()
    await termin.fill('3/1/2027')
    await termin.press('Tab')
    await expect(termin).toHaveAccessibleDescription('Dátum zadajte v tvare D. M. RRRR, napríklad 1. 3. 2026.')
    const pdf = pole(page, 'pdf').locator('..')
    await expect(pdf).toContainText('Vybrať súbor')
    await expect(pdf).toContainText('Nie je vybraný žiadny súbor')
    await pole(page, 'pdf').setInputFiles({ name: 'vykres.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') })
    await expect(pdf).toContainText('vykres.pdf')
    // natívne polia (prehliadač ich kreslí vo svojom jazyku – mm/dd/yyyy, Choose File) sú iba skryté (≤ 1 px)
    const natívne = await page.locator('input[type="date"], input[type="file"]').evaluateAll((el) => el.map((x) => Math.max(x.getBoundingClientRect().width, x.getBoundingClientRect().height)))
    expect(natívne.length).toBe(2)
    for (const v of natívne) expect(v).toBeLessThanOrEqual(1)
    await expect(page.locator('main')).not.toContainText(/mm\/dd\/yyyy|Choose File|No file chosen/)
  })
})

test.describe('formulár', () => {
  test('návrhy hodnôt: klik vyplní typ, rozsah a štandard (dá sa prepísať), ostatné polia majú ukážky; plán z návrhov', async ({ page }) => {
    await otvorSprievodcu(page)
    const navrhy = (kluc: string) => page.locator(`[data-w="navrhy-${kluc}"]`)
    await expect(navrhy('typ')).toHaveAccessibleName('Návrhy – Typ objektu')
    await expect(navrhy('typ').getByRole('button')).toHaveText(['Byt', 'Rodinný dom', 'Nebytový priestor'])
    await expect(navrhy('rozsah').getByRole('button')).toHaveText(['Kompletná rekonštrukcia', 'Čiastočná rekonštrukcia', 'Kúpeľňa', 'Kuchyňa', 'Podlahy a maľovanie', 'Iba zariadenie'])
    await expect(navrhy('standard').getByRole('button')).toHaveText(['Základný', 'Stredný', 'Vyšší'])
    await expect(pole(page, 'plocha')).toHaveAttribute('placeholder', 'napr. 68')
    await expect(pole(page, 'poznamka')).toHaveAttribute('placeholder', /^napr\. /)

    await navrhy('typ').getByRole('button', { name: 'Rodinný dom' }).click()
    await expect(pole(page, 'typ')).toHaveValue('Rodinný dom')
    await expect(navrhy('typ').getByRole('button', { name: 'Rodinný dom' })).toHaveAttribute('aria-pressed', 'true')
    // vlastný text: žiadny návrh nie je zvolený
    await pole(page, 'typ').fill('Chata')
    await expect(navrhy('typ').locator('[aria-pressed="true"]')).toHaveCount(0)
    await navrhy('typ').getByRole('button', { name: 'Byt', exact: true }).click()
    await navrhy('rozsah').getByRole('button', { name: 'Kompletná rekonštrukcia' }).click()
    await navrhy('standard').getByRole('button', { name: 'Stredný' }).click()
    await pole(page, 'plocha').fill('68')
    await vytvorPlan(page)
    await expect(plan(page).getByLabel('Názov zákazky')).toHaveValue('Byt 68 m² – kompletná rekonštrukcia')
  })


  test('validácia pri poliach po slovensky, Enter odošle formulár a focus ide na prvé chybné pole', async ({ page }) => {
    await otvorSprievodcu(page)
    await expect(page.getByText('Plán sa zobrazí po kliknutí na „Vytvoriť AI plán“.')).toBeVisible()
    // polia podľa dizajnu (štítky), datalist s hodnotami (R35)
    for (const stitok of ['Typ objektu', 'Rozsah', 'Plocha', 'Výška', 'Izby', 'Kúpeľne', 'WC', 'Štandard', 'Rozpočet klienta', 'Termín', 'Poznámka', 'PDF výkres']) {
      await expect(page.getByLabel(stitok, { exact: false }).first()).toBeVisible()
    }
    await expect(page.locator('#rz-w-rozsah-moznosti option')).toHaveCount(6)
    await expect(page.getByText('Poznámka a PDF výkres sa posielajú AI asistentovi – neuvádzajte meno, adresu ani kontakty klienta.')).toBeVisible()

    await pole(page, 'izby').fill('tri')
    await pole(page, 'izby').press('Enter')
    await expect(page.locator('[data-rz="stav-vstupov"]')).toHaveText('Skontrolujte zvýraznené polia.')
    await expect(pole(page, 'typ')).toBeFocused()
    await expect(pole(page, 'typ')).toHaveAttribute('aria-invalid', 'true')
    await expect(pole(page, 'typ')).toHaveAccessibleDescription('Zadajte typ objektu, napríklad byt.')
    await expect(pole(page, 'plocha')).toHaveAccessibleDescription(presne('Zadajte plochu v m², napríklad 68.'))
    await expect(pole(page, 'izby')).toHaveAccessibleDescription('Počet izieb musí byť celé číslo od 0 do 50.')
    await expect(pole(page, 'vyska')).not.toHaveAttribute('aria-invalid', 'true')

    // oprava poľa hlášku zruší; zlá plocha má vlastnú hlášku
    await pole(page, 'typ').fill('byt')
    await expect(pole(page, 'typ')).not.toHaveAttribute('aria-invalid', 'true')
    await vyplnByt(page, { plocha: '-5', izby: '3' })
    await pole(page, 'plocha').press('Enter')
    await expect(pole(page, 'plocha')).toBeFocused()
    await expect(pole(page, 'plocha')).toHaveAccessibleDescription('Plocha musí byť kladné číslo, napríklad 68 alebo 68,5.')
    await expect(plan(page)).toHaveCount(0)

    // termín: neplatný dátum má hlášku pri poli a formulár sa neodošle; platný v tvare D. M. RRRR
    await pole(page, 'plocha').fill('68')
    await pole(page, 'termin').fill('31. 2. 2027')
    await pole(page, 'termin').press('Enter')
    await expect(pole(page, 'termin')).toBeFocused()
    await expect(pole(page, 'termin')).toHaveAttribute('aria-invalid', 'true')
    await expect(pole(page, 'termin')).toHaveAccessibleDescription('Termín musí byť platný dátum.')
    await expect(plan(page)).toHaveCount(0)
    await pole(page, 'termin').fill('1.6.2027')
    await pole(page, 'termin').press('Tab')
    await expect(pole(page, 'termin')).toHaveValue('1. 6. 2027')

    // PDF: iný súbor než PDF sa neodošle
    await pole(page, 'pdf').setInputFiles({ name: 'poznamky.txt', mimeType: 'text/plain', buffer: Buffer.from('nie je PDF') })
    await expect(pole(page, 'pdf')).toHaveAccessibleDescription(/^Súbor nie je PDF\./)
    let odoslane = false
    page.on('request', (r) => {
      if (r.url().endsWith('/api/ai/sprievodca')) odoslane = true
    })
    await page.getByRole('button', { name: 'Vytvoriť AI plán' }).click()
    await expect(pole(page, 'pdf')).toBeFocused()
    expect(odoslane).toBe(false)
  })
})

test.describe('AI plán (mock)', () => {
  test('plán: konfigurátory s dôvodom, odhad výmer, suma ± rozptyl, otázky; vypnutý konfigurátor; založenie → rozcestník a výmery', async ({ page }) => {
    await otvorSprievodcu(page)
    await vyplnByt(page)
    const stream = await vytvorPlan(page)
    // stream NDJSON: priebeh (stav, nástroje) a nakoniec výsledok
    const udalosti = stream
      .trim()
      .split('\n')
      .map((r) => JSON.parse(r) as { typ: string; text?: string; popis?: string })
    expect(udalosti.map((u) => u.typ)).toEqual(['stav', 'nastroj', 'nastroj', 'vysledok'])
    expect(udalosti.slice(0, 3).map((u) => u.text ?? u.popis)).toEqual(['Pripravujem plán…', 'Vyberám konfigurátory…', 'Odhadujem výmery…'])
    await expect(stavPlanu(page)).toHaveText('')

    // konfigurátory: 18 políčok, AI vypla klimatizácie a kovovýrobu, šablóna čalúnenie; dôvod pri každom
    await expect(plan(page).getByRole('checkbox')).toHaveCount(18)
    await expect(plan(page).getByRole('checkbox', { checked: true })).toHaveCount(15)
    await expect(konfigurator(page, 17, 'Klimatizácie')).not.toBeChecked()
    await expect(konfigurator(page, 17, 'Klimatizácie')).toHaveAccessibleDescription('Klimatizácia nie je v zadaní.')
    await expect(konfigurator(page, 15, 'Čalúnenie')).not.toBeChecked()
    await expect(konfigurator(page, 1, 'Stavba – práca')).toBeChecked()
    await expect(konfigurator(page, 1, 'Stavba – práca')).toHaveAccessibleDescription('Kompletná rekonštrukcia.')
    await expect(plan(page)).toContainText('Kompletná rekonštrukcia bytu: stavebné práce, inštalácie, povrchy, dvere a vybavenie podľa vzorovej zákazky')

    // odhad výmer: 7 zadaných, každá „odhad, overiť zameraním“; plocha stien 68 × 2,65 × 0,8; maľba zelená od AI
    await expect(plan(page).locator('[data-vymera]')).toHaveCount(7)
    await expect(plan(page).getByText('odhad, overiť zameraním')).toHaveCount(7)
    await expect(vymera(page, 'steny')).toContainText(/Plocha stien.*144,20\sm²/)
    await expect(vymera(page, 'dlazba')).toContainText('Dlažba 60 × 60')
    await expect(vymera(page, 'malba_zelena')).toContainText(/12,00\sm²/)
    await expect(vymera(page, 'malba_zelena')).toContainText('Jedna farebná stena v obývačke.')

    // odhad sumy s rozptylom (engine), rozpočet klienta, kroky a otázky na obhliadku
    await expect(plan(page).locator('[data-rz="odhad-sumy"]')).toHaveText(/^\d{1,3}(\s\d{3})*,\d{2}\s€\s±\s\d+(,\d)?\s%$/)
    const odhad = (await plan(page).locator('[data-rz="odhad-sumy"]').innerText()).split('±')[0]?.trim() ?? ''
    await expect(plan(page)).toContainText(/Rozpočet klienta:\s60\s000,00\s€/)
    await expect(plan(page).getByRole('heading', { name: 'Poradie krokov' })).toBeVisible()
    await expect(plan(page).locator('ol').last().locator('li')).toHaveText(['Mení sa dispozícia bytu?', 'V akom stave sú rozvody vody a elektriny?', 'Ostávajú pôvodné okná?'])
    expect(odhad).toMatch(/€$/)

    // pred použitím: vypnúť Mobiliár, zapnúť Kovovýrobu
    await konfigurator(page, 16, 'Mobiliár').uncheck()
    await konfigurator(page, 8, 'Kovovýroba').check()
    await expect(plan(page).getByLabel('Názov zákazky')).toHaveValue('Byt 68 m² – kompletná rekonštrukcia')
    await zalozRozpocet(page)

    // rozcestník novej zákazky: vypnuté moduly stlmené so „Zapnúť“ (R31), žiadne sumy; súčet z enginu nad uloženými
    // dátami ukáže Zhrnutie (dlaždica Zhrnutie a späť – rozcestník aj hláška plánu ostávajú)
    const zapnut = page.locator('[data-rz="hub"]').getByRole('button', { name: /^Zapnúť / })
    await expect(zapnut).toHaveCount(3)
    for (const m of ['Mobiliár', 'Čalúnenie', 'Klimatizácie']) await expect(page.getByRole('button', { name: `Zapnúť ${m}` })).toBeVisible()
    await expect(page.locator('[data-rz="hub"] [data-tile="1"]')).not.toContainText('Vypnutý')
    await expect(page.locator('[data-rz="hub"] [data-tile="1"]')).toContainText(/\d+\spolož(ka|ky|iek) v ponuke/)
    await expect(page.locator('[data-rz="hub"]')).not.toContainText('€')
    await page.locator('[data-rz="hub"] [data-tile="19"]').click()
    await expect(page).toHaveURL(/\/zhrnutie$/)
    await expect(page.locator('[data-rz="zhrnutie"] [data-stat="Spolu bez DPH"] p').nth(1)).toHaveText(presne(await sumaZakazky()))
    await page.getByRole('button', { name: /^Rozcestník/ }).click()
    await expect(page).toHaveURL(/\/$/)

    // výmery podľa plánu v Stavbe
    await page.locator('[data-rz="hub"] [data-tile="1"]').click()
    await expect(page).toHaveURL(/\/modul\/stavba-praca$/)
    await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toBeVisible()
    await otvorTabulku(page)
    await expect(page.locator('[data-rz="ovl"] [data-k="v:steny"]:visible')).toHaveValue('144,20')
    await expect(page.locator('[data-rz="ovl"] [data-k="v:malba_zelena"]:visible')).toHaveValue('12,00')
  })

  test('Späť na rozcestníku vráti plán jedným krokom – nová zákazka ostane prázdna', async ({ page }) => {
    await otvorSprievodcu(page)
    await vyplnByt(page)
    await vytvorPlan(page)
    const odhad = (await plan(page).locator('[data-rz="odhad-sumy"]').innerText()).split('±')[0]?.trim() ?? ''
    await zalozRozpocet(page)
    // bez zmeny konfigurátorov je súčet zákazky presne stred odhadu z plánu (engine nad uloženými dátami)
    expect(await sumaZakazky()).toBe(odhad)
    await expect(page.locator('[data-rz="hub"] [data-tile="1"]')).toContainText(/\d+\spolož(ka|ky|iek) v ponuke/)

    const hlaska = page.locator('[data-rz="hlaska-planu"]')
    await hlaska.getByRole('button', { name: 'Späť' }).click()
    await expect(hlaska).toContainText('Plán je vrátený – rozpočet je prázdny.')
    await expect(hlaska).toHaveAttribute('data-stav', 'vratene')
    // prázdny rozpočet: v žiadnom konfigurátore nič, ponuka prázdna
    await expect(page.locator('[data-rz="hub"] [data-stav="nic"]')).toHaveCount(18)
    await expect(page.locator('[data-rz="hub"] [data-tile="ponuka"]')).toContainText('Zatiaľ nič v ponuke')
    const z = await zakazkaPodlaNazvu(nazov)
    expect(z, 'zákazka ostala (prázdna, aktívna)').not.toBeNull()
    const r = await rozpocetZakazky(z!.zakazkaId)
    expect(r.vymery).toEqual([])
    expect(r.moduly.flatMap((m) => m.polozky)).toEqual([])
    expect(r.moduly.every((m) => m.zapnuty)).toBe(true)

    // po obnovení stránky: prázdna zákazka ostáva aktívna, hláška už nie je
    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(page.locator('[data-rz="hub"] [data-stav="nic"]')).toHaveCount(18)
    await expect(hlaska).toBeEmpty()
    if (sirka(page) >= 1440) await expect(page.locator('header').getByRole('link', { name: new RegExp(nazov.slice(0, 30)) })).toBeVisible()
  })

  test('AI nedostupná → plán z deterministického základu s pokojnou vetou', async ({ page }) => {
    await otvorSprievodcu(page)
    await vyplnByt(page, { poznamka: 'E2E-AI-NEDOSTUPNA' })
    await vytvorPlan(page)
    await expect(stavPlanu(page)).toContainText('Odhad bez AI – šablóna podľa rozsahu a štandardu.')
    await expect(stavPlanu(page)).toContainText('AI asistent je práve nedostupný.')
    await expect(plan(page)).toContainText(
      'Šablóna podľa rozsahu „kompletná rekonštrukcia“ a štandardu „stredný“; úvodné položky zo vzorovej zákazky zúžené podľa rozsahu a počtu miestností.',
    )
    // čo sa zo vzoru poctivo odhadnúť nedá, plán povie (lib/ai/rozsah-odhadu.ts)
    await expect(plan(page)).toContainText('Vstavaný nábytok je odhadnutý podľa jedného bytu zo vzoru')
    await expect(plan(page).getByRole('checkbox', { checked: true })).toHaveCount(15)
    await expect(konfigurator(page, 17, 'Klimatizácie')).toHaveAccessibleDescription('Klimatizácia iba pri vyššom štandarde alebo na želanie.')
    await expect(vymera(page, 'malba_zelena')).toContainText(/0,00\sm²/)
    await expect(plan(page).locator('ol').last().locator('li')).toHaveCount(5)
    // aj plán bez AI sa dá použiť: rozcestník novej zákazky s položkami v ponuke
    await zalozRozpocet(page)
    await expect(page.locator('[data-rz="hub"] [data-tile="1"]')).toContainText(/\d+\spolož(ka|ky|iek) v ponuke/)
    expect(await sumaZakazky()).not.toBe(eur('0'))
  })

  test('rozsahy Kuchyňa a Podlahy a maľovanie: vlastná šablóna konfigurátorov a výmer, nie kompletná rekonštrukcia', async ({ page }) => {
    await otvorSprievodcu(page)
    const navrhy = page.locator('[data-w="navrhy-rozsah"]')
    // Kuchyňa z návrhu (bez AI = deterministický základ): linka, drez, spotrebiče, inštalácie a obklad – bez podlahy, okien a dverí
    await vyplnByt(page, { rozsah: undefined, plocha: '12', izby: '', kupelne: '', wc: '', rozpocet: '', poznamka: 'E2E-AI-NEDOSTUPNA' })
    await navrhy.getByRole('button', { name: 'Kuchyňa', exact: true }).click()
    await expect(pole(page, 'rozsah')).toHaveValue('Kuchyňa')
    await expect(navrhy.getByRole('button', { name: 'Kuchyňa', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await vytvorPlan(page)
    await expect(plan(page)).toContainText('Šablóna podľa rozsahu „Kuchyňa“ a štandardu „stredný“')
    await expect(plan(page).getByRole('checkbox', { checked: true })).toHaveCount(10)
    await expect(konfigurator(page, 13, 'Vstavaný nábytok')).toBeChecked()
    await expect(konfigurator(page, 13, 'Vstavaný nábytok')).toHaveAccessibleDescription('Kuchyňa – kuchynská linka, drez s batériou a spotrebiče.')
    await expect(konfigurator(page, 14, 'Elektrospotrebiče')).toBeChecked()
    for (const [cislo, nazovModulu] of [[5, 'Podlaha'], [7, 'Okná'], [11, 'Dvere'], [17, 'Klimatizácie']] as const) {
      await expect(konfigurator(page, cislo, nazovModulu)).not.toBeChecked()
    }
    await expect(konfigurator(page, 5, 'Podlaha')).toHaveAccessibleDescription('Mimo rozsahu kuchyne.')
    await expect(vymera(page, 'dlazba')).toContainText(/12,00\sm²/)
    await expect(vymera(page, 'podlaha_laminat')).toContainText(/0,00\sm²/)
    await expect(plan(page)).toContainText('Kuchynská linka je odhadnutá podľa linky zo vzoru')
    await expect(plan(page).getByLabel('Názov zákazky')).toHaveValue('Byt 12 m² – kuchyňa')

    // Podlahy a maľovanie: podlaha, stavebné práce a materiál, réžia; dlažba a obklad sa nemenia
    await navrhy.getByRole('button', { name: 'Podlahy a maľovanie', exact: true }).click()
    await pole(page, 'plocha').fill('55')
    await pole(page, 'izby').fill('2')
    await vytvorPlan(page)
    await expect(plan(page)).toContainText('Šablóna podľa rozsahu „Podlahy a maľovanie“')
    await expect(plan(page).getByRole('checkbox', { checked: true })).toHaveCount(4)
    await expect(konfigurator(page, 5, 'Podlaha')).toBeChecked()
    await expect(konfigurator(page, 5, 'Podlaha')).toHaveAccessibleDescription('Podlahy a maľovanie – nová plávajúca podlaha so soklovými lištami.')
    await expect(konfigurator(page, 3, 'Zdravotechnika')).not.toBeChecked()
    await expect(konfigurator(page, 13, 'Vstavaný nábytok')).not.toBeChecked()
    await expect(vymera(page, 'dlazba')).toContainText(/0,00\sm²/)
    // bez kúpeľne a WC (polia ostali prázdne) ostáva dlažba iba 3 m² chodby / kuchyne: 55 − 3 = 52 m²
    await expect(vymera(page, 'podlaha_laminat')).toContainText(/52,00\sm²/)
    await expect(plan(page)).toContainText('V odhade chýba demontáž pôvodnej podlahy')
    // plán sa dá použiť: v novej zákazke sú zapnuté iba konfigurátory z plánu
    await zalozRozpocet(page)
    await expect(page.locator('[data-rz="hub"] [data-tile="5"]')).toContainText(/\d+\spolož(ka|ky|iek) v ponuke/)
    expect(await sumaZakazky()).not.toBe(eur('0'))
  })

  test('PDF výkres sa odošle s formulárom a AI (mock) z neho odhadne plochu stien', async ({ page }) => {
    await otvorSprievodcu(page)
    await vyplnByt(page)
    await expect(pole(page, 'pdf').locator('..')).toContainText('Nie je vybraný žiadny súbor')
    await pole(page, 'pdf').setInputFiles({ name: 'vykres.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% E2E výkres\n%%EOF\n') })
    await expect(pole(page, 'pdf')).not.toHaveAttribute('aria-invalid', 'true')
    await expect(pole(page, 'pdf').locator('..')).toContainText('Vybrať súbor')
    await expect(pole(page, 'pdf').locator('..')).toContainText('vykres.pdf')
    await expect(pole(page, 'pdf')).toHaveAccessibleDescription(/vykres\.pdf$/)
    const poziadavka = page.waitForRequest((r) => r.url().endsWith('/api/ai/sprievodca'))
    await vytvorPlan(page)
    expect((await poziadavka).headers()['content-type']).toMatch(/^multipart\/form-data; boundary=/)
    // scenár mocku platí iba vtedy, keď server PDF prijal a priložil ho k požiadavke na AI („Priložený je PDF výkres“)
    await expect(plan(page)).toContainText('Plocha stien je odčítaná z priloženého PDF výkresu; konfigurátory podľa vzorovej zákazky.')
    await expect(vymera(page, 'steny')).toContainText(/150,00\sm²/)
    await expect(vymera(page, 'steny')).toContainText('Odčítané z priloženého PDF výkresu.')
  })
})

test.describe('rozloženie', () => {
  test('1440 a 1024: karty vedľa seba, 390: pod sebou; polia a konfigurátory v dvoch stĺpcoch od 768 px', async ({ page }) => {
    await otvorSprievodcu(page)
    const karty = page.locator('main section[data-pcard]')
    await expect(karty).toHaveCount(2)
    const w = sirka(page)
    const [vstupy, planKarta] = [await karty.nth(0).boundingBox(), await karty.nth(1).boundingBox()]
    if (!vstupy || !planKarta) throw new Error('karty')
    if (w >= 1024) {
      expect(Math.abs(vstupy.y - planKarta.y)).toBeLessThan(2)
      expect(planKarta.x).toBeGreaterThan(vstupy.x + vstupy.width)
      // 5fr / 6fr
      expect(planKarta.width / vstupy.width).toBeGreaterThan(1.1)
    } else {
      expect(planKarta.y).toBeGreaterThan(vstupy.y + vstupy.height)
    }
    const typ = await pole(page, 'typ').boundingBox()
    const rozsah = await pole(page, 'rozsah').boundingBox()
    if (w >= 768) expect(Math.abs((typ?.y ?? 0) - (rozsah?.y ?? 1))).toBeLessThan(2)
    else expect(rozsah?.y ?? 0).toBeGreaterThan((typ?.y ?? 0) + 20)

    await vyplnByt(page)
    await vytvorPlan(page)
    expect(await stlpce(plan(page).locator('li label[data-g]'))).toBe(w >= 768 ? 2 : 1)
    // stránka sa vodorovne neposúva
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(w)
  })

  test('obmedzený pohyb: karty ani plán nemajú animačné štýly', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorSprievodcu(page)
    await vyplnByt(page)
    await vytvorPlan(page)
    const inline = await page.locator('main section[data-pcard], [data-rz="plan"] > *').evaluateAll((el) => el.map((x) => (x as HTMLElement).style.cssText).filter(Boolean))
    expect(inline).toEqual([])
  })
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('rola Len na čítanie sprievodcu nepoužije – vysvetlenie namiesto formulára, API odmietne', async ({ page }) => {
    await otvorSprievodcu(page)
    await expect(page.getByRole('heading', { name: 'Máte prístup len na čítanie' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Vytvoriť AI plán' })).toHaveCount(0)
    await expect(page.locator('[data-w]')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Prehľade zákaziek' })).toHaveAttribute('href', '/zakazky')
    const odpoved = await page.request.post('/api/ai/sprievodca', {
      multipart: { typ: 'byt', rozsah: 'kompletná rekonštrukcia', standard: 'stredný', plocha: '68' },
      headers: { origin: new URL(page.url()).origin },
    })
    // prístup sa overuje pred streamom: 403 JSON so slovenskou hláškou, plán nevznikne
    expect(odpoved.status()).toBe(403)
    expect(odpoved.headers()['content-type']).toMatch(/^application\/json/)
    expect(await odpoved.json()).toEqual({ stav: 'chyba', sprava: 'Máte prístup len na čítanie – AI návrhy nemôžete vytvárať.' })
  })
})
