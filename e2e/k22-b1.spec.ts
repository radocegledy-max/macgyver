import type { Page } from '@playwright/test'
import type { KonfigModulu, Vyskyt } from '../lib/kalkulacia/konfigurator/typy'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, upracZakazky } from './priprava/k4'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami, type MiestnostE2e } from './priprava/k7'
import { otvorDynamicky } from './priprava/k7-skladanie'
import { upracSkripty } from './priprava/k10-agent-zaklad'
import { KOD_18, rezia, stavModulu } from './priprava/k17-agent'
import { rozpocetZakazky } from './priprava/plan'
import { expect, test } from './priprava/test'

/**
 * Agent a skripty kola k22, balík B1 (docs/KOLO-K22.md §1 R3 – R5, §4):
 * - **A1** skript uložený v byte 3+1 (radiátory aj v Detskej izbe a ručnom Šatníku) v byte 2+1 dá kusy do miestností
 *   s rovnakým názvom, čo nemá kam, povie vetou – nič navyše do prvej miestnosti;
 * - **A3** „pridaj 2 hodiny murárske práce“ pripočíta (4 → 6), čip nejasnej práce nestratí počet, „nastav … na 4 hodiny“
 *   prepíše;
 * - **B2** „vypni kamenárstvo“ v otvorenom Kamenárstve ho vypne (Vrátiť), „odober kamenárstvo“ = veta bez čipov;
 * - **C4** „v detskej izbe zmeň laminát na vinyl“ bez AI, „pridaj stavebné púzdro do kuchyne“ bez miestnosti s vetou.
 * Desk 1 440 a mobil 390 (lap 1 024 preskočí – tok nezávisí od šírky); testy po sebe upracú.
 */

const ZAKLAD = 'K22 B1'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB))
const SNIMKY = 'podklady/k22/b1/snimky'

test.describe.configure({ mode: 'serial' })

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
})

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

/** Výskyt veci s kusmi po miestnostiach (kódy m1 …). */
const vec = (id: string, kusy: Record<string, string>): Vyskyt => ({ id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, rozmiestnenie: { miestnosti: kusy, inde: '0' } })

/** Rozmiestnenie výskytov dlaždice v poslednej verzii zákazky. */
async function rozmiestnenie(id: string, kod: string, dlazdica: string) {
  const m = (await rozpocetZakazky(id)).moduly.find((x) => x.kod === kod)
  return (m?.konfig?.dlazdice[dlazdica]?.vyskyty ?? []).map((v) => v.rozmiestnenie)
}

async function zapnutyModul(id: string, kod: string): Promise<boolean> {
  return (await rozpocetZakazky(id)).moduly.find((x) => x.kod === kod)?.zapnuty ?? false
}

test('A1 – skript z bytu 3+1 v byte 2+1: radiátory podľa názvov miestností, Detská izba a Šatník vynechané s vetou', async ({ page }, testInfo) => {
  test.setTimeout(240_000)
  const satnik: MiestnostE2e = { nazov: 'Šatník', dlzka: '2', sirka: '1.6', vyska: null, dvere: 1, okna: 0, znacky: [] }
  const povodna = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} 3+1`, testInfo), [...MIESTNOSTI_UKAZKY, satnik], ['zdravotechnika'])
  // Obývačka 2, Kuchyňa, Spálňa, Detská izba a ručný Šatník po 1 – žiadny výber ani návrh to nepovie
  await nastavVolbyModulu(povodna, 'zdravotechnika', (k, { noveId }): KonfigModulu => ({ ...k, dlazdice: { radiator: { zapnuta: true, vyskyty: [vec(noveId(), { m1: '2', m2: '1', m3: '1', m4: '1', m8: '1' })] } } }))
  const skript = `${ZAKLAD} byt ${testInfo.project.name}`

  await otvorZakazku(page, povodna)
  await otvorDynamicky(page, undefined, 'zdravotechnika')
  await otvorPanel(page)
  await prikaz(page, `ulož ako skript ${skript}`)
  const dialog = page.getByRole('dialog', { name: 'Uložiť zákazku ako skript' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText(obsahuje('Kusy 1 veci po miestnostiach dá skript v inej zákazke do miestností s rovnakým názvom alebo druhom – čo tam nebude, vynechá a povie to.'))
  await expect(dialog).not.toContainText('predvolené miesto s predvolenými riadkami')
  await page.screenshot({ path: `${SNIMKY}/e2e-a1-ulozenie-${testInfo.project.name}.png` })
  await dialog.locator('[data-rz="ulozit-skript"]').click()
  await expect(dialog).toHaveCount(0)

  // byt 2+1: bez Detskej izby a Šatníka, 3 miestnosti s oknom (kódy m1 – m6)
  const ciel = await zalozZakazkuSMiestnostami(
    nazovZakazky(`${ZAKLAD} 2+1`, testInfo),
    MIESTNOSTI_UKAZKY.filter((m) => m.nazov !== 'Detská izba'),
    ['zdravotechnika'],
  )
  await otvorZakazku(page, ciel)
  await otvorDynamicky(page, undefined, 'zdravotechnika')
  await otvorPanel(page)
  await prikaz(page, skript)
  await expect(res(page)).toContainText(obsahuje('Detská izba v tejto zákazke nie je – vynechané: Radiátor 1 ks.'))
  await expect(res(page)).toContainText(obsahuje('Šatník v tejto zákazke nie je – vynechané: Radiátor 1 ks.'))
  await cakajNaUlozenie(page)
  // Obývačka 2, Kuchyňa 1, Spálňa 1 – nie 6 kusov v prvej miestnosti; po doplnení k25 (globálna príprava E2E ako ostrá)
  // má každá miestnosť typ radiátora podľa výkonu – iný typ = ďalší výskyt (pásma výkonu)
  expect(await rozmiestnenie(ciel, 'zdravotechnika', 'radiator')).toEqual([
    { miestnosti: { m1: '2' }, inde: '0' },
    { miestnosti: { m2: '1' }, inde: '0' },
    { miestnosti: { m3: '1' }, inde: '0' },
  ])
  await page.screenshot({ path: `${SNIMKY}/e2e-a1-vysledok-${testInfo.project.name}.png` })
})

test('A3 – „pridaj 2 hodiny“ pripočíta, čip nejasnej práce nesie počet, „nastav … na 4 hodiny“ prepíše', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} A3`, testInfo), MIESTNOSTI_UKAZKY, [KOD_18])
  await nastavVolbyModulu(id, KOD_18, rezia([['murovanie', '4']]))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_18)
  await otvorPanel(page)

  await prikaz(page, 'pridaj 2 hodiny murárske práce')
  await expect(res(page)).toContainText(obsahuje('Murárske práce: 4 → 6 hod.'))
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_18)).kusy.murovanie).toBe('6')

  // „kontroly“ sedí na viac prác – čip zopakuje príkaz s počtom
  await prikaz(page, 'pridaj 2 hodiny kontroly')
  await expect(res(page)).toContainText('Ktorú prácu myslíte pri „2 hodiny kontroly“?')
  await page.screenshot({ path: `${SNIMKY}/e2e-a3-cipy-${testInfo.project.name}.png` })
  await res(page).getByRole('button', { name: /^Murárske práce/ }).click()
  await expect(res(page)).toContainText(obsahuje('Murárske práce: 6 → 8 hod.'))
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_18)).kusy.murovanie).toBe('8')

  await prikaz(page, 'nastav murárske práce na 4 hodiny')
  await expect(res(page)).toContainText(obsahuje('Murárske práce: 8 → 4 hod.'))
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_18)).kusy.murovanie).toBe('4')
})

test('B2 – „vypni kamenárstvo“ v otvorenom Kamenárstve ho vypne (Vrátiť), „odober kamenárstvo“ je veta bez čipov', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} B2`, testInfo), MIESTNOSTI_UKAZKY, ['kamenarstvo'])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'kamenarstvo')
  await otvorPanel(page)

  await prikaz(page, 'odober kamenárstvo')
  await expect(res(page)).toContainText('V konfigurátore nie je: Pracovná doska ani Kamenné parapety.')
  await expect(res(page).getByRole('button')).toHaveCount(0)

  await prikaz(page, 'vypni kamenárstvo')
  await expect(res(page)).toContainText('Vypnuté: Kamenárstvo.')
  await cakajNaUlozenie(page)
  expect(await zapnutyModul(id, 'kamenarstvo')).toBe(false)
  await page.screenshot({ path: `${SNIMKY}/e2e-b2-vypni-${testInfo.project.name}.png` })
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await cakajNaUlozenie(page)
  expect(await zapnutyModul(id, 'kamenarstvo')).toBe(true)
})

test('C4 – „v detskej izbe zmeň laminát na vinyl“ bez AI; „pridaj stavebné púzdro do kuchyne“ bez miestnosti s vetou', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} C4`, testInfo), MIESTNOSTI_UKAZKY, ['stavba-praca', 'podlaha'])
  // laminát v Spálni a Detskej izbe (m3, m4)
  await nastavVolbyModulu(id, 'podlaha', (k, { noveId }): KonfigModulu => ({
    ...k,
    dlazdice: { podlaha: { zapnuta: true, vyskyty: [{ id: noveId(), parametre: { vyrobok: 'laminat', rezerva: 'r5' }, miestnosti: ['m3', 'm4'], vlastne: null, kusy: null, rozmer: null, sucasti: {} }] } },
  }))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'podlaha')
  await otvorPanel(page)

  await prikaz(page, 'v detskej izbe zmeň laminát na vinyl')
  await expect(res(page)).toContainText('Detská izba:')
  await expect(res(page)).toContainText('→')
  await expect(panel(page)).not.toContainText('Tento príkaz neviem')
  await cakajNaUlozenie(page)
  const podlahy = (await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'podlaha')?.konfig?.dlazdice.podlaha?.vyskyty ?? []
  expect(podlahy.map((v) => [v.parametre.vyrobok, v.miestnosti])).toEqual([
    ['laminat', ['m3']],
    ['vinyl', ['m4']],
  ])
  await page.screenshot({ path: `${SNIMKY}/e2e-c4-slovosled-${testInfo.project.name}.png` })

  await otvorDynamicky(page)
  await otvorPanel(page)
  await prikaz(page, 'pridaj stavebné púzdro do kuchyne')
  await expect(res(page)).toContainText(obsahuje('Po miestnostiach sa neráta: Stavebné púzdro pre posuvné dvere – pridal som 1 ks.'))
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'stavba-praca')?.konfig?.dlazdice.puzdro?.zapnuta).toBe(true)
  await page.screenshot({ path: `${SNIMKY}/e2e-c4-puzdro-${testInfo.project.name}.png` })
})
