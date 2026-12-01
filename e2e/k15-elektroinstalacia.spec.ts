import type { Locator, Page } from '@playwright/test'
import ExcelJS from 'exceljs'
import { and, eq, sql } from 'drizzle-orm'
import { nastavenieModulu } from '../lib/db/schema/index.ts'
import { odosliPoslednuVerziu } from './priprava/databaza'
import { otvorStranku } from './priprava/hydratacia'
import { vyplnZvycajne, type KontextAkcie } from '../lib/konfigurator/dynamicky/akcie.ts'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, prihlasenyAko, upracZakazky, zalozZakazku } from './priprava/k4'
import { sledujChyby, suma, vysledokZakazky } from './priprava/k4-ponuka'
import { panelSpravy, sDatabazou } from './priprava/k4-sprava'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './priprava/k7'
import { dlazdica, hlavickaDlazdice, krok, lista, otazkaKroku, otvorDynamicky, otvorRozpocet, volba, zavriRozpocet } from './priprava/k7-skladanie'
import { aktivnaDefinicia, obnovDefiniciu, rozpocetZakazkyK7, zalohaDefinicie, type ZalohaDefinicie } from './priprava/k7-sprava'
import { editorStlpca, mriezka, riadokEditora, sekcieRozpoctu, zalozZakazku04 } from './priprava/k15-skladanie'
import { obnovCennik04, stav04, vlastnaPrirazka, zakazkaS04, zalohaCennika04, zapniDlazdicu04, type ZalohaCennika04 } from './priprava/k15-sprava'
import { expect, test } from './priprava/test'

/**
 * Švy medzi balíkmi kola k15 (fáza C, docs/KONFIGURATOR-ELEKTROINSTALACIA.md §9.3) – obrazovka 04 (B1) × Správa (B2)
 * × integrácie (B3), čo specy balíkov nevideli spojené: celá cesta v jednom ťahu (Kompletná → … → Pracovňa, odobratá
 * miestnosť → Vrátiť → Ctrl Z; ističe pri 29 zásuvkách, sadra z 45 krabíc), „Uložiť do Správy“ zo zákazky („5 m na
 * kus“, deliteľ ističov, cena krytu s vlastnou prirážkou → nová revízia / prirážka; nová zákazka ich ráta, rozpracovaná
 * nie; zhoda „Správa už má tieto hodnoty“; Rozpočtár tlačidlo nevidí), odkaz „Zvyčajné počty“ do Správy a zmena
 * kuchyne 7 → 9 (nová zákazka 9, rozpracovaná 7), zmena prirážky konfigurátora 10 → 15 %, agent na obrazovke mriežky
 * (krok, editor stĺpca, mriežka v pohľade, čipy miestností → kusy v bunke), staršia zákazka (Chodba a WC bez značiek,
 * pôvodné položky vzoru), súbeh dvoch okien, odoslaná verzia iba na čítanie a XLSX so zlúčenými riadkami po sekciách.
 * Ostatné časti overujú `k15-skladanie-elektro`, `k15-sprava-elektro` a `k15-integracie`. Testy po sebe upracú
 * zákazky, ceny, prirážky položiek, prirážku konfigurátora a definíciu 04.
 */

const ZAKLAD = 'K15 švy'
const KOD = 'elektroinstalacia'
const KRYT = 'Kryt zásuvky s clonkami'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`)
const obsahuje = (text: string) => new RegExp(vyraz(text))
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)
const norm = (t: string) => t.replace(/[\s\u00a0\u202f]+/g, ' ').trim()
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok nezávisí od šírky okna – desk 1 440')
const bezLap = () => test.skip(test.info().project.name === 'lap-1024', 'tabuľka ako pri 1 440 – desk 1 440 a karty pri 390')

/** Kódy miestností zákazky zo šablóny (m1 – m7, Pracovňa m8). */
const KOD_M: Record<string, string> = { Obývačka: 'm1', Kuchyňa: 'm2', Spálňa: 'm3', 'Detská izba': 'm4', Kúpeľňa: 'm5', WC: 'm6', Chodba: 'm7', Pracovňa: 'm8' }

// testy sú nezávislé (každý si založí svoje zákazky) – pri zlyhaní jedného bežia ďalšie (workers: 1, poradie súboru)

/** Ceny, ktoré „Uložiť do Správy“ zapísalo zo zákaziek testu, a potom zákazky. */
async function upracSvy(): Promise<void> {
  await sDatabazou((db) => db.execute(sql`delete from katalog_cena where zdroj_zakazka_id in (select id from zakazka where nazov like ${`${ZAKLAD}%`})`))
  await upracZakazky(ZAKLAD)
}

test.afterAll(async () => {
  await upracSvy()
})

// ---------------------------------------------------------------------------------------------------------------
// Mriežka – tabuľka (box ≥ 600 px) alebo karty miestností (mobil)
// ---------------------------------------------------------------------------------------------------------------

const karty = (page: Page) => (page.viewportSize()?.width ?? 1440) < 600

/** Pole počtu „Zásuvky – Kuchyňa“ – v tabuľke, na mobile v rozbalenej karte miestnosti (rozbalí ju). */
async function pole(page: Page, stlpec: string, miestnost: string): Promise<Locator> {
  if (!karty(page)) return mriezka(page).locator('[data-rz="mriezka-tabulka"]').getByRole('textbox', { name: `${stlpec} – ${miestnost}`, exact: true })
  const karta = mriezka(page).locator(`[data-rz="karta-miestnosti"][data-kod="${miestnost === 'Inde' ? '' : (KOD_M[miestnost] ?? miestnost)}"]`)
  const hlavicka = karta.locator('[data-rz="karta-hlavicka"]')
  if ((await hlavicka.getAttribute('aria-expanded')) !== 'true') await hlavicka.click()
  return karta.getByRole('textbox', { name: `${stlpec} – ${miestnost}`, exact: true })
}

/** Otvorí editor stĺpca (hlavička stĺpca v tabuľke, tlačidlo veci nad kartami). */
async function otvorStlpec(page: Page, nazov: string): Promise<Locator> {
  const tlacidlo = karty(page)
    ? mriezka(page).locator('[data-rz="vec-karty"]').filter({ hasText: new RegExp(`^${vyraz(nazov)} · \\d+$`) })
    : mriezka(page).locator('[data-rz="mriezka-tabulka"] [data-rz="hlavicka-stlpca"]').filter({ has: page.locator('span', { hasText: new RegExp(`^${vyraz(nazov)}$`) }) })
  if ((await tlacidlo.getAttribute('aria-expanded')) !== 'true') await tlacidlo.click()
  const e = editorStlpca(page)
  await expect(e.locator('[data-rz="nazov-stlpca"]')).toHaveText(nazov)
  return e
}

/** Súčty stĺpcov (pätka tabuľky alebo tlačidlá vecí nad kartami). */
async function spolu(page: Page): Promise<number[]> {
  if (!karty(page)) return (await mriezka(page).locator('[data-rz="mriezka-tabulka"] [data-rz="spolu-stlpca"]').allInnerTexts()).map(Number)
  return (await mriezka(page).locator('[data-rz="vec-karty"]').allInnerTexts()).map((t) => Number(norm(t).split(' · ').at(-1)))
}

async function stav(page: Page, text: string): Promise<void> {
  await expect(lista(page).stav).toContainText(obsahuje(text))
}

async function naKrok(page: Page, nazov: string, otazka: string): Promise<void> {
  await krok(page, nazov).click()
  await expect(otazkaKroku(page)).toHaveText(otazka)
}

/** „Vyplniť zvyčajné počty“ tlačidlom v páse nad mriežkou. */
async function vyplnitTlacidlom(page: Page): Promise<void> {
  await page.locator('[data-rz="pas-zvycajnych"] [data-rz="vyplnit-zvycajne"]').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText('Vyplnené zvyčajnými počtami')
}

/** Zvyčajné počty cez jadro (ako „Vyplniť zvyčajné počty“) – príprava zákazky. */
async function vyplnene(id: string): Promise<void> {
  await nastavVolbyModulu(id, KOD, (konfig, { definicia, rozpocet, noveId }) => {
    const k: KontextAkcie = { definicia, miestnosti: rozpocet.miestnosti, vypocet: rozpocet.vypocetMiestnosti, noveId }
    return vyplnZvycajne(k, konfig, 'miestnosti').konfig
  })
}

/** Rozbalí riadok výskytu dlaždice (ak nie je rozbalený) a vráti dlaždicu. */
async function rozbalDlazdicu(page: Page, id: string): Promise<Locator> {
  const dl = dlazdica(page, id)
  const r = dl.locator('[data-rz="riadok-vyskytu"]').first()
  if ((await r.getAttribute('aria-expanded')) !== 'true') await r.click()
  return dl
}

// ---------------------------------------------------------------------------------------------------------------
// 1. Celá cesta v jednom ťahu
// ---------------------------------------------------------------------------------------------------------------

test('celá cesta v jednom ťahu: Kompletná → Vrátiť → zvyčajné počty → „+“ a 10 → zásuvky → druhý stĺpec → vypínače, svetlá → rozvádzač pri 29 zásuvkách → spotrebiče → sadra → cestovné → Pracovňa, odobratá Kuchyňa → Vrátiť → Ctrl Z', async ({ page }, testInfo) => {
  test.setTimeout(300_000)
  const chyby = sledujChyby(page)
  const id = await zalozZakazku04(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD)
  await expect(otazkaKroku(page)).toHaveText('Čo bude v ktorej miestnosti?')

  // Kompletná: 34 zlúčených položiek, 2 969,40 €, sekcie firmy a kroky zo súm častí
  const starty = page.locator('[data-rz="rychly-start"]')
  await starty.filter({ hasText: 'Kompletná elektroinštalácia' }).click()
  await cakajNaUlozenie(page)
  await stav(page, '34 položiek · 2 969,40 €')
  await expect(krok(page, 'Miestnosti')).toContainText(obsahuje('4 · 1 632 €'))
  await expect(krok(page, 'Rozvádzač a prívod')).toContainText(obsahuje('2 · 463 €'))
  await expect(krok(page, 'Sekanie a príprava')).toContainText(obsahuje('3 · 765 €'))
  await expect(krok(page, 'Na záver')).toContainText(obsahuje('2 · 110 €'))
  const roz = await otvorRozpocet(page)
  expect(await sekcieRozpoctu(roz)).toEqual([
    ['Elektroinštalačný materiál', '369,62 €'],
    ['Rozvádzač', '185,68 €'],
    ['Zásuvky a vypínače', '271,41 €'],
    ['Elektromontážne práce', '1 852,29 €'],
    ['Montáž svietidiel a pripojenie iných spotrebičov', '290,40 €'],
  ])
  await zavriRozpocet(page)
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await stav(page, '0 položiek · 0,00 €')

  // zvyčajné počty 25 / 12 / 16 / 3 → krok Miestnosti 1 631,56 €
  await vyplnitTlacidlom(page)
  expect(await spolu(page)).toEqual([25, 12, 16, 3])
  await stav(page, '18 položiek · 1 631,56 €')

  // „+“ v Obývačke, 10 do Kuchyne – focus ostane v poli
  await (await pole(page, 'Zásuvky', 'Obývačka')).locator('xpath=ancestor::*[@data-rz="bunka"][1]').locator('[data-rz="bunka-viac"]').click()
  await cakajNaUlozenie(page)
  const kuchyna = await pole(page, 'Zásuvky', 'Kuchyňa')
  await kuchyna.click()
  await kuchyna.press('ControlOrMeta+a')
  await kuchyna.pressSequentially('10')
  await cakajNaUlozenie(page)
  await expect(kuchyna).toBeFocused()
  await kuchyna.press('Tab')
  expect((await spolu(page))[0]).toBe(29)

  // editor zásuviek: sadrokartón 23,14, výmena 10,71, späť; „5 m na kus“ upravené (31,28 € za kus)
  const e = await otvorStlpec(page, 'Zásuvky')
  await volba(e, 'Sadrokartón').click()
  await cakajNaUlozenie(page)
  await expect(e.locator('[data-rz="spolu-veci"]')).toHaveText(presne('Spolu za 29 ks · 23,14 € za kus'))
  await volba(e, 'Iba výmena prístroja').click()
  await cakajNaUlozenie(page)
  await expect(e.locator('[data-rz="spolu-veci"]')).toHaveText(presne('Spolu za 29 ks · 10,71 € za kus'))
  await volba(e, 'Nový vývod').click()
  await cakajNaUlozenie(page)
  await volba(e, 'Betón alebo panel').click()
  await cakajNaUlozenie(page)
  const naKus = riadokEditora(page, 'kabel').locator('[data-rz="pole-na-kus"] input')
  await naKus.fill('5')
  await naKus.press('Enter')
  await cakajNaUlozenie(page)
  await expect(riadokEditora(page, 'kabel').locator('[data-rz="stitok-pravidla"]')).toHaveText('upravené')
  await expect(e.locator('[data-rz="spolu-veci"]')).toHaveText(presne('Spolu za 29 ks · 31,28 € za kus'))
  // Rozpočtár „Uložiť do Správy“ nevidí (iba Admin)
  await expect(riadokEditora(page, 'kabel').locator('[data-rz="ulozit-do-spravy"]')).toHaveCount(0)

  // druhý stĺpec (sadrokartón, 6 ks v Kúpeľni) → odobrať
  await e.locator('[data-rz="pridat-stlpec"]').click()
  await cakajNaUlozenie(page)
  const e2 = editorStlpca(page)
  await volba(e2, 'Sadrokartón').click()
  await cakajNaUlozenie(page)
  await (await pole(page, 'Zásuvky · sadrokartón', 'Kúpeľňa')).fill('6')
  await cakajNaUlozenie(page)
  expect(await spolu(page)).toEqual([29, 6, 12, 16, 3])
  await e2.locator('[data-rz="odobrat-stlpec-editor"]').click()
  await cakajNaUlozenie(page)
  expect(await spolu(page)).toEqual([29, 12, 16, 3])

  // štyri typy vypínača a svietidlá (za kus pri zvyčajných počtoch)
  const v = await otvorStlpec(page, 'Vypínače')
  for (const [typ, cena] of [['Sériový – dve svetlá', '27,98'], ['Schodiskový – z dvoch miest', '27,22'], ['Dvojitý schodiskový', '28,93'], ['Jednoduchý', '26,60']] as const) {
    await volba(v, typ).click()
    await cakajNaUlozenie(page)
    await expect(v.locator('[data-rz="spolu-veci"]')).toHaveText(presne(`Spolu za 12 ks · ${cena} € za kus`))
  }
  const s = await otvorStlpec(page, 'Svetlá')
  await volba(s, /^Nástenné/).first().click()
  await cakajNaUlozenie(page)
  await expect(s.locator('[data-rz="spolu-veci"]')).toHaveText(presne('Spolu za 16 ks · 19,20 € za kus'))
  await volba(s, /^Stropné/).first().click()
  await cakajNaUlozenie(page)

  // rozvádzač z odporúčania pri 29 zásuvkách: ističe ⌈29 ÷ 4⌉ = 8, deliteľ 5 → 6, pôvodné
  await naKrok(page, 'Rozvádzač a prívod', 'Bude nový rozvádzač alebo prívod?')
  await page.locator('[data-rz="odporucanie"][data-dlazdica="rozvadzac"] [data-rz="pridat-odporucanie"]').click()
  await cakajNaUlozenie(page)
  const rozv = await rozbalDlazdicu(page, 'rozvadzac')
  const b16 = rozv.locator('[data-rz="riadok-materialu"][data-sucast="b16"]')
  await expect(b16.locator('[data-rz="veta-delitela"]')).toHaveText(presne('8 ks – 1 na každé zásuvky · máte 29'))
  const delitel = b16.locator('[data-rz="pole-delitela"] input')
  await delitel.fill('5')
  await delitel.press('Enter')
  await cakajNaUlozenie(page)
  await expect(b16.locator('[data-rz="veta-delitela"]')).toHaveText(presne('6 ks – 1 na každých zásuviek · máte 29'))
  await b16.locator('[data-rz="povodne-pravidlo"]').click()
  await cakajNaUlozenie(page)
  await expect(b16.locator('[data-rz="veta-delitela"]')).toHaveText(presne('8 ks – 1 na každé zásuvky · máte 29'))

  // spotrebiče: doska 77,11 €, odporúčaný prívod, TV zásuvka s krytkou bez ceny → skok → doplniť
  await naKrok(page, 'Spotrebiče', 'Čo ešte treba zapojiť?')
  await hlavickaDlazdice(page, 'doska').click()
  await cakajNaUlozenie(page)
  await expect(dlazdica(page, 'doska').locator('[data-rz="cena-dlazdice"]')).toHaveText(presne('1 ks · spolu 77,11 €'))
  await page.locator('[data-rz="odporucanie"][data-dlazdica="privod"] [data-rz="pridat-odporucanie"]').click()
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

  // sekanie: pokládka aj drážkovanie jedným klikom; káble 29 × 5 m
  await naKrok(page, 'Sekanie a príprava', 'Ako sa povedú káble?')
  await page.locator('[data-rz="odporucanie"][data-dlazdica="drazkovanie"] [data-rz="pridat-odporucanie"]').click()
  await cakajNaUlozenie(page)
  await expect(hlavickaDlazdice(page, 'pokladka')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-rz="suhrn-riadkov"] [data-rz="riadok-suhrnu"]').first()).toHaveText(presne('CYKY 3Cx2,5 · 145 m – zásuvky 29 × 5 m'))

  // na záver: sadra z krabíc, ktoré vznikli (29 + 12 + 3 + TV 1 = 45 → 15), cestovné bez výjazdov bez riadku
  await naKrok(page, 'Na záver', 'Čo ešte patrí k elektroinštalácii?')
  await page.locator('[data-rz="odporucanie"][data-dlazdica="pomocny"] [data-rz="pridat-odporucanie"]').click()
  await cakajNaUlozenie(page)
  const pom = await rozbalDlazdicu(page, 'pomocny')
  await expect(pom.locator('[data-rz="riadok-materialu"][data-sucast="sadra"] [data-rz="veta-delitela"]')).toHaveText(presne('15 ks – 1 na každé krabice · máte 45'))
  await hlavickaDlazdice(page, 'cestovne').click()
  await cakajNaUlozenie(page)
  const vyjazdy = dlazdica(page, 'cestovne').locator('[data-rz="rucne-mnozstvo"] input')
  await expect(vyjazdy).toBeFocused()
  await vyjazdy.fill('2')
  await vyjazdy.press('Enter')
  await cakajNaUlozenie(page)
  expect((await stav04(id)).riadok('cestovné náklady')?.mnozstvo).toBe('2')

  // editor miestností v páse: Pracovňa → Navrhnúť (4 / 2 / 2 / 1)
  await naKrok(page, 'Miestnosti', 'Čo bude v ktorej miestnosti?')
  const pas = page.locator('[data-rz="pas-miestnosti"]')
  await pas.locator('[data-rz="upravit-miestnosti"]').click()
  await pas.locator('[data-rz="pridat-miestnost"]').click()
  await pas.locator('[data-rz="cipy-miestnosti"] button').filter({ hasText: /^Spálňa$/ }).click()
  await cakajNaUlozenie(page)
  const nazov = pas.locator('[data-miestnost="m8"] [data-pole="nazov"]')
  await nazov.fill('Pracovňa')
  await nazov.press('Tab')
  await cakajNaUlozenie(page)
  const navrhnut = karty(page)
    ? mriezka(page).locator('[data-rz="karta-miestnosti"][data-kod="m8"] [data-rz="navrhnut"]')
    : mriezka(page).locator('[data-rz="riadok-mriezky"][data-kod="m8"] [data-rz="navrhnut"]')
  await navrhnut.click()
  await cakajNaUlozenie(page)
  for (const [stlpec, n] of [['Zásuvky', '4'], ['Vypínače', '2'], ['Svetlá', '2'], ['Internet', '1']] as const) await expect(await pole(page, stlpec, 'Pracovňa')).toHaveValue(n)

  // odobrať Kuchyňu s kusmi: kusy pod „Inde“, suma rovnaká → Vrátiť z oznamu (Kuchyňa aj kusy späť); znova odobrať →
  // Ctrl Z (história vráti odobratie aj s kusmi). „Vrátiť“ z oznamu miestností je spätná zmena (ako krok 2, k7) – Ctrl Z
  // po ňom by ju zrušil, preto sa skúša na druhom odobratí.
  const pred = norm(await lista(page).stav.innerText())
  const odober = async () => {
    await pas.locator(`[data-miestnost="${KOD_M.Kuchyňa}"] [data-rz="odobrat-miestnost"]`).click()
    await cakajNaUlozenie(page)
    await expect(lista(page).oznam).toContainText('Odobratá miestnosť: Kuchyňa')
    expect(norm(await lista(page).stav.innerText())).toBe(pred)
    await expect(await pole(page, 'Zásuvky', 'Inde')).toHaveValue('10')
  }
  await odober()
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await expect(await pole(page, 'Zásuvky', 'Kuchyňa')).toHaveValue('10')
  await expect(await pole(page, 'Zásuvky', 'Inde')).toHaveValue('0')
  expect(norm(await lista(page).stav.innerText())).toBe(pred)
  await odober()
  await otazkaKroku(page).focus()
  await page.keyboard.press('Control+z')
  await cakajNaUlozenie(page)
  await expect(await pole(page, 'Zásuvky', 'Kuchyňa')).toHaveValue('10')
  await expect(await pole(page, 'Zásuvky', 'Inde')).toHaveValue('0')
  await expect(await pole(page, 'Zásuvky', 'Pracovňa')).toHaveValue('4')
  expect(norm(await lista(page).stav.innerText())).toBe(pred)
  const r = await rozpocetZakazkyK7(id)
  expect(r.miestnosti.map((m) => m.nazov)).toContain('Kuchyňa')
  expect(chyby).toEqual([])
})

// ---------------------------------------------------------------------------------------------------------------
// 2. Admin: zákazka → Správa (Uložiť do Správy, zvyčajné počty, prirážka konfigurátora)
// ---------------------------------------------------------------------------------------------------------------

/** Klik „Uložiť do Správy“ v koreni, dialóg s vetou, potvrdenie; vráti oznam po uložení. */
async function ulozDoSpravy(page: Page, koren: Locator, veta: string | RegExp): Promise<string> {
  await koren.locator('[data-rz="ulozit-do-spravy"]').getByRole('button', { name: 'Uložiť do Správy' }).click()
  const d = page.getByRole('dialog', { name: 'Uložiť do Správy' })
  await expect(d).toContainText(typeof veta === 'string' ? obsahuje(veta) : veta)
  await d.locator('[data-rz="potvrdit-ulozit-do-spravy"]').click()
  await expect(d).toBeHidden()
  const ok = koren.locator('[data-rz="ulozene-do-spravy"]')
  await expect(ok).toBeVisible()
  return norm(await ok.innerText())
}

test.describe('Admin: zákazka → Správa', () => {
  test.use(prihlasenyAko('admin'))
  let zaloha: ZalohaDefinicie | null = null
  let cennik: ZalohaCennika04 | null = null
  let prirazka: string | null | undefined

  test.beforeEach(async () => {
    zaloha = await zalohaDefinicie(KOD)
    cennik = await zalohaCennika04([KRYT])
    prirazka = await sDatabazou(async (db) => (await db.select({ p: nastavenieModulu.predvolenaPrirazka }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, KOD)))[0]?.p)
  })
  test.afterEach(async () => {
    await upracSvy()
    if (cennik) await obnovCennik04(cennik)
    if (zaloha) await obnovDefiniciu(zaloha)
    if (prirazka !== undefined) await sDatabazou((db) => db.update(nastavenieModulu).set({ predvolenaPrirazka: prirazka ?? null }).where(and(eq(nastavenieModulu.modulKod, KOD))))
  })

  test('Uložiť do Správy: „5 m na kus“, deliteľ ističov a cena krytu → nová revízia a vlastná prirážka; nová zákazka ich ráta, rozpracovaná nie; zhoda = „Správa už má tieto hodnoty“', async ({ page }, testInfo) => {
    bezLap()
    test.setTimeout(240_000)
    const chyby = sledujChyby(page)
    const stara = await zakazkaS04(nazovZakazky(`${ZAKLAD} stará`, testInfo))
    const revizia1 = (await aktivnaDefinicia(KOD)).id
    await otvorZakazku(page, stara)
    await otvorDynamicky(page, undefined, KOD)
    await vyplnitTlacidlom(page)

    // 1. „5 m na kus“ pri kábli zásuviek → veta s jednotkou → nová revízia
    const e = await otvorStlpec(page, 'Zásuvky')
    const kabel = riadokEditora(page, 'kabel')
    await expect(kabel.locator('[data-rz="ulozit-do-spravy"]')).toHaveCount(0)
    await kabel.locator('[data-rz="pole-na-kus"] input').fill('5')
    await kabel.locator('[data-rz="pole-na-kus"] input').press('Enter')
    await cakajNaUlozenie(page)
    await expect(kabel.locator('[data-rz="stitok-pravidla"]')).toHaveText('upravené')
    const ok1 = await ulozDoSpravy(page, kabel, '5 m na kus sa uloží do Správy – nové zákazky to budú rátať takto.')
    expect(ok1).toBe('Uložené do Správy – nové zákazky to budú rátať takto, táto zákazka ostáva, ako je.')
    const r2 = await aktivnaDefinicia(KOD)
    expect(r2.id).not.toBe(revizia1)
    const sucast = (def: typeof r2.definicia, dl: string, s: string) => def.kroky.flatMap((k) => k.dlazdice).find((d) => d.id === dl)!.sucasti.find((x) => x.id === s)!.mnozstvo
    expect(sucast(r2.definicia, 'zasuvky', 'kabel')).toEqual({ druh: 'hlavne', krat: '5' })
    // zákazka sa nemení – ráta ďalej s 5 m ako upravené (svoja revízia)
    await expect(e.locator('[data-rz="spolu-veci"]')).toHaveText(presne('Spolu za 25 ks · 31,28 € za kus'))
    expect((await rozpocetZakazkyK7(stara)).moduly.find((m) => m.kod === KOD)?.konfig?.definiciaId).toBe(revizia1)

    // 2. cena krytu zásuvky (vlastná prirážka 38 %) 1,2112 → 1,30 €: nákup ostane, zmení sa prirážka položky
    const kryt = riadokEditora(page, 'kryt')
    const cena = kryt.locator('[data-rz="cena-vyskytu"] input')
    await expect(cena).toHaveValue('1,2112')
    await cena.fill('1,30')
    await cena.press('Enter')
    await cakajNaUlozenie(page)
    const ok2 = await ulozDoSpravy(page, kryt, /Predaj 1,30\s€ sa uloží do cenníka: nákup ostane 0,8777\s€ a vlastná prirážka položky bude [\d,]+\s% \(teraz 38\s%\)/)
    expect(ok2).toMatch(/nákup ostáva 0,8777 €, vlastná prirážka položky je teraz [\d,]+ %; ďalšie zákazky dostanú predaj 1,30 €/)
    const idKrytu = cennik!.polozky[0]!.id
    expect(Number(await vlastnaPrirazka(idKrytu))).toBeCloseTo(1.3 / 0.8777 - 1, 8)

    // 3. deliteľ ističov 4 → 5 v rozvádzači → „1 na každých 5 zásuviek“ (revízia z kroku 1 ešte nemá zákazku – mení sa na mieste)
    await naKrok(page, 'Rozvádzač a prívod', 'Bude nový rozvádzač alebo prívod?')
    await page.locator('[data-rz="odporucanie"][data-dlazdica="rozvadzac"] [data-rz="pridat-odporucanie"]').click()
    await cakajNaUlozenie(page)
    const b16 = (await rozbalDlazdicu(page, 'rozvadzac')).locator('[data-rz="riadok-materialu"][data-sucast="b16"]')
    await b16.locator('[data-rz="pole-delitela"] input').fill('5')
    await b16.locator('[data-rz="pole-delitela"] input').press('Enter')
    await cakajNaUlozenie(page)
    await ulozDoSpravy(page, b16, '1 na každých 5 zásuviek sa uloží do Správy – nové zákazky to budú rátať takto.')
    const r3 = await aktivnaDefinicia(KOD)
    expect(sucast(r3.definicia, 'rozvadzac', 'b16')).toMatchObject({ druh: 'kusyDlazdic', znacka: 'zasuvka', delitel: '5' })
    expect(sucast(r3.definicia, 'zasuvky', 'kabel')).toEqual({ druh: 'hlavne', krat: '5' })

    // 4. to isté číslo znova (stará zákazka má 5 ako upravené, Správa už 5) → „Správa už má tieto hodnoty“
    await page.reload()
    await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toBeVisible()
    const b16b = (await rozbalDlazdicu(page, 'rozvadzac')).locator('[data-rz="riadok-materialu"][data-sucast="b16"]')
    await expect(b16b.locator('[data-rz="stitok-pravidla"]')).toHaveText('upravené')
    expect(await ulozDoSpravy(page, b16b, '1 na každých 5 zásuviek sa uloží do Správy')).toBe('Správa už má tieto hodnoty – nič sa nezmenilo.')
    expect((await aktivnaDefinicia(KOD)).id).toBe(r3.id)

    // nová zákazka: kábel 5 m na kus bez „upravené“, kryt 1,30 € z cenníka, ističe ⌈25 ÷ 5⌉ = 5
    const nova = await zalozZakazku04(nazovZakazky(`${ZAKLAD} nová`, testInfo))
    await otvorZakazku(page, nova)
    await otvorDynamicky(page, undefined, KOD)
    await vyplnitTlacidlom(page)
    await otvorStlpec(page, 'Zásuvky')
    await expect(riadokEditora(page, 'kabel').locator('[data-rz="pole-na-kus"] input')).toHaveValue('5')
    await expect(riadokEditora(page, 'kabel').locator('[data-rz="stitok-pravidla"]')).toHaveCount(0)
    await expect(riadokEditora(page, 'kryt').locator('[data-rz="cena-vyskytu"] input')).toHaveValue('1,30')
    await expect(editorStlpca(page).locator('[data-rz="spolu-veci"]')).toHaveText(presne('Spolu za 25 ks · 31,37 € za kus'))
    // cena v poli = cena v rozpočte (zlúčený riadok krytu)
    const roz = await otvorRozpocet(page)
    await expect(roz.locator('[data-rz="riadok-rozpoctu"]').filter({ hasText: KRYT })).toContainText(obsahuje('25 ks × 1,30 €'))
    await zavriRozpocet(page)
    await naKrok(page, 'Rozvádzač a prívod', 'Bude nový rozvádzač alebo prívod?')
    await page.locator('[data-rz="odporucanie"][data-dlazdica="rozvadzac"] [data-rz="pridat-odporucanie"]').click()
    await cakajNaUlozenie(page)
    const b16n = (await rozbalDlazdicu(page, 'rozvadzac')).locator('[data-rz="riadok-materialu"][data-sucast="b16"]')
    await expect(b16n.locator('[data-rz="veta-delitela"]')).toHaveText(presne('5 ks – 1 na každých zásuviek · máte 25'))
    await expect(b16n.locator('[data-rz="stitok-pravidla"]')).toHaveCount(0)
    expect((await rozpocetZakazkyK7(nova)).moduly.find((m) => m.kod === KOD)?.konfig?.definiciaId).toBe(r3.id)

    // rozpracovaná ostáva na svojej revízii: kábel 5 m ako upravené (pôvodne 4), kryt s jej snímkou 1,2112 → prepis 1,30
    await otvorZakazku(page, stara)
    await otvorDynamicky(page, undefined, KOD)
    await otvorStlpec(page, 'Zásuvky')
    await expect(riadokEditora(page, 'kabel').locator('[data-rz="stav-pravidla"]')).toContainText('pôvodne 4 m na kus')
    expect((await rozpocetZakazkyK7(stara)).moduly.find((m) => m.kod === KOD)?.konfig?.definiciaId).toBe(revizia1)
    expect(chyby).toEqual([])
  })

  test('odkaz „Zvyčajné počty“ zo zákazky otvorí krok s maticou; kuchyňa 7 → 9 → nová a prázdna zákazka „Vyplniť“ dá 9, rozpracovaná s obsahom 7', async ({ page }, testInfo) => {
    iba1440()
    test.setTimeout(180_000)
    const chyby = sledujChyby(page)
    const rozpracovana = await zakazkaS04(nazovZakazky(`${ZAKLAD} rozpracovaná`, testInfo))
    // kolo k24 (R8): starú podobu si nechá rozpracovaná zákazka, ktorá v konfigurátore niečo má; prázdny dostane novú
    await zapniDlazdicu04(rozpracovana, 'rozvadzac')
    const prazdna = await zakazkaS04(nazovZakazky(`${ZAKLAD} prázdna`, testInfo))
    const nova0 = await zalozZakazku04(nazovZakazky(`${ZAKLAD} odkaz`, testInfo))
    await otvorZakazku(page, nova0)
    await otvorDynamicky(page, undefined, KOD)
    await page.locator('[data-rz="pas-zvycajnych"] [data-rz="odkaz-zvycajnych"]').click()
    await expect(page).toHaveURL(/\/sprava\/konfiguratory\/elektroinstalacia\?zalozka=dlazdice&krok=miestnosti/)
    const k = panelSpravy(page, 'Miestnosti')
    await expect(k).toBeVisible()
    const bunka = k.getByLabel('Zásuvky – kuchyňa', { exact: true })
    await expect(bunka).toHaveValue('7')
    await bunka.fill('9')
    await k.getByRole('button', { name: 'Uložiť krok' }).click()
    await expect(k.getByText(/^Krok je uložený\. (Starú podobu si nechá|Zákazky s prázdnym konfigurátorom dostanú novú podobu)/)).toBeVisible()

    const nova = await zalozZakazku04(nazovZakazky(`${ZAKLAD} nová`, testInfo))
    await otvorZakazku(page, nova)
    await otvorDynamicky(page, undefined, KOD)
    await expect(page.locator('[data-rz="veta-zvycajnych"]')).toHaveText(presne('Zvyčajne býva v takomto byte 27 zásuviek, 12 vypínačov, 16 svetiel a 3 internetové zásuvky.'))
    await vyplnitTlacidlom(page)
    await expect(await pole(page, 'Zásuvky', 'Kuchyňa')).toHaveValue('9')
    expect(await spolu(page)).toEqual([27, 12, 16, 3])

    await otvorZakazku(page, rozpracovana)
    await otvorDynamicky(page, undefined, KOD)
    await vyplnitTlacidlom(page)
    await expect(await pole(page, 'Zásuvky', 'Kuchyňa')).toHaveValue('7')
    expect(await spolu(page)).toEqual([25, 12, 16, 3])

    await otvorZakazku(page, prazdna)
    await otvorDynamicky(page, undefined, KOD)
    await vyplnitTlacidlom(page)
    await expect(await pole(page, 'Zásuvky', 'Kuchyňa')).toHaveValue('9')
    expect(await spolu(page)).toEqual([27, 12, 16, 3])
    expect(chyby).toEqual([])
  })

  test('prirážka konfigurátora 10 → 15 %: v novej zákazke sa položky bez vlastnej prirážky prepočítajú (krabica 0,345), zásuvky a vypínače 38 % nie (kryt 1,2112)', async ({ page }, testInfo) => {
    iba1440()
    test.setTimeout(150_000)
    const chyby = sledujChyby(page)
    const stara = await zalozZakazku04(nazovZakazky(`${ZAKLAD} pred prirážkou`, testInfo))
    await nastavVolbyModulu(stara, KOD, 'kompletna')
    await otvorStranku(page, `/sprava/konfiguratory/${KOD}?zalozka=prirazka`)
    const formular = page.locator('[data-rz="formular-prirazky"]')
    await formular.getByLabel('Predvolená prirážka').fill('15')
    await formular.getByRole('button', { name: 'Uložiť' }).click()
    await expect(formular.getByText('Prirážka a zobrazenie sú uložené.')).toBeVisible()

    const nova = await zalozZakazku04(nazovZakazky(`${ZAKLAD} po prirážke`, testInfo))
    expect((await rozpocetZakazkyK7(nova)).moduly.find((m) => m.kod === KOD)?.prirazka).toBe('0.15')
    await otvorZakazku(page, nova)
    await otvorDynamicky(page, undefined, KOD)
    await page.locator('[data-rz="rychly-start"]').filter({ hasText: 'Kompletná elektroinštalácia' }).click()
    await cakajNaUlozenie(page)
    await stav(page, '34 položiek')
    await otvorStlpec(page, 'Zásuvky')
    await expect(riadokEditora(page, 'kryt').locator('[data-rz="cena-vyskytu"] input')).toHaveValue('1,2112')
    await expect(riadokEditora(page, 'krabica').locator('[data-rz="cena-vyskytu"] input')).toHaveValue('0,345')
    const s = await stav04(nova)
    expect(s.riadok(KRYT)?.rezim).toBe('own')
    expect(s.riadok('krabičky univerzálne')?.rezim).toBe('inherit')
    expect(Number(s.suma)).toBeGreaterThan(2969.4)
    // stará zákazka ráta ďalej so svojou prirážkou 10 %
    expect((await stav04(stara)).suma).toBe('2969.40')
    expect(chyby).toEqual([])
  })
})

test('Rozpočtár: „Uložiť do Správy“ pri „5 m na kus“, deliteli ani prepísanej cene nevidí; odkaz „Zvyčajné počty“ tiež nie', async ({ page }, testInfo) => {
  iba1440()
  const id = await zalozZakazku04(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD)
  await expect(page.locator('[data-rz="odkaz-zvycajnych"]')).toHaveCount(0)
  await vyplnitTlacidlom(page)
  await otvorStlpec(page, 'Zásuvky')
  await riadokEditora(page, 'kabel').locator('[data-rz="pole-na-kus"] input').fill('5')
  await riadokEditora(page, 'kabel').locator('[data-rz="pole-na-kus"] input').press('Enter')
  await riadokEditora(page, 'kryt').locator('[data-rz="cena-vyskytu"] input').fill('1,30')
  await riadokEditora(page, 'kryt').locator('[data-rz="cena-vyskytu"] input').press('Enter')
  await cakajNaUlozenie(page)
  await expect(riadokEditora(page, 'kabel').locator('[data-rz="stitok-pravidla"]')).toHaveText('upravené')
  await expect(page.locator('[data-rz="ulozit-do-spravy"]')).toHaveCount(0)
})

// ---------------------------------------------------------------------------------------------------------------
// 3. Agent na obrazovke mriežky
// ---------------------------------------------------------------------------------------------------------------

test('agent na mriežke: „pridaj 6 zásuviek do obývačky“ prejde na krok, otvorí editor Zásuviek a ukáže mriežku; „vyplň zvyčajné počty“ editor neotvorí; „pridaj 4 zásuvky“ → čip Kuchyňa → kusy v bunke', async ({ page }, testInfo) => {
  bezLap()
  test.setTimeout(150_000)
  const chyby = sledujChyby(page)
  const id = await zalozZakazku04(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  // agent pustený z iného kroku – obrazovka musí prejsť na krok s mriežkou
  await otvorDynamicky(page, 4, KOD)
  await expect(otazkaKroku(page)).toHaveText('Ako sa povedú káble?')
  const panel = page.getByRole('dialog', { name: 'Agent' })
  const prikaz = panel.getByRole('textbox', { name: 'Čo mám spraviť?' })
  const res = panel.locator('[data-rz="cmd-stav"] [data-rz="cmd-res"]')
  // panel prekrýva pravú časť obsahu (od 768 px pri pravom okraji, pod 768 px celú obrazovku) – mriežka a editor sa
  // overujú so zavretým panelom (Esc); obrazovka sa medzitým nemení
  const spusti = async (text: string) => {
    if (!(await panel.isVisible())) {
      await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
      // pod 768 px focus na nadpis panela – klávesnica telefónu nezakryje Kontrolu súvislostí (kolo k23 a-C2)
      await expect((page.viewportSize()?.width ?? 1440) < 768 ? panel.getByRole('heading', { name: 'Agent' }) : prikaz).toBeFocused()
    } else await expect(prikaz).toBeFocused()
    await prikaz.fill(text)
    await prikaz.press('Enter')
  }
  const kMriezke = async () => {
    await cakajNaUlozenie(page)
    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
  }

  await spusti('pridaj 6 zásuviek do obývačky')
  await expect(res).toContainText(obsahuje('Pridané: Zásuvky – Obývačka 6×.'))
  await kMriezke()
  await expect(otazkaKroku(page)).toHaveText('Čo bude v ktorej miestnosti?')
  await expect(editorStlpca(page).locator('[data-rz="nazov-stlpca"]')).toHaveText('Zásuvky')
  await expect(mriezka(page)).toBeInViewport()
  await expect(await pole(page, 'Zásuvky', 'Obývačka')).toHaveValue('6')

  // „vyplň zvyčajné počty“: mriežka v pohľade, editor sa neotvorí (zavretý ostane zavretý)
  await editorStlpca(page).locator('[data-rz="zavriet-editor"]').click()
  await expect(editorStlpca(page)).toHaveCount(0)
  await spusti('vyplň zvyčajné počty')
  await expect(res).toContainText(obsahuje('Vyplnené zvyčajné počty: 19 zásuviek, 10 vypínačov, 14 svetiel a 2 internetové zásuvky.'))
  await expect(res).toContainText('Obývačka ostala, ako bola.')
  await kMriezke()
  await expect(mriezka(page)).toBeInViewport()
  await expect(editorStlpca(page)).toHaveCount(0)
  expect(await spolu(page)).toEqual([25, 10, 14, 2])

  // „pridaj 4 zásuvky“ bez miestnosti: čipy miestností → Kuchyňa → kusy v bunke
  await spusti('pridaj 4 zásuvky')
  await expect(res).toContainText('Kam mám pridať 4 zásuvky?')
  await res.getByRole('button', { name: 'Kuchyňa' }).click()
  await expect(res).toContainText(obsahuje('Pridané: Zásuvky – Kuchyňa 4× (spolu 29 ks).'))
  await kMriezke()
  await expect(await pole(page, 'Zásuvky', 'Kuchyňa')).toHaveValue('11')
  await expect(editorStlpca(page).locator('[data-rz="nazov-stlpca"]')).toHaveText('Zásuvky')
  expect(chyby).toEqual([])
})

// ---------------------------------------------------------------------------------------------------------------
// 4. Staršie zákazky, súbeh, odoslaná verzia, XLSX
// ---------------------------------------------------------------------------------------------------------------

test('staršia zákazka: Chodba bez značky chodba → 1 / 1 / 1 / 0, WC iba s mokra → 0 / 1 / 1 / 0', async ({ page }, testInfo) => {
  bezLap()
  const starsie = MIESTNOSTI_UKAZKY.map((m) => ({ ...m, znacky: m.znacky.filter((z) => z !== 'chodba' && z !== 'wc') }))
  expect(starsie.find((m) => m.nazov === 'WC')?.znacky).toContain('mokra')
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), starsie, [KOD])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD)
  await vyplnitTlacidlom(page)
  for (const [miestnost, pocty] of [['Chodba', ['1', '1', '1', '0']], ['WC', ['0', '1', '1', '0']]] as const)
    for (const [i, stlpec] of ['Zásuvky', 'Vypínače', 'Svetlá', 'Internet'].entries()) await expect(await pole(page, stlpec, miestnost), `${stlpec} – ${miestnost}`).toHaveValue(pocty[i] as string)
})

test('staršia zákazka (vzor): ručné riadky 04 pod „Pôvodné položky (N)“, suma sa nezmenila; zvyčajné počty popri nich ich nemenia', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(120_000)
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  const pred = await vysledokZakazky(id)
  const m04 = pred.rozpocet.moduly.find((m) => m.kod === KOD)!
  const rucne = m04.polozky.filter((p) => p.konfigKluc === null).length
  expect(rucne).toBeGreaterThan(0)
  const sumaPred = pred.vysledok.moduly[KOD]!.predaj.zaokruhlene
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD)
  const r = await otvorRozpocet(page)
  await expect(r.locator('[data-rz="povodne-prepni"]')).toHaveText(new RegExp(`^Pôvodné položky \\(${rucne}\\)`))
  await expect(lista(page).stav).toContainText(suma(sumaPred))
  expect((await vysledokZakazky(id)).vysledok.moduly[KOD]!.predaj.zaokruhlene).toBe(sumaPred)
  await vyplnitTlacidlom(page)
  const po = await vysledokZakazky(id)
  expect(po.rozpocet.moduly.find((m) => m.kod === KOD)!.polozky.filter((p) => p.konfigKluc === null)).toHaveLength(rucne)
  expect(Number(po.vysledok.moduly[KOD]!.predaj.zaokruhlene)).toBeGreaterThan(Number(sumaPred))
})

test('súbeh dvoch okien: jedno odoberie miestnosť, druhé píše do mriežky → nič sa nestratí; súbeh v tej istej veci → zrozumiteľná veta a stav servera', async ({ page, context }, testInfo) => {
  iba1440()
  test.setTimeout(150_000)
  const id = await zalozZakazku04(nazovZakazky(ZAKLAD, testInfo))
  await vyplnene(id)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD)
  await expect(await pole(page, 'Zásuvky', 'Kuchyňa')).toHaveValue('7')

  // druhé okno: odobrať Kuchyňu (jej kusy ostanú vo voľbách a mriežka ich ukazuje pod „Inde“)
  const druhe = await context.newPage()
  await otvorDynamicky(druhe, undefined, KOD)
  const pas = druhe.locator('[data-rz="pas-miestnosti"]')
  await pas.locator('[data-rz="upravit-miestnosti"]').click()
  await pas.locator('[data-miestnost="m2"] [data-rz="odobrat-miestnost"]').click()
  await cakajNaUlozenie(druhe)
  expect((await rozpocetZakazkyK7(id)).miestnosti.some((m) => m.kod === 'm2')).toBe(false)
  const sumaPoOdobrati = (await stav04(id)).suma

  // prvé okno (ešte s Kuchyňou) píše do Obývačky: miestnosti 04 nemenia riadky (zlúčené bez miestností) ani voľby –
  // zápis prejde bez súbehu a nič sa nestratí: Kuchyňa je preč, jej 7 zásuviek pod „Inde“, Obývačka 8
  const obyvacka = await pole(page, 'Zásuvky', 'Obývačka')
  await obyvacka.fill('8')
  await obyvacka.press('Tab')
  await cakajNaUlozenie(page)
  await expect(page.locator('[data-rz="hlaska-ukladania"]')).toHaveCount(0)
  const r = await rozpocetZakazkyK7(id)
  expect(r.miestnosti.some((m) => m.kod === 'm2')).toBe(false)
  expect(r.moduly.find((m) => m.kod === KOD)?.konfig?.dlazdice.zasuvky?.vyskyty[0]?.rozmiestnenie?.miestnosti).toMatchObject({ m1: '8', m2: '7' })
  const s1 = await stav04(id)
  expect(Number(s1.suma)).toBeGreaterThan(Number(sumaPoOdobrati))
  await page.reload()
  await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toBeVisible()
  await expect(mriezka(page).locator('[data-rz="mriezka-tabulka"]').getByRole('textbox', { name: 'Zásuvky – Kuchyňa', exact: true })).toHaveCount(0)
  await expect(await pole(page, 'Zásuvky', 'Inde')).toHaveValue('7')
  await expect(await pole(page, 'Zásuvky', 'Obývačka')).toHaveValue('8')

  // súbeh v tej istej veci: druhé okno zmení Spálňu, prvé (starý stav) Detskú izbu → veta, stav servera, zápis znova
  await druhe.reload()
  await expect(druhe.locator('[data-rz="konfigurator"][data-pripravene]')).toBeVisible()
  const spalna = mriezka(druhe).locator('[data-rz="mriezka-tabulka"]').getByRole('textbox', { name: 'Zásuvky – Spálňa', exact: true })
  await spalna.fill('5')
  await spalna.press('Tab')
  await cakajNaUlozenie(druhe)
  const detska = await pole(page, 'Zásuvky', 'Detská izba')
  await detska.fill('6')
  await detska.press('Tab')
  await expect(page.locator('[data-rz="hlaska-ukladania"]')).toContainText('medzitým zmenil')
  await expect(page.locator('[data-rz="hlaska-ukladania"]')).toContainText('Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila.')
  await expect(await pole(page, 'Zásuvky', 'Spálňa')).toHaveValue('5')
  await expect(await pole(page, 'Zásuvky', 'Detská izba')).toHaveValue('4')
  await (await pole(page, 'Zásuvky', 'Detská izba')).fill('6')
  await (await pole(page, 'Zásuvky', 'Detská izba')).press('Tab')
  await cakajNaUlozenie(page)
  const z = (await rozpocetZakazkyK7(id)).moduly.find((m) => m.kod === KOD)?.konfig?.dlazdice.zasuvky?.vyskyty[0]?.rozmiestnenie
  expect(z?.miestnosti).toMatchObject({ m1: '8', m3: '5', m4: '6' })
  // 7 zásuviek odobratej Kuchyne ostáva – pod kódom zaniknutej miestnosti alebo už presunuté pod „Inde“
  expect(Number(z?.miestnosti.m2 ?? 0) + Number(z?.inde ?? 0)).toBe(7)
  await expect(await pole(page, 'Zásuvky', 'Inde')).toHaveValue('7')
  await druhe.close()
})

test('odoslaná verzia: 04 iba na čítanie (bunky ako text, bez štartov, pásu a editora); XLSX má zlúčené riadky 04 po sekciách', async ({ page }, testInfo) => {
  bezLap()
  test.setTimeout(120_000)
  const id = await zalozZakazku04(nazovZakazky(ZAKLAD, testInfo))
  await nastavVolbyModulu(id, KOD, 'kompletna')
  await odosliPoslednuVerziu(id)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD)
  await expect(mriezka(page)).toBeVisible()
  await expect(mriezka(page).locator('input')).toHaveCount(0)
  await expect(page.locator('[data-rz="rychle-starty"]')).toHaveCount(0)
  await expect(page.locator('[data-rz="pas-zvycajnych"]')).toHaveCount(0)
  await expect(mriezka(page).locator('[data-rz="vec-karty"]')).toHaveCount(0)
  await expect(page.locator('[data-rz="upravit-miestnosti"]')).toHaveCount(0)
  if (!karty(page)) {
    await expect(mriezka(page).locator('[data-rz="mriezka-tabulka"] button')).toHaveCount(0)
    await expect(mriezka(page).locator('[data-rz="mriezka-tabulka"] [data-rz="spolu-stlpca"]')).toHaveText(['25', '12', '16', '3'])
  }
  await stav(page, '34 položiek · 2 969,40 €')
  if (testInfo.project.name !== 'desk-1440') return

  // XLSX (interný Excel): hárok 04 so sekciami firmy v poradí, krabice jeden riadok 40 ks
  const odpoved = await page.request.get('/api/export/xlsx')
  expect(odpoved.status()).toBe(200)
  const zosit = new ExcelJS.Workbook()
  await zosit.xlsx.load(Buffer.from(await odpoved.body()) as unknown as ArrayBuffer)
  const harok = zosit.worksheets.find((w) => {
    let je = false
    w.eachRow((r) => {
      if (r.values && JSON.stringify(r.values).includes('krabičky univerzálne')) je = true
    })
    return je
  })
  expect(harok, 'hárok so zlúčenými riadkami 04').toBeDefined()
  const bunky: string[][] = []
  harok!.eachRow((r) => bunky.push((Array.isArray(r.values) ? r.values.slice(1) : []).map((x) => (x === null || x === undefined ? '' : typeof x === 'object' ? String((x as { result?: unknown }).result ?? JSON.stringify(x)) : String(x)).trim())))
  const krabice = bunky.filter((b) => b.includes('krabičky univerzálne'))
  expect(krabice).toHaveLength(1)
  expect(krabice[0]).toContain('40')
  const poradie = ['Elektroinštalačný materiál', 'Rozvádzač', 'Zásuvky a vypínače', 'Elektromontážne práce', 'Montáž svietidiel a pripojenie iných spotrebičov'].map((s) => bunky.findIndex((b) => b.includes(s)))
  expect(poradie.every((i) => i >= 0), JSON.stringify(poradie)).toBe(true)
  expect([...poradie].sort((a, b) => a - b)).toEqual(poradie)
})
