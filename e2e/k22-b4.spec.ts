import type { Page } from '@playwright/test'
import { zapniDlazdicu } from '../lib/konfigurator/dynamicky/akcie.ts'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, upracZakazky } from './priprava/k4'
import { otvorPonuku } from './priprava/k4-ponuka'
import { bezPretecenia } from './priprava/k4-kroky12'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami, type KontextVolieb, type MiestnostE2e } from './priprava/k7'
import { hlavickaDlazdice, lista, otvorDynamicky } from './priprava/k7-skladanie'
import { stavModulu } from './priprava/k17-agent'
import { expect, test } from './priprava/test'

/**
 * Kolo k22, balík B4 (docs/KOLO-K22.md §4, R6) na zákazke s ručnou miestnosťou „Šatník“ (bez druhu):
 * - B1 – veta „Šatník nemá druh miestnosti …“ iba pri výbere do izieb (11 Celý byt), nie pri štarte pre kúpeľňu (01),
 *   kuchyňu (04) ani chodbu a kúpeľňu (08); 01 Kompletná povie, že počet dverí z návrhu Šatník neráta, a veta pri počte
 *   dverí povie, ktoré miestnosti ráta;
 * - B5 – odporúčanie „Pridať posuvné dvere“ (11) povie, že idú do Kúpeľne, ktorá už má otočné dvere, oznam to zopakuje
 *   s Vrátiť; kazetová klimatizácia (17) do Obývačky vedľa nástennej – oznam s Vrátiť; miesto sa nemení;
 * - B6 – veta o prívode má „Otvoriť konfigurátor Elektroinštalácia“, panel Agent aj Kontrola pred odoslaním hlásia
 *   klimatizáciu bez prívodu a kazetovú bez podhľadu; s podhľadom v Stavbe – práca bod zmizne.
 * Zákazky zakladá test priamo v databáze a po sebe ich uprace. Desk 1 440 a mobil 390.
 */

const ZAKLAD = 'K22 B4'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`))
const SNIMKY = 'podklady/k22/b4/snimky'

test.describe.configure({ mode: 'serial' })

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
})

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
})

/** Miestnosti ukážky so značkami šablón firmy (Spálňa `spalna`, Chodba `chodba`) a ručný „Šatník“ bez druhu (m8). */
const MIESTNOSTI: MiestnostE2e[] = [
  ...MIESTNOSTI_UKAZKY.map((m) => (m.nazov === 'Spálňa' ? { ...m, znacky: [...m.znacky, 'spalna'] } : m.nazov === 'Chodba' ? { ...m, znacky: ['chodba'] } : m)),
  { nazov: 'Šatník', dlzka: '2', sirka: '1.6', vyska: null, dvere: 1, okna: 0, znacky: [] },
]
const KOD_08 = 'kovovyroba'
const KOD_11 = 'dvere'
const KOD_17 = 'klimatizacie'

const panel = (page: Page) => page.getByRole('dialog', { name: 'Agent' })
const karta = (page: Page, id: string) => page.locator(`[data-rz="rychly-start"][data-start="${id}"]`)
const zapni = (id: string) => (konfig: Parameters<typeof zapniDlazdicu>[1], k: KontextVolieb) => zapniDlazdicu({ definicia: k.definicia, miestnosti: k.rozpocet.miestnosti, vypocet: k.rozpocet.vypocetMiestnosti, noveId: k.noveId }, konfig, id).konfig

async function otvorPanel(page: Page): Promise<void> {
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  await expect(panel(page)).toBeVisible()
}

// ---------------------------------------------------------------------------------------------------------------
// B1
// ---------------------------------------------------------------------------------------------------------------

test('B1: veta o Šatníku iba pri výbere do izieb; Kompletná povie, že počet dverí ho neráta, a pri počte ktoré miestnosti ráta', async ({ page }, testInfo) => {
  test.setTimeout(180_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} B1`, testInfo), MIESTNOSTI, ['stavba-praca', 'elektroinstalacia', KOD_08, KOD_11])
  await otvorZakazku(page, id)

  // 01: štart pre kúpeľňu Šatník nespomína; Kompletná povie počet
  await otvorDynamicky(page)
  await expect(karta(page, 'kupelna').locator('[data-rz="start-nepridane"]')).toHaveCount(0)
  const veta = 'Šatník nemá druh – v počte Interiérové dvere (6) sa neráta. Druh nastavíte vo Výmerách'
  await expect(karta(page, 'kompletna').locator('[data-rz="start-nepridane"]')).toHaveText(obsahuje(veta))
  await page.screenshot({ path: `${SNIMKY}/e2e-b1-starty-${testInfo.project.name}.png` })
  await karta(page, 'kompletna').click()
  await expect(lista(page).oznam).toContainText(obsahuje(`Nastavené: Kompletná rekonštrukcia bytu. ${veta}.`))
  await cakajNaUlozenie(page)

  // krok Dvere: pri počte „podľa miestností: 6“ veta, ktoré miestnosti ráta a že Šatník nie
  await otvorDynamicky(page, 3)
  const pri = page.locator('[data-rz="dlazdica"][data-dlazdica="intDvere"] [data-rz="navrh-bez-druhu"]')
  await expect(pri).toHaveText(obsahuje('Rátajú sa: Obývačka, Kuchyňa, Spálňa, Detská izba, Kúpeľňa a WC. Šatník nemá druh – neráta sa. Druh nastavíte vo Výmerách.'))
  await expect(page.locator('[data-rz="dlazdica"][data-dlazdica="intDvere"] [data-rz="navrh-mnozstva"]')).toHaveText(obsahuje('podľa miestností: 6'))
  await pri.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${SNIMKY}/e2e-b1-dvere-${testInfo.project.name}.png` })
  await bezPretecenia(page)

  // 04 Kuchyňa s indukčnou doskou a 08 Háčiky do chodby a kúpeľne: veta nie je; 11 Celý byt (do izieb): je
  await otvorDynamicky(page, undefined, 'elektroinstalacia')
  await expect(karta(page, 'kuchyna')).not.toContainText('Šatník')
  await otvorDynamicky(page, undefined, KOD_08)
  await expect(karta(page, 'haciky')).not.toContainText('Šatník')
  await otvorDynamicky(page, undefined, KOD_11)
  const vynechava = 'Šatník nemá druh – štart ju vynecháva. Druh nastavíte vo Výmerách'
  await expect(karta(page, 'byt').locator('[data-rz="start-nepridane"]')).toHaveText(obsahuje(vynechava))
  // panel Agent: názov štartu – tá istá veta
  await otvorPanel(page)
  await panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' }).fill('dvere v celom byte')
  await panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' }).press('Enter')
  await expect(panel(page).locator('[data-rz="cmd-stav"] [data-rz="cmd-res"]')).toContainText(obsahuje(vynechava))
  await cakajNaUlozenie(page)
})

// ---------------------------------------------------------------------------------------------------------------
// B5
// ---------------------------------------------------------------------------------------------------------------

test('B5: posuvné dvere z odporúčania – kam a čo tam už je, oznam s Vrátiť; kazetová vedľa nástennej', async ({ page }, testInfo) => {
  test.setTimeout(180_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} B5`, testInfo), MIESTNOSTI, ['stavba-praca', KOD_11, KOD_17])
  await nastavVolbyModulu(id, 'stavba-praca', zapni('puzdro'))
  await nastavVolbyModulu(id, KOD_11, 'byt')
  await nastavVolbyModulu(id, KOD_17, 'obyvackaSpalna')
  await otvorZakazku(page, id)

  await otvorDynamicky(page, 2, KOD_11)
  const odp = page.locator('[data-rz="odporucanie"][data-dlazdica="posuvne"]')
  await expect(odp.locator('[data-rz="odporucanie-miesto"]')).toHaveText('Do miestnosti Kúpeľňa – Kúpeľňa už má otočné dvere.')
  await odp.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${SNIMKY}/e2e-b5-odporucanie-${testInfo.project.name}.png` })
  await odp.locator('[data-rz="pridat-odporucanie"]').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText(obsahuje('Pridané: Posuvné dvere do púzdra, do miestnosti Kúpeľňa – Kúpeľňa už má otočné dvere'))
  // miesto sa nemení: posuvné dvere sú v Kúpeľni (m5)
  const posuvne = (await stavModulu(id, KOD_11)).konfig?.dlazdice.posuvne?.vyskyty.flatMap((v) => Object.keys(v.rozmiestnenie?.miestnosti ?? {}))
  expect(posuvne).toEqual(['m5'])
  await page.screenshot({ path: `${SNIMKY}/e2e-b5-oznam-${testInfo.project.name}.png` })
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await expect(hlavickaDlazdice(page, 'posuvne')).toHaveAttribute('aria-pressed', 'false')

  // 17: kazetová klimatizácia ide do Obývačky, kde už je nástenná
  await otvorDynamicky(page, undefined, KOD_17)
  await hlavickaDlazdice(page, 'kazeta').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText(obsahuje('Pridané: Kazetová klimatizácia, do miestnosti Obývačka – Obývačka už má klimatizáciu'))
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await expect(hlavickaDlazdice(page, 'kazeta')).toHaveAttribute('aria-pressed', 'false')
  await bezPretecenia(page)
})

// ---------------------------------------------------------------------------------------------------------------
// B6
// ---------------------------------------------------------------------------------------------------------------

test('B6: prívod a podhľad – „Otvoriť“ pri vete, bod v paneli Agent aj v Kontrole pred odoslaním; s podhľadom zmizne', async ({ page }, testInfo) => {
  test.setTimeout(180_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} B6`, testInfo), MIESTNOSTI, ['stavba-praca', 'elektroinstalacia', KOD_17])
  await nastavVolbyModulu(id, 'stavba-praca', 'malpod')
  await nastavVolbyModulu(id, 'elektroinstalacia', 'kompletna')
  await nastavVolbyModulu(id, KOD_17, 'obyvackaSpalna')
  await nastavVolbyModulu(id, KOD_17, zapni('kazeta'))
  await otvorZakazku(page, id)

  // veta v bloku klimatizácie: „Otvoriť konfigurátor Elektroinštalácia“
  await otvorDynamicky(page, undefined, KOD_17)
  const klima = page.locator('[data-rz="dlazdica"][data-dlazdica="klima"]')
  await klima.locator('[data-rz="riadok-vyskytu"]').first().click()
  const odkaz = klima.locator('[data-rz="poznamka-vyskytu"]', { hasText: 'Elektrický prívod' }).locator('[data-rz="odkaz-poznamky"]')
  await expect(odkaz).toHaveText('Otvoriť konfigurátor Elektroinštalácia')
  await expect(odkaz).toHaveAttribute('href', '/modul/elektroinstalacia')
  await odkaz.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${SNIMKY}/e2e-b6-veta-${testInfo.project.name}.png` })

  // panel Agent: klimatizácia bez prívodu, kazetová bez podhľadu – s „Otvoriť …“
  await otvorPanel(page)
  const privod = panel(page).locator('[data-rz="suvislost-prepojenia"][data-pravidlo="poznamka:privod:elektroinstalacia"]')
  await expect(privod).toContainText('V miestnostiach Obývačka a Spálňa sú klimatizácia a kazetová klimatizácia, ale v konfigurátore Elektroinštalácia sa elektrický prívod neráta.')
  await expect(privod.getByRole('link', { name: 'Otvoriť konfigurátor Elektroinštalácia' })).toHaveAttribute('href', '/modul/elektroinstalacia')
  const podhlad = panel(page).locator('[data-rz="suvislost-prepojenia"][data-pravidlo="poznamka:podhlad:stavba-praca"]')
  await expect(podhlad).toContainText('V miestnosti Obývačka je kazetová klimatizácia, ale v Stavbe – práca sa podhľad neráta.')
  await expect(podhlad.getByRole('link', { name: 'Otvoriť Stavbu – práca' })).toHaveAttribute('href', /^\/modul\/stavba-praca\?krok=\d+$/)
  await page.screenshot({ path: `${SNIMKY}/e2e-b6-panel-${testInfo.project.name}.png` })

  // Kontrola pred odoslaním: ten istý bod
  await otvorPonuku(page, id)
  const kontrola = page.locator('[data-rz="kontrola-ponuky"]')
  const vsetky = kontrola.locator('[data-rz="vsetky-nalezy"]')
  if (await vsetky.isVisible()) await vsetky.click()
  await expect(kontrola.locator('li[data-nalez="poznamka:privod:elektroinstalacia"]')).toContainText('elektrický prívod neráta')
  await expect(kontrola.locator('li[data-nalez="poznamka:podhlad:stavba-praca"]')).toContainText('podhľad neráta')

  // podhľad v Stavbe – práca (Sadrokartónový strop) – bod zmizne, prívod ostáva
  await nastavVolbyModulu(id, 'stavba-praca', zapni('sdkStrop'))
  await otvorPonuku(page, id)
  if (await vsetky.isVisible()) await vsetky.click()
  await expect(kontrola.locator('li[data-nalez="poznamka:privod:elektroinstalacia"]')).toHaveCount(1)
  await expect(kontrola.locator('li[data-nalez="poznamka:podhlad:stavba-praca"]')).toHaveCount(0)
})
