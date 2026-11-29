import type { Page } from '@playwright/test'
import { expect, test } from './priprava/test'
import { cakajNaUlozenie, konfiguratorVPaneli, nazovZakazky, otvorPanel, otvorZakazku, prejdiNaKrok, prihlasenyAko, upracZakazky, upracZakazkuPodlaNazvu, vratitZmenu, zalozZakazku, zalozZakazkuVUi, zavriPanel } from './priprava/k4'
import { krok2, nastavZapnuteModuly, zapnuteModuly } from './priprava/k4-kroky12'
import { GENERICKY } from './priprava/k4-skladanie'
import { docasnaPolozkaCennika } from './priprava/k8'
import { otvorSpravu } from './priprava/k4-sprava'
import { nastavVolbyModulu, zalozZakazkuSMiestnostami } from './priprava/k7'
import {
  bezPretecenia,
  boxMiestnosti,
  generovaneRiadkyVDb,
  kodyMiestnosti,
  miestnostiVDb,
  oznamListy,
  poleMiestnosti,
  riadokMiestnosti,
  suhrnMiestnosti,
  textBezNb,
  vypocetMiestnosti,
  zalohujSablonuAVypocet,
} from './priprava/k7-miestnosti'
import { modulyBezDefinicie } from './priprava/bez-definicie'

/**
 * Miestnosti zákazky v kroku 2 (docs/KONFIGURATOR-DYNAMICKY.md §6.4) a šablóna miestností s výpočtom plôch v Správe
 * (§7.3): pridanie čipom zo šablóny a vlastným názvom, písanie rozmerov s prepočtom súhrnu a výpočtu pod riadkom,
 * odobratie s Vrátiť v ozname aj Ctrl Z, prepočet konfigurátora 01 pri zmene miestnosti, Čitateľ; v Správe rozmery,
 * značky a „V novej zákazke“ → nová zákazka miestnosť má; výpočet plôch platí pre nové zákazky. Zákazky z testu sa
 * po ňom zmažú, šablóna a výpočet plôch sa vrátia.
 */

const ZAKLAD = 'K7 miestnosti'
const VSETKY_KODY = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7']

// tabuľkový konfigurátor (bez definície): po k17 má definíciu každý modul 01 – 18, tento súbor si ju zruší (docs/KOLO-K17.md K6)
modulyBezDefinicie([GENERICKY])

test.afterAll(() => upracZakazky(ZAKLAD))

/** Suma konfigurátora 01 v bočnom paneli (pod 1 024 px v zásuvke). */
async function sumaModulu01(page: Page): Promise<string> {
  const panel = await otvorPanel(page)
  const text = (await konfiguratorVPaneli(panel, 'stavba-praca').innerText()).replace(/\u00A0/g, ' ')
  await zavriPanel(page)
  return /([\d ]+,\d\d €)\s*$/.exec(text)?.[1]?.trim() ?? text
}

test('prázdna zákazka: čipy šablóny, pridanie čipom a vlastným názvom (číslovanie, kód mN), písanie rozmerov prepočíta súhrn; uložené', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  // box výmer pod Miestnosťami: výmeru potrebuje iba konfigurátor bez definície s väzbou na ňu (k8) – 01 a od kola k16
  // aj Podlaha sú dynamické, preto Režijné náklady (`GENERICKY`) s dočasnou položkou naviazanou na laminát
  const zmazPolozku = await docasnaPolozkaCennika({ nazov: `${ZAKLAD} laminát ${testInfo.project.name}`, modulKod: GENERICKY, vazba: 'podlaha_laminat' })
  try {
    await nastavZapnuteModuly(id, [...(await zapnuteModuly(id)), GENERICKY])
    await otvorZakazku(page, id, 2)
    await expect(krok2(page)).toContainText('Zadajte miestnosti – konfigurátory z nich vypočítajú plochy.')
    const box = boxMiestnosti(page)
    await expect(box.getByRole('heading', { level: 2, name: 'Miestnosti' })).toBeVisible()
    await expect(box).toContainText('Zatiaľ žiadne miestnosti.')
    // box Miestnosti stojí nad výmerami
    const [m, v] = await Promise.all([box.boundingBox(), page.locator('[data-rz="box-vymer"]').boundingBox()])
    expect(m && v && m.y + m.height <= v.y).toBe(true)
  } finally {
    await zmazPolozku()
  }
  const box = boxMiestnosti(page)

  const cipy = box.getByRole('group', { name: 'Pridať miestnosť' })
  await expect(cipy.getByRole('button')).toHaveText(['Obývačka', 'Kuchyňa', 'Spálňa', 'Detská izba', 'Kúpeľňa', 'WC', 'Chodba', 'Komora', 'Balkón', 'Vlastný názov'])
  await cipy.getByRole('button', { name: 'Kúpeľňa', exact: true }).click()
  await expect(poleMiestnosti(page, 'm1', 'nazov')).toHaveValue('Kúpeľňa')
  await expect(poleMiestnosti(page, 'm1', 'dlzka')).toHaveValue('2,40')
  await expect(poleMiestnosti(page, 'm1', 'sirka')).toHaveValue('1,80')
  await expect(poleMiestnosti(page, 'm1', 'vyska')).toHaveValue('2,60')
  await expect(poleMiestnosti(page, 'm1', 'dvere')).toHaveValue('1')
  await expect(poleMiestnosti(page, 'm1', 'okna')).toHaveValue('0')
  await expect(oznamListy(page)).toContainText('Pridaná miestnosť: Kúpeľňa')
  expect(await textBezNb(suhrnMiestnosti(page))).toBe('1 miestnosť · 4,3 m² podlahy · 20 m² stien')
  expect(await textBezNb(vypocetMiestnosti(page, 'm1'))).toBe('podlaha 4,32 m² · steny 20,24 m² · strop 4,32 m² · obvod 8,40 m')
  // čipy ostanú otvorené a focus na čipe – ďalšia miestnosť jedným klikom (kolo k19 B9); „Pridať miestnosť“ ich zavrie
  const pridat = box.getByRole('button', { name: 'Pridať miestnosť', exact: true })
  const kupelna = cipy.getByRole('button', { name: 'Kúpeľňa', exact: true })
  await expect(kupelna).toBeFocused()
  await expect(pridat).toHaveAttribute('aria-expanded', 'true')

  // opakovaný názov dostane poradové číslo (Enter na čipe, ktorý má focus)
  await page.keyboard.press('Enter')
  await expect(poleMiestnosti(page, 'm2', 'nazov')).toHaveValue('Kúpeľňa 2')
  await expect(kupelna).toBeFocused()
  await pridat.click()
  await expect(pridat).toHaveAttribute('aria-expanded', 'false')
  await expect(cipy).toHaveCount(0)

  // vlastný názov: focus do názvu s označeným textom, bez rozmerov
  await pridat.click()
  await cipy.getByRole('button', { name: 'Vlastný názov' }).click()
  const nazov = poleMiestnosti(page, 'm3', 'nazov')
  await expect(nazov).toBeFocused()
  await expect(nazov).toHaveValue('Miestnosť 3')
  await expect(vypocetMiestnosti(page, 'm3')).toContainText('Chýba dĺžka alebo šírka')
  await page.keyboard.type('Šatník')
  await expect(nazov).toHaveValue('Šatník')
  await page.keyboard.press('Tab')
  await expect(poleMiestnosti(page, 'm3', 'dlzka')).toBeFocused()
  await page.keyboard.type('2,5')
  await page.keyboard.press('Tab')
  await expect(poleMiestnosti(page, 'm3', 'dlzka')).toHaveValue('2,50')
  await page.keyboard.type('1,2')
  // písanie prepočíta výpočet pod riadkom aj súhrn hneď (bez opustenia poľa)
  await expect(poleMiestnosti(page, 'm3', 'sirka')).toHaveValue('1,2')
  await expect(vypocetMiestnosti(page, 'm3')).toHaveText(/podlaha\s3,00\sm²\s·\ssteny\s17,64\sm²\s·\sstrop\s3,00\sm²\s·\sobvod\s7,40\sm/)
  expect(await textBezNb(suhrnMiestnosti(page))).toBe('3 miestnosti · 11,6 m² podlahy · 58 m² stien')
  await page.keyboard.press('Enter')
  await expect(poleMiestnosti(page, 'm3', 'sirka')).toHaveValue('1,20')
  // neplatné číslo sa nezapíše a po opustení sa pole vráti
  await poleMiestnosti(page, 'm3', 'okna').fill('abc')
  await poleMiestnosti(page, 'm3', 'okna').press('Tab')
  await expect(poleMiestnosti(page, 'm3', 'okna')).toHaveValue('0')

  await cakajNaUlozenie(page)
  expect(await miestnostiVDb(id)).toEqual([
    { kod: 'm1', nazov: 'Kúpeľňa', dlzka: 2.4, sirka: 1.8, vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'] },
    { kod: 'm2', nazov: 'Kúpeľňa 2', dlzka: 2.4, sirka: 1.8, vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'] },
    { kod: 'm3', nazov: 'Šatník', dlzka: 2.5, sirka: 1.2, vyska: null, dvere: 1, okna: 0, znacky: [] },
  ])
  await bezPretecenia(page)
})

test('odobratie bez potvrdenia: oznam s Vrátiť, Ctrl Z aj Vrátiť zmenu; Esc vráti písanie; jedno písanie = jeden krok', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id, 2)
  await expect.poll(() => kodyMiestnosti(page)).toEqual(VSETKY_KODY)
  expect(await textBezNb(suhrnMiestnosti(page))).toBe('7 miestností · 68,4 m² podlahy · 195 m² stien')

  await riadokMiestnosti(page, 'm3').getByRole('button', { name: 'Odobrať Spálňa' }).click()
  await expect.poll(() => kodyMiestnosti(page)).toEqual(VSETKY_KODY.filter((k) => k !== 'm3'))
  await expect(oznamListy(page)).toContainText('Odobratá miestnosť: Spálňa')
  // ✕ zanikol – focus na ✕ ďalšieho riadku
  await expect(riadokMiestnosti(page, 'm4').getByRole('button', { name: 'Odobrať Detská izba' })).toBeFocused()
  await oznamListy(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect.poll(() => kodyMiestnosti(page)).toEqual(VSETKY_KODY)
  await expect(oznamListy(page).getByRole('button', { name: 'Vrátiť' })).toHaveCount(0)
  await expect(riadokMiestnosti(page, 'm3').getByRole('button', { name: 'Odobrať Spálňa' })).toBeFocused()

  // Ctrl Z (focus nie je v textovom poli) vráti odobratie a oznam zmizne
  await riadokMiestnosti(page, 'm6').getByRole('button', { name: 'Odobrať WC' }).click()
  await expect.poll(() => kodyMiestnosti(page)).toEqual(VSETKY_KODY.filter((k) => k !== 'm6'))
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(() => kodyMiestnosti(page)).toEqual(VSETKY_KODY)
  await expect(oznamListy(page).getByRole('button', { name: 'Vrátiť' })).toHaveCount(0)
  // Vrátiť zmenu v prvom riadku
  await riadokMiestnosti(page, 'm7').getByRole('button', { name: 'Odobrať Chodba' }).click()
  await expect.poll(() => kodyMiestnosti(page)).toEqual(VSETKY_KODY.slice(0, 6))
  await vratitZmenu(page).click()
  await expect.poll(() => kodyMiestnosti(page)).toEqual(VSETKY_KODY)

  // Esc vráti hodnotu spred písania
  const dlzka = poleMiestnosti(page, 'm1', 'dlzka')
  await dlzka.click()
  await page.keyboard.type('6')
  expect(await textBezNb(suhrnMiestnosti(page))).toBe('7 miestností · 71,8 m² podlahy · 199 m² stien')
  await page.keyboard.press('Escape')
  await expect(dlzka).toHaveValue('5,20')
  expect(await textBezNb(suhrnMiestnosti(page))).toBe('7 miestností · 68,4 m² podlahy · 195 m² stien')

  // písanie viacerých znakov = jeden krok Vrátiť zmenu
  const vyska = poleMiestnosti(page, 'm2', 'vyska')
  await vyska.click()
  await page.keyboard.type('2,75')
  await page.keyboard.press('Tab')
  await expect(vyska).toHaveValue('2,75')
  await vratitZmenu(page).click()
  await expect(vyska).toHaveValue('2,60')
  await cakajNaUlozenie(page)
  const db = await miestnostiVDb(id)
  expect(db.map((x) => x.kod)).toEqual(VSETKY_KODY)
  expect(db[0]).toMatchObject({ nazov: 'Obývačka', dlzka: 5.2 })
  expect(db[1]?.vyska).toBeNull()
})

test('zmena rozmeru miestnosti, ktorú používa konfigurátor 01, zmení jeho sumu v paneli a uloží zosúladené riadky', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo))
  await nastavVolbyModulu(id, 'stavba-praca', 'kompletna')
  const pred = await generovaneRiadkyVDb(id, 'stavba-praca')
  expect(pred.pocet).toBe(30)
  await otvorZakazku(page, id, 2)
  expect(await sumaModulu01(page)).toBe('11 478,86 €')

  const dlzka = poleMiestnosti(page, 'm5', 'dlzka')
  await dlzka.fill('3')
  await dlzka.press('Tab')
  await expect.poll(() => sumaModulu01(page)).toBe('11 800,78 €')
  await cakajNaUlozenie(page)
  const po = await generovaneRiadkyVDb(id, 'stavba-praca')
  expect(po.pocet).toBe(30)
  expect(po.mnozstvo).toBeGreaterThan(pred.mnozstvo)

  // Vrátiť zmenu vráti miestnosť aj riadky konfigurátora
  await vratitZmenu(page).click()
  await expect(dlzka).toHaveValue('2,40')
  await expect.poll(() => sumaModulu01(page)).toBe('11 478,86 €')
  await cakajNaUlozenie(page)
  expect((await generovaneRiadkyVDb(id, 'stavba-praca')).mnozstvo).toBeCloseTo(pred.mnozstvo, 3)
})

test('390 px: polia s popisom pod sebou, ciele 44 px, bez vodorovného pretečenia', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobil-390', 'iba 390 px')
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id, 2)
  const [n, d, s, dv, x] = await Promise.all(
    [poleMiestnosti(page, 'm1', 'nazov'), poleMiestnosti(page, 'm1', 'dlzka'), poleMiestnosti(page, 'm1', 'sirka'), poleMiestnosti(page, 'm1', 'dvere'), riadokMiestnosti(page, 'm1').getByRole('button', { name: 'Odobrať Obývačka' })].map((l) => l.boundingBox()),
  )
  // názov s ✕ v prvom rade, rozmery pod ním vedľa seba, dvere v ďalšom rade
  expect(n && d && d.y > n.y + n.height - 1).toBe(true)
  expect(d && s && Math.abs(d.y - s.y) < 1 && s.x > d.x).toBe(true)
  expect(d && dv && dv.y > d.y + d.height - 1).toBe(true)
  expect(x && n && Math.abs(x.y - n.y) < 1).toBe(true)
  for (const b of [n, d, x]) expect((b?.height ?? 0) >= 44).toBe(true)
  await expect(riadokMiestnosti(page, 'm1').getByText('Dĺžka').first()).toBeVisible()
  await bezPretecenia(page)
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('vidí miestnosti a výpočet, nemení ich (bez ✕ a pridania)', async ({ page }, testInfo) => {
    const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo))
    await otvorZakazku(page, id, 2)
    await expect.poll(() => kodyMiestnosti(page)).toEqual(VSETKY_KODY)
    await expect(poleMiestnosti(page, 'm1', 'dlzka')).toHaveAttribute('readonly', '')
    await expect(poleMiestnosti(page, 'm1', 'nazov')).toHaveAttribute('readonly', '')
    await expect(boxMiestnosti(page).getByRole('button')).toHaveCount(0)
    expect(await textBezNb(suhrnMiestnosti(page))).toBe('7 miestností · 68,4 m² podlahy · 195 m² stien')
    await expect(vypocetMiestnosti(page, 'm1')).toContainText('podlaha')

    const prazdna = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
    await otvorZakazku(page, prazdna, 2)
    await expect(boxMiestnosti(page)).toContainText('Zákazka nemá zadané miestnosti.')
    await expect(boxMiestnosti(page).getByRole('button')).toHaveCount(0)
  })
})

test.describe('Správa (Admin)', () => {
  test.use(prihlasenyAko('admin'))

  test('šablóna: rozmery, okná, vlastná značka a „V novej zákazke“ → nová zákazka miestnosť má; nová miestnosť šablóny je čip', async ({ page }, testInfo) => {
    const obnov = await zalohujSablonuAVypocet()
    const nazov = nazovZakazky(`${ZAKLAD} nová`, testInfo)
    try {
      await otvorSpravu(page, 'ciselniky', '?zalozka=miestnosti')
      const zoznam = page.getByRole('list', { name: 'Miestnosti', exact: true })
      const balkon = zoznam.locator('li', { hasText: 'Balkón' })
      await expect(balkon).toContainText(/3,00 × 1,20\sm · 1\sdvere · 0\sokien/)
      // technický kód šablóny („balkon“) sa neukazuje ani v popisoch (kolo k20 C7)
      await balkon.getByRole('button', { name: 'Upraviť – Balkón' }).click()
      const f = page.getByRole('form', { name: 'Úprava miestnosti Balkón' })
      await f.getByLabel('Dĺžka').fill('3,5')
      await f.getByLabel('Okná').fill('100')
      await f.getByRole('button', { name: 'Uložiť' }).click()
      await expect(f.getByLabel('Okná')).toHaveAttribute('aria-invalid', 'true')
      await expect(f).toContainText('Počet okien musí byť celé číslo od 0 do 99.')
      await f.getByLabel('Okná').fill('1')
      const znacky = f.getByRole('group', { name: 'Značky' })
      // značky ľudsky (uložená značka sa nemení – kolo k20 C7)
      await expect(znacky.getByRole('checkbox', { name: 'vonkajšia' })).toBeChecked()
      await expect(znacky.getByRole('checkbox', { name: 'mokrá miestnosť' })).not.toBeChecked()
      await znacky.getByLabel('Vlastná značka').fill('Pod strechou')
      await znacky.getByLabel('Vlastná značka').press('Enter')
      await expect(znacky.getByRole('checkbox', { name: 'pod strechou' })).toBeChecked()
      await expect(znacky.locator('[data-znacka="pod-strechou"]')).toHaveCount(1)
      await expect(f).toBeVisible()
      await f.getByRole('checkbox', { name: 'V novej zákazke' }).check()
      await f.getByRole('button', { name: 'Uložiť' }).click()
      await expect(f).toHaveCount(0)
      await expect(page.getByRole('status').filter({ hasText: 'Miestnosť „Balkón“ je uložená.' })).toBeVisible()
      await expect(balkon).toContainText(/3,50 × 1,20\sm · 1\sdvere · 1\sokno/)
      await expect(balkon).toContainText('pod strechou')
      await expect(balkon).toContainText('v novej zákazke')

      // nová miestnosť šablóny s rozmermi
      await page.getByRole('button', { name: 'Nová miestnosť', exact: true }).click()
      const nova = page.getByRole('form', { name: 'Nová miestnosť' })
      // kód vytvorí server z názvu (kolo k21 B8) – „e2e-satnik“, obnova šablóny ho zmaže
      await nova.getByLabel('Názov', { exact: true }).fill('E2E Šatník')
      await nova.getByLabel('Dĺžka').fill('2,2')
      await nova.getByLabel('Šírka').fill('1,5')
      await nova.getByRole('group', { name: 'Značky' }).getByRole('checkbox', { name: 'izba' }).check()
      await nova.getByRole('button', { name: 'Pridať', exact: true }).click()
      await expect(zoznam.locator(':scope > li').last()).toContainText(/E2E Šatník.*2,20 × 1,50\sm · 1\sdvere · 0\sokien/)
      await bezPretecenia(page)

      // nová zákazka z obrazovky Zákazky dostane Balkón hneď; E2E Šatník je čip
      await zalozZakazkuVUi(page, { nazov })
      await prejdiNaKrok(page, 2)
      await expect.poll(() => kodyMiestnosti(page)).toEqual(['m1'])
      await expect(poleMiestnosti(page, 'm1', 'nazov')).toHaveValue('Balkón')
      await expect(poleMiestnosti(page, 'm1', 'dlzka')).toHaveValue('3,50')
      await expect(poleMiestnosti(page, 'm1', 'okna')).toHaveValue('1')
      await boxMiestnosti(page).getByRole('button', { name: 'Pridať miestnosť', exact: true }).click()
      await boxMiestnosti(page).getByRole('group', { name: 'Pridať miestnosť' }).getByRole('button', { name: 'E2E Šatník' }).click()
      await expect(poleMiestnosti(page, 'm2', 'dlzka')).toHaveValue('2,20')
      await cakajNaUlozenie(page)
    } finally {
      await obnov()
      await upracZakazkuPodlaNazvu(nazov)
    }
  })

  test('výpočet plôch: hláška pri poli, uloženie; nová zákazka počíta s novými konštantami, existujúca si nechá svoje', async ({ page }, testInfo) => {
    const obnov = await zalohujSablonuAVypocet()
    try {
      const stara = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo))
      await otvorSpravu(page, 'ciselniky', '?zalozka=miestnosti')
      const f = page.getByRole('form', { name: 'Výpočet plôch' })
      await expect(f.getByLabel('Plocha dverí')).toHaveValue('1,6')
      await expect(f.getByLabel('Predvolená výška miestnosti')).toHaveValue('2,6')
      await f.getByLabel('Plocha okna').fill('-1')
      await f.getByRole('button', { name: 'Uložiť výpočet plôch' }).click()
      await expect(f.getByLabel('Plocha okna')).toHaveAttribute('aria-invalid', 'true')
      await expect(f.getByLabel('Plocha okna')).toBeFocused()
      await f.getByLabel('Plocha okna').fill('1,8')
      await f.getByLabel('Plocha dverí').fill('2')
      await expect(f).toContainText('Neuložené zmeny')
      await expect(f).toContainText(/dvere × 2\sm²/)
      await f.getByRole('button', { name: 'Uložiť výpočet plôch' }).click()
      await expect(f.getByRole('status').filter({ hasText: 'Výpočet plôch je uložený. Platí pre nové zákazky.' })).toBeVisible()
      await expect(f).not.toContainText('Neuložené zmeny')

      const nova = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo))
      await otvorZakazku(page, nova, 2)
      await expect(boxMiestnosti(page).locator('[data-rz="vzorec-miestnosti"]')).toHaveText(/dvere × 2\sm² − okná × 1,8\sm²/)
      // Obývačka: obvod 18,80 × 2,60 − 2 dvere × 2 − 1 okno × 1,8 = 43,08
      await expect(vypocetMiestnosti(page, 'm1')).toContainText(/steny\s43,08\sm²/)
      await otvorZakazku(page, stara, 2)
      await expect(boxMiestnosti(page).locator('[data-rz="vzorec-miestnosti"]')).toHaveText(/dvere × 1,6\sm²/)
      await expect(vypocetMiestnosti(page, 'm1')).toContainText(/steny\s43,88\sm²/)
    } finally {
      await obnov()
    }
  })
})

test.describe('Správa (Rozpočtár)', () => {
  test('šablónu a výpočet plôch iba číta', async ({ page }) => {
    await otvorSpravu(page, 'ciselniky', '?zalozka=miestnosti')
    const f = page.getByRole('form', { name: 'Výpočet plôch' })
    await expect(f.getByLabel('Plocha dverí')).toHaveAttribute('readonly', '')
    await expect(f.getByRole('button')).toHaveCount(0)
    await expect(page.getByRole('list', { name: 'Miestnosti', exact: true })).toContainText('Kúpeľňa')
    await expect(page.getByRole('button', { name: /^Upraviť|^Nová/ })).toHaveCount(0)
  })
})
