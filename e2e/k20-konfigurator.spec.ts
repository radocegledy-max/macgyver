import type { Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { zapniDlazdicu } from '../lib/konfigurator/dynamicky/akcie.ts'
import { cakajNaUlozenie, dialogNovejZakazky, nazovZakazky, otvorZakazku, otvorZakazky, upracZakazky } from './priprava/k4'
import { sDatabazou } from './priprava/k4-sprava'
import { upracSkripty, zalozSkript } from './priprava/k10-agent-zaklad'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './priprava/k7'
import { bezPretecenia, boxMiestnosti, poleMiestnosti } from './priprava/k7-miestnosti'
import { dlazdica, hlavickaDlazdice, lista, otvorDynamicky, riadokVyskytu, vyskyty } from './priprava/k7-skladanie'
import { stavModulu } from './priprava/k17-agent'
import { expect, test } from './priprava/test'

/**
 * Konfigurátor kola k20, balík B1 (docs/KOLO-K20.md §4 – nálezy druhého prechodu očami nad dátami firmy):
 * - A3 – skript alebo štart v zákazke bez miestností: po pridaní miestností (Výmery aj „Pridať miestnosti“
 *   v konfigurátore) pás „Stará omietka, Stierkovanie, Nivelizácia a ďalšie 4 nemajú miestnosti.“ + „Priradiť
 *   miestnosti“ – jeden krok (predvolené miestnosti dlaždíc), suma z enginu, Vrátiť pás vráti;
 * - B2 – 12 Drez so Zdravotechnikou aj Vstavaným nábytkom: jedno odporúčanie na drez, po pridaní zmizne bez obnovenia
 *   stránky.
 *
 * Zákazky a skripty zakladá test priamo v databáze (aj cez dialóg Nová zákazka) a po sebe ich uprace. Desk 1 440,
 * lap 1 024 a mobil 390.
 */

const ZAKLAD = 'K20 konfigurátor'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`))
const KOD_12 = 'drez-bateria-a-vybavenie-kuchyne'
const skript = (projekt: string) => `${ZAKLAD} skript ${projekt}`

const chyby: string[] = []

test.describe.configure({ mode: 'serial' })

test.beforeAll(async ({}, testInfo) => {
  await upracSkripty(skript(testInfo.project.name))
  await zalozSkript(
    skript(testInfo.project.name),
    [
      { druh: 'konfiguratory', kody: ['stavba-praca'] },
      { druh: 'rychlyStart', modul: 'stavba-praca', nazov: 'Kompletná rekonštrukcia bytu', start: { druh: 'definicia', id: 'kompletna' } },
    ],
    { popis: 'Byt kompletne.' },
  )
})

test.beforeEach(({ page }) => {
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

test.afterAll(async ({}, testInfo) => {
  await upracZakazky(ZAKLAD)
  await upracSkripty(skript(testInfo.project.name))
})

const pas = (page: Page) => page.locator('[data-rz="pas-bez-miestnosti"]')
const priradit = (page: Page) => pas(page).locator('[data-rz="priradit-miestnosti"]')

/** Suma enginu („1234.5“) ako v texte („1 234,50 €“). */
function sumaEura(predaj: string): string {
  const [cele, des = '00'] = Number(predaj).toFixed(2).split('.')
  return `${cele!.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${des} €`
}

/** Id zákazky s presne týmto názvom (založenej cez dialóg Nová zákazka). */
async function idZakazky(nazov: string): Promise<string> {
  return sDatabazou(async (db) => {
    const r = await db.execute<{ id: string }>(sql`select id from zakazka where nazov = ${nazov}`)
    if (!r.rows[0]) throw new Error(`Zákazka „${nazov}“ nie je.`)
    return r.rows[0].id
  })
}

/** Miestnosti prvého výskytu dlaždice v module 01 (kódy). */
async function miestnostiPrace(id: string, dlazdica: string): Promise<string[] | undefined> {
  return (await stavModulu(id, 'stavba-praca')).konfig?.dlazdice[dlazdica]?.vyskyty[0]?.miestnosti
}

// ---------------------------------------------------------------------------------------------------------------
// A3 – práce bez miestností
// ---------------------------------------------------------------------------------------------------------------

test('A3: skript v novej zákazke bez miestností → miestnosti vo Výmerách → pás → Priradiť jedným krokom → suma; Vrátiť pás vráti', async ({ page }, testInfo) => {
  test.setTimeout(180_000)
  const nazov = nazovZakazky(`${ZAKLAD} skript`, testInfo)
  await otvorZakazky(page)
  await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
  const d = dialogNovejZakazky(page)
  await expect(d).toBeVisible()
  await d.getByLabel('Názov zákazky').fill(nazov)
  await d.locator('[data-rz="zacat-skriptom"]').getByRole('button', { name: skript(testInfo.project.name) }).click()
  await d.getByRole('button', { name: 'Založiť zákazku', exact: true }).click()
  await expect(page.locator('[data-rz="hlaska-planu"]')).toContainText(`Zákazka je založená so skriptom „${skript(testInfo.project.name)}“.`)
  const id = await idZakazky(nazov)
  const pred = await stavModulu(id, 'stavba-praca')
  expect(pred.konfig?.dlazdice.omietka?.vyskyty[0]?.miestnosti).toEqual([])

  // Výmery: šesť miestností čipmi šablón – práce ostanú bez nich (nič sa nedopĺňa samo)
  await otvorZakazku(page, id, 2)
  const cipy = boxMiestnosti(page).getByRole('group', { name: 'Pridať miestnosť' })
  for (const [i, n] of ['Obývačka', 'Kuchyňa', 'Spálňa', 'Kúpeľňa', 'WC', 'Chodba'].entries()) {
    await cipy.getByRole('button', { name: n, exact: true }).click()
    await expect(poleMiestnosti(page, `m${i + 1}`, 'nazov')).toHaveValue(n)
  }
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, 'stavba-praca')).predaj).toBe(pred.predaj)

  // 01: pás nad krokmi – jedna veta a jedno tlačidlo
  await otvorDynamicky(page)
  await expect(pas(page).locator('[data-rz="veta-bez-miestnosti"]')).toHaveText('Stará omietka, Stierkovanie, Nivelizácia a ďalšie 4 nemajú miestnosti.')
  await expect(priradit(page)).toHaveAccessibleName('Priradiť miestnosti – Stará omietka, Stierkovanie, Nivelizácia, Plávajúca podlaha, Dlažba, Obklad stien a Maľba')
  await bezPretecenia(page)

  await priradit(page).click()
  await cakajNaUlozenie(page)
  await expect(pas(page)).toHaveCount(0)
  await expect(lista(page).oznam).toContainText('Priradené miestnosti: Stará omietka, Stierkovanie, Nivelizácia a ďalšie 4')
  await expect(page.locator('[data-rz="nadpis-kroku"]')).toBeFocused()
  // predvolené miestnosti dlaždíc: omietka celý byt, obklad kúpeľňa, dlažba mokré, plávajúca bez mokrých a kuchyne
  expect(await miestnostiPrace(id, 'omietka')).toEqual(['m1', 'm2', 'm3', 'm4', 'm5', 'm6'])
  expect(await miestnostiPrace(id, 'obklad')).toEqual(['m4'])
  expect(await miestnostiPrace(id, 'dlazba')).toEqual(['m4', 'm5'])
  expect(await miestnostiPrace(id, 'plavajuca')).toEqual(['m1', 'm3', 'm6'])
  const po = await stavModulu(id, 'stavba-praca')
  expect(Number(po.predaj)).toBeGreaterThan(Number(pred.predaj))
  await expect(lista(page).stav).toContainText(obsahuje(sumaEura(po.predaj)))
  await expect(page.locator('[data-rz="dlazdica"][data-dlazdica="omietka"] [data-rz="kratko"]').first()).toHaveText(/celý byt$/)

  // Vrátiť z oznamu = jeden krok späť – pás sa vráti, suma ako pred priradením
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await expect(pas(page)).toBeVisible()
  expect((await stavModulu(id, 'stavba-praca')).predaj).toBe(pred.predaj)
  expect(await miestnostiPrace(id, 'omietka')).toEqual([])
})

test('A3: štart v zákazke bez miestností → „Pridať miestnosti“ v konfigurátore → pás → Priradiť', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok štartu – desk 1 440 a mobil 390')
  test.setTimeout(150_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} start`, testInfo), [], ['stavba-praca'])
  await otvorZakazku(page, id)
  await otvorDynamicky(page)
  await page.locator('[data-rz="rychly-start"][data-start="malpod"]').click()
  await cakajNaUlozenie(page)
  // bez miestností v zákazke pás nie je – priradiť nie je čo
  await expect(pas(page)).toHaveCount(0)

  const pasMiestnosti = page.locator('[data-rz="pas-miestnosti"]')
  await pasMiestnosti.locator('[data-rz="upravit-miestnosti"]').click()
  const cipy = pasMiestnosti.getByRole('group', { name: 'Pridať miestnosť' })
  for (const n of ['Obývačka', 'Kúpeľňa', 'Chodba']) await cipy.getByRole('button', { name: n, exact: true }).click()
  await cakajNaUlozenie(page)
  await pasMiestnosti.locator('[data-rz="upravit-miestnosti"]').click()

  await expect(pas(page).locator('[data-rz="veta-bez-miestnosti"]')).toHaveText('Plávajúca podlaha a Maľba nemajú miestnosti.')
  await expect(priradit(page)).toContainText('Priradiť miestnosti')
  await bezPretecenia(page)
  const pred = await stavModulu(id, 'stavba-praca')
  await priradit(page).click()
  await cakajNaUlozenie(page)
  await expect(pas(page)).toHaveCount(0)
  await expect(lista(page).oznam).toContainText('Priradené miestnosti: Plávajúca podlaha a Maľba')
  expect(await miestnostiPrace(id, 'plavajuca')).toEqual(['m1', 'm3'])
  expect(await miestnostiPrace(id, 'malba')).toEqual(['m1', 'm2', 'm3'])
  expect(Number((await stavModulu(id, 'stavba-praca')).predaj)).toBeGreaterThan(Number(pred.predaj))

  // rozpočtár sám odoberie všetky miestnosti (Stará omietka → „Všetky“): pás sa pod rukou neukáže, obsah neposkočí
  await hlavickaDlazdice(page, 'omietka').click()
  await cakajNaUlozenie(page)
  expect(await miestnostiPrace(id, 'omietka')).toEqual(['m1', 'm2', 'm3'])
  // nová dlaždica môže mať editor výskytu už otvorený
  const riadok = riadokVyskytu(vyskyty(page, 'omietka').first())
  if ((await riadok.getAttribute('aria-expanded')) !== 'true') await riadok.click()
  const vsetky = dlazdica(page, 'omietka').locator('[data-rz="kde-vsetky"]')
  await expect(vsetky).toBeVisible()
  // kolo k24 (a-B4): pri 390 je pás miestností zbalený – editor výskytu môže siahať pod spodnú lištu; meria sa až
  // v okne (klik by inak okno posunul a meranie by nebolo o tom, či obsah poskočí)
  await vsetky.scrollIntoViewIfNeeded()
  const y = (await vsetky.boundingBox())?.y
  await vsetky.click()
  await cakajNaUlozenie(page)
  expect(await miestnostiPrace(id, 'omietka')).toEqual([])
  await expect(pas(page)).toHaveCount(0)
  expect((await vsetky.boundingBox())?.y).toBe(y)
  // po novom otvorení konfigurátora sa výskyt bez miestností hlási
  await otvorDynamicky(page)
  await expect(pas(page).locator('[data-rz="veta-bez-miestnosti"]')).toHaveText('Stará omietka nemá miestnosti.')
  await expect(priradit(page)).toContainText('Priradiť všetky miestnosti')
})

// ---------------------------------------------------------------------------------------------------------------
// B2 – 12 Drez: jedno odporúčanie na drez
// ---------------------------------------------------------------------------------------------------------------

test('B2: 12 Drez so Zdravotechnikou aj Vstavaným nábytkom – jedno odporúčanie na drez, po pridaní zmizne bez obnovenia', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'obrazovka konfigurátora – desk 1 440 a mobil 390')
  test.setTimeout(150_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} drez`, testInfo), MIESTNOSTI_UKAZKY, ['zdravotechnika', 'vstavany-nabytok', KOD_12])
  await nastavVolbyModulu(id, 'zdravotechnika', (konfig, { definicia, rozpocet, noveId }) =>
    zapniDlazdicu({ definicia, miestnosti: rozpocet.miestnosti, vypocet: rozpocet.vypocetMiestnosti, noveId }, konfig, 'drez').konfig,
  )
  await nastavVolbyModulu(id, 'vstavany-nabytok', 'linka')
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_12)

  const odporucania = page.locator('[data-rz="odporucanie"]')
  const naDrez = page.locator('[data-rz="odporucanie"][data-dlazdica="drez"]')
  await expect(naDrez).toHaveCount(1)
  await expect(naDrez).toContainText('Vo Vstavanom nábytku je kuchynská linka – drez, batéria a kôš sa rátajú tu.')
  await expect(page.locator('[data-rz="odporucania"]')).not.toContainText('V Zdravotechnike sa montuje kuchynský drez')
  await expect(naDrez.getByRole('button')).toHaveAccessibleName('Pridať: Drez')
  await bezPretecenia(page)

  await naDrez.getByRole('button').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText('Pridané: Drez, Batéria a Odpadkový kôš pod drez')
  // bez obnovenia stránky: na drez nič neostane (ani stará karta), kôš je pridaný – odporúčanie na kôš tiež nie
  await expect(naDrez).toHaveCount(0)
  await expect(odporucania).toHaveCount(0)
  expect((await stavModulu(id, KOD_12)).dlazdice).toEqual(['bateria', 'drez', 'kos'])

  // Vrátiť – odporúčanie je späť, jedno
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await expect(naDrez).toHaveCount(1)
  expect((await stavModulu(id, KOD_12)).dlazdice).toEqual([])
})
