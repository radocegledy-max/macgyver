import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, type Page } from '@playwright/test'
import { eur } from '../lib/kalkulacia/format.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { zostavHlavicku, zostavPonuku } from '../lib/klient/zostav.ts'
import { bezUdajov, najdiZakazane, normalizujText, textyUdajov, zakazanePodoby } from '../lib/testy/strazca.ts'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { otvorTabulku } from './priprava/modul'
import { archivujZakazkyPodlaNazvu, rozpocetZakazky, zakazkaPodlaNazvu } from './priprava/plan'
import { BEZ_PRIHLASENIA, HESLO_E2E, POUZIVATELIA_E2E } from './priprava/stav'
import { test } from './priprava/test'

/**
 * Celý tok aplikácie (pôvodné zadanie bod 9): prihlásenie → nový rozpočet v sprievodcovi (mockované AI) →
 * prijatie plánu → rozcestník → otvorenie Stavby z dlaždice → zmena výmery „Plocha stien“ → prepočítané súčty →
 * AI návrh ceny prijatý → Zhrnutie → PDF bez nákupných cien.
 *
 * AI je vždy nahraná (e2e/ai-mock.json cez AI_MOCK_SUBOR, predvolene z playwright.config.ts). Test beží na vlastnej
 * zákazke (jedinečný názov, po teste sa archivuje) a nezávisí od poradia ostatných testov. Očakávané sumy počíta
 * engine z dát uložených v testovacej databáze (nič natvrdo); na stav sa čaká, nie pevnými pauzami.
 */

const NB = '[\\s\\u00A0]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0]/g, NB)
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)
const obsahuje = (text: string) => new RegExp(vyraz(text))
const sirka = (page: Page) => page.viewportSize()?.width ?? 0

const chyby: string[] = []
let nazov = ''

test.use({ storageState: BEZ_PRIHLASENIA })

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
  nazov = `E2E Celý tok ${info.project.name} ${Date.now()}`
})

test.afterEach(async () => {
  await archivujZakazkyPodlaNazvu(nazov)
  expect(chyby, 'chyby a porušenia CSP v konzole prehliadača').toEqual([])
})

/** Výsledok enginu nad poslednou uloženou verziou novej zákazky. */
async function vysledokZakazky(zakazkaId: string) {
  const rozpocet = await rozpocetZakazky(zakazkaId)
  return { rozpocet, vysledok: vypocitajZakazku(rozpocet) }
}

const sucetStavby = (page: Page, popis: string) =>
  page.locator('[data-rz="ovl"] dl > div').filter({ has: page.locator('dt', { hasText: presne(popis) }) }).locator('dd')
const riadok = (page: Page, predmet: string) => page.locator('[data-row]').filter({ has: page.locator('p', { hasText: presne(predmet) }) })
const ulozene = (page: Page) => expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene')
const stavbaPripravena = async (page: Page) => {
  await pockajNaHydrataciu(page)
  await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toBeVisible()
}

test('celý tok: prihlásenie → sprievodca (mock AI) → plán → Stavba → výmera → súčty → AI cena → Zhrnutie → PDF bez nákupných cien', async ({ page }) => {
  test.setTimeout(120_000)

  // 1. prihlásenie (z trasy sprievodcu → prihlásenie → späť na sprievodcu)
  await otvorStranku(page, '/novy')
  await expect(page).toHaveURL(/\/prihlasenie\?spat=%2Fnovy$/)
  await page.getByLabel('E-mail').fill(POUZIVATELIA_E2E.rozpoctar.email)
  await page.getByLabel('Heslo', { exact: true }).fill(HESLO_E2E)
  await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
  await expect(page).toHaveURL(/\/novy$/)
  await pockajNaHydrataciu(page)

  // 2. nový rozpočet v sprievodcovi – plán z nahranej odpovede AI
  for (const [kluc, hodnota] of Object.entries({
    typ: 'byt',
    rozsah: 'kompletná rekonštrukcia',
    plocha: '68',
    vyska: '2,65',
    izby: '3',
    kupelne: '1',
    wc: '1',
    standard: 'stredný',
    rozpocet: '60 000',
  })) {
    await page.locator(`[data-w="${kluc}"]`).fill(hodnota)
  }
  await page.getByRole('button', { name: 'Vytvoriť AI plán' }).click()
  const plan = page.locator('[data-rz="plan"]')
  await expect(plan).toBeVisible({ timeout: 20_000 })
  await expect(plan).toContainText('Kompletná rekonštrukcia bytu: stavebné práce')
  await expect(plan.locator('[data-rz="odhad-sumy"]')).toContainText('±')
  const odhad = (await plan.locator('[data-rz="odhad-sumy"]').innerText()).split('±')[0]?.trim() ?? ''

  // 3. prijatie plánu → rozcestník novej zákazky
  await plan.getByLabel('Názov zákazky').fill(nazov)
  await plan.getByRole('button', { name: 'Založiť rozpočet' }).click()
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 })
  await pockajNaHydrataciu(page)
  await expect(page.locator('[data-rz="hlaska-planu"]')).toContainText('Rozpočet založený podľa plánu')
  const zakazka = await zakazkaPodlaNazvu(nazov)
  expect(zakazka, 'zákazka zo sprievodcu').not.toBeNull()
  const zakazkaId = zakazka!.zakazkaId
  // rozcestník = výber konfigurátora bez súm; súčet uloženej zákazky je presne stred odhadu z plánu (engine nad DB)
  const naZaciatku = await vysledokZakazky(zakazkaId)
  expect(eur(naZaciatku.vysledok.dph.zaklad)).toBe(odhad)
  await expect(page.locator('[data-rz="hub"]')).not.toContainText('€')
  const stavbaNaZaciatku = naZaciatku.vysledok.moduly['stavba-praca']!
  await expect(page.locator('[data-rz="hub"] [data-tile="1"]')).toContainText(obsahuje(`${stavbaNaZaciatku.pocetPoloziek - stavbaNaZaciatku.mimoSuctu} položiek v ponuke`))
  await expect(page.locator('[data-rz="hub"]').getByRole('button', { name: 'Zapnúť Klimatizácie' })).toBeVisible()

  // 4. otvorenie Stavby z dlaždice (zdieľaný prechod)
  await page.locator('[data-rz="hub"] [data-tile="1"]').click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca$/)
  await stavbaPripravena(page)
  // výmery bytu a mriežka sú v pohľade Tabuľka (predvolený je Konfigurátor – výber z cenníka)
  await otvorTabulku(page)
  const steny = page.locator('[data-rz="ovl"] [data-k="v:steny"]:visible')
  const povodneSteny = await steny.inputValue()
  expect(povodneSteny).toBe('144,20')
  const predajPred = await sucetStavby(page, 'Predaj bez DPH').innerText()

  // 5. zmena výmery „Plocha stien“ → 6. prepočítané súčty (engine nad uloženými dátami)
  await steny.click()
  await steny.fill('120')
  await steny.press('Tab')
  await expect(steny).toHaveValue('120,00')
  await ulozene(page)
  const poVymere = await vysledokZakazky(zakazkaId)
  expect(poVymere.rozpocet.vymery.find((v) => v.kod === 'steny')?.hodnota).toBe('120')
  const stavbaPoVymere = poVymere.vysledok.moduly['stavba-praca']!
  await expect(sucetStavby(page, 'Predaj bez DPH')).toHaveText(presne(eur(stavbaPoVymere.predaj.zaokruhlene)))
  await expect(sucetStavby(page, 'Náklad')).toHaveText(presne(eur(stavbaPoVymere.naklad.zaokruhlene)))
  expect(await sucetStavby(page, 'Predaj bez DPH').innerText()).not.toBe(predajPred)
  // naviazaná položka prevzala novú výmeru
  await expect(riadok(page, 'Penetrovanie stien murárske práce').locator('input[data-c="0"]')).toHaveValue('120,00')
  if (sirka(page) >= 1360) {
    await expect(page.locator('header').first().locator('dl dd').first()).toHaveText(presne(eur(poVymere.vysledok.dph.zaklad)))
  }

  // 7. AI návrh ceny prijatý: panel „Asistent a kontrola“ (AI z mocku navrh_ceny spáruje predmet s katalógom)
  // → duchový riadok pri položke → Prijať (jedna dávka so zdrojom „ai“ a id návrhu)
  const bezCenyPred = poVymere.vysledok.moduly['stavba-praca']!.bezCeny
  const predmet = 'Osadenie interiérových dverí'
  await page.locator('[data-rz="fab"]').click()
  await expect(page.getByRole('dialog', { name: 'Asistent a kontrola' })).toBeVisible()
  const duch = riadok(page, predmet).locator('[data-ghost]')
  await expect(duch).toContainText(obsahuje('44,70 €/ks'), { timeout: 20_000 })
  await expect(duch).toContainText('Zdroj: ')
  // panel prekrýva pravú časť konfigurátora (pod 768 px celý) – Prijať v duchovom riadku až po jeho zatvorení
  await page.keyboard.press('Escape')
  await duch.getByRole('button', { name: 'Prijať' }).click()
  await expect(duch).toHaveCount(0)
  await ulozene(page)
  const poCene = await vysledokZakazky(zakazkaId)
  const stavbaPoCene = poCene.vysledok.moduly['stavba-praca']!
  expect(stavbaPoCene.bezCeny).toBe(bezCenyPred - 1)
  const polozka = poCene.rozpocet.moduly.find((m) => m.kod === 'stavba-praca')!.polozky.find((p) => p.predmet === predmet)!
  expect(Number(polozka.nakupMj)).toBe(44.7)
  await expect(sucetStavby(page, 'Predaj bez DPH')).toHaveText(presne(eur(stavbaPoCene.predaj.zaokruhlene)))
  await expect(riadok(page, predmet)).not.toContainText('bez ceny')
  await expect(riadok(page, predmet)).toContainText(obsahuje(eur(stavbaPoCene.polozky[polozka.id]!.predaj!)))
  await expect(page.getByRole('button', { name: new RegExp(`^${bezCenyPred - 1}${NB}položk`) }).first()).toBeVisible()

  // 8. Zhrnutie (z rozcestníka cez dlaždicu Zhrnutie): súčty novej zákazky v tabuľke modulov
  await page.getByRole('button', { name: /^Rozcestník/ }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('[data-rz="hub"]')).not.toContainText('€')
  await page.locator('[data-rz="hub"] [data-tile="19"]').click()
  await expect(page).toHaveURL(/\/zhrnutie$/)
  const zhrnutie = page.locator('[data-rz="zhrnutie"]')
  await expect(zhrnutie).toBeVisible()
  await expect(page.locator('[data-rz="ovl"]')).toContainText(nazov)
  await expect(zhrnutie.locator('[data-rz="sucty-zhrnutia"] dd')).toHaveText([
    presne(eur(poCene.vysledok.dph.zaklad)),
    presne(eur(poCene.vysledok.dph.dph)),
    presne(eur(poCene.vysledok.dph.sDph)),
    presne(eur(poCene.vysledok.zisk.zaokruhlene)),
  ])
  await expect(zhrnutie.locator('[data-modul="1"]')).toContainText(obsahuje(eur(stavbaPoCene.predaj.zaokruhlene)))
  // vypnutý modul plánu (klimatizácie) je v tabuľke stlmený a v súčte nie je
  await expect(zhrnutie.locator('[data-modul="17"]')).toHaveClass(/opacity-60/)
  if (sirka(page) >= 1360) {
    await expect(page.locator('header').first().locator('dl dd')).toHaveText([
      presne(eur(poCene.vysledok.dph.zaklad)),
      presne(eur(poCene.vysledok.dph.sDph)),
      presne(eur(poCene.vysledok.zisk.zaokruhlene)),
    ])
  }

  // 9. PDF ponuky zo Zhrnutia (odkaz „Ponuka PDF“): predajné sumy áno, nákup, náklad, zisk ani prirážka nie
  const [stiahnutie] = await Promise.all([page.waitForEvent('download'), zhrnutie.getByRole('link', { name: 'Ponuka PDF' }).click()])
  expect(stiahnutie.suggestedFilename()).toMatch(/^Ponuka-E2E-Cely-tok-.*-v1\.pdf$/)
  const pdf = readFileSync(await stiahnutie.path())
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
  const text = normalizujText(pdfNaText(pdf))
  expect(text).toContain(normalizujText(eur(poCene.vysledok.dph.zaklad)))
  expect(text).toContain(normalizujText(eur(poCene.vysledok.dph.sDph)))
  expect(text).toContain(normalizujText(eur(stavbaPoCene.predaj.zaokruhlene)))
  expect(text).toContain(predmet)
  // ďalšie údaje položiek (R54) klient vidieť má – čísla miestností („1.02“), rozmery („600 x 1200“) a popisy („Šírka
  // 9.00cm“) sa môžu zhodovať s podobou nákupu inej položky; hľadá sa v texte bez nich (ako lib/klient/strazca.test.tsx),
  // v poradí obsahu strany (-raw: riadky bunky idú za sebou, nie premiešané so stĺpcami súm)
  const ponuka = zostavPonuku({ rozpocet: poCene.rozpocet, hlavicka: zostavHlavicku({ firma: {}, zakazka: 'E2E', verzia: 1, datum: '2026-11-12' }) })
  const bezUdajovPolozky = bezUdajov(normalizujText(pdfNaText(pdf, true)), textyUdajov(ponuka?.moduly ?? []))
  const uniknute = najdiZakazane(bezUdajovPolozky, zakazanePodoby(poCene.rozpocet, poCene.vysledok))
  expect(uniknute.map((z) => `${z.podoba} (${z.popis})`), 'nákupné hodnoty v PDF').toEqual([])
  expect(text).not.toMatch(/nákupn|zisk|prirážk|marž/i)

  // nová zákazka je v Prehľade zákaziek otvorená (aktívna)
  await otvorStranku(page, '/zakazky')
  const karta = page.locator(`[data-zakazka="${zakazkaId}"]`)
  await expect(karta).toContainText(nazov)
  await expect(karta).toContainText('otvorená')
  await expect(karta.getByRole('button').first()).toHaveAttribute('aria-current', 'true')
})

/** Text PDF cez `pdftotext` (poppler-utils na serveri): rozloženie strany, s `raw` poradie obsahu strany. */
function pdfNaText(pdf: Buffer, raw = false): string {
  const priecinok = mkdtempSync(join(tmpdir(), 'rozpocet-pdf-'))
  try {
    const subor = join(priecinok, 'ponuka.pdf')
    writeFileSync(subor, pdf)
    return execFileSync('pdftotext', ['-enc', 'UTF-8', raw ? '-raw' : '-layout', subor, '-'], { encoding: 'utf8' })
  } finally {
    rmSync(priecinok, { recursive: true, force: true })
  }
}
