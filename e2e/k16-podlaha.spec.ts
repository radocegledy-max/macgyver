import type { Locator, Page } from '@playwright/test'
import { and, eq, sql } from 'drizzle-orm'
import { katalogCena, katalogPolozka } from '../lib/db/schema/index.ts'
import { odosliPoslednuVerziu } from './priprava/databaza'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, prihlasenyAko, upracZakazky, zalozZakazku } from './priprava/k4'
import { sledujChyby, suma, vysledokZakazky } from './priprava/k4-ponuka'
import { panelSpravy, sDatabazou } from './priprava/k4-sprava'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './priprava/k7'
import { krok, lista, otazkaKroku, otvorDynamicky, otvorRozpocet, zavriRozpocet } from './priprava/k7-skladanie'
import { bezPretecenia } from './priprava/k7-miestnosti'
import { aktivnaDefinicia, obnovDefiniciu, rozpocetZakazkyK7, zalohaDefinicie, type ZalohaDefinicie } from './priprava/k7-sprava'
import { stav05 } from './priprava/k16-integracie'
import { blok, cakajBlok, cipKam, cipNaraz, doplnok, karta, teloBloku, zalozZakazku05 } from './priprava/k16-skladanie'
import { expect, test } from './priprava/test'

/**
 * Švy medzi balíkmi kola k16 (fáza C, docs/KONFIGURATOR-PODLAHA.md §9.3) – obrazovka 05 (B1) × Správa (B2) × integrácie
 * (B3), čo specy balíkov nevideli spojené: celá cesta v jednom ťahu (štart → Vrátiť → pás → … → krok 2 „Pridať všetky
 * tri“ 2 099,29 € → m² v balení, lišta 2,5 m 2 091,23 €, Kde, prechodové → vypnutý riadok → ✕ laminátu → Korok →
 * miestnosti → Ctrl Z); „Uložiť do Správy“ zo zákazky (m² v balení, rezerva a dĺžka lišty, cena laminátu s vlastnou
 * prirážkou, vlastná podlaha → nová revízia a karta; nová zákazka ich ráta, rozpracovaná nie; zhoda „Správa už má tieto
 * hodnoty“; Rozpočtár tlačidlo nevidí); zmena v Správe („+ Podlaha z cenníka“, mapovanie prepojenia, návrh „Naraz:“) →
 * nová zákazka v obrazovke; agent na obrazovke kariet (krok, otvorený blok vedľa panela, čipy, pokládka, súvislosť
 * „Pridať prácu“, podložka a lišty); „N bez ceny – doplňte“ pri karte z položky cenníka bez ceny (vlastná podlaha cenu
 * mať musí); staršia zákazka (pôvodné položky vzoru, miestnosť bez rozmerov); súbeh dvoch okien (konflikt = veta a nový
 * pokus, nič sa nestratí); odoslaná verzia iba na čítanie. Ostatné časti overujú
 * `k16-skladanie-podlaha`, `k16-sprava-podlaha` a `k16-integracie`. Testy po sebe upracú zákazky, ceny, prirážku
 * laminátu, položky cenníka a definíciu 05.
 */

const ZAKLAD = 'K16 švy'
const KOD = 'podlaha'
const LAMINAT = 'Podlaha laminátová HOME Classic, klik sys.'
/** Značka v názvoch vlastných podláh, ktoré test uloží do Správy (nová položka cenníka – upratanie podľa nej). */
const ZNACKA = 'K16C'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`)
const obsahuje = (text: string) => new RegExp(vyraz(text))
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)
const norm = (t: string) => t.replace(/[\s\u00a0\u202f]+/g, ' ').trim()
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok nezávisí od šírky okna – desk 1 440')
const bezLap = () => test.skip(test.info().project.name === 'lap-1024', 'rozloženie ako pri 1 440 – desk 1 440 a mobil 390')

// testy sú nezávislé (každý si založí svoje zákazky) – pri zlyhaní jedného bežia ďalšie (workers: 1, poradie súboru)

/** Ceny, ktoré „Uložiť do Správy“ zapísalo zo zákaziek testu, potom zákazky a vlastné podlahy uložené do cenníka. */
async function upracSvy(): Promise<void> {
  await sDatabazou((db) => db.execute(sql`delete from katalog_cena where zdroj_zakazka_id in (select id from zakazka where nazov like ${`${ZAKLAD}%`})`))
  await upracZakazky(ZAKLAD)
  await sDatabazou((db) => db.execute(sql`delete from katalog_polozka where modul_kod = ${KOD} and nazov like ${`%${ZNACKA}%`}`))
}

test.afterAll(async () => {
  await upracSvy()
})

async function stav(page: Page, text: string): Promise<void> {
  await expect(lista(page).stav).toContainText(obsahuje(text))
}

async function vratOznam(page: Page, text?: string): Promise<void> {
  if (text) await expect(lista(page).oznam).toContainText(obsahuje(text))
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
}

async function meta(page: Page, volba: string, text: string): Promise<void> {
  await expect(blok(page, volba).locator('[data-rz="meta-bloku"]')).toHaveText(presne(text))
}

async function naKrok(page: Page, nazov: string, otazka: string): Promise<void> {
  await krok(page, nazov).click()
  await expect(otazkaKroku(page)).toHaveText(otazka)
}

async function otvorKartu(page: Page, volba: string): Promise<void> {
  await karta(page, volba).click()
  await cakajBlok(page, volba)
}

async function hlavicka(page: Page, id: string, text: string): Promise<void> {
  await expect(doplnok(page, id).locator('[data-rz="cena-dlazdice"]')).toHaveText(presne(text))
}

/** Riadok podlahy v otvorenom bloku („Z čoho sa to skladá“). */
const hlavnyRiadok = (page: Page) => teloBloku(page).locator('[data-rz="riadok-materialu"][data-sucast="hl"]')

/** Laminát v izbách a vinyl v Kuchyni a Chodbe (kombinácia ukážky), voliteľne s tromi doplnkami – akcie jadra ako klik. */
async function kombinacia(id: string, doplnky = false): Promise<void> {
  await nastavVolbyModulu(id, KOD, (konfig, { noveId }) => {
    const v = (vyrobok: string, miestnosti: string[]) => ({ id: noveId(), parametre: { vyrobok }, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {} })
    const d = () => ({ zapnuta: true, vyskyty: [{ id: noveId(), parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {} }] })
    return { ...konfig, dlazdice: { podlaha: { zapnuta: true, vyskyty: [v('laminat', ['m1', 'm3', 'm4']), v('vinyl', ['m2', 'm7'])] }, ...(doplnky ? { podlozka: d(), sokel: d(), prechod: d() } : {}) } }
  })
}

// ---------------------------------------------------------------------------------------------------------------
// 1. Celá cesta v jednom ťahu
// ---------------------------------------------------------------------------------------------------------------

test('celá cesta v jednom ťahu: štart → Vrátiť → pás → Vrátiť → Laminát, Izby, rezerva, cena → Vinyl, presun → krok 2 (2 099,29 €) → m² v balení, lišta 2,5 m (2 091,23 €), Kde, prechodové → vypnutý riadok → ✕ → Korok → miestnosti → Ctrl Z', async ({ page }, testInfo) => {
  test.setTimeout(300_000)
  const chyby = sledujChyby(page)
  const id = await zalozZakazku05(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD)
  await expect(otazkaKroku(page)).toHaveText('Aká podlaha kam pôjde?')

  // štart „Laminát do izieb“ (1 474,05 € / 4) → Vrátiť
  const starty = page.locator('[data-rz="rychly-start"]')
  await expect(starty).toHaveCount(3)
  await starty.first().click()
  await cakajNaUlozenie(page)
  await stav(page, '4 položky · 1 474,05 €')
  await vratOznam(page, 'Nastavené: Laminát do izieb')
  await stav(page, '0 položiek · 0,00 €')

  // pás návrhu (55,90 m², 1 213,48 €; pás zmizne) → Vrátiť
  const pas = page.locator('[data-rz="pas-prepojenia"]')
  await pas.getByRole('button', { name: 'Laminát do tých istých miestností' }).click()
  await cakajNaUlozenie(page)
  await meta(page, 'laminat', '55,90 m² · spolu 1 213,48 €')
  await expect(pas).toHaveCount(0)
  await vratOznam(page)
  await expect(pas).toHaveCount(1)
  await stav(page, '0 položiek · 0,00 €')

  // karta Laminát → Obývačka (497,76) → „Izby · 3“ (1 053,92)
  await otvorKartu(page, 'laminat')
  await cakajNaUlozenie(page)
  await meta(page, 'laminat', 'zatiaľ bez miestností')
  await cipKam(page, 'm1').click()
  await cakajNaUlozenie(page)
  await meta(page, 'laminat', '22,93 m² · spolu 497,76 €')
  await cipNaraz(page, 'izby').click()
  await cakajNaUlozenie(page)
  await meta(page, 'laminat', '48,55 m² · spolu 1 053,92 €')

  // 10 % a späť, vlastná 8 % (49,94 m²) a späť
  const rez = teloBloku(page).locator('[data-rz="rezerva"]')
  await rez.locator('label').filter({ hasText: /^10/ }).click()
  await cakajNaUlozenie(page)
  await meta(page, 'laminat', '50,86 m² · spolu 1 104,07 €')
  await rez.locator('label').filter({ hasText: /^5/ }).click()
  await cakajNaUlozenie(page)
  await rez.locator('label').filter({ hasText: 'vlastná' }).click()
  const pct = rez.getByRole('textbox', { name: /Vlastná rezerva v percentách/ })
  await expect(pct).toBeFocused()
  await page.keyboard.type('8')
  await meta(page, 'laminat', '49,94 m² · spolu 1 084,10 €')
  await page.keyboard.press('Enter')
  await cakajNaUlozenie(page)
  await rez.locator('label').filter({ hasText: /^5/ }).click()
  await cakajNaUlozenie(page)
  await meta(page, 'laminat', '48,55 m² · spolu 1 053,92 €')

  // cena 25 € (upravené) → pôvodná
  const cena = hlavnyRiadok(page).locator('[data-rz="cena-vyskytu"] input')
  await cena.fill('25')
  await cena.press('Enter')
  await cakajNaUlozenie(page)
  await expect(hlavnyRiadok(page).locator('[data-rz="stitok-ceny"]')).toHaveText('upravené')
  await meta(page, 'laminat', '48,55 m² · spolu 1 213,75 €')
  // Rozpočtár „Uložiť do Správy“ nevidí
  await expect(page.locator('[data-rz="ulozit-do-spravy"]')).toHaveCount(0)
  await hlavnyRiadok(page).getByRole('button', { name: 'pôvodná cena' }).click()
  await cakajNaUlozenie(page)
  await meta(page, 'laminat', '48,55 m² · spolu 1 053,92 €')

  // Vinyl: Kuchyňa, Chodba (499,68) → presun Obývačky (oznam) → Vrátiť
  await otvorKartu(page, 'vinyl')
  await cakajNaUlozenie(page)
  await cipKam(page, 'm2').click()
  await cakajNaUlozenie(page)
  await cipKam(page, 'm7').click()
  await cakajNaUlozenie(page)
  await meta(page, 'vinyl', '17,35 m² · spolu 499,68 €')
  await cipKam(page, 'm1').click()
  await cakajNaUlozenie(page)
  await vratOznam(page, 'Obývačka: Laminát HOME Classic\u00a0→ Vinyl SPC, klik')
  await stav(page, '2 položky · 1 553,60 €')

  // krok 2 „Pridať všetky tri“ (2 099,29 € / 5)
  await naKrok(page, 'Podložka a lišty', 'Čo treba pod podlahu a okolo nej?')
  const odp = page.locator('[data-rz="odporucanie"]')
  await expect(odp.getByRole('button')).toHaveText(obsahuje('Pridať všetky tri · 545,69 €'))
  await odp.getByRole('button').click()
  await cakajNaUlozenie(page)
  await stav(page, '5 položiek · 2 099,29 €')
  await hlavicka(page, 'podlozka', '4 bal · 197,78 €')
  await hlavicka(page, 'sokel', '28 ks · 225,80 €')
  await hlavicka(page, 'prechod', '4 ks · 122,10 €')

  // m² v balení 15 → 12 (5 bal) → pôvodné
  const pod = doplnok(page, 'podlozka')
  await pod.locator('[data-rz="pole-delitela"] input').fill('12')
  await cakajNaUlozenie(page)
  await hlavicka(page, 'podlozka', '5 bal · 247,23 €')
  await stav(page, '5 položiek · 2 148,74 €')
  await pod.getByRole('button', { name: /^pôvodné/ }).click()
  await cakajNaUlozenie(page)

  // lišta 2,4 → 2,5 (27 ks, 2 091,23) → pôvodné
  const sok = doplnok(page, 'sokel')
  await sok.locator('[data-rz="pole-delitel"] input').fill('2,5')
  await cakajNaUlozenie(page)
  await hlavicka(page, 'sokel', '27 ks · 217,74 €')
  await stav(page, '5 položiek · 2 091,23 €')
  await sok.getByRole('button', { name: /^pôvodné/ }).click()
  await cakajNaUlozenie(page)
  await stav(page, '5 položiek · 2 099,29 €')

  // Chodba v lištách vypnutá (25 ks, 2 075,10) a späť
  const chodba = sok.locator('[data-rz="kde-vynechania-miestnost"][data-kod="m7"]')
  await chodba.click()
  await cakajNaUlozenie(page)
  await hlavicka(page, 'sokel', '25 ks · 201,61 €')
  await stav(page, '5 položiek · 2 075,10 €')
  await chodba.click()
  await cakajNaUlozenie(page)

  // prechodové 5 („upravené · návrh 4“) a „podľa návrhu“
  const pre = doplnok(page, 'prechod')
  await pre.locator('[data-rz="kus-viac"]').click()
  await cakajNaUlozenie(page)
  await expect(pre.locator('[data-rz="veta-navrhu"]')).toHaveText(obsahuje('upravenénávrh 4podľa návrhu'))
  await stav(page, '5 položiek · 2 129,81 €')
  await pre.getByRole('button', { name: /^podľa návrhu/ }).click()
  await cakajNaUlozenie(page)
  await stav(page, '5 položiek · 2 099,29 €')

  // vypnutý riadok laminátu (podložka a lišty ostávajú) a späť
  await naKrok(page, 'Podlaha', 'Aká podlaha kam pôjde?')
  await otvorKartu(page, 'laminat')
  await hlavnyRiadok(page).getByRole('switch').click()
  await cakajNaUlozenie(page)
  await meta(page, 'laminat', '48,55 m² · neráta sa')
  await stav(page, '4 položky · 1 045,37 €')
  await hlavnyRiadok(page).getByRole('switch').click()
  await cakajNaUlozenie(page)
  await stav(page, '5 položiek · 2 099,29 €')

  // ✕ laminátu → Vrátiť
  await blok(page, 'laminat').locator('[data-rz="odobrat-vyskyt"]').click()
  await cakajNaUlozenie(page)
  await vratOznam(page, 'Odobraté: Laminát HOME Classic')
  await stav(page, '5 položiek · 2 099,29 €')

  // „+ Iná podlaha“ Korok 35 € do Detskej izby (presun z laminátu)
  await page.locator('[data-rz="karta-ina"]').click()
  const forma = page.locator('[data-rz="karta-ina-formular"]')
  await forma.getByLabel('Názov').fill('Korok')
  await forma.getByLabel(/^Cena za/).fill('35')
  await forma.getByLabel(/^Cena za/).press('Enter')
  await cakajNaUlozenie(page)
  await cipKam(page, 'm4').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText('Detská izba: Laminát HOME Classic\u00a0→ Korok')
  await expect(page.locator('[data-rz="pridane-karty"] [data-rz="vyskyt"][data-otvoreny] [data-rz="meta-bloku"]')).toHaveText(presne('11,34 m² · spolu 396,90 €'))

  // editor miestností: Obývačka 6 × 4,2, Pracovňa, odobrať Spálňu → Ctrl Z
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
  await pasM.locator('[data-miestnost="m3"] [data-rz="odobrat-miestnost"]').click()
  await cakajNaUlozenie(page)
  await expect(blok(page, 'laminat').locator('[data-rz="mnozstvo-vyskytu"]')).toHaveText(presne('26,46 m²'))
  await page.locator('[data-rz="nadpis-kroku"]').focus()
  await page.keyboard.press('Control+z')
  await cakajNaUlozenie(page)
  await expect(blok(page, 'laminat').locator('[data-rz="mnozstvo-vyskytu"]')).toHaveText(presne('40,74 m²'))
  // uložené = engine: strážca prijal každú dávku a suma v lište sedí so serverom
  const s = await stav05(id)
  await stav(page, norm(`${s.riadky.length} položiek`))
  await expect(lista(page).stav).toContainText(suma(s.predaj))
  await bezPretecenia(page)
  expect(chyby).toEqual([])
})

// ---------------------------------------------------------------------------------------------------------------
// 2. Admin: zákazka → Správa („Uložiť do Správy“) a Správa → nová zákazka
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

/** Súčasť definície 05 (pravidlo množstva). */
const sucast = (def: Awaited<ReturnType<typeof aktivnaDefinicia>>['definicia'], dl: string, s: string) => def.kroky.flatMap((k) => k.dlazdice).find((d) => d.id === dl)!.sucasti.find((x) => x.id === s)!.mnozstvo

/** Voľby výrobku (karty) definície 05. */
const kartyDef = (def: Awaited<ReturnType<typeof aktivnaDefinicia>>['definicia']) => {
  const p = def.kroky[0]!.dlazdice.find((d) => d.id === 'podlaha')!.parametre.find((x) => x.id === 'vyrobok')
  return p && 'volby' in p ? p.volby : []
}

/** Záloha vlastnej prirážky laminátu a čas (ceny po ňom sa pri obnove zmažú). */
type ZalohaLaminatu = { id: string; vlastna: string | null; od: string }

async function zalohaLaminatu(): Promise<ZalohaLaminatu> {
  return sDatabazou(async (db) => {
    const [p] = await db.select({ id: katalogPolozka.id, vlastna: katalogPolozka.vlastnaPrirazka }).from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, KOD), eq(katalogPolozka.nazov, LAMINAT)))
    if (!p) throw new Error('Laminát v cenníku podlahy nie je.')
    const [cas] = (await db.execute<{ t: string }>(sql`select clock_timestamp()::text as t`)).rows
    return { id: p.id, vlastna: p.vlastna, od: cas!.t }
  })
}

async function obnovLaminat(z: ZalohaLaminatu): Promise<void> {
  await sDatabazou(async (db) => {
    await db.update(katalogPolozka).set({ vlastnaPrirazka: z.vlastna }).where(eq(katalogPolozka.id, z.id))
    await db.delete(katalogCena).where(and(eq(katalogCena.katalogPolozkaId, z.id), sql`${katalogCena.vytvorene} > ${z.od}::timestamptz`))
  })
}

test.describe('Admin: zákazka ↔ Správa', () => {
  test.use(prihlasenyAko('admin'))
  let zaloha: ZalohaDefinicie | null = null
  let laminat: ZalohaLaminatu | null = null

  test.beforeEach(async () => {
    zaloha = await zalohaDefinicie(KOD)
    laminat = await zalohaLaminatu()
  })
  test.afterEach(async () => {
    await upracSvy()
    if (laminat) await obnovLaminat(laminat)
    if (zaloha) await obnovDefiniciu(zaloha)
  })

  test('Uložiť do Správy zo zákazky: m² v balení, rezerva a dĺžka lišty, cena laminátu, vlastná podlaha → nová revízia; nová zákazka ich ráta, rozpracovaná nie; zhoda = „Správa už má tieto hodnoty“', async ({ page }, testInfo) => {
    bezLap()
    test.setTimeout(300_000)
    const chyby = sledujChyby(page)
    const korok = `Korok ${ZNACKA} ${testInfo.project.name}`
    const stara = await zalozZakazku05(nazovZakazky(`${ZAKLAD} stará`, testInfo))
    await kombinacia(stara, true)
    const revizia1 = (await aktivnaDefinicia(KOD)).id
    await otvorZakazku(page, stara)
    await otvorDynamicky(page, 2, KOD)
    await stav(page, '5 položiek · 2 099,29 €')

    // 1. podložka: jedno vystačí na 12 m² → veta s jednotkou → nová revízia (rozpracovaná ostáva na svojej)
    const pod = doplnok(page, 'podlozka')
    await expect(pod.locator('[data-rz="ulozit-do-spravy"]')).toHaveCount(0)
    await pod.locator('[data-rz="pole-delitela"] input').fill('12')
    await cakajNaUlozenie(page)
    const ok1 = await ulozDoSpravy(page, pod, 'Podložka – jedno vystačí na 12 m²: uloží sa do Správy, nové zákazky to budú rátať takto.')
    expect(ok1).toBe('Uložené do Správy – nové zákazky to budú rátať takto, táto zákazka ostáva, ako je.')
    const r2 = await aktivnaDefinicia(KOD)
    expect(r2.id).not.toBe(revizia1)
    expect(sucast(r2.definicia, 'podlozka', 'podlozka')).toMatchObject({ druh: 'kusyDlazdic', delitel: '12' })
    expect((await rozpocetZakazkyK7(stara)).moduly.find((m) => m.kod === KOD)?.konfig?.definiciaId).toBe(revizia1)

    // 2. soklové lišty: rezerva 5 → 8 % a lišta 2,4 → 2,5 m – každé pole vlastné „Uložiť do Správy“
    const sok = doplnok(page, 'sokel')
    await sok.locator('[data-rz="pole-rezerva"] input').fill('8')
    await cakajNaUlozenie(page)
    await sok.locator('[data-rz="pole-delitel"] input').fill('2,5')
    await cakajNaUlozenie(page)
    const stavy = sok.locator('[data-rz="stav-pravidla"]')
    await expect(stavy).toHaveCount(2)
    await ulozDoSpravy(page, stavy.nth(0), 'Soklová lišta – rezerva 8 %: uloží sa do Správy')
    await ulozDoSpravy(page, stavy.nth(1), 'Soklová lišta – lišta má 2,5 m: uloží sa do Správy')
    const r3 = await aktivnaDefinicia(KOD)
    expect(sucast(r3.definicia, 'sokel', 'lista')).toMatchObject({ druh: 'hlavne', rezerva: '8', delitel: '2.5' })
    expect(sucast(r3.definicia, 'podlozka', 'podlozka')).toMatchObject({ delitel: '12' })

    // 3. cena laminátu (vlastná prirážka položky) 21,708 → 25 €: nákup ostane, zmení sa prirážka položky
    await naKrok(page, 'Podlaha', 'Aká podlaha kam pôjde?')
    await otvorKartu(page, 'laminat')
    const cena = hlavnyRiadok(page).locator('[data-rz="cena-vyskytu"] input')
    await cena.fill('25')
    await cena.press('Enter')
    await cakajNaUlozenie(page)
    const ok3 = await ulozDoSpravy(page, hlavnyRiadok(page), /Predaj 25,00\s€ sa uloží do cenníka: nákup ostane 16,715\s€ a vlastná prirážka položky bude [\d,]+\s% \(teraz [\d,]+\s%\)/)
    expect(ok3).toMatch(/nákup ostáva 16,715 €, vlastná prirážka položky je teraz [\d,]+ %; ďalšie zákazky dostanú predaj 25,00 €/)
    const vlastna = await sDatabazou(async (db) => (await db.select({ v: katalogPolozka.vlastnaPrirazka }).from(katalogPolozka).where(eq(katalogPolozka.id, laminat!.id)))[0]?.v)
    expect(Number(vlastna)).toBeCloseTo(25 / 16.715 - 1, 8)

    // 4. vlastná podlaha → nová karta + položka cenníka
    await page.locator('[data-rz="karta-ina"]').click()
    const forma = page.locator('[data-rz="karta-ina-formular"]')
    await forma.getByLabel('Názov').fill(korok)
    await forma.getByLabel(/^Cena za/).fill('35')
    await forma.getByLabel(/^Cena za/).press('Enter')
    await cakajNaUlozenie(page)
    // blok bez miestnosti riadok s cenou nemá – vlastná podlaha dostane Detskú izbu (presun z laminátu)
    await cipKam(page, 'm4').click()
    await cakajNaUlozenie(page)
    await expect(hlavnyRiadok(page).locator('[data-rz="stitok-ceny"]')).toHaveText('vlastná')
    const ok4 = await ulozDoSpravy(page, hlavnyRiadok(page), `„${korok}“ pribudne v Správe ako nová karta – nové zákazky ju ponúknu medzi kartami. Založí sa položka cenníka „${korok}“ s predajom 35,00 € / m².`)
    expect(ok4).toMatch(/^Uložené do Správy/)
    const r4 = await aktivnaDefinicia(KOD)
    const novaKarta = kartyDef(r4.definicia).find((v) => v.nazov === korok)
    expect(novaKarta, 'nová karta v definícii').toBeDefined()
    // druhýkrát to isté číslo (podložka 12 – Správa ho už má)
    await page.reload()
    await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toBeVisible()
    await naKrok(page, 'Podložka a lišty', 'Čo treba pod podlahu a okolo nej?')
    expect(await ulozDoSpravy(page, doplnok(page, 'podlozka'), 'Podložka – jedno vystačí na 12 m²')).toBe('Správa už má tieto hodnoty – nič sa nezmenilo.')
    expect((await aktivnaDefinicia(KOD)).id).toBe(r4.id)

    // nová zákazka: karta Korok, laminát 25,00 €, podložka 12 m² a lišta 8 % · 2,5 m bez „upravené“
    const nova = await zalozZakazku05(nazovZakazky(`${ZAKLAD} nová`, testInfo))
    await otvorZakazku(page, nova)
    await otvorDynamicky(page, undefined, KOD)
    await expect(page.locator('[data-rz="karta"]').filter({ hasText: korok })).toContainText(obsahuje('35,00 € / m²'))
    await expect(karta(page, 'laminat')).toContainText(obsahuje('25,00 € / m²z cenníka'))
    await otvorKartu(page, 'laminat')
    await cakajNaUlozenie(page)
    await cipNaraz(page, 'izby').click()
    await cakajNaUlozenie(page)
    await naKrok(page, 'Podložka a lišty', 'Čo treba pod podlahu a okolo nej?')
    await page.locator('[data-rz="odporucanie"]').getByRole('button').click()
    await cakajNaUlozenie(page)
    // podložka ⌈48,55 ÷ 12⌉ = 5 bal; lišty ⌈r2(43,60 × 1,08) ÷ 2,5⌉ = ⌈47,09 ÷ 2,5⌉ = 19 ks; prechodové 2
    await hlavicka(page, 'podlozka', '5 bal · 247,23 €')
    await expect(doplnok(page, 'podlozka').locator('[data-rz="pole-delitela"] input')).toHaveValue('12')
    await expect(doplnok(page, 'sokel').locator('[data-rz="veta-hlavneho"]')).toHaveText(obsahuje('19 ks – obvod miestností bez dverí 43,60 m + % · lišta má m'))
    await expect(doplnok(page, 'sokel').locator('[data-rz="pole-rezerva"] input')).toHaveValue('8')
    await expect(doplnok(page, 'sokel').locator('[data-rz="pole-delitel"] input')).toHaveValue('2,5')
    await expect(page.locator('[data-rz="stav-pravidla"]')).toHaveCount(0)
    const sn = await stav05(nova)
    expect(sn.rozpocet.moduly.find((m) => m.kod === KOD)?.konfig?.definiciaId).toBe(r4.id)
    expect(sn.riadky).toEqual([`${LAMINAT} – Obývačka, Spálňa, Detská izba`, 'Podložka Silenzio Duo', 'Soklová lišta', 'Lišta prechodová'])

    // rozpracovaná ostáva na svojej revízii: podložka 12 ako upravené (pôvodne 15), bez karty Korok zo Správy
    await otvorZakazku(page, stara)
    await otvorDynamicky(page, 2, KOD)
    await expect(doplnok(page, 'podlozka').locator('[data-rz="stav-pravidla"]')).toContainText(obsahuje('pôvodne 15'))
    expect((await rozpocetZakazkyK7(stara)).moduly.find((m) => m.kod === KOD)?.konfig?.definiciaId).toBe(revizia1)
    expect(chyby).toEqual([])
  })

  test('zmena v Správe → nová zákazka v obrazovke: „+ Podlaha z cenníka“ (nová karta), mapovanie prepojenia (vinyl → nová karta), návrh „Naraz:“', async ({ page }, testInfo) => {
    iba1440()
    test.setTimeout(240_000)
    const chyby = sledujChyby(page)
    const nazov = `Vinyl LVT ${ZNACKA}`
    await page.goto(`/sprava/konfiguratory/${KOD}?zalozka=dlazdice`)
    const karty = page.locator('[data-rz="karty-vyrobkov"]')
    await karty.locator('[data-rz="nova-karta"]').click()
    const pk = panelSpravy(page, 'Podlaha z cenníka')
    await expect(pk).toBeVisible()
    await expect(pk.locator('[data-rz="neulozene"]')).toHaveCount(0)
    await expect(pk.locator('[data-rz="chyby-definicie"]')).toHaveCount(0)
    const vyber = pk.locator('[data-rz="polozka-karty"]')
    await vyber.locator('[data-rz="nova-polozka-cennika"]').click()
    const np = vyber.locator('[data-rz="nova-polozka-z-vyberu"]')
    await np.getByLabel('Názov položky').fill(nazov)
    await np.getByLabel('Nákup / MJ (nepovinné)').fill('20')
    await np.getByRole('button', { name: 'Pridať do cenníka a vybrať' }).click()
    await expect(pk.locator('[data-rz="nazov-karty"]')).toHaveValue(nazov)
    await expect(pk.locator('[data-rz="neulozene"]')).toBeVisible()
    await pk.getByRole('button', { name: 'Pridať kartu' }).click()
    await expect(page.getByText(`Karta „${nazov}“ pribudla – ukáže sa v nových zákazkách.`)).toBeVisible()
    const lvt = kartyDef((await aktivnaDefinicia(KOD)).definicia).find((v) => v.nazov === nazov)!

    // Podlaha → Návrhy: „Obytné miestnosti“ (izby s kuchyňou) a vinyl v Stavbe – práca → nová karta
    await page.getByRole('button', { name: /^Upraviť dlaždicu Podlaha/ }).click()
    const podlaha = panelSpravy(page, 'Podlaha')
    await podlaha.getByRole('tab', { name: 'Návrhy' }).click()
    const naraz = podlaha.locator('[data-rz="navrhy-naraz"]')
    await naraz.locator('[data-rz="pridat-navrh"]').click()
    const novy = naraz.locator('li[data-navrh]').last()
    await novy.locator('[data-rz="text-navrhu"]').fill('Obytné miestnosti')
    await novy.locator('[data-rz="okrem"]').getByRole('button', { name: 'Odobrať značku kuchyňa' }).click()
    await podlaha.locator('[data-rz="prepojenie"] [data-tam="Vinyl"] select').selectOption({ label: nazov })
    await podlaha.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
    await expect(podlaha.getByText(/^Dlaždica je uložená\./)).toBeVisible()
    const def = (await aktivnaDefinicia(KOD)).definicia
    const dl = def.kroky[0]!.dlazdice.find((d) => d.id === 'podlaha')!
    const navrh = dl.navrhyMiestnosti!.find((x) => x.text === 'Obytné miestnosti')!
    expect(dl.prepojenie?.volby.vin).toBe(lvt.id)

    // nová zákazka s vinylovou pokládkou v 01: pás navrhne novú kartu, karta je medzi kartami, „Naraz:“ má nový návrh
    const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} Správa`, testInfo), MIESTNOSTI_UKAZKY, ['stavba-praca', KOD])
    await nastavVolbyModulu(id, 'stavba-praca', (konfig, { noveId }) => ({
      ...konfig,
      dlazdice: { plavajuca: { zapnuta: true, vyskyty: [{ id: noveId(), parametre: { typ: 'vin' }, miestnosti: ['m2', 'm7'], vlastne: null, kusy: null, rozmer: null, sucasti: {} }] } },
    }))
    await otvorZakazku(page, id)
    await otvorDynamicky(page, undefined, KOD)
    const pas = page.locator('[data-rz="pas-prepojenia"]')
    await expect(pas.locator('[data-rz="veta-prepojenia"]')).toHaveText(obsahuje('V Stavbe – práca sa kladie plávajúca podlaha v miestnostiach Kuchyňa a Chodba'))
    await expect(page.locator('[data-rz="karta"]').filter({ hasText: nazov })).toContainText(obsahuje('24,00 € / m²'))
    await pas.getByRole('button').click()
    await cakajNaUlozenie(page)
    await expect(blok(page, lvt.id).locator('[data-rz="meta-bloku"]')).toHaveText(obsahuje('17,35 m²'))
    expect((await stav05(id)).podlahy).toEqual([[lvt.id, ['m2', 'm7'], 'r5']])
    await expect(cipNaraz(page, navrh.id)).toHaveText(obsahuje('Obytné miestnosti · 4'))
    await cipNaraz(page, navrh.id).click()
    await cakajNaUlozenie(page)
    // izby s kuchyňou: Obývačka, Kuchyňa (už tu), Spálňa, Detská izba + Chodba ostáva
    const po = await stav05(id)
    expect(po.podlahy.map(([v, m, r]) => [v, [...m].sort(), r])).toEqual([[lvt.id, ['m1', 'm2', 'm3', 'm4', 'm7'], 'r5']])
    // predmet riadku v poradí miestností zákazky, od štyroch skrátený („a N ďalšie“ ako 01 – UKS 7)
    expect(po.riadky).toEqual([`${nazov} – Obývačka, Kuchyňa a 3 ďalšie`])
    expect(chyby).toEqual([])
  })
})


test.describe('Admin: karta bez ceny', () => {
  test.use(prihlasenyAko('admin'))
  let zaloha: ZalohaDefinicie | null = null

  test.beforeEach(async () => {
    zaloha = await zalohaDefinicie(KOD)
  })
  test.afterEach(async () => {
    await upracSvy()
    if (zaloha) await obnovDefiniciu(zaloha)
  })

  test('„1 bez ceny – doplňte“: karta z položky cenníka bez ceny → skok otvorí jej zbalený blok a dá focus do poľa ceny', async ({ page }, testInfo) => {
    bezLap()
    test.setTimeout(180_000)
    const chyby = sledujChyby(page)
    const nazov = `Korok bez ceny ${ZNACKA} ${testInfo.project.name}`
    // „+ Podlaha z cenníka“ s novou položkou bez nákupu (vlastná podlaha v zákazke cenu mať musí)
    await page.goto(`/sprava/konfiguratory/${KOD}?zalozka=dlazdice`)
    await page.locator('[data-rz="karty-vyrobkov"] [data-rz="nova-karta"]').click()
    const pk = panelSpravy(page, 'Podlaha z cenníka')
    await expect(pk).toBeVisible()
    const vyber = pk.locator('[data-rz="polozka-karty"]')
    await vyber.locator('[data-rz="nova-polozka-cennika"]').click()
    const np = vyber.locator('[data-rz="nova-polozka-z-vyberu"]')
    await np.getByLabel('Názov položky').fill(nazov)
    await np.getByRole('button', { name: 'Pridať do cenníka a vybrať' }).click()
    await expect(pk.locator('[data-rz="nazov-karty"]')).toHaveValue(nazov)
    await pk.getByRole('button', { name: 'Pridať kartu' }).click()
    await expect(page.getByText(`Karta „${nazov}“ pribudla – ukáže sa v nových zákazkách.`)).toBeVisible()
    const volba = kartyDef((await aktivnaDefinicia(KOD)).definicia).find((v) => v.nazov === nazov)!.id

    const id = await zalozZakazku05(nazovZakazky(ZAKLAD, testInfo))
    await otvorZakazku(page, id)
    await otvorDynamicky(page, undefined, KOD)
    await expect(karta(page, volba)).toContainText('bez ceny')
    await otvorKartu(page, volba)
    await cakajNaUlozenie(page)
    await cipKam(page, 'm2').click()
    await cakajNaUlozenie(page)
    // iná karta otvorená – blok karty bez ceny sa zbalí
    await otvorKartu(page, 'laminat')
    await cakajNaUlozenie(page)
    await expect(blok(page, volba)).not.toHaveAttribute('data-otvoreny')
    await expect(lista(page).bezCeny).toContainText(obsahuje('1 bez ceny'))
    await lista(page).bezCeny.click()
    await cakajBlok(page, volba)
    const poleCeny = blok(page, volba).locator('[data-rz="riadok-materialu"][data-sucast="hl"] [data-rz="cena-vyskytu"] input')
    await expect(poleCeny).toBeFocused()
    await page.keyboard.type('30')
    await page.keyboard.press('Enter')
    await cakajNaUlozenie(page)
    await expect(lista(page).bezCeny).toHaveCount(0)
    // 9,52 m² + 5 % = 10,00 m² × 30 € = 300,00 €
    await meta(page, volba, '10 m² · spolu 300,00 €')
    expect(chyby).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------------------------
// 3. Agent na obrazovke kariet
// ---------------------------------------------------------------------------------------------------------------

test('agent na obrazovke kariet: „pridaj laminát do obývačky a spálne“ z kroku 2 → krok Podlaha s otvoreným blokom vedľa panela; „pridaj laminát“ → čip; „podlaha ako pokládka“; súvislosť „Pridať prácu“ = podložka; „pridaj podložku a lišty“', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(180_000)
  const chyby = sledujChyby(page)
  const id = await zalozZakazku05(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, KOD)
  await expect(otazkaKroku(page)).toHaveText('Čo treba pod podlahu a okolo nej?')
  const panel = page.getByRole('dialog', { name: 'Agent' })
  const pole = panel.getByRole('textbox', { name: 'Čo mám spraviť?' })
  const res = panel.locator('[data-rz="cmd-stav"] [data-rz="cmd-res"]')
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  // pod 768 px focus na nadpis panela – klávesnica telefónu nezakryje Kontrolu súvislostí (kolo k23 a-C2)
  await expect((page.viewportSize()?.width ?? 1440) < 768 ? panel.getByRole('heading', { name: 'Agent' }) : pole).toBeFocused()
  const prikaz = async (text: string) => {
    await pole.fill(text)
    await pole.press('Enter')
  }
  /** Blok je v pohľade a panel Agent ho nezakrýva (pravý okraj bloku je vľavo od panela). */
  const vedlaPanela = async (b: Locator) => {
    await expect(b).toBeInViewport()
    const bb = (await b.boundingBox())!
    const pb = (await panel.boundingBox())!
    expect(bb.x + bb.width, 'blok podlahy pod panelom Agent').toBeLessThanOrEqual(pb.x + 1)
    for (const k of await page.locator('[data-rz="karta"]').all()) {
      const kb = (await k.boundingBox())!
      expect(kb.x + kb.width, 'karta pod panelom Agent').toBeLessThanOrEqual(pb.x + 1)
    }
  }

  await prikaz('pridaj laminát do obývačky a spálne')
  await expect(res).toContainText('Pridané: Laminát HOME Classic – Obývačka, Spálňa.')
  await cakajNaUlozenie(page)
  await expect(otazkaKroku(page)).toHaveText('Aká podlaha kam pôjde?')
  await expect(panel).toBeVisible()
  await cakajBlok(page, 'laminat')
  // Obývačka 21,84 + Spálňa 13,60 = 35,44 m² + 5 % = 37,21 m²
  await expect(blok(page, 'laminat').locator('[data-rz="meta-bloku"]')).toHaveText(obsahuje('37,21 m² · spolu'))
  await expect(cipKam(page, 'm1')).toHaveAttribute('aria-pressed', 'true')
  await expect(cipKam(page, 'm3')).toHaveAttribute('aria-pressed', 'true')
  await vedlaPanela(blok(page, 'laminat'))

  // „pridaj laminát“ bez miestnosti → čipy (bez Obývačky a Spálne) → Detská izba → miestnosť v otvorenom bloku
  await prikaz('pridaj laminát')
  await expect(res).toContainText('Kam mám pridať laminát?')
  await expect(res.getByRole('button', { name: 'Obývačka' })).toHaveCount(0)
  await res.getByRole('button', { name: 'Detská izba' }).click()
  await expect(res).toContainText('Pridané: Laminát HOME Classic – Detská izba.')
  await cakajNaUlozenie(page)
  await expect(cipKam(page, 'm4')).toHaveAttribute('aria-pressed', 'true')
  await meta(page, 'laminat', '48,55 m² · spolu 1 053,92 €')

  // súvislosť k12 pri lamináte bez podložky: „Pridať prácu“ (dlaždica Podložka), nie ručná položka
  const suv = panel.locator('li[data-pravidlo="laminat-podlozka-lista-pokladka"]')
  await expect(suv).toContainText('Laminátová podlaha nemá podložku a soklovú lištu')
  await expect(suv.locator('[data-rz="praca-suvislosti"]')).toHaveText('Práca: Podložka pod podlahu (Podložka a lišty)')
  await expect(suv.getByRole('button', { name: 'Pridať položku' })).toHaveCount(0)
  await suv.getByRole('button', { name: 'Pridať prácu' }).click()
  // kolo k23 (a-B3): dlaždica bez miestností – veta povie, že sa ráta za celý byt
  await expect(res).toContainText('Pridaná práca: Podložka pod podlahu – ráta sa za celý byt, nie po miestnostiach.')
  await cakajNaUlozenie(page)
  let s = await stav05(id)
  expect(s.dlazdice).toEqual(['podlaha', 'podlozka'])
  expect(s.rozpocet.moduly.find((m) => m.kod === KOD)!.polozky.every((p) => p.konfigKluc !== null)).toBe(true)
  await res.getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res).toContainText('Vrátené')
  await cakajNaUlozenie(page)

  // „podlaha ako pokládka“: Chodba (pokládka 01 bez podlahy) do laminátu – blok otvorený
  await prikaz('podlaha ako pokládka')
  await expect(res).toContainText('Ako pokládka v Stavbe – práca: Laminát HOME Classic – Chodba.')
  await cakajNaUlozenie(page)
  await cakajBlok(page, 'laminat')
  await expect(cipKam(page, 'm7')).toHaveAttribute('aria-pressed', 'true')
  await vedlaPanela(blok(page, 'laminat'))

  // „pridaj podložku a lišty“ → krok 2 s tromi zapnutými dlaždicami (= „Pridať všetky tri“) – štart C zlatej sady
  await prikaz('pridaj podložku a lišty')
  await expect(res).toContainText('Pridané: Podložka pod podlahu, Soklové lišty a Prechodové lišty.')
  await cakajNaUlozenie(page)
  await expect(otazkaKroku(page)).toHaveText('Čo treba pod podlahu a okolo nej?')
  for (const d of ['podlozka', 'sokel', 'prechod']) await expect(doplnok(page, d)).toHaveAttribute('data-zapnuta', /.*/)
  s = await stav05(id)
  expect(s.dlazdice).toEqual(['podlaha', 'podlozka', 'prechod', 'sokel'])
  expect(s.predaj).toBe('1688.32')
  expect(chyby).toEqual([])
})

// ---------------------------------------------------------------------------------------------------------------
// 4. Bez ceny, staršie zákazky, súbeh, odoslaná verzia
// ---------------------------------------------------------------------------------------------------------------

test('staršia zákazka (vzor): ručné riadky Podlahy pod „Pôvodné položky (N)“, suma sa nezmenila; miestnosť bez rozmerov: čip „bez rozmeru“, 0 m²', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(120_000)
  const chyby = sledujChyby(page)
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  const pred = await vysledokZakazky(id)
  const m05 = pred.rozpocet.moduly.find((m) => m.kod === KOD)!
  const rucne = m05.polozky.filter((p) => p.konfigKluc === null).length
  const sumaPred = pred.vysledok.moduly[KOD]!.predaj.zaokruhlene
  // testovacia DB: 4 pôvodné položky (aj soklová lišta) = 955,04 €; ostrá 3 = 898,59 € (docs/KONFIGURATOR-PODLAHA.md §11 A bod 11)
  expect([rucne, sumaPred]).toEqual([4, '955.04'])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD)
  const r = await otvorRozpocet(page)
  await expect(r.locator('[data-rz="povodne-prepni"]')).toHaveText(new RegExp(`^Pôvodné položky \\(${rucne}\\)`))
  await zavriRozpocet(page)
  await expect(lista(page).stav).toContainText(suma(sumaPred))
  expect((await vysledokZakazky(id)).vysledok.moduly[KOD]!.predaj.zaokruhlene).toBe(sumaPred)

  // miestnosť bez rozmerov: čip „bez rozmeru“, 0 m² a veta v rozpise
  const bez = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} bez rozmeru`, testInfo), [...MIESTNOSTI_UKAZKY.slice(0, 2), { nazov: 'Pracovňa', dlzka: null, sirka: null, vyska: null, dvere: 1, okna: 1, znacky: ['izba'] }], [KOD])
  await otvorZakazku(page, bez)
  await otvorDynamicky(page, undefined, KOD)
  await otvorKartu(page, 'laminat')
  await cakajNaUlozenie(page)
  await expect(cipKam(page, 'm3')).toContainText('bez rozmeru')
  await cipKam(page, 'm3').click()
  await cakajNaUlozenie(page)
  await meta(page, 'laminat', '0 m² · spolu 0,00 €')
  await expect(teloBloku(page).locator('[data-rz="veta-rezervy"]')).toHaveText(presne('0,00 m² + 5 % = 0,00 m²'))
  const sb = await stav05(bez)
  testInfo.annotations.push({ type: 'bez rozmeru', description: JSON.stringify(sb.riadky) })
  expect(chyby).toEqual([])
})

test('súbeh dvoch okien: jedno zmení miestnosť, druhé má otvorený 05 a ťukne na čip → nič sa nestratí', async ({ page, context }, testInfo) => {
  iba1440()
  test.setTimeout(150_000)
  const id = await zalozZakazku05(nazovZakazky(ZAKLAD, testInfo))
  await nastavVolbyModulu(id, KOD, 'izby')
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD)
  await otvorKartu(page, 'laminat')
  await meta(page, 'laminat', '48,55 m² · spolu 1 053,92 €')

  // druhé okno: Obývačka 5,2 → 6 m (laminát v Obývačke sa prepočíta)
  const druhe = await context.newPage()
  await otvorDynamicky(druhe, undefined, 'stavba-praca')
  const pas = druhe.locator('[data-rz="pas-miestnosti"]')
  await pas.locator('[data-rz="upravit-miestnosti"]').click()
  await pas.locator('[data-miestnost="m1"] [data-pole="dlzka"]').fill('6')
  await pas.locator('[data-miestnost="m1"] [data-pole="dlzka"]').press('Tab')
  await cakajNaUlozenie(druhe)
  expect((await rozpocetZakazkyK7(id)).miestnosti.find((m) => m.kod === 'm1')?.dlzka).toBe('6')

  // prvé okno (stará Obývačka) ťukne na Kuchyňu: zápis prejde alebo veta o súbehu so stavom servera a nový pokus –
  // na konci má zákazka Obývačku 6 m aj laminát v Kuchyni
  await cipKam(page, 'm2').click()
  const ram = page.locator('[data-rz="ukladanie-ramu"]')
  await expect(ram).toHaveAttribute('data-stav', /^(ulozene|konflikt)$/, { timeout: 20_000 })
  const konflikt = (await ram.getAttribute('data-stav')) === 'konflikt'
  if (konflikt) {
    await expect(page.locator('[data-rz="hlaska-ukladania"]')).toContainText('Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila.')
    await cipKam(page, 'm2').click()
  }
  await cakajNaUlozenie(page)
  testInfo.annotations.push({ type: 'súbeh', description: konflikt ? 'konflikt – veta a nový pokus' : 'zápis prešiel bez súbehu' })
  const r = await rozpocetZakazkyK7(id)
  expect(r.miestnosti.find((m) => m.kod === 'm1')?.dlzka).toBe('6')
  const s5 = await stav05(id)
  expect(s5.podlahy.map(([v, m, rz]) => [v, [...m].sort(), rz])).toEqual([['laminat', ['m1', 'm2', 'm3', 'm4'], 'r5']])
  expect(s5.riadky[0]).toBe(`${LAMINAT} – Obývačka, Kuchyňa a 2 ďalšie`)
  await page.reload()
  await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toBeVisible()
  await otvorKartu(page, 'laminat')
  await expect(cipKam(page, 'm1')).toContainText('25,20 m²')
  await expect(cipKam(page, 'm2')).toHaveAttribute('aria-pressed', 'true')
  await druhe.close()
})

test('odoslaná verzia: 05 iba na čítanie (karty a bloky bez ovládania, bez štartov a pásu)', async ({ page }, testInfo) => {
  bezLap()
  const id = await zalozZakazku05(nazovZakazky(ZAKLAD, testInfo))
  await kombinacia(id, true)
  await odosliPoslednuVerziu(id)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD)
  await expect(page.locator('[data-rz="rychly-start"]')).toHaveCount(0)
  await expect(page.locator('[data-rz="pas-prepojenia"]')).toHaveCount(0)
  await expect(page.locator('[data-rz="karta-ina"]')).toHaveCount(0)
  await expect(page.locator('[data-rz="karta"]')).toHaveCount(2)
  await expect(page.locator('[data-rz="karta"][type="button"]')).toHaveCount(0)
  await expect(page.locator('[data-rz="pridane-karty"] input, [data-rz="pridane-karty"] [role="switch"]')).toHaveCount(0)
  await stav(page, '5 položiek · 2 099,29 €')
  await naKrok(page, 'Podložka a lišty', 'Čo treba pod podlahu a okolo nej?')
  await expect(page.locator('[data-rz="dlazdica"] input')).toHaveCount(0)
  await hlavicka(page, 'podlozka', '4 bal · 197,78 €')
})
