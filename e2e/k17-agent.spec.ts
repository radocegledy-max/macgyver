import type { Page, TestInfo } from '@playwright/test'
import { cakajNaUlozenie, krokVPase, nastrojeRamu, nazovZakazky, otvorZakazku, upracZakazky } from './priprava/k4'
import { ponuka } from './priprava/k4-ponuka'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './priprava/k7'
import { otvorDynamicky } from './priprava/k7-skladanie'
import { upracSkripty } from './priprava/k10-agent'
import { KOD_07, KOD_09, KOD_18, rezia, reziaPodlaZakazky, stavModulu } from './priprava/k17-agent'
import { expect, test } from './priprava/test'

/**
 * Agent, skripty a súvislosti pri konfigurátoroch 06 – 18 (kolo k17 / B-ag, docs/KOLO-K17.md U18 – U20, U27): pravidlá
 * bez AI z tvaru definície – „pridaj réžiu podľa zákazky“ (štart „Podľa zákazky“, jedno Vrátiť), „doplň réžiu“
 * (doplnenie), hodiny za názvom („… 3 hodiny“), „kúpeľňa so sprchou“ (fráza štartu), „pridaj radiátor“ v 09 (otvorený
 * konfigurátor nesúperí so svojimi dlaždicami); súvislosti zákazky – doplnenie pásom na obrazovke réžie (panel Agent
 * ho vedľa neho neopakuje, fáza C), „Odobrať“ v paneli a v Kontrole pred odoslaním (neblokujú); „Uložiť zákazku ako skript“ s réžiou podľa zákazky → v zákazke bez okien sa prispôsobí.
 * Obrazovku 06 – 18 stavia iný balík – testy sa opierajú o panel Agent a stav uloženej zákazky. Desk 1 440 a mobil 390
 * pri pravidle; testy po sebe upracú.
 */

const ZAKLAD = 'K17 agent'
const SERVER = { timeout: 20_000 }
const SNIMKY = 'podklady/k17/ba/snimky'

test.describe.configure({ mode: 'serial' })

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 (a mobil 390 pri pravidle)')
})

test.afterAll(async () => {
  await upracSkripty(ZAKLAD)
  await upracZakazky(ZAKLAD)
})

const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok nezávisí od šírky okna – desk 1 440')

const panel = (page: Page) => page.getByRole('dialog', { name: 'Agent' })
const pole = (page: Page) => panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' })
const res = (page: Page) => panel(page).locator('[data-rz="cmd-stav"] [data-rz="cmd-res"]')
const suvislosti = (page: Page) => panel(page).locator('[data-rz="suvislost-prepojenia"]')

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

/** Zákazka so 7 miestnosťami ukážky, Oknami (štart „Všetky okná bytu“) a réžiou. */
async function zakazkaSOknami(testInfo: TestInfo, nazov = ZAKLAD): Promise<string> {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(nazov, testInfo), MIESTNOSTI_UKAZKY, [KOD_07, KOD_18])
  await nastavVolbyModulu(id, KOD_07, 'vsetky')
  return id
}

test('pravidlo bez AI: „pridaj réžiu podľa zákazky“ → Vrátiť; „doplň réžiu“; „… 3 hodiny“', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const id = await zakazkaSOknami(testInfo)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_18)
  await otvorPanel(page)

  await prikaz(page, 'pridaj réžiu podľa zákazky')
  await expect(res(page)).toContainText(/Pridané: .*Osádzanie okien \(2\s*hod\)/)
  await expect(res(page)).toContainText(/Podľa zákazky: .*okná/)
  await expect(res(page)).toContainText('bez AI')
  await cakajNaUlozenie(page)
  let s = await stavModulu(id, KOD_18)
  expect(s.dlazdice).toContain('okna')
  expect(s.dlazdice).toContain('odovzdanie')
  await page.screenshot({ path: `${SNIMKY}/01-rezia-podla-zakazky-${testInfo.project.name}.png` })

  // jedno Vrátiť vráti celý štart
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_18)).dlazdice).toEqual([])

  // hodiny za názvom: vypnutá činnosť sa pridá s 3 hod
  await prikaz(page, 'pridaj dohľad pri osádzaní okien 3 hodiny')
  await expect(res(page)).toContainText(/Pridaná práca: Osádzanie okien \(Okná a dvere\) · 3\s*hod\./)
  await cakajNaUlozenie(page)
  s = await stavModulu(id, KOD_18)
  expect(s.kusy).toEqual({ okna: '3' })

  // „doplň réžiu“ v réžii, ktorá už niečo má = doplnenie (Osádzanie okien ostane s 3 hod)
  await prikaz(page, 'doplň réžiu')
  await expect(res(page)).toContainText(/Pridané: .*Odovzdanie stavby/)
  await cakajNaUlozenie(page)
  s = await stavModulu(id, KOD_18)
  expect(s.kusy.okna).toBe('3')
  expect(s.dlazdice).toContain('odovzdanie')
  // znova: nič na doplnenie
  await prikaz(page, 'doplň réžiu')
  await expect(res(page)).toContainText('Už je tu všetko, čo sa k zákazke hodí.')
  await page.screenshot({ path: `${SNIMKY}/02-dopln-reziu-${testInfo.project.name}.png` })
})

test('súvislosti zákazky: doplnenie pásom na obrazovke (v paneli nie dvakrát), „Odobrať“ v paneli, nález v Kontrole pred odoslaním (neblokuje)', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(150_000)
  const id = await zakazkaSOknami(testInfo)
  // réžia iba s odovzdaním – okná v zákazke sú, osádzanie okien chýba
  await nastavVolbyModulu(id, KOD_18, rezia([['odovzdanie', '1']]))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_18)
  await otvorPanel(page)
  // doplnenie ukazuje pás obrazovky réžie – panel vedľa neho to isté neopakuje (fáza C, šev B-obr × B-ag)
  const pas = page.locator('[data-rz="pas-doplnenia"]')
  await expect(pas.locator('[data-rz="veta-doplnenia"]')).toContainText('Osádzanie okien (okná)')
  await expect(suvislosti(page).filter({ hasText: 'Podľa zákazky ešte chýba' })).toHaveCount(0)
  await page.screenshot({ path: `${SNIMKY}/03-suvislost-doplnit-${testInfo.project.name}.png` })
  await pas.getByRole('button', { name: /^Pridať/ }).click()
  await expect(pas).toHaveCount(0)
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_18)).dlazdice).toContain('okna')

  // Okná vypnuté: osádzanie okien sa zákazky netýka – „Odobrať“ (jedno Vrátiť)
  await nastavVolbyModulu(id, KOD_07, (k) => ({ ...k, dlazdice: {} }))
  await page.reload()
  await otvorPanel(page)
  const bez = suvislosti(page).filter({ hasText: 'Osádzanie okien' })
  await expect(bez).toContainText('Pri „Osádzanie okien“ v zákazke chýba, čoho sa to týka: okná.')
  await page.screenshot({ path: `${SNIMKY}/04-suvislost-odobrat-${testInfo.project.name}.png` })

  // Kontrola pred odoslaním: ten istý nález so skokom do réžie; ponuka sa dá ďalej pripraviť
  await page.keyboard.press('Escape')
  await krokVPase(page, 4).click()
  await expect(page).toHaveURL(/\/ponuka$/)
  const nalez = ponuka(page).kontrola.locator('[data-nalez="zakazka:okna:bezObsahu"]')
  await expect(nalez).toContainText('Pri „Osádzanie okien“ v zákazke chýba, čoho sa to týka: okná.')
  await page.screenshot({ path: `${SNIMKY}/05-kontrola-pred-odoslanim-${testInfo.project.name}.png` })
  await nalez.getByRole('link').click()
  await expect(page).toHaveURL(new RegExp(`/modul/${KOD_18}$`), SERVER)
  await otvorPanel(page)
  await suvislosti(page).filter({ hasText: 'Osádzanie okien' }).getByRole('button', { name: 'Odobrať' }).click()
  await expect(res(page)).toContainText('Odobraté: Osádzanie okien.')
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_18)).dlazdice).not.toContain('okna')
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_18)).dlazdice).toContain('okna')
})

test('09: „kúpeľňa so sprchou“ = štart, „pridaj radiátor“ = práca (otvorený konfigurátor nesúperí)', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(120_000)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} 09`, testInfo), MIESTNOSTI_UKAZKY, [KOD_09])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_09)
  await otvorPanel(page)
  await prikaz(page, 'kúpeľňa so sprchou')
  await expect(res(page)).toContainText('Pridané:')
  await expect(res(page)).toContainText('bez AI')
  await cakajNaUlozenie(page)
  const po = await stavModulu(id, KOD_09)
  expect(po.dlazdice.length).toBeGreaterThan(0)
  await prikaz(page, 'pridaj radiátor do kúpeľne')
  await expect(res(page)).toContainText(/Pridané: Rebríkový radiátor – Kúpeľňa/)
  await expect(res(page)).not.toContainText('alebo konfigurátor')
  await cakajNaUlozenie(page)
  expect((await stavModulu(id, KOD_09)).dlazdice).toContain('radiator')
  await page.screenshot({ path: `${SNIMKY}/06-09-radiator-${testInfo.project.name}.png` })
})

test('Uložiť zákazku ako skript s réžiou podľa zákazky → v zákazke bez okien sa prispôsobí', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(150_000)
  const zdroj = await zakazkaSOknami(testInfo)
  await nastavVolbyModulu(zdroj, KOD_18, reziaPodlaZakazky)
  const s = await stavModulu(zdroj, KOD_18)
  expect(s.dlazdice).toContain('okna')
  const nazovSkriptu = `${ZAKLAD} skript ${Date.now().toString(36)}`
  await otvorZakazku(page, zdroj)
  await otvorPanel(page)
  await prikaz(page, `ulož ako skript ${nazovSkriptu}`)
  const d = page.getByRole('dialog', { name: 'Uložiť zákazku ako skript' })
  await expect(d).toBeVisible(SERVER)
  await expect(d.locator('[data-rz="kroky-skriptu"] [data-rz="krok-skriptu"]').filter({ hasText: 'Rýchly štart „Podľa zákazky“' })).toHaveCount(1)
  await page.screenshot({ path: `${SNIMKY}/07-skript-podla-zakazky-${testInfo.project.name}.png` })
  // skript iba s réžiou: zapnutie konfigurátorov a Okná sa vyhodia (cieľová zákazka okná nemá)
  await d.getByRole('button', { name: /^Vyhodiť krok: Zapnúť konfigurátor/ }).click()
  await d.getByRole('button', { name: /^Vyhodiť krok: .* v konfigurátore Okná$/ }).click()
  await d.getByRole('button', { name: 'Uložiť skript' }).click()
  await expect(d).toHaveCount(0, SERVER)

  // zákazka bez okien (iba réžia): réžia sa prispôsobí jej obsahu – bez osádzania okien
  const ciel = await zalozZakazkuSMiestnostami(nazovZakazky(`${ZAKLAD} bez okien`, testInfo), MIESTNOSTI_UKAZKY, [KOD_18])
  await page.keyboard.press('Escape')
  await otvorZakazku(page, ciel)
  await otvorPanel(page)
  await prikaz(page, nazovSkriptu)
  await expect(res(page)).toContainText(/Zvolen/, SERVER)
  await cakajNaUlozenie(page)
  const po = await stavModulu(ciel, KOD_18)
  expect(po.dlazdice).toContain('odovzdanie')
  expect(po.dlazdice).not.toContain('okna')
})
