import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { eq, like } from 'drizzle-orm'
import type { Page } from '@playwright/test'
import { katalogCena, katalogPolozka } from '../lib/db/schema/katalog.ts'
import { nastavenia } from '../lib/db/schema/nastavenia.ts'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { prihlasenyAko } from './priprava/k4'
import { otvorSpravu, overBezPretecenia, panelSpravy, sDatabazou, sledujChyby, textBezNb, upracCennik, znackaTestu } from './priprava/k4-sprava'
import { expect, test } from './priprava/test'

/**
 * Ceny s DPH a marža v Správe – kolo k25, balík B4 (docs/KOLO-K25.md R1, R2):
 * - nastavenie „Cenníkové ceny dodávateľov zadávam: bez DPH / s DPH“ v Ceny a prirážky (predvolené bez DPH);
 * - nová položka 4,10 € s DPH → v cenníku 3,3333 € (veta „4,10 € s DPH = 3,33 € bez DPH“ pri cene);
 * - import s voľbou „Ceny v súbore sú s DPH“ (predvolená podľa nastavenia, prepnutie náhľad prepočíta);
 * - marža z predaja pri prirážke konfigurátora (Ceny a prirážky, Konfigurátory, Prirážka a zobrazenie) a položky.
 * Desk 1 440 a mobil 390 (aj lap 1 024), tmavý režim, axe (WCAG 2.2 AA) bez porušení. Testovacie dáta (cenník,
 * nastavenie) po sebe uprace.
 */

const PREDPONA = 'E2E K25 B4'

/** axe-core z node_modules (ten istý, aký používajú prechody očami) – bez novej závislosti; chýba = kontrola sa preskočí. */
function cestaAxe(): string | null {
  const pnpm = path.join(process.cwd(), 'node_modules', '.pnpm')
  const balik = existsSync(pnpm) ? readdirSync(pnpm).find((d) => d.startsWith('axe-core@')) : undefined
  const subor = balik ? path.join(pnpm, balik, 'node_modules', 'axe-core', 'axe.min.js') : null
  return subor && existsSync(subor) ? subor : null
}

/** axe (WCAG 2.2 AA) na aktuálnej stránke – žiadne porušenie. */
async function overAxe(page: Page, kde: string): Promise<void> {
  const subor = cestaAxe()
  if (!subor) {
    test.info().annotations.push({ type: 'axe', description: `${kde}: axe-core nie je v node_modules – kontrola preskočená` })
    return
  }
  await page.addScriptTag({ path: subor })
  const porusenia = await page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (k: Document, o: object) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } }).axe
    const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)
  })
  expect(porusenia, kde).toEqual([])
}

async function nastavZadanieSDph(sDph: boolean): Promise<void> {
  await sDatabazou((db) => db.update(nastavenia).set({ zadanieCienSDph: sDph }).where(eq(nastavenia.id, 1)))
}

async function cenaVDb(nazov: string): Promise<{ nakupMj: string | null; cennikovaCena: string | null } | undefined> {
  const [c] = await sDatabazou((db) =>
    db
      .select({ nakupMj: katalogCena.nakupMj, cennikovaCena: katalogCena.cennikovaCena })
      .from(katalogCena)
      .innerJoin(katalogPolozka, eq(katalogPolozka.id, katalogCena.katalogPolozkaId))
      .where(like(katalogPolozka.nazov, nazov)),
  )
  return c
}

async function otvorImport(page: Page) {
  await page.getByRole('button', { name: 'Import a export' }).click()
  await page.getByRole('menuitem', { name: 'Importovať z Excelu alebo CSV…' }).click()
  return panelSpravy(page, 'Import z Excelu alebo CSV')
}

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test.afterEach(async () => {
    await upracCennik(PREDPONA)
    await nastavZadanieSDph(false)
  })

  test('R1 – nastavenie s DPH a nová položka 4,10 € s DPH → v cenníku 3,3333 €; marža pri prirážke položky', async ({ page }, testInfo) => {
    test.slow()
    const chyby = sledujChyby(page)
    const nazov = `${PREDPONA} Baumit Estrich ${znackaTestu(testInfo.project.name)}`

    // Ceny a prirážky: predvolené bez DPH, „s DPH“ sa uloží s prirážkami a DPH
    await otvorSpravu(page, 'ceny')
    await pockajNaHydrataciu(page)
    const zadanie = page.locator('[data-rz="zadanie-cien"]')
    await expect(zadanie.getByRole('radio', { name: 'bez DPH', exact: true })).toBeChecked()
    await zadanie.locator('[data-rz="zadanie-s-dph"]').click()
    await expect(zadanie.getByRole('radio', { name: 's DPH', exact: true })).toBeChecked()
    await expect(page.locator('[data-rz="neulozene"]')).toBeVisible()
    await page.getByRole('button', { name: 'Uložiť prirážky a DPH' }).click()
    await expect(page.locator('#spolocne').getByRole('status').filter({ hasText: 'Cenníkové ceny zadávate s DPH' })).toBeVisible()
    await expect
      .poll(async () => (await sDatabazou((db) => db.select({ s: nastavenia.zadanieCienSDph }).from(nastavenia).where(eq(nastavenia.id, 1))))[0]?.s)
      .toBe(true)
    await overBezPretecenia(page)
    await overAxe(page, 'Ceny a prirážky')

    // Cenník: nová položka – „s DPH“ predvolené, veta s oboma cenami, náhľad predaja s maržou
    await otvorSpravu(page, 'cennik')
    await pockajNaHydrataciu(page)
    await page.getByRole('button', { name: 'Pridať položku' }).click()
    const panel = panelSpravy(page, 'Nová položka')
    await expect(panel).toBeVisible()
    await panel.getByLabel('Názov položky', { exact: true }).fill(nazov)
    await panel.getByLabel('Konfigurátor', { exact: true }).selectOption('podlaha')
    await panel.getByLabel('MJ', { exact: true }).selectOption('m²')
    await expect(panel.getByRole('button', { name: 's DPH', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await panel.getByLabel('Nákup s DPH / m²', { exact: true }).fill('4,10')
    const veta = panel.locator('[data-rz="veta-dph"]')
    await expect(veta).toBeVisible()
    expect(await textBezNb(veta)).toBe('4,10 € s DPH = 3,33 € bez DPH (sadzba 23 % z Nastavení firmy, uloží sa 3,3333 €). Ďalej sa ráta s cenou bez DPH.')
    await expect(panel.getByText(/Predaj bude .* pri prirážke [\d,]+\s% · marža [\d,]+\s%/)).toBeVisible()
    await overBezPretecenia(page)
    await overAxe(page, 'Nová položka s DPH')
    await panel.getByRole('button', { name: 'Pridať do cenníka' }).click()

    // panel založenej položky: nákup bez DPH 3,3333 €, marža pri predaji; v DB cena bez DPH
    const detail = panelSpravy(page, nazov)
    await expect(detail).toBeVisible()
    const suhrn = detail.locator('[data-rz="suhrn-ceny"]')
    await expect(suhrn).toContainText(/Nákup \/ MJ\s*3,3333\s€/)
    await expect(suhrn.locator('[data-rz="marza-predaja"]')).toHaveText(/· marža [\d,]+\s%/)
    await expect.poll(async () => (await cenaVDb(nazov))?.nakupMj).toBe('3.3333')

    // vlastná prirážka položky 25 % → marža 20 % naživo (neuloží sa)
    const prirazka = detail.locator('[data-rz="prirazka-polozky"]')
    await prirazka.getByRole('button', { name: 'Vlastná', exact: true }).click()
    await prirazka.getByLabel('Vlastná prirážka', { exact: true }).fill('25')
    expect(await textBezNb(prirazka.locator('[data-rz="nahlad-prirazky"]'))).toMatch(/– vlastná prirážka 25 % · marža 20 %\.$/)
    await overBezPretecenia(page)
    expect(chyby).toEqual([])
  })

  test('R1 – import s DPH: voľba predvolená podľa nastavenia, obe ceny v náhľade, prepnutie náhľad prepočíta, uloží bez DPH', async ({ page }, testInfo) => {
    test.slow()
    const chyby = sledujChyby(page)
    await nastavZadanieSDph(true)
    const z = znackaTestu(testInfo.project.name)
    const subor = ['Názov;Konfigurátor;MJ;Cenníková cena', `${PREDPONA} Estrich ${z};Podlaha;ks;4,10`, `${PREDPONA} Nivelák ${z};Podlaha;ks;14,19`].join('\r\n')

    await otvorSpravu(page, 'cennik')
    await pockajNaHydrataciu(page)
    const panel = await otvorImport(page)
    const volba = panel.getByRole('checkbox', { name: 'Ceny v súbore sú s DPH' })
    await expect(volba).toBeChecked()
    await overAxe(page, 'Import – výber súboru')
    await panel.locator('input[type="file"]').setInputFiles({ name: 'cennik-s-dph.csv', mimeType: 'text/csv', buffer: Buffer.from(subor, 'utf8') })

    const nahlad = panel.locator('[data-rz="nahlad-importu"]')
    const dph = nahlad.locator('[data-rz="dph-importu"]')
    await expect(dph).toBeVisible()
    expect(await textBezNb(dph)).toBe(`2 riadky majú ceny s DPH – uložia sa bez DPH (÷ 1,23): ${PREDPONA} Estrich ${z}: 4,10 € s DPH = 3,33 € bez DPH; ${PREDPONA} Nivelák ${z}: 14,19 € s DPH = 11,54 € bez DPH.`)
    await expect(nahlad.locator('[data-rz="import-nove"]')).toContainText(/cenník 3,3333\s€/)
    await overBezPretecenia(page)
    await overAxe(page, 'Import – náhľad s DPH')

    // prepnutie voľby: náhľad znova bez prepočtu, potom späť
    await volba.click()
    await expect(dph).toHaveCount(0)
    await expect(nahlad.locator('[data-rz="import-nove"]')).toContainText(/cenník 4,10\s€/)
    await volba.click()
    await expect(dph).toBeVisible()

    await panel.getByRole('button', { name: 'Použiť import' }).click()
    await expect(panel.locator('[data-rz="vysledok-importu"]')).toContainText(/Import je hotový: 2\snové položky, 2\snové ceny\./)
    await expect.poll(async () => (await cenaVDb(`${PREDPONA} Estrich ${z}`))?.cennikovaCena).toBe('3.3333')
    expect((await cenaVDb(`${PREDPONA} Nivelák ${z}`))?.cennikovaCena).toBe('11.5366')
    expect(chyby).toEqual([])
  })

  test('R2 – marža pri prirážke konfigurátora: Ceny a prirážky, zoznam konfigurátorov, Prirážka a zobrazenie', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorSpravu(page, 'ceny')
    await pockajNaHydrataciu(page)
    // spoločná prirážka naživo pri písaní
    const predvolena = page.getByLabel('Predvolená prirážka', { exact: true })
    await predvolena.fill('25')
    await expect(page.locator('#spolocne [data-rz="marza-pola"]')).toHaveText(/^marža z predaja 20\s%$/)
    await predvolena.fill('10')
    await expect(page.locator('#spolocne [data-rz="marza-pola"]')).toHaveText(/^marža z predaja 9,09\s%$/)
    // tabuľka konfigurátorov: marža pod každou prirážkou, naživo pri písaní
    const riadok = page.locator('[data-rz="prirazky-konfiguratorov"] [data-konfigurator="podlaha"]')
    const pole = riadok.getByLabel('Predvolená prirážka – Podlaha')
    const povodna = await pole.inputValue()
    await pole.fill('25')
    await expect(riadok.locator('[data-rz="marza-v-riadku"]').first()).toHaveText(/^marža 20\s%$/)
    await pole.press('Escape')
    await expect(pole).toHaveValue(povodna)

    // zoznam konfigurátorov
    await otvorSpravu(page, 'konfiguratory')
    await pockajNaHydrataciu(page)
    const zoznam = page.locator('[data-rz="zoznam-konfiguratorov"] [data-konfigurator="podlaha"]')
    const sirka = page.viewportSize()?.width ?? 1440
    if (sirka >= 768) await expect(zoznam.locator('[data-rz="marza-konfiguratora"]')).toHaveText(/^marža [\d,]+\s%$/)
    else await expect(zoznam).toContainText(/prirážka\s[\d,]+\s% · marža [\d,]+\s%/)
    await overAxe(page, 'Konfigurátory')

    // Prirážka a zobrazenie: marža naživo
    await otvorStranku(page, '/sprava/konfiguratory/podlaha?zalozka=prirazka')
    await pockajNaHydrataciu(page)
    const formular = page.locator('[data-rz="formular-prirazky"]')
    await formular.getByLabel('Predvolená prirážka', { exact: true }).fill('25')
    await expect(formular.locator('[data-rz="marza-pola"]').first()).toHaveText(/^marža z predaja 20\s%$/)
    await overBezPretecenia(page)
    await overAxe(page, 'Prirážka a zobrazenie')
    expect(chyby).toEqual([])
  })
})

test.describe('Admin – tmavý režim', () => {
  test.use({ ...prihlasenyAko('admin'), colorScheme: 'dark' })

  test.afterEach(async () => {
    await nastavZadanieSDph(false)
  })

  test('tma: Ceny a prirážky, formulár ceny s DPH a import bez porušení axe', async ({ page }) => {
    await nastavZadanieSDph(true)
    await otvorSpravu(page, 'ceny')
    await pockajNaHydrataciu(page)
    await expect(page.locator('[data-rz="zadanie-cien"]').getByRole('radio', { name: 's DPH', exact: true })).toBeChecked()
    await overAxe(page, 'Ceny a prirážky (tma)')

    await otvorSpravu(page, 'cennik')
    await pockajNaHydrataciu(page)
    await page.getByRole('button', { name: 'Pridať položku' }).click()
    const panel = panelSpravy(page, 'Nová položka')
    await panel.getByLabel('Konfigurátor', { exact: true }).selectOption('podlaha')
    await panel.getByLabel('Nákup s DPH / MJ', { exact: true }).fill('4,10')
    await expect(panel.locator('[data-rz="veta-dph"]')).toBeVisible()
    await overAxe(page, 'Nová položka s DPH (tma)')
    await page.keyboard.press('Escape')

    const imp = await otvorImport(page)
    await expect(imp.getByRole('checkbox', { name: 'Ceny v súbore sú s DPH' })).toBeChecked()
    await overAxe(page, 'Import (tma)')
    await overBezPretecenia(page)
  })
})
