import type { Page } from '@playwright/test'
import { cakajNaUlozenie, nazovZakazky, otvorZakazku, prihlasenyAko, upracZakazky } from './priprava/k4'
import { nastavVolbyModulu } from './priprava/k7'
import { krok, lista, otazkaKroku, otvorDynamicky, otvorRozpocet, zavriRozpocet } from './priprava/k7-skladanie'
import { bezPretecenia } from './priprava/k7-miestnosti'
import { riadkyModulu } from './priprava/k13-skladanie'
import { blok, cakajBlok, cipKam, cipNaraz, doplnok, karta, rozpocet05, teloBloku, zalozZakazku05 } from './priprava/k16-skladanie'
import { expect, test } from './priprava/test'

/**
 * Konfigurátor 05 Podlaha v zákazke (kolo k16 B1, docs/KONFIGURATOR-PODLAHA.md §5, schválená ukážka 05): zákazka so
 * 7 miestnosťami vzoru 01 (Obývačka 5,2 × 4,2, Chodba s 5 dverami) a s plávajúcou podlahou v 01 v Obývačke, Spálni,
 * Detskej izbe a Chodbe → štart „Laminát do izieb“ (1 474,05 €, 4 položky) → Vrátiť → pás návrhu (55,90 m², 1 213,48 €;
 * pás zmizne) → Vrátiť → karta Laminát (blok bez miestností) → Obývačka → „Izby · 3“ → rezerva 10 % a späť → vlastná 8 %
 * (focus ostal) a späť → cena a späť → karta Vinyl → Kuchyňa, Chodba → presun Obývačky (oznam, Vrátiť) → krok 2
 * „Pridať všetky tri“ (2 099,29 €, 5 položiek) → 15 → 12 a späť → 2,4 → 2,5 a späť → Chodba v lištách a späť →
 * prechodové „+“ a „podľa návrhu“ → vypnutý riadok laminátu a späť → ✕ laminátu → Vrátiť → „+ Iná podlaha“ Korok
 * 35 € do Detskej izby → editor miestností (Obývačka 6,0 × 4,2, Pracovňa, odobrať Spálňu) → Ctrl Z; štarty „celý byt
 * okrem kúpeľne a WC“ (2 025,69 €) a „ako pokládka“ (1 688,32 €) na čistých zákazkách; drevená Obývačka + podložka +
 * soklové lišty (1 291,56 €; prechodové návrh 0); Čitateľ. Desk 1 440, lap 1 024 (rozpočet v dialógu), mobil 390.
 * Testy po sebe upracú zákazky. „Uložiť do Správy“ (server – agent Správy) tu nie je.
 */

const ZAKLAD = 'K16 skladanie podlaha'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`)
const obsahuje = (text: string) => new RegExp(vyraz(text))
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)

const chyby: string[] = []

test.describe.configure({ mode: 'serial' })

test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('console', (s) => {
    if (s.type() === 'error') chyby.push(s.text())
  })
  page.on('pageerror', (e) => chyby.push(e.message))
})

test.afterEach(async ({ page }) => {
  await page.waitForLoadState('networkidle').catch(() => {})
  expect(chyby, 'chyby v konzole prehliadača').toEqual([])
})

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
})

/** Suma a počet položiek modulu v spodnej lište („4 položky · 1 474,05 €“). */
async function stav(page: Page, text: string): Promise<void> {
  await expect(lista(page).stav).toContainText(obsahuje(text))
}

/** Vrátiť z oznamu v spodnej lište (s kontrolou textu oznamu). */
async function vratOznam(page: Page, text?: string): Promise<void> {
  if (text) await expect(lista(page).oznam).toContainText(obsahuje(text))
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
}

/** Popis bloku otvorenej podlahy („48,55 m² · spolu 1 053,92 €“). */
async function meta(page: Page, volba: string, text: string): Promise<void> {
  await expect(blok(page, volba).locator('[data-rz="meta-bloku"]')).toHaveText(presne(text))
}

/** Prejde na krok klikom v páse krokov. */
async function naKrok(page: Page, nazov: string, otazka: string): Promise<void> {
  await krok(page, nazov).click()
  await expect(otazkaKroku(page)).toHaveText(otazka)
}

/** Otvorí blok voľby klikom na jej kartu (pridaná karta blok iba otvorí). */
async function otvorKartu(page: Page, volba: string): Promise<void> {
  await karta(page, volba).click()
  await cakajBlok(page, volba)
}

/** Hlavička dlaždice kroku 2 („4 bal · 197,78 €“). */
async function hlavicka(page: Page, id: string, text: string): Promise<void> {
  await expect(doplnok(page, id).locator('[data-rz="cena-dlazdice"]')).toHaveText(presne(text))
}

test('štart, pás návrhu, karty, Naraz:, rezerva, vlastné %, cena, dve podlahy a presun (1 474,05 → 1 553,60 €)', async ({ page }, testInfo) => {
  const id = await zalozZakazku05(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'podlaha')
  await expect(page.getByRole('heading', { level: 1, name: 'Podlaha' })).toBeVisible()
  await expect(otazkaKroku(page)).toHaveText('Aká podlaha kam pôjde?')

  // rýchle štarty s počtom položiek a sumou – aj „ako pokládka“ podľa 01
  const starty = page.locator('[data-rz="rychly-start"]')
  await expect(starty).toHaveCount(3)
  await expect(starty.nth(0)).toHaveText(obsahuje('Laminát do izieb4 položky · 1 474 €'))
  await expect(starty.nth(1)).toHaveText(obsahuje('4 položky · 2 026 €'))
  await expect(starty.nth(2)).toHaveText(obsahuje('4 položky · 1 688 €'))
  await expect(page.locator('[data-rz="rychly-start"][data-nedostupny]')).toHaveCount(0)
  await starty.first().click()
  await cakajNaUlozenie(page)
  await stav(page, '4 položky · 1 474,05 €')
  await expect(starty).toHaveCount(0)
  expect((await riadkyModulu(id, 'podlaha')).map((r) => [r.predmet, Number(r.mnozstvo)])).toEqual([
    ['Podlaha laminátová HOME Classic, klik sys. – Obývačka, Spálňa, Detská izba', 48.55],
    ['Podložka Silenzio Duo', 4],
    ['Soklová lišta', 20],
    ['Lišta prechodová', 2],
  ])
  await expect(krok(page, 'Podlaha')).toContainText(obsahuje('1 · 1 054 €'))
  await expect(krok(page, 'Podložka a lišty')).toContainText(obsahuje('3 · 420 €'))
  // rozpočet: jedna sekcia firmy „Materiál“ s „odkiaľ“
  const roz = await otvorRozpocet(page)
  expect(await rozpocet05(roz)).toEqual({
    sekcie: [['Materiál', '1 474,05 €']],
    riadky: [
      ['Podlaha laminátová HOME Classic, klik sys. – Obývačka, Spálňa, Detská izba', '46,24 m² + 5 %'],
      ['Podložka Silenzio Duo', '1 bal na 15 m²'],
      ['Soklová lišta', 'obvod 43,60 m + 5 %, lišta má 2,4 m'],
      ['Lišta prechodová', 'návrh'],
    ],
  })
  await zavriRozpocet(page)
  // pás návrhu hovorí iba o Chodbe, ktorá podlahu ešte nemá
  await expect(page.locator('[data-rz="veta-prepojenia"]')).toHaveText(presne('V Stavbe – práca sa kladie plávajúca podlaha aj v miestnosti Chodba (7,00 m²).'))
  await vratOznam(page, 'Nastavené: Laminát do izieb')
  await stav(page, '0 položiek · 0,00 €')
  await expect(starty).toHaveCount(3)

  // pás návrhu: laminát do 4 miestností pokládky (55,90 m², 1 213,48 €); pás zmizne
  const pas = page.locator('[data-rz="pas-prepojenia"]')
  await expect(pas.locator('[data-rz="veta-prepojenia"]')).toHaveText(presne('V Stavbe – práca sa kladie plávajúca podlaha v miestnostiach Obývačka, Spálňa, Detská izba a Chodba (53,24 m²).'))
  await pas.getByRole('button', { name: 'Laminát do tých istých miestností' }).click()
  await cakajNaUlozenie(page)
  await cakajBlok(page, 'laminat')
  await meta(page, 'laminat', '55,90 m² · spolu 1 213,48 €')
  await expect(pas).toHaveCount(0)
  await stav(page, '1 položka · 1 213,48 €')
  await vratOznam(page, 'Laminát HOME Classic: Obývačka, Spálňa, Detská izba a Chodba')
  await stav(page, '0 položiek · 0,00 €')
  await expect(pas).toHaveCount(1)

  // karta Laminát: blok bez miestností, žiadny riadok
  const lam = karta(page, 'laminat')
  await expect(lam).toContainText(obsahuje('21,71 € / m²z cenníka'))
  await expect(lam).toContainText(obsahuje('EGGER · Dub Lausanne svetlý · 1292 × 193 × 10 mm'))
  await expect(karta(page, 'vinyl')).toContainText(obsahuje('28,80 € / m²príklad'))
  await otvorKartu(page, 'laminat')
  await cakajNaUlozenie(page)
  await meta(page, 'laminat', 'zatiaľ bez miestností')
  await expect(teloBloku(page).locator('[data-rz="kam-pojde-veta"]')).toHaveText('Ťuknite na miestnosti, kam podlaha pôjde.')
  await expect(lam).toHaveAttribute('aria-expanded', 'true')
  await expect(lam.locator('[data-rz="suma-karty"]')).toHaveText('pridaná · zatiaľ bez miestností')
  await stav(page, '0 položiek · 0,00 €')
  expect(await riadkyModulu(id, 'podlaha')).toEqual([])
  // klik na pridanú kartu blok iba otvorí (neodoberie)
  await karta(page, 'laminat').click()
  await expect(blok(page, 'laminat')).toHaveCount(1)

  // Obývačka (22,93 m², 497,76 €) → „Izby · 3“ (48,55 m², 1 053,92 €)
  await cipKam(page, 'm1').click()
  await cakajNaUlozenie(page)
  await meta(page, 'laminat', '22,93 m² · spolu 497,76 €')
  await expect(cipKam(page, 'm1')).toHaveAttribute('aria-pressed', 'true')
  await cipNaraz(page, 'izby').click()
  await cakajNaUlozenie(page)
  await meta(page, 'laminat', '48,55 m² · spolu 1 053,92 €')
  await expect(cipNaraz(page, 'izby')).toHaveAttribute('aria-pressed', 'true')
  await expect(teloBloku(page).locator('[data-rz="veta-rezervy"]')).toHaveText(presne('46,24 m² + 5 % = 48,55 m²'))
  await expect(lam.locator('[data-rz="suma-karty"]')).toHaveText(presne('48,55 m² · 1 053,92 €'))

  // rezerva 10 % (50,86 m², 1 104,07 €) a späť
  const rez = teloBloku(page).locator('[data-rz="rezerva"]')
  await rez.locator('label').filter({ hasText: /^10/ }).click()
  await cakajNaUlozenie(page)
  await meta(page, 'laminat', '50,86 m² · spolu 1 104,07 €')
  await rez.locator('label').filter({ hasText: /^5/ }).click()
  await cakajNaUlozenie(page)
  await meta(page, 'laminat', '48,55 m² · spolu 1 053,92 €')

  // vlastná 8 % (49,94 m²) – písanie nestratí focus – a späť
  await rez.locator('label').filter({ hasText: 'vlastná' }).click()
  const pct = rez.getByRole('textbox', { name: /Vlastná rezerva v percentách/ })
  await expect(pct).toBeFocused()
  await expect(pct).toHaveValue('5')
  await page.keyboard.type('8')
  await meta(page, 'laminat', '49,94 m² · spolu 1 084,10 €')
  await expect(pct).toBeFocused()
  await page.keyboard.press('Enter')
  await cakajNaUlozenie(page)
  await rez.locator('label').filter({ hasText: /^5/ }).click()
  await cakajNaUlozenie(page)
  await meta(page, 'laminat', '48,55 m² · spolu 1 053,92 €')
  await expect(pct).toHaveCount(0)

  // cena: „upravené“ a „pôvodná“, späť
  const riadok = teloBloku(page).locator('[data-rz="riadok-materialu"][data-sucast="hl"]')
  await riadok.locator('[data-rz="cena-vyskytu"] input').fill('25')
  await cakajNaUlozenie(page)
  await expect(riadok.locator('[data-rz="stitok-ceny"]')).toHaveText('upravené')
  await expect(riadok).toContainText(obsahuje('pôvodne 21,71 €'))
  await meta(page, 'laminat', '48,55 m² · spolu 1 213,75 €')
  await riadok.getByRole('button', { name: 'pôvodná cena' }).click()
  await cakajNaUlozenie(page)
  await expect(riadok.locator('[data-rz="stitok-ceny"]')).toHaveText('z cenníka')
  await meta(page, 'laminat', '48,55 m² · spolu 1 053,92 €')

  // karta Vinyl → Kuchyňa, Chodba (17,35 m², 499,68 €); laminát sa zbalí do riadku
  await otvorKartu(page, 'vinyl')
  await cakajNaUlozenie(page)
  await expect(blok(page, 'laminat').locator('[data-rz="nazov-bloku"]')).toHaveText(obsahuje('Laminát HOME Classic · Obývačka, Spálňa, Detská izba'))
  await expect(cipKam(page, 'm1')).toHaveText(obsahuje('Obývačka · laminát'))
  await cipKam(page, 'm2').click()
  await cakajNaUlozenie(page)
  await cipKam(page, 'm7').click()
  await cakajNaUlozenie(page)
  await meta(page, 'vinyl', '17,35 m² · spolu 499,68 €')
  await expect(teloBloku(page).locator('[data-rz="poznamka-vyskytu"]')).toHaveText('Podložka je súčasťou podlahy.')
  await stav(page, '2 položky · 1 553,60 €')

  // ťuk na Obývačku vo vinyle: presun z laminátu s oznamom, Vrátiť
  await cipKam(page, 'm1').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText('Obývačka: Laminát HOME Classic\u00a0→ Vinyl SPC, klik')
  await meta(page, 'vinyl', '40,28 m² · spolu 1 160,06 €')
  await vratOznam(page)
  await meta(page, 'vinyl', '17,35 m² · spolu 499,68 €')
  await stav(page, '2 položky · 1 553,60 €')
  await bezPretecenia(page)
})

test('krok 2: Pridať všetky tri (2 099,29 €), m² v balení, dĺžka lišty, Kde, prechodové, vypnutý riadok, ✕ laminátu, Iná podlaha, miestnosti', async ({ page }, testInfo) => {
  const id = await zalozZakazku05(nazovZakazky(ZAKLAD, testInfo))
  // laminát v izbách a vinyl v Kuchyni a Chodbe (kombinácia ukážky) – akcie jadra ako klik
  await nastavVolbyModulu(id, 'podlaha', (konfig) => ({
    ...konfig,
    dlazdice: {
      podlaha: {
        zapnuta: true,
        vyskyty: [
          { id: crypto.randomUUID(), parametre: { vyrobok: 'laminat' }, miestnosti: ['m1', 'm3', 'm4'], vlastne: null, kusy: null, rozmer: null, sucasti: {} },
          { id: crypto.randomUUID(), parametre: { vyrobok: 'vinyl' }, miestnosti: ['m2', 'm7'], vlastne: null, kusy: null, rozmer: null, sucasti: {} },
        ],
      },
    },
  }))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, 'podlaha')
  await expect(otazkaKroku(page)).toHaveText('Čo treba pod podlahu a okolo nej?')
  const odp = page.locator('[data-rz="odporucanie"]')
  await expect(odp).toContainText('K novej podlahe patrí podložka a lišty.')
  await expect(odp.getByRole('button')).toHaveText(obsahuje('Pridať všetky tri · 545,69 €'))
  await hlavicka(page, 'podlozka', '49,45 € / bal')
  await odp.getByRole('button').click()
  await cakajNaUlozenie(page)
  await stav(page, '5 položiek · 2 099,29 €')
  await expect(odp).toHaveCount(0)
  await hlavicka(page, 'podlozka', '4 bal · 197,78 €')
  await hlavicka(page, 'sokel', '28 ks · 225,80 €')
  await hlavicka(page, 'prechod', '4 ks · 122,10 €')
  const pod = doplnok(page, 'podlozka')
  await expect(pod.locator('[data-rz="veta-delitela"]')).toHaveText(obsahuje('4 bal – jedno vystačí na m² · podlaha 48,55 m²'))
  await expect(pod.locator('[data-rz="rozpis-doplnku"]')).toHaveText(presne('Laminát HOME Classic 48,55 m² · Vinyl SPC, klik má podložku v sebe'))
  await expect(pod.locator('[data-rz="polozka-doplnku"]')).toHaveText(presne('Podložka Silenzio Duo · EGGER'))

  // 15 → 12 m² v balení (5 bal, „upravené“) a späť
  const balenie = pod.locator('[data-rz="pole-delitela"] input')
  await expect(balenie).toHaveValue('15')
  await balenie.fill('12')
  await cakajNaUlozenie(page)
  await hlavicka(page, 'podlozka', '5 bal · 247,23 €')
  await stav(page, '5 položiek · 2 148,74 €')
  await expect(pod.locator('[data-rz="stav-pravidla"]')).toContainText(obsahuje('upravené'))
  await expect(pod.locator('[data-rz="stav-pravidla"]')).toContainText(obsahuje('pôvodne 15'))
  await pod.getByRole('button', { name: /^pôvodné/ }).click()
  await cakajNaUlozenie(page)
  await hlavicka(page, 'podlozka', '4 bal · 197,78 €')

  // dĺžka lišty 2,4 → 2,5 (27 ks, 2 091,23 €) a späť
  const sok = doplnok(page, 'sokel')
  await expect(sok.locator('[data-rz="veta-hlavneho"]')).toHaveText(obsahuje('28 ks – obvod miestností bez dverí 64,00 m + % · lišta má m'))
  await sok.locator('[data-rz="pole-delitel"] input').fill('2,5')
  await cakajNaUlozenie(page)
  await hlavicka(page, 'sokel', '27 ks · 217,74 €')
  await stav(page, '5 položiek · 2 091,23 €')
  await expect(sok.locator('[data-rz="stav-pravidla"]')).toContainText(obsahuje('pôvodne 2,4 m'))
  await sok.getByRole('button', { name: /^pôvodné/ }).click()
  await cakajNaUlozenie(page)
  await stav(page, '5 položiek · 2 099,29 €')

  // vypnúť Chodbu v lištách (55,20 m → 25 ks) a späť
  const chodba = sok.locator('[data-rz="kde-vynechania-miestnost"][data-kod="m7"]')
  await expect(chodba).toHaveAttribute('aria-pressed', 'true')
  await chodba.click()
  await cakajNaUlozenie(page)
  await expect(chodba).toHaveAttribute('aria-pressed', 'false')
  await hlavicka(page, 'sokel', '25 ks · 201,61 €')
  await stav(page, '5 položiek · 2 075,10 €')
  await chodba.click()
  await cakajNaUlozenie(page)
  await hlavicka(page, 'sokel', '28 ks · 225,80 €')

  // prechodové „+“ (5, „upravené · návrh 4“) a „podľa návrhu“
  const pre = doplnok(page, 'prechod')
  await expect(pre.locator('[data-rz="veta-navrhu"]')).toHaveText(presne('Návrh: 4 – o jednu menej než miestností s novou podlahou'))
  await pre.locator('[data-rz="kus-viac"]').click()
  await cakajNaUlozenie(page)
  await expect(pre.locator('[data-rz="kusy"] input')).toHaveValue('5')
  await expect(pre.locator('[data-rz="veta-navrhu"]')).toHaveText(obsahuje('upravenénávrh 4podľa návrhu'))
  await stav(page, '5 položiek · 2 129,81 €')
  await pre.getByRole('button', { name: /^podľa návrhu/ }).click()
  await cakajNaUlozenie(page)
  await expect(pre.locator('[data-rz="kusy"] input')).toHaveValue('4')
  await stav(page, '5 položiek · 2 099,29 €')

  // vypnutý riadok laminátu: podložka a lišty ostávajú
  await naKrok(page, 'Podlaha', 'Aká podlaha kam pôjde?')
  await otvorKartu(page, 'laminat')
  const hl = teloBloku(page).locator('[data-rz="riadok-materialu"][data-sucast="hl"]')
  await hl.getByRole('switch').click()
  await cakajNaUlozenie(page)
  await expect(hl.locator('[data-rz="riadok-nerata"]')).toHaveText(
    'Neráta sa – napríklad keď to kupuje klient sám. Podložka pod podlahu, soklové lišty a prechodové lišty sa rátajú ďalej.',
  )
  await expect(hl.locator('[data-rz="suma-riadku"]')).toHaveText(presne('+ 1 053,92 €'))
  await meta(page, 'laminat', '48,55 m² · neráta sa')
  await stav(page, '4 položky · 1 045,37 €')
  expect((await riadkyModulu(id, 'podlaha')).map((r) => r.predmet)).toEqual(['Podlaha vinylová SPC, klik sys. – Kuchyňa, Chodba', 'Podložka Silenzio Duo', 'Soklová lišta', 'Lišta prechodová'])
  await hl.getByRole('switch').click()
  await cakajNaUlozenie(page)
  await stav(page, '5 položiek · 2 099,29 €')

  // ✕ laminátu: podložka bez podlahy, ktorá ju potrebuje (riadok zmizne), lišty na vinyl – Vrátiť
  await blok(page, 'laminat').locator('[data-rz="odobrat-vyskyt"]').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText('Odobraté: Laminát HOME Classic')
  await expect(karta(page, 'laminat')).toBeFocused()
  await naKrok(page, 'Podložka a lišty', 'Čo treba pod podlahu a okolo nej?')
  await hlavicka(page, 'podlozka', 'zatiaľ 0 bal')
  await expect(pod.locator('[data-rz="veta-delitela"]')).toHaveText('Zatiaľ nie je z čoho rátať – dopočíta sa samo.')
  await hlavicka(page, 'sokel', '9 ks · 72,58 €')
  await expect(pre.locator('[data-rz="veta-navrhu"]')).toHaveText(presne('Návrh: 1 – o jednu menej než miestností s novou podlahou'))
  expect((await riadkyModulu(id, 'podlaha')).map((r) => r.predmet)).toEqual(['Podlaha vinylová SPC, klik sys. – Kuchyňa, Chodba', 'Soklová lišta', 'Lišta prechodová'])
  await page.keyboard.press('Control+z')
  await cakajNaUlozenie(page)
  await stav(page, '5 položiek · 2 099,29 €')

  // ✕ podložky v rozpočte odoberie celú dlaždicu (oznam s Vrátiť)
  const roz = await otvorRozpocet(page)
  const riadokPodlozky = roz.locator('[data-rz="riadok-rozpoctu"]').filter({ hasText: 'Podložka Silenzio Duo' })
  await riadokPodlozky.getByRole('button', { name: /Odobrať celú voľbu/ }).click()
  await cakajNaUlozenie(page)
  await zavriRozpocet(page)
  await expect(lista(page).oznam).toContainText('Odobraté: Podložka pod podlahu')
  await expect(doplnok(page, 'podlozka')).not.toHaveAttribute('data-zapnuta')
  await vratOznam(page)
  await stav(page, '5 položiek · 2 099,29 €')

  // „+ Iná podlaha“ Korok 35 € do Detskej izby (presun z laminátu)
  await naKrok(page, 'Podlaha', 'Aká podlaha kam pôjde?')
  await page.locator('[data-rz="karta-ina"]').click()
  const forma = page.locator('[data-rz="karta-ina-formular"]')
  await expect(forma.getByLabel('Názov')).toBeFocused()
  await forma.getByLabel('Názov').fill('Korok')
  await forma.getByLabel(/^Cena za/).fill('35')
  await forma.getByLabel(/^Cena za/).press('Enter')
  await cakajNaUlozenie(page)
  await expect(forma).toHaveCount(0)
  const korok = page.locator('[data-rz="karta"]').filter({ hasText: 'Korok' })
  await expect(korok).toContainText(obsahuje('35,00 € / m²vlastná'))
  await cipKam(page, 'm4').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText('Detská izba: Laminát HOME Classic\u00a0→ Korok')
  await expect(page.locator('[data-rz="pridane-karty"] [data-rz="vyskyt"][data-otvoreny] [data-rz="meta-bloku"]')).toHaveText(presne('11,34 m² · spolu 396,90 €'))
  await expect(teloBloku(page).locator('[data-rz="stitok-ceny"]')).toHaveText('vlastná')

  // editor miestností v páse: Obývačka 6,0 × 4,2 (všetko sa prepočíta), Pracovňa (bez podlahy), odobrať Spálňu → Ctrl Z
  const pasM = page.locator('[data-rz="pas-miestnosti"]')
  await pasM.locator('[data-rz="upravit-miestnosti"]').click()
  await pasM.locator('[data-miestnost="m1"] [data-pole="dlzka"]').fill('6')
  await cakajNaUlozenie(page)
  await expect(blok(page, 'laminat').locator('[data-rz="mnozstvo-vyskytu"]')).toHaveText(presne('40,74 m²'))
  await pasM.locator('[data-rz="pridat-miestnost"]').click()
  await pasM.locator('[data-rz="cipy-miestnosti"] button').filter({ hasText: /^Vlastný názov$/ }).click()
  await cakajNaUlozenie(page)
  const nazov = pasM.locator('[data-miestnost="m8"] [data-pole="nazov"]')
  await nazov.fill('Pracovňa')
  await nazov.press('Tab')
  await cakajNaUlozenie(page)
  await expect(cipKam(page, 'm8')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('[data-rz="karta"][data-volba="laminat"] [data-rz="suma-karty"]')).toHaveText(presne('40,74 m² · 884,38 €'))
  await pasM.locator('[data-miestnost="m3"] [data-rz="odobrat-miestnost"]').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText('Odobratá miestnosť: Spálňa')
  await expect(blok(page, 'laminat').locator('[data-rz="mnozstvo-vyskytu"]')).toHaveText(presne('26,46 m²'))
  await page.locator('[data-rz="nadpis-kroku"]').focus()
  await page.keyboard.press('Control+z')
  await cakajNaUlozenie(page)
  await expect(blok(page, 'laminat').locator('[data-rz="mnozstvo-vyskytu"]')).toHaveText(presne('40,74 m²'))
  await bezPretecenia(page)
})

test('štarty „celý byt okrem kúpeľne a WC“ (2 025,69 €) a „ako pokládka“ (1 688,32 €) na čistých zákazkách; bez pokládky v 01 stíšený', async ({ page }, testInfo) => {
  const a = await zalozZakazku05(nazovZakazky(`${ZAKLAD} byt`, testInfo))
  await otvorZakazku(page, a)
  await otvorDynamicky(page, undefined, 'podlaha')
  await page.locator('[data-rz="rychly-start"][data-start="byt"]').click()
  await cakajNaUlozenie(page)
  await stav(page, '4 položky · 2 025,69 €')

  const b = await zalozZakazku05(nazovZakazky(`${ZAKLAD} pokladka`, testInfo))
  await otvorZakazku(page, b)
  await otvorDynamicky(page, undefined, 'podlaha')
  await page.locator('[data-rz="rychly-start"][data-start="pokladka"]').click()
  await cakajNaUlozenie(page)
  await stav(page, '4 položky · 1 688,32 €')
  await expect(page.locator('[data-rz="pas-prepojenia"]')).toHaveCount(0)

  const c = await zalozZakazku05(nazovZakazky(`${ZAKLAD} bez 01`, testInfo), { pokladka: false })
  await otvorZakazku(page, c)
  await otvorDynamicky(page, undefined, 'podlaha')
  await expect(page.locator('[data-rz="rychly-start"][data-start="pokladka"]')).toHaveAttribute('data-nedostupny', '')
  await expect(page.locator('[data-rz="rychly-start"][data-start="pokladka"] [data-rz="start-nedostupny"]')).toHaveText('V Stavbe – práca sa podlaha nekladie.')
  await expect(page.locator('[data-rz="pas-prepojenia"]')).toHaveCount(0)
  await karta(page, 'laminat').click()
  await cakajBlok(page, 'laminat')
  await expect(cipNaraz(page, 'pokladka')).toHaveCount(0)
  await expect(cipNaraz(page, 'izby')).toHaveText(obsahuje('Izby · 3'))
})

test('drevená Obývačka + podložka + soklové lišty (1 291,56 €; prechodové návrh 0)', async ({ page }, testInfo) => {
  const id = await zalozZakazku05(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'podlaha')
  await karta(page, 'drevena').click()
  await cakajBlok(page, 'drevena')
  await cipKam(page, 'm1').click()
  await cakajNaUlozenie(page)
  await meta(page, 'drevena', '22,93 m² · spolu 1 128,16 €')
  await expect(teloBloku(page).locator('[data-rz="poznamka-vyskytu"]')).toHaveText('Pod túto podlahu patrí podložka – pridáte ju v ďalšom kroku.')
  await naKrok(page, 'Podložka a lišty', 'Čo treba pod podlahu a okolo nej?')
  await doplnok(page, 'podlozka').locator('[data-rz="hlavicka-dlazdice"]').click()
  await cakajNaUlozenie(page)
  await doplnok(page, 'sokel').locator('[data-rz="hlavicka-dlazdice"]').click()
  await cakajNaUlozenie(page)
  await stav(page, '3 položky · 1 291,56 €')
  await hlavicka(page, 'podlozka', '2 bal · 98,89 €')
  await hlavicka(page, 'sokel', '8 ks · 64,52 €')
  // prechodové pri jednej miestnosti: návrh 0, veta, žiadny riadok
  await doplnok(page, 'prechod').locator('[data-rz="hlavicka-dlazdice"]').click()
  await cakajNaUlozenie(page)
  await hlavicka(page, 'prechod', 'zatiaľ 0 ks')
  await expect(doplnok(page, 'prechod').locator('[data-rz="veta-navrhu"]')).toHaveText('Jedna miestnosť – prechodová lišta zvyčajne netreba.')
  await stav(page, '3 položky · 1 291,56 €')
  // poznámka o podložke zmizne, keď je podložka pridaná
  await naKrok(page, 'Podlaha', 'Aká podlaha kam pôjde?')
  await otvorKartu(page, 'drevena')
  await expect(teloBloku(page).locator('[data-rz="poznamka-vyskytu"]')).toHaveCount(0)
  // Ctrl Z vráti posledné kroky
  await page.locator('[data-rz="nadpis-kroku"]').focus()
  await page.keyboard.press('Control+z')
  await cakajNaUlozenie(page)
  await stav(page, '3 položky · 1 291,56 €')
  await page.keyboard.press('Control+z')
  await cakajNaUlozenie(page)
  await stav(page, '2 položky · 1 227,05 €')
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('vidí pridané podlahy a doplnky na čítanie – bez kariet na pridanie, pásu, štartov a ovládania', async ({ page }, testInfo) => {
    const id = await zalozZakazku05(nazovZakazky(ZAKLAD, testInfo))
    await nastavVolbyModulu(id, 'podlaha', 'izby')
    await otvorZakazku(page, id)
    await otvorDynamicky(page, undefined, 'podlaha')
    await expect(page.locator('[data-rz="rychly-start"]')).toHaveCount(0)
    await expect(page.locator('[data-rz="pas-prepojenia"]')).toHaveCount(0)
    await expect(page.locator('[data-rz="karta"]')).toHaveCount(1)
    await expect(page.locator('[data-rz="karta"] ')).not.toHaveAttribute('type', 'button')
    await expect(page.locator('[data-rz="karta-ina"]')).toHaveCount(0)
    await expect(blok(page, 'laminat').locator('[data-rz="nazov-bloku"]')).toHaveText(obsahuje('Laminát HOME Classic · Obývačka, Spálňa, Detská izba'))
    await expect(blok(page, 'laminat').getByRole('button')).toHaveCount(0)
    await stav(page, '1 474,05 €')
    await naKrok(page, 'Podložka a lišty', 'Čo treba pod podlahu a okolo nej?')
    await hlavicka(page, 'podlozka', '4 bal · 197,78 €')
    await expect(doplnok(page, 'podlozka').locator('input')).toHaveCount(0)
  })
})
