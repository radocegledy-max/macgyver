import type { Locator, Page } from '@playwright/test'
import { otvorStranku } from './priprava/hydratacia'
import { prihlasenyAko } from './priprava/k4'
import { overBezPretecenia, panelSpravy, sledujChyby } from './priprava/k4-sprava'
import { upracK7 } from './priprava/k7'
import { aktivnaDefinicia, definiciaRevizie, obnovDefiniciu, rozpocetZakazkyK7, zalohaDefinicie, type ZalohaDefinicie } from './priprava/k7-sprava'
import { dlazdica, KOD_02, rezerva, riadok, spotrebaRiadku, variant, zakazkaS02 } from './priprava/k13-sprava'
import { expect, test } from './priprava/test'

/**
 * Správa → Konfigurátory → 02 Stavba – materiál → **Dlaždice a voľby** (docs/KONFIGURATOR-MATERIAL.md §7): materiál
 * k práci ľudskou rečou – formulár spotreby s náhľadom vety výpočtu, spotreba a balenie pri variante, nová revízia
 * (stará zákazka ostane na svojej), nový riadok materiálu, nová skupina „Materiál k práci“ pre inú prácu, predvolená
 * rezerva, neplatná definícia = veta, Rozpočtár a Čitateľ editor nevidia. Definícia 02 sa po každom teste vráti zo
 * zálohy, zákazky „E2E K13 Správa“ sa upracú.
 */

const PREDPONA = 'E2E K13 Správa'
const ADRESA = `/sprava/konfiguratory/${KOD_02}?zalozka=dlazdice`
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
/** Text bez pevných medzier (čísla a balenia ich majú). */
const nb = (t: string | null) => (t ?? '').replaceAll(' ', ' ')

async function otvorSkupinu(page: Page, nazov: string): Promise<Locator> {
  await page.getByRole('button', { name: `Upraviť dlaždicu ${nazov}` }).click()
  const panel = panelSpravy(page, nazov)
  await expect(panel).toBeVisible()
  return panel
}

/** Otvorí riadok materiálu v záložke Riadky materiálu a vráti jeho obsah. */
async function otvorRiadok(panel: Locator, nazov: string): Promise<Locator> {
  await panel.getByRole('tab', { name: 'Riadky materiálu' }).click()
  const r = panel.locator(`[data-sucast="${nazov}"]`)
  await r.getByRole('button', { name: new RegExp(`^${nazov}`) }).click()
  await expect(r.locator('[data-rz="formular-spotreby"]')).toBeVisible()
  return r
}

const vety = async (r: Locator) => (await r.locator('[data-rz="veta-vypoctu"]').allTextContents()).map(nb)
/** Celá veta výpočtu – medzi číslom a jednotkou je pevná medzera (tá istá veta ako v zákazke, `textVypoctu`). */
const veta = (t: string) => new RegExp(`^${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll(' ', '\\s')}$`)

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))
  let zaloha: ZalohaDefinicie

  test.beforeEach(async () => {
    zaloha = await zalohaDefinicie(KOD_02)
  })
  test.afterEach(async () => {
    await upracK7(PREDPONA)
    await obnovDefiniciu(zaloha)
  })

  test('Obklad: spotreba a balenie flexibilného lepidla → náhľad vety → nová revízia; nový riadok so spotrebou', async ({ page }) => {
    test.setTimeout(90_000)
    const chyby = sledujChyby(page)
    const stara = await zakazkaS02(`${PREDPONA} stará ${test.info().project.name}`)
    const revizia1 = (await aktivnaDefinicia(KOD_02)).id

    await otvorStranku(page, ADRESA)
    await expect(page.locator('[data-krok-id]')).toHaveCount(6)
    await expect(page.locator('[data-dlazdica="Materiál na obklad stien"] [data-rz="cena-dlazdice"]')).toHaveText(/^Materiál k práci · 4\s+riadky$/)
    await expect(page.locator('[data-start] [data-rz="nahlad-startu"]').first()).toHaveText('Závisí od prác v zákazke')
    await overBezPretecenia(page)

    const panel = await otvorSkupinu(page, 'Materiál na obklad stien')
    await expect(panel.getByText('Ponúkne sa, keď je v zákazke práca')).toContainText('Obklad stien')
    const lep = await otvorRiadok(panel, 'Lepidlo na obklad')
    expect(await vety(lep)).toEqual([
      'Štandardné: Pri 10 m²: 10 m² × 4 kg = 40 kg + 10 % rezerva → 2 vrecia po 25 kg',
      'Flexibilné: Pri 10 m²: 10 m² × 5,5 kg = 55 kg + 10 % rezerva → 3 vrecia po 25 kg',
    ])
    // spotreba a balenie flexibilného lepidla – náhľad sa zmení hneď
    const flex = lep.locator('[data-variant="Flexibilné"]')
    await flex.getByLabel('Spotreba – Flexibilné').fill('6')
    await flex.getByLabel('Balenie – Flexibilné').fill('20')
    await expect(lep.locator('[data-rz="veta-vypoctu"]').nth(1)).toHaveText(veta('Flexibilné: Pri 10 m²: 10 m² × 6 kg = 60 kg + 10 % rezerva → 4 vrecia po 20 kg'))
    await overBezPretecenia(page)
    await panel.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
    await expect(panel.getByText(/^Dlaždica je uložená\. (Starú podobu si nechá|Zákazky s prázdnym konfigurátorom dostanú novú podobu)/)).toBeVisible()

    // nová revízia so zmenou; stará zákazka a jej revízia bez zmeny
    const aktivna = await aktivnaDefinicia(KOD_02)
    expect(aktivna).toMatchObject({ revizia: 2 })
    expect(aktivna.id).not.toBe(revizia1)
    expect(variant(aktivna.definicia, 'matObklad', 'lepidlo')?.volby.find((v) => v.id === 'flex')).toMatchObject({ spotreba: '6', balenie: '20' })
    expect(variant(await definiciaRevizie(revizia1), 'matObklad', 'lepidlo')?.volby.find((v) => v.id === 'flex')).toMatchObject({ spotreba: '5.5' })
    expect((await rozpocetZakazkyK7(stara)).moduly.find((m) => m.kod === KOD_02)?.konfig?.definiciaId).toBe(revizia1)

    // nový riadok materiálu so spotrebou z práce: 0,3 kg na m², vrece 5 kg, lepidlá a hmoty
    await panel.getByLabel('Nový riadok materiálu').fill('Škárovacia hmota')
    await panel.getByRole('button', { name: '+ Pridať riadok materiálu' }).click()
    const novy = panel.locator('[data-sucast="Škárovacia hmota"]')
    await expect(novy.locator('[data-rz="formular-spotreby"]')).toBeVisible()
    await novy.getByLabel('Spotreba na 1 m²').fill('0,3')
    await novy.getByLabel('Jednotka spotreby').fill('kg')
    await expect(novy.locator('[data-rz="jednotka-mimo-ciselnika"]')).toContainText('Jednotka „kg“ nie je v Správe')
    await novy.getByLabel('Predáva sa v baleniach').check()
    await novy.getByLabel('Veľkosť balenia').fill('5')
    await novy.getByLabel('Jednotka riadku').selectOption('vrece')
    await novy.getByLabel('Patrí medzi lepidlá, hmoty a farby').check()
    await expect(novy.locator('[data-rz="veta-vypoctu"]')).toHaveText(veta('Pri 10 m²: 10 m² × 0,3 kg = 3 kg + 10 % rezerva → 1 vrece po 5 kg'))
    await panel.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
    await expect(panel.getByText('Dlaždica je uložená.', { exact: true })).toBeVisible()
    const po = (await aktivnaDefinicia(KOD_02)).definicia
    expect(riadok(po, 'matObklad', 'Škárovacia hmota')).toMatchObject({ mj: 'vrece', znacky: ['hmota'], nazovRiadku: [{ material: true }, ' – obklad stien'] })
    expect(spotrebaRiadku(po, 'matObklad', 'Škárovacia hmota')).toMatchObject({ zaklad: { druh: 'mnozstvo' }, spotreba: '0.3', jednotka: 'kg', balenie: '5', rezerva: true })
    expect(chyby).toEqual([])
  })

  test('nová skupina „Materiál k práci“ pre plávajúcu podlahu a predvolená rezerva 15 %', async ({ page }) => {
    test.setTimeout(90_000)
    await otvorStranku(page, ADRESA)
    await page.getByRole('button', { name: 'Nová dlaždica v kroku Podlahy' }).click()
    const panel = panelSpravy(page, 'Nová dlaždica')
    await expect(panel).toBeVisible()
    // v kroku s materiálom k práci je nová dlaždica rovno materiál k práci, ktorá ho ešte nemá
    await expect(panel.getByLabel('Názov', { exact: true })).toHaveValue('Materiál na plávajúcu podlahu')
    await expect(panel.getByLabel('Zdroj množstva')).toHaveValue('zPrace')
    await expect(panel.getByLabel('Práca')).toHaveValue('stavba-praca:plavajuca')
    await expect(panel.locator('[data-rz="kde-je-praca"]')).toHaveText('Stavba – práca › Podlahy › Plávajúca podlaha · množstvo v m²')
    await panel.getByRole('tab', { name: 'Riadky materiálu' }).click()
    await panel.getByLabel('Nový riadok materiálu').fill('Podložka')
    await panel.getByRole('button', { name: '+ Pridať riadok materiálu' }).click()
    const r = panel.locator('[data-sucast="Podložka"]')
    await r.getByLabel('Spotreba na 1 m²').fill('1,1')
    await r.getByLabel('Jednotka spotreby').fill('m²')
    await expect(r.locator('[data-rz="veta-vypoctu"]')).toHaveText(veta('Pri 10 m²: 10 m² × 1,1 m² = 11 m² + 10 % rezerva → 12,10 m²'))
    await overBezPretecenia(page)
    await panel.getByRole('button', { name: 'Pridať dlaždicu' }).click()
    await expect(page.getByText('Dlaždica „Materiál na plávajúcu podlahu“ je uložená.')).toBeVisible()
    let def = (await aktivnaDefinicia(KOD_02)).definicia
    const nova = def.kroky.find((k) => k.id === 'podlahy')!.dlazdice.at(-1)!
    expect(nova).toMatchObject({ nazov: 'Materiál na plávajúcu podlahu', mnozstvo: { druh: 'zPrace', modul: 'stavba-praca', dlazdica: 'plavajuca', ak: null }, cena: { druh: 'ziadna' } })
    expect(spotrebaRiadku(def, nova.id, 'Podložka')).toMatchObject({ spotreba: '1.1', jednotka: 'm²', balenie: null })
    await expect(page.locator('[data-dlazdica="Materiál na plávajúcu podlahu"] [data-rz="cena-dlazdice"]')).toHaveText(/^Materiál k práci · 1\s+riadok$/)

    // Obklad → Varianty a rezerva → predvolená rezerva 15 % (náhľad vety ju hneď ukáže)
    await panelSpravy(page, 'Materiál na plávajúcu podlahu').getByRole('button', { name: 'Zavrieť' }).click()
    await expect(panelSpravy(page)).toHaveCount(0)
    const obklad = await otvorSkupinu(page, 'Materiál na obklad stien')
    await obklad.getByRole('tab', { name: 'Varianty a rezerva' }).click()
    await obklad.locator('[data-parameter="Rezerva"]').getByRole('button', { name: /^Rezerva/ }).click()
    await obklad.getByLabel('Predvolená rezerva').selectOption({ label: '15 %' })
    const pen = await otvorRiadok(obklad, 'Penetrácia')
    expect(await vety(pen)).toEqual(['Pri 10 m²: 10 m² × 0,15 l = 1,5 l + 15 % rezerva → 1 kanister po 5 l'])
    await obklad.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
    await expect(obklad.getByText('Dlaždica je uložená.', { exact: true })).toBeVisible()
    def = (await aktivnaDefinicia(KOD_02)).definicia
    expect(rezerva(def, 'matObklad')?.predvolena).toBe('r15')
    expect(dlazdica(def, 'matDlazba')?.parametre.find((p) => p.typ === 'rezerva')).toMatchObject({ predvolena: 'r10' })
  })

  test('neplatná definícia = veta: rezerva bez rezervy skupiny (editor), jednotka mimo číselníka (server)', async ({ page }) => {
    iba1440()
    await otvorStranku(page, ADRESA)
    const panel = await otvorSkupinu(page, 'Materiál na drážky po rozvodoch')
    const sadra = await otvorRiadok(panel, 'Sadra')
    await sadra.getByLabel('Počíta sa s rezervou').check()
    await expect(panel.locator('[data-rz="chyby-definicie"]')).toContainText('Murovanie a omietky › Materiál na drážky po rozvodoch › riadok Sadra: Riadok počíta s rezervou, ale materiál k práci rezervu nemá.')
    await expect(panel.getByRole('button', { name: 'Uložiť dlaždicu' })).toHaveAttribute('aria-disabled', 'true')
    await sadra.getByLabel('Počíta sa s rezervou').uncheck()
    await expect(panel.locator('[data-rz="chyby-definicie"]')).toHaveCount(0)
    // bez balenia je riadok v kg – číselník kg nemá: editor upozorní, server uloženie odmietne vetou
    await sadra.getByLabel('Predáva sa v baleniach').uncheck()
    await expect(sadra.locator('[data-rz="jednotka-mimo-ciselnika"]')).toBeVisible()
    await panel.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
    await expect(panel.getByText('Jednotka „kg“ nie je v Správe › Jednotky a miestnosti – pridajte ju tam alebo vyberte inú.')).toBeVisible()
    expect(spotrebaRiadku((await aktivnaDefinicia(KOD_02)).definicia, 'matDrazky', 'Sadra')).toMatchObject({ balenie: '5' })
  })
})

for (const rola of ['rozpoctar', 'citatel'] as const) {
  test.describe(rola === 'rozpoctar' ? 'Rozpočtár' : 'Čitateľ', () => {
    test.use(prihlasenyAko(rola))

    test('editor Dlaždice a voľby 02 nevidí', async ({ page }) => {
      await otvorStranku(page, ADRESA)
      await expect(page.getByText('Nemáte oprávnenie')).toBeVisible()
      await expect(page.getByRole('tab', { name: 'Dlaždice a voľby' })).toHaveCount(0)
      await expect(page.locator('[data-rz="dlazdice-a-volby"]')).toHaveCount(0)
    })
  })
}
