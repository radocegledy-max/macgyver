import ExcelJS from 'exceljs'
import type { Page, TestInfo } from '@playwright/test'
import { otvorStranku } from './priprava/hydratacia'
import { bocnyPanel, cakajNaUlozenie, jeMobil, konfiguratorVPaneli, krokVPase, nastrojeRamu, nazovZakazky, otvorZakazku, upracZakazky } from './priprava/k4'
import { ponuka, suma, textPdf } from './priprava/k4-ponuka'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './priprava/k7'
import { dynamicky, otvorDynamicky } from './priprava/k7-skladanie'
import { upracSkripty } from './priprava/k10-agent'
import { INY_BYT_05, KOD_05, pokladka01, stav05, volby05 } from './priprava/k16-integracie'
import { expect, test } from './priprava/test'

/**
 * Integrácie konfigurátora 05 Podlaha (kolo k16 / B3, docs/KONFIGURATOR-PODLAHA.md §8): agent pravidlom bez AI –
 * „pridaj laminát do obývačky a spálne“ (veta slovami, jedno Vrátiť), „pridaj laminát“ bez miestnosti = otázka čipmi
 * miestností a návrhov „Naraz:“ (čip zopakuje príkaz), „pridaj lišty“ = čipy, „pridaj podložku a lišty“ = odporúčanie
 * (1 474,05 € – štart A zlatej sady), presun miestnosti z inej podlahy; „podlaha ako pokládka“ a súvislosti prepojenia
 * po miestnostiach (panel aj Kontrola pred odoslaním); AI (mock e2e/ai-mock.json) návrh s kartou → Prijať → Vrátiť;
 * „Uložiť zákazku ako skript“ → skript v zákazke s inými miestnosťami; Ponuka s 05: upozornenie „príklad“ (2) so
 * skokom, PDF a XLSX s údajmi výrobku, nová verzia a porovnanie. Obrazovku kariet stavia iný balík – testy sa opierajú
 * o panel Agent, rozpočet a sumy z enginu nad uloženou zákazkou (strážca každú dávku prijal). Desk 1 440, pravidlo
 * bez AI aj mobil 390; testy po sebe upracú.
 */

const ZAKLAD = 'K16 integrácie'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB))
const SERVER = { timeout: 20_000 }
const SNIMKY = 'podklady/k16/b3/snimky'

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

/** Suma 05 v bočnom paneli (od 1 024 px; na mobile je v zásuvke – overí sa engine nad uloženou zákazkou). */
async function sumaVPaneli(page: Page, predaj: string): Promise<void> {
  if (jeMobil(page)) return
  await expect(konfiguratorVPaneli(bocnyPanel(page), KOD_05)).toContainText(predaj === '0.00' ? 'bez položiek' : suma(predaj))
}

/** Zákazka so 7 miestnosťami ukážky (rozmery vzoru – zlatá sada 05) a zapnutými konfigurátormi. */
const zakazka05 = (testInfo: TestInfo, zapnute: readonly string[] = [KOD_05], nazov = ZAKLAD) => zalozZakazkuSMiestnostami(nazovZakazky(nazov, testInfo), MIESTNOSTI_UKAZKY, zapnute)

test('pravidlo bez AI: „pridaj laminát do obývačky a spálne“ → Vrátiť; „pridaj laminát“ → čipy → Izby; lišty; podložka a lišty; presun z inej podlahy', async ({ page }, testInfo) => {
  test.setTimeout(180_000)
  const id = await zakazka05(testInfo)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_05)
  await otvorPanel(page)
  // príklad pod poľom: karta a prvá miestnosť bez podlahy (pravidlom prejde)
  await expect(panel(page).locator('[data-rz="agent-priklady"]')).toContainText('pridaj laminát do miestnosti Obývačka')

  await prikaz(page, 'pridaj laminát do obývačky a spálne')
  await expect(res(page)).toContainText('Pridané: Laminát HOME Classic – Obývačka, Spálňa.')
  await expect(res(page)).toContainText(obsahuje('Predvolené voľby ostali: Rezerva na prerez – 5 % · rovné kladenie.'))
  await expect(res(page)).toContainText('bez AI')
  await cakajNaUlozenie(page)
  let s = await stav05(id)
  expect(s.podlahy).toEqual([['laminat', ['m1', 'm3'], 'r5']])
  expect(s.riadky).toEqual(['Podlaha laminátová HOME Classic, klik sys. – Obývačka, Spálňa'])
  await sumaVPaneli(page, s.predaj)
  await page.screenshot({ path: `${SNIMKY}/01-pridaj-laminat-${testInfo.project.name}.png` })

  // jedno Vrátiť vráti celé pridanie
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  s = await stav05(id)
  expect([s.podlahy, s.riadky, s.predaj]).toEqual([[], [], '0.00'])

  // bez miestnosti: nič sa nehádá – čipy miestností zákazky a návrhov „Naraz:“; čip zopakuje príkaz
  await prikaz(page, 'pridaj laminát')
  await expect(res(page)).toContainText('Kam mám pridať laminát?')
  await expect(res(page).getByRole('button')).toHaveText(['Obývačka', 'Kuchyňa', 'Spálňa', 'Detská izba', 'Kúpeľňa', 'WC', 'Chodba', obsahuje('Izby · 3'), obsahuje('Celý byt okrem kúpeľne a WC · 5')])
  expect((await stav05(id)).podlahy).toEqual([])
  await page.screenshot({ path: `${SNIMKY}/02-kam-mam-pridat-${testInfo.project.name}.png` })
  await res(page).getByRole('button', { name: /^Izby/ }).click()
  // príkaz, ktorý zákazku zmenil, je vo vete výsledku a pole je prázdne – dvojťuk ho nezopakuje (kolo k23 a-B5)
  await expect(res(page).locator('[data-rz="cmd-prikaz"]')).toHaveText('„pridaj laminát pre izby“')
  await expect(pole(page)).toHaveValue('')
  await expect(res(page)).toContainText('Pridané: Laminát HOME Classic – Obývačka, Spálňa, Detská izba.')
  await cakajNaUlozenie(page)
  expect((await stav05(id)).podlahy).toEqual([['laminat', ['m1', 'm3', 'm4'], 'r5']])

  // „pridaj lišty“ sedí rovnako na dve dlaždice – čipy; čip pridá vybranú
  await prikaz(page, 'pridaj lišty')
  await expect(res(page)).toContainText('Ktorú prácu myslíte pri „lišty“?')
  await expect(res(page).getByRole('button')).toHaveCount(2)
  await res(page).getByRole('button', { name: /^Soklové lišty/ }).click()
  await expect(res(page)).toContainText('Pridaná práca: Soklové lišty (Podložka a lišty).')
  await cakajNaUlozenie(page)

  // „pridaj podložku a lišty“ = odporúčanie kroku 2 (iba pridáva) → laminát do izieb s doplnkami = štart A zlatej sady
  await prikaz(page, 'pridaj podložku a lišty')
  await expect(res(page)).toContainText('Pridané: Podložka pod podlahu a Prechodové lišty.')
  await expect(res(page)).toContainText('Už je v zákazke: Soklové lišty.')
  await cakajNaUlozenie(page)
  s = await stav05(id)
  expect(s.dlazdice).toEqual(['podlaha', 'podlozka', 'prechod', 'sokel'])
  expect(s.predaj).toBe('1474.05')
  await sumaVPaneli(page, '1474.05')
  await page.screenshot({ path: `${SNIMKY}/03-podlozka-a-listy-${testInfo.project.name}.png` })

  // miestnosť inej podlahy sa presunie a veta to povie; Vrátiť ju vráti
  await prikaz(page, 'pridaj vinyl do kuchyne a obývačky')
  await expect(res(page)).toContainText('Pridané: Vinyl SPC, klik – Obývačka, Kuchyňa.')
  await expect(res(page)).toContainText('Obývačka: Laminát HOME Classic\u00a0→ Vinyl SPC, klik.')
  await cakajNaUlozenie(page)
  expect((await stav05(id)).podlahy).toEqual([
    ['laminat', ['m3', 'm4'], 'r5'],
    ['vinyl', ['m1', 'm2'], 'r5'],
  ])
  await page.screenshot({ path: `${SNIMKY}/04-presun-${testInfo.project.name}.png` })
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  s = await stav05(id)
  expect([s.podlahy, s.predaj]).toEqual([[['laminat', ['m1', 'm3', 'm4'], 'r5']], '1474.05'])
})

test('„podlaha ako pokládka“ a súvislosti po miestnostiach: pás návrhu z panela, podlaha bez pokládky, Kontrola pred odoslaním; bez 01 veta', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(180_000)
  const id = await zakazka05(testInfo, ['stavba-praca', KOD_05])
  await nastavVolbyModulu(id, 'stavba-praca', pokladka01)
  await nastavVolbyModulu(id, KOD_05, volby05([['laminat', ['m1']]]))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_05)
  await otvorPanel(page)

  // pokládka 01 v miestnostiach bez podlahy: riadok s tlačidlom pásu návrhu
  const prepojenia = panel(page).locator('[data-rz="suvislost-prepojenia"]')
  await expect(prepojenia).toHaveCount(1)
  await expect(prepojenia.first()).toContainText('V Stavbe – práca sa kladie plávajúca podlaha v miestnostiach Spálňa, Detská izba a Chodba, ale podlaha pre ne nie je.')
  await page.screenshot({ path: `${SNIMKY}/05-suvislost-pokladka-bez-podlahy-${testInfo.project.name}.png` })
  await prepojenia.first().getByRole('button', { name: 'Laminát do tých istých miestností' }).click()
  await expect(res(page)).toContainText('Ako pokládka v Stavbe – práca: Laminát HOME Classic – Spálňa, Detská izba, Chodba.')
  await expect(prepojenia).toHaveCount(0)
  await cakajNaUlozenie(page)
  expect((await stav05(id)).podlahy).toEqual([['laminat', ['m1', 'm3', 'm4', 'm7'], 'r5']])

  // fráza prepojenia: všetko už je – veta prečo, nič sa nezmení
  await prikaz(page, 'podlaha ako pokládka')
  await expect(res(page)).toContainText('V Stavbe – práca sa kladie plávajúca podlaha – tie miestnosti tu už všetky sú.')
  await prikaz(page, 'pridaj podložku a lišty')
  await expect(res(page)).toContainText('Pridané: Podložka pod podlahu, Soklové lišty a Prechodové lišty.')
  await cakajNaUlozenie(page)
  // štart C zlatej sady (ako pokládka v Stavbe – práca)
  expect((await stav05(id)).predaj).toBe('1688.32')

  // nová podlaha v kuchyni bez pokládky: riadok s odkazom na krok podláh Stavby – práca
  await prikaz(page, 'pridaj vinyl do kuchyne')
  await expect(res(page)).toContainText('Pridané: Vinyl SPC, klik – Kuchyňa.')
  await expect(prepojenia).toHaveCount(1)
  await expect(prepojenia.first()).toContainText('V miestnosti Kuchyňa je nová podlaha, ale v Stavbe – práca sa tam plávajúca podlaha neráta.')
  await expect(prepojenia.first().getByRole('link', { name: 'Otvoriť Stavbu – práca' })).toHaveAttribute('href', '/modul/stavba-praca?krok=4')
  await page.screenshot({ path: `${SNIMKY}/06-suvislost-podlaha-bez-pokladky-${testInfo.project.name}.png` })
  await cakajNaUlozenie(page)

  // Kontrola pred odoslaním: ten istý nález so skokom do Stavby – práca (neblokuje)
  await page.keyboard.press('Escape')
  await krokVPase(page, 4).click()
  await expect(page).toHaveURL(/\/ponuka$/)
  const nalez = ponuka(page).kontrola.locator('[data-nalez="prepojenie:podlaha:bezPokladky"]')
  await expect(nalez).toContainText(/05 Podlaha:\s*V miestnosti Kuchyňa je nová podlaha, ale v Stavbe – práca sa tam plávajúca podlaha neráta\./)
  await page.screenshot({ path: `${SNIMKY}/07-kontrola-pred-odoslanim-${testInfo.project.name}.png` })
  await nalez.getByRole('link').click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca\?krok=4$/, SERVER)

  // zákazka bez Stavby – práca: fráza povie, že sa podlaha nekladie
  const bez = await zakazka05(testInfo, [KOD_05], `${ZAKLAD} bez 01`)
  await otvorZakazku(page, bez)
  await otvorDynamicky(page, undefined, KOD_05)
  await otvorPanel(page)
  await prikaz(page, 'podlaha ako pokládka')
  await expect(res(page)).toContainText('V Stavbe – práca sa podlaha nekladie.')
  expect((await stav05(bez)).podlahy).toEqual([])
})

test('AI (mock): „laminát do obývačky a spálne, vinyl do kuchyne, podložka a lišty“ → karta (laminát navyše, nie druhý) → Prijať → Vrátiť', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(120_000)
  const id = await zakazka05(testInfo)
  await nastavVolbyModulu(id, KOD_05, volby05([['laminat', ['m1']]]))
  const pred = await stav05(id)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_05)
  await otvorPanel(page)
  await prikaz(page, 'laminát do obývačky a spálne, vinyl do kuchyne, podložka a lišty')
  const prace = res(page).locator('[data-rz="prace-navrhu"] li')
  // laminát v Obývačke už je – návrh mu iba pridá Spálňu (jedna voľba = jedna podlaha)
  await expect(prace).toHaveText(['Podlaha – Spálňa · laminát · navyše', 'Podlaha – Kuchyňa · vinyl', 'Podložka pod podlahu', 'Soklové lišty', 'Prechodové lišty'], SERVER)
  await expect(res(page).getByText('AI', { exact: true })).toBeVisible()
  await expect(res(page)).not.toContainText(/vyrobok|laminat"|navrhni_/)
  await page.screenshot({ path: `${SNIMKY}/08-ai-karta-${testInfo.project.name}.png` })
  expect((await stav05(id)).podlahy).toEqual(pred.podlahy)

  await res(page).getByRole('button', { name: 'Prijať' }).click()
  await expect(res(page)).toContainText('Prijaté')
  await cakajNaUlozenie(page)
  const po = await stav05(id)
  expect(po.podlahy).toEqual([
    ['laminat', ['m1', 'm3'], 'r5'],
    ['vinyl', ['m2'], 'r5'],
  ])
  expect(po.dlazdice).toEqual(['podlaha', 'podlozka', 'prechod', 'sokel'])
  await sumaVPaneli(page, po.predaj)

  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené – zákazka je ako predtým.')
  await cakajNaUlozenie(page)
  const spat = await stav05(id)
  expect([spat.podlahy, spat.dlazdice, spat.predaj]).toEqual([pred.podlahy, pred.dlazdice, pred.predaj])
})

test('Uložiť zákazku ako skript → v zákazke s inými miestnosťami laminát do jej izieb s doplnkami → Vrátiť', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(150_000)
  const zdroj = await zakazka05(testInfo)
  await nastavVolbyModulu(zdroj, KOD_05, 'izby')
  expect((await stav05(zdroj)).predaj).toBe('1474.05')
  const nazovSkriptu = `${ZAKLAD} skript ${Date.now().toString(36)}`
  await otvorZakazku(page, zdroj)
  await otvorPanel(page)
  await prikaz(page, `ulož ako skript ${nazovSkriptu}`)
  const d = page.getByRole('dialog', { name: 'Uložiť zákazku ako skript' })
  await expect(d).toBeVisible(SERVER)
  const kroky = d.locator('[data-rz="kroky-skriptu"] [data-rz="krok-skriptu"]')
  await expect(kroky.filter({ hasText: obsahuje('Zapnúť konfigurátor: Podlaha') })).toHaveCount(1)
  await expect(kroky.filter({ hasText: obsahuje('Zvoliť 4 položky v konfigurátore Podlaha') })).toHaveCount(1)
  // izby sa zopakujú značkami (izba okrem mokrej a kuchyne) – žiadna veta o tom, čo sa nedostane
  await expect(d).not.toContainText('Do skriptu sa nedostanú')
  await page.screenshot({ path: `${SNIMKY}/09-ulozit-skript-${testInfo.project.name}.png` })
  await d.getByRole('button', { name: 'Uložiť skript' }).click()
  await expect(d).toHaveCount(0, SERVER)

  // iný byt: izba, kuchyňa, kúpeľňa, chodba, pracovňa – 05 vypnutý → skript menom
  const ciel = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} iný byt`, testInfo), INY_BYT_05, [])
  await page.keyboard.press('Escape')
  await otvorZakazku(page, ciel)
  await otvorPanel(page)
  await prikaz(page, nazovSkriptu)
  await expect(res(page)).toContainText(/Zvolené 4[\s\u00a0]položky v konfigurátore Podlaha, \+/, SERVER)
  await expect(res(page)).toContainText(obsahuje('Zapnuté: Podlaha.'))
  await cakajNaUlozenie(page)
  const po = await stav05(ciel)
  expect(po.zapnuty).toBe(true)
  // izby tohto bytu: Izba a Pracovňa (kuchyňa a kúpeľňa nie), k tomu podložka a lišty
  expect(po.podlahy).toEqual([['laminat', ['m1', 'm5'], 'r5']])
  expect(po.dlazdice).toEqual(['podlaha', 'podlozka', 'prechod', 'sokel'])
  await expect(res(page)).toContainText(suma(po.predaj))
  await page.screenshot({ path: `${SNIMKY}/10-skript-iny-byt-${testInfo.project.name}.png` })
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  const spat = await stav05(ciel)
  expect([spat.zapnuty, spat.podlahy, spat.riadky]).toEqual([false, [], []])
})

test('Ponuka s 05: upozornenie „príklad“ (2) so skokom, PDF a XLSX s údajmi výrobku, nová verzia a porovnanie', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(150_000)
  const id = await zakazka05(testInfo)
  await nastavVolbyModulu(id, KOD_05, volby05([['laminat', ['m1', 'm3', 'm4']], ['vinyl', ['m2']], ['drevena', ['m7']]], true))
  const pred = await stav05(id)
  await otvorZakazku(page, id, 4)
  const p = ponuka(page)
  await expect(p.riadok(KOD_05)).toContainText(suma(pred.predaj))
  const priklad = p.kontrola.locator(`[data-nalez="${KOD_05}"]`)
  await expect(priklad).toContainText(/05 Podlaha:\s*2\s+položky majú cenu „príklad“ – overte ich\./)
  await page.screenshot({ path: `${SNIMKY}/11-ponuka-priklad-${testInfo.project.name}.png` })
  await priklad.getByRole('button').click()
  await expect(page).toHaveURL(/\/modul\/podlaha/, SERVER)
  await expect(dynamicky(page)).toBeVisible()
  await krokVPase(page, 4).click()
  await expect(page).toHaveURL(/\/ponuka$/)

  // PDF: riadok podlahy s miestnosťami a údajmi výrobku (výrobca, dekor, rozmer, kód), predaj / MJ na 4 miesta
  const pdf = (await textPdf(page, '/api/export/pdf')).replace(/\s+/g, ' ')
  // (predmet laminátu sa v stĺpci zalomí – „… – Obývačka,“ a „Spálňa, Detská izba“ sú v dvoch riadkoch tabuľky)
  for (const t of [
    'Podlaha laminátová HOME Classic, klik sys. – Obývačka,',
    'Spálňa, Detská izba',
    'Výrobca EGGER · Rozmer (mm) 1292x193x10 · Kód produktu EHL085',
    'Materiál / popis Dub Lausanne svetlý',
    'Podlaha vinylová SPC, klik sys. – Kuchyňa',
    'Rozmer (mm) 1220x180x5 Materiál / popis Dub prírodný',
    'Podlaha drevená trojvrstvová – Chodba',
    'Podložka Silenzio Duo',
    'Výrobca EGGER · Rozmer (mm) 60x17x2400 · Kód produktu 6210501 Materiál / popis Dub white',
  ]) {
    expect(pdf, t).toContain(t)
  }
  expect(pdf).toMatch(/48,55 m² 21,7080 €/)

  // XLSX (interný Excel): hárok Podlaha – riadok laminátu s údajmi výrobku
  const odpoved = await page.request.get('/api/export/xlsx')
  expect(odpoved.status()).toBe(200)
  const zosit = new ExcelJS.Workbook()
  await zosit.xlsx.load(Buffer.from(await odpoved.body()) as unknown as ArrayBuffer)
  const riadky: string[][] = []
  for (const w of zosit.worksheets) {
    w.eachRow((r) => riadky.push((Array.isArray(r.values) ? r.values.slice(1) : []).map((x) => (x === null || x === undefined ? '' : typeof x === 'object' ? String((x as { result?: unknown }).result ?? JSON.stringify(x)) : String(x)).trim())))
  }
  const laminat = riadky.find((b) => b.includes('Podlaha laminátová HOME Classic, klik sys. – Obývačka, Spálňa, Detská izba'))
  expect(laminat, 'riadok laminátu v XLSX').toBeDefined()
  expect(laminat).toEqual(expect.arrayContaining(['EGGER', 'Dub Lausanne svetlý', '1292x193x10', 'EHL085']))

  // odoslanie (príklad neblokuje) → nová verzia (kópia s kartami a kódmi miestností) → porovnanie bez zmien
  await p.ciny.getByRole('button', { name: 'Odoslať klientovi' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
  await expect(p.stavVerzie).toContainText(/^Verzia 1 je uzamknutá ako odoslaná/)
  await p.stavVerzie.getByRole('button', { name: 'Vytvoriť novú verziu' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Vytvorená verzia 2' })).toBeVisible(SERVER)
  const v2 = await stav05(id)
  expect([v2.podlahy, v2.dlazdice, v2.riadky, v2.predaj]).toEqual([pred.podlahy, pred.dlazdice, pred.riadky, pred.predaj])
  await otvorStranku(page, `/zakazky/${id}`)
  const verzie = page.locator('[data-rz="verzie"]')
  await verzie.getByRole('button', { name: 'Porovnať verzie' }).click()
  await verzie.getByRole('group', { name: 'Porovnanie verzií' }).getByRole('button', { name: 'Porovnať' }).click()
  const porovnanie = page.locator('[data-rz="porovnanie"]')
  await expect(porovnanie).toContainText('Verzia 1 → Verzia 2')
  await expect(porovnanie).toContainText('Verzie sa nelíšia.')
})
