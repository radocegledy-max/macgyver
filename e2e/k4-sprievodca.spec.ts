import type { Page, TestInfo } from '@playwright/test'
import { eur } from '../lib/kalkulacia/format.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { dialogNovejZakazky, krokVPase, nazovZakazky, otvorZakazky, prihlasenyAko, upracZakazkuPodlaNazvu } from './priprava/k4'
import { iba1440, overBezPretecenia, sledujChyby } from './priprava/k4-sprava'
import { overBox, pocetHlavnychTlacidiel } from './priprava/k4-nastavenia'
import { rozpocetZakazky, zakazkaPodlaNazvu } from './priprava/plan'
import { expect, test } from './priprava/test'

/**
 * AI sprievodca novej zákazky v Koncepte 3 (§4.8): otvorenie z dialógu Nová zákazka (Iný spôsob založenia → S AI
 * sprievodcom), zadanie v jednom stĺpci (povinné polia hneď, ostatné pod „Ďalšie údaje“), overenie pri poliach,
 * plán z mock AI (e2e/ai-mock.json – nikdy skutočné API) ako druhý krok so zbaleným zadaním, výber konfigurátorov,
 * založenie → krok 1 novej zákazky s hláškou a „Späť“, plán bez AI, PDF výkres, rola Len na čítanie, rozloženie
 * a žiadne chyby ani porušenia CSP. Zákazky z testu sa po ňom zmažú (`upracZakazkuPodlaNazvu`).
 */

const ZAKLAD = 'K4 sprievodca'
const NB = '[\\s\\u00A0]'
const presne = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll(' ', NB)}$`)

const preskocMimo1440 = () => test.skip(!iba1440(test.info().project.name), 'funkčný tok nezávisí od šírky okna')

let chyby: string[] = []
let nazov = ''

test.beforeEach(async ({ page }, info) => {
  chyby = sledujChyby(page)
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP: ${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`))
  })
  nazov = nazovZakazky(ZAKLAD, info)
})

test.afterEach(async () => {
  await upracZakazkuPodlaNazvu(nazov)
  expect(chyby, 'chyby a porušenia CSP v konzole prehliadača').toEqual([])
})

// ——— lokátory a kroky ———

const pole = (page: Page, kluc: string) => page.locator(`[data-w="${kluc}"]`)
const navrhy = (page: Page, kluc: string) => page.locator(`[data-w="navrhy-${kluc}"]`)
const plan = (page: Page) => page.locator('[data-rz="plan"]')
const stavPlanu = (page: Page) => page.locator('[data-rz="stav-planu"]')
const vymera = (page: Page, kod: string) => plan(page).locator(`[data-vymera="${kod}"]`)
const dalsieUdaje = (page: Page) => page.getByRole('button', { name: /^Ďalšie údaje \(nepovinné\)/ })
const dalsieKonfiguratory = (page: Page) => plan(page).getByRole('button', { name: /^Ďalšie konfigurátory \(\d+\)/ })
const navrhnute = (page: Page) => plan(page).locator('[data-rz="navrhnute-konfiguratory"]')
const konfigurator = (page: Page, cislo: number, nazovModulu: string) =>
  plan(page).getByRole('checkbox', { name: new RegExp(`^0?${cislo}\\s*${nazovModulu.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$`) })

async function otvorSprievodcu(page: Page): Promise<void> {
  await otvorStranku(page, '/novy')
  await expect(page.getByRole('heading', { level: 1, name: 'Čo sa bude rekonštruovať?' })).toBeVisible()
}

/** Rozbalí „Ďalšie údaje (nepovinné)“ (ak nie sú rozbalené). */
async function rozbalDalsie(page: Page): Promise<void> {
  if ((await dalsieUdaje(page).getAttribute('aria-expanded')) !== 'true') await dalsieUdaje(page).click()
  await expect(dalsieUdaje(page)).toHaveAttribute('aria-expanded', 'true')
}

/** 3-izbový byt 68 m², kompletná rekonštrukcia, stredný štandard (evaluácia zo zadania). */
async function vyplnByt(page: Page, zmeny: Partial<Record<string, string>> = {}): Promise<void> {
  const hodnoty: Record<string, string | undefined> = {
    typ: 'byt',
    rozsah: 'kompletná rekonštrukcia',
    plocha: '68',
    standard: 'stredný',
    vyska: '2,65',
    izby: '3',
    kupelne: '1',
    wc: '1',
    rozpocet: '60 000',
    ...zmeny,
  }
  if (['vyska', 'izby', 'kupelne', 'wc', 'rozpocet', 'termin', 'poznamka'].some((k) => hodnoty[k] !== undefined)) await rozbalDalsie(page)
  for (const [kluc, hodnota] of Object.entries(hodnoty)) if (hodnota !== undefined) await pole(page, kluc).fill(hodnota)
}

/** Navrhnúť plán a počkať na druhý krok; vráti telo streamu NDJSON. */
async function navrhniPlan(page: Page, tlacidlo = 'Navrhnúť plán'): Promise<string> {
  const odpoved = page.waitForResponse((r) => r.url().endsWith('/api/ai/sprievodca'))
  await page.getByRole('button', { name: tlacidlo, exact: true }).click()
  const telo = await (await odpoved).text()
  await expect(plan(page)).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('heading', { level: 1, name: 'Skontrolujte plán' })).toBeVisible()
  return telo
}

async function zalozZakazku(page: Page): Promise<void> {
  await plan(page).getByLabel('Názov zákazky').fill(nazov)
  await plan(page).getByRole('button', { name: 'Založiť zákazku' }).click()
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 })
  await pockajNaHydrataciu(page)
  await expect(page.locator('[data-rz="hlaska-planu"]')).toContainText('Zákazka je založená podľa plánu.')
  await expect(krokVPase(page, 1)).toHaveAttribute('aria-current', 'step')
}

/** Súčet zákazky bez DPH z enginu nad uloženými dátami (nie natvrdo). */
async function sumaZakazky(): Promise<string> {
  const z = await zakazkaPodlaNazvu(nazov)
  if (!z) throw new Error(`Zákazka „${nazov}“ nevznikla.`)
  return eur(vypocitajZakazku(await rozpocetZakazky(z.zakazkaId)).dph.zaklad)
}

async function zapnuteModuly(): Promise<string[]> {
  const z = await zakazkaPodlaNazvu(nazov)
  if (!z) throw new Error(`Zákazka „${nazov}“ nevznikla.`)
  return (await rozpocetZakazky(z.zakazkaId)).moduly.filter((m) => m.zapnuty).map((m) => m.kod)
}

test('otvorenie z dialógu Nová zákazka: Iný spôsob založenia → S AI sprievodcom → sprievodca; Späť na zákazky', async ({ page }) => {
  preskocMimo1440()
  await otvorZakazky(page)
  await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
  const d = dialogNovejZakazky(page)
  await d.getByRole('button', { name: 'Iný spôsob založenia' }).click()
  await d.getByRole('group', { name: 'Spôsob založenia' }).getByRole('button', { name: 'S AI sprievodcom' }).click()
  await d.getByRole('link', { name: 'Otvoriť sprievodcu' }).click()
  await expect(page).toHaveURL(/\/novy$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Čo sa bude rekonštruovať?' })).toBeVisible()
  // v ráme mimo zákazky (bez pásu krokov), jeden hlavný čin
  await expect(page.locator('[data-rz="horna-lista"]')).toHaveAttribute('data-stav', 'mimo')
  await expect(page.getByRole('navigation', { name: 'Postup zákazky' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Späť na zákazky' }).click()
  await expect(page).toHaveURL(/\/zakazky$/)
})

test.describe('zadanie', () => {
  test('povinné polia hneď, ostatné pod „Ďalšie údaje“; návrhy na klik vyplnia pole a dá sa prepísať', async ({ page }) => {
    preskocMimo1440()
    await otvorSprievodcu(page)
    for (const k of ['typ', 'rozsah', 'plocha', 'standard']) await expect(pole(page, k)).toBeVisible()
    for (const k of ['vyska', 'izby', 'kupelne', 'wc', 'rozpocet', 'termin', 'poznamka', 'pdf']) await expect(pole(page, k)).toHaveCount(0)
    await expect(dalsieUdaje(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByRole('button', { name: 'Navrhnúť plán', exact: true })).toBeVisible()

    await expect(navrhy(page, 'typ')).toHaveAccessibleName('Návrhy – Typ objektu')
    await expect(navrhy(page, 'typ').getByRole('button')).toHaveText(['Byt', 'Rodinný dom', 'Nebytový priestor'])
    await expect(navrhy(page, 'rozsah').getByRole('button')).toHaveText(['Kompletná rekonštrukcia', 'Čiastočná rekonštrukcia', 'Kúpeľňa', 'Kuchyňa', 'Podlahy a maľovanie', 'Iba zariadenie'])
    await expect(navrhy(page, 'standard').getByRole('button')).toHaveText(['Základný', 'Stredný', 'Vyšší'])
    await expect(page.locator('#rz-w-rozsah-moznosti option')).toHaveCount(6)
    await expect(pole(page, 'plocha')).toHaveAttribute('placeholder', 'napr. 68')

    await navrhy(page, 'typ').getByRole('button', { name: 'Rodinný dom' }).click()
    await expect(pole(page, 'typ')).toHaveValue('Rodinný dom')
    await expect(navrhy(page, 'typ').getByRole('button', { name: 'Rodinný dom' })).toHaveAttribute('aria-pressed', 'true')
    await pole(page, 'typ').fill('Chata')
    await expect(navrhy(page, 'typ').locator('[aria-pressed="true"]')).toHaveCount(0)

    await rozbalDalsie(page)
    for (const k of ['vyska', 'izby', 'kupelne', 'wc', 'rozpocet', 'termin', 'poznamka', 'pdf']) await expect(pole(page, k)).toBeVisible()
    await expect(pole(page, 'poznamka')).toHaveAttribute('placeholder', /^napr\. /)
    await expect(pole(page, 'poznamka')).toHaveAccessibleDescription('Poznámka a PDF výkres sa posielajú AI asistentovi – neuvádzajte meno, adresu ani kontakty klienta.')
  })

  test('overenie pri poliach: Enter odošle, focus na prvé chybné pole (aj v zbalených „Ďalších údajoch“), PDF iba PDF', async ({ page }) => {
    preskocMimo1440()
    await otvorSprievodcu(page)
    await pole(page, 'plocha').press('Enter')
    await expect(page.locator('[data-rz="stav-vstupov"]')).toHaveText('Skontrolujte zvýraznené polia.')
    await expect(pole(page, 'typ')).toBeFocused()
    await expect(pole(page, 'typ')).toHaveAttribute('aria-invalid', 'true')
    await expect(pole(page, 'typ')).toHaveAccessibleDescription('Zadajte typ objektu, napríklad byt.')
    await expect(pole(page, 'plocha')).toHaveAccessibleDescription(presne('Zadajte plochu v m², napríklad 68.'))
    // oprava poľa hlášku zruší
    await pole(page, 'typ').fill('byt')
    await expect(pole(page, 'typ')).not.toHaveAttribute('aria-invalid', 'true')

    // chyba v nepovinnom poli: „Ďalšie údaje“ sa samy rozbalia a focus ide na chybné pole
    await vyplnByt(page, { izby: 'tri' })
    await dalsieUdaje(page).click()
    await expect(pole(page, 'izby')).toHaveCount(0)
    await pole(page, 'plocha').press('Enter')
    await expect(dalsieUdaje(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(pole(page, 'izby')).toBeFocused()
    await expect(pole(page, 'izby')).toHaveAccessibleDescription('Počet izieb musí byť celé číslo od 0 do 50.')
    await expect(pole(page, 'vyska')).not.toHaveAttribute('aria-invalid', 'true')
    await expect(plan(page)).toHaveCount(0)

    // termín: neplatný dátum pri poli, platný v tvare D. M. RRRR
    await pole(page, 'izby').fill('3')
    await pole(page, 'termin').fill('31. 2. 2027')
    await pole(page, 'termin').press('Enter')
    await expect(pole(page, 'termin')).toBeFocused()
    await expect(pole(page, 'termin')).toHaveAccessibleDescription('Termín musí byť platný dátum.')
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
    await page.getByRole('button', { name: 'Navrhnúť plán', exact: true }).click()
    await expect(pole(page, 'pdf')).toBeFocused()
    expect(odoslane).toBe(false)
  })

  test.describe('jazyk prehliadača en-US', () => {
    test.use({ locale: 'en-US' })

    test('termín a PDF výkres po slovensky: D. M. RRRR s kalendárom, „Vybrať súbor“', async ({ page }) => {
      preskocMimo1440()
      await otvorSprievodcu(page)
      await rozbalDalsie(page)
      const termin = pole(page, 'termin')
      await expect(termin).toHaveAttribute('placeholder', 'D. M. RRRR')
      await termin.fill('01.03.2027')
      await termin.press('Tab')
      await expect(termin).toHaveValue('1. 3. 2027')
      await expect(page.getByRole('button', { name: 'Vybrať dátum v kalendári' })).toBeFocused()
      const pdf = pole(page, 'pdf').locator('..')
      await expect(pdf).toContainText('Vybrať súbor')
      await expect(pdf).toContainText('Nie je vybraný žiadny súbor')
      await expect(page.locator('main')).not.toContainText(/mm\/dd\/yyyy|Choose File|No file chosen/)
    })
  })
})

test.describe('plán (mock AI)', () => {
  test('druhý krok: zbalené zadanie, odhad sumy, konfigurátory s dôvodom, výmery, otázky; voľba konfigurátorov → založenie', async ({ page }) => {
    preskocMimo1440()
    await otvorSprievodcu(page)
    await vyplnByt(page)
    const stream = await navrhniPlan(page)
    // stream NDJSON: priebeh (stav, nástroje) a nakoniec výsledok; riadok stavu po skončení prázdny
    const udalosti = stream
      .trim()
      .split('\n')
      .map((r) => JSON.parse(r) as { typ: string; text?: string; popis?: string })
    expect(udalosti.map((u) => u.typ)).toEqual(['stav', 'nastroj', 'nastroj', 'vysledok'])
    expect(udalosti.slice(0, 3).map((u) => u.text ?? u.popis)).toEqual(['Pripravujem plán…', 'Vyberám konfigurátory…', 'Odhadujem výmery…'])
    await expect(stavPlanu(page)).toHaveText('')

    // focus na začiatok plánu; formulár je preč, zadanie v tichom súhrne s „Upraviť zadanie“
    await expect(plan(page)).toBeFocused()
    await expect(pole(page, 'typ')).toHaveCount(0)
    await expect(page.locator('[data-rz="zadanie"]')).toContainText(/Byt · 68\sm² · kompletná rekonštrukcia · stredný štandard/)
    await expect(page.locator('[data-rz="zadanie"]').getByRole('button', { name: 'Upraviť zadanie' })).toBeVisible()

    // odhad sumy jedným číslom ± rozptyl (engine), rozpočet klienta s porovnaním
    await expect(plan(page).locator('[data-rz="odhad-sumy"]')).toHaveText(/^\d{1,3}(\s\d{3})*,\d{2}\s€\s±\s\d+(,\d)?\s%$/)
    await expect(plan(page)).toContainText(/Rozpočet klienta:\s60\s000,00\s€/)

    // konfigurátory: 15 navrhnutých zaškrtnutých s dôvodom, 3 ďalšie zbalené
    await expect(plan(page)).toContainText('Kompletná rekonštrukcia bytu: stavebné práce, inštalácie, povrchy, dvere a vybavenie podľa vzorovej zákazky')
    await expect(navrhnute(page).getByRole('checkbox')).toHaveCount(15)
    await expect(navrhnute(page).getByRole('checkbox', { checked: true })).toHaveCount(15)
    await expect(konfigurator(page, 1, 'Stavba – práca')).toHaveAccessibleDescription('Kompletná rekonštrukcia.')
    await expect(konfigurator(page, 17, 'Klimatizácie')).toHaveCount(0)
    await expect(dalsieKonfiguratory(page)).toHaveAccessibleName(/^Ďalšie konfigurátory \(3\)/)
    await dalsieKonfiguratory(page).click()
    await expect(konfigurator(page, 17, 'Klimatizácie')).not.toBeChecked()
    await expect(konfigurator(page, 17, 'Klimatizácie')).toHaveAccessibleDescription('Klimatizácia nie je v zadaní.')
    await expect(konfigurator(page, 15, 'Čalúnenie')).not.toBeChecked()

    // výmery: 7 zadaných s hodnotou, jedna veta o odhade (nie štítok pri každej)
    await expect(plan(page).locator('[data-vymera]')).toHaveCount(7)
    await expect(plan(page).getByText('odhad, overiť zameraním')).toHaveCount(0)
    await expect(plan(page)).toContainText('Odhad podľa zadania – overte ho zameraním.')
    await expect(vymera(page, 'steny')).toContainText(/Plocha stien.*144,20\sm²/)
    await expect(vymera(page, 'dlazba')).toContainText('Dlažba 60 × 60')
    await expect(vymera(page, 'malba_zelena')).toContainText(/12,00\sm²/)
    await expect(vymera(page, 'malba_zelena')).toContainText('Jedna farebná stena v obývačke.')

    // otázky na obhliadku a poradie krokov za jedným klikom
    await expect(plan(page).getByRole('list', { name: 'Otázky na obhliadku' })).toHaveCount(0)
    await plan(page).getByRole('button', { name: /^Otázky na obhliadku \(3\)/ }).click()
    await expect(plan(page).getByRole('list', { name: 'Otázky na obhliadku' }).getByRole('listitem')).toHaveText([
      'Mení sa dispozícia bytu?',
      'V akom stave sú rozvody vody a elektriny?',
      'Ostávajú pôvodné okná?',
    ])
    await expect(plan(page).getByRole('button', { name: /^Poradie krokov \(\d+\)/ })).toBeVisible()

    // jediné hlavné tlačidlo obrazovky
    await expect(page.getByRole('button', { name: 'Navrhnúť plán', exact: true })).toHaveCount(0)
    await expect(plan(page).getByRole('button', { name: 'Založiť zákazku' })).toBeVisible()

    // pred použitím: vypnúť Mobiliár, zapnúť Kovovýrobu (riadky sa nepresúvajú)
    await konfigurator(page, 16, 'Mobiliár').uncheck()
    await konfigurator(page, 8, 'Kovovýroba').check()
    await expect(dalsieKonfiguratory(page)).toHaveAccessibleName(/pridané: 1/)
    await expect(plan(page).getByLabel('Názov zákazky')).toHaveValue('Byt 68 m² – kompletná rekonštrukcia')
    // prázdny názov: hláška pri poli
    await plan(page).getByLabel('Názov zákazky').fill('')
    await plan(page).getByRole('button', { name: 'Založiť zákazku' }).click()
    await expect(plan(page).getByLabel('Názov zákazky')).toBeFocused()
    await expect(plan(page).getByLabel('Názov zákazky')).toHaveAccessibleDescription('Zadajte názov zákazky.')
    await zalozZakazku(page)

    // nová zákazka: zapnuté konfigurátory podľa voľby, výmery podľa plánu
    const zapnute = await zapnuteModuly()
    expect(zapnute).toContain('kovovyroba')
    for (const kod of ['mobiliar', 'calunenie', 'klimatizacie']) expect(zapnute).not.toContain(kod)
    expect(zapnute).toHaveLength(15)
    const z = await zakazkaPodlaNazvu(nazov)
    const vymery = (await rozpocetZakazky(z!.zakazkaId)).vymery
    expect(Number(vymery.find((v) => v.kod === 'steny')?.hodnota)).toBeCloseTo(144.2, 2)
    expect(Number(vymery.find((v) => v.kod === 'malba_zelena')?.hodnota)).toBeCloseTo(12, 2)
  })

  test('Upraviť zadanie: formulár s doterajšími hodnotami, Späť na plán bez zmeny, Navrhnúť nový plán', async ({ page }) => {
    preskocMimo1440()
    await otvorSprievodcu(page)
    await vyplnByt(page)
    await navrhniPlan(page)
    await page.getByRole('button', { name: 'Upraviť zadanie' }).click()
    await expect(pole(page, 'typ')).toBeFocused()
    await expect(pole(page, 'typ')).toHaveValue('byt')
    await expect(pole(page, 'plocha')).toHaveValue('68')
    // vyplnené nepovinné polia → „Ďalšie údaje“ rozbalené
    await expect(dalsieUdaje(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(pole(page, 'izby')).toHaveValue('3')
    // Späť na plán zahodí rozpísanú zmenu
    await pole(page, 'plocha').fill('90')
    await page.getByRole('button', { name: 'Späť na plán' }).click()
    await expect(plan(page)).toBeFocused()
    await expect(page.locator('[data-rz="zadanie"]')).toContainText(/68\sm²/)

    await page.getByRole('button', { name: 'Upraviť zadanie' }).click()
    await expect(pole(page, 'plocha')).toHaveValue('68')
    await pole(page, 'plocha').fill('72')
    await navrhniPlan(page, 'Navrhnúť nový plán')
    await expect(page.locator('[data-rz="zadanie"]')).toContainText(/72\sm²/)
    await expect(plan(page).getByLabel('Názov zákazky')).toHaveValue('Byt 72 m² – kompletná rekonštrukcia')
  })

  test('Späť v hláške na kroku 1 vráti plán jedným krokom – nová zákazka ostane prázdna', async ({ page }) => {
    preskocMimo1440()
    await otvorSprievodcu(page)
    await vyplnByt(page)
    await navrhniPlan(page)
    const odhad = (await plan(page).locator('[data-rz="odhad-sumy"]').innerText()).split('±')[0]?.trim() ?? ''
    await zalozZakazku(page)
    // bez zmeny konfigurátorov je súčet zákazky presne stred odhadu z plánu (engine nad uloženými dátami)
    expect(await sumaZakazky()).toBe(odhad)

    const hlaska = page.locator('[data-rz="hlaska-planu"]')
    await hlaska.getByRole('button', { name: 'Späť' }).click()
    await expect(hlaska).toContainText('Plán je vrátený – zákazka je prázdna.')
    await expect(hlaska).toHaveAttribute('data-stav', 'vratene')
    const z = await zakazkaPodlaNazvu(nazov)
    expect(z, 'zákazka ostala (prázdna, aktívna)').not.toBeNull()
    const r = await rozpocetZakazky(z!.zakazkaId)
    expect(r.vymery).toEqual([])
    expect(r.moduly.flatMap((m) => m.polozky)).toEqual([])
    expect(r.moduly.every((m) => m.zapnuty)).toBe(true)

    // po obnovení stránky hláška už nie je; Zavrieť ju skryje aj bez obnovenia
    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(hlaska).toBeEmpty()
  })

  test('AI nedostupná → plán z deterministického základu s pokojnou vetou; dá sa použiť', async ({ page }) => {
    preskocMimo1440()
    await otvorSprievodcu(page)
    await vyplnByt(page, { poznamka: 'E2E-AI-NEDOSTUPNA' })
    await navrhniPlan(page)
    await expect(stavPlanu(page)).toContainText('Odhad bez AI – šablóna podľa rozsahu a štandardu.')
    await expect(stavPlanu(page)).toContainText('AI asistent je práve nedostupný.')
    await expect(plan(page)).toContainText(
      'Šablóna podľa rozsahu „kompletná rekonštrukcia“ a štandardu „stredný“; úvodné položky zo vzorovej zákazky zúžené podľa rozsahu a počtu miestností.',
    )
    await expect(plan(page)).toContainText('Vstavaný nábytok je odhadnutý podľa jedného bytu zo vzoru')
    await expect(navrhnute(page).getByRole('checkbox', { checked: true })).toHaveCount(15)
    await dalsieKonfiguratory(page).click()
    await expect(konfigurator(page, 17, 'Klimatizácie')).toHaveAccessibleDescription('Klimatizácia iba pri vyššom štandarde alebo na želanie.')
    await expect(vymera(page, 'malba_zelena')).toContainText(/0,00\sm²/)
    await plan(page).getByRole('button', { name: /^Otázky na obhliadku \(5\)/ }).click()
    await zalozZakazku(page)
    expect(await sumaZakazky()).not.toBe(eur('0'))
  })

  test('rozsahy Kuchyňa a Podlahy a maľovanie: vlastná šablóna konfigurátorov a výmer', async ({ page }) => {
    preskocMimo1440()
    await otvorSprievodcu(page)
    // Kuchyňa z návrhu (bez AI = deterministický základ): linka, drez, spotrebiče, inštalácie a obklad
    await vyplnByt(page, { rozsah: undefined, plocha: '12', izby: '', kupelne: '', wc: '', rozpocet: '', poznamka: 'E2E-AI-NEDOSTUPNA' })
    await navrhy(page, 'rozsah').getByRole('button', { name: 'Kuchyňa', exact: true }).click()
    await expect(pole(page, 'rozsah')).toHaveValue('Kuchyňa')
    await navrhniPlan(page)
    await expect(page.locator('[data-rz="zadanie"]')).toContainText(/Byt · 12\sm² · kuchyňa · stredný štandard/)
    await expect(plan(page)).toContainText('Šablóna podľa rozsahu „Kuchyňa“ a štandardu „stredný“')
    await expect(navrhnute(page).getByRole('checkbox', { checked: true })).toHaveCount(10)
    await expect(konfigurator(page, 13, 'Vstavaný nábytok')).toHaveAccessibleDescription('Kuchyňa – kuchynská linka, drez s batériou a spotrebiče.')
    await expect(konfigurator(page, 14, 'Elektrospotrebiče')).toBeChecked()
    await dalsieKonfiguratory(page).click()
    for (const [cislo, nazovModulu] of [[5, 'Podlaha'], [7, 'Okná'], [11, 'Dvere'], [17, 'Klimatizácie']] as const) {
      await expect(konfigurator(page, cislo, nazovModulu)).not.toBeChecked()
    }
    await expect(konfigurator(page, 5, 'Podlaha')).toHaveAccessibleDescription('Mimo rozsahu kuchyne.')
    await expect(vymera(page, 'dlazba')).toContainText(/12,00\sm²/)
    await expect(plan(page)).toContainText('Kuchynská linka je odhadnutá podľa linky zo vzoru')
    await expect(plan(page).getByLabel('Názov zákazky')).toHaveValue('Byt 12 m² – kuchyňa')

    // Podlahy a maľovanie cez Upraviť zadanie
    await page.getByRole('button', { name: 'Upraviť zadanie' }).click()
    await navrhy(page, 'rozsah').getByRole('button', { name: 'Podlahy a maľovanie', exact: true }).click()
    await pole(page, 'plocha').fill('55')
    await pole(page, 'izby').fill('2')
    await navrhniPlan(page, 'Navrhnúť nový plán')
    await expect(plan(page)).toContainText('Šablóna podľa rozsahu „Podlahy a maľovanie“')
    await expect(navrhnute(page).getByRole('checkbox', { checked: true })).toHaveCount(4)
    await expect(konfigurator(page, 5, 'Podlaha')).toHaveAccessibleDescription('Podlahy a maľovanie – nová plávajúca podlaha so soklovými lištami.')
    await expect(vymera(page, 'podlaha_laminat')).toContainText(/52,00\sm²/)
    await expect(plan(page)).toContainText('V odhade chýba demontáž pôvodnej podlahy')
    // názov si používateľ neupravil → nový predvolený
    await expect(plan(page).getByLabel('Názov zákazky')).toHaveValue('Byt 55 m² – podlahy a maľovanie')
    await zalozZakazku(page)
    const zapnute = await zapnuteModuly()
    expect(zapnute).toHaveLength(4)
    expect(zapnute).toContain('podlaha')
    expect(await sumaZakazky()).not.toBe(eur('0'))
  })

  test('PDF výkres sa odošle s formulárom a AI (mock) z neho odhadne plochu stien', async ({ page }) => {
    preskocMimo1440()
    await otvorSprievodcu(page)
    await vyplnByt(page)
    await expect(pole(page, 'pdf').locator('..')).toContainText('Nie je vybraný žiadny súbor')
    await pole(page, 'pdf').setInputFiles({ name: 'vykres.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% E2E výkres\n%%EOF\n') })
    await expect(pole(page, 'pdf')).not.toHaveAttribute('aria-invalid', 'true')
    await expect(pole(page, 'pdf').locator('..')).toContainText('vykres.pdf')
    const poziadavka = page.waitForRequest((r) => r.url().endsWith('/api/ai/sprievodca'))
    await navrhniPlan(page)
    expect((await poziadavka).headers()['content-type']).toMatch(/^multipart\/form-data; boundary=/)
    // scenár mocku platí iba vtedy, keď server PDF prijal a priložil ho k požiadavke na AI
    await expect(plan(page)).toContainText('Plocha stien je odčítaná z priloženého PDF výkresu; konfigurátory podľa vzorovej zákazky.')
    await expect(vymera(page, 'steny')).toContainText(/150,00\sm²/)
    await expect(vymera(page, 'steny')).toContainText('Odčítané z priloženého PDF výkresu.')
    await expect(page.locator('[data-rz="zadanie"]')).toContainText('PDF výkres')
  })
})

test.describe('rozloženie', () => {
  test('boxy bez pretečenia: zadanie aj plán; ciele dotyku ≥ 44 px; bez farieb skupín a tieňov; jedno hlavné tlačidlo', async ({ page }) => {
    await otvorSprievodcu(page)
    await overBezPretecenia(page)
    for (const b of await page.getByRole('main').getByRole('button').all()) expect((await b.boundingBox())?.height ?? 0, await b.innerText()).toBeGreaterThanOrEqual(44)
    // formulár v boxe najviac 760 px
    expect((await page.getByRole('form', { name: 'Zadanie zákazky' }).boundingBox())?.width ?? 0).toBeLessThanOrEqual(760)
    await overBox(page.getByRole('form', { name: 'Zadanie zákazky' }))
    await rozbalDalsie(page)
    await overBezPretecenia(page)

    await vyplnByt(page)
    await navrhniPlan(page)
    await overBezPretecenia(page)
    await dalsieKonfiguratory(page).click()
    await overBezPretecenia(page)
    const zle = await page.getByRole('main').evaluate((m) =>
      [...m.querySelectorAll('*')].filter((e) => e.hasAttribute('data-g') || !/^none$|inset/.test(getComputedStyle(e).boxShadow)).length,
    )
    expect(zle).toBe(0)
    // jediné hlavné tlačidlo na obrazovke (plný akcent – Založiť zákazku)
    await expect.poll(() => pocetHlavnychTlacidiel(page)).toBe(1)
    await expect(plan(page).getByRole('button', { name: 'Založiť zákazku' })).toHaveCSS('background-color', 'rgb(91, 91, 240)')
  })

  test('obmedzený pohyb: plán bez animačných ani inline štýlov', async ({ page }) => {
    preskocMimo1440()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await otvorSprievodcu(page)
    await vyplnByt(page)
    await navrhniPlan(page)
    const inline = await page.locator('[data-rz="plan"], [data-rz="plan"] *').evaluateAll((el) => el.map((x) => (x as HTMLElement).style.cssText).filter(Boolean))
    expect(inline).toEqual([])
  })
})

test.describe('Len na čítanie', () => {
  test.use(prihlasenyAko('citatel'))

  test('Čitateľ sprievodcu nepoužije – veta namiesto formulára, API odmietne', async ({ page }, testInfo: TestInfo) => {
    await otvorStranku(page, '/novy')
    await expect(page.getByRole('heading', { level: 1, name: 'Máte prístup len na čítanie' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Navrhnúť plán/ })).toHaveCount(0)
    await expect(page.locator('[data-w]')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Späť na zákazky' })).toHaveAttribute('href', '/zakazky')
    await overBezPretecenia(page)
    if (!iba1440(testInfo.project.name)) return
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
