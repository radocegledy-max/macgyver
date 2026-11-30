import { readFileSync } from 'node:fs'
import { sql } from 'drizzle-orm'
import type { Page } from '@playwright/test'
import { norm } from '../lib/kalkulacia/format.ts'
import { png } from '../lib/testy/obrazky.ts'
import { otvorStranku } from './priprava/hydratacia'
import { prihlasenyAko } from './priprava/k4'
import {
  datumOd,
  fd,
  otvorSpravu,
  overBezPretecenia,
  panelSpravy,
  sDatabazou,
  sledujChyby,
  textBezNb,
  unikni,
  upracCennik,
  zalozPolozkuCennika,
  znackaTestu,
} from './priprava/k4-sprava'
import { overModalnePotvrdenie } from './priprava/potvrdenie'
import { expect, test } from './priprava/test'

/**
 * Správa → Položky a ceny (Vzhľad B §4.7): hľadanie a filtre v jednom riadku (konfigurátor, sekcia; zobrazenie
 * a dodávateľ pod „Viac filtrov“) v adrese so Späť a stránkovaním v pätke boxu, založenie položky s cenou, nová cena
 * s platnosťou a história (za jedným klikom), zmena ceny zo zoznamu na dva kliky, súbežná zmena údajov, duplikovanie,
 * archivácia a obnova, zmazanie s modálnym potvrdením, hromadné akcie až po označení, Import a export v jednej ponuke
 * (náhľad importu), Rozpočtár iba číta, Čitateľ nemá prístup; rozloženie (jedna tabuľka v boxe s riadkami skupín,
 * posúva sa vo vlastnom boxe, klik na riadok otvorí panel, panel na mobile cez celú obrazovku). Test si položky
 * zakladá s predponou „E2E K4 Cenník“ a po sebe ich zmaže.
 */

const PREDPONA = 'E2E K4 Cenník'
const NB = ' '
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const znacka = () => znackaTestu(test.info().project.name)

test.beforeAll(() => upracCennik(PREDPONA))
test.afterAll(() => upracCennik(PREDPONA))

const rozsah = (page: Page) => page.locator('[data-rz="rozsah-cennika"]')
const tabulka = (page: Page) => page.getByRole('table', { name: 'Položky cenníka podľa konfigurátora a sekcie' })
const panel = (page: Page, nadpis?: string | RegExp) => panelSpravy(page, nadpis)
const riadok = (page: Page, nazov: string) => tabulka(page).getByRole('row').filter({ has: page.getByRole('rowheader', { name: new RegExp(`^${unikni(nazov)}`) }) })
const historia = (page: Page) => panel(page).locator('[data-rz="historia-cien"] tbody tr[data-cena]')
const hladat = (page: Page) => page.getByRole('searchbox', { name: /Hľadať v cenníku/ })
const oznam = (page: Page) => page.locator('[data-rz="oznam-cennika"]')

/** Otvorí „Viac filtrov“ (ak je zbalené). */
async function viacFiltrov(page: Page) {
  const tlacidlo = page.locator('[data-rz="viac-filtrov"]')
  if ((await tlacidlo.getAttribute('aria-expanded')) !== 'true') await tlacidlo.click()
  await expect(tlacidlo).toHaveAttribute('aria-expanded', 'true')
}

/** V paneli položky rozbalí „Zmeniť cenu“ / „Doplniť cenu“ a „História cien“. */
async function rozbalCenu(page: Page) {
  for (const nazov of [/^(Zmeniť|Doplniť) cenu/, /^História cien/]) {
    const t = panel(page).getByRole('button', { name: nazov })
    if ((await t.getAttribute('aria-expanded')) !== 'true') await t.click()
  }
}

/** Ponuka „Import a export“ v hlavičke a jej položka. */
async function importExport(page: Page, polozka: string | RegExp) {
  await page.getByRole('button', { name: /^(Import a export|Export)$/ }).click()
  await page.getByRole('menuitem', { name: polozka }).click()
}

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('filtre v jednom riadku a „Viac filtrov“ v adrese: Späť, priamy odkaz, stránkovanie, zrušenie filtrov', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    // počty z dát (vzor + položky, ktoré pridalo naplnenie konfigurátora 07 – docs/KOLO-K17.md K4), nie napevno
    const okna = await sDatabazou(async (db) => (await db.execute<{ nazov: string; sekcia: string }>(sql`select nazov, sekcia from katalog_polozka where modul_kod = 'okna' and aktivna`)).rows)
    const plastove = okna.filter((p) => p.sekcia === 'Materiál a montáž' && norm(p.nazov).includes('plastove')).length
    const polozky = (n: number) => new RegExp(`^${n}\\spolož(ka|ky|iek)$`)
    await otvorSpravu(page, 'cennik')
    await expect(rozsah(page)).toHaveText(/^1–50 z \d+\spoložiek$/)
    const konfigurator = page.getByLabel('Konfigurátor', { exact: true })
    await expect(konfigurator.locator('option', { hasText: new RegExp(`^07 Okná \\(${okna.length}\\)$`) })).toHaveCount(1)
    // sekcia sa ukáže až po výbere konfigurátora; dodávateľ a zobrazenie sú za „Viac filtrov“
    await expect(page.getByLabel('Sekcia', { exact: true })).toHaveCount(0)
    await expect(page.getByLabel('Dodávateľ', { exact: true })).toBeHidden()

    await konfigurator.selectOption('okna')
    await expect(page).toHaveURL(/\/sprava\/cennik\?modul=okna$/)
    await expect(rozsah(page)).toHaveText(polozky(okna.length))
    await expect(tabulka(page).getByRole('rowheader', { name: /Okná/ })).toBeVisible()
    await page.getByLabel('Sekcia', { exact: true }).selectOption('Materiál a montáž')
    await expect(page).toHaveURL(/modul=okna&sekcia=Materi%C3%A1l\+a\+mont%C3%A1%C5%BE$/)

    // hľadanie bez diakritiky; zobrazenie „Bez ceny“ pod „Viac filtrov“; Späť vráti predchádzajúci stav
    await hladat(page).fill('plastove')
    await expect(page).toHaveURL(/hladat=plastove/)
    await expect(rozsah(page)).toHaveText(polozky(plastove))
    // „plastove“ nájde aj balkónové dvere 07 (nie sú „Plastové okno“) – riadky podľa začiatku „Plastové“
    await expect(riadok(page, 'Plastové')).toHaveCount(plastove)
    await viacFiltrov(page)
    await page.getByRole('group', { name: 'Zobraziť' }).getByRole('button', { name: /^Bez ceny/ }).click()
    await expect(page).toHaveURL(/zobrazit=bez-ceny/)
    await expect(page.locator('[data-rz="prazdny-cennik"]')).toContainText('„plastove“ sa v cenníku nenašlo')
    // zvolený skrytý filter drží „Viac filtrov“ otvorené s počtom
    await expect(page.locator('[data-rz="viac-filtrov"]')).toContainText('1')
    await page.goBack()
    await expect(page).not.toHaveURL(/zobrazit=/)
    await expect(rozsah(page)).toHaveText(polozky(plastove))

    // dodávateľ „bez dodávateľa“ a zrušenie filtrov
    await viacFiltrov(page)
    await page.getByLabel('Dodávateľ', { exact: true }).selectOption('bez')
    await expect(page).toHaveURL(/dodavatel=bez/)
    await page.getByRole('button', { name: 'Zrušiť filtre' }).first().click()
    await expect(page).toHaveURL(/\/sprava\/cennik$/)
    await expect(hladat(page)).toHaveValue('')
    await expect(konfigurator).toHaveValue('')

    // priamy odkaz s filtrami
    await otvorSpravu(page, 'cennik', '?modul=okna&hladat=plast')
    await expect(konfigurator).toHaveValue('okna')
    await expect(hladat(page)).toHaveValue('plast')
    await expect(rozsah(page)).toHaveText(polozky(okna.filter((p) => norm(p.nazov).includes('plast')).length))

    // „67 bez ceny“ v súhrne prepne zobrazenie
    await otvorSpravu(page, 'cennik')
    await page.locator('[data-rz="suhrn-cennika"]').getByRole('button', { name: /bez ceny/ }).click()
    await expect(page).toHaveURL(/zobrazit=bez-ceny/)

    // stránkovanie (odkazy) a Späť
    await otvorSpravu(page, 'cennik')
    const strany = page.getByRole('navigation', { name: 'Strany cenníka' })
    await strany.getByRole('link', { name: 'Strana 2' }).click()
    await expect(page).toHaveURL(/strana=2$/)
    await expect(rozsah(page)).toHaveText(/^51–100 z/)
    await expect(strany.getByRole('link', { name: 'Strana 2' })).toHaveAttribute('aria-current', 'page')
    await page.goBack()
    await expect(rozsah(page)).toHaveText(/^1–50 z/)
    expect(chyby).toEqual([])
  })

  test('založenie položky s cenou, nová cena s platnosťou a história, zmena ceny zo zoznamu na dva kliky', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    const nazov = `${PREDPONA} Dlažba ${znacka()}`
    await otvorSpravu(page, 'cennik')
    const pridat = page.getByRole('button', { name: 'Pridať položku' })
    await pridat.click()
    await expect(panel(page, 'Nová položka')).toBeVisible()
    await expect(panel(page).getByLabel('Názov položky', { exact: true })).toBeFocused()

    // chyby pri poliach pred odoslaním
    await panel(page).getByRole('button', { name: 'Pridať do cenníka' }).click()
    await expect(panel(page).getByLabel('Názov položky', { exact: true })).toHaveAttribute('aria-invalid', 'true')
    await expect(panel(page).getByText('Zadajte názov položky.')).toBeVisible()

    await panel(page).getByLabel('Názov položky', { exact: true }).fill(nazov)
    await panel(page).getByLabel('Konfigurátor', { exact: true }).selectOption('podlaha')
    await panel(page).getByLabel('MJ', { exact: true }).selectOption('m²')
    await panel(page).getByLabel('Výrobca', { exact: true }).fill('Rako')
    await panel(page).getByLabel('Nákup / m²', { exact: true }).fill('20')
    await expect(panel(page).getByText(/Predaj bude .* pri prirážke/)).toBeVisible()
    await panel(page).getByRole('button', { name: 'Pridať do cenníka' }).click()

    // panel ukáže založenú položku: cena hore, „Zmeniť cenu“ a história za jedným klikom
    await expect(panel(page, nazov)).toBeVisible()
    await expect(page).toHaveURL(/polozka=[0-9a-f-]{36}/)
    const suhrn = panel(page).locator('[data-rz="suhrn-ceny"]')
    await expect(suhrn).toContainText('Predaj / MJ pri prirážke')
    expect(await textBezNb(suhrn)).toContain('20,00 €')
    await expect(panel(page).getByLabel('Nákup / m²', { exact: true })).toBeHidden()
    await rozbalCenu(page)
    await expect(historia(page)).toHaveCount(1)
    await expect(historia(page).first()).toHaveAttribute('data-platna', 'true')

    // nová cena dnes; neplatná suma → chyba pri poli
    const nakup = panel(page).getByLabel('Nákup / m²', { exact: true })
    await nakup.fill('abc')
    await panel(page).getByRole('button', { name: 'Uložiť cenu' }).click()
    await expect(nakup).toHaveAttribute('aria-invalid', 'true')
    await nakup.fill('22,5')
    await panel(page).getByRole('button', { name: 'Uložiť cenu' }).click()
    await expect(panel(page).getByText(`Nová cena je uložená a platí od ${fd(datumOd(0))}.`)).toBeVisible()
    await expect(historia(page)).toHaveCount(2)
    expect(await textBezNb(historia(page).first())).toContain('22,50 €')

    // budúca cena: D. M. RRRR, neplatný dátum s hláškou
    const buduca = datumOd(30)
    const platiOd = panel(page).getByLabel('Platí od', { exact: true })
    await expect(platiOd).toHaveValue(fd(datumOd(0)))
    await panel(page).getByLabel('Nákup / m²', { exact: true }).fill('25')
    await platiOd.fill('31.2.2027')
    await platiOd.press('Tab')
    await expect(platiOd).toHaveAttribute('aria-invalid', 'true')
    const [rok, mesiac, den] = buduca.split('-').map(Number)
    await platiOd.fill(`${den}.${mesiac}.${rok}`)
    await platiOd.press('Tab')
    await expect(platiOd).toHaveValue(fd(buduca))
    await panel(page).getByLabel('Zdroj (nepovinné)', { exact: true }).fill('cenník 2027')
    await panel(page).getByRole('button', { name: 'Uložiť cenu' }).click()
    await expect(panel(page).getByText(`Nová cena je uložená a začne platiť ${fd(buduca)}.`)).toBeVisible()
    await expect(historia(page)).toHaveCount(3)
    await expect(historia(page).first()).toContainText('začne platiť')
    // zdroj a autor ceny sú druhý riadok záznamu (tabuľka sa zmestí do panela)
    await expect(historia(page).first().locator('xpath=following-sibling::tr[1]')).toContainText('cenník 2027')
    await expect(historia(page).nth(1)).toHaveAttribute('data-platna', 'true')
    await expect(suhrn).toContainText(`Od ${fd(buduca)} platí nová cena`)

    // Esc zavrie panel, adresa bez položky, focus späť na „Pridať položku“
    await page.keyboard.press('Escape')
    await expect(panel(page)).toBeHidden()
    await expect(page).not.toHaveURL(/polozka=/)
    await expect(pridat).toBeFocused()

    // zmena ceny zo zoznamu: klik na predaj → „Zmeniť cenu“ je otvorené, pole ceny má focus → Enter
    await hladat(page).fill(nazov)
    await expect(rozsah(page)).toHaveText(/^1\spoložka$/)
    await expect(riadok(page, nazov)).toContainText('Rako')
    await riadok(page, nazov).getByRole('button', { name: /zmeniť cenu/ }).click()
    await expect(panel(page).getByLabel('Nákup / m²', { exact: true })).toBeFocused()
    await page.keyboard.type('30')
    await page.keyboard.press('Enter')
    await expect(panel(page).getByText(/Nová cena je uložená/)).toBeVisible()
    // Späť v prehliadači zavrie panel (otvorenie pridalo záznam histórie); zoznam má novú cenu
    await page.goBack()
    await expect(panel(page)).toBeHidden()
    await expect(page).toHaveURL(/hladat=/)
    await expect(riadok(page, nazov)).toContainText(`30,00${NB}€`)
    expect(chyby).toEqual([])
  })

  test('úprava údajov so súbežnou zmenou, duplikovanie, archivácia a obnova', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    const tag = znacka()
    const nazov = `${PREDPONA} Lišta ${tag}`
    const id = await zalozPolozkuCennika(nazov, { nakup: '8' })
    await otvorSpravu(page, 'cennik', `?polozka=${id}`)
    await expect(panel(page, nazov)).toBeVisible()
    await expect(panel(page).locator('[data-rz="pouzitie-polozky"]')).toContainText('Zatiaľ nie je v žiadnej zákazke')

    // kód, ktorý už má iná položka → hláška servera pri poli Kód
    await zalozPolozkuCennika(`${PREDPONA} Iná ${tag}`, { kod: `E2E-DUP-${tag}` })
    const udaje = panel(page).getByRole('form', { name: 'Údaje položky' })
    const kod = udaje.getByLabel('Kód v cenníku', { exact: true })
    await kod.fill(`E2E-DUP-${tag}`)
    await udaje.getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(udaje.getByText(`Kód „E2E-DUP-${tag}“ už má položka cenníka „${PREDPONA} Iná ${tag}“.`)).toBeVisible()
    await expect(kod).toHaveAttribute('aria-invalid', 'true')

    await kod.fill(`E2E-${tag}`)
    await udaje.getByLabel('Interná poznámka', { exact: true }).fill('Iba pre nás')
    await udaje.getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(udaje.getByText('Údaje položky sú uložené.')).toBeVisible()

    // súbežná zmena: niekto iný medzitým položku premenoval
    await sDatabazou((db) => db.execute(sql`update katalog_polozka set nazov = ${`${nazov} B`} where id = ${id}`))
    await udaje.getByLabel('Interná poznámka', { exact: true }).fill('Moja zmena')
    await udaje.getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(udaje.getByText(/medzitým zmenil/)).toBeVisible()
    await udaje.getByRole('button', { name: 'Načítať aktuálne údaje' }).click()
    await expect(panel(page, `${nazov} B`)).toBeVisible()
    await expect(udaje.getByLabel('Názov položky', { exact: true })).toHaveValue(`${nazov} B`)
    await expect(udaje.getByLabel('Interná poznámka', { exact: true })).toHaveValue('Iba pre nás')

    // duplikovať → panel kópie s focusom v názve
    await panel(page).getByRole('button', { name: 'Duplikovať' }).click()
    await expect(panel(page, `${nazov} B (kópia)`)).toBeVisible()
    await expect(panel(page).getByRole('form', { name: 'Údaje položky' }).getByLabel('Názov položky', { exact: true })).toBeFocused()

    // archivovať a obnoviť
    await panel(page).getByRole('button', { name: 'Archivovať' }).click()
    await expect(panel(page).getByText(/Položka je archivovaná/)).toBeVisible()
    await expect(panel(page).getByText('archivovaná – konfigurátor ju neponúka')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(panel(page)).toBeHidden()
    await hladat(page).fill(`Lišta ${tag}`)
    await expect(rozsah(page)).toHaveText(/^1\spoložka$/)
    await viacFiltrov(page)
    await page.getByRole('group', { name: 'Zobraziť' }).getByRole('button', { name: /^Archív/ }).click()
    await expect(rozsah(page)).toHaveText(/^1\spoložka$/)
    await riadok(page, `${nazov} B (kópia)`).getByRole('button', { name: `${nazov} B (kópia)`, exact: true }).click()
    await panel(page).getByRole('button', { name: 'Obnoviť' }).click()
    await expect(panel(page).getByText(/Položka je obnovená/)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-rz="prazdny-cennik"]')).toBeVisible()
    expect(chyby).toEqual([])
  })

  test('zmazanie položky: potvrdenie je modálne, Esc aj Nechať zavrú iba potvrdenie (panel ostane) a vrátia focus na „Zmazať“', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    const nazov = `${PREDPONA} Zmazanie ${znacka()}`
    const id = await zalozPolozkuCennika(nazov, { nakup: '5' })
    await otvorSpravu(page, 'cennik', `?polozka=${id}`)
    await expect(panel(page, nazov)).toBeVisible()
    const akcie = panel(page).locator('[data-rz="akcie-polozky"]')
    const zmazat = akcie.getByRole('button', { name: 'Zmazať', exact: true })
    await zmazat.click()
    const potvrdenie = akcie.getByRole('alertdialog')
    await overModalnePotvrdenie(page, potvrdenie, {
      nazov: `Zmazať položku „${nazov}“ natrvalo aj s históriou cien?`,
      popis: 'Nepoužíva ju žiadna zákazka ani zostava. Ak ju chcete iba skryť, archivujte ju.',
      tlacidla: ['Zmazať natrvalo', 'Nechať'],
    })
    await page.keyboard.press('Escape')
    await expect(potvrdenie).toHaveCount(0)
    await expect(panel(page)).toBeVisible()
    await expect(zmazat).toBeFocused()
    await zmazat.click()
    await potvrdenie.getByRole('button', { name: 'Nechať' }).click()
    await expect(potvrdenie).toHaveCount(0)
    await expect(zmazat).toBeFocused()
    await zmazat.click()
    await potvrdenie.getByRole('button', { name: 'Zmazať natrvalo' }).click()
    await expect(panel(page)).toBeHidden()
    const zvysne = await sDatabazou((db) => db.execute<{ n: number }>(sql`select count(*)::int as n from katalog_polozka where id = ${id}`))
    expect(zvysne.rows[0]?.n).toBe(0)
    expect(chyby).toEqual([])
  })

  test('hromadné akcie až po označení: zmena ceny o % s náhľadom, presun do sekcie, archivácia s vrátením', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    const tag = znacka()
    await zalozPolozkuCennika(`${PREDPONA} Hromadne A ${tag}`, { nakup: '10' })
    await zalozPolozkuCennika(`${PREDPONA} Hromadne B ${tag}`, { nakup: '20' })
    await zalozPolozkuCennika(`${PREDPONA} Hromadne C ${tag}`, { nakup: null })
    await otvorSpravu(page, 'cennik', `?hladat=${tag}`)
    await expect(rozsah(page)).toHaveText(/^3\spoložky$/)
    const pas = page.locator('[data-rz="hromadne-akcie"]')
    await expect(pas).toHaveCount(0)
    await tabulka(page).getByRole('checkbox', { name: 'Vybrať všetky položky na strane' }).check()
    await expect(pas.getByRole('heading', { name: /Vybrané: 3\spoložky/ })).toBeVisible()

    await pas.getByRole('button', { name: 'Zmeniť cenu o %' }).click()
    await pas.getByRole('textbox', { name: 'Zmena ceny' }).fill('10')
    const nahlad = pas.locator('[data-rz="nahlad-zmeny-cien"]')
    await expect(nahlad).toContainText('Zmení sa cena 2 položiek')
    await expect(nahlad).toContainText(/1\spoložka bez ceny sa preskočí/)
    await pas.getByRole('button', { name: 'Zmeniť ceny' }).click()
    await expect(oznam(page)).toContainText(`Nová cena platí od ${fd(datumOd(0))} pri 2 položkách.`)
    await expect(riadok(page, `${PREDPONA} Hromadne A ${tag}`)).toContainText(`11,00${NB}€`)
    await expect(riadok(page, `${PREDPONA} Hromadne B ${tag}`)).toContainText(`22,00${NB}€`)

    await tabulka(page).getByRole('checkbox', { name: 'Vybrať všetky položky na strane' }).check()
    await pas.getByRole('button', { name: 'Presunúť do sekcie' }).click()
    await pas.getByLabel('Sekcia', { exact: true }).selectOption({ label: 'Vlastná sekcia…' })
    await pas.getByLabel('Názov sekcie', { exact: true }).fill(`${PREDPONA} sekcia`)
    await pas.getByRole('button', { name: /^Presunúť 3/ }).click()
    await expect(oznam(page)).toContainText(`Do sekcie „${PREDPONA} sekcia“ sa presunulo: 3`)
    // riadok skupiny: „05 Podlaha · <sekcia> · 3“ (podfarbený riadok tabuľky)
    await expect(tabulka(page).getByRole('rowheader', { name: new RegExp(`Podlaha\\s*·\\s*${PREDPONA} sekcia · 3`) })).toBeVisible()

    await tabulka(page).getByRole('checkbox', { name: 'Vybrať všetky položky na strane' }).check()
    await pas.getByRole('button', { name: 'Archivovať' }).click()
    await expect(oznam(page)).toContainText(/Archivované: 3\spoložky/)
    await expect(page.locator('[data-rz="prazdny-cennik"]')).toBeVisible()
    await oznam(page).getByRole('button', { name: 'Vrátiť' }).click()
    await expect(oznam(page)).toContainText('Vrátené.')
    await expect(rozsah(page)).toHaveText(/^3\spoložky$/)
    expect(chyby).toEqual([])
  })

  test('Import a export v jednej ponuke: export XLSX a CSV filtra, vzor a import s náhľadom', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    const tag = znacka()
    const kod = `E2E-IMP-${tag}`
    await zalozPolozkuCennika(`${PREDPONA} Import ${tag}`, { nakup: '10', kod })
    await otvorSpravu(page, 'cennik', `?hladat=${tag}`)

    const [xlsx] = await Promise.all([page.waitForEvent('download'), importExport(page, 'Exportovať do Excelu (.xlsx)')])
    expect(xlsx.suggestedFilename()).toMatch(/^cennik-\d{4}-\d{2}-\d{2}\.xlsx$/)
    expect(readFileSync(await xlsx.path()).subarray(0, 2).toString()).toBe('PK')
    const [csv] = await Promise.all([page.waitForEvent('download'), importExport(page, /^Exportovať do CSV/)])
    const riadky = readFileSync(await csv.path(), 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/)
    expect(riadky[0]).toContain('Názov')
    expect(riadky).toHaveLength(2)
    expect(riadky[1]).toContain(kod)

    // vzor z ponuky sa dá hneď načítať bez chýb; jeho dva ukážkové riadky náhľad vynechá s vetou (k23 b-C6)
    const [vzor] = await Promise.all([page.waitForEvent('download'), importExport(page, 'Stiahnuť vzor importu')])
    expect(vzor.suggestedFilename()).toBe('cennik-vzor-importu.xlsx')
    await importExport(page, 'Importovať z Excelu alebo CSV…')
    await expect(panel(page, 'Import z Excelu alebo CSV')).toBeVisible()
    const pole = panel(page).getByLabel('Súbor cenníka')
    await expect(pole).toHaveAttribute('type', 'file')
    await pole.setInputFiles({ name: vzor.suggestedFilename(), mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: readFileSync(await vzor.path()) })
    const nahlad = panel(page).locator('[data-rz="nahlad-importu"]')
    await expect(nahlad.locator('[data-pocet="nove"] dd')).toHaveText('0')
    await expect(nahlad.locator('[data-rz="ukazky-importu"]')).toHaveText(/^Toto sú ukážkové riadky zo vzoru – nepridajú sa: .+ \(ukážka\), .+ \(ukážka\)\.$/)
    await expect(nahlad.locator('[data-rz="import-chybne"]')).toHaveCount(0)
    await panel(page).getByRole('button', { name: 'Vybrať iný súbor' }).click()

    const subor = [
      'Kód;Názov;Konfigurátor;MJ;Nákup / MJ;Dodávateľ',
      `${kod};${PREDPONA} Import ${tag};Podlaha;m2;12,5;`,
      `;${PREDPONA} Nová ${tag};Podlaha;m2;7,9;`,
      `;${PREDPONA} Zlá ${tag};Neexistuje;ks;1;`,
      `;${PREDPONA} S dodávateľom ${tag};Podlaha;ks;3;${PREDPONA} Dodávateľ ${tag}`,
    ].join('\r\n')
    await panel(page)
      .getByLabel('Súbor cenníka')
      .setInputFiles({ name: `cennik-${tag}.csv`, mimeType: 'text/csv', buffer: Buffer.from(`﻿${subor}\r\n`, 'utf8') })
    await expect(nahlad).toBeVisible()
    await expect(nahlad.locator('[data-pocet="zmenene"] dd')).toHaveText('1')
    await expect(nahlad.locator('[data-pocet="nove"] dd')).toHaveText('2')
    await expect(nahlad.locator('[data-pocet="chybne"] dd')).toHaveText('1')
    await expect(nahlad.locator('[data-rz="import-chybne"]')).toContainText('Neexistuje')
    expect(await textBezNb(nahlad.locator('[data-rz="import-zmenene"]'))).toMatch(/nákup 10,00 €\s*→\s*na\s*nákup 12,50 €/)
    await expect(nahlad.locator('[data-rz="import-dodavatelia"]')).toContainText(`${PREDPONA} Dodávateľ ${tag}`)
    await nahlad.getByRole('button', { name: 'Použiť import' }).click()
    await expect(panel(page).locator('[data-rz="vysledok-importu"] [role="status"]')).toHaveText(/^Import je hotový: 2\snové položky, 1\szmenená položka/)
    await page.keyboard.press('Escape')
    await otvorSpravu(page, 'cennik', `?hladat=${tag}`)
    await expect(riadok(page, `${PREDPONA} Import ${tag}`)).toContainText(`12,50${NB}€`)
    await expect(riadok(page, `${PREDPONA} Nová ${tag}`)).toHaveCount(1)
    await expect(riadok(page, `${PREDPONA} S dodávateľom ${tag}`)).toContainText(`${PREDPONA} Dodávateľ ${tag}`)
    expect(chyby).toEqual([])
  })

  test('obrázok položky: nahratie, náhľad v zozname, výmena, odstránenie; nesprávny súbor dostane hlášku', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    const nazov = `${PREDPONA} Obrázok ${znacka()}`
    const id = await zalozPolozkuCennika(nazov, { nakup: '9' })
    await otvorSpravu(page, 'cennik', `?polozka=${id}`)
    const obrazok = panel(page).locator('[data-rz="obrazok-polozky"]')
    await expect(obrazok.getByRole('heading', { name: 'Obrázok' })).toBeVisible()

    const subor = obrazok.locator('input[type="file"]')
    const hlaska = obrazok.getByRole('status')

    // typ rozhodne obsah, nie prípona: HTML s príponou .png aj SVG dostanú hlášku, nič sa neuloží
    await subor.setInputFiles({ name: 'fotka.png', mimeType: 'image/png', buffer: Buffer.from('<!doctype html><html><body></body></html>') })
    await expect(hlaska).toHaveText('Obrázok musí byť JPEG, PNG alebo WebP. Iný súbor sa do cenníka nahrať nedá.')
    await subor.setInputFiles({ name: 'logo.png', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') })
    await expect(hlaska).toHaveText('Obrázok SVG sa z bezpečnostných dôvodov nahrať nedá. Uložte ho ako PNG alebo JPEG.')

    // platný PNG cez „Nahrať obrázok“ → uložený, náhľad v paneli aj v riadku zoznamu
    const KRESLO = png(640, 480, (x, y) => [40 + (x % 200), 80 + (y % 150), 200, 255])
    const [vyberSuboru] = await Promise.all([page.waitForEvent('filechooser'), obrazok.getByRole('button', { name: 'Nahrať obrázok', exact: true }).click()])
    await vyberSuboru.setFiles({ name: 'dlazba.png', mimeType: 'image/png', buffer: KRESLO })
    await expect(hlaska).toHaveText('Obrázok je uložený – konfigurátor ho ukáže pri položke.')
    await expect(obrazok.locator('[data-rz="udaje-obrazka"]')).toHaveText(/^640 × 480 px · PNG · \d+ kB$/)
    await expect(obrazok.locator('[data-rz="nahlad-obrazka"] img')).toBeVisible()
    await expect(obrazok.getByRole('button', { name: 'Vymeniť obrázok' })).toBeVisible()
    await page.keyboard.press('Escape')
    await otvorSpravu(page, 'cennik', `?hladat=${encodeURIComponent(nazov)}`)
    await expect(riadok(page, nazov).locator('[data-rz="nahlad-obrazka"] img')).toBeVisible()

    // výmena a odstránenie
    await riadok(page, nazov).getByRole('button', { name: nazov, exact: true }).click()
    await subor.setInputFiles({ name: 'iny.png', mimeType: 'image/png', buffer: png(320, 240) })
    await expect(hlaska).toHaveText('Obrázok je vymenený.')
    await obrazok.getByRole('button', { name: /Odstrániť obrázok/ }).click()
    await expect(hlaska).toHaveText('Obrázok je odstránený.')
    await expect(obrazok.locator('[data-rz="nahlad-obrazka"]')).toHaveCount(0)
    expect(chyby).toEqual([])
  })

  test('rozloženie: jedna tabuľka v boxe s hlavičkou a riadkami skupín, posun vo vlastnom boxe s názvom vľavo, klik na riadok otvorí panel; panel na mobile cez celú šírku', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorSpravu(page, 'cennik')
    await expect(tabulka(page)).toBeVisible()
    await overBezPretecenia(page)
    const sirka = page.viewportSize()?.width ?? 0
    // Vzhľad B: box s rámikom a polomerom 12 px, hlavička `hlavicka` so štítkami verzálkami, rozsah a stránkovanie v pätke boxu
    const obal = page.getByRole('region', { name: 'Tabuľka položiek cenníka' }).locator('..')
    expect(await obal.evaluate((el) => getComputedStyle(el).borderRadius)).toBe('12px')
    const stitok = tabulka(page).getByRole('columnheader', { name: 'Položka' })
    expect(await stitok.evaluate((el) => [getComputedStyle(el).textTransform, getComputedStyle(el).fontSize, getComputedStyle(el).backgroundColor])).toEqual([
      'uppercase',
      '11px',
      'rgb(250, 250, 253)',
    ])
    await expect(obal.getByRole('navigation', { name: 'Strany cenníka' })).toBeVisible()
    await expect(obal.locator('[data-rz="rozsah-cennika"]')).toHaveText(/^1–50 z/)
    // riadok skupiny je riadok tabuľky (konfigurátor · sekcia · počet), nie voľný text
    await expect(tabulka(page).locator('tbody').first().locator('tr').first().getByRole('rowheader')).toHaveText(/^01\s*Stavba – práca\s*·\s*.+·\s*\d+/)
    if (sirka < 768) {
      // tabuľka je širšia ako okno a posúva sa vo vlastnom boxe (región s názvom)
      const box = page.getByRole('region', { name: 'Tabuľka položiek cenníka' })
      const [sirkaBoxu, obsah] = await box.evaluate((el) => [el.clientWidth, el.scrollWidth])
      expect(obsah).toBeGreaterThan(sirkaBoxu as number)
      await box.evaluate((el) => el.scrollTo({ left: 400 }))
      // prvý stĺpec (názov) ostáva viditeľný
      const nazov = tabulka(page).getByRole('rowheader').filter({ has: page.getByRole('button') }).first()
      const b = await nazov.boundingBox()
      expect(b && b.x >= 0 && b.x < sirka).toBe(true)
    }
    // klik kamkoľvek do riadku (bunka MJ – Platí od je v úzkom boxe pod názvom, kolo k20 C8) otvorí panel položky
    const prvy = tabulka(page).locator('tbody tr[data-polozka]').first()
    const nazovPrvej = (await prvy.getByRole('rowheader').getByRole('button').first().textContent()) ?? ''
    await prvy.locator('td').nth(1).click()
    await expect(panel(page, nazovPrvej.trim())).toBeVisible()
    const box = await panel(page).locator(':scope > div').boundingBox()
    if (sirka < 768) expect(Math.round(box?.width ?? 0)).toBe(sirka)
    else expect(Math.round(box?.width ?? 0)).toBeLessThanOrEqual(480)
    await page.keyboard.press('Escape')
    await expect(panel(page)).toBeHidden()
    expect(chyby).toEqual([])
  })
})

test.describe('Rozpočtár', () => {
  test.use(prihlasenyAko('rozpoctar'))

  test('vidí položky aj nákup a históriu cien, export smie, ale nič nemení', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    await otvorSpravu(page, 'cennik')
    await expect(page.locator('[data-rz="suhrn-cennika"]')).toContainText('iba na čítanie')
    await expect(page.getByRole('button', { name: 'Pridať položku' })).toHaveCount(0)
    await expect(page.getByRole('checkbox')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /zmeniť cenu|Doplniť cenu/ })).toHaveCount(0)
    await expect(tabulka(page).getByRole('columnheader', { name: 'Nákup / MJ' })).toBeVisible()

    await tabulka(page).getByRole('rowheader').filter({ has: page.getByRole('button') }).first().getByRole('button').click()
    await expect(panel(page)).toBeVisible()
    await expect(panel(page).locator('[data-rz="suhrn-ceny"]')).toContainText('Nákup / MJ')
    await expect(panel(page).getByRole('button', { name: /^(Zmeniť|Doplniť) cenu/ })).toHaveCount(0)
    await panel(page).getByRole('button', { name: /^História cien/ }).click()
    await expect(historia(page).first()).toBeVisible()
    await expect(panel(page).getByText('Cenník upravuje administrátor.')).toBeVisible()
    await expect(panel(page).getByRole('textbox')).toHaveCount(0)
    await expect(panel(page).getByRole('button', { name: /Uložiť|Duplikovať|Archivovať/ })).toHaveCount(0)
    await page.keyboard.press('Escape')

    // ponuka „Export“ bez importu
    await page.getByRole('button', { name: 'Export', exact: true }).click()
    await expect(page.getByRole('menuitem', { name: /Importovať/ })).toHaveCount(0)
    const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /^Exportovať do CSV/ }).click()])
    expect(csv.suggestedFilename()).toMatch(/\.csv$/)
    // adresa novej položky Rozpočtárovi panel neotvorí
    await otvorSpravu(page, 'cennik', '?polozka=nova')
    await expect(panel(page)).toHaveCount(0)
    expect(chyby).toEqual([])
  })
})

test.describe('Len na čítanie', () => {
  test.use(prihlasenyAko('citatel'))

  test('Položky a ceny nevidí: „Nemáte oprávnenie“, bez tabuľky', async ({ page }) => {
    iba1440()
    const odpoved = await otvorStranku(page, '/sprava/cennik')
    expect(odpoved?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: 'Položky a ceny' })).toBeVisible()
    await expect(page.getByText('Nemáte oprávnenie')).toBeVisible()
    await expect(page.getByRole('table')).toHaveCount(0)
  })
})
