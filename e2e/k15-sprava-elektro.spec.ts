import type { Locator, Page } from '@playwright/test'
import { otvorStranku } from './priprava/hydratacia'
import { prihlasenyAko } from './priprava/k4'
import { overBezPretecenia, panelSpravy, sledujChyby } from './priprava/k4-sprava'
import { nastavVolbyModulu, upracK7 } from './priprava/k7'
import { aktivnaDefinicia, definiciaRevizie, obnovDefiniciu, rozpocetZakazkyK7, zalohaDefinicie, type ZalohaDefinicie } from './priprava/k7-sprava'
import { idZoZalohy, KOD_04, obnovCennik04, stav04, vlastnaPrirazka, vyplnZvycajnePocty, zakazkaS04, zalohaCennika04, zapniDlazdicu04, type ZalohaCennika04 } from './priprava/k15-sprava'
import { expect, test } from './priprava/test'

/**
 * Správa → Konfigurátory → 04 Elektroinštalácia (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6, §10.1 bod 11): Admin
 * v kroku Miestnosti zmení zvyčajný počet (kuchyňa 7 → 9 zásuviek) a náhľad sa prepočíta, uloží (nová revízia – stará
 * zákazka ostane), pri zásuvkách nastaví kábel „5 m na kus“ a pri rozvádzači ističe „1 na každých 5“; nová zákazka
 * („Vyplniť zvyčajné počty“) to ráta. Rýchly štart „podľa zvyčajných počtov“ s náhľadom a „Pridať iba keď“, odporúčanie
 * s „Pridá aj“ a podmienkou „jej voľba je“. Cenník 04: položka s vlastnou prirážkou 38 %, nová nákupná cena (predaj
 * ostáva s 38 %), hrebeň prepnutý na prirážku konfigurátora (15,40 €) – nová zákazka ráta Kompletnú 2 954,00 €.
 * Neplatná definícia = veta; Rozpočtár a Čitateľ editor nevidia. Definícia a cenník sa po každom teste vrátia.
 */

const PREDPONA = 'E2E K15 Správa'
const ADRESA = `/sprava/konfiguratory/${KOD_04}?zalozka=dlazdice`
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const nb = (t: string | null) => (t ?? '').replace(/[  ]/g, ' ')
const predpona = () => `${PREDPONA} ${test.info().project.name}`
const KRYT = 'Kryt zásuvky s clonkami'
const HREBEN = 'hrebeň prepojovací 1F'

async function otvorDlazdicu(page: Page, nazov: string): Promise<Locator> {
  await page.getByRole('button', { name: `Upraviť dlaždicu ${nazov}` }).click()
  const panel = panelSpravy(page, nazov)
  await expect(panel).toBeVisible()
  return panel
}

/** Otvorí riadok v záložke „Z čoho sa skladá“ a vráti ho. */
async function otvorRiadok(panel: Locator, nazov: string): Promise<Locator> {
  await panel.getByRole('tab', { name: 'Z čoho sa skladá' }).click()
  const r = panel.locator(`[data-sucast="${nazov}"]`)
  await r.getByRole('button', { name: new RegExp(`^${nazov}`) }).click()
  await expect(r.getByLabel('Názov (prepínač v zákazke)')).toBeVisible()
  return r
}

/** Počet zásuviek z náhľadu zvyčajných počtov („…: 27 zásuviek, …“). */
async function zasuviekVNahlade(panel: Locator): Promise<number> {
  const t = nb(await panel.locator('[data-rz="nahlad-zvycajnych"]').textContent())
  const m = /: (\d+) zásuviek/.exec(t)
  expect(m, t).not.toBeNull()
  return Number(m![1])
}

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))
  let zaloha: ZalohaDefinicie
  let cennik: ZalohaCennika04

  test.beforeEach(async () => {
    zaloha = await zalohaDefinicie(KOD_04)
    cennik = await zalohaCennika04([KRYT, HREBEN])
  })
  test.afterEach(async () => {
    await upracK7(predpona())
    await obnovCennik04(cennik)
    await obnovDefiniciu(zaloha)
  })

  test('krok Miestnosti: kuchyňa 7 → 9 zásuviek → nová revízia; kábel 5 m na kus, ističe 1 na každých 5 → nová zákazka to ráta', async ({ page }) => {
    test.setTimeout(180_000)
    const chyby = sledujChyby(page)
    const stara = await zakazkaS04(`${predpona()} stará`)
    const revizia1 = (await aktivnaDefinicia(KOD_04)).id

    // odkaz „Zvyčajné počty“ zo zákazky vedie rovno na panel kroku s mriežkou
    await otvorStranku(page, `${ADRESA}&krok=miestnosti`)
    const krok = panelSpravy(page, 'Miestnosti')
    await expect(krok).toBeVisible()
    await expect(krok.getByRole('button', { name: 'Mriežka miestností' })).toHaveAttribute('aria-pressed', 'true')
    const matica = krok.locator('[data-rz="matica-zvycajnych"]')
    await expect(matica.locator('[data-typ="kuchyna"]')).toContainText('Kuchyňa')
    await expect(matica.locator('[data-typ="ina"]')).toContainText('Iná miestnosť')
    await expect(krok.getByText('Pre miestnosť platí prvý typ, ktorý má.', { exact: false })).toBeVisible()
    const bunka = krok.getByLabel('Zásuvky – kuchyňa', { exact: true })
    await expect(bunka).toHaveValue('7')
    const pred = await zasuviekVNahlade(krok)
    await bunka.fill('9')
    await expect.poll(() => zasuviekVNahlade(krok)).toBe(pred + 2)
    await expect(krok.locator('[data-rz="chyby-definicie"]')).toHaveCount(0)
    await overBezPretecenia(page)
    await krok.getByRole('button', { name: 'Uložiť krok' }).click()
    await expect(krok.getByText(/^Krok je uložený\. (Starú podobu si nechá|Zákazky s prázdnym konfigurátorom dostanú novú podobu)/)).toBeVisible()
    const r2 = await aktivnaDefinicia(KOD_04)
    expect(r2.revizia).toBe(2)
    expect(r2.definicia.kroky[0]!.dlazdice.find((d) => d.id === 'zasuvky')!.zvycajne!.pravidla.find((p) => p.znacka === 'kuchyna')!.pocet).toBe('9')
    expect((await definiciaRevizie(revizia1)).kroky[0]!.dlazdice.find((d) => d.id === 'zasuvky')!.zvycajne!.pravidla.find((p) => p.znacka === 'kuchyna')!.pocet).toBe('7')
    expect((await rozpocetZakazkyK7(stara)).moduly.find((m) => m.kod === KOD_04)?.konfig?.definiciaId).toBe(revizia1)
    await krok.getByRole('button', { name: 'Zavrieť' }).click()

    // Zásuvky → „Ako sa to volá“ a kábel 4 → 5 m na kus
    const zasuvky = await otvorDlazdicu(page, 'Zásuvky')
    await expect(zasuvky.locator('[data-rz="tvary-veci"]').getByLabel('Pri 5 a viac')).toHaveValue('zásuviek')
    const kabel = await otvorRiadok(zasuvky, 'Kábel k zásuvke')
    const naKus = kabel.locator('[data-rz="pocet-na-kus"]')
    await expect(naKus).toHaveValue('4')
    await expect(kabel.getByText('m na kus', { exact: true })).toBeVisible()
    await expect(kabel.locator('[data-rz="cislo-v-zakazke"] input')).toBeChecked()
    await naKus.fill('5')
    await expect(kabel.getByRole('button', { name: /^Kábel k zásuvke/ })).toContainText(/5\sm na kus · iba keď Čo sa robí je Nový vývod/)
    await overBezPretecenia(page)
    await zasuvky.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
    await expect(zasuvky.getByText('Dlaždica je uložená.', { exact: true })).toBeVisible()
    await zasuvky.getByRole('button', { name: 'Zavrieť' }).click()

    // Nový rozvádzač → ističe zásuvkových okruhov „1 na každé 4“ → 5
    const rozvadzac = await otvorDlazdicu(page, 'Nový rozvádzač')
    const istice = await otvorRiadok(rozvadzac, 'Ističe zásuvkových okruhov')
    const pravidlo = istice.locator('[data-rz="pravidlo-kusov-dlazdic"]')
    await expect(pravidlo.getByRole('button', { name: 'Rátať kusy vecí' })).toHaveAttribute('aria-pressed', 'true')
    await expect(pravidlo.locator('[data-rz="delitel"]')).toHaveValue('4')
    await pravidlo.locator('[data-rz="delitel"]').fill('5')
    await expect(istice.getByRole('button', { name: /^Ističe zásuvkových okruhov/ })).toContainText('1 na každých 5 · kusy so značkou zasuvka')
    await overBezPretecenia(page)
    await rozvadzac.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
    await expect(rozvadzac.getByText('Dlaždica je uložená.', { exact: true })).toBeVisible()
    await rozvadzac.getByRole('button', { name: 'Zavrieť' }).click()

    const def = (await aktivnaDefinicia(KOD_04)).definicia
    const sucast = (dl: string, s: string) => def.kroky.flatMap((k) => k.dlazdice).find((d) => d.id === dl)!.sucasti.find((x) => x.id === s)!.mnozstvo
    expect(sucast('zasuvky', 'kabel')).toEqual({ druh: 'hlavne', krat: '5' })
    expect(sucast('rozvadzac', 'b16')).toMatchObject({ druh: 'kusyDlazdic', znacka: 'zasuvka', delitel: '5' })

    // nová zákazka: „Vyplniť zvyčajné počty“ dá kuchyni 9 zásuviek (spolu 27), kábel 27 × 5 m, ističe ⌈27 ÷ 5⌉
    const nova = await zakazkaS04(`${predpona()} nová`)
    await vyplnZvycajnePocty(nova)
    await zapniDlazdicu04(nova, 'rozvadzac')
    const s = await stav04(nova)
    expect(s.kusy('zasuvky', 'm2')).toBe('9')
    expect(s.riadok('CYKY 3Cx2,5')?.mnozstvo).toBe('135')
    expect(s.riadok('B16')?.mnozstvo).toBe('6')
    expect(chyby).toEqual([])
  })

  test('rýchly štart „podľa zvyčajných počtov“ s náhľadom a „Pridať iba keď“; odporúčanie „Pridá aj“ a „jej voľba je …“', async ({ page }) => {
    test.setTimeout(120_000)
    const chyby = sledujChyby(page)
    await otvorStranku(page, ADRESA)
    await expect(page.locator('[data-start="Kompletná elektroinštalácia bytu"] [data-rz="nahlad-startu"]')).toHaveText(/^\d+\spoložiek · [\d\s]+ €$/)
    await page.getByRole('button', { name: 'Upraviť rýchly štart Kompletná elektroinštalácia bytu' }).click()
    const start = panelSpravy(page, 'Kompletná elektroinštalácia bytu')
    await expect(start).toBeVisible()
    await expect(start.locator('[data-rz="nahlad-startu-panel"]')).toHaveText(/^\d+\spoložiek · [\d\s]+ € bez DPH · na \d+\smiestnostiach zo šablóny$/)
    const zas = start.locator('[data-vyskyt="Zásuvky"]')
    await expect(zas.getByLabel('Kde', { exact: true })).toHaveValue('zvycajne')
    await expect(zas.getByRole('button', { name: 'Vo všetkých' })).toHaveAttribute('aria-pressed', 'true')
    await expect(zas.locator('[data-rz="nahlad-vyskytu"]')).toHaveText(/^Na šablóne miestností: \d+\s?ks – /)
    const skrinka = start.locator('[data-vyskyt="Skrinka pre dátové rozvody"]')
    await expect(skrinka.locator('[data-rz="iba-ked-zaskrtnutie"] input')).toBeChecked()
    await expect(skrinka.locator('[data-prvok="Internet"]')).toBeVisible()
    await overBezPretecenia(page)
    await start.getByRole('button', { name: 'Zavrieť' }).click()

    // Kuchyňa s doskou: iba v miestnostiach so značkou kuchyna, veta bez miesta
    await page.getByRole('button', { name: 'Upraviť rýchly štart Kuchyňa s indukčnou doskou' }).click()
    const kuchyna = panelSpravy(page, 'Kuchyňa s indukčnou doskou')
    await expect(kuchyna.locator('[data-rz="veta-bez-miesta"]')).toHaveValue('Zákazka nemá kuchyňu.')
    await expect(kuchyna.locator('[data-vyskyt="Zásuvky"]').getByRole('button', { name: 'Iba vo vybraných' })).toHaveAttribute('aria-pressed', 'true')
    await kuchyna.getByRole('button', { name: 'Zavrieť' }).click()

    // krok Sekanie: drážkovanie „Pridá aj“ pokládku; súhrn riadkov „Káble sa rátajú samy“
    await page.getByRole('button', { name: 'Upraviť krok Sekanie a príprava' }).click()
    const sekanie = panelSpravy(page, 'Sekanie a príprava')
    await expect(sekanie.locator('[data-rz="prida-aj"] [data-rz="prida-aj-dlazdica"]')).toHaveValue('pokladka')
    await expect(sekanie.locator('[data-rz="suhrn-zaskrtnutie"] input')).toBeChecked()
    await expect(sekanie.getByLabel('Nadpis boxu')).toHaveValue('Káble sa rátajú samy')
    await overBezPretecenia(page)
    await sekanie.getByRole('button', { name: 'Zavrieť' }).click()
    await expect(page.locator('[data-krok-id="sekanie"] [data-rz="odporucanie-kroku"]')).toContainText('pridá aj Pokládka kabeláže do drážok')

    // krok Rozvádzač: odporúčanie rozvádzača iba pri novom vývode – zásuvky s voľbou „Nový vývod“
    await page.getByRole('button', { name: 'Upraviť krok Rozvádzač a prívod' }).click()
    const rozv = panelSpravy(page, 'Rozvádzač a prívod')
    const odp = rozv.locator('[data-rz="odporucanie"]').first()
    await expect(odp.locator('[data-prvok="Zásuvky"]')).toContainText('Čo sa robí je Nový vývod')
    await odp.locator('[data-prvok="Zásuvky"]').getByRole('button', { name: /^voľba/ }).click()
    const volba = odp.locator('[data-rz="volba-dlazdice"]')
    await expect(volba.getByRole('button', { name: 'Keď…' })).toHaveAttribute('aria-pressed', 'true')
    await expect(volba.getByLabel('Nový vývod')).toBeChecked()
    await overBezPretecenia(page)
    expect(chyby).toEqual([])
  })

  test('Cenník 04: vlastná prirážka 38 %, nová nákupná cena ju zachová; hrebeň na prirážku konfigurátora → nová zákazka 2 954,00 €', async ({ page }) => {
    test.setTimeout(180_000)
    const chyby = sledujChyby(page)
    const kryt = idZoZalohy(cennik, KRYT)
    const hreben = idZoZalohy(cennik, HREBEN)
    const cennikovaAdresa = (id: string) => `/sprava/konfiguratory/${KOD_04}?zalozka=polozky&polozka=${id}`

    // hrebeň: vlastná prirážka 120 % (30,80 €) → podľa konfigurátora (15,40 €)
    await otvorStranku(page, cennikovaAdresa(hreben))
    let panel = panelSpravy(page, HREBEN)
    await expect(panel.locator('[data-rz="popis-predaja"]')).toHaveText('Predaj / MJ – vlastná prirážka 120 %')
    await expect(panel.locator('[data-rz="suhrn-ceny"]')).toContainText(/30,80\s€/)
    const prirazka = panel.locator('[data-rz="prirazka-polozky"]')
    await expect(prirazka.getByRole('button', { name: 'Vlastná' })).toHaveAttribute('aria-pressed', 'true')
    await expect(prirazka.locator('[data-rz="vlastna-prirazka"]')).toHaveValue('120')
    await prirazka.getByRole('button', { name: /^Podľa konfigurátora/ }).click()
    await expect(prirazka.locator('[data-rz="nahlad-prirazky"]')).toContainText(/bude 15,40\s€ – prirážka konfigurátora 10\s%/)
    await overBezPretecenia(page)
    await prirazka.getByRole('button', { name: 'Uložiť prirážku' }).click()
    await expect(prirazka.getByText('Prirážka je uložená – položka sa ráta prirážkou konfigurátora.')).toBeVisible()
    await expect(panel.locator('[data-rz="popis-predaja"]')).toHaveText('Predaj / MJ pri prirážke 10 %')
    await expect(panel.locator('[data-rz="suhrn-ceny"]')).toContainText(/15,40\s€/)
    expect(await vlastnaPrirazka(hreben)).toBeNull()
    // nová zákazka ráta hrebeň 15,40 € – Kompletná 2 954,00 €
    const nova = await zakazkaS04(`${predpona()} hrebeň`)
    await nastavVolbyModulu(nova, KOD_04, 'kompletna')
    const s = await stav04(nova)
    expect(s.suma).toBe('2954.00')
    expect(s.snimka(hreben)).toBeUndefined()

    // kryt zásuvky: vlastná prirážka 38 %, nová nákupná cena 1,00 € → predaj 1,38 €
    await otvorStranku(page, cennikovaAdresa(kryt))
    panel = panelSpravy(page, KRYT)
    await expect(panel.locator('[data-rz="popis-predaja"]')).toHaveText('Predaj / MJ – vlastná prirážka 38 %')
    await expect(panel.locator('[data-rz="suhrn-ceny"]')).toContainText(/1,2112\s€/)
    await panel.getByRole('button', { name: 'Zmeniť cenu' }).click()
    await panel.getByLabel('Nákup / ks', { exact: true }).fill('1')
    await expect(panel.locator('[data-rz="nova-cena"]')).toContainText(/Predaj bude 1,38\s€ – vlastná prirážka 38\s% ostáva\./)
    await overBezPretecenia(page)
    await panel.getByRole('button', { name: 'Uložiť cenu' }).click()
    await expect(panel.getByText(/^Nová cena je uložená/)).toBeVisible()
    await expect(panel.locator('[data-rz="suhrn-ceny"]')).toContainText(/1,38\s€/)
    await expect(panel.locator('[data-rz="popis-predaja"]')).toHaveText('Predaj / MJ – vlastná prirážka 38 %')
    expect(await vlastnaPrirazka(kryt)).toBe('0.3800000000')
    // história cien: predaj pri vlastnej prirážke pri každom zázname
    await panel.getByRole('button', { name: /^História cien/ }).click()
    await expect(panel.locator('[data-rz="historia-cien"] tbody tr[data-cena]').first()).toContainText(/1,38\s€/)
    await expect(panel.locator('[data-rz="historia-cien"] tbody tr[data-cena]').nth(1)).toContainText(/1,2112\s€/)
    // nová zákazka dostane predaj 1,38 € v snímke
    const druha = await zakazkaS04(`${predpona()} kryt`)
    await nastavVolbyModulu(druha, KOD_04, 'kompletna')
    expect((await stav04(druha)).snimka(kryt)).toBe('1.38')
    expect(chyby).toEqual([])
  })

  test('neplatná definícia = veta: prázdna „Iná miestnosť“, sadra bez krabíc; uložiť sa nedá', async ({ page }) => {
    iba1440()
    await otvorStranku(page, `${ADRESA}&krok=miestnosti`)
    const krok = panelSpravy(page, 'Miestnosti')
    await krok.getByLabel('Zásuvky – iná miestnosť', { exact: true }).fill('')
    await expect(krok.locator('[data-rz="chyby-definicie"]')).toContainText('Opravte označené čísla.')
    await expect(krok.getByRole('button', { name: 'Uložiť krok' })).toHaveAttribute('aria-disabled', 'true')
    await krok.getByLabel('Zásuvky – iná miestnosť', { exact: true }).fill('1')
    await expect(krok.locator('[data-rz="chyby-definicie"]')).toHaveCount(0)
    await krok.getByRole('button', { name: 'Zavrieť' }).click()

    const pomocny = await otvorDlazdicu(page, 'Pomocný materiál')
    const sadra = await otvorRiadok(pomocny, 'Sadra')
    const znacka = sadra.locator('[data-rz="znacka-riadkov"]')
    await znacka.getByRole('combobox', { name: 'Pridať značku – Značka riadkov, ktoré sa rátajú' }).fill('sadrokarton')
    await znacka.getByRole('button', { name: 'Pridať značku – Značka riadkov, ktoré sa rátajú' }).click()
    await expect(pomocny.locator('[data-rz="chyby-definicie"]')).toContainText('Na záver › Pomocný materiál › súčasť Sadra: Značku riadku „sadrokarton“ nemá žiadna súčasť')
    await expect(pomocny.getByRole('button', { name: 'Uložiť dlaždicu' })).toHaveAttribute('aria-disabled', 'true')
  })
})

for (const rola of ['rozpoctar', 'citatel'] as const) {
  test.describe(rola === 'rozpoctar' ? 'Rozpočtár' : 'Čitateľ', () => {
    test.use(prihlasenyAko(rola))

    test('editor Dlaždice a voľby 04 nevidí', async ({ page }) => {
      await otvorStranku(page, `${ADRESA}&krok=miestnosti`)
      await expect(page.getByText('Nemáte oprávnenie')).toBeVisible()
      await expect(page.locator('[data-rz="dlazdice-a-volby"]')).toHaveCount(0)
      await expect(page.locator('[data-rz="matica-zvycajnych"]')).toHaveCount(0)
    })
  })
}

test.describe('Rozpočtár v cenníku', () => {
  test.use(prihlasenyAko('rozpoctar'))

  test('vidí údaj „vlastná prirážka 38 %“, pole Prirážka nie', async ({ page }) => {
    const z = await zalohaCennika04([KRYT])
    await otvorStranku(page, `/sprava/cennik?modul=${KOD_04}&polozka=${idZoZalohy(z, KRYT)}`)
    const panel = panelSpravy(page, KRYT)
    await expect(panel.locator('[data-rz="popis-predaja"]')).toHaveText('Predaj / MJ – vlastná prirážka 38 %')
    await expect(panel.locator('[data-rz="prirazka-polozky"]')).toHaveCount(0)
  })
})
