import type { Page, TestInfo } from '@playwright/test'
import { otvorStranku } from './priprava/hydratacia'
import { bocnyPanel, cakajNaUlozenie, jeMobil, konfiguratorVPaneli, krokVPase, nastrojeRamu, nazovZakazky, otvorZakazku, upracZakazky } from './priprava/k4'
import { ponuka, suma, textPdf } from './priprava/k4-ponuka'
import { nastavVolbyModulu, zalozZakazkuSMiestnostami } from './priprava/k7'
import { dynamicky, otvorDynamicky } from './priprava/k7-skladanie'
import { upracSkripty } from './priprava/k10-agent'
import { INY_BYT_04, KOD_04, MIESTNOSTI_04, stav04 } from './priprava/k15-integracie'
import { expect, test } from './priprava/test'

/**
 * Integrácie konfigurátora 04 Elektroinštalácia s mriežkou miestností (kolo k15 / B3,
 * docs/KONFIGURATOR-ELEKTROINSTALACIA.md §8): agent pravidlom bez AI „vyplň zvyčajné počty“ (25 / 12 / 16 / 3, veta
 * slovami, jedno Vrátiť), „pridaj 6 zásuviek do obývačky“, „pridaj 4 zásuvky“ bez miestnosti = otázka čipmi
 * miestností + „Inde“ (čip zopakuje príkaz); AI (mock e2e/ai-mock.json) návrh s cieľovým počtom „Kuchyňa 7 → 8“ →
 * Prijať → Vrátiť; „Uložiť zákazku ako skript“ → skript v zákazke s inými miestnosťami rozmiestni zvyčajné počty podľa
 * jej značiek; Ponuka s 04: upozornenie „príklad“ so skokom, PDF a XLSX so zlúčenými riadkami, nová verzia
 * (kópia s rozmiestnením) a porovnanie. Obrazovku mriežky stavia iný balík – testy sa opierajú o panel Agent,
 * rozpočet a sumy z enginu nad uloženou zákazkou (strážca každú dávku prijal). Desk 1 440, pravidlo bez AI aj
 * mobil 390; testy po sebe upracú.
 */

const ZAKLAD = 'K15 integrácie'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB))
const SERVER = { timeout: 20_000 }
const SNIMKY = 'podklady/k15/b3/snimky'

test.describe.configure({ mode: 'serial' })

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 (a mobil 390 pri pravidle)')
})

test.afterAll(async () => {
  await upracSkripty(ZAKLAD)
  await upracZakazky(ZAKLAD)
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

/** Suma 04 v bočnom paneli (od 1 024 px; na mobile je v zásuvke – overí sa engine nad uloženou zákazkou). */
async function sumaVPaneli(page: Page, predaj: string): Promise<void> {
  if (jeMobil(page)) return
  await expect(konfiguratorVPaneli(bocnyPanel(page), KOD_04)).toContainText(predaj === '0.00' ? 'bez položiek' : suma(predaj))
}

/** Zákazka so 7 miestnosťami šablóny po seede 04 (Chodba so značkou chodba) a zapnutou 04. */
const zakazka04 = (testInfo: TestInfo, nazov = ZAKLAD) => zalozZakazkuSMiestnostami(nazovZakazky(nazov, testInfo), MIESTNOSTI_04, [KOD_04])

test('pravidlo bez AI: „vyplň zvyčajné počty“ → 25 / 12 / 16 / 3 → Vrátiť; „pridaj 6 zásuviek do obývačky“; „pridaj 4 zásuvky“ → čipy → Kuchyňa', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const id = await zakazka04(testInfo)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_04)
  await otvorPanel(page)
  // príklad pod poľom: prázdna mriežka → „vyplň zvyčajné počty“ (pravidlom prejde)
  await expect(panel(page).locator('[data-rz="agent-priklady"]')).toContainText('vyplň zvyčajné počty')

  await prikaz(page, 'vyplň zvyčajné počty')
  await expect(res(page)).toContainText(obsahuje('Vyplnené zvyčajné počty: 25 zásuviek, 12 vypínačov, 16 svetiel a 3 internetové zásuvky.'))
  await expect(res(page)).toContainText('bez AI')
  await cakajNaUlozenie(page)
  let s = await stav04(id)
  expect(s.kusy.zasuvky).toEqual([{ miestnosti: { m1: '6', m2: '7', m3: '4', m4: '4', m5: '2', m7: '2' }, inde: '0' }])
  expect(s.kusy.internet).toEqual([{ miestnosti: { m1: '1', m3: '1', m4: '1' }, inde: '0' }])
  // krok Miestnosti z ukážky: 1 631,56 € (zlúčené riadky – krabice zo zásuviek, vypínačov a internetu v jednom)
  expect(s.predaj).toBe('1631.56')
  expect(s.riadky.filter((x) => x === 'krabičky univerzálne')).toHaveLength(1)
  await sumaVPaneli(page, '1631.56')
  await page.screenshot({ path: `${SNIMKY}/01-vypln-zvycajne-${testInfo.project.name}.png` })

  // jedno Vrátiť vráti celé vyplnenie
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  s = await stav04(id)
  expect([s.kusy, s.riadky, s.predaj]).toEqual([{}, [], '0.00'])

  // počet a miestnosť zákazky (k14): „zásuviek“ = Zásuvky, nie TV zásuvka
  await prikaz(page, 'pridaj 6 zásuviek do obývačky')
  await expect(res(page)).toContainText(obsahuje('Pridané: Zásuvky – Obývačka 6×.'))
  await cakajNaUlozenie(page)
  expect((await stav04(id)).kusy.zasuvky).toEqual([{ miestnosti: { m1: '6' }, inde: '0' }])

  // bez miestnosti: nič sa nehádá – čipy miestností zákazky + „Inde“, čip zopakuje príkaz s miestnosťou
  await prikaz(page, 'pridaj 4 zásuvky')
  await expect(res(page)).toContainText('Kam mám pridať 4 zásuvky?')
  const cipy = res(page).getByRole('button')
  await expect(cipy).toHaveText(['Obývačka', 'Kuchyňa', 'Spálňa', 'Detská izba', 'Kúpeľňa', 'WC', 'Chodba', 'Inde'])
  expect((await stav04(id)).kusy.zasuvky).toEqual([{ miestnosti: { m1: '6' }, inde: '0' }])
  await page.screenshot({ path: `${SNIMKY}/02-kam-mam-pridat-${testInfo.project.name}.png` })
  await res(page).getByRole('button', { name: 'Kuchyňa' }).click()
  // príkaz, ktorý zákazku zmenil, je vo vete výsledku a pole je prázdne – dvojťuk ho nezopakuje (kolo k23 a-B5)
  await expect(res(page).locator('[data-rz="cmd-prikaz"]')).toHaveText('„pridaj 4 zásuvky do miestnosti Kuchyňa“')
  await expect(pole(page)).toHaveValue('')
  await expect(res(page)).toContainText(obsahuje('Pridané: Zásuvky – Kuchyňa 4× (spolu 10 ks).'))
  await cakajNaUlozenie(page)
  expect((await stav04(id)).kusy.zasuvky).toEqual([{ miestnosti: { m1: '6', m2: '4' }, inde: '0' }])

  // zvyčajné počty iba do prázdnych miestností – Obývačka a Kuchyňa ostanú
  await prikaz(page, 'vyplň zvyčajné počty')
  await expect(res(page)).toContainText(obsahuje('Vyplnené zvyčajné počty: 12 zásuviek, 8 vypínačov, 11 svetiel a 2 internetové zásuvky.'))
  await expect(res(page)).toContainText('Obývačka a Kuchyňa ostali, ako boli.')
  await cakajNaUlozenie(page)
  s = await stav04(id)
  expect(s.kusy.zasuvky).toEqual([{ miestnosti: { m1: '6', m2: '4', m3: '4', m4: '4', m5: '2', m7: '2' }, inde: '0' }])
  await prikaz(page, 'vyplň zvyčajné počty')
  await expect(res(page)).toContainText('Všetky miestnosti už niečo majú.')
  // príklad pod poľom pri vyplnenej mriežke
  await pole(page).fill('')
  await expect(panel(page).locator('[data-rz="agent-priklady"]')).toContainText('pridaj 2 zásuvky do miestnosti Obývačka')
  await page.screenshot({ path: `${SNIMKY}/03-priklad-vyplnena-${testInfo.project.name}.png` })
})

test('AI (mock): „v kuchyni 8 zásuviek, v spálni 4 a indukčná doska“ → karta „Kuchyňa 7 → 8“ → Prijať → Vrátiť', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(120_000)
  const id = await zakazka04(testInfo)
  await nastavVolbyModulu(id, KOD_04, 'kompletna')
  const pred = await stav04(id)
  expect(pred.predaj).toBe('2969.40')
  expect(pred.kusy.zasuvky?.[0]?.miestnosti.m2).toBe('7')
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_04)
  await otvorPanel(page)
  await prikaz(page, 'v kuchyni 8 zásuviek, v spálni 4 a indukčná doska')
  const prace = res(page).locator('[data-rz="prace-navrhu"] li')
  // cieľový počet: kuchyňa 7 → 8 (nie 15), spáleň už má 4 – nič sa nemení
  await expect(prace).toHaveText([obsahuje('Zásuvky – Kuchyňa 7 → 8'), obsahuje('Indukčná varná doska (400 V) – Kuchyňa · 1 ks')], SERVER)
  await expect(res(page).getByText('AI', { exact: true })).toBeVisible()
  await expect(res(page)).not.toContainText(/zasuvky|doska"|navrhni_/)
  await page.screenshot({ path: `${SNIMKY}/04-ai-ciel-${testInfo.project.name}.png` })
  // návrh zákazku ešte nemení
  expect((await stav04(id)).kusy.zasuvky?.[0]?.miestnosti.m2).toBe('7')

  await res(page).getByRole('button', { name: 'Prijať' }).click()
  await expect(res(page)).toContainText('Prijaté')
  await cakajNaUlozenie(page)
  const po = await stav04(id)
  expect(po.kusy.zasuvky).toEqual([{ ...pred.kusy.zasuvky?.[0], miestnosti: { ...pred.kusy.zasuvky?.[0]?.miestnosti, m2: '8' } }])
  expect(po.kusy.doska).toEqual([{ miestnosti: { m2: '1' }, inde: '0' }])
  // + zásuvka 29,74 + doska 77,11 + istič B16/3 do rozvádzača (riadok dosky) – sumu ráta engine
  expect(Number(po.predaj)).toBeGreaterThan(Number(pred.predaj))
  await sumaVPaneli(page, po.predaj)

  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené – zákazka je ako predtým.')
  await cakajNaUlozenie(page)
  const spat = await stav04(id)
  expect([spat.kusy, spat.predaj]).toEqual([pred.kusy, pred.predaj])
})

test('Uložiť zákazku ako skript → v zákazke s inými miestnosťami zvyčajné počty podľa jej značiek → Vrátiť', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(150_000)
  const zdroj = await zakazka04(testInfo)
  await nastavVolbyModulu(zdroj, KOD_04, 'kompletna')
  expect((await stav04(zdroj)).predaj).toBe('2969.40')
  const nazovSkriptu = `${ZAKLAD} skript ${Date.now().toString(36)}`
  await otvorZakazku(page, zdroj)
  await otvorPanel(page)
  await prikaz(page, `ulož ako skript ${nazovSkriptu}`)
  const d = page.getByRole('dialog', { name: 'Uložiť zákazku ako skript' })
  await expect(d).toBeVisible(SERVER)
  const kroky = d.locator('[data-rz="kroky-skriptu"] [data-rz="krok-skriptu"]')
  await expect(kroky.filter({ hasText: obsahuje('Zapnúť konfigurátor: Elektroinštalácia') })).toHaveCount(1)
  await expect(kroky.filter({ hasText: obsahuje('Zvoliť 7 prác a 4 veci v konfigurátore Elektroinštalácia') })).toHaveCount(1)
  // zvyčajné počty sa zopakujú presne – žiadna veta o ručných úpravách
  await expect(d).not.toContainText('ručné úpravy')
  await page.screenshot({ path: `${SNIMKY}/05-ulozit-skript-${testInfo.project.name}.png` })
  await d.getByRole('button', { name: 'Uložiť skript' }).click()
  await expect(d).toHaveCount(0, SERVER)

  // iný byt: kuchyňa, dve izby, kúpeľňa, chodba – 04 vypnutý → skript menom
  const ciel = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} iný byt`, testInfo), INY_BYT_04, [])
  await page.keyboard.press('Escape')
  await otvorZakazku(page, ciel)
  await otvorPanel(page)
  await prikaz(page, nazovSkriptu)
  await expect(res(page)).toContainText(/Zvolených 7[\s\u00a0]prác a 4[\s\u00a0]veci v konfigurátore Elektroinštalácia, \+/, SERVER)
  await expect(res(page)).toContainText(obsahuje('Zapnuté: Elektroinštalácia.'))
  await cakajNaUlozenie(page)
  const po = await stav04(ciel)
  expect(po.zapnuty).toBe(true)
  // kuchyňa 7, izby 4, kúpeľňa 2, chodba 2; internet v izbách
  expect(po.kusy.zasuvky).toEqual([{ miestnosti: { m1: '7', m2: '4', m3: '2', m4: '2', m5: '4' }, inde: '0' }])
  expect(po.kusy.internet).toEqual([{ miestnosti: { m2: '1', m5: '1' }, inde: '0' }])
  // suma vo vete = predaj 04 tejto zákazky z enginu
  await expect(res(page)).toContainText(suma(po.predaj))
  await page.screenshot({ path: `${SNIMKY}/06-skript-iny-byt-${testInfo.project.name}.png` })
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  const spat = await stav04(ciel)
  expect([spat.zapnuty, spat.kusy, spat.riadky]).toEqual([false, {}, []])
})

test('Ponuka s 04: upozornenie „príklad“ (5) so skokom, PDF a XLSX so zlúčenými riadkami, nová verzia s rozmiestnením a porovnanie', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(150_000)
  const id = await zakazka04(testInfo)
  await nastavVolbyModulu(id, KOD_04, 'kompletna')
  // sériový a schodiskový vypínač – ich prístroje sú ďalšie dve nové položky s cenou „príklad“ (spolu 5)
  await nastavVolbyModulu(id, KOD_04, (k, { noveId }) => {
    const v = k.dlazdice.vypinace!.vyskyty[0]!
    const stlpec = (typ: string, kod: string) => ({ ...v, id: noveId(), parametre: { ...v.parametre, typ }, rozmiestnenie: { miestnosti: { [kod]: '1' }, inde: '0' } })
    return { ...k, dlazdice: { ...k.dlazdice, vypinace: { zapnuta: true, vyskyty: [v, stlpec('c5', 'm1'), stlpec('c6', 'm7')] } } }
  })
  const pred = await stav04(id)
  await otvorZakazku(page, id, 4)
  const p = ponuka(page)
  await expect(p.riadok(KOD_04)).toContainText(suma(pred.predaj))
  const priklad = p.kontrola.locator(`[data-nalez="${KOD_04}"]`)
  await expect(priklad).toContainText(/04 Elektroinštalácia:\s*5\s+položiek má cenu „príklad“ – overte ich\./)
  await page.screenshot({ path: `${SNIMKY}/07-ponuka-priklad-${testInfo.project.name}.png` })
  await priklad.getByRole('button').click()
  await expect(page).toHaveURL(/\/modul\/elektroinstalacia/, SERVER)
  await expect(dynamicky(page)).toBeVisible()
  await krokVPase(page, 4).click()
  await expect(page).toHaveURL(/\/ponuka$/)

  // PDF a XLSX: zlúčené riadky sú bežné položky (predmet = položka cenníka, bez miestností), predaj na 4 miesta
  const pdf = (await textPdf(page, '/api/export/pdf')).replace(/\s+/g, ' ')
  expect(pdf).toContain('Elektroinštalácia')
  expect(pdf).toContain('krabičky univerzálne')
  expect(pdf).toContain('Kryt zásuvky s clonkami')
  expect(pdf).toMatch(/1,2112/)
  expect(pdf).not.toContain('Krabica – ')
  const odpoved = await page.request.get('/api/export/xlsx')
  expect(odpoved.status()).toBe(200)
  expect(Buffer.from(await odpoved.body()).subarray(0, 2).toString()).toBe('PK')

  // odoslanie (príklad neblokuje) → nová verzia (kópia s rozmiestnením a kódmi miestností) → porovnanie bez zmien
  await p.ciny.getByRole('button', { name: 'Odoslať klientovi' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
  await expect(p.stavVerzie).toContainText(/^Verzia 1 je uzamknutá ako odoslaná/)
  await p.stavVerzie.getByRole('button', { name: 'Vytvoriť novú verziu' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Vytvorená verzia 2' })).toBeVisible(SERVER)
  const v2 = await stav04(id)
  expect([v2.kusy, v2.riadky, v2.predaj]).toEqual([pred.kusy, pred.riadky, pred.predaj])
  await otvorStranku(page, `/zakazky/${id}`)
  const verzie = page.locator('[data-rz="verzie"]')
  await verzie.getByRole('button', { name: 'Porovnať verzie' }).click()
  await verzie.getByRole('group', { name: 'Porovnanie verzií' }).getByRole('button', { name: 'Porovnať' }).click()
  const porovnanie = page.locator('[data-rz="porovnanie"]')
  await expect(porovnanie).toContainText('Verzia 1 → Verzia 2')
  await expect(porovnanie).toContainText('Verzie sa nelíšia.')
})
