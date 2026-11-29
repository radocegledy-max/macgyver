import { readFileSync } from 'node:fs'
import ExcelJS from 'exceljs'
import { sql } from 'drizzle-orm'
import type { Page } from '@playwright/test'
import { bezDefinicie } from './priprava/bez-definicie'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { jeMobil, prihlasenyAko } from './priprava/k4'
import { riadokKonfiguratora, tabulkaKonfiguratorov } from './priprava/k4-nastavenia'
import { datumOd, fd, iba1440, otvorSpravu, overBezPretecenia, panelSpravy, sDatabazou, sledujChyby, textBezNb, upracCennik, zalozPolozkuCennika, znackaTestu } from './priprava/k4-sprava'
import { zalohujSablonuAVypocet } from './priprava/k7-miestnosti'
import { expect, test } from './priprava/test'

/**
 * Správa – kolo k21, balík B2 (docs/KOLO-K21.md §4):
 * - **B4** konfigurátor s dlaždicami: záložka „Sekcie ponuky“ s pravdivou vetou (Tabuľka, PDF, Excel) a odkazom na
 *   Dlaždice a voľby; bez definície „Kroky“ ako doteraz;
 * - **B5** konfigurátor s dlaždicami bez záložky Zostavy (adresa presmeruje), stĺpec Zostavy v zozname iba, keď ich
 *   niektorý konfigurátor používa;
 * - **B8** nová šablóna miestnosti bez poľa Kód: povinný názov ako prvé pole, kód z názvu jedinečný s príponou;
 * - **B9** import cenníka: pár „Premenovať X na Y?“ s jedným tlačidlom (nič predoznačené, Vrátiť), premenovaná
 *   existujúca položka s novou cenou; „Platí od“ z exportu pri zmenenej cene = dnes (dva dátumy v histórii cien).
 * Desk 1 440, lap 1 024 a mobil 390 (toky iba 1 440); testovacie dáta po sebe uprace.
 */

const PREDPONA = 'E2E K21 B2'
const zalozka = (page: Page, nazov: string) => page.getByRole('tablist', { name: 'Nastavenie konfigurátora' }).getByRole('tab', { name: nazov, exact: true })
const zalozky = (page: Page) => page.getByRole('tablist', { name: 'Nastavenie konfigurátora' }).getByRole('tab')

test.afterAll(() => upracCennik(PREDPONA))

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('B4 + B5 – konfigurátor s dlaždicami: Sekcie ponuky s vetou, bez Zostáv (aj v zozname); hlavička o cenách', async ({ page }, testInfo) => {
    const chyby = sledujChyby(page)
    // zoznam: všetkých 18 má dlaždice – stĺpec ani počet zostáv nie je
    await otvorStranku(page, '/sprava/konfiguratory')
    await pockajNaHydrataciu(page)
    await expect(page.getByRole('main')).toContainText('Položky, dlaždice a voľby, sekcie ponuky, prirážka a texty ponuky každého konfigurátora.')
    const stavba = riadokKonfiguratora(page, 'stavba-praca')
    await expect(stavba).not.toContainText(/zostav/)
    if (!jeMobil(page)) await expect(tabulkaKonfiguratorov(page).getByRole('columnheader', { name: 'Zostavy' })).toHaveCount(0)
    await stavba.getByRole('button', { name: 'Ďalšie akcie – Stavba – práca' }).click()
    await expect(page.getByRole('menu', { name: 'Ďalšie akcie – Stavba – práca' }).getByRole('menuitem')).toHaveText([
      'Položky a ceny',
      'Dlaždice a voľby',
      'Sekcie ponuky',
      'Prirážka a zobrazenie',
      'Texty ponuky',
    ])
    await page.keyboard.press('Escape')
    await overBezPretecenia(page)

    // záložka sekcií: pravdivý názov a veta, odkaz na kroky skladania
    await otvorStranku(page, '/sprava/konfiguratory/stavba-praca?zalozka=kroky')
    await pockajNaHydrataciu(page)
    await expect(zalozky(page)).toHaveText(['Položky a ceny', 'Dlaždice a voľby', 'Sekcie ponuky', 'Prirážka a zobrazenie', 'Texty ponuky'])
    await expect(zalozka(page, 'Sekcie ponuky')).toHaveAttribute('aria-selected', 'true')
    const sekcie = page.locator('[data-rz="kroky-konfiguratora"]')
    await expect(sekcie.getByRole('heading', { name: 'Sekcie ponuky' })).toBeVisible()
    await expect(sekcie).toContainText('Podľa sekcií sa zoskupia a zoradia riadky tohto konfigurátora v Tabuľke, v PDF ponuky a v Exceli.')
    await expect(sekcie).not.toContainText('Sekcie sú kroky skladania')
    // hlavička: zákazky si ceny nechajú, novú dostane iba riadok pridaný znova (B2, B3)
    await expect(page.locator('[data-rz="nastavenie-konfiguratora"]')).toContainText('Novú cenu z cenníka v nich dostane iba riadok, ktorý rozpočtár pridá znova.')
    await overBezPretecenia(page)
    await sekcie.getByRole('link', { name: 'Dlaždiciach a voľbách' }).click()
    await expect(page).toHaveURL(/\/sprava\/konfiguratory\/stavba-praca\?zalozka=dlazdice$/)
    await expect(zalozka(page, 'Dlaždice a voľby')).toHaveAttribute('aria-selected', 'true')

    // Zostavy konfigurátor s dlaždicami nemá – adresa presmeruje na Položky a ceny
    await otvorStranku(page, '/sprava/konfiguratory/stavba-praca?zalozka=zostavy')
    await expect(page).toHaveURL(/\/sprava\/konfiguratory\/stavba-praca$/)
    await expect(zalozka(page, 'Položky a ceny')).toHaveAttribute('aria-selected', 'true')
    await expect(zalozka(page, 'Zostavy')).toHaveCount(0)
    expect(chyby).toEqual([])

    if (!iba1440(testInfo.project.name)) return
    // konfigurátor bez definície: Zostavy aj Kroky ako doteraz, stĺpec Zostavy v zozname
    const vrat = await bezDefinicie(['kamenarstvo'])
    try {
      await otvorStranku(page, '/sprava/konfiguratory')
      await expect(tabulkaKonfiguratorov(page).getByRole('columnheader', { name: 'Zostavy' })).toHaveCount(1)
      await expect(riadokKonfiguratora(page, 'kamenarstvo').locator('td').nth(4)).toHaveText(/^\d+$/)
      await expect(riadokKonfiguratora(page, 'stavba-praca').locator('td').nth(4)).toHaveText('—')
      await otvorStranku(page, '/sprava/konfiguratory/kamenarstvo?zalozka=kroky')
      await expect(zalozky(page)).toHaveText(['Položky a ceny', 'Dlaždice a voľby', 'Zostavy', 'Kroky', 'Prirážka a zobrazenie', 'Texty ponuky'])
      await expect(page.locator('[data-rz="kroky-konfiguratora"]')).toContainText('Sekcie sú kroky skladania tohto konfigurátora.')
      await otvorStranku(page, '/sprava/konfiguratory/kamenarstvo?zalozka=zostavy')
      await expect(zalozka(page, 'Zostavy')).toHaveAttribute('aria-selected', 'true')
    } finally {
      await vrat()
    }
  })

  test('B8 – nová miestnosť bez poľa Kód: názov povinný a prvý, kód z názvu jedinečný, úprava kód nemení', async ({ page }, testInfo) => {
    const chyby = sledujChyby(page)
    const obnov = await zalohujSablonuAVypocet()
    // kód z názvu začína „e2e“ – obnova šablóny ho zmaže
    const nazov = `E2E Pracovňa ${testInfo.project.name.slice(0, 3)}`
    const kody = () => sDatabazou(async (db) => (await db.execute<{ kod: string }>(sql`select kod from sablona_miestnosti where nazov = ${nazov} order by kod`)).rows.map((r) => r.kod))
    try {
      await otvorSpravu(page, 'ciselniky', '?zalozka=miestnosti')
      await pockajNaHydrataciu(page)
      await page.getByRole('button', { name: 'Nová miestnosť', exact: true }).click()
      const nova = page.getByRole('form', { name: 'Nová miestnosť' })
      await expect(nova.getByLabel('Kód')).toHaveCount(0)
      // prvé pole formulára je Názov
      await expect(nova.locator('input').first()).toHaveAccessibleName('Názov')
      await overBezPretecenia(page)
      if (!iba1440(testInfo.project.name)) return
      await nova.getByRole('button', { name: 'Pridať', exact: true }).click()
      await expect(nova.getByLabel('Názov', { exact: true })).toHaveAttribute('aria-invalid', 'true')
      await expect(nova).toContainText('Zadajte názov miestnosti, napríklad „Pracovňa“.')
      await expect(nova).not.toContainText('číselník')
      await nova.getByLabel('Názov', { exact: true }).fill(nazov)
      await nova.getByRole('group', { name: 'Značky' }).getByRole('checkbox', { name: 'izba' }).check()
      await nova.getByRole('button', { name: 'Pridať', exact: true }).click()
      await expect(page.getByRole('status').filter({ hasText: `Miestnosť „${nazov}“ je pridaná na koniec.` })).toBeVisible()
      const zoznam = page.getByRole('list', { name: 'Miestnosti', exact: true })
      const posledna = zoznam.locator(':scope > li').last()
      await expect(posledna).toContainText(nazov)
      await expect(posledna).not.toContainText('e2e-')
      const zaklad = (await kody())[0]!
      expect(zaklad).toMatch(/^e2e-pracovna-[a-z]{3}$/)
      // rovnaký názov druhýkrát (formulár ostal otvorený a prázdny): kód s príponou, nič technické v zozname
      await expect(nova.getByLabel('Názov', { exact: true })).toHaveValue('')
      await nova.getByLabel('Názov', { exact: true }).fill(nazov)
      await nova.getByRole('button', { name: 'Pridať', exact: true }).click()
      await expect.poll(kody).toEqual([zaklad, `${zaklad}-2`])
      await expect(zoznam).not.toContainText(`${zaklad}-2`)
      // úprava: pole Kód nie je, premenovanie kód nezmení
      await posledna.getByRole('button', { name: `Upraviť – ${nazov}` }).click()
      const uprava = page.getByRole('form', { name: `Úprava miestnosti ${nazov}` })
      await expect(uprava.getByLabel('Kód')).toHaveCount(0)
      await uprava.getByLabel('Názov', { exact: true }).fill(`${nazov} B`)
      await uprava.getByRole('button', { name: 'Uložiť' }).click()
      await expect(page.getByRole('status').filter({ hasText: `Miestnosť „${nazov} B“ je uložená.` })).toBeVisible()
      await expect(zoznam).not.toContainText(`${zaklad}-2`)
      // premenovaná miestnosť si kód nechala (ktorákoľvek z dvoch – kódy sú tie isté)
      const premenovana = await sDatabazou(async (db) => (await db.execute<{ kod: string }>(sql`select kod from sablona_miestnosti where nazov = ${`${nazov} B`}`)).rows.map((r) => r.kod))
      expect(premenovana).toHaveLength(1)
      expect([...premenovana, ...(await kody())].sort()).toEqual([zaklad, `${zaklad}-2`])
      expect(chyby).toEqual([])
    } finally {
      await obnov()
    }
  })

  test('B9 – import z Excelu: pár „Premenovať X na Y?“ (nič predoznačené, Vrátiť), premenovaná položka s cenou od dnes', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'tok importu nezávisí od šírky')
    test.slow()
    const chyby = sledujChyby(page)
    const tag = znackaTestu(testInfo.project.name)
    const sekcia = `${PREDPONA} ${tag}`
    const stary = `${PREDPONA} Zakrývanie ${tag}`
    const novy = `${PREDPONA} Zakrývanie a ochrana podláh ${tag}`
    const vynaska = `${PREDPONA} Vynáška ${tag}`
    await zalozPolozkuCennika(stary, { sekcia, nakup: '80' })
    await zalozPolozkuCennika(vynaska, { sekcia, nakup: '220' })

    // export filtra → úprava v Exceli (premenovanie a dve nové ceny, „Platí od“ sa nemení) → import
    await otvorSpravu(page, 'cennik', `?hladat=${encodeURIComponent(tag)}`)
    await pockajNaHydrataciu(page)
    await page.getByRole('button', { name: 'Import a export' }).click()
    const [subor] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Exportovať do Excelu (.xlsx)' }).click()])
    const zosit = new ExcelJS.Workbook()
    await zosit.xlsx.load(readFileSync(await subor.path()) as unknown as ArrayBuffer)
    const h = zosit.worksheets[0]!
    const hlavicka = (h.getRow(1).values as unknown[]).map((x) => String(x ?? ''))
    const stlpec = (nazov: string) => hlavicka.indexOf(nazov)
    h.eachRow((r, i) => {
      if (i === 1) return
      const n = String(r.getCell(stlpec('Názov')).value)
      expect(r.getCell(stlpec('Platí od')).value).toBe('2026-01-01')
      if (n === stary) {
        r.getCell(stlpec('Názov')).value = novy
        r.getCell(stlpec('Nákup / MJ')).value = 90
      }
      if (n === vynaska) r.getCell(stlpec('Nákup / MJ')).value = 240
    })
    await page.getByRole('button', { name: 'Import a export' }).click()
    await page.getByRole('menuitem', { name: 'Importovať z Excelu alebo CSV…' }).click()
    const panel = panelSpravy(page, 'Import z Excelu alebo CSV')
    await panel.getByLabel('Súbor cenníka').setInputFiles({ name: 'cennik-upraveny.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(await zosit.xlsx.writeBuffer()) })
    const nahlad = panel.locator('[data-rz="nahlad-importu"]')
    const pocet = (kluc: string) => nahlad.locator(`[data-pocet="${kluc}"] dd`)
    // bez ťuknutia ako doteraz: nová položka a zmenená cena
    await expect(pocet('nove')).toHaveText('1')
    await expect(pocet('zmenene')).toHaveText('1')
    const par = nahlad.locator('[data-rz="import-premenovania"] [data-premenovanie]')
    await expect(par).toHaveCount(1)
    await expect(par).toContainText(`Premenovať „${stary}“ na „${novy}“?`)
    await expect(par).toContainText('Bez premenovania pribudne')
    await expect(par).not.toHaveAttribute('data-zvolene', /.*/)
    await expect(nahlad.locator('[data-rz="import-nove"]')).toHaveCount(0)
    // zmenená cena s „Platí od“ z exportu platí od dnes
    const dnes = fd(datumOd(0))
    expect(await textBezNb(nahlad.locator('[data-rz="import-zmenene"]'))).toContain(`Cena (od ${dnes})`)
    // jedno tlačidlo: premenovať → počty sa prepnú; Vrátiť → späť
    await par.getByRole('button', { name: `Premenovať „${stary}“ na „${novy}“` }).click()
    await expect(par).toHaveAttribute('data-zvolene', 'true')
    await expect(par).toContainText(`„${stary}“ sa premenuje na „${novy}“.`)
    await expect(par).toContainText('Dlaždice, ktoré ju používajú, ju budú používať ďalej.')
    expect(await textBezNb(par)).toMatch(/nákup 80,00 €\s*→\s*na\s*nákup 90,00 €/)
    await expect(pocet('nove')).toHaveText('0')
    await expect(pocet('zmenene')).toHaveText('2')
    await par.getByRole('button', { name: /^Vrátiť/ }).click()
    await expect(pocet('nove')).toHaveText('1')
    await par.getByRole('button', { name: `Premenovať „${stary}“ na „${novy}“` }).click()
    await overBezPretecenia(page)
    await nahlad.getByRole('button', { name: 'Použiť import' }).click()
    await expect(panel.locator('[data-rz="vysledok-importu"] [role="status"]')).toHaveText(/^Import je hotový: 1\spremenovaná položka, 1\szmenená položka, 2\snové ceny\.$/)

    // v cenníku jedna položka s novým názvom (to isté id), stará nie je; história cien má dva dátumy
    const polozky = await sDatabazou(async (db) => (await db.execute<{ nazov: string }>(sql`select nazov from katalog_polozka where nazov like ${`${PREDPONA} Zakrývanie%${tag}`}`)).rows.map((r) => r.nazov))
    expect(polozky).toEqual([novy])
    const datumy = await sDatabazou(async (db) =>
      (await db.execute<{ d: string }>(sql`select c.platnost_od::text d from katalog_cena c join katalog_polozka k on k.id = c.katalog_polozka_id where k.nazov = ${vynaska} order by c.platnost_od`)).rows.map((r) => r.d),
    )
    expect(datumy).toEqual(['2026-01-01', datumOd(0)])
    expect(chyby).toEqual([])
  })
})
