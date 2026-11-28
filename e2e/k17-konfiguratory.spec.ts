import type { Locator, Page } from '@playwright/test'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, prihlasenyAko, upracZakazky, vratitZmenu } from './priprava/k4'
import { riadokKonfiguratora } from './priprava/k4-nastavenia'
import { otvorSpravu, overBezPretecenia, sledujChyby } from './priprava/k4-sprava'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami, type MiestnostE2e } from './priprava/k7'
import { bezPretecenia } from './priprava/k7-miestnosti'
import { hlavickaDlazdice, lista, otvorDynamicky } from './priprava/k7-skladanie'
import { riadkyModulu, rychlyStart02 } from './priprava/k13-skladanie'
import { stavModulu } from './priprava/k17-agent'
import { expect, test } from './priprava/test'

/**
 * Celá aplikácia s 13 novými dynamickými konfigurátormi 06 – 18 (kolo k17, fáza C – docs/KOLO-K17.md): pre každý
 * konfigurátor rýchly štart so sumou zo zlatej sady na cent (lišta aj engine nad uloženou zákazkou), Vrátiť, jedna
 * úprava voľby (ťuk na dlaždicu – lišta = engine), jedna fráza agenta bez AI (z návrhov skupín) a v Správe →
 * Konfigurátory jeho Dlaždice a voľby; prepojenia 04 → 10 (pás za krok), 01 → 09 (02 aj 09 zosúladené v jednej
 * dávke – jedno Vrátiť vráti oba). Zákazky so 7 miestnosťami vzoru a značkami šablón firmy (Chodba `chodba`, WC `wc`,
 * Spálňa `spalna`) zakladá test priamo v databáze a po sebe ich uprace. Desk 1 440, lap 1 024, mobil 390 (agent
 * a Správa iba desk 1 440 – tok nezávisí od šírky).
 */

const ZAKLAD = 'K17 konfiguratory'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, `${NB}+`)
const obsahuje = (text: string) => new RegExp(vyraz(text))
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok nezávisí od šírky okna – desk 1 440')

/** 7 miestností vzoru so značkami šablón firmy (nová zákazka zo šablón – docs/KOLO-K17.md K3). */
const SABLONY: readonly MiestnostE2e[] = MIESTNOSTI_UKAZKY.map((m) =>
  m.nazov === 'Chodba' ? { ...m, znacky: [...m.znacky, 'chodba'] } : m.nazov === 'Spálňa' ? { ...m, znacky: [...m.znacky, 'spalna'] } : m,
)

/** Suma enginu („1234.5“) ako v lište („1 234,50 €“). */
function sumaEura(predaj: string): RegExp {
  const [cele, des = '00'] = Number(predaj).toFixed(2).split('.')
  return obsahuje(`${cele!.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${des} €`)
}

type Pripad = {
  /** číslo a názov konfigurátora (nadpis v Správe „06 Kamenárstvo“) */
  cislo: string
  kod: string
  nazov: string
  /** zdrojové konfigurátory s rýchlym štartom pred testom (`nastavVolbyModulu`) */
  zdroje?: readonly (readonly [string, string])[]
  /** rýchly štart a jeho výsledok zo zlatej sady (počet položiek, suma na cent) */
  start: string
  pocet: string
  suma: string
  /** úprava voľby: ťuk na hlavičku dlaždice (zapne ju) na kroku `krok` */
  uprava: { krok?: number; dlazdica: string }
  /** fráza agenta bez AI (z návrhov skupín) a dlaždica, ktorá je po nej zapnutá */
  fraza: string
  poFraze: string
}

const Z_01_03_04 = [
  ['stavba-praca', 'kompletna'],
  ['zdravotechnika', 'kompletna'],
  ['elektroinstalacia', 'kompletna'],
] as const

/** Zlaté sady: docs/KONFIGURATOR-*.md, `lib/kalkulacia/konfigurator/<modul>.test.ts` (stav A pri prvom štarte). */
const PRIPADY: readonly Pripad[] = [
  { cislo: '06', kod: 'kamenarstvo', nazov: 'Kamenárstvo', start: 'pracovna', pocet: '3 položky', suma: '1 404,70 €', uprava: { dlazdica: 'parapet' }, fraza: 'pridaj kamenné parapety', poFraze: 'parapet' },
  { cislo: '07', kod: 'okna', nazov: 'Okná', start: 'vsetky', pocet: '3 položky', suma: '3 233,28 €', uprava: { dlazdica: 'okno' }, fraza: 'vymeň všetky okná', poFraze: 'okno' },
  { cislo: '08', kod: 'kovovyroba', nazov: 'Kovovýroba', start: 'haciky', pocet: '1 položka', suma: '45,54 €', uprava: { dlazdica: 'zrkadlo' }, fraza: 'pridaj vešiak do kúpeľne', poFraze: 'haciky' },
  {
    cislo: '09',
    kod: 'baterie-sanita-obklad-dlazba-radiatory',
    nazov: 'Batérie / sanita / obklad / dlažba / radiátory',
    zdroje: [['stavba-praca', 'kupelna']],
    start: 'sprcha',
    pocet: '23 položiek',
    suma: '3 561,03 €',
    uprava: { krok: 3, dlazdica: 'umyvadlo' },
    fraza: 'kúpeľňa so sprchou',
    poFraze: 'sprcha',
  },
  { cislo: '10', kod: 'svietidla', nazov: 'Svietidlá', zdroje: [['elektroinstalacia', 'kompletna']], start: 'elektro', pocet: '3 položky', suma: '526,21 €', uprava: { krok: 2, dlazdica: 'ledpas' }, fraza: 'svetlo do každej miestnosti', poFraze: 'svietidlo' },
  { cislo: '11', kod: 'dvere', nazov: 'Dvere', start: 'byt', pocet: '9 položiek', suma: '2 618,78 €', uprava: { dlazdica: 'vstupneDvere' }, fraza: 'dvere v celom byte', poFraze: 'otocne' },
  { cislo: '12', kod: 'drez-bateria-a-vybavenie-kuchyne', nazov: 'Drez, batéria a vybavenie kuchyne', start: 'vsetko', pocet: '3 položky', suma: '553,55 €', uprava: { dlazdica: 'bateria' }, fraza: 'drez s batériou', poFraze: 'drez' },
  { cislo: '13', kod: 'vstavany-nabytok', nazov: 'Vstavaný nábytok', start: 'linka', pocet: '3 položky', suma: '3 672,00 €', uprava: { krok: 2, dlazdica: 'satnik' }, fraza: 'pridaj kuchynskú linku 3,6 m', poFraze: 'linka' },
  { cislo: '14', kod: 'elektrospotrebice', nazov: 'Elektrospotrebiče', start: 'kuchyna', pocet: '6 položiek', suma: '2 176,92 €', uprava: { dlazdica: 'umyvacka' }, fraza: 'všetky spotrebiče do kuchyne', poFraze: 'umyvacka' },
  { cislo: '15', kod: 'calunenie', nazov: 'Čalúnenie', start: 'postel', pocet: '2 položky', suma: '500,00 €', uprava: { dlazdica: 'panel' }, fraza: 'pridaj posteľ do spálne', poFraze: 'postel' },
  { cislo: '16', kod: 'mobiliar', nazov: 'Mobiliár', start: 'obyvacka', pocet: '4 položky', suma: '0,00 €', uprava: { dlazdica: 'stol' }, fraza: 'pridaj gauč do obývačky', poFraze: 'sedacka' },
  { cislo: '17', kod: 'klimatizacie', nazov: 'Klimatizácie', start: 'obyvackaSpalna', pocet: '22 položiek', suma: '2 254,35 €', uprava: { dlazdica: 'kazeta' }, fraza: 'pridaj klimatizáciu do obývačky', poFraze: 'klima' },
  { cislo: '18', kod: 'rezijne-naklady', nazov: 'Režijné náklady', zdroje: Z_01_03_04, start: 'zakazka', pocet: '14 položiek', suma: '1 155,00 €', uprava: { krok: 4, dlazdica: 'zameranie' }, fraza: 'pridaj dohľad pri osádzaní okien 3 hodiny', poFraze: 'okna' },
]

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

/** Zákazka so 7 miestnosťami šablón, zapnutými `kody` a štartmi zdrojov. */
async function zakazka(nazov: string, kody: readonly string[], zdroje: readonly (readonly [string, string])[] = []): Promise<string> {
  const id = await zalozZakazkuSMiestnostami(nazov, SABLONY, [...new Set([...zdroje.map(([k]) => k), ...kody])])
  for (const [kod, start] of zdroje) await nastavVolbyModulu(id, kod, start)
  return id
}

async function stav(page: Page, pocet: string, suma: string | RegExp): Promise<void> {
  const s = lista(page).stav
  await expect(s).toContainText(obsahuje(pocet))
  await expect(s).toContainText(typeof suma === 'string' ? obsahuje(suma) : suma)
}

async function vratOznam(page: Page): Promise<void> {
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
}

const panel = (page: Page) => page.getByRole('dialog', { name: 'Agent' })
const pole = (page: Page) => panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' })
const res = (page: Page): Locator => panel(page).locator('[data-rz="cmd-stav"] [data-rz="cmd-res"]')

async function prikaz(page: Page, text: string): Promise<void> {
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  await expect(pole(page)).toBeFocused()
  await pole(page).fill(text)
  await pole(page).press('Enter')
}

for (const p of PRIPADY) {
  test(`${p.cislo} ${p.nazov}: štart „${p.start}“ ${p.suma} → Vrátiť → ťuk na „${p.uprava.dlazdica}“ → agent „${p.fraza}“`, async ({ page }, testInfo) => {
    test.setTimeout(150_000)
    const id = await zakazka(nazovZakazky(`${ZAKLAD} ${p.cislo}`, testInfo), [p.kod], p.zdroje)
    await otvorZakazku(page, id)
    await otvorDynamicky(page, undefined, p.kod)

    // rýchly štart = zlatá sada na cent (lišta aj engine nad uloženou zákazkou)
    const start = page.locator(`[data-rz="rychly-start"][data-start="${p.start}"]`)
    await expect(start).toBeVisible()
    await start.click()
    await cakajNaUlozenie(page)
    await stav(page, p.pocet, p.suma)
    expect(sumaEura((await stavModulu(id, p.kod)).predaj).test(p.suma)).toBe(true)
    await bezPretecenia(page)

    // Vrátiť = späť prázdny modul so štartmi
    await vratOznam(page)
    await stav(page, '0 položiek', '0,00 €')
    expect((await stavModulu(id, p.kod)).dlazdice).toEqual([])
    await expect(start).toBeVisible()

    // jedna úprava voľby: ťuk na dlaždicu – lišta ukazuje to isté, čo engine nad uloženou zákazkou
    if (p.uprava.krok) await otvorDynamicky(page, p.uprava.krok, p.kod)
    await hlavickaDlazdice(page, p.uprava.dlazdica).click()
    await cakajNaUlozenie(page)
    const po = await stavModulu(id, p.kod)
    expect(po.dlazdice).toContain(p.uprava.dlazdica)
    await expect(lista(page).stav).toContainText(sumaEura(po.predaj))
    await bezPretecenia(page)
    // ťuk na dlaždicu nemá oznam – „Vrátiť zmenu“ v prvom riadku obsahu (ten istý krok histórie)
    await vratitZmenu(page).click()
    await cakajNaUlozenie(page)
    expect((await stavModulu(id, p.kod)).dlazdice).toEqual([])

    // fráza agenta bez AI (desk 1 440 – tok nezávisí od šírky)
    if (testInfo.project.name !== 'desk-1440') return
    await prikaz(page, p.fraza)
    await expect(res(page)).toContainText('bez AI')
    await cakajNaUlozenie(page)
    expect((await stavModulu(id, p.kod)).dlazdice).toContain(p.poFraze)
    await res(page).getByRole('button', { name: 'Vrátiť' }).click()
    await expect(res(page)).toContainText('Vrátené')
    await cakajNaUlozenie(page)
    expect((await stavModulu(id, p.kod)).dlazdice).not.toContain(p.poFraze)
  })
}

test('prepojenie 04 → 10: pás so svetlami zo Elektroinštalácie, „… do tých istých miestností“ → Vrátiť', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zakazka(nazovZakazky(`${ZAKLAD} 04-10`, testInfo), ['svietidla'], [['elektroinstalacia', 'kompletna']])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, 'svietidla')
  const pas = page.locator('[data-rz="pas-prepojenia"]')
  await expect(pas.locator('[data-rz="veta-prepojenia"]')).toContainText(obsahuje('(16 svetiel).'))
  await pas.locator('[data-rz="pridat-prepojenie"]').click()
  await cakajNaUlozenie(page)
  await expect(pas).toHaveCount(0)
  const s = await stavModulu(id, 'svietidla')
  expect(s.dlazdice).toEqual(['svietidlo'])
  await expect(lista(page).stav).toContainText(sumaEura(s.predaj))
  await bezPretecenia(page)
  await vratOznam(page)
  expect((await stavModulu(id, 'svietidla')).dlazdice).toEqual([])
  await expect(pas).toHaveCount(1)
})

test('prepojenie 01 → 09: vypnutá dlažba v 01 zosúladí 02 aj 09 v jednej dávke, jedno Vrátiť vráti oba', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const KOD_09 = 'baterie-sanita-obklad-dlazba-radiatory'
  const id = await zakazka(nazovZakazky(`${ZAKLAD} 01-09`, testInfo), ['stavba-material', KOD_09], [['stavba-praca', 'kupelna']])
  await rychlyStart02(id, 'vsetko')
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_09)
  await page.locator('[data-rz="rychly-start"][data-start="sprcha"]').click()
  await cakajNaUlozenie(page)
  await stav(page, '23 položiek', '3 561,03 €')
  const pred02 = await riadkyModulu(id, 'stavba-material')
  expect(pred02.length).toBeGreaterThan(0)

  // 01: vypnúť dlažbu → 02 bez materiálu k dlažbe a 09 bez karty dlažby na tie plochy (jedna dávka – strážca ju prijal)
  await otvorDynamicky(page, 4, 'stavba-praca')
  await hlavickaDlazdice(page, 'dlazba').click()
  await cakajNaUlozenie(page)
  const po09 = await stavModulu(id, KOD_09)
  expect(po09.predaj).toBe('3324.01')
  const po02 = await riadkyModulu(id, 'stavba-material')
  expect(po02).not.toEqual(pred02)

  // jedno Vrátiť vráti 01, 02 aj 09
  await vratitZmenu(page).click()
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_09)).predaj).toBe('3561.03')
  expect(await riadkyModulu(id, 'stavba-material')).toEqual(pred02)
  await page.reload()
  await otvorDynamicky(page, undefined, KOD_09)
  await stav(page, '23 položiek', '3 561,03 €')
})

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('Správa → Konfigurátory: každý z 13 nových otvorí Dlaždice a voľby so svojimi krokmi a štartmi', async ({ page }) => {
    iba1440()
    test.setTimeout(240_000)
    const ch = sledujChyby(page)
    for (const p of PRIPADY) {
      await otvorSpravu(page, 'konfiguratory')
      await riadokKonfiguratora(page, p.kod).getByRole('link').click()
      await expect(page.getByRole('heading', { level: 1, name: `${p.cislo} ${p.nazov}` })).toBeVisible()
      await page.getByRole('tab', { name: 'Dlaždice a voľby', exact: true }).click()
      const editor = page.locator('[data-rz="dlazdice-a-volby"]')
      await expect(editor, p.kod).toBeVisible()
      await expect(editor.locator(`[data-start]`).first(), p.kod).toBeVisible()
      await expect(page.locator('[data-rz="bez-definicie"]')).toHaveCount(0)
      await overBezPretecenia(page)
    }
    expect(ch).toEqual([])
  })
})
