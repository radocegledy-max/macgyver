import type { Locator, Page } from '@playwright/test'
import type { KonfigModulu, Vyskyt } from '../lib/kalkulacia/konfigurator/typy'
import { pridajVlastnuPracu } from '../lib/konfigurator/dynamicky/akcie'
import { sql } from 'drizzle-orm'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, upracZakazky } from './priprava/k4'
import { sDatabazou } from './priprava/k4-sprava'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './priprava/k7'
import { dynamicky, hlavickaDlazdice, lista, otvorDynamicky } from './priprava/k7-skladanie'
import { idPolozkyCennika } from './priprava/k7-sprava'
import { zalozPravidloZvycajne } from './priprava/k10-agent-zaklad'
import { rozpocetZakazky } from './priprava/plan'
import { expect, test } from './priprava/test'

/**
 * Agent a súvislosti kola k23, balík B2 (docs/KOLO-K23.md §1 R6, §4):
 * - **a-B3** „Pridať prácu“ (Nivelizácia) ide do miestností dlažby (Kúpeľňa, WC), veta ich menuje, Vrátiť;
 * - **a-B4** „zmeň batériu na podomietkovú“ zmení batériu umývadla, nie vlastnú položku „Bidet závesný s batériou“;
 * - **a-B5** dvojťuk na Spustiť (aj pri pomalej sieti) pridá vec raz, pole je potom prázdne a príkaz je vo vete;
 * - **a-B8** „Pridať položku“ v 01 otvorí vlastnú prácu kroku s názvom, ostane v Skladaní, oznam s Vrátiť;
 * - **a-C2** panel Agent pri 390 dá focus na nadpis (klávesnica nezakryje Kontrolu súvislostí), Tab ostane v paneli;
 * - **a-C4** „Dvere nemajú osadenie“ má „Otvoriť Stavbu – práca“ na krok Dvere;
 * - **b-A3** „Zvyčajne aj → Pridať“ zapne dlaždicu Kovový rám zrkadla do Kúpeľne, ostane v Skladaní, bez druhého rámu.
 * Desk 1 440 a mobil 390 (lap 1 024 preskočí – tok nezávisí od šírky); testy po sebe upracú.
 */

const ZAKLAD = 'K23 B2'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB))
const SNIMKY = 'podklady/k23/b2/snimky'
const KOD_09 = 'baterie-sanita-obklad-dlazba-radiatory'
const KOD_08 = 'kovovyroba'
const KOD_04 = 'elektroinstalacia'
const pravidla: string[] = []

test.describe.configure({ mode: 'serial' })

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
})

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
  if (pravidla.length > 0) await sDatabazou((db) => db.execute(sql`delete from agent_pravidlo where id in (${sql.join(pravidla.map((id) => sql`${id}`), sql`, `)})`))
})

const mobil = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768
const panel = (page: Page) => page.getByRole('dialog', { name: 'Agent' })
const pole = (page: Page) => panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' })
const nadpis = (page: Page) => panel(page).getByRole('heading', { name: 'Agent', level: 2 })
const spustit = (page: Page) => panel(page).getByRole('button', { name: 'Spustiť' })
const res = (page: Page) => panel(page).locator('[data-rz="cmd-stav"] [data-rz="cmd-res"]')
const riadok = (page: Page, pravidlo: string) => panel(page).locator(`li[data-pravidlo="${pravidlo}"]`)

async function otvorPanel(page: Page): Promise<void> {
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  await expect(panel(page)).toBeVisible()
  await expect(mobil(page) ? nadpis(page) : pole(page)).toBeFocused()
}

async function prikaz(page: Page, text: string): Promise<void> {
  await pole(page).fill(text)
  await pole(page).press('Enter')
}

/** Voľby modulu v poslednej verzii zákazky. */
async function volby(id: string, kod: string): Promise<KonfigModulu | null> {
  return (await rozpocetZakazky(id)).moduly.find((m) => m.kod === kod)?.konfig ?? null
}
const vyskyty = (k: KonfigModulu | null, dl: string): Vyskyt[] => (k?.dlazdice[dl]?.zapnuta ? k.dlazdice[dl].vyskyty : [])
const povodne = async (id: string, kod: string) => (await rozpocetZakazky(id)).moduly.find((m) => m.kod === kod)!.polozky.filter((p) => p.konfigKluc === null)

/** Výskyt veci s kusmi po miestnostiach (kódy m1 …). */
const vec = (id: string, kusy: Record<string, string>, parametre: Vyskyt['parametre'] = {}): Vyskyt => ({ id, parametre, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, rozmiestnenie: { miestnosti: kusy, inde: '0' } })

/** Žiadne vodorovné pretečenie stránky (390 px). */
async function bezPretecenia(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
}

/** Obrazovka ostala v Skladaní (nie Tabuľka). */
async function vSkladani(page: Page): Promise<void> {
  await expect(dynamicky(page)).toBeVisible()
  await expect(page).not.toHaveURL(/pohlad=tabulka/)
  await expect(page.locator('[data-rz="skladanie-dynamicke"]')).toBeVisible()
}

async function snimka(page: Page, meno: string, testInfo: { project: { name: string } }): Promise<void> {
  await page.screenshot({ path: `${SNIMKY}/e2e-${meno}-${testInfo.project.name}.png` })
}

test('a-B3 – „Pridať prácu“ Nivelizácia ide do miestností dlažby (Kúpeľňa, WC), veta ich menuje, Vrátiť', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} B3`, testInfo), MIESTNOSTI_UKAZKY)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 4)
  await hlavickaDlazdice(page, 'dlazba').click()
  await expect(hlavickaDlazdice(page, 'dlazba')).toHaveAttribute('aria-pressed', 'true')
  await cakajNaUlozenie(page)
  expect(vyskyty(await volby(id, 'stavba-praca'), 'dlazba').map((v) => v.miestnosti)).toEqual([['m5', 'm6']])
  await otvorPanel(page)

  const r = riadok(page, 'dlazba-nivelizacia')
  await expect(r).toContainText('Dlažba nemá niveláciu')
  await r.getByRole('button', { name: 'Pridať prácu' }).click()
  await expect(res(page)).toContainText('Pridaná práca: Nivelizácia – Kúpeľňa, WC.')
  await expect(res(page)).toContainText('bez AI')
  await expect(r).toHaveAttribute('data-ok', 'true')
  await cakajNaUlozenie(page)
  // nie celý byt (12 m²), iba miestnosti dlažby
  expect(vyskyty(await volby(id, 'stavba-praca'), 'nivelizacia')).toMatchObject([{ miestnosti: ['m5', 'm6'], vlastne: null }])
  await snimka(page, 'b3-nivelizacia', testInfo)
  if (mobil(page)) await bezPretecenia(page)

  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené – zákazka je ako predtým.')
  await cakajNaUlozenie(page)
  expect(vyskyty(await volby(id, 'stavba-praca'), 'nivelizacia')).toEqual([])
  await expect(r).toHaveAttribute('data-ok', 'false')
})

test('a-B4 – „zmeň batériu na podomietkovú“ zmení batériu umývadla, nie vlastnú položku „Bidet závesný s batériou“', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} B4`, testInfo), MIESTNOSTI_UKAZKY, [KOD_09])
  await nastavVolbyModulu(id, KOD_09, (konfig, k) => {
    const sUmyvadlom: KonfigModulu = { ...konfig, dlazdice: { umyvadlo: { zapnuta: true, vyskyty: [vec(k.noveId(), { m5: '1' }, { bat: 'stoj' })] } } }
    const v = pridajVlastnuPracu({ definicia: k.definicia, miestnosti: k.rozpocet.miestnosti, vypocet: k.rozpocet.vypocetMiestnosti, noveId: k.noveId }, sUmyvadlom, { krok: 'kupelna', nazov: 'Bidet závesný s batériou', mj: 'ks', cena: '210', zdroj: 'kusy', katalog: null }, { prirazka: '0.2', predajKatalogu: null })
    if (!v.ok) throw new Error(v.chyba)
    return v.konfig
  })
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 3, KOD_09)
  await otvorPanel(page)
  await prikaz(page, 'zmeň batériu na podomietkovú')
  await expect(res(page)).toContainText(obsahuje('Umývadlo – Kúpeľňa: batéria stojanková → podomietková.'))
  await expect(res(page)).not.toContainText('Bidet')
  await cakajNaUlozenie(page)
  expect(vyskyty(await volby(id, KOD_09), 'umyvadlo')[0]?.parametre.bat).toBe('podom')
  await snimka(page, 'b4-bateria', testInfo)
})

test('a-B5 – dvojťuk na Spustiť pridá zásuvku raz (aj pri pomalej sieti), pole je prázdne a príkaz je vo vete', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} B5`, testInfo), MIESTNOSTI_UKAZKY, [KOD_04])
  await nastavVolbyModulu(id, KOD_04, (konfig, k) => ({ ...konfig, dlazdice: { zasuvky: { zapnuta: true, vyskyty: [vec(k.noveId(), { m6: '1' })] } } }))
  const zasuvkyWc = async () => vyskyty(await volby(id, KOD_04), 'zasuvky').reduce((n, v) => n + Number(v.rozmiestnenie?.miestnosti.m6 ?? 0), 0)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_04)
  await otvorPanel(page)

  await pole(page).fill('pridaj zásuvku do wc')
  await spustit(page).dblclick()
  await expect(res(page)).toContainText(obsahuje('Pridané: Zásuvky – WC (spolu 2 ks).'))
  // príkaz je vo vete výsledku, pole prázdne – ďalší ťuk nič nezopakuje
  await expect(res(page).locator('[data-rz="cmd-prikaz"]')).toHaveText('„pridaj zásuvku do wc“')
  await expect(pole(page)).toHaveValue('')
  await spustit(page).click()
  await cakajNaUlozenie(page)
  expect(await zasuvkyWc()).toBe(2)
  await snimka(page, 'b5-dvojtuk', testInfo)

  // pomalá sieť: server odpovedá 1,5 s – dvojťuk počas čakania na stav agenta (prvé otvorenie panela) aj Enter
  await page.reload()
  await expect(dynamicky(page)).toBeVisible()
  await page.route('**/*', async (route) => {
    if (route.request().method() === 'POST') await new Promise((r) => setTimeout(r, 1_500))
    await route.continue()
  })
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  await pole(page).fill('pridaj zásuvku do wc')
  await spustit(page).click()
  await expect(spustit(page)).toHaveAttribute('aria-disabled', 'true')
  await spustit(page).click()
  await pole(page).press('Enter')
  await expect(res(page)).toContainText(obsahuje('Pridané: Zásuvky – WC (spolu 3 ks).'), { timeout: 20_000 })
  await expect(spustit(page)).not.toHaveAttribute('aria-disabled', 'true')
  await expect(pole(page)).toHaveValue('')
  await cakajNaUlozenie(page, 30_000)
  await page.unroute('**/*')
  expect(await zasuvkyWc()).toBe(3)
})

test('a-B8 – „Pridať položku“ v 01 otvorí vlastnú prácu kroku s názvom, ostane v Skladaní, oznam s Vrátiť', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} B8`, testInfo), MIESTNOSTI_UKAZKY)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 5)
  for (const dl of ['obklad', 'policka']) {
    await hlavickaDlazdice(page, dl).click()
    await expect(hlavickaDlazdice(page, dl)).toHaveAttribute('aria-pressed', 'true')
    await cakajNaUlozenie(page)
  }
  await otvorPanel(page)
  const r = riadok(page, 'sprcha-hydroizolacia')
  await expect(r).toContainText('Sprchový kút nemá hydroizoláciu')
  await expect(r.locator('[data-rz="vlastna-suvislosti"]')).toHaveText('Vlastná práca v kroku Obklady: Hydroizolácia sprchového kúta')
  await snimka(page, 'b8-pred', testInfo)
  await r.getByRole('button', { name: 'Pridať položku' }).click()

  // Skladanie, krok Obklady, formulár vlastnej práce s názvom; rozpočet sa ešte nemenil
  await vSkladani(page)
  if (mobil(page)) await expect(panel(page)).toHaveCount(0)
  const nazov = page.locator('[data-rz="nazov-vlastnej-prace"]')
  await expect(nazov).toHaveValue('Hydroizolácia sprchového kúta')
  await expect(nazov).toBeFocused()
  expect(await povodne(id, 'stavba-praca')).toEqual([])
  await snimka(page, 'b8-formular', testInfo)
  const formular = page.locator('[data-rz="vlastna-praca"]')
  await formular.getByRole('combobox', { name: 'Jednotka' }).selectOption({ label: 'm²' })
  await formular.locator('[data-rz="cena-vlastnej-prace"]').fill('15')
  await formular.locator('[data-rz="pridat-vlastnu-pracu"]').click()
  await expect(lista(page).oznam).toContainText('Pridaná práca: Hydroizolácia sprchového kúta')
  await expect(lista(page).vratit).toBeVisible()
  await cakajNaUlozenie(page)
  const k = await volby(id, 'stavba-praca')
  expect(k?.vlastneDlazdice.map((v) => [v.nazov, v.krok])).toEqual([['Hydroizolácia sprchového kúta', 'obklady']])
  // vlastná práca, nie pôvodná položka v Tabuľke
  expect(await povodne(id, 'stavba-praca')).toEqual([])
  await vSkladani(page)
  if (mobil(page)) await bezPretecenia(page)
})

test('a-C2 – panel Agent pri 390 dá focus na nadpis, pole sa otvorí až ťuknutím, Tab ostane v paneli', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobil-390', 'iba telefón (pod 768 px)')
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} C2`, testInfo), MIESTNOSTI_UKAZKY)
  await nastavVolbyModulu(id, 'stavba-praca', 'kupelna')
  await otvorZakazku(page, id)
  await otvorDynamicky(page)
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  await expect(panel(page)).toHaveAttribute('aria-modal', 'true')
  await expect(nadpis(page)).toBeFocused()
  await expect(pole(page)).not.toBeFocused()
  // Kontrola súvislostí je vidieť hneď (klávesnica je zavretá)
  await expect(panel(page).getByRole('heading', { name: 'Kontrola súvislostí' })).toBeInViewport()
  await snimka(page, 'c2-panel', testInfo)
  // fokus ostáva v dialógu (Tab aj Shift+Tab)
  for (const kl of ['Tab', 'Shift+Tab', 'Shift+Tab']) {
    await page.keyboard.press(kl)
    expect(await panel(page).evaluate((el) => el.contains(document.activeElement))).toBe(true)
  }
  await pole(page).tap()
  await expect(pole(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(panel(page)).toHaveCount(0)
})

test('a-C4 – „Dvere nemajú osadenie“ má „Otvoriť Stavbu – práca“ na krok Dvere, bez slova „položka“', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} C4`, testInfo), MIESTNOSTI_UKAZKY, ['stavba-praca', 'dvere'])
  await nastavVolbyModulu(id, 'dvere', (konfig, k) => ({ ...konfig, dlazdice: { otocne: { zapnuta: true, vyskyty: [vec(k.noveId(), { m1: '1' })] } } }))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'dvere')
  await otvorPanel(page)
  const r = riadok(page, 'dvere-zarubna-kovanie-osadenie')
  await expect(r).toContainText('Dvere nemajú osadenie')
  await expect(r).toContainText('Osadenie patrí do konfigurátora „Stavba – práca“.')
  await expect(r).not.toContainText('položk')
  const odkaz = r.getByRole('link', { name: 'Otvoriť Stavbu – práca' })
  await expect(odkaz).toHaveAttribute('href', /\/modul\/stavba-praca\?krok=3$/)
  await snimka(page, 'c4-otvorit', testInfo)
  await odkaz.click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca\?krok=3$/)
  await expect(dynamicky(page)).toBeVisible()
  await expect(page.locator('[data-rz="nadpis-kroku"]')).toHaveText('Koľko dverí sa bude osádzať?')
  if (mobil(page)) await expect(panel(page)).toHaveCount(0)
})

test('b-A3 – „Zvyčajne aj → Pridať“ zapne Kovový rám zrkadla do Kúpeľne, ostane v Skladaní, druhý rám nevznikne', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const [zrkadlo, ram] = await Promise.all([idPolozkyCennika('Zrkadlo', KOD_08), idPolozkyCennika('RÁM PRE ZRKADLO', KOD_08)])
  pravidla.push(await zalozPravidloZvycajne(KOD_08, zrkadlo, ram))
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} A3`, testInfo), MIESTNOSTI_UKAZKY, [KOD_08])
  await nastavVolbyModulu(id, KOD_08, (konfig, k) => ({ ...konfig, dlazdice: { zrkadlo: { zapnuta: true, vyskyty: [vec(k.noveId(), { m5: '1' })] } } }))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_08)
  await otvorPanel(page)
  const zvycajne: Locator = panel(page).locator('[data-rz="zvycajne-aj"]')
  await expect(zvycajne).toContainText('RÁM PRE ZRKADLO', { timeout: 20_000 })
  await expect(panel(page).locator('[data-rz="asistent-v-poriadku"]')).toHaveCount(0)
  await snimka(page, 'a3-zvycajne', testInfo)
  await zvycajne.getByRole('button', { name: 'Pridať RÁM PRE ZRKADLO' }).click()
  await expect(res(page)).toContainText('Pridané: Kovový rám zrkadla – Kúpeľňa.')
  await expect(zvycajne).toHaveCount(0)
  await cakajNaUlozenie(page)
  await vSkladani(page)
  expect(vyskyty(await volby(id, KOD_08), 'ram').map((v) => v.rozmiestnenie)).toEqual([{ miestnosti: { m5: '1' }, inde: '0' }])
  // žiadna pôvodná položka mimo dlaždíc – dlaždica je zapnutá, druhý rám nevznikne
  expect(await povodne(id, KOD_08)).toEqual([])
  await snimka(page, 'a3-po-pridani', testInfo)

  // Vrátiť → ponuka „Zvyčajne aj“ je späť
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await cakajNaUlozenie(page)
  expect(vyskyty(await volby(id, KOD_08), 'ram')).toEqual([])
  await expect(panel(page).locator('[data-rz="zvycajne-aj"]')).toContainText('RÁM PRE ZRKADLO')
})
