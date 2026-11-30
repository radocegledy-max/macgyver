import type { Page, TestInfo } from '@playwright/test'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { bocnyPanel, cakajNaUlozenie, jeMobil, konfiguratorVPaneli, krokVPase, nastrojeRamu, nazovZakazky, otvorZakazku, upracZakazky, vratitZmenu } from './priprava/k4'
import { dlazdica as konfiguratorVKroku1, oznamVypnutia } from './priprava/k4-kroky12'
import { akcieKonfiguratora, ponuka, suma, textPdf } from './priprava/k4-ponuka'
import { MIESTNOSTI_UKAZKY, zalozZakazkuSMiestnostami } from './priprava/k7'
import { dynamicky, otvorDynamicky } from './priprava/k7-skladanie'
import { upracSkripty } from './priprava/k10-agent'
import { nastavVolby, soSkupinami, STAVBA, stavStavby } from './priprava/k13-integracie'
import { expect, test } from './priprava/test'

/**
 * Integrácie konfigurátora 02 Stavba – materiál (kolo k13 / B3, docs/KONFIGURATOR-MATERIAL.md §4.3, §9): každá cesta,
 * ktorá mení zapnutie alebo voľby 01 Stavba – práca, prepočíta materiál 02 v tej istej dávke a jedno Vrátiť vráti
 * oboje – krok 1, „Vypnúť z ponuky“ / „Zapnúť“ v Ponuke, pravidlo agenta „vypni / zapni stavbu prácu“, skript firmy
 * (aj „Uložiť zákazku ako skript“ so skupinami 02), AI (mock e2e/ai-mock.json) – návrh prác v 01 a návrh zapnúť 01.
 * Server (strážca generovaných riadkov) každú dávku prijme – inak by uloženie skončilo konfliktom. Ponuka s 02:
 * upozornenie „príklad“ so skokom, PDF, XLSX, nová verzia a porovnanie. Stíšené skupiny = skupiny ostanú zapnuté,
 * riadky 02 zmiznú a suma 02 je 0 (vzhľad stíšenej skupiny overuje e2e/k13-skladanie-material.spec.ts).
 * Desk 1 440; krok 1 aj mobil 390. Testy idú za sebou a po sebe upracú zákazky a skripty.
 */

const ZAKLAD = 'K13 integrácie'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB))
const SERVER = { timeout: 20_000 }

test.describe.configure({ mode: 'serial' })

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

/** Predaj 02 z enginu nad uloženou zákazkou. */
const predaj02 = (r: Awaited<ReturnType<typeof stavStavby>>['rozpocet']) => vypocitajZakazku(r).moduly['stavba-material']?.predaj.zaokruhlene ?? '0.00'

/**
 * Zákazka so 7 miestnosťami ukážky, 01 a 02 zapnutými: 01 „Kompletná rekonštrukcia bytu“, 02 „Materiál ku všetkým
 * prácam“ (riadky materiálu z prác 01).
 */
async function zakazkaSMaterialom(testInfo: TestInfo): Promise<string> {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI_UKAZKY, [...STAVBA])
  await nastavVolby(id, 'stavba-praca', 'kompletna')
  await nastavVolby(id, 'stavba-material', 'vsetko')
  return id
}

/**
 * Suma 02 v bočnom paneli (od 1 024 px; na mobile je panel v zásuvke – overí sa engine nad uloženou zákazkou); 02 bez
 * riadkov (stíšené skupiny, iné položky zákazka nemá) = „bez položiek“.
 */
async function sumaVPaneli(page: Page, predaj: string | null): Promise<void> {
  if (jeMobil(page)) return
  await expect(konfiguratorVPaneli(bocnyPanel(page), 'stavba-material')).toContainText(predaj === null ? 'bez položiek' : suma(predaj))
}

test('krok 1: vypnutie 01 = materiál 02 sa neráta (riadky preč, skupiny ostanú) v tej istej dávke → Vrátiť → späť', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'desk 1 440 a mobil 390')
  test.setTimeout(120_000)
  const id = await zakazkaSMaterialom(testInfo)
  const pred = await stavStavby(id)
  expect(pred.riadky.length).toBeGreaterThan(10)
  expect(pred.skupiny.length).toBeGreaterThan(5)
  await otvorZakazku(page, id)
  const p01 = konfiguratorVKroku1(page, 'Stavba – práca')
  await expect(p01).toHaveAttribute('aria-pressed', 'true')
  await sumaVPaneli(page, predaj02(pred.rozpocet))

  await p01.click()
  await expect(p01).toHaveAttribute('aria-pressed', 'false')
  await expect(oznamVypnutia(page).vratit).toBeVisible()
  await cakajNaUlozenie(page)
  const vyp = await stavStavby(id)
  expect(vyp.zapnuty01).toBe(false)
  // stíšené: skupiny 02 ostanú zapnuté, riadky materiálu zmiznú, suma 02 je 0 – server dávku prijal (strážca)
  expect(vyp.skupiny).toEqual(pred.skupiny)
  expect(vyp.riadky).toEqual([])
  expect(predaj02(vyp.rozpocet)).toBe('0.00')
  await sumaVPaneli(page, null)

  // jedno Vrátiť vráti zapnutie 01 aj riadky 02
  await oznamVypnutia(page).vratit.click()
  await expect(p01).toHaveAttribute('aria-pressed', 'true')
  await cakajNaUlozenie(page)
  const spat = await stavStavby(id)
  expect(spat.zapnuty01).toBe(true)
  expect(spat.riadky).toEqual(pred.riadky)
  expect(predaj02(spat.rozpocet)).toBe(predaj02(pred.rozpocet))
  await sumaVPaneli(page, predaj02(pred.rozpocet))

  // znova vypnúť a vrátiť cez „Vrátiť zmenu“ v prvom riadku (ten istý krok histórie)
  await p01.click()
  await cakajNaUlozenie(page)
  expect((await stavStavby(id)).riadky).toEqual([])
  await vratitZmenu(page).click()
  await expect(p01).toHaveAttribute('aria-pressed', 'true')
  await cakajNaUlozenie(page)
  expect((await stavStavby(id)).riadky).toEqual(pred.riadky)
  // po obnovení stránky rovnaký stav (uložené na serveri)
  await page.reload()
  await pockajNaHydrataciu(page)
  await expect(p01).toHaveAttribute('aria-pressed', 'true')
  await sumaVPaneli(page, predaj02(pred.rozpocet))
})

test('Ponuka: „Vypnúť z ponuky“ 01 = 02 bez materiálu; „Zapnúť“ ho vráti', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(120_000)
  const id = await zakazkaSMaterialom(testInfo)
  const pred = await stavStavby(id)
  await otvorZakazku(page, id, 4)
  const p = ponuka(page)
  await expect(p.riadok('stavba-material')).toContainText(suma(predaj02(pred.rozpocet)))
  await (await akcieKonfiguratora(page, 'Stavba – práca')).getByRole('menuitem', { name: 'Vypnúť z ponuky' }).click()
  await expect(p.riadok('stavba-praca')).toHaveCount(0)
  await expect(p.riadok('stavba-material')).toHaveCount(0)
  await cakajNaUlozenie(page)
  const vyp = await stavStavby(id)
  expect([vyp.zapnuty01, vyp.riadky, vyp.skupiny]).toEqual([false, [], pred.skupiny])
  await p.vypnute.getByRole('button', { name: /^Vypnuté z ponuky/ }).click()
  await p.vypnute.getByRole('button', { name: 'Zapnúť do ponuky Stavba – práca' }).click()
  await expect(p.riadok('stavba-material')).toContainText(suma(predaj02(pred.rozpocet)))
  await cakajNaUlozenie(page)
  expect((await stavStavby(id)).riadky).toEqual(pred.riadky)
})

test('pravidlo agenta bez AI: „vypni stavbu prácu“ / „zapni stavbu prácu“ prepočíta 02; Vrátiť vráti oboje', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(120_000)
  const id = await zakazkaSMaterialom(testInfo)
  const pred = await stavStavby(id)
  await otvorZakazku(page, id)
  await otvorPanel(page)
  await prikaz(page, 'vypni stavbu prácu')
  await expect(res(page)).toContainText('Vypnuté: Stavba – práca.')
  await expect(res(page)).toContainText('bez AI')
  await cakajNaUlozenie(page)
  const vyp = await stavStavby(id)
  expect([vyp.zapnuty01, vyp.riadky, vyp.skupiny]).toEqual([false, [], pred.skupiny])
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  expect((await stavStavby(id)).riadky).toEqual(pred.riadky)

  // zo zákazky s vypnutým 01: „zapni …“ vráti materiál v tej istej dávke
  await prikaz(page, 'vypni stavbu prácu')
  await expect(res(page)).toContainText('Vypnuté: Stavba – práca.')
  await cakajNaUlozenie(page)
  await prikaz(page, 'zapni stavbu prácu')
  await expect(res(page)).toContainText('Zapnuté: Stavba – práca.')
  await cakajNaUlozenie(page)
  const zap = await stavStavby(id)
  expect([zap.zapnuty01, zap.riadky]).toEqual([true, pred.riadky])
})

test('skript s 01 aj 02: „ulož ako skript“ so skupinami (veta o úpravách) → v novej zákazke jedným príkazom 01 aj materiál → Vrátiť', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(150_000)
  const zdroj = await zakazkaSMaterialom(testInfo)
  // úpravy v 02, ktoré skript nenesie: tesniaca páska pri obklade „dodá klient“ (vypnutý riadok)
  await nastavVolby(zdroj, 'stavba-material', (k) => {
    const s = k.dlazdice.matObklad!
    const v = s.vyskyty[0]!
    return { ...k, dlazdice: { ...k.dlazdice, matObklad: { ...s, vyskyty: [{ ...v, sucasti: { ...v.sucasti, paska: { zapnuta: false } } }] } } }
  })
  const vzor = await stavStavby(zdroj)
  const nazovSkriptu = `${ZAKLAD} skript ${Date.now().toString(36)}`
  await otvorZakazku(page, zdroj)
  await otvorPanel(page)
  await prikaz(page, `ulož ako skript ${nazovSkriptu}`)
  const d = page.getByRole('dialog', { name: 'Uložiť zákazku ako skript' })
  await expect(d).toBeVisible(SERVER)
  const kroky = d.locator('[data-rz="kroky-skriptu"] [data-rz="krok-skriptu"]')
  await expect(kroky.filter({ hasText: obsahuje('Zapnúť konfigurátory: Stavba – práca a Stavba – materiál') })).toHaveCount(1)
  // kolo k21 C12: materiál k práci sú „položky“, nie „práce“
  const n = vzor.skupiny.length
  await expect(kroky.filter({ hasText: obsahuje(`Zvoliť ${n} ${n === 1 ? 'položku' : n <= 4 ? 'položky' : 'položiek'} v Stavbe – materiál`) })).toHaveCount(1)
  await expect(d).toContainText(obsahuje('Do skriptu sa nedostanú ručné úpravy pri 1 práci (vybrané miestnosti, vlastné množstvo alebo prepnuté súčasti – skript použije predvolené).'))
  await d.getByRole('button', { name: 'Uložiť skript' }).click()
  await expect(d).toHaveCount(0, SERVER)

  // nová zákazka: miestnosti, 01 aj 02 vypnuté a bez volieb → skript menom
  const ciel = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} cieľ`, testInfo), MIESTNOSTI_UKAZKY, [])
  await page.keyboard.press('Escape')
  await otvorZakazku(page, ciel)
  await otvorPanel(page)
  await prikaz(page, nazovSkriptu)
  await expect(res(page)).toContainText(new RegExp(`Zvolených${NB}\\d+${NB}prác a \\d+${NB}polož(ka|ky|iek) v 2${NB}konfigurátoroch`), SERVER)
  await expect(res(page)).toContainText(obsahuje('Zapnuté: Stavba – práca a Stavba – materiál.'))
  await cakajNaUlozenie(page)
  const po = await stavStavby(ciel)
  expect(po.zapnuty01).toBe(true)
  expect(po.skupiny).toEqual(vzor.skupiny)
  expect(po.riadky01).toBe(vzor.riadky01)
  // skupiny s predvolenými riadkami – tesniaca páska pri obklade je tu (vo vzore „dodá klient“)
  expect(po.riadky.filter((x) => !vzor.riadky.includes(x))).toEqual(['Hydroizolačná páska 12cm – obklad stien'])
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  const spat = await stavStavby(ciel)
  expect([spat.zapnuty01, spat.skupiny, spat.riadky, spat.riadky01]).toEqual([false, [], [], 0])
})

test('AI (mock): návrh prác v 01 → Prijať → riadky 02 pribudnú (stíšené skupiny ožijú) → Vrátiť', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(120_000)
  const miestnosti = MIESTNOSTI_UKAZKY.filter((m) => ['Obývačka', 'Spálňa', 'Kúpeľňa'].includes(m.nazov))
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), miestnosti, [...STAVBA])
  // 02: materiál na maľbu, obklad a dlažbu; 01 zatiaľ bez prác – skupiny sú stíšené
  await nastavVolby(id, 'stavba-material', soSkupinami('matMalbaBiela', 'matObklad', 'matDlazba'))
  expect((await stavStavby(id)).riadky).toEqual([])
  await otvorZakazku(page, id)
  await otvorDynamicky(page)
  await otvorPanel(page)
  await prikaz(page, 'vymaľuj obývačku a spálňu na bielo, v kúpeľni obklad a dlažba')
  await expect(res(page).locator('[data-rz="prace-navrhu"] li')).toHaveCount(3, SERVER)
  // suma návrhu zahrnie aj materiál: riadok „predaj Stavba – materiál“ 0,00 € → …, rozdiel celej zákazky
  await expect(res(page)).toContainText(obsahuje('predaj Stavba – materiál0,00 € →'))
  await res(page).getByRole('button', { name: 'Prijať' }).click()
  await expect(res(page)).toContainText('Prijaté')
  await cakajNaUlozenie(page)
  const po = await stavStavby(id)
  expect(po.riadky.filter((x) => x.endsWith('– maľba biela')).length).toBeGreaterThan(0)
  expect(po.riadky.filter((x) => x.endsWith('– obklad stien')).length).toBeGreaterThan(0)
  expect(po.riadky.filter((x) => x.endsWith('– dlažba')).length).toBeGreaterThan(0)
  expect(Number(predaj02(po.rozpocet))).toBeGreaterThan(0)
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené – zákazka je ako predtým.')
  await cakajNaUlozenie(page)
  const spat = await stavStavby(id)
  expect([spat.riadky, spat.riadky01]).toEqual([[], 0])
  expect(spat.skupiny).toEqual(['matDlazba', 'matMalbaBiela', 'matObklad'])
})

test('AI (mock): agent navrhne zapnúť 01 → Prijať → materiál 02 v tej istej dávke → Vrátiť', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(120_000)
  const id = await zakazkaSMaterialom(testInfo)
  const pred = await stavStavby(id)
  // 01 vypnutý (krok 1) – 02 bez materiálu
  await otvorZakazku(page, id)
  await konfiguratorVKroku1(page, 'Stavba – práca').click()
  await cakajNaUlozenie(page)
  expect((await stavStavby(id)).riadky).toEqual([])
  await otvorPanel(page)
  await prikaz(page, 'priprav kúpeľňu')
  await expect(res(page).getByRole('button', { name: 'Prijať' })).toBeVisible(SERVER)
  await res(page).getByRole('button', { name: 'Prijať' }).click()
  await expect(res(page)).toContainText('Prijaté')
  await cakajNaUlozenie(page)
  const po = await stavStavby(id)
  expect([po.zapnuty01, po.riadky]).toEqual([true, pred.riadky])
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  expect((await stavStavby(id)).riadky).toEqual([])
})

test('Ponuka s 02: upozornenie „príklad“ so skokom na riadok, PDF a XLSX s riadkami materiálu, nová verzia a porovnanie', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(150_000)
  const id = await zakazkaSMaterialom(testInfo)
  const pred = await stavStavby(id)
  await otvorZakazku(page, id, 4)
  const p = ponuka(page)
  await expect(p.riadok('stavba-material')).toContainText(suma(predaj02(pred.rozpocet)))
  // upozornenie „príklad“ 02 (neblokuje) so skokom do konfigurátora 02 na riadok
  const priklad = p.kontrola.locator('[data-nalez="stavba-material"]')
  await expect(priklad).toContainText(/02 Stavba – materiál:\s*\d+\s+(položka má|položky majú|položiek má) cenu „príklad“ – overte (ich|ju)\./)
  await priklad.getByRole('button').click()
  await expect(page).toHaveURL(/\/modul\/stavba-material/, SERVER)
  await expect(dynamicky(page)).toBeVisible()
  await krokVPase(page, 4).click()
  await expect(page).toHaveURL(/\/ponuka$/)

  // PDF a XLSX: riadky materiálu sú bežné položky
  const predmet = pred.riadky.find((x) => x.startsWith('Samonivelizačná hmota')) ?? (pred.riadky[0] as string)
  const pdf = await textPdf(page, '/api/export/pdf')
  expect(pdf).toContain('Stavba – materiál')
  expect(pdf.replace(/\s+/g, ' ')).toContain(predmet)
  const odpoved = await page.request.get('/api/export/xlsx')
  expect(odpoved.status()).toBe(200)
  expect(Buffer.from(await odpoved.body()).subarray(0, 2).toString()).toBe('PK')

  // odoslanie (príklad neblokuje) → nová verzia (kópia s voľbami 02) → porovnanie bez falošných zmien
  await p.ciny.getByRole('button', { name: 'Odoslať klientovi' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
  await expect(p.stavVerzie).toContainText(/^Verzia 1 je uzamknutá ako odoslaná/)
  await p.stavVerzie.getByRole('button', { name: 'Vytvoriť novú verziu' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Vytvorená verzia 2' })).toBeVisible(SERVER)
  const v2 = await stavStavby(id)
  expect([v2.skupiny, v2.riadky]).toEqual([pred.skupiny, pred.riadky])
  await otvorStranku(page, `/zakazky/${id}`)
  const verzie = page.locator('[data-rz="verzie"]')
  await verzie.getByRole('button', { name: 'Porovnať verzie' }).click()
  await verzie.getByRole('group', { name: 'Porovnanie verzií' }).getByRole('button', { name: 'Porovnať' }).click()
  const porovnanie = page.locator('[data-rz="porovnanie"]')
  await expect(porovnanie).toContainText('Verzia 1 → Verzia 2')
  await expect(porovnanie).toContainText('Verzie sa nelíšia.')
})
