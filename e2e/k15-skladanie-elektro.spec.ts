import type { Locator, Page } from '@playwright/test'
import { vyplnZvycajne, type KontextAkcie } from '../lib/konfigurator/dynamicky/akcie.ts'
import { cakajNaUlozenie, nazovZakazky, otvorZakazku, prihlasenyAko, upracZakazky } from './priprava/k4'
import { nastavVolbyModulu } from './priprava/k7'
import { dlazdica, hlavickaDlazdice, krok, lista, otazkaKroku, otvorDynamicky, otvorRozpocet, volba, zavriRozpocet } from './priprava/k7-skladanie'
import { riadkyModulu } from './priprava/k13-skladanie'
import { editorStlpca, mriezka, miestnostiSablony04, riadokEditora, sekcieRozpoctu, zalozZakazku04 } from './priprava/k15-skladanie'
import { expect, test } from './priprava/test'

/**
 * Konfigurátor 04 Elektroinštalácia v zákazke (kolo k15 B1, docs/KONFIGURATOR-ELEKTROINSTALACIA.md §5, schválená
 * ukážka 04): nová zákazka so 7 miestnosťami zo šablóny → „Kompletná elektroinštalácia“ (34 položiek, 2 969,40 €,
 * sekcie a kroky) → Vrátiť → „Vyplniť zvyčajné počty“ (25 / 12 / 16 / 3; 1 631,56 €) → „+“ a napísané číslo (focus
 * ostane) → editor zásuviek (sadrokartón, výmena, „5 m na kus“) → druhý stĺpec → ✕ → Vrátiť; vypínače a svetlá;
 * rozvádzač (ističe, deliteľ), doska, prívod, TV bez ceny, „Pridať oboje“, sadra z krabíc, cestovné; Pracovňa
 * a „Navrhnúť“, odobratá miestnosť pod „Inde“; ✕ zlúčeného riadku (jedno Vrátiť, Ctrl Z); Iba výmena a Kuchyňa;
 * prvé číslo v prázdnom stĺpci; Čitateľ. Desk 1 440, lap 1 024 (tabuľka, rozpočet v dialógu) a mobil 390 (karty).
 * Testy po sebe upracú zákazky. „Uložiť do Správy“ (server – agent Správy) tu nie je.
 */

const ZAKLAD = 'K15 skladanie elektro'
const NB = '[\\s\\u00A0\\u202F]'
// medzera v očakávaní = jedna alebo viac medzier (veta s poľom deliteľa má okolo poľa dve)
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`)
const obsahuje = (text: string) => new RegExp(vyraz(text))
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)
const norm = (t: string) => t.replace(/[\s\u00a0\u202f]+/g, ' ').trim()

/** Kódy miestností zákazky zo šablóny (m1 – m7). */
const KOD: Record<string, string> = { Obývačka: 'm1', Kuchyňa: 'm2', Spálňa: 'm3', 'Detská izba': 'm4', Kúpeľňa: 'm5', WC: 'm6', Chodba: 'm7', Pracovňa: 'm8' }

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

/** Box mriežky je užší ako 600 px – karty miestností (mobil). */
const karty = (page: Page) => (page.viewportSize()?.width ?? 1440) < 600

/** Prejde na krok klikom v páse krokov a počká na jeho otázku. */
async function naKrok(page: Page, nazov: string, otazka: string): Promise<void> {
  await krok(page, nazov).click()
  await expect(otazkaKroku(page)).toHaveText(otazka)
}

/** Suma a počet položiek modulu v spodnej lište („34 položiek · 2 969,40 €“). */
async function stav(page: Page, text: string): Promise<void> {
  await expect(lista(page).stav).toContainText(obsahuje(text))
}

/** Pole počtu „Zásuvky – Kuchyňa“ – v tabuľke, na mobile v rozbalenej karte miestnosti (rozbalí ju). */
async function pole(page: Page, stlpec: string, miestnost: string): Promise<Locator> {
  if (!karty(page)) return mriezka(page).locator('[data-rz="mriezka-tabulka"]').getByRole('textbox', { name: `${stlpec} – ${miestnost}`, exact: true })
  const karta = mriezka(page).locator(`[data-rz="karta-miestnosti"][data-kod="${miestnost === 'Inde' ? '' : (KOD[miestnost] ?? miestnost)}"]`)
  const hlavicka = karta.locator('[data-rz="karta-hlavicka"]')
  if ((await hlavicka.getAttribute('aria-expanded')) !== 'true') await hlavicka.click()
  return karta.getByRole('textbox', { name: `${stlpec} – ${miestnost}`, exact: true })
}

/** Tlačidlo „o kus viac“ bunky. */
async function plus(page: Page, stlpec: string, miestnost: string): Promise<Locator> {
  return (await pole(page, stlpec, miestnost)).locator('xpath=ancestor::*[@data-rz="bunka"][1]').locator('[data-rz="bunka-viac"]')
}

/** Otvorí editor stĺpca: hlavička stĺpca (tabuľka) alebo tlačidlo veci nad kartami („Zásuvky · 25“). */
async function otvorStlpec(page: Page, nazov: string): Promise<Locator> {
  const tlacidlo = karty(page)
    ? mriezka(page).locator('[data-rz="vec-karty"]').filter({ hasText: new RegExp(`^${vyraz(nazov)} · \\d+$`) })
    : mriezka(page).locator('[data-rz="mriezka-tabulka"] [data-rz="hlavicka-stlpca"]').filter({ has: page.locator('span', { hasText: new RegExp(`^${vyraz(nazov)}$`) }) })
  if ((await tlacidlo.getAttribute('aria-expanded')) !== 'true') await tlacidlo.click()
  const e = editorStlpca(page)
  await expect(e.locator('[data-rz="nazov-stlpca"]')).toHaveText(nazov)
  return e
}

/** Súčty stĺpcov v pätke (tabuľka) alebo na tlačidlách vecí (karty). */
async function spolu(page: Page): Promise<number[]> {
  if (!karty(page)) return (await mriezka(page).locator('[data-rz="mriezka-tabulka"] [data-rz="spolu-stlpca"]').allInnerTexts()).map(Number)
  return (await mriezka(page).locator('[data-rz="vec-karty"]').allInnerTexts()).map((t) => Number(norm(t).split(' · ').at(-1)))
}

/** „Spolu za 29 ks · 23,14 € za kus“ v päte editora. */
async function zaKus(page: Page, text: string): Promise<void> {
  await expect(editorStlpca(page).locator('[data-rz="spolu-veci"]')).toHaveText(presne(text))
}

/** Voľby 04 cez jadro (ako „Vyplniť zvyčajné počty“) – príprava ďalších krokov. */
async function vyplnene(id: string): Promise<void> {
  await nastavVolbyModulu(id, 'elektroinstalacia', (konfig, { definicia, rozpocet, noveId }) => {
    const k: KontextAkcie = { definicia, miestnosti: rozpocet.miestnosti, vypocet: rozpocet.vypocetMiestnosti, noveId }
    return vyplnZvycajne(k, konfig, 'miestnosti').konfig
  })
}

test('Kompletná (34 · 2 969,40 €, sekcie a kroky) → Vrátiť → zvyčajné počty → „+“ a napísané číslo → editor zásuviek → druhý stĺpec', async ({ page }, testInfo) => {
  const id = await zalozZakazku04(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'elektroinstalacia')
  await expect(page.getByRole('heading', { level: 1, name: 'Elektroinštalácia' })).toBeVisible()
  await expect(page.locator('[data-rz="suhrn-miestnosti"]')).toHaveText(presne('7 miestností'))
  await expect(otazkaKroku(page)).toHaveText('Čo bude v ktorej miestnosti?')

  // rýchle štarty s počtom zlúčených položiek
  const starty = page.locator('[data-rz="rychly-start"]')
  await expect(starty).toHaveCount(3)
  await expect(starty.nth(0)).toHaveText(obsahuje('34 položiek · 2 969 €'))
  await expect(starty.nth(1)).toHaveText(obsahuje('8 položiek · 452 €'))
  await expect(starty.nth(2)).toHaveText(obsahuje('21 položiek · 718 €'))
  await starty.first().click()
  await cakajNaUlozenie(page)
  await stav(page, '34 položiek · 2 969,40 €')
  await expect(starty).toHaveCount(0)
  expect(await riadkyModulu(id, 'elektroinstalacia')).toHaveLength(34)
  // kroky so sumou z častí zlúčených riadkov
  await expect(krok(page, 'Miestnosti')).toContainText(obsahuje('4 · 1 632 €'))
  await expect(krok(page, 'Rozvádzač a prívod')).toContainText(obsahuje('2 · 463 €'))
  await expect(krok(page, 'Sekanie a príprava')).toContainText(obsahuje('3 · 765 €'))
  await expect(krok(page, 'Na záver')).toContainText(obsahuje('2 · 110 €'))
  // rozpočet po sekciách firmy
  const roz = await otvorRozpocet(page)
  expect(await sekcieRozpoctu(roz)).toEqual([
    ['Elektroinštalačný materiál', '369,62 €'],
    ['Rozvádzač', '185,68 €'],
    ['Zásuvky a vypínače', '271,41 €'],
    ['Elektromontážne práce', '1 852,29 €'],
    ['Montáž svietidiel a pripojenie iných spotrebičov', '290,40 €'],
  ])
  const krabice = roz.locator('[data-rz="riadok-rozpoctu"]').filter({ hasText: 'krabičky univerzálne' })
  await expect(krabice.locator('[data-rz="odkial"]')).toHaveText(presne('zásuvky 25 · vypínače 12 · internet 3'))
  await zavriRozpocet(page)

  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await stav(page, '0 položiek · 0,00 €')
  await expect(starty).toHaveCount(3)

  // pás zvyčajných počtov → vyplniť
  const pas = page.locator('[data-rz="pas-zvycajnych"]')
  await expect(pas.locator('[data-rz="veta-zvycajnych"]')).toHaveText(presne('Zvyčajne býva v takomto byte 25 zásuviek, 12 vypínačov, 16 svetiel a 3 internetové zásuvky.'))
  // odkaz „Zvyčajné počty“ do Správy vidí iba Admin (test Admina nižšie)
  await expect(page.locator('[data-rz="odkaz-zvycajnych"]')).toHaveCount(0)
  await pas.locator('[data-rz="vyplnit-zvycajne"]').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText('Vyplnené zvyčajnými počtami')
  await expect(pas).toHaveCount(0)
  expect(await spolu(page)).toEqual([25, 12, 16, 3])
  await stav(page, '18 položiek · 1 631,56 €')
  await expect(krok(page, 'Miestnosti')).toContainText(obsahuje('4 · 1 632 €'))

  // „+“ v Obývačke a napísať 10 do Kuchyne – focus ostane v poli
  await (await plus(page, 'Zásuvky', 'Obývačka')).click()
  await cakajNaUlozenie(page)
  await expect(await pole(page, 'Zásuvky', 'Obývačka')).toHaveValue('7')
  const kuchyna = await pole(page, 'Zásuvky', 'Kuchyňa')
  await kuchyna.click()
  await kuchyna.pressSequentially('10')
  await expect(kuchyna).toBeFocused()
  await cakajNaUlozenie(page)
  await expect(kuchyna).toBeFocused()
  await expect(kuchyna).toHaveValue('10')
  await kuchyna.press('Tab')
  expect((await spolu(page))[0]).toBe(29)

  // editor zásuviek: sadrokartón 23,14, iba výmena 10,71, späť; „5 m na kus“ – upravené
  const e = await otvorStlpec(page, 'Zásuvky')
  await zaKus(page, 'Spolu za 29 ks · 29,74 € za kus')
  await volba(e, 'Sadrokartón').click()
  await cakajNaUlozenie(page)
  await zaKus(page, 'Spolu za 29 ks · 23,14 € za kus')
  await volba(e, 'Iba výmena prístroja').click()
  await cakajNaUlozenie(page)
  await zaKus(page, 'Spolu za 29 ks · 10,71 € za kus')
  await volba(e, 'Nový vývod').click()
  await cakajNaUlozenie(page)
  await volba(e, 'Betón alebo panel').click()
  await cakajNaUlozenie(page)
  await zaKus(page, 'Spolu za 29 ks · 29,74 € za kus')
  // cena v poli = predaj z cenníka (vlastná prirážka 38 %), tá istá ako v rozpočte – nie nákup × prirážka konfigurátora
  await expect(riadokEditora(page, 'kryt').locator('[data-rz="cena-vyskytu"] input')).toHaveValue('1,2112')
  await expect(riadokEditora(page, 'kryt').locator('[data-rz="suma-riadku"]')).toHaveText(presne('35,12 €'))
  const kabel = riadokEditora(page, 'kabel')
  await expect(kabel.locator('[data-rz="na-kus-vysledok"]')).toHaveText(obsahuje('116 m'))
  const naKus = kabel.locator('[data-rz="pole-na-kus"] input')
  await naKus.fill('5')
  await naKus.press('Enter')
  await cakajNaUlozenie(page)
  await expect(kabel.locator('[data-rz="stitok-pravidla"]')).toHaveText('upravené')
  await expect(kabel.locator('[data-rz="na-kus-vysledok"]')).toHaveText(obsahuje('145 m'))
  await zaKus(page, 'Spolu za 29 ks · 31,28 € za kus')
  await kabel.locator('[data-rz="povodne-pravidlo"]').click()
  await cakajNaUlozenie(page)
  await expect(kabel.locator('[data-rz="stitok-pravidla"]')).toHaveCount(0)

  // druhý stĺpec zásuviek: sadrokartón, 6 ks v Kúpeľni
  await e.locator('[data-rz="pridat-stlpec"]').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText('Nový stĺpec: Zásuvky (2)')
  const e2 = editorStlpca(page)
  await expect(e2.locator('[data-rz="nazov-stlpca"]')).toHaveText('Zásuvky (2)')
  await volba(e2, 'Sadrokartón').click()
  await cakajNaUlozenie(page)
  await expect(e2.locator('[data-rz="nazov-stlpca"]')).toHaveText('Zásuvky · sadrokartón')
  const kupelna = await pole(page, 'Zásuvky · sadrokartón', 'Kúpeľňa')
  await kupelna.fill('6')
  await cakajNaUlozenie(page)
  await expect(e2.locator('[data-rz="spolu-stlpca-editor"]')).toHaveText(presne('6 ks · spolu 138,86 €'))
  expect(await spolu(page)).toEqual([29, 6, 12, 16, 3])

  // ✕ stĺpca (v editore – na mobile hlavičky s ✕ nie sú) → oznam → Vrátiť vráti stĺpec
  await e2.locator('[data-rz="odobrat-stlpec-editor"]').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText('Odobratý stĺpec: Zásuvky · sadrokartón')
  expect(await spolu(page)).toEqual([29, 12, 16, 3])
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  expect(await spolu(page)).toEqual([29, 6, 12, 16, 3])
})

test('prvé číslo v prázdnom stĺpci nestratí focus; editor prázdneho stĺpca ostane otvorený po voľbe aj po čísle', async ({ page }, testInfo) => {
  const id = await zalozZakazku04(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'elektroinstalacia')
  const p = await pole(page, 'Vypínače', 'Obývačka')
  await p.click()
  await p.pressSequentially('12')
  await cakajNaUlozenie(page)
  await expect(p).toBeFocused()
  await expect(p).toHaveValue('12')
  await p.press('ArrowUp')
  await cakajNaUlozenie(page)
  await expect(p).toHaveValue('13')
  await expect(p).toBeFocused()
  await p.press('Tab')
  expect(await spolu(page)).toEqual([0, 13, 0, 0])
  await expect(page.locator('[data-rz="rychly-start"]')).toHaveCount(0)

  // prázdny stĺpec Internet: voľba v editore ho zhmotní, editor ostane otvorený
  const e = await otvorStlpec(page, 'Internet')
  await zaKus(page, 'Spolu za 0 ks · 67,87 € za kus')
  await volba(e, 'Sadrokartón').click()
  await cakajNaUlozenie(page)
  await expect(e.locator('[data-rz="nazov-stlpca"]')).toHaveText('Internet · sadrokartón')
  await zaKus(page, 'Spolu za 0 ks · 61,27 € za kus')
  const izba = await pole(page, 'Internet · sadrokartón', 'Spálňa')
  await izba.fill('1')
  await cakajNaUlozenie(page)
  await expect(editorStlpca(page).locator('[data-rz="nazov-stlpca"]')).toHaveText('Internet · sadrokartón')
  await zaKus(page, 'Spolu za 1 ks · 61,27 € za kus')
})

test('vypínače a svetlá: ceny za kus podľa typu; rozvádzač (443,08), ističe 7 a 3, deliteľ 5; doska, prívod, TV bez ceny, Pridať oboje, sadra, cestovné', async ({ page }, testInfo) => {
  const id = await zalozZakazku04(nazovZakazky(ZAKLAD, testInfo))
  await vyplnene(id)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'elektroinstalacia')

  const v = await otvorStlpec(page, 'Vypínače')
  for (const [typ, cena] of [
    ['Sériový – dve svetlá', '27,98'],
    ['Schodiskový – z dvoch miest', '27,22'],
    ['Dvojitý schodiskový', '28,93'],
    ['Jednoduchý', '26,60'],
  ]) {
    await volba(v, typ as string).click()
    await cakajNaUlozenie(page)
    await zaKus(page, `Spolu za 12 ks · ${cena} € za kus`)
  }
  const s = await otvorStlpec(page, 'Svetlá')
  for (const [typ, cena] of [
    ['Stropné', '22,83'],
    ['Nástenné', '19,20'],
    ['Bez montáže – iba vývod', '4,68'],
    ['Stropné', '22,83'],
  ]) {
    await volba(s, new RegExp(`^${vyraz(typ as string)}`)).first().click()
    await cakajNaUlozenie(page)
    await zaKus(page, `Spolu za 16 ks · ${cena} € za kus`)
  }

  // rozvádzač z odporúčania: 443,08 €, ističe 7 a 3; deliteľ 5 → 5 ks, upravené
  await naKrok(page, 'Rozvádzač a prívod', 'Bude nový rozvádzač alebo prívod?')
  const odp = page.locator('[data-rz="odporucanie"][data-dlazdica="rozvadzac"]')
  await expect(odp).toContainText(obsahuje('K novým vývodom sa zvyčajne robí nový rozvádzač. · 443,08 €'))
  await odp.locator('[data-rz="pridat-odporucanie"]').click()
  await cakajNaUlozenie(page)
  await expect(hlavickaDlazdice(page, 'rozvadzac')).toHaveAttribute('aria-pressed', 'true')
  await expect(dlazdica(page, 'rozvadzac').locator('[data-rz="cena-dlazdice"]')).toHaveText(obsahuje('spolu 443,08 €'))
  const roz = dlazdica(page, 'rozvadzac')
  const riadokRoz = roz.locator('[data-rz="riadok-vyskytu"]')
  if ((await riadokRoz.getAttribute('aria-expanded')) !== 'true') await riadokRoz.click()
  const b16 = roz.locator('[data-rz="riadok-materialu"][data-sucast="b16"]')
  // veta s poľom deliteľa („7 ks – 1 na každé [4] zásuvky · máte 25“) – číslo je v poli
  await expect(b16.locator('[data-rz="veta-delitela"]')).toHaveText(presne('7 ks – 1 na každé zásuvky · máte 25'))
  await expect(b16.locator('[data-rz="pole-delitela"] input')).toHaveValue('4')
  await expect(roz.locator('[data-rz="riadok-materialu"][data-sucast="b10"] [data-rz="veta-delitela"]')).toHaveText(presne('3 ks – 1 na každých svetiel · máte 16'))
  const delitel = b16.locator('[data-rz="pole-delitela"] input')
  await delitel.fill('5')
  await delitel.press('Enter')
  await cakajNaUlozenie(page)
  await expect(b16.locator('[data-rz="veta-delitela"]')).toHaveText(presne('5 ks – 1 na každých zásuviek · máte 25'))
  await expect(b16.locator('[data-rz="stitok-pravidla"]')).toHaveText('upravené')
  await expect(b16.locator('[data-rz="stav-pravidla"]')).toContainText('pôvodne 1 na 4')
  await b16.locator('[data-rz="povodne-pravidlo"]').click()
  await cakajNaUlozenie(page)
  await expect(dlazdica(page, 'rozvadzac').locator('[data-rz="cena-dlazdice"]')).toHaveText(obsahuje('spolu 443,08 €'))

  // Spotrebiče: indukčná doska 77,11 €, odporúčanie prívodu (310,75 €), TV zásuvka s krytkou bez ceny
  await naKrok(page, 'Spotrebiče', 'Čo ešte treba zapojiť?')
  await hlavickaDlazdice(page, 'doska').click()
  await cakajNaUlozenie(page)
  await expect(dlazdica(page, 'doska').locator('[data-rz="cena-dlazdice"]')).toHaveText(presne('1 ks · spolu 77,11 €'))
  const privod = page.locator('[data-rz="odporucanie"][data-dlazdica="privod"]')
  await expect(privod).toContainText(obsahuje('310,75 €'))
  await privod.locator('[data-rz="pridat-odporucanie"]').click()
  await cakajNaUlozenie(page)
  await expect(page.locator('[data-rz="odporucanie"][data-dlazdica="privod"]')).toHaveCount(0)
  await hlavickaDlazdice(page, 'tv').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).bezCeny).toHaveText(obsahuje('1 bez ceny'))
  await lista(page).bezCeny.click()
  const krytka = page.locator('[data-k$=":krytka"]').first()
  await expect(krytka).toBeFocused()
  await krytka.fill('5')
  await krytka.press('Enter')
  await cakajNaUlozenie(page)
  await expect(lista(page).bezCeny).toHaveCount(0)

  // Sekanie: „Pridať oboje · 711,70 €“ a súhrn káblov
  await naKrok(page, 'Sekanie a príprava', 'Ako sa povedú káble?')
  const oboje = page.locator('[data-rz="odporucanie"][data-dlazdica="drazkovanie"] [data-rz="pridat-odporucanie"]')
  await expect(oboje).toHaveText(obsahuje('Pridať oboje · 711,70 €'))
  await oboje.click()
  await cakajNaUlozenie(page)
  await expect(hlavickaDlazdice(page, 'drazkovanie')).toHaveAttribute('aria-pressed', 'true')
  await expect(hlavickaDlazdice(page, 'pokladka')).toHaveAttribute('aria-pressed', 'true')
  const kable = page.locator('[data-rz="suhrn-riadkov"]')
  await expect(kable.locator('[data-rz="riadok-suhrnu"]').first()).toHaveText(presne('CYKY 3Cx2,5 · 100 m – zásuvky 25 × 4 m'))

  // Na záver: pomocný materiál – sadra z krabíc, ktoré vznikli (25 + 12 + 3 + TV 1 = 41 → 14)
  await naKrok(page, 'Na záver', 'Čo ešte patrí k elektroinštalácii?')
  await page.locator('[data-rz="odporucanie"][data-dlazdica="pomocny"] [data-rz="pridat-odporucanie"]').click()
  await cakajNaUlozenie(page)
  const pom = dlazdica(page, 'pomocny')
  const riadokPom = pom.locator('[data-rz="riadok-vyskytu"]')
  if ((await riadokPom.getAttribute('aria-expanded')) !== 'true') await riadokPom.click()
  await expect(pom.locator('[data-rz="riadok-materialu"][data-sucast="sadra"] [data-rz="veta-delitela"]')).toHaveText(presne('14 ks – 1 na každé krabice · máte 41'))

  // Cestovné bez výjazdov: riadok nevznikne; s 2 výjazdmi áno
  const pred = (await riadkyModulu(id, 'elektroinstalacia')).length
  await hlavickaDlazdice(page, 'cestovne').click()
  await cakajNaUlozenie(page)
  const vyjazdy = dlazdica(page, 'cestovne').locator('[data-rz="rucne-mnozstvo"] input')
  await expect(vyjazdy).toBeFocused()
  expect(await riadkyModulu(id, 'elektroinstalacia')).toHaveLength(pred)
  await vyjazdy.fill('2')
  await vyjazdy.press('Enter')
  await cakajNaUlozenie(page)
  expect((await riadkyModulu(id, 'elektroinstalacia')).some((r) => r.predmet === 'cestovné náklady' && r.mnozstvo === '2')).toBe(true)
})

test('Pracovňa z editora miestností a „Navrhnúť“ (4 / 2 / 2 / 1); odobratá miestnosť s kusmi pod „Inde“, suma rovnaká', async ({ page }, testInfo) => {
  const id = await zalozZakazku04(nazovZakazky(ZAKLAD, testInfo))
  await vyplnene(id)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'elektroinstalacia')
  const pas = page.locator('[data-rz="pas-miestnosti"]')
  await pas.locator('[data-rz="upravit-miestnosti"]').click()
  await pas.locator('[data-rz="pridat-miestnost"]').click()
  await pas.locator('[data-rz="cipy-miestnosti"] button').filter({ hasText: /^Spálňa$/ }).click()
  await cakajNaUlozenie(page)
  const nazov = pas.locator('[data-miestnost="m8"] [data-pole="nazov"]')
  await nazov.fill('Pracovňa')
  await nazov.press('Tab')
  await cakajNaUlozenie(page)
  // pás návrhu pre jednu prázdnu miestnosť
  await expect(page.locator('[data-rz="veta-zvycajnych"]')).toHaveText(presne('V miestnosti Pracovňa zvyčajne býva 4 zásuvky, 2 vypínače, 2 svetlá a 1 internetová zásuvka.'))
  const navrhnut = karty(page)
    ? mriezka(page).locator('[data-rz="karta-miestnosti"][data-kod="m8"] [data-rz="navrhnut"]')
    : mriezka(page).locator('[data-rz="riadok-mriezky"][data-kod="m8"] [data-rz="navrhnut"]')
  await navrhnut.click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText('Pracovňa: vyplnené zvyčajnými počtami')
  for (const [stlpec, n] of [
    ['Zásuvky', '4'],
    ['Vypínače', '2'],
    ['Svetlá', '2'],
    ['Internet', '1'],
  ] as const)
    await expect(await pole(page, stlpec, 'Pracovňa')).toHaveValue(n)
  await expect(page.locator('[data-rz="pas-zvycajnych"]')).toHaveCount(0)

  // odobrať Kuchyňu (7 / 2 / 3 / 0) – kusy pod „Inde“, suma rovnaká
  const pred = norm(await lista(page).stav.innerText())
  await pas.locator(`[data-miestnost="${KOD.Kuchyňa}"] [data-rz="odobrat-miestnost"]`).click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText('Odobratá miestnosť: Kuchyňa')
  expect(norm(await lista(page).stav.innerText())).toBe(pred)
  await expect(await pole(page, 'Zásuvky', 'Inde')).toHaveValue('7')
  await expect(await pole(page, 'Svetlá', 'Inde')).toHaveValue('3')
})

test('✕ zlúčeného riadku v rozpočte vypne všetky časti jednou zmenou (Vrátiť, Ctrl Z)', async ({ page }, testInfo) => {
  const id = await zalozZakazku04(nazovZakazky(ZAKLAD, testInfo))
  await nastavVolbyModulu(id, 'elektroinstalacia', 'kompletna')
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'elektroinstalacia')
  const odober = async () => {
    const roz = await otvorRozpocet(page)
    const r = roz.locator('[data-rz="riadok-rozpoctu"]').filter({ hasText: 'krabičky univerzálne' })
    await r.hover()
    await r.locator('[data-rz="odobrat-riadok"]').click()
    await cakajNaUlozenie(page)
    await zavriRozpocet(page)
  }
  await odober()
  await expect(lista(page).oznam).toContainText('Odobraté: krabičky univerzálne – zásuvky, vypínače a internet')
  const riadky = await riadkyModulu(id, 'elektroinstalacia')
  expect(riadky.some((r) => r.predmet === 'krabičky univerzálne' || r.predmet === 'sádra inštalatérska')).toBe(false)
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await stav(page, '34 položiek · 2 969,40 €')
  await odober()
  await stav(page, '32 položiek')
  await page.locator('[data-rz="nadpis-kroku"]').focus()
  await page.keyboard.press('Control+z')
  await cakajNaUlozenie(page)
  await stav(page, '34 položiek · 2 969,40 €')
})

test('Iba výmena (451,69 € · 8) a Kuchyňa s indukčnou doskou (717,73 € · 21) na čistých zákazkách; bez kuchyne stíšená', async ({ page }, testInfo) => {
  for (const [start, text] of [
    ['Iba výmena zásuviek a vypínačov', '8 položiek · 451,69 €'],
    ['Kuchyňa s indukčnou doskou', '21 položiek · 717,73 €'],
  ] as const) {
    const id = await zalozZakazku04(nazovZakazky(`${ZAKLAD} ${start.slice(0, 4)}`, testInfo))
    await otvorZakazku(page, id)
    await otvorDynamicky(page, undefined, 'elektroinstalacia')
    await page.locator('[data-rz="rychly-start"]').filter({ hasText: start }).click()
    await cakajNaUlozenie(page)
    await stav(page, text)
    expect(await riadkyModulu(id, 'elektroinstalacia')).toHaveLength(Number(text.split(' ')[0]))
  }
  const bezKuchyne = (await miestnostiSablony04()).filter((m) => m.nazov !== 'Kuchyňa')
  const id = await zalozZakazku04(nazovZakazky(`${ZAKLAD} bez kuchyne`, testInfo), bezKuchyne)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'elektroinstalacia')
  const k = page.locator('[data-rz="rychly-start"][data-start="kuchyna"]')
  await expect(k).toHaveAttribute('data-nedostupny', '')
  await expect(k.locator('[data-rz="start-nedostupny"]')).toHaveText('Zákazka nemá kuchyňu.')
})

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('tichý odkaz „Zvyčajné počty“ do Správy pri páse aj bez neho', async ({ page }, testInfo) => {
    const id = await zalozZakazku04(nazovZakazky(ZAKLAD, testInfo))
    await otvorZakazku(page, id)
    await otvorDynamicky(page, undefined, 'elektroinstalacia')
    const odkaz = page.locator('[data-rz="pas-zvycajnych"] [data-rz="odkaz-zvycajnych"]')
    await expect(odkaz).toHaveText('Zvyčajné počty')
    await expect(odkaz).toHaveAttribute('href', '/sprava/konfiguratory/elektroinstalacia?zalozka=dlazdice&krok=miestnosti')
    await page.locator('[data-rz="vyplnit-zvycajne"]').click()
    await cakajNaUlozenie(page)
    await expect(page.locator('[data-rz="zvycajne-odkaz"] [data-rz="odkaz-zvycajnych"]')).toBeVisible()
  })
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('vidí mriežku na čítanie (čísla ako text), bez rýchlych štartov, pásu návrhu a editora', async ({ page }, testInfo) => {
    const id = await zalozZakazku04(nazovZakazky(ZAKLAD, testInfo))
    await vyplnene(id)
    await otvorZakazku(page, id)
    await otvorDynamicky(page, undefined, 'elektroinstalacia')
    await expect(mriezka(page)).toBeVisible()
    await expect(page.locator('[data-rz="rychle-starty"]')).toHaveCount(0)
    await expect(page.locator('[data-rz="pas-zvycajnych"]')).toHaveCount(0)
    await expect(mriezka(page).locator('input')).toHaveCount(0)
    // tabuľka bez tlačidiel; karty iba rozbaľovanie miestnosti (bez radu vecí – editor Čitateľ nemá)
    await expect(mriezka(page).locator('[data-rz="mriezka-tabulka"] button')).toHaveCount(0)
    await expect(mriezka(page).locator('[data-rz="vec-karty"]')).toHaveCount(0)
    if (!karty(page)) await expect(mriezka(page).locator('[data-rz="mriezka-tabulka"] [data-rz="spolu-stlpca"]')).toHaveText(['25', '12', '16', '3'])
  })
})
