import type { Page, TestInfo } from '@playwright/test'
import { otvorStranku } from './priprava/hydratacia'
import { bocnyPanel, cakajNaUlozenie, jeMobil, konfiguratorVPaneli, krokVPase, nastrojeRamu, nazovZakazky, otvorZakazku, upracZakazky } from './priprava/k4'
import { ponuka, suma, textPdf } from './priprava/k4-ponuka'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './priprava/k7'
import { dynamicky, lista, otvorDynamicky } from './priprava/k7-skladanie'
import { upracSkripty } from './priprava/k10-agent'
import { INY_BYT, KOD_03, stav03 } from './priprava/k14-integracie'
import { zdravotechnikaVTvareK14 } from './priprava/k14-skladanie'
import { expect, test } from './priprava/test'

/**
 * Integrácie konfigurátora 03 Zdravotechnika s vecami (kolo k14 / B3, docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §8): agent
 * pravidlom bez AI „pridaj 4 radiátory“ (4 miestnosti s oknom, odpoveď povie kam, jedno Vrátiť), „pridaj umývadlo
 * do kúpeľne“, „pridaj wc“ zapnutej veci pridá kus; AI (mock e2e/ai-mock.json) návrh s vecami → Prijať → Vrátiť;
 * „Uložiť zákazku ako skript“ → skript v zákazke s inými miestnosťami rozmiestni kusy podľa jej značiek a okien;
 * Ponuka s 03: upozornenie „príklad“ so skokom, PDF a XLSX s riadkami 03, nová verzia (kópia s rozmiestnením)
 * a porovnanie. Obrazovku vecí stavia iný balík – testy sa opierajú o panel Agent, rozpočet a sumy z enginu nad
 * uloženou zákazkou (strážca každú dávku prijal). Desk 1 440, pravidlo bez AI aj mobil 390; testy po sebe upracú.
 */

const ZAKLAD = 'K14 integrácie'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB))
const SERVER = { timeout: 20_000 }
const SNIMKY = 'podklady/k14/b3/snimky'

test.describe.configure({ mode: 'serial' })

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 (a mobil 390 pri pravidle)')
})

// 03 v tvare kola k14 (bez pásiem výkonu a kroku Podlahové kúrenie z doplnenia k25) – fáza C k25
let obnov03: (() => Promise<void>) | null = null
test.beforeAll(async () => {
  obnov03 = await zdravotechnikaVTvareK14()
})

test.afterAll(async () => {
  await upracSkripty(ZAKLAD)
  await upracZakazky(ZAKLAD)
  await obnov03?.()
})

const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok nezávisí od šírky okna – desk 1 440')

const panel = (page: Page) => page.getByRole('dialog', { name: 'Agent' })
const pole = (page: Page) => panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' })
const res = (page: Page) => panel(page).locator('[data-rz="cmd-stav"] [data-rz="cmd-res"]')

async function otvorPanel(page: Page): Promise<void> {
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  await expect(panel(page)).toBeVisible()
  // pod 768 px focus na nadpis panela – klávesnica telefónu nezakryje Kontrolu súvislostí (kolo k23 a-C2)
  await expect((page.viewportSize()?.width ?? 1440) < 768 ? panel(page).getByRole('heading', { name: 'Agent' }) : pole(page)).toBeFocused()
}

async function prikaz(page: Page, text: string): Promise<void> {
  await pole(page).fill(text)
  await pole(page).press('Enter')
}

/** Suma 03 v bočnom paneli (od 1 024 px; na mobile je v zásuvke – overí sa engine nad uloženou zákazkou). */
async function sumaVPaneli(page: Page, predaj: string): Promise<void> {
  if (jeMobil(page)) return
  await expect(konfiguratorVPaneli(bocnyPanel(page), KOD_03)).toContainText(predaj === '0.00' ? 'bez položiek' : suma(predaj))
}

/** Zákazka so 7 miestnosťami ukážky (Obývačka, Kuchyňa, Spálňa, Detská izba s oknom; Kúpeľňa, WC, Chodba bez) a 03. */
const zakazka03 = (testInfo: TestInfo, nazov = ZAKLAD) => zalozZakazkuSMiestnostami(nazovZakazky(nazov, testInfo), MIESTNOSTI_UKAZKY, [KOD_03])

test('pravidlo bez AI: „pridaj 4 radiátory“ → 4 miestnosti s oknom, veta povie kam → Vrátiť; „pridaj umývadlo do kúpeľne“, „pridaj wc“ 2×', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zakazka03(testInfo)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_03)
  await otvorPanel(page)

  await prikaz(page, 'pridaj 4 radiátory')
  await expect(res(page)).toContainText('Pridané: Radiátor – Obývačka, Kuchyňa, Spálňa, Detská izba.')
  await expect(res(page)).toContainText(obsahuje('Predvolené voľby ostali: Čo sa s ním robí – výmena za nový, Radiátor – doskový typ 21, 600 × 1600.'))
  await expect(res(page)).toContainText('bez AI')
  await cakajNaUlozenie(page)
  let s = await stav03(id)
  expect(s.kusy.radiator).toEqual([{ miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1' }, inde: '0' }])
  expect(s.predaj).toBe('1411.52')
  await sumaVPaneli(page, '1411.52')
  await page.screenshot({ path: `${SNIMKY}/01-pridaj-4-radiatory-${testInfo.project.name}.png` })
  if (!jeMobil(page)) await expect(lista(page).rozpocet).toHaveText('Rozpočet (8)')

  // jedno Vrátiť vráti celé pridanie
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  s = await stav03(id)
  expect([s.kusy, s.riadky, s.predaj]).toEqual([{}, [], '0.00'])

  // miestnosť zákazky v inom páde; vec, ktorá už je, dostane kus (spolu 2 ks)
  await prikaz(page, 'pridaj umývadlo do kúpeľne')
  await expect(res(page)).toContainText('Pridané: Umývadlo – Kúpeľňa.')
  await cakajNaUlozenie(page)
  await prikaz(page, 'pridaj wc')
  await expect(res(page)).toContainText('Pridané: WC závesné – WC.')
  await cakajNaUlozenie(page)
  await prikaz(page, 'pridaj wc')
  await expect(res(page)).toContainText(obsahuje('Pridané: WC závesné – WC (spolu 2 ks).'))
  await cakajNaUlozenie(page)
  s = await stav03(id)
  expect(s.kusy.umyvadlo).toEqual([{ miestnosti: { m5: '1' }, inde: '0' }])
  expect(s.kusy.wc).toEqual([{ miestnosti: { m6: '2' }, inde: '0' }])
  // 103,84 + 2 × 141,57
  expect(s.predaj).toBe('386.98')
  await sumaVPaneli(page, '386.98')
  await page.screenshot({ path: `${SNIMKY}/02-pridaj-wc-spolu-${testInfo.project.name}.png` })

  // nič nehádať: počet, ktorý sa do miestností nedá rozdeliť rovnako, sa nepridá – veta povie, čo napísať
  await prikaz(page, 'pridaj 3 radiátory do obývačky a spálne')
  await expect(res(page)).toContainText(obsahuje('3 kusy „Radiátor“ neviem rovnako rozdeliť do 2 miestností – napíšte počet pre každú miestnosť zvlášť.'))
  expect((await stav03(id)).kusy.radiator).toBeUndefined()
})

test('AI (mock): „wc a umývadlo do kúpeľne, radiátory do izieb“ → karta s vecami slovami → Prijať → Vrátiť', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(120_000)
  const id = await zakazka03(testInfo)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_03)
  await otvorPanel(page)
  await prikaz(page, 'wc a umývadlo do kúpeľne, radiátory do izieb')
  const prace = res(page).locator('[data-rz="prace-navrhu"] li')
  await expect(prace).toHaveText([obsahuje('WC závesné – Kúpeľňa · 1 ks'), obsahuje('Umývadlo – Kúpeľňa · 1 ks · stojanková batéria'), obsahuje('Radiátor – Obývačka, Kuchyňa a 2 ďalšie · 4 ks · výmena za nový')], SERVER)
  await expect(res(page).getByText('AI', { exact: true })).toBeVisible()
  await expect(res(page)).toContainText(obsahuje('0,00 € →'))
  await expect(res(page)).not.toContainText(/radiator|umyvadlo|navrhni_/)
  await page.screenshot({ path: `${SNIMKY}/03-ai-navrh-veci-${testInfo.project.name}.png` })
  // návrh zákazku ešte nemení
  expect((await stav03(id)).kusy).toEqual({})

  await res(page).getByRole('button', { name: 'Prijať' }).click()
  await expect(res(page)).toContainText('Prijaté')
  await cakajNaUlozenie(page)
  const s = await stav03(id)
  expect(s.kusy).toEqual({
    radiator: [{ miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1' }, inde: '0' }],
    umyvadlo: [{ miestnosti: { m5: '1' }, inde: '0' }],
    wc: [{ miestnosti: { m5: '1' }, inde: '0' }],
  })
  // 141,57 + 103,84 + 4 × 352,88
  expect(s.predaj).toBe('1656.93')
  await sumaVPaneli(page, '1656.93')
  // predvolené miesto a návrh sa dajú zopakovať bez straty → „Uložiť ako skript – nabudúce bez AI“
  await expect(panel(page).locator('[data-rz="ulozit-ako-skript"]')).toHaveCount(1)

  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené – zákazka je ako predtým.')
  await cakajNaUlozenie(page)
  expect((await stav03(id)).kusy).toEqual({})
})

test('Uložiť zákazku ako skript → v zákazke s inými miestnosťami kusy podľa značiek a okien → Vrátiť', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(150_000)
  const zdroj = await zakazka03(testInfo)
  await nastavVolbyModulu(zdroj, KOD_03, 'kompletna')
  const vzor = await stav03(zdroj)
  expect(vzor.predaj).toBe('3008.17')
  const nazovSkriptu = `${ZAKLAD} skript ${Date.now().toString(36)}`
  await otvorZakazku(page, zdroj)
  await otvorPanel(page)
  await prikaz(page, `ulož ako skript ${nazovSkriptu}`)
  const d = page.getByRole('dialog', { name: 'Uložiť zákazku ako skript' })
  await expect(d).toBeVisible(SERVER)
  const kroky = d.locator('[data-rz="kroky-skriptu"] [data-rz="krok-skriptu"]')
  await expect(kroky.filter({ hasText: obsahuje('Zapnúť konfigurátor: Zdravotechnika') })).toHaveCount(1)
  await expect(kroky.filter({ hasText: obsahuje('Zvoliť 2 práce a 8 vecí v konfigurátore Zdravotechnika') })).toHaveCount(1)
  // predvolené miesta a návrh sa zopakujú presne – žiadna veta o ručných úpravách
  await expect(d).not.toContainText('ručné úpravy')
  await page.screenshot({ path: `${SNIMKY}/04-ulozit-skript-veci-${testInfo.project.name}.png` })
  await d.getByRole('button', { name: 'Uložiť skript' }).click()
  await expect(d).toHaveCount(0, SERVER)

  // iný byt: bez WC, 3 miestnosti s oknom, 03 vypnutý → skript menom
  const ciel = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} iný byt`, testInfo), INY_BYT, [])
  await page.keyboard.press('Escape')
  await otvorZakazku(page, ciel)
  await otvorPanel(page)
  await prikaz(page, nazovSkriptu)
  await expect(res(page)).toContainText(obsahuje('Zvolené 2 práce a 8 vecí v konfigurátore Zdravotechnika, +2 655,29 €.'), SERVER)
  await expect(res(page)).toContainText(obsahuje('Zapnuté: Zdravotechnika.'))
  await cakajNaUlozenie(page)
  const po = await stav03(ciel)
  expect(po.zapnuty).toBe(true)
  expect(po.kusy.wc).toEqual([{ miestnosti: { m4: '1' }, inde: '0' }]) // bez WC → kúpeľňa
  expect(po.kusy.radiator).toEqual([{ miestnosti: { m1: '1', m2: '1', m5: '1' }, inde: '0' }]) // miestnosti s oknom
  expect(po.kusy.drez).toEqual([{ miestnosti: { m1: '1' }, inde: '0' }])
  expect(po.riadky).toContain('Montáž vykurovacieho telesa – Kuchyňa, Izba, Spálňa')
  expect(po.predaj).toBe('2655.29')
  await page.screenshot({ path: `${SNIMKY}/05-skript-iny-byt-${testInfo.project.name}.png` })
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  const spat = await stav03(ciel)
  expect([spat.zapnuty, spat.kusy, spat.riadky]).toEqual([false, {}, []])
})

test('Ponuka s 03: upozornenie „príklad“ so skokom, PDF a XLSX s riadkami 03, nová verzia s rozmiestnením a porovnanie', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(150_000)
  const id = await zakazka03(testInfo)
  await nastavVolbyModulu(id, KOD_03, 'kompletna')
  // vaňa v kúpeľni – jej dve položky majú cenu „príklad“ (nové položky cenníka 03)
  await nastavVolbyModulu(id, KOD_03, (k, { noveId }) => ({
    ...k,
    dlazdice: { ...k.dlazdice, vana: { zapnuta: true, vyskyty: [{ id: noveId(), parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, rozmiestnenie: { miestnosti: { m5: '1' }, inde: '0' } }] } },
  }))
  const pred = await stav03(id)
  // 3 008,17 + vaňa 133,50
  expect(pred.predaj).toBe('3141.67')
  await otvorZakazku(page, id, 4)
  const p = ponuka(page)
  await expect(p.riadok(KOD_03)).toContainText(suma(pred.predaj))
  const priklad = p.kontrola.locator(`[data-nalez="${KOD_03}"]`)
  await expect(priklad).toContainText(/03 Zdravotechnika:\s*2\s+položky majú cenu „príklad“ – overte ich\./)
  await page.screenshot({ path: `${SNIMKY}/06-ponuka-priklad-${testInfo.project.name}.png` })
  await priklad.getByRole('button').click()
  await expect(page).toHaveURL(/\/modul\/zdravotechnika/, SERVER)
  await expect(dynamicky(page)).toBeVisible()
  await krokVPase(page, 4).click()
  await expect(page).toHaveURL(/\/ponuka$/)

  // PDF a XLSX: riadky 03 sú bežné položky (predmet = položka cenníka + miestnosti)
  const pdf = (await textPdf(page, '/api/export/pdf')).replace(/\s+/g, ' ')
  expect(pdf).toContain('Zdravotechnika')
  expect(pdf).toContain('Montáž vane – Kúpeľňa')
  expect(pdf).toContain('Ventil rohový – WC')
  const odpoved = await page.request.get('/api/export/xlsx')
  expect(odpoved.status()).toBe(200)
  expect(Buffer.from(await odpoved.body()).subarray(0, 2).toString()).toBe('PK')

  // odoslanie (príklad neblokuje) → nová verzia (kópia s rozmiestnením a kódmi miestností) → porovnanie bez zmien
  await p.ciny.getByRole('button', { name: 'Odoslať klientovi' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
  await expect(p.stavVerzie).toContainText(/^Verzia 1 je uzamknutá ako odoslaná/)
  await p.stavVerzie.getByRole('button', { name: 'Vytvoriť novú verziu' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Vytvorená verzia 2' })).toBeVisible(SERVER)
  const v2 = await stav03(id)
  expect([v2.kusy, v2.riadky, v2.predaj]).toEqual([pred.kusy, pred.riadky, pred.predaj])
  await otvorStranku(page, `/zakazky/${id}`)
  const verzie = page.locator('[data-rz="verzie"]')
  await verzie.getByRole('button', { name: 'Porovnať verzie' }).click()
  await verzie.getByRole('group', { name: 'Porovnanie verzií' }).getByRole('button', { name: 'Porovnať' }).click()
  const porovnanie = page.locator('[data-rz="porovnanie"]')
  await expect(porovnanie).toContainText('Verzia 1 → Verzia 2')
  await expect(porovnanie).toContainText('Verzie sa nelíšia.')
})
