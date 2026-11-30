import type { Page, TestInfo } from '@playwright/test'
import { otvorStranku } from './priprava/hydratacia'
import { cakajNaUlozenie, nazovZakazky, nazovZakazkyVRame, nastrojeRamu, otvorZakazku, otvorZakazky, prihlasenyAko, upracZakazky, zalozZakazku } from './priprava/k4'
import { otvorSkladanie } from './priprava/k4-skladanie'
import { cisloZakazky, nastavAiAplikacie, upracSkripty, zalozSkript } from './priprava/k10-agent'
import { rozpocetZakazky } from './priprava/plan'
import { expect, test } from './priprava/test'

/**
 * Panel Agent (kolo k10, docs/AGENT.md §4, §6): tlačidlo „Agent“ v prvom riadku obsahu na každej obrazovke rámu
 * otvorí jeden panel s rovnakou stavbou (pole „Čo mám spraviť?“, výsledok so značkou bez AI / AI, skripty, časti
 * obrazovky, tichý riadok); počet iba v Skladaní. Príkaz sa vyhodnotí v poradí skript firmy → pravidlo bez AI → AI
 * (mock e2e/ai-mock.json); zmeny zákazky majú jedno „Vrátiť“. Čitateľ skripty nevidí, pole mu slúži na prechody
 * a hľadanie. Testy idú za sebou (vypínač AI pre celú aplikáciu je spoločný) a po sebe upracú zákazky a skripty.
 */

const ZAKLAD = 'K10 agent panel'
const SKRIPT = 'E2E agent panel'
const NB = '[\\s\\u00A0\\u202F]'
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB))
const SERVER = { timeout: 20_000 }
const mobil = (page: Page) => (page.viewportSize()?.width ?? 0) < 768

test.describe.configure({ mode: 'serial' })

const skript = (testInfo: Pick<TestInfo, 'project'>) => `${SKRIPT} svietidlá ${testInfo.project.name}`
const fraza = (testInfo: Pick<TestInfo, 'project'>) => `svetlá s vyššou prirážkou ${testInfo.project.name}`

test.beforeAll(async ({}, testInfo) => {
  await upracSkripty(SKRIPT)
  await zalozSkript({ nazov: skript(testInfo), frazy: [fraza(testInfo)], kroky: [{ druh: 'prirazka', modul: 'svietidla', prirazka: '0.31' }] })
})

test.afterAll(async () => {
  await nastavAiAplikacie(true)
  await upracZakazky(ZAKLAD)
  await upracSkripty(SKRIPT)
})

const tlacidlo = (page: Page) => nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first()
const panel = (page: Page) => page.getByRole('dialog', { name: 'Agent' })
const pole = (page: Page) => panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' })
const vysledok = (page: Page) => panel(page).locator('[data-rz="cmd-stav"]')

async function otvorPanel(page: Page): Promise<void> {
  await tlacidlo(page).click()
  await expect(panel(page)).toBeVisible()
  // pod 768 px focus na nadpis panela – klávesnica telefónu nezakryje Kontrolu súvislostí (kolo k23 a-C2)
  await expect((page.viewportSize()?.width ?? 1440) < 768 ? panel(page).getByRole('heading', { name: 'Agent' }) : pole(page)).toBeFocused()
}

async function prikaz(page: Page, text: string): Promise<void> {
  await pole(page).fill(text)
  await pole(page).press('Enter')
}


test('panel na každej obrazovke rámu: rovnaká stavba, počet iba v Skladaní, Esc vráti focus na tlačidlo', async ({ page }, testInfo) => {
  test.setTimeout(120_000) // deväť obrazoviek za sebou
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  const obrazovky = ['/zakazky', `/zakazky/${id}`, '/', '/vymery', '/modul/stavba-praca', '/modul/svietidla', '/ponuka', '/sprava/cennik', '/ucet']
  for (const url of obrazovky) {
    await otvorStranku(page, url)
    await expect(tlacidlo(page), url).toBeVisible()
    await expect(tlacidlo(page)).toHaveAttribute('aria-haspopup', 'dialog')
    // počet upozornení iba v Skladaní (konfigurátor ho prihlási), inde tlačidlo bez čísla; kolo k19 (B7): položky bez
    // ceny / bez množstva ukazuje spodná lišta, do čísla sa nerátajú – Svietidlá vzoru (iba bez ceny) číslo nemajú,
    // Stavba – práca áno (chýbajúca hydroizolácia)
    if (url === '/modul/stavba-praca') await expect(tlacidlo(page).getByRole('img')).toHaveAccessibleName(/upozorn/, SERVER)
    else await expect(tlacidlo(page).getByRole('img')).toHaveCount(0)
    await otvorPanel(page)
    await expect(panel(page).getByRole('heading', { name: 'Agent', level: 2 })).toBeVisible()
    await expect(panel(page).getByRole('button', { name: 'Spustiť' })).toBeVisible()
    await expect(panel(page).locator('[data-rz="agent-tichy"]')).toHaveText('Skripty a kontroly bežia bez AI. AI sa použije iba pri voľnom príkaze.')
    // pod prázdnym poľom príklady obrazovky (nič predoznačené), zástupný text podľa obrazovky
    await expect(panel(page).locator('[data-rz="agent-priklady"] button').first()).toBeVisible()
    await expect(pole(page)).toHaveAttribute('placeholder', /^Napríklad „/)
    if (mobil(page)) await expect(panel(page)).toHaveAttribute('aria-modal', 'true')
    else await expect(panel(page)).not.toHaveAttribute('aria-modal', 'true')
    await page.keyboard.press('Escape')
    await expect(panel(page)).toHaveCount(0)
    await expect(tlacidlo(page)).toBeFocused()
  }
  // Skladanie: časti obrazovky (návrhy cien, súvislosti, upozornenia) sú v tom istom paneli
  await otvorSkladanie(page, 'stavba-praca')
  await otvorPanel(page)
  await expect(panel(page).getByText(/^Návrhy cien pre položky bez ceny/)).toBeVisible(SERVER)
  await expect(panel(page).getByText(/^Upozornenia \(\d+\)$/)).toBeVisible()
  // Ponuka: texty pre klienta ako čipy (zhrnutie zmien až pri dvoch verziách)
  await otvorStranku(page, '/ponuka')
  await otvorPanel(page)
  const texty = panel(page).locator('[data-rz="agent-texty"]')
  await expect(texty.getByRole('button')).toHaveText(['Text ponuky', 'E-mail klientovi'])
  // príklady neopakujú texty pre klienta
  await expect(panel(page).locator('[data-rz="agent-priklady"]')).not.toContainText(/text ponuky|e-mail/i)
})

test('bez AI: skript menom aj frázou (jedno Vrátiť), zapnutie konfigurátorov a miestnosti z príkazu', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  await otvorPanel(page)
  // čip skriptu v časti Skripty; príklady pod poľom ho neopakujú (iba pravidlá obrazovky)
  await expect(panel(page).locator('[data-rz="agent-skripty"]').getByRole('button', { name: skript(testInfo) })).toBeVisible()
  await expect(panel(page).locator('[data-rz="agent-priklady"] button').first()).toBeVisible()
  await expect(panel(page).locator('[data-rz="agent-priklady"]')).not.toContainText(SKRIPT)

  // menom
  await prikaz(page, skript(testInfo))
  const res = vysledok(page).locator('[data-rz="cmd-res"]')
  await expect(res).toContainText(obsahuje('Prirážka Svietidlá: 50 % → 31 %'), SERVER)
  await expect(res).toContainText('bez AI')
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'svietidla')?.prirazka).toBe('0.31')
  await res.getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'svietidla')?.prirazka).toBe('0.5')

  // frázou
  await prikaz(page, fraza(testInfo))
  await expect(res).toContainText(obsahuje('Prirážka Svietidlá: 50 % → 31 %'), SERVER)
  await res.getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res).toContainText('Vrátené')

  // konfigurátory (viac naraz, bez diakritiky, začiatky slov) – jedna dávka
  await prikaz(page, 'vypni podlahy a kamenarstvo')
  await expect(res).toContainText('Vypnuté: Podlaha a Kamenárstvo.')
  await expect(res).toContainText('bez AI')
  await prikaz(page, 'zapni podlahy a kamenárstvo')
  await expect(res).toContainText('Zapnuté: Podlaha a Kamenárstvo.')
  await res.getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  const moduly = (await rozpocetZakazky(id)).moduly
  expect(moduly.find((m) => m.kod === 'podlaha')?.zapnuty).toBe(false)

  // miestnosti
  const pred = (await rozpocetZakazky(id)).miestnosti.length
  await prikaz(page, 'obývačka 4x5, kúpeľňa 2x2,5')
  await expect(res).toContainText('Pridané miestnosti:')
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).miestnosti.length).toBe(pred + 2)
  await res.getByRole('button', { name: 'Vrátiť' }).click()
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).miestnosti.length).toBe(pred)
})

test('bez AI mimo zákazky: nezmysel → pokojná veta s príkladmi, „otvor <číslo>“ a prechod „ponuka“', async ({ page }, testInfo) => {
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  const id = await zalozZakazku(nazov, { vzor: true })
  const cislo = await cisloZakazky(id)
  await otvorZakazky(page)
  await otvorPanel(page)
  await prikaz(page, 'qwerty zxcv')
  const neviem = vysledok(page).locator('[data-rz="agent-neviem"]')
  await expect(neviem).toContainText('Toto zatiaľ neviem.')
  await expect(neviem.getByRole('button')).toHaveCount(3)
  await prikaz(page, `otvor ${cislo}`)
  await expect(page).toHaveURL(/\/$/, SERVER)
  await expect(nazovZakazkyVRame(page)).toHaveText(nazov)
  await otvorPanel(page)
  await prikaz(page, 'ponuka')
  await expect(page).toHaveURL(/\/ponuka$/)
})

test('Skladanie: cieľ predaja bez AI; AI vypnutá v Správe – skripty a pravidlá fungujú, veta to povie', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await nastavAiAplikacie(false)
  await otvorZakazku(page, id)
  await otvorSkladanie(page, 'svietidla')
  await otvorPanel(page)
  // tá istá veta ako agent na ostatných obrazovkách (kolo k12, bezAiAgenta)
  await expect(panel(page).locator('[data-rz="agent-poznamka"]')).toHaveText('AI je v Správe vypnutá. Skripty firmy, pravidlá bez AI aj výpočty fungujú ďalej.', SERVER)
  await prikaz(page, 'zaokrúhli predaj na 1 000 €')
  const res = vysledok(page).locator('[data-rz="cmd-res"]')
  await expect(res).toContainText(obsahuje('983,61 € → 1 000,00 €'), SERVER)
  await expect(res).toContainText('bez AI')
  await res.getByRole('button', { name: 'Prijať' }).click()
  await expect(res).toContainText('Prijaté')
  await cakajNaUlozenie(page)
  // skript ide aj bez AI
  await prikaz(page, skript(testInfo))
  await expect(res).toContainText(obsahuje('→ 31 %'), SERVER)
  // voľný príkaz bez AI: pokojná veta a príklady
  await prikaz(page, 'navrhni niečo pekné do kúpeľne')
  const neviem = vysledok(page).locator('[data-rz="agent-neviem"]')
  await expect(neviem).toContainText('Toto zatiaľ neviem.')
  await expect(neviem).toContainText('AI je v Správe vypnutá. Skripty firmy, pravidlá bez AI aj výpočty fungujú ďalej.')
  await nastavAiAplikacie(true)
  await cakajNaUlozenie(page)
})

test('návrh AI v Skladaní (mock) → Prijať → „Uložiť ako skript – nabudúce bez AI“ → ten istý príkaz druhýkrát bez AI', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  await otvorSkladanie(page, 'svietidla')
  await otvorPanel(page)
  const text = `daj svietidlám obvyklú prirážku ${testInfo.project.name}`
  await prikaz(page, text)
  const res = vysledok(page).locator('[data-rz="cmd-res"]')
  await expect(res).toContainText(obsahuje('50,0 % → 28,00 %'), SERVER)
  await expect(res.getByText('AI', { exact: true })).toBeVisible()
  await res.getByRole('button', { name: 'Prijať' }).click()
  const ulozit = panel(page).locator('[data-rz="ulozit-ako-skript"]')
  await expect(ulozit.getByLabel('Názov skriptu')).toHaveValue(`Daj svietidlám obvyklú prirážku ${testInfo.project.name}`)
  await ulozit.getByLabel('Názov skriptu').fill(`${SKRIPT} obvyklá ${testInfo.project.name}`)
  await ulozit.getByRole('button', { name: 'Uložiť ako skript – nabudúce bez AI' }).click()
  await expect(panel(page).locator('[data-rz="ulozene-ako-skript"]')).toContainText('spustí skript bez AI', SERVER)
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'svietidla')?.prirazka).toBe('0.28')
  await res.getByRole('button', { name: 'Vrátiť' }).click()
  await cakajNaUlozenie(page)
  expect((await rozpocetZakazky(id)).moduly.find((m) => m.kod === 'svietidla')?.prirazka).toBe('0.5')
  // ten istý príkaz – teraz skript firmy, bez AI
  await prikaz(page, text)
  await expect(res).toContainText(obsahuje('Prirážka Svietidlá: 50 % → 28 %'), SERVER)
  await expect(res).toContainText('bez AI')
  await cakajNaUlozenie(page)
})

test('príklady pod poľom vždy niečo spravia: na detaile zákazky „ponuka“ zákazku otvorí a prejde na Ponuku', async ({ page }, testInfo) => {
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  const id = await zalozZakazku(nazov, { vzor: true })
  await otvorStranku(page, `/zakazky/${id}`)
  await otvorPanel(page)
  const priklady = panel(page).locator('[data-rz="agent-priklady"] button')
  await expect(priklady).toHaveText(['ponuka', 'výmery', 'zákazky'])
  await priklady.getByText('ponuka', { exact: true }).click()
  await expect(page).toHaveURL(/\/ponuka$/, SERVER)
  await expect(nazovZakazkyVRame(page)).toHaveText(nazov)
})

test.describe('viac než šesť skriptov', () => {
  const sedem = (testInfo: Pick<TestInfo, 'project'>) => Array.from({ length: 7 }, (_, i) => `${SKRIPT} sedem ${i + 1} ${testInfo.project.name}`)
  test.beforeAll(async ({}, testInfo) => {
    for (const nazov of sedem(testInfo)) await zalozSkript({ nazov, kroky: [{ druh: 'prirazka', modul: 'svietidla', prirazka: '0.3' }] })
  })
  test.afterAll(async () => {
    await upracSkripty(`${SKRIPT} sedem`)
  })

  test('Rozpočtár: „Ďalšie skripty (n)“ ich rozbalí priamo v paneli (focus na prvý nový), bez odkazu do Správy; Nová zákazka ukáže všetky', async ({ page }, testInfo) => {
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
    await otvorZakazku(page, id)
    await otvorPanel(page)
    const cast = panel(page).locator('[data-rz="agent-skripty"]')
    const cipy = cast.locator('[data-skript]')
    await expect(cipy).toHaveCount(6, SERVER)
    await expect(cast.getByRole('link', { name: 'Spravovať skripty' })).toHaveCount(0)
    const dalsie = cast.getByRole('button', { name: /^Ďalšie skripty \(\d+\)$/ })
    const n = Number(/\((\d+)\)/.exec((await dalsie.textContent()) ?? '')?.[1])
    expect(n).toBeGreaterThanOrEqual(2)
    await dalsie.click()
    await expect(cipy).toHaveCount(6 + n)
    await expect(dalsie).toHaveCount(0)
    await expect(cipy.nth(6)).toBeFocused()
    for (const nazov of sedem(testInfo)) await expect(cast.getByRole('button', { name: nazov })).toBeVisible()
    // siedmy skript spustí ako každý iný
    await cast.getByRole('button', { name: sedem(testInfo)[6] as string }).click()
    await expect(vysledok(page).locator('[data-rz="cmd-res"]')).toContainText(obsahuje('Prirážka Svietidlá: 50 % → 30 %'), SERVER)
    await vysledok(page).locator('[data-rz="cmd-res"]').getByRole('button', { name: 'Vrátiť' }).click()
    await cakajNaUlozenie(page)
    // Nová zákazka – „Začať skriptom“ bez stropu
    await page.keyboard.press('Escape')
    await otvorZakazky(page)
    await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
    const riadok = page.getByRole('dialog', { name: 'Nová zákazka' }).locator('[data-rz="zacat-skriptom"]')
    await expect(riadok.getByRole('button')).toHaveCount(6 + n)
    for (const nazov of sedem(testInfo)) await expect(riadok.getByRole('button', { name: nazov })).toBeVisible()
  })

  test.describe('Admin', () => {
    test.use(prihlasenyAko('admin'))

    test('vidí „Ďalšie skripty (n)“ aj odkaz „Spravovať skripty“ do Správy → Agent', async ({ page }, testInfo) => {
      const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
      await otvorZakazku(page, id)
      await otvorPanel(page)
      const cast = panel(page).locator('[data-rz="agent-skripty"]')
      await expect(cast.locator('[data-skript]')).toHaveCount(6, SERVER)
      await expect(cast.getByRole('button', { name: /^Ďalšie skripty \(\d+\)$/ })).toBeVisible()
      await expect(cast.getByRole('link', { name: 'Spravovať skripty' })).toHaveAttribute('href', '/sprava/agent')
    })
  })
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('príklady pod poľom bez zmien dát: na Zákazkach iba „otvor …“, na detaile zákazky „výmery“ ju otvorí', async ({ page }, testInfo) => {
    const nazov = nazovZakazky(ZAKLAD, testInfo)
    const id = await zalozZakazku(nazov, { vzor: true })
    await otvorZakazky(page)
    await otvorPanel(page)
    const priklady = panel(page).locator('[data-rz="agent-priklady"] button')
    await expect(priklady).toHaveText([/^otvor \S+$/], SERVER)
    await page.keyboard.press('Escape')
    await otvorStranku(page, `/zakazky/${id}`)
    await otvorPanel(page)
    await expect(priklady).toHaveText(['ponuka', 'výmery', 'zákazky'])
    await priklady.getByText('výmery', { exact: true }).click()
    await expect(page).toHaveURL(/\/vymery$/, SERVER)
    await expect(nazovZakazkyVRame(page)).toHaveText(nazov)
  })

  test('nevidí skripty; pole funguje pre prechody a hľadanie, zmenu povie pokojnou vetou', async ({ page }, testInfo) => {
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
    await otvorZakazku(page, id)
    await otvorPanel(page)
    await expect(panel(page).locator('[data-rz="agent-skripty"]')).toHaveCount(0)
    await expect(panel(page).locator('[data-rz="agent-poznamka"]')).toContainText('len na čítanie')
    await prikaz(page, 'vypni podlahy')
    await expect(vysledok(page)).toContainText('Zákazku nemením – máte prístup len na čítanie.')
    await prikaz(page, skript(testInfo))
    await expect(vysledok(page).locator('[data-rz="agent-neviem"], [data-rz="cmd-res"]')).toBeVisible()
    await expect(vysledok(page)).not.toContainText('Prirážka')
    await prikaz(page, 'ponuka')
    await expect(page).toHaveURL(/\/ponuka$/)
  })
})
