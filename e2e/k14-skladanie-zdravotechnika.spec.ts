import type { Page } from '@playwright/test'
import { pridajKusy, type KontextAkcie } from '../lib/konfigurator/dynamicky/akcie.ts'
import { cakajNaUlozenie, nazovZakazky, otvorZakazku, prihlasenyAko, upracZakazky } from './priprava/k4'
import { nastavVolbyModulu, zalozZakazkuSMiestnostami } from './priprava/k7'
import { dlazdica, editor, hlavickaDlazdice, krok, lista, otazkaKroku, otvorDynamicky, otvorRozpocet, volba, vyskyty, zavriRozpocet } from './priprava/k7-skladanie'
import { riadkyModulu } from './priprava/k13-skladanie'
import { cipKusov, editorVeci, hlavickaVeci, kusyNaCipoch, nastavStierkovanieAMalbu01, pridatKus, riadokMontaze, ubratKus, zalozZakazku03, zdravotechnikaVTvareK14 } from './priprava/k14-skladanie'
import { expect, test } from './priprava/test'

/**
 * Konfigurátor 03 Zdravotechnika v zákazke (kolo k14, docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §5, schválená ukážka):
 * prázdna zákazka so 7 miestnosťami zo šablóny → „Kompletná zdravotechnika bytu“ (28 položiek, 3 008,17 €) → Vrátiť;
 * WC – „Kde a koľko“ (ťuk = +1 kus, „−“); Umývadlo – voľby batérie, ďalšie umývadlo, vypnutý riadok, prepísaná cena
 * platí pre položku cenníka aj pri inej veci; Rozvody „podľa pripojení“ (N z vecí, po drezu +1); Kúrenie –
 * odporúčanie z 01 (stierkovanie a maľba), návrh, „Zložiť a vrátiť“, „Dodá klient“, vlastný radiátor; Doprava bez
 * kilometrov (riadok nevznikne) a s kilometrami; pás miestností s editorom 01 (pridať, okno, odobrať miestnosť
 * s kusmi – kusy pod „Inde“, suma rovnaká, Ctrl Z); zákazka bez miestností; Čitateľ na čítanie. Desk 1 440 a mobil
 * 390; testy po sebe upracú zákazky. „Uložiť do Správy“ (server – agent Správy) tu nie je.
 */

const ZAKLAD = 'K14 skladanie zdravotechnika'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
const obsahuje = (text: string) => new RegExp(vyraz(text))
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)

const chyby: string[] = []

test.describe.configure({ mode: 'serial' })

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 a mobil 390')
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

// 03 v tvare kola k14 (bez pásiem výkonu a kroku Podlahové kúrenie z doplnenia k25) – fáza C k25
let obnov03: (() => Promise<void>) | null = null
test.beforeAll(async () => {
  obnov03 = await zdravotechnikaVTvareK14()
})

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
  await obnov03?.()
})

/** Prejde na krok klikom v páse krokov a počká na jeho otázku. */
async function naKrok(page: Page, nazov: string, otazka: string): Promise<void> {
  await krok(page, nazov).click()
  await expect(otazkaKroku(page)).toHaveText(otazka)
}

/** Suma a počet položiek modulu v spodnej lište („28 položiek · 3 008,17 €“). */
async function stav(page: Page, text: string): Promise<void> {
  await expect(lista(page).stav).toContainText(obsahuje(text))
}

/** Riadok výskytu veci (n-tý výskyt dlaždice): krátko, množstvo, suma. */
function riadok(page: Page, id: string, n = 0) {
  const v = vyskyty(page, id).nth(n)
  return { kratko: v.locator('[data-rz="kratko"]'), mnozstvo: v.locator('[data-rz="mnozstvo-vyskytu"]'), suma: v.locator('[data-rz="suma-vyskytu"]'), tlacidlo: v.locator('[data-rz="riadok-vyskytu"]') }
}

/** Kusy vecí cez akciu jadra (rovnako ako ťuknutia v rozhraní) – príprava pre ďalšie kroky. */
async function pridajVeci(id: string, veci: { dlazdica: string; kusy?: string; miestnosti?: string[] }[]): Promise<void> {
  await nastavVolbyModulu(id, 'zdravotechnika', (konfig, { definicia, rozpocet, noveId }) => {
    const k: KontextAkcie = { definicia, miestnosti: rozpocet.miestnosti, vypocet: rozpocet.vypocetMiestnosti, noveId }
    return veci.reduce((c, v) => {
      const r = pridajKusy(k, c, v.dlazdica, { ...(v.kusy ? { kusy: v.kusy } : {}), ...(v.miestnosti ? { miestnosti: v.miestnosti } : {}) })
      if (!r.ok) throw new Error(`Vec ${v.dlazdica}: ${r.dovod}`)
      return r.konfig
    }, konfig)
  })
}

test('prázdna 03 so 7 miestnosťami: pás bez plôch, Kompletná zdravotechnika (28 · 3 008,17 €) jedným klikom → Vrátiť', async ({ page }, testInfo) => {
  const id = await zalozZakazku03(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, 'zdravotechnika')

  await expect(page.getByRole('heading', { level: 1, name: 'Zdravotechnika' })).toBeVisible()
  const pas = page.locator('[data-rz="pas-miestnosti"]')
  await expect(pas.getByRole('heading', { name: 'Miestnosti zákazky' })).toBeVisible()
  await expect(pas.locator('[data-rz="suhrn-miestnosti"]')).toHaveText(presne('7 miestností · 4 s oknom'))
  await expect(pas.locator('[data-rz="stitky-miestnosti"] li')).toHaveCount(7)
  await expect(pas.locator('[data-rz="stitky-miestnosti"] li svg')).toHaveCount(4)

  // nič predoznačené: dlaždice vypnuté s cenou „od … za kus“
  await expect(otazkaKroku(page)).toHaveText('Čo bude v kúpeľni a na WC?')
  await expect(hlavickaDlazdice(page, 'wc')).toHaveAttribute('aria-pressed', 'false')
  expect(await hlavickaVeci(page, 'wc')).toBe('od 141,57 € za kus')
  expect(await hlavickaVeci(page, 'umyvadlo')).toBe('od 61,60 € za kus')

  const starty = page.locator('[data-rz="rychly-start"]')
  await expect(starty).toHaveCount(3)
  await expect(starty.first()).toHaveText(new RegExp(`^Kompletná zdravotechnika bytu28${NB}položiek · 3${NB}008${NB}€$`))
  await starty.first().click()
  await cakajNaUlozenie(page)
  await stav(page, '28 položiek · 3 008,17 €')
  await expect(lista(page).oznam).toContainText('Nastavené: Kompletná zdravotechnika bytu')
  await expect(starty).toHaveCount(0)
  expect(await riadkyModulu(id, 'zdravotechnika')).toHaveLength(28)

  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await stav(page, '0 položiek · 0,00 €')
  await expect(starty).toHaveCount(3)
  expect(await riadkyModulu(id, 'zdravotechnika')).toHaveLength(0)
})

test('WC – Kde a koľko (ťuk = +1 kus, „−“); Umývadlo – batéria, ďalšie umývadlo, vypnutý riadok; prepis ceny platí pre položku aj pri WC', async ({ page }, testInfo) => {
  const id = await zalozZakazku03(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, 'zdravotechnika')

  // WC závesné: jeden kus vo WC, editor otvorený
  await hlavickaDlazdice(page, 'wc').click()
  await cakajNaUlozenie(page)
  await expect(hlavickaDlazdice(page, 'wc')).toHaveAttribute('aria-pressed', 'true')
  await editorVeci(page, 'wc')
  await expect(riadok(page, 'wc').kratko).toHaveText('WC')
  await expect(riadok(page, 'wc').suma).toHaveText(presne('141,57 €'))
  expect(await kusyNaCipoch(page)).toEqual([['WC', 1]])
  await expect(editor(page).locator('[data-rz="kde-veta"]')).toHaveText('Ťuknutím na miestnosť pridáte jeden kus.')
  await expect(editor(page).locator('[data-rz="spolu-veci"]')).toHaveText(presne('Spolu za 1 ks · 141,57 € za kus'))

  // ťuk Kúpeľňa = druhý kus
  await pridatKus(page, 'Kúpeľňa').click()
  await cakajNaUlozenie(page)
  expect(await kusyNaCipoch(page)).toEqual([['Kúpeľňa', 1], ['WC', 1]])
  await expect(riadok(page, 'wc').kratko).toHaveText('Kúpeľňa, WC')
  await expect(riadok(page, 'wc').mnozstvo).toHaveText(presne('2 ks'))
  expect(await hlavickaVeci(page, 'wc')).toBe('2 ks · spolu 283,14 €')
  await expect(riadokMontaze(page, 'predstena').locator('[data-rz="suma-riadku"]')).toHaveText(presne('187,00 €'))
  await stav(page, '5 položiek · 283,14 €')

  // ubrať kus v Kúpeľni – „−“ zanikne, focus na čip miestnosti
  await ubratKus(page, 'Kúpeľňa').click()
  await cakajNaUlozenie(page)
  expect(await kusyNaCipoch(page)).toEqual([['WC', 1]])
  await expect(pridatKus(page, 'Kúpeľňa')).toBeFocused()
  await expect(cipKusov(page, 'Kúpeľňa').locator('[data-rz="kus-ubrat"]')).toHaveCount(0)

  // Umývadlo: Podomietková 111,10 a späť 103,84, bez batérie 61,60
  await hlavickaDlazdice(page, 'umyvadlo').click()
  await cakajNaUlozenie(page)
  const um = await editorVeci(page, 'umyvadlo')
  await expect(riadok(page, 'umyvadlo').kratko).toHaveText('Kúpeľňa · stojanková batéria')
  await expect(riadok(page, 'umyvadlo').suma).toHaveText(presne('103,84 €'))
  await volba(um, 'Podomietková').click()
  await cakajNaUlozenie(page)
  await expect(riadok(page, 'umyvadlo').suma).toHaveText(presne('111,10 €'))
  await expect(riadokMontaze(page, 'modul')).toBeVisible()
  await expect(riadokMontaze(page, 'rv')).toHaveCount(0)
  await volba(um, 'Stojanková').click()
  await cakajNaUlozenie(page)
  await expect(riadok(page, 'umyvadlo').suma).toHaveText(presne('103,84 €'))
  await volba(um, 'Bez batérie').click()
  await cakajNaUlozenie(page)
  await expect(riadok(page, 'umyvadlo').suma).toHaveText(presne('61,60 €'))
  await volba(um, 'Stojanková').click()
  await cakajNaUlozenie(page)

  // ďalšie umývadlo: prvý kus do WC (najbližšia voľná miestnosť predvoleného miesta)
  await dlazdica(page, 'umyvadlo').locator('[data-rz="pridat-vyskyt"]').click()
  await cakajNaUlozenie(page)
  await expect(vyskyty(page, 'umyvadlo')).toHaveCount(2)
  await expect(riadok(page, 'umyvadlo', 1).kratko).toHaveText('WC · stojanková batéria')
  expect(await hlavickaVeci(page, 'umyvadlo')).toBe('2 ks · spolu 207,68 €')

  // vypnúť riadok „Rohové ventily“ druhého umývadla: neráta sa, + suma
  const rv = riadokMontaze(page, 'rv')
  await rv.getByRole('switch').click()
  await cakajNaUlozenie(page)
  await expect(rv.locator('[data-rz="riadok-nerata"]')).toHaveText('Neráta sa.')
  await expect(rv.locator('[data-rz="suma-riadku"]')).toHaveText(presne('+ 11,88 €'))
  await expect(riadok(page, 'umyvadlo', 1).suma).toHaveText(presne('91,96 €'))

  // prepísaná cena rohového ventilu – montáž platí pre položku cenníka v celom 03 (aj pri WC)
  const pole = riadokMontaze(page, 'rvMont').locator('[data-rz="cena-vyskytu"] input')
  await pole.fill('8')
  await pole.press('Enter')
  await cakajNaUlozenie(page)
  await expect(riadokMontaze(page, 'rvMont').locator('[data-rz="stitok-ceny"]')).toHaveText('upravené')
  await expect(riadokMontaze(page, 'rvMont').locator('[data-rz="suma-riadku"]')).toHaveText(presne('16,00 €'))
  await riadok(page, 'wc').tlacidlo.click()
  await editorVeci(page, 'wc')
  await expect(riadokMontaze(page, 'rvMont').locator('[data-rz="stitok-ceny"]')).toHaveText('upravené')
  await expect(riadokMontaze(page, 'rvMont').locator('[data-rz="cena-vyskytu"] input')).toHaveValue('8,00')
  await expect(riadok(page, 'wc').suma).toHaveText(presne('142,64 €'))
})

test('Rozvody „podľa počtu pripojení“: N z vecí so značkou, po pridaní drezu +1; paušál 880,00', async ({ page }, testInfo) => {
  const id = await zalozZakazku03(nazovZakazky(ZAKLAD, testInfo))
  await pridajVeci(id, [{ dlazdica: 'wc' }, { dlazdica: 'umyvadlo', kusy: '2', miestnosti: ['m5'] }, { dlazdica: 'radiator', miestnosti: ['m1'] }])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 1, 'zdravotechnika')
  await expect(otazkaKroku(page)).toHaveText('Budú sa robiť nové rozvody vody a odpadu?')
  expect(await hlavickaVeci(page, 'rozvody')).toBe('880,00 €')

  await hlavickaDlazdice(page, 'rozvody').click()
  await cakajNaUlozenie(page)
  const ed = await editorVeci(page, 'rozvody')
  await expect(riadok(page, 'rozvody').kratko).toHaveText('Paušálom za byt')
  await expect(riadok(page, 'rozvody').suma).toHaveText(presne('880,00 €'))
  await volba(ed, 'Podľa počtu pripojení').click()
  await cakajNaUlozenie(page)
  await expect(ed.locator('[data-rz="veta-poctu-text"]')).toHaveText(presne('3 pripojenia – podľa toho, čo ste vybrali v ďalších krokoch.'))
  await expect(ed.locator('[data-rz="rozpis-poctu"]')).toHaveText('WC závesné 1 · Umývadlo 2')
  await expect(riadok(page, 'rozvody').mnozstvo).toHaveText(presne('3 pripojenia'))
  await expect(riadok(page, 'rozvody').suma).toHaveText(presne('435,00 €'))
  await expect(riadokMontaze(page, 'pripojenia').locator('[data-rz="stitok-ceny"]')).toHaveText('príklad')
  await expect(riadokMontaze(page, 'pripojenia').locator('[data-rz="cena-vyskytu"]')).toContainText('€ / ks')

  await naKrok(page, 'Kuchyňa', 'Čo sa pripojí v kuchyni?')
  await hlavickaDlazdice(page, 'drez').click()
  await cakajNaUlozenie(page)
  await expect(riadok(page, 'drez').suma).toHaveText(presne('69,74 €'))
  await naKrok(page, 'Rozvody', 'Budú sa robiť nové rozvody vody a odpadu?')
  await expect(riadok(page, 'rozvody').mnozstvo).toHaveText(presne('4 pripojenia'))
  await expect(riadok(page, 'rozvody').suma).toHaveText(presne('580,00 €'))
  await riadok(page, 'rozvody').tlacidlo.click()
  await expect(editor(page).locator('[data-rz="rozpis-poctu"]')).toHaveText('WC závesné 1 · Umývadlo 2 · Drez 1')
})

test('Kúrenie: odporúčanie z 01 „Zložiť a vrátiť · 374,00 €“ → Vrátiť; radiátor – návrh, zložiť a vrátiť, dodá klient, vlastný', async ({ page }, testInfo) => {
  const id = await zalozZakazku03(nazovZakazky(ZAKLAD, testInfo))
  await nastavStierkovanieAMalbu01(id)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 4, 'zdravotechnika')
  await expect(otazkaKroku(page)).toHaveText('Čo sa bude robiť s radiátormi?')

  const odp = page.locator('[data-rz="odporucanie"][data-dlazdica="radiator"]')
  await expect(odp).toContainText('V Stavbe – práca sa stierkuje a maľuje – radiátory sa pri tom zvyčajne zložia a vrátia späť.')
  await expect(odp.locator('[data-rz="pridat-odporucanie"]')).toHaveText(obsahuje('Zložiť a vrátiť · 374,00 €'))
  await odp.locator('[data-rz="pridat-odporucanie"]').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText(obsahuje('Pridané: Radiátor – zložiť a vrátiť späť (4 ks)'))
  expect(await hlavickaVeci(page, 'radiator')).toBe('4 ks · spolu 374,00 €')
  await expect(odp).toHaveCount(0)
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await expect(hlavickaDlazdice(page, 'radiator')).toHaveAttribute('aria-pressed', 'false')
  await expect(odp).toBeVisible()

  // radiátor ručne: jeden kus do prvej miestnosti s oknom, návrh „Do každej miestnosti s oknom · 4“
  await hlavickaDlazdice(page, 'radiator').click()
  await cakajNaUlozenie(page)
  const ed = await editorVeci(page, 'radiator')
  await expect(riadok(page, 'radiator').kratko).toHaveText('Obývačka · výmena za nový')
  await expect(riadok(page, 'radiator').suma).toHaveText(presne('352,88 €'))
  const navrh = ed.locator('[data-rz="navrh-vyskytu"]')
  await expect(navrh).toHaveText(presne('Do každej miestnosti s oknom · 4'))
  await expect(navrh).toHaveAttribute('aria-pressed', 'false')
  await navrh.click()
  await cakajNaUlozenie(page)
  await expect(navrh).toHaveAttribute('aria-pressed', 'true')
  expect(await kusyNaCipoch(page)).toEqual([['Obývačka', 1], ['Kuchyňa', 1], ['Spálňa', 1], ['Detská izba', 1]])
  await expect(riadok(page, 'radiator').suma).toHaveText(presne('1 411,52 €'))
  await expect(ed.locator('[data-rz="parameter-typ"]')).toContainText(obsahuje('Doskový typ 21, 600 × 1600175,89 €'))

  await volba(ed, 'Zložiť a vrátiť späť').click()
  await cakajNaUlozenie(page)
  await expect(riadok(page, 'radiator').suma).toHaveText(presne('374,00 €'))
  await expect(ed.locator('[data-rz="parameter-typ"]')).toHaveCount(0)
  await volba(ed, 'Výmena za nový').click()
  await cakajNaUlozenie(page)
  await volba(ed, 'Dodá klient').click()
  await cakajNaUlozenie(page)
  await expect(riadok(page, 'radiator').suma).toHaveText(presne('707,96 €'))
  await expect(riadokMontaze(page, 'teleso')).toHaveCount(0)

  // vlastný radiátor (posledný čip „+ vlastný“): názov a cena za kus
  await ed.locator('[data-rz="pridat-vlastnu-volbu"]').click()
  await ed.getByRole('textbox', { name: 'Názov', exact: true }).fill('Korado 22, 600 × 1000')
  await ed.getByRole('textbox', { name: 'Cena za ks', exact: true }).fill('210')
  await ed.getByRole('textbox', { name: 'Cena za ks', exact: true }).press('Enter')
  await cakajNaUlozenie(page)
  await expect(riadokMontaze(page, 'teleso')).toContainText('Korado 22, 600 × 1000')
  await expect(riadokMontaze(page, 'teleso').locator('[data-rz="stitok-ceny"]')).toHaveText('vaša cena')
  await expect(riadok(page, 'radiator').suma).toHaveText(presne('1 547,96 €'))

  // „Ešte sa hodí“: prerobenie prípojky
  await ed.locator('[data-rz="este-sa-hodi-cip"]').filter({ hasText: 'Prerobenie prípojky' }).click()
  await cakajNaUlozenie(page)
  await expect(riadokMontaze(page, 'pripojka').locator('[data-rz="suma-riadku"]')).toHaveText(presne('110,00 €'))
})

test('Práčka: jeden čip „Ešte sa hodí“ pridá dva riadky; vlastná položka × počet kusov', async ({ page }, testInfo) => {
  const id = await zalozZakazku03(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, 'zdravotechnika')
  await hlavickaDlazdice(page, 'pracka').click()
  await cakajNaUlozenie(page)
  const ed = await editorVeci(page, 'pracka')
  const cip = ed.locator('[data-rz="este-sa-hodi-cip"]')
  await expect(cip).toHaveCount(1)
  await expect(cip).toHaveText(obsahuje('Rohový ventil s montážou12,87 €'))
  await cip.click()
  await cakajNaUlozenie(page)
  await expect(riadokMontaze(page, 'rvMont')).toBeVisible()
  await expect(riadokMontaze(page, 'rv')).toBeVisible()
  await expect(riadok(page, 'pracka').suma).toHaveText(presne('67,87 €'))
  await riadokMontaze(page, 'rv').locator('[data-rz="odobrat-riadok"]').click()
  await cakajNaUlozenie(page)
  await expect(riadokMontaze(page, 'rvMont')).toHaveCount(0)
  await expect(cip).toHaveCount(1)

  // vlastná položka veci: názov a cena za kus, ráta sa × počet kusov
  await pridatKus(page, 'WC').click()
  await cakajNaUlozenie(page)
  await ed.locator('[data-rz="vlastny-material"]').click()
  const f = ed.locator('[data-rz="vlastny-material-formular"]')
  await expect(f.locator('[data-rz="vlastna-polozka-veta"]')).toHaveText('Ráta sa × počet kusov.')
  await f.getByLabel('Názov').fill('Revízne dvierka')
  await f.getByLabel(/^Cena za/).fill('20')
  await f.locator('[data-rz="vlastny-material-pridat"]').click()
  await cakajNaUlozenie(page)
  const vlastna = ed.locator('[data-rz="riadok-materialu"][data-vlastny]')
  await expect(vlastna).toContainText('Revízne dvierka')
  await expect(vlastna.locator('[data-rz="suma-riadku"]')).toHaveText(presne('40,00 €'))
  await expect(ed.locator('[data-rz="spolu-veci"]')).toHaveText(presne('Spolu za 2 ks · 75,00 € za kus'))
  expect(await hlavickaVeci(page, 'pracka')).toBe('2 ks · spolu 150,00 €')
})

test('Na záver: Doprava bez kilometrov – prázdne pole s focusom, veta, v rozpočte nič; s 80 km riadok 35,20 €', async ({ page }, testInfo) => {
  const id = await zalozZakazku03(nazovZakazky(ZAKLAD, testInfo))
  await pridajVeci(id, [{ dlazdica: 'wc' }])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 5, 'zdravotechnika')
  await expect(page.locator('[data-rz="odporucanie"][data-dlazdica="pomocny"]')).toContainText(obsahuje('K montáži sa zvyčajne ráta pomocný materiál · 82,50 €'))

  await hlavickaDlazdice(page, 'doprava').click()
  await cakajNaUlozenie(page)
  const pole = dlazdica(page, 'doprava').locator('[data-rz="rucne-mnozstvo"] input')
  await expect(pole).toBeFocused()
  await expect(pole).toHaveValue('')
  await expect(dlazdica(page, 'doprava').locator('[data-rz="veta-bez-mnozstva"]')).toHaveText('Doplňte kilometre – kým nie sú, v rozpočte sa neráta.')
  await stav(page, '5 položiek · 141,57 €')
  const r = await otvorRozpocet(page)
  await expect(r.locator('[data-rz="riadok-rozpoctu"]').filter({ hasText: 'Doprava' })).toHaveCount(0)
  await zavriRozpocet(page)

  await pole.fill('80')
  await pole.press('Enter')
  await cakajNaUlozenie(page)
  await stav(page, '6 položiek · 176,77 €')
  await expect(dlazdica(page, 'doprava').locator('[data-rz="veta-bez-mnozstva"]')).toHaveCount(0)
  const r2 = await otvorRozpocet(page)
  await expect(r2.locator('[data-rz="riadok-rozpoctu"]').filter({ hasText: 'Doprava' })).toContainText(obsahuje('80 km × 0,44 €'))
  await zavriRozpocet(page)
})

test('pás miestností: editor 01 – pridať miestnosť (čip v „Kde“), zrušiť okno (návrh 3), odobrať miestnosť s kusmi → „Inde“, suma rovnaká, Ctrl Z', async ({ page }, testInfo) => {
  const id = await zalozZakazku03(nazovZakazky(ZAKLAD, testInfo))
  await pridajVeci(id, [{ dlazdica: 'wc' }, { dlazdica: 'umyvadlo', miestnosti: ['m6'] }, { dlazdica: 'radiator', miestnosti: ['m1'] }])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 4, 'zdravotechnika')
  const pas = page.locator('[data-rz="pas-miestnosti"]')
  await pas.locator('[data-rz="upravit-miestnosti"]').click()
  await expect(pas.locator('[data-rz="editor-miestnosti"]')).toBeVisible()

  // pridať Kúpeľňu (šablóna) → „Kúpeľňa 2“ v čipoch radiátora
  await pas.locator('[data-rz="pridat-miestnost"]').click()
  await pas.locator('[data-rz="cipy-miestnosti"] button').filter({ hasText: /^Kúpeľňa$/ }).click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText('Pridaná miestnosť: Kúpeľňa 2')
  await expect(pas.locator('[data-rz="suhrn-miestnosti"]')).toHaveText(presne('8 miestností · 4 s oknom'))
  await riadok(page, 'radiator').tlacidlo.click()
  await editorVeci(page, 'radiator')
  await expect(pridatKus(page, 'Kúpeľňa 2')).toBeVisible()

  // Detská izba bez okna → návrh 3
  const okna = pas.locator('[data-miestnost="m4"] [data-pole="okna"]')
  await okna.fill('0')
  await okna.press('Tab')
  await cakajNaUlozenie(page)
  await expect(pas.locator('[data-rz="suhrn-miestnosti"]')).toHaveText(presne('8 miestností · 3 s oknom'))
  await expect(editor(page).locator('[data-rz="navrh-vyskytu"]')).toHaveText(presne('Do každej miestnosti s oknom · 3'))

  // odobrať WC (WC závesné 1 + umývadlo 1) – kusy pod „Inde“, suma sa nezmení
  const pred = (await lista(page).stav.innerText()).replace(/\s+/g, ' ')
  await pas.locator('[data-miestnost="m6"] [data-rz="odobrat-miestnost"]').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText(obsahuje('Odobratá miestnosť: WC – 2 kusy prešli pod „Inde“'))
  expect((await lista(page).stav.innerText()).replace(/\s+/g, ' ')).toBe(pred)
  await pas.locator('[data-rz="upravit-miestnosti"]').click()
  await naKrok(page, 'Kúpeľňa a WC', 'Čo bude v kúpeľni a na WC?')
  await expect(riadok(page, 'wc').kratko).toHaveText('Inde')
  await riadok(page, 'wc').tlacidlo.click()
  await editorVeci(page, 'wc')
  expect(await kusyNaCipoch(page)).toEqual([['Inde', 1]])
  await expect(editor(page).locator('[data-rz="kusy-z-odobratych"]')).toHaveText('1 kus pod „Inde“ je z odobratej miestnosti.')

  // Ctrl Z vráti miestnosť – kusy sú zase vo WC
  await page.keyboard.press('Control+z')
  await cakajNaUlozenie(page)
  await expect(riadok(page, 'wc').kratko).toHaveText('WC')
})

test('zákazka bez miestností: veta o „Inde“, Kompletná povie pravdivú sumu (1 596,65 €), kus ide pod „Inde“', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), [], ['zdravotechnika'])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, 'zdravotechnika')
  const pas = page.locator('[data-rz="pas-miestnosti"]')
  await expect(pas.locator('[data-rz="bez-miestnosti"]')).toContainText('kusy pôjdu pod „Inde“')
  await expect(pas.locator('[data-rz="upravit-miestnosti"]')).toHaveText('Pridať miestnosti')
  await expect(page.locator('[data-rz="rychly-start"]').first()).toHaveText(obsahuje('1 597 €'))
  await hlavickaDlazdice(page, 'wc').click()
  await cakajNaUlozenie(page)
  await editorVeci(page, 'wc')
  await expect(riadok(page, 'wc').kratko).toHaveText('Inde')
  expect(await kusyNaCipoch(page)).toEqual([['Inde', 1]])
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('vidí veci a riadky bez ovládania, bez rýchlych štartov a odporúčaní', async ({ page }, testInfo) => {
    const id = await zalozZakazku03(nazovZakazky(ZAKLAD, testInfo))
    await nastavStierkovanieAMalbu01(id)
    await pridajVeci(id, [{ dlazdica: 'wc', kusy: '2' }])
    await otvorZakazku(page, id)
    await otvorDynamicky(page, 2, 'zdravotechnika')
    await expect(page.locator('[data-rz="rychle-starty"]')).toHaveCount(0)
    await expect(page.locator('[data-rz="skladanie-dynamicke"] [aria-pressed]')).toHaveCount(0)
    await expect(page.locator('[data-rz="upravit-miestnosti"]')).toHaveCount(0)
    await expect(dlazdica(page, 'umyvadlo')).toHaveCount(0)
    expect(await hlavickaVeci(page, 'wc')).toBe('2 ks · spolu 283,14 €')
    await expect(riadok(page, 'wc').kratko).toHaveText('WC 2×')
    await expect(page.locator('[data-rz="riadok-vyskytu"]')).not.toHaveAttribute('aria-expanded')
    await naKrok(page, 'Kúrenie', 'Čo sa bude robiť s radiátormi?')
    await expect(page.locator('[data-rz="odporucania"]')).toHaveCount(0)
  })
})
