import type { Locator, Page } from '@playwright/test'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny, PravidloSpotreby } from '../lib/kalkulacia/konfigurator/typy.ts'
import { otvorStranku } from './priprava/hydratacia'
import { cakajNaUlozenie, otvorZakazku, prihlasenyAko } from './priprava/k4'
import { overBezPretecenia, panelSpravy, sledujChyby } from './priprava/k4-sprava'
import { upracK7, zalozZakazkuSMiestnostami } from './priprava/k7'
import { editor, hlavickaDlazdice, otvorDynamicky, riadokVyskytu, vyskyty } from './priprava/k7-skladanie'
import { aktivnaDefinicia, obnovDefiniciu, zalohaDefinicie, type ZalohaDefinicie } from './priprava/k7-sprava'
import { expect, test } from './priprava/test'

/**
 * Editor konfigurátora – kolo k25, balík B2 (docs/KOLO-K25.md R3 – R8):
 * - **číslo pri práci (R5)** – v 01 číselný parameter s „Najmenej · Najviac · Predvolená“, veta mimo rozsahu a návrh pri
 *   poli; v 02 násobok „Podľa čísla pri práci“ s vetou; zákazka ukáže pole s predvolenou hodnotou;
 * - **raster (R6)** – rady profilov v mm, náhľad na miestnosti 5 × 4 m, smer a rozostup, „V rozpočte v jednotke
 *   spotreby“; uložené v m;
 * - **pásma výkonu (R7, R8)** – pri radiátore 03 pod „Ďalšie možnosti“, W, náhľad na šablónach, potrebný výkon na m³
 *   doplnený pri uložení a zmenený v boxe s návrhom pri poli;
 * - **cena z cenníka dodávateľa (R3)** – bez predvoľby, voľba sa uloží ako `cennikAkoNakup`.
 * Toky pri 1 440; obrazovky panelov pri každej šírke aj v tmavom režime bez pretečenia. Definície sa po teste vrátia.
 */

const PREDPONA = 'E2E K25 B2'
const KOD_01 = 'stavba-praca'
const KOD_02 = 'stavba-material'
const KOD_03 = 'zdravotechnika'
const adresa = (kod: string) => `/sprava/konfiguratory/${kod}?zalozka=dlazdice`
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok editora nezávisí od šírky okna')
const nb = (t: string | null) => (t ?? '').replace(/[  ]/g, ' ')
const dlazdicaDef = (def: DefiniciaKonfiguratora, id: string): Dlazdica => def.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).find((d) => d.id === id)!

async function otvorDlazdicu(page: Page, nazov: string): Promise<Locator> {
  await page.getByRole('button', { name: `Upraviť dlaždicu ${nazov}` }).first().click()
  const panel = panelSpravy(page, nazov)
  await expect(panel).toBeVisible()
  return panel
}

async function otvorRiadokMaterialu(panel: Locator, nazov: string): Promise<Locator> {
  await panel.getByRole('tab', { name: 'Riadky materiálu' }).click()
  const r = panel.locator(`[data-sucast="${nazov}"]`)
  await r.getByRole('button', { name: new RegExp(`^${nazov}`) }).click()
  await expect(r.locator('[data-rz="formular-spotreby"]')).toBeVisible()
  return r
}

async function otvorParameter(panel: Locator, nazov: string): Promise<Locator> {
  await panel.getByRole('tab', { name: 'Parametre' }).click()
  const p = panel.locator(`[data-parameter="${nazov}"]`)
  const hlavicka = p.getByRole('button', { name: new RegExp(`^${nazov}`) }).first()
  if ((await hlavicka.getAttribute('aria-expanded')) !== 'true') await hlavicka.click()
  return p
}

async function ulozDlazdicu(panel: Locator): Promise<void> {
  await panel.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
  await expect(panel.getByText(/^Dlaždica je uložená\./)).toBeVisible()
}

test.describe('Admin – editor konfigurátora (k25 B2)', () => {
  test.use(prihlasenyAko('admin'))
  let zalohy: ZalohaDefinicie[] = []

  test.beforeEach(async () => {
    zalohy = [await zalohaDefinicie(KOD_01), await zalohaDefinicie(KOD_02), await zalohaDefinicie(KOD_03)]
  })
  test.afterEach(async () => {
    await upracK7(PREDPONA)
    for (const z of zalohy) await obnovDefiniciu(z)
  })

  test('R5 – hrúbka číslom s rozsahom a návrhom (01), násobok „Podľa čísla pri práci“ (02), pole v zákazke', async ({ page }) => {
    iba1440()
    test.setTimeout(180_000)
    const chyby = sledujChyby(page)

    // 01 → Nivelizácia → nový číselný parameter s rozsahom
    await otvorStranku(page, adresa(KOD_01))
    const panel = await otvorDlazdicu(page, 'Nivelizácia')
    await panel.getByRole('tab', { name: 'Parametre' }).click()
    const novy = panel.locator('[data-rz="novy-parameter"]')
    await novy.getByLabel('Druh').selectOption('cislo')
    await novy.getByLabel('Názov').fill('Hrúbka presne')
    await novy.getByRole('button', { name: '+ Pridať parameter' }).click()
    const p = panel.locator('[data-parameter="Hrúbka presne"]')
    // nič predoznačené: rozsah prázdny, bez návrhov
    await expect(p.getByLabel('Najmenej')).toHaveValue('')
    await expect(p.getByLabel('Najviac')).toHaveValue('')
    await expect(p).toContainText('Návrhy pri poli (0)')
    await p.getByLabel('Jednotka', { exact: true }).fill('mm')
    await p.getByLabel('Najmenej').fill('1')
    await p.getByLabel('Najviac').fill('10')
    await p.getByLabel('Predvolená', { exact: true }).fill('12')
    await expect(p.locator('[data-rz="chyba-rozsahu"]')).toHaveText(/^Predvolená 12\smm je mimo 1 – 10\smm\.$/)
    await expect(panel.getByRole('button', { name: 'Uložiť dlaždicu' })).toHaveAttribute('aria-disabled', 'true')
    await p.getByLabel('Predvolená', { exact: true }).fill('3')
    await expect(p.locator('[data-rz="chyba-rozsahu"]')).toHaveCount(0)
    await expect(p.locator('[data-rz="veta-rozsahu"]')).toContainText(/Rozpočtár uvidí pri poli „1 – 10\smm“\./)
    await p.getByLabel('Hodnota').fill('2')
    await p.getByLabel('Kedy sa hodí').fill('tenká')
    await p.getByRole('button', { name: '+ Pridať návrh' }).click()
    await expect(p.locator('[data-rz="navrh-cisla"]')).toHaveText(/tenká 2\smm/)
    await overBezPretecenia(page)
    await ulozDlazdicu(panel)
    const d01 = (await aktivnaDefinicia(KOD_01)).definicia
    const hrubka = dlazdicaDef(d01, 'nivelizacia').parametre.find((x) => x.nazov === 'Hrúbka presne')!
    expect(hrubka).toMatchObject({ typ: 'cislo', jednotka: 'mm', predvolene: '3', min: '1', max: '10', navrhy: [{ hodnota: '2', popis: 'tenká' }] })

    // 02 → Materiál na nivelizáciu → násobok podľa čísla pri práci
    await otvorStranku(page, adresa(KOD_02))
    const p2 = await otvorDlazdicu(page, 'Materiál na nivelizáciu')
    const r = await otvorRiadokMaterialu(p2, 'Samonivelizačná hmota')
    const n = r.locator('[data-rz="nasobok"]').first()
    await n.getByLabel('1. násobok', { exact: true }).selectOption('cisloPrace')
    await expect(n.getByLabel('Číslo pri práci')).toHaveValue(hrubka.id)
    await expect(n.locator('[data-rz="veta-nasobku-cisla"]')).toHaveText(/^1,6\skg na m² × hrúbka presne \(mm\)$/)
    // náhľad ráta s predvolenou hrúbkou 3 mm (jadro)
    await expect(r.locator('[data-rz="veta-vypoctu"]')).toContainText(/10\sm² × 1,6\skg × 3\smm = 48\skg/)
    // cena pod vetou z jadra: „vychádza … € na m² · podľa spotreby … € na m² pri 1 mm“
    await expect(r.locator('[data-rz="cena-nahladu"]')).toContainText(/^vychádza \d+,\d{2}\s€ na m² · podľa spotreby \d+,\d{2}\s€ na m² pri 1\smm$/)
    await ulozDlazdicu(p2)
    const d02 = (await aktivnaDefinicia(KOD_02)).definicia
    const hmota = dlazdicaDef(d02, 'matNivelizacia').sucasti.find((s) => s.id === 'hmota')!.mnozstvo as PravidloSpotreby
    expect(hmota.nasobky[0]).toEqual({ druh: 'cisloPrace', parameter: hrubka.id, jednotka: 'mm' })

    // zákazka: Nivelizácia má pole hrúbky s predvolenou hodnotou, rozsahom a návrhom zo Správy (obrazovka B1)
    const id = await zalozZakazkuSMiestnostami(`${PREDPONA} hrúbka`)
    await otvorZakazku(page, id)
    await otvorDynamicky(page, 2)
    await hlavickaDlazdice(page, 'nivelizacia').click()
    await cakajNaUlozenie(page)
    const riadok = riadokVyskytu(vyskyty(page, 'nivelizacia').first())
    if ((await riadok.getAttribute('aria-expanded')) !== 'true') await riadok.click()
    const pole = editor(page).locator(`[data-rz="parameter-${hrubka.id}"]`)
    await expect(pole).toBeVisible()
    await expect(pole.locator('input')).toHaveValue('3')
    await expect(pole.locator('[data-rz="rozsah-cisla"]')).toHaveText(/^1 – 10\smm$/)
    await expect(pole.locator('[data-rz="navrh-cisla"]')).toHaveText('tenká 2')
    // návrh nie je predoznačený – klik vloží číslo
    await pole.locator('[data-rz="navrh-cisla"]').click()
    await expect(pole.locator('input')).toHaveValue('2')
    expect(chyby).toEqual([])
  })

  test('R6 – raster: rady profilov v mm, náhľad na miestnosti 5 × 4 m, smer, rozostup, riadok v bm; závesy', async ({ page }) => {
    iba1440()
    test.setTimeout(120_000)
    const chyby = sledujChyby(page)
    await otvorStranku(page, adresa(KOD_02))
    const panel = await otvorDlazdicu(page, 'Materiál na sadrokartónový strop')
    const r = await otvorRiadokMaterialu(panel, 'Nosné profily')
    await r.getByLabel('Počíta sa z').selectOption('r:dlzka')
    await r.getByLabel('Spotreba na 1 m', { exact: true }).fill('1')
    await expect(r.getByLabel('Rady idú pozdĺž')).toHaveValue('dlhsia')
    await expect(r.locator('[data-rz="rozostup-rastra"]')).toHaveValue('500')
    await expect(r.locator('[data-rz="od-steny-rastra"]')).toHaveValue('100')
    await expect(r.locator('[data-rz="rozostup-bodov"]')).toHaveCount(0)
    const veta = r.locator('[data-rz="veta-vypoctu"]')
    await expect(veta).toContainText(/^Miestnosť 5 × 4\sm: 9\sradov po 0,5\sm × 5\sm = 45\sm/)
    // pozdĺž kratšej strany a rozostup 600 mm: (5 − 0,2) ÷ 0,6 = 8 → 9 radov × 4 m
    await r.getByLabel('Rady idú pozdĺž').selectOption('kratsia')
    await expect(veta).toContainText(/11\sradov po 0,5\sm × 4\sm = 44\sm/)
    await r.locator('[data-rz="rozostup-rastra"]').fill('600')
    await expect(veta).toContainText(/9\sradov po 0,6\sm × 4\sm = 36\sm/)
    // riadok v jednotke spotreby: celé profily, riadok v m
    await r.getByLabel('V rozpočte', { exact: true }).selectOption('jednotke')
    await expect(r.getByLabel('Jednotka riadku')).toHaveValue('m')
    await expect(veta).toContainText(/ks po 4\sm = \d+\sm/)
    await overBezPretecenia(page)
    await ulozDlazdicu(panel)
    const d02 = (await aktivnaDefinicia(KOD_02)).definicia
    const cd = dlazdicaDef(d02, 'matSdkStrop').sucasti.find((s) => s.id === 'cd60')!
    expect(cd.mj).toBe('m')
    expect(cd.mnozstvo).toMatchObject({ zaklad: { druh: 'raster', smer: 'kratsia', rozostup: '0.6', odSteny: '0.1', meria: 'dlzka' }, spotreba: '1', riadokV: 'jednotke' })

    // nový riadok Závesy: body závesov, rozostup bodov 800 mm
    await panel.getByLabel('Nový riadok materiálu').fill('Závesy')
    await panel.getByRole('button', { name: '+ Pridať riadok materiálu' }).click()
    const z = panel.locator('[data-sucast="Závesy"]')
    await expect(z.locator('[data-rz="formular-spotreby"]')).toBeVisible()
    await z.getByLabel('Počíta sa z').selectOption('r:body')
    await expect(z.locator('[data-rz="rozostup-bodov"]')).toHaveValue('800')
    await expect(z.locator('[data-rz="veta-vypoctu"]')).toContainText(/9\sradov × 7\sks po 0,8\sm = 63\sks/)
    expect(chyby).toEqual([])
  })

  test('R7 – pásma potrebného výkonu pri radiátore (Ďalšie možnosti), W na m³ pri uložení a v boxe s návrhom', async ({ page }) => {
    iba1440()
    test.setTimeout(120_000)
    const chyby = sledujChyby(page)
    await otvorStranku(page, adresa(KOD_03))
    // bez pásiem výkonu je potrebný výkon pod „Ďalšie možnosti“ konfigurátora
    await expect(page.locator('[data-rz="dalsie-moznosti-konfiguratora"]')).toBeVisible()
    await expect(page.locator('[data-rz="potrebny-vykon"]')).toHaveCount(0)
    const panel = await otvorDlazdicu(page, 'Radiátor')
    const p = await otvorParameter(panel, 'Radiátor')
    await p.locator('[data-rz="dalsie-moznosti-parametra"]').getByRole('button', { name: /Ďalšie možnosti/ }).click()
    await expect(p.getByLabel('Navrhnúť typ podľa')).toHaveValue('')
    await p.getByLabel('Navrhnúť typ podľa').selectOption('vykon')
    await expect(p.locator('[data-rz="veta-vykonu"]')).toContainText(/40\sW na m³ \(predvolené – uloží sa s dlaždicou\)/)
    await expect(p.getByLabel('1. do')).toHaveValue('1000')
    await expect(p.locator('[data-rz="pasmo-plochy"]').first()).toContainText('W')
    await expect(p.locator('[data-rz="nahlad-pasiem"]')).toContainText(/Obývačka 52 m³ × 40 W = 2\s080 W →/)
    await overBezPretecenia(page)
    await ulozDlazdicu(panel)
    let d03 = (await aktivnaDefinicia(KOD_03)).definicia
    expect((dlazdicaDef(d03, 'radiator').parametre.find((x) => x.id === 'typ') as ParameterCeny).podlaPlochy).toMatchObject({ velicina: 'vykon', pasma: [{ do: '1000' }, { do: null }] })
    expect(d03.vykonNaM3).toEqual({ predvolene: '40', navrhy: [{ hodnota: '25', popis: 'novostavba' }, { hodnota: '35', popis: 'zateplený' }, { hodnota: '45', popis: 'nezateplený' }] })
    await panel.getByRole('button', { name: 'Zavrieť' }).click()

    // box „Potrebný výkon na m³“: predvolená 35 W a ďalší návrh
    const box = page.locator('[data-rz="potrebny-vykon"]')
    await expect(box).toContainText('Používajú ho pásma výkonu pri: Radiátor.')
    await box.getByLabel('Predvolený potrebný výkon').fill('35')
    await box.getByLabel('Hodnota').fill('30')
    await box.getByLabel('Kedy sa hodí').fill('po rekonštrukcii')
    await box.getByRole('button', { name: '+ Pridať návrh' }).click()
    await box.getByRole('button', { name: 'Uložiť' }).click()
    await expect(box.getByText(/^Uložené\./)).toBeVisible()
    await expect(page.locator('[data-rz="potrebny-vykon"]')).toContainText(/Predvolené v zákazke: 35\sW na m³ · novostavba 25 · zateplený 35 · nezateplený 45 · po rekonštrukcii 30\./)
    d03 = (await aktivnaDefinicia(KOD_03)).definicia
    expect(d03.vykonNaM3).toMatchObject({ predvolene: '35' })
    expect(d03.vykonNaM3?.navrhy).toHaveLength(4)
    expect(chyby).toEqual([])
  })

  test('R3 – cena z cenníka dodávateľa: nič predoznačené, „cenník − rabat je nákup“ sa uloží', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    await otvorStranku(page, adresa(KOD_02))
    const box = page.locator('[data-rz="cena-z-cennika"]')
    await expect(box.getByRole('radio', { name: /Predávam za cenníkovú cenu/ })).not.toBeChecked()
    await expect(box.getByRole('radio', { name: /Cenník − rabat je nákup/ })).not.toBeChecked()
    await expect(box).toContainText('Kým nevyberiete, platí prvé – predávam za cenníkovú cenu a zarábam rabat')
    await expect(box).toContainText('cenník 4,10 € · rabat 10 % → naša 3,69 € → predaj 4,06 € pri prirážke 10 %')
    // „predávam za cenníkovú“ = dnešné správanie, dokument sa nezmení
    await box.getByRole('radio', { name: /Predávam za cenníkovú cenu/ }).check()
    await box.getByRole('button', { name: 'Uložiť' }).click()
    await expect(box).toContainText('Nič sa nezmenilo.')
    expect((await aktivnaDefinicia(KOD_02)).definicia).not.toHaveProperty('cennikAkoNakup')
    await box.getByRole('radio', { name: /Cenník − rabat je nákup/ }).check()
    await box.getByRole('button', { name: 'Uložiť' }).click()
    await expect(box.getByText(/^Uložené\./)).toBeVisible()
    expect((await aktivnaDefinicia(KOD_02)).definicia.cennikAkoNakup).toBe(true)
    await otvorStranku(page, adresa(KOD_02))
    await expect(page.locator('[data-rz="cena-z-cennika"]').getByRole('radio', { name: /Cenník − rabat je nákup/ })).toBeChecked()
    expect(chyby).toEqual([])
  })
})

test.describe('Admin – obrazovky editora k25 pri každej šírke, svetlý aj tmavý režim', () => {
  test.use(prihlasenyAko('admin'))

  for (const tema of ['light', 'dark'] as const) {
    test(`raster, číslo s rozsahom a pásma výkonu bez pretečenia (${tema})`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.emulateMedia({ colorScheme: tema })
      const chyby = sledujChyby(page)
      await otvorStranku(page, adresa(KOD_02))
      await expect(page.locator('[data-rz="cena-z-cennika"]')).toBeVisible()
      await overBezPretecenia(page)
      const panel = await otvorDlazdicu(page, 'Materiál na sadrokartónový strop')
      const r = await otvorRiadokMaterialu(panel, 'Nosné profily')
      await r.getByLabel('Počíta sa z').selectOption('r:dlzka')
      await r.getByLabel('Spotreba na 1 m', { exact: true }).fill('1')
      await r.getByLabel('V rozpočte', { exact: true }).selectOption('jednotke')
      await expect(r.locator('[data-rz="raster-spotreby"]')).toBeVisible()
      await expect(r.locator('[data-rz="veta-vypoctu"]')).toContainText('Miestnosť 5 × 4')
      await overBezPretecenia(page)

      await otvorStranku(page, adresa(KOD_01))
      const p1 = await otvorDlazdicu(page, 'Nivelizácia')
      await p1.getByRole('tab', { name: 'Parametre' }).click()
      const novy = p1.locator('[data-rz="novy-parameter"]')
      await novy.getByLabel('Druh').selectOption('cislo')
      await novy.getByLabel('Názov').fill('Hrúbka omietky')
      await novy.getByRole('button', { name: '+ Pridať parameter' }).click()
      const p = p1.locator('[data-parameter="Hrúbka omietky"]')
      await p.getByLabel('Najmenej').fill('5')
      await p.getByLabel('Predvolená', { exact: true }).fill('2')
      await expect(p.locator('[data-rz="chyba-rozsahu"]')).toContainText('je menej ako najmenej 5')
      await overBezPretecenia(page)

      await otvorStranku(page, adresa(KOD_03))
      const p3 = await otvorDlazdicu(page, 'Radiátor')
      const pr = await otvorParameter(p3, 'Radiátor')
      await pr.locator('[data-rz="dalsie-moznosti-parametra"]').getByRole('button', { name: /Ďalšie možnosti/ }).click()
      await pr.getByLabel('Navrhnúť typ podľa').selectOption('objem')
      await expect(pr.locator('[data-rz="nahlad-pasiem"]')).toContainText('Obývačka 52 m³')
      await overBezPretecenia(page)
      expect(nb(await pr.locator('[data-rz="pasmo-plochy"]').first().textContent())).toContain('m³')
      expect(chyby).toEqual([])
    })
  }
})
