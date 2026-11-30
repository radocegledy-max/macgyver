import type { Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import type { KrokSkriptu } from '../lib/agent/kroky'
import { odosliPoslednuVerziu } from './priprava/databaza'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, upracZakazky, zalozZakazku } from './priprava/k4'
import { sDatabazou } from './priprava/k4-sprava'
import { MIESTNOSTI_UKAZKY, zalozZakazkuSMiestnostami } from './priprava/k7'
import { otvorDynamicky } from './priprava/k7-skladanie'
import { upracSkripty, zalozSkript } from './priprava/k10-agent-zaklad'
import { KOD_09 } from './priprava/k17-agent'
import { rozpocetZakazky } from './priprava/plan'
import { expect, test } from './priprava/test'

/**
 * Agent kola k20 / A (docs/KOLO-K20.md §4): B5 – „odober dlažbu / podlahu“ v otvorenom 01 nevypne iný konfigurátor
 * (09, 05), ide cestou dlaždice a pôvodných položiek, „vypni dlažbu“ ostáva; B6 – „odober parapety“ vo VZOR 01 odoberie
 * „Demontáž parapetných dosiek“ (položka cenníka dlaždice), nie špalety; B4 – v odoslanej verzii agent napíše jednu
 * vetu; C5 – vypnuté skripty firmy pravdivou vetou; A3 + C10 + C2 – skript v zákazke bez miestností povie pravdu
 * (práce bez miestností, podlaha bez miestností v 01, „vec“ pri veciach) a kroky „Uložiť zákazku ako skript“ sú
 * „v Stavbe – práca“, „v konfigurátore Zdravotechnika“. Desk 1 440 a mobil 390 (B4 a C5 aj lap 1 024 – panel vedľa
 * obsahu); testy po sebe upracú.
 */

const ZAKLAD = 'K20 agent'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB))
const SNIMKY = 'podklady/k20/a/snimky'
const KOD_01 = 'stavba-praca'
const KOD_05 = 'podlaha'

test.describe.configure({ mode: 'serial' })

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
  await upracSkripty(ZAKLAD)
})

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

/** Uložená zákazka: zapnutie modulu a názvy pôvodných položiek modulu. */
async function stav(id: string, kod: string): Promise<{ zapnuty: boolean; povodne: string[] }> {
  const m = (await rozpocetZakazky(id)).moduly.find((x) => x.kod === kod)
  return { zapnuty: m?.zapnuty ?? false, povodne: (m?.polozky ?? []).filter((p) => p.konfigKluc === null).map((p) => p.predmet) }
}

test.describe('B5 + B6 – odober v otvorenom konfigurátore', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
  })

  test('VZOR 01: „odober dlažbu“ nevypne 09 – odoberie pokládku dlažby; „odober parapety“ = Demontáž parapetných dosiek; „odober podlahu“ nevypne 05', async ({ page }, testInfo) => {
    test.setTimeout(180_000)
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
    const pred01 = await stav(id, KOD_01)
    expect(pred01.povodne).toContain('Pokládka dlažby 60 x 60cm')
    expect((await stav(id, KOD_09)).zapnuty).toBe(true)
    await otvorZakazku(page, id)
    await otvorDynamicky(page)
    await otvorPanel(page)

    // B5: k19 tu vypínalo celý konfigurátor 09 (−4 780 €)
    await prikaz(page, 'odober dlažbu')
    await expect(res(page)).toContainText('Odobraté z pôvodných položiek: Pokládka dlažby 60 x 60cm.')
    await expect(res(page)).toContainText('V pôvodných položkách je aj: Špárovanie dlažby s rozmerom 60 x 60 cm – upravíte ich v zozname Pôvodné položky.')
    await expect(res(page)).not.toContainText('Vypnuté')
    await cakajNaUlozenie(page)
    expect((await stav(id, KOD_09)).zapnuty).toBe(true)
    expect((await stav(id, KOD_01)).povodne).toEqual(pred01.povodne.filter((p) => p !== 'Pokládka dlažby 60 x 60cm'))
    await page.screenshot({ path: `${SNIMKY}/e2e-01-odober-dlazbu-${testInfo.project.name}.png` })
    await res(page).getByRole('button', { name: 'Vrátiť' }).click()
    await expect(res(page)).toContainText('Vrátené')
    await cakajNaUlozenie(page)
    expect((await stav(id, KOD_01)).povodne).toEqual(pred01.povodne)

    // B6: riadok s položkou cenníka dlaždice Parapety, nie „Úprava okenných špaliet a parapetov“
    await prikaz(page, 'odober parapety')
    await expect(res(page)).toContainText('Odobraté z pôvodných položiek: Demontáž parapetných dosiek.')
    await expect(res(page)).toContainText('V pôvodných položkách je aj: Úprava okenných špaliet a parapetov')
    await cakajNaUlozenie(page)
    const po = (await stav(id, KOD_01)).povodne
    expect(po).not.toContain('Demontáž parapetných dosiek')
    expect(po).toContain('Úprava okenných špaliet a parapetov')
    await page.screenshot({ path: `${SNIMKY}/e2e-02-odober-parapety-${testInfo.project.name}.png` })
    await res(page).getByRole('button', { name: 'Vrátiť' }).click()
    await cakajNaUlozenie(page)

    // B5: „podlahu“ = dlaždica Plávajúca podlaha (k19 tu vypínalo 05 Podlaha)
    await prikaz(page, 'odober podlahu')
    await expect(res(page)).toContainText('Odobraté z pôvodných položiek: Pokládka plávajúcej podlahy.')
    await cakajNaUlozenie(page)
    expect((await stav(id, KOD_05)).zapnuty).toBe(true)
  })

  test('nová zákazka: „odober dlažbu“ v 01 → „V konfigurátore nie je: Dlažba.“, 09 ostane; „vypni dlažbu“ ho vypne', async ({ page }, testInfo) => {
    test.setTimeout(120_000)
    const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI_UKAZKY, [KOD_01, KOD_09])
    await otvorZakazku(page, id)
    await otvorDynamicky(page)
    await otvorPanel(page)

    await prikaz(page, 'odober dlažbu')
    await expect(res(page)).toContainText('V konfigurátore nie je: Dlažba.')
    await expect(res(page)).not.toContainText('Vypnuté')
    expect((await stav(id, KOD_09)).zapnuty).toBe(true)

    await prikaz(page, 'vypni dlažbu')
    await expect(res(page)).toContainText('Vypnuté: Batérie / sanita / obklad / dlažba / radiátory.')
    await cakajNaUlozenie(page)
    expect((await stav(id, KOD_09)).zapnuty).toBe(false)
    await res(page).getByRole('button', { name: 'Vrátiť' }).click()
    await cakajNaUlozenie(page)
    expect((await stav(id, KOD_09)).zapnuty).toBe(true)
  })
})

test('B4: odoslaná verzia – agent napíše jednu vetu (veta pod poľom sa pri výsledku neopakuje)', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI_UKAZKY)
  await odosliPoslednuVerziu(id)
  await otvorZakazku(page, id)
  await otvorDynamicky(page)
  await otvorPanel(page)
  const poznamka = panel(page).locator('[data-rz="agent-poznamka"]')
  await expect(poznamka).toHaveText('Verzia je odoslaná – agent ju nemení. Pre zmeny vytvorte novú verziu.')

  await prikaz(page, 'pridaj nivelizáciu')
  await expect(res(page)).toHaveText(/Verzia je odoslaná – túto zmenu nespravím\. Vytvorte novú verziu\./)
  await expect(poznamka).toHaveCount(0)
  await expect(pole(page)).not.toHaveAttribute('aria-describedby')
  // v celom paneli jediná veta o odoslanej verzii
  expect(((await panel(page).innerText()).match(/Verzia je odoslaná/g) ?? []).length).toBe(1)
  await page.screenshot({ path: `${SNIMKY}/e2e-03-odoslana-jedna-veta-${testInfo.project.name}.png` })

  // nový príkaz (písanie) výsledok zahodí – veta pod poľom sa vráti
  await pole(page).fill('pridaj')
  await expect(poznamka).toHaveText('Verzia je odoslaná – agent ju nemení. Pre zmeny vytvorte novú verziu.')
})

test('C5: firma má iba vypnutý skript – „Skripty firmy sú vypnuté (1) – zapne ich administrátor v Správe.“', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  // iba tento vypnutý skript: aktívne skripty iných testov sa na chvíľu vypnú a na konci vrátia (testy idú po jednom)
  const aktivne = await sDatabazou(async (db) => (await db.execute<{ id: string }>(sql`update agent_skript set aktivny = false where aktivny returning id`)).rows.map((r) => r.id))
  try {
    await zalozSkript(`${ZAKLAD} vypnutý ${testInfo.project.name}`, [{ druh: 'konfiguratory', kody: [KOD_01] }], { aktivny: false })
    const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI_UKAZKY)
    await otvorZakazku(page, id)
    await otvorPanel(page)
    await expect(panel(page).locator('[data-rz="bez-skriptov"]')).toHaveText('Skripty firmy sú vypnuté (1) – zapne ich administrátor v Správe.')
    await expect(panel(page).getByRole('button', { name: 'Uložiť zákazku ako skript' })).toBeVisible()
    await page.screenshot({ path: `${SNIMKY}/e2e-04-vypnute-skripty-${testInfo.project.name}.png` })
  } finally {
    await upracSkripty(`${ZAKLAD} vypnutý`)
    if (aktivne.length > 0) await sDatabazou((db) => db.execute(sql`update agent_skript set aktivny = true where id in (${sql.join(aktivne.map((x) => sql`${x}::uuid`), sql`, `)})`))
  }
})

test.describe('A3 + C10 + C2 – skript v zákazke bez miestností', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
  })

  const KROKY: KrokSkriptu[] = [
    { druh: 'konfiguratory', kody: [KOD_01, 'zdravotechnika', KOD_05] },
    { druh: 'rychlyStart', modul: KOD_01, nazov: 'Stavba – práca', start: { druh: 'vyskyty', vyskyty: [{ dlazdica: 'plavajuca', miestnosti: null, parametre: { typ: 'lam' }, mnozstvo: null }] } },
    { druh: 'rychlyStart', modul: 'zdravotechnika', nazov: 'Zdravotechnika', start: { druh: 'vyskyty', vyskyty: [{ dlazdica: 'wc', miestnosti: null, parametre: {}, mnozstvo: null }] } },
    { druh: 'rychlyStart', modul: KOD_05, nazov: 'Podlaha', start: { druh: 'vyskyty', vyskyty: [{ dlazdica: 'podlaha', miestnosti: null, parametre: { rezerva: 'r5' }, mnozstvo: null, podlaPrepojenia: true }] } },
  ]

  test('výsledok skriptu povie pravdu (práce bez miestností, podlaha bez miestností v 01, „vec“); kroky „v Stavbe – práca“, „v konfigurátore Zdravotechnika“', async ({ page }, testInfo) => {
    test.setTimeout(180_000)
    const nazov = `${ZAKLAD} bez miestností ${testInfo.project.name}`
    await zalozSkript(nazov, KROKY)
    const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), [])
    await otvorZakazku(page, id)
    await otvorPanel(page)
    await panel(page).locator('[data-skript]').filter({ hasText: nazov }).click()

    await expect(res(page)).toContainText(/Zvolená 1[\s\u00a0]práca a 1[\s\u00a0]vec v 2[\s\u00a0]konfigurátoroch, \+/)
    await expect(res(page)).toContainText('Práce sú zatiaľ bez miestností – po doplnení miestností ich v konfigurátore priraďte.')
    await expect(res(page)).toContainText('Nepridané: Podlaha – plávajúca podlaha v Stavbe – práca zatiaľ nemá miestnosti.')
    await expect(res(page)).not.toContainText('dostanú množstvo')
    await expect(res(page)).not.toContainText('nekladie')
    await cakajNaUlozenie(page)
    await page.screenshot({ path: `${SNIMKY}/e2e-05-skript-bez-miestnosti-${testInfo.project.name}.png` })

    // C2: kroky pri ukladaní zákazky ako skriptu – 6. pád konfigurátora, „vec“ pri veciach
    await panel(page).getByRole('button', { name: 'Uložiť zákazku ako skript' }).click()
    const d = page.getByRole('dialog', { name: 'Uložiť zákazku ako skript' })
    await expect(d).toBeVisible()
    const kroky = d.locator('[data-rz="kroky-skriptu"] [data-rz="krok-skriptu"]')
    await expect(kroky.filter({ hasText: obsahuje('Zvoliť 1 prácu v Stavbe – práca') })).toHaveCount(1)
    await expect(kroky.filter({ hasText: obsahuje('Zvoliť 1 vec v konfigurátore Zdravotechnika') })).toHaveCount(1)
    await page.screenshot({ path: `${SNIMKY}/e2e-06-kroky-skriptu-${testInfo.project.name}.png` })
    await d.getByRole('button', { name: 'Zrušiť' }).click()
    await expect(d).toHaveCount(0)
  })
})
