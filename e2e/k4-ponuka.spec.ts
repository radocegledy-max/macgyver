import { pct } from '../lib/kalkulacia/format.ts'
import type { Rozpocet } from '../lib/kalkulacia/typy.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { zostavHlavicku, zostavPonuku } from '../lib/klient/zostav.ts'
import { bezUdajov, najdiZakazane, normalizujText, textyUdajov, zakazanePodoby } from '../lib/testy/strazca.ts'
import { nastavFirmuAPonuku, obnovNastavenia, odosliPoslednuVerziu } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { cakajNaUlozenie, hornaLista, krokVPase, nazovZakazky, prihlasenyAko, upracZakazky, vratitZmenu, zalozZakazku } from './priprava/k4'
import {
  akcieKonfiguratora,
  BEZ_UPOZORNENI,
  bezVodorovnehoPosuvu,
  nastavSplatky,
  nastavUdajeFirmy,
  otvorPonuku,
  otvorTextyKonfiguratora,
  ponuka,
  sledujChyby,
  suma,
  textPdf,
  vysledokZakazky,
  zalozZakazkuPonuky,
} from './priprava/k4-ponuka'
import { polozkaStavby, zalozSVolbami, zalozVzorSVolbami } from './priprava/k7-integracie'
import { overModalnePotvrdenie } from './priprava/potvrdenie'
import { expect, test } from './priprava/test'

/**
 * Krok 4 – Ponuka (Vzhľad B §4.5, Koncept 3 §4.5): tabuľka konfigurátorov s položkami a súčty v jednom boxe (= engine
 * nad uloženým rozpočtom), vpravo od 1 280 px boxy Kontrola pred odoslaním a Odoslanie,
 * vypnutie a zapnutie konfigurátora, interné údaje pod prepínačom (pamätá si ich prehliadač) a zmena prirážky, DPH
 * zákazky, kontrola pred odoslaním s opravou každého nálezu, texty ponuky (poznámky, termín, splátky), náhľad pre
 * klienta bez interných údajov, odoslanie s potvrdením (uzamknutá verzia je presná kópia aj po zmene firmy), nová
 * verzia, vydané ponuky, Čitateľ, klávesnica, presmerovanie /zhrnutie. Zákazky sa pripravujú v databáze (kópia vzoru),
 * skladanie sa nepoužíva. Projekty desk-1440 a mobil-390 (funkčné toky, ktoré nezávisia od šírky, iba desk-1440).
 */

const ZAKLAD = 'K4 ponuka'
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok nezávisí od šírky okna')

/** Dodávatelia a interné poznámky vzoru – v náhľade ani PDF nesmú byť (R40). */
const INTERNE_TEXTY = ['Majer', 'SECAM', 'MVBB', 'casca', 'bezpecnostne dvere', 'potrebne zabezpecit dopravu']
// dve rôzne PNG 1 × 1 (logo pred a po výmene)
const LOGO_A = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
const LOGO_B = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const FIRMA_A = { firmaNazov: 'Pôvodná firma s. r. o.', firmaAdresa: 'Pôvodná 1, 811 01 Bratislava', firmaIco: '11111111', firmaLogo: LOGO_A, ponukaUvod: 'Úvod pôvodnej ponuky.', ponukaZaver: 'Záver pôvodnej ponuky.', ponukaPlatnostDni: 14 }
const FIRMA_B = { firmaNazov: 'Nová firma a. s.', firmaAdresa: 'Nová 9, 040 01 Košice', firmaIco: '22222222', firmaLogo: LOGO_B, ponukaUvod: 'Úvod novej ponuky.', ponukaZaver: 'Záver novej ponuky.', ponukaPlatnostDni: 45 }

let chyby: string[] = []
test.beforeEach(({ page }, info) => {
  test.skip(info.project.name === 'lap-1024', 'Ponuka sa overuje pri 1440 a 390 px')
  chyby = sledujChyby(page)
})
test.afterEach(() => expect(chyby, 'chyby v konzole prehliadača').toEqual([]))
test.afterAll(() => upracZakazky(ZAKLAD))

/** Rozpočet s konfigurátorom vypnutým z ponuky (očakávané súčty enginu). */
const bezKonfiguratora = (r: Rozpocet, kod: string): Rozpocet => ({ ...r, moduly: r.moduly.map((m) => (m.kod === kod ? { ...m, zapnuty: false } : m)) })

test('tabuľka konfigurátorov s položkami a súčty = engine; prázdne sa nevypisujú; Upraviť vedie do skladania, ⋯ s činmi', async ({ page }, testInfo) => {
  const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: ['stavba-praca', 'okna'], klient: 'Jana Nováková', adresa: 'Hlavná 1, Bratislava' })
  await otvorPonuku(page, id)
  const p = ponuka(page)
  const { vysledok } = await vysledokZakazky(id)
  await expect(krokVPase(page, 4)).toHaveAttribute('aria-current', 'step')
  await expect(p.hlavicka).toHaveText(/^Jana Nováková · Hlavná 1, Bratislava · ponuka \d{4}-\d{3,}\/1$/)
  // iba dva konfigurátory s položkami, v poradí modulov; tabuľka s hlavičkou
  await expect(p.zoznam.locator('thead th')).toHaveText(['Č.', 'Konfigurátor', 'Položiek', /^Predaj\s*bez DPH$/, 'Akcie'])
  await expect(p.riadky).toHaveCount(2)
  await expect(p.riadky.nth(0)).toContainText('01Stavba – práca')
  await expect(p.riadky.nth(1)).toContainText('07Okná')
  for (const kod of ['stavba-praca', 'okna']) {
    const v = vysledok.moduly[kod]!
    await expect(p.riadok(kod).locator('[data-rz="predaj"]')).toHaveText(suma(v.predaj.zaokruhlene))
    await expect(p.riadok(kod).locator('[data-rz="popis-riadku"]')).toHaveText(new RegExp(`^${v.pocetPoloziek}\\spolož`))
  }
  await expect(p.sucty).toContainText(suma(vysledok.dph.zaklad))
  await expect(p.sucty).toContainText(/DPH 23\s%/)
  await expect(p.sucty).toContainText(suma(vysledok.dph.dph))
  await expect(p.spoluSDph).toHaveText(suma(vysledok.dph.sDph))
  // jediné veľké číslo obrazovky; interné údaje sú skryté, kým sa nezapnú
  await expect(p.spoluSDph).toHaveCSS('font-size', '26px')
  await expect(p.interne).not.toBeChecked()
  await expect(p.ziskSpolu).toHaveCount(0)
  await expect(p.zoznam.locator('table')).not.toContainText(/náklad|zisk/i)
  // jeden hlavný čin – Stiahnuť ponuku (PDF); vedľajší Odoslať klientovi
  await expect(p.ciny.getByRole('link', { name: 'Stiahnuť ponuku (PDF)' })).toHaveAttribute('href', '/api/export/pdf')
  await expect(p.ciny.getByRole('button', { name: 'Odoslať klientovi' })).toBeVisible()
  await expect(p.ciny.getByRole('link', { name: 'Náhľad pre klienta' })).toHaveAttribute('href', '/ponuka?nahlad=1')
  await expect(p.ciny.getByRole('link', { name: /^Excel/ })).toHaveAttribute('href', '/api/export/xlsx')
  await expect(p.spatNaSkladanie).toHaveAttribute('href', /^\/modul\//)
  // od 1 280 px sú Kontrola a Odoslanie vpravo od tabuľky, pod 1 280 px pod ňou
  const [tabulka, odoslanie] = await Promise.all([p.zoznam.boundingBox(), p.ciny.boundingBox()])
  if ((page.viewportSize()?.width ?? 0) >= 1280) expect(odoslanie!.x).toBeGreaterThan(tabulka!.x + tabulka!.width)
  else expect(odoslanie!.y).toBeGreaterThan(tabulka!.y + tabulka!.height)
  // spodná lišta sprievodcu tu nie je
  await expect(page.locator('[data-rz="spodna-lista"]')).toHaveCount(0)
  await bezVodorovnehoPosuvu(page)

  // ⋯ pri konfigurátore: Vypnúť, Upraviť v tabuľke, PDF iba tohto konfigurátora
  const menu = await akcieKonfiguratora(page, 'Okná')
  await expect(menu.getByRole('menuitem')).toHaveText(['Vypnúť', 'Upraviť v tabuľke', 'PDF iba tohto konfigurátora'])
  await expect(menu.getByRole('menuitem', { name: 'Upraviť v tabuľke' })).toHaveAttribute('href', '/modul/okna?pohlad=tabulka')
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Ďalšie akcie – Okná' })).toBeFocused()

  // Upraviť → skladanie konfigurátora (krok 3)
  await p.riadok('stavba-praca').getByRole('link', { name: 'Upraviť Stavba – práca' }).click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca$/)
  await expect(krokVPase(page, 3)).toHaveAttribute('aria-current', 'step')
})

test('vypnúť a zapnúť konfigurátor: súčty z enginu, tichý riadok „Vypnuté konfigurátory“, Vrátiť, uloží sa', async ({ page }, testInfo) => {
  const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: ['stavba-praca', 'okna'] })
  await otvorPonuku(page, id)
  const p = ponuka(page)
  const { rozpocet, vysledok } = await vysledokZakazky(id)
  const bezOkien = vypocitajZakazku(bezKonfiguratora(rozpocet, 'okna'))

  const menu = await akcieKonfiguratora(page, 'Okná')
  await menu.getByRole('menuitem', { name: 'Vypnúť' }).click()
  await expect(p.riadky).toHaveCount(1)
  await expect(p.spoluSDph).toHaveText(suma(bezOkien.dph.sDph))
  await expect(hornaLista(page).locator('[data-rz="zakazka-spolu"]')).toContainText(suma(bezOkien.dph.zaklad))
  // kolo k24 a-B1: čo sa stalo a o koľko sa zmenila ponuka (tie isté slová ako krok 1)
  await expect(page.getByRole('status').filter({ hasText: /Konfigurátor Okná nepôjde do ponuky ani PDF \(-[\d\s,]+€\) · položky ostávajú uložené/ })).toBeVisible()
  // riadok zanikol – focus na riadok „Vypnuté konfigurátory“, kam sa konfigurátor presunul
  const vypnute = p.vypnute.getByRole('button', { name: 'Vypnuté konfigurátory (1)' })
  await expect(vypnute).toBeFocused()
  await expect(vypnute).toHaveAttribute('aria-expanded', 'false')

  // Vrátiť v hláške ho zapne späť
  await page.getByRole('button', { name: 'Vrátiť', exact: true }).click()
  await expect(p.riadky).toHaveCount(2)
  await expect(p.spoluSDph).toHaveText(suma(vysledok.dph.sDph))
  await expect(p.vypnute).toHaveCount(0)

  // znova vypnúť, uložiť a obnoviť stránku – ostane vypnutý
  await (await akcieKonfiguratora(page, 'Okná')).getByRole('menuitem', { name: 'Vypnúť' }).click()
  await cakajNaUlozenie(page)
  await page.reload()
  await pockajNaHydrataciu(page)
  await expect(p.riadky).toHaveCount(1)
  expect((await vysledokZakazky(id)).rozpocet.moduly.find((m) => m.kod === 'okna')?.zapnuty).toBe(false)
  // zapnúť z tichého riadku: focus na Upraviť v jeho riadku zoznamu
  await p.vypnute.getByRole('button', { name: 'Vypnuté konfigurátory (1)' }).click()
  await expect(p.vypnute).toContainText('Položky ostali v zákazke, do ponuky a súčtov nejdú.')
  await expect(p.vypnute.locator('li[data-modul="okna"]')).toContainText(suma(vysledok.moduly.okna!.predaj.zaokruhlene))
  await p.vypnute.getByRole('button', { name: 'Zapnúť Okná' }).click()
  await expect(p.riadky).toHaveCount(2)
  await expect(p.riadok('okna').getByRole('link', { name: 'Upraviť Okná' })).toBeFocused()
  await expect(p.spoluSDph).toHaveText(suma(vysledok.dph.sDph))
  // Vrátiť zmenu v prvom riadku obsahu (Ctrl Z) vráti zapnutie
  await vratitZmenu(page).click()
  await expect(p.riadky).toHaveCount(1)
  await cakajNaUlozenie(page)
})

test('interné údaje: prepínač pridá náklad, zisk a prirážku a „Zisk spolu“; prehliadač si ho pamätá; prirážka v dialógu', async ({ page }, testInfo) => {
  const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: ['stavba-praca', 'okna'] })
  await otvorPonuku(page, id)
  const p = ponuka(page)
  const { rozpocet, vysledok } = await vysledokZakazky(id)
  const stavba = vysledok.moduly['stavba-praca']!

  await p.interne.check()
  // stĺpce Náklad, Zisk a Prirážka v tabuľke
  await expect(p.zoznam.locator('thead th')).toHaveText(['Č.', 'Konfigurátor', 'Položiek', 'Náklad', 'Zisk', 'Prirážka', /^Predaj\s*bez DPH$/, 'Akcie'])
  await expect(p.interneBunka('stavba-praca', 'naklad')).toHaveText(suma(stavba.naklad.zaokruhlene))
  await expect(p.interneBunka('stavba-praca', 'zisk')).toHaveText(suma(stavba.zisk.zaokruhlene))
  await expect(p.interneBunka('stavba-praca', 'prirazka')).toHaveText(/^20,0\s%$/)
  await expect(p.ziskSpolu).toContainText(suma(vysledok.zisk.zaokruhlene))
  await expect(p.ziskSpolu).toContainText(new RegExp(`marža ${pct(vysledok.marza).replace(/\s/g, '\\s')}`))
  // jedna voľba pre prehliadač: po obnovení ostáva zapnutá
  await page.reload()
  await pockajNaHydrataciu(page)
  await expect(p.interne).toBeChecked()
  expect(await page.evaluate(() => localStorage.getItem('macguyver.interne-udaje'))).toBe('1')

  // prirážka konfigurátora v malom dialógu (posuvník a presné pole) – tá istá operácia ako v module
  const tlacidlo = p.riadok('stavba-praca').getByRole('button', { name: /zmeniť prirážku Stavba – práca$/ })
  await tlacidlo.click()
  const dialog = page.getByRole('dialog', { name: 'Prirážka – 01 Stavba – práca' })
  await expect(dialog.getByRole('slider', { name: 'Prirážka konfigurátora' })).toBeFocused()
  const pole = dialog.getByRole('textbox', { name: 'Prirážka konfigurátora presne, v percentách' })
  await expect(pole).toHaveValue('20')
  await pole.fill('25')
  await pole.press('Enter')
  const po = vypocitajZakazku({ ...rozpocet, moduly: rozpocet.moduly.map((m) => (m.kod === 'stavba-praca' ? { ...m, prirazka: '0.25' } : m)) })
  await expect(dialog.locator('[data-rz="vysledok-prirazky"]')).toContainText(suma(po.moduly['stavba-praca']!.predaj.zaokruhlene))
  await dialog.getByRole('button', { name: 'Hotovo' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(p.riadok('stavba-praca').getByRole('button', { name: /zmeniť prirážku Stavba – práca$/ })).toBeFocused()
  await expect(p.riadok('stavba-praca').locator('[data-rz="predaj"]')).toHaveText(suma(po.moduly['stavba-praca']!.predaj.zaokruhlene))
  await expect(p.spoluSDph).toHaveText(suma(po.dph.sDph))
  await cakajNaUlozenie(page)
  expect((await vysledokZakazky(id)).rozpocet.moduly.find((m) => m.kod === 'stavba-praca')?.prirazka).toBe('0.25')

  // vypnutý prepínač interné údaje schová
  await p.interne.uncheck()
  await expect(p.zoznam.locator('[data-rz="naklad"], [data-rz="zisk"], [data-rz="prirazka"]')).toHaveCount(0)
  await expect(p.ziskSpolu).toHaveCount(0)
})

test('DPH zákazky (doteraz na Zhrnutí): sadzba a prenesenie v dialógu z klávesnice, súčty = engine, uloží sa', async ({ page }, testInfo) => {
  const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: ['okna'] })
  await otvorPonuku(page, id)
  const p = ponuka(page)
  const { rozpocet } = await vysledokZakazky(id)
  const zmenit = p.sucty.getByRole('button', { name: 'Zmeniť DPH zákazky' })
  await zmenit.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'DPH zákazky' })
  const sadzba = dialog.getByLabel('Sadzba DPH')
  await expect(sadzba).toBeFocused()
  await page.keyboard.type('20')
  await page.keyboard.press('Enter')
  const dvadsat = vypocitajZakazku({ ...rozpocet, sadzbaDph: '0.2' })
  await expect(p.sucty).toContainText(/DPH 20\s%/)
  await expect(p.spoluSDph).toHaveText(suma(dvadsat.dph.sDph))
  // neplatná sadzba: hláška pri poli, sadzba ostane
  await sadzba.fill('veľa')
  await sadzba.press('Enter')
  await expect(dialog.getByRole('status')).toHaveText('Sadzba DPH musí byť číslo v percentách, napr. „23“.')
  await expect(sadzba).toHaveAttribute('aria-invalid', 'true')
  await expect(sadzba).toHaveValue('20')
  // prenesenie daňovej povinnosti: DPH 0 %, Spolu s DPH = základ, poznámka s paragrafom
  await page.keyboard.press('Tab')
  await page.keyboard.press('Space')
  await expect(dialog.getByRole('checkbox', { name: 'Prenesenie daňovej povinnosti' })).toBeChecked()
  await expect(dialog).toContainText(/§\s69 ods\.\s12 písm\.\sj\)/)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(zmenit).toBeFocused()
  await expect(p.sucty).toContainText(/DPH 0\s%/)
  await expect(p.spoluSDph).toHaveText(suma(dvadsat.dph.zaklad))
  await expect(page.locator('[data-rz="prenesenie"]')).toContainText('daň odvedie odberateľ')
  await cakajNaUlozenie(page)
  const ulozene = (await vysledokZakazky(id)).rozpocet
  expect([ulozene.sadzbaDph, ulozene.prenesenieDanovejPovinnosti]).toEqual(['0.2', true])
})

test('kontrola pred odoslaním: každý nález s opravou – splátky, klient a adresa, údaje firmy, bez ceny', async ({ page }, testInfo) => {
  const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: ['stavba-praca', 'okna'] })
  await nastavSplatky(id, 'okna', [
    { podiel: '0.5', udalost: 'po podpise ZoD' },
    { podiel: '0.4', udalost: 'po dokončení' },
  ])
  await otvorPonuku(page, id)
  const k = ponuka(page).kontrola
  await expect(k).toHaveAttribute('data-stav', 'nalezy')
  await expect(k).toContainText('Pred odoslaním doplňte:')
  await expect(k.locator('[data-nalez="klient"]')).toContainText('Chýba meno klienta – v PDF bude [KLIENT].')
  await expect(k.locator('[data-nalez="adresa"]')).toContainText('Chýba adresa klienta – v PDF bude [ADRESA].')
  // údaje firmy dopĺňa Admin v Správe – Rozpočtár dostane vetu, nie odkaz
  await expect(k.locator('[data-nalez="firma"]')).toHaveText('Chýbajú údaje firmy a logo – doplní ich administrátor v Správe.')
  await expect(k.locator('[data-nalez="firma"]').getByRole('link')).toHaveCount(0)
  await expect(k.locator('[data-nalez="stavba-praca"]')).toContainText(/01 Stavba – práca: 4\spoložky bez ceny/)
  await expect(k.locator('[data-nalez="okna"]')).toContainText(/07 Okná: Súčet splátok je 90\s%/)

  // súčet splátok → Texty ponuky rozbalené pri Oknách, focus v podiele 1. splátky
  await k.getByRole('button', { name: /^Upraviť splátky – 07 Okná/ }).click()
  const prva = page.locator('[data-splatky="okna"] [data-k="pl:0"]')
  await expect(prva).toBeFocused()
  await page.keyboard.type('60')
  await page.keyboard.press('Enter')
  await expect(k.locator('[data-nalez="okna"]')).toHaveCount(0)

  // klient a adresa → dialóg s focusom na poli Klient
  await k.getByRole('button', { name: 'Doplniť meno klienta' }).click()
  const dialog = page.getByRole('dialog', { name: 'Klient a platnosť ponuky' })
  await expect(dialog.getByLabel('Klient', { exact: true })).toBeFocused()
  await expect(dialog.locator('[data-rz="platnost-ponuky"]')).toContainText(/platí do \d+\. \d+\. \d{4} \(30 dní\)/)
  await dialog.getByLabel('Klient', { exact: true }).fill('Mária Kontrolná')
  await dialog.getByLabel('Adresa', { exact: true }).fill('Kontrolná 2, Nitra')
  await dialog.getByRole('button', { name: 'Uložiť' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(ponuka(page).hlavicka).toContainText('Mária Kontrolná · Kontrolná 2, Nitra')
  await expect(k.locator('[data-nalez="klient"], [data-nalez="adresa"]')).toHaveCount(0)

  // bez ceny → skok do konfigurátora (žiadosť `upozornenie` cez lib/konfigurator/skoky); 01 má definíciu (nové
  // ovládanie) a jeho riadky zo vzoru sú pôvodné položky – upravujú sa v tabuľkovom pohľade (rozhodnutie 3, §6.5)
  await k.getByRole('button', { name: /^Doplniť – 01 Stavba – práca: 4\spoložky bez ceny/ }).click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca\?pohlad=tabulka$/)
})

test('kontrola pred odoslaním v dynamickom konfigurátore: generovaný riadok → krok výskytu, pôvodná položka → tabuľka', async ({ page }, testInfo) => {
  // iba generované riadky (Kompletná rekonštrukcia): prvý bez ceny je „Osadenie interiérových dverí“ v kroku Dvere (3)
  const id = await zalozSVolbami(nazovZakazky(ZAKLAD, testInfo))
  await otvorPonuku(page, id)
  const k = ponuka(page).kontrola
  await expect(k.locator('[data-nalez="stavba-praca"]')).toContainText(/01 Stavba – práca: 2\spoložky bez ceny/)
  await k.getByRole('button', { name: /^Doplniť – 01 Stavba – práca: 2\spoložky bez ceny/ }).click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca\?krok=3$/)
  await expect(page.locator('[data-rz="konfigurator"]')).toHaveAttribute('data-pohlad', 'skladanie')

  // kópia vzoru s voľbami: prvá bez ceny je pôvodná položka → tabuľkový pohľad, focus do Nákup / MJ (ďalšia položka
  // s upozornením od začiatku)
  const vzor = await zalozVzorSVolbami(nazovZakazky(ZAKLAD, testInfo))
  await otvorPonuku(page, vzor)
  // kolo k24 a-B2: v module s pôvodnými položkami sa nové bez ceny povedia menom zvlášť od pôvodných (6 = 2 + 4)
  const textVzoru = /01 Stavba – práca: 2\snové bez ceny – Osadenie interiérových dverí, Montáž kovania · 4\spôvodné bez ceny/
  await expect(k.locator('[data-nalez="stavba-praca"]')).toContainText(textVzoru)
  await k.getByRole('button', { name: new RegExp(`^Doplniť – ${textVzoru.source}`) }).click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca\?pohlad=tabulka$/)
  // Nákup / MJ v riadku (od 1 024 px), užšie v detaile riadku
  const vzt = await polozkaStavby(vzor, 'Montáž rozvodov - vzduchotechnika', false)
  await expect(page.locator(':focus')).toHaveAttribute('data-k', `c:${vzt.id}`)
})

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('údaje firmy → Správa; s firmou, klientom a konfigurátormi bez upozornení „Ponuka je pripravená.“', async ({ page }, testInfo) => {
    iba1440()
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: BEZ_UPOZORNENI, klient: 'Ján Hotový', adresa: 'Hotová 1, Trnava' })
    await otvorPonuku(page, id)
    const k = ponuka(page).kontrola
    await expect(k.locator('[data-nalez]')).toHaveCount(1)
    // odkaz vedie na úpravu firmy zákazky (kolo k9; pri jedinej firme /sprava/firma/<id> presmeruje na /sprava/firma)
    await expect(k.locator('[data-nalez="firma"]').getByRole('link', { name: /^Doplniť v Správe – Chýbajú údaje firmy a logo/ })).toHaveAttribute('href', /^\/sprava\/firma\/[0-9a-f-]{36}$/)
    await nastavUdajeFirmy(LOGO_A)
    try {
      await page.reload()
      await pockajNaHydrataciu(page)
      await expect(k).toHaveAttribute('data-stav', 'pripravena')
      await expect(k.locator('p')).toHaveText('Ponuka je pripravená.')
      // potvrdenie odoslania pri pripravenej ponuke nemá vetu o nálezoch
      await ponuka(page).ciny.getByRole('button', { name: 'Odoslať klientovi' }).click()
      await expect(page.getByRole('alertdialog')).toHaveAccessibleDescription('PDF klientovi pošlete sami. Uzamknutie sa nedá vrátiť. Ďalšie zmeny urobíte v novej verzii (kópii).')
      await page.keyboard.press('Escape')
    } finally {
      await obnovNastavenia()
    }
  })
})

test('prázdna ponuka: tichý blok s vetou a „Začať skladať“; bez kontroly a činov', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await otvorPonuku(page, id)
  const p = ponuka(page)
  await expect(p.prazdna).toContainText('V ponuke zatiaľ nič nie je.')
  await expect(p.prazdna.getByRole('link', { name: 'Začať skladať' })).toHaveAttribute('href', /^\/modul\//)
  await expect(p.zoznam).toHaveCount(0)
  await expect(p.kontrola).toHaveCount(0)
  await expect(p.ciny).toHaveCount(0)
  await bezVodorovnehoPosuvu(page)
})

test('texty ponuky: zbalené; poznámka, termín a splátky konfigurátora – operácie, Vrátiť zmenu, uloží sa, sú v náhľade', async ({ page }, testInfo) => {
  iba1440()
  const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: ['stavba-praca'], klient: 'Eva Textová' })
  await otvorPonuku(page, id)
  const p = ponuka(page)
  const hlavne = p.texty.getByRole('button', { name: 'Texty ponuky – úvod, poznámky, termíny a platby' })
  await expect(hlavne).toHaveAttribute('aria-expanded', 'false')
  const obsah = await otvorTextyKonfiguratora(page, '01 Stavba – práca')
  await expect(p.texty).toContainText('Úvod ani záver ponuky nie sú nastavené.')
  await expect(p.texty).toContainText('Mení ich administrátor v Správe.')

  // poznámka: pridať (focus do nej), napísať, opustiť pole
  await obsah.getByRole('button', { name: 'Pridať poznámku' }).click()
  const poznamka = obsah.getByRole('textbox', { name: /^Poznámka \d+ – Stavba – práca$/ }).last()
  await expect(poznamka).toBeFocused()
  await poznamka.fill('Montáž v sobotu po dohode.')
  await poznamka.press('Tab')

  // termín: Dátumy, D. M. RRRR
  const termin = obsah.getByRole('region', { name: 'Termín' })
  await termin.getByRole('button', { name: 'Dátumy' }).click()
  await termin.getByLabel('Začiatok', { exact: true }).fill('1.12.2026')
  await termin.getByLabel('Začiatok', { exact: true }).press('Tab')
  await expect(termin.getByLabel('Začiatok', { exact: true })).toHaveValue('1. 12. 2026')
  await termin.getByLabel('Ukončenie', { exact: true }).fill('20. 12. 2026')
  await termin.getByLabel('Ukončenie', { exact: true }).press('Enter')

  // splátky: 40 + 50 → chyba súčtu z enginu; suma splátky = engine; Vrátiť zmenu
  const platby = obsah.getByRole('region', { name: 'Platobné podmienky' })
  await expect(platby.locator('li')).toHaveCount(2)
  const podiel = platby.getByRole('textbox', { name: 'Podiel 1. splátky v percentách – Stavba – práca' })
  await podiel.fill('40')
  await podiel.press('Enter')
  await expect(platby.getByRole('alert')).toHaveText('Súčet splátok je 90 %, musí byť 100 %.')
  await vratitZmenu(page).click()
  await expect(platby.getByRole('alert')).toHaveCount(0)
  // odobrať 2. splátku → focus na Pridať splátku, pridať → zvyšok do 100 %
  await platby.getByRole('button', { name: 'Odstrániť 2. splátku' }).click()
  await expect(platby.getByRole('button', { name: 'Pridať splátku' })).toBeFocused()
  await platby.getByRole('button', { name: 'Pridať splátku' }).click()
  await expect(platby.getByRole('textbox', { name: 'Podiel 2. splátky v percentách – Stavba – práca' })).toBeFocused()
  await expect(platby.getByRole('textbox', { name: 'Podiel 2. splátky v percentách – Stavba – práca' })).toHaveValue('50')
  await cakajNaUlozenie(page)

  const { rozpocet, vysledok } = await vysledokZakazky(id)
  const stavba = rozpocet.moduly.find((m) => m.kod === 'stavba-praca')!
  expect(stavba.poznamky.at(-1)).toBe('Montáž v sobotu po dohode.')
  expect(stavba.termin).toMatchObject({ rezim: 'datumy', od: '2026-12-01', do: '2026-12-20' })
  for (const [i, s] of vysledok.moduly['stavba-praca']!.splatky.splatky.entries()) await expect(platby.locator('li').nth(i)).toContainText(suma(s.suma))
  // súhrn v zbalenom riadku konfigurátora
  await expect(p.texty.getByRole('button', { name: /^01 Stavba – práca/ })).toContainText(/termín 1\. 12\. 2026 – 20\. 12\. 2026 · 2\ssplátky/)

  // klient ich uvidí v náhľade (a v PDF)
  await p.ciny.getByRole('link', { name: 'Náhľad pre klienta' }).click()
  const nahlad = page.locator('[data-rz="nahlad-ponuky"]:not([aria-busy])')
  await expect(nahlad).toContainText('Montáž v sobotu po dohode.', { timeout: 20_000 })
  await expect(nahlad).toContainText('1. 12. 2026')
})

test('náhľad pre klienta: celá ponuka zo servera, bez nákupu, prirážky, zisku a dodávateľov – aj so zapnutými internými údajmi', async ({ page }, testInfo) => {
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  const id = await zalozZakazkuPonuky(nazov, { klient: 'Peter Náhľadový', adresa: 'Náhľadová 3, Žilina' })
  await otvorPonuku(page, id)
  await ponuka(page).interne.check()
  await ponuka(page).ciny.getByRole('link', { name: 'Náhľad pre klienta' }).click()
  await expect(page).toHaveURL(/\/ponuka\?nahlad=1$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Náhľad pre klienta' })).toBeVisible()
  await expect(krokVPase(page, 4)).toHaveAttribute('aria-current', 'step')
  const nahlad = page.locator('[data-rz="nahlad-ponuky"]:not([aria-busy])')
  await expect(nahlad).toBeVisible({ timeout: 20_000 })
  const { rozpocet, vysledok } = await vysledokZakazky(id)
  await expect(nahlad).toContainText('Cenová ponuka')
  await expect(nahlad).toContainText('Peter Náhľadový')
  await expect(nahlad).toContainText('Režijné náklady')
  await expect(nahlad).toContainText(suma(vysledok.dph.sDph))
  await expect(nahlad.locator('[data-rz="nahlad-pre-klienta"]')).toHaveCount(18)
  // strážca R40: žiadna nákupná hodnota, interný text ani slovo o nákupe, prirážke či zisku
  const text = normalizujText(await nahlad.innerText())
  const preKlienta = zostavPonuku({ rozpocet, hlavicka: zostavHlavicku({ firma: {}, zakazka: nazov, verzia: 1, datum: '2026-11-13' }) })
  expect(najdiZakazane(bezUdajov(text, textyUdajov(preKlienta?.moduly ?? [])), zakazanePodoby(rozpocet, vysledok)).map((z) => `${z.podoba} (${z.popis})`)).toEqual([])
  for (const t of INTERNE_TEXTY) expect(text, t).not.toContain(t)
  expect(text).not.toMatch(/nákup|prirážk|zisk|marž|rabat|interné upozornenie/i)
  // dlhé popisy a kódy sa zalomia, stránka nepretečie (aj pri 390 px)
  await bezVodorovnehoPosuvu(page)
  // späť na ponuku
  await page.getByRole('link', { name: 'Späť na ponuku' }).click()
  await expect(page).toHaveURL(/\/ponuka$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Ponuka pre klienta' })).toBeVisible()
})

test('odoslanie: modálne potvrdenie, uzamknutá verzia, veta stavu, vydané ponuky; presná kópia po zmene firmy a klienta; nová verzia', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(150_000)
  const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: BEZ_UPOZORNENI, klient: 'Ján Pôvodný', adresa: 'Stará 1, Trnava' })
  await nastavFirmuAPonuku(FIRMA_A)
  try {
    await otvorPonuku(page, id)
    const p = ponuka(page)
    // potvrdenie je modálne: pasca focusu, Esc aj Zrušiť ho zavrú a vrátia focus na „Odoslať klientovi“
    const odoslat = p.ciny.getByRole('button', { name: 'Odoslať klientovi' })
    await odoslat.click()
    const potvrdenie = page.getByRole('alertdialog')
    await overModalnePotvrdenie(page, potvrdenie, {
      nazov: 'Odoslať verziu 1 klientovi a uzamknúť ju?',
      popis: /^PDF klientovi pošlete sami\. Uzamknutie sa nedá vrátiť\. Ďalšie zmeny urobíte v novej verzii \(kópii\)\./,
      tlacidla: ['Odoslať a uzamknúť', 'Zrušiť'],
    })
    await page.keyboard.press('Escape')
    await expect(potvrdenie).toHaveCount(0)
    await expect(odoslat).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(potvrdenie.getByRole('button', { name: 'Odoslať a uzamknúť' })).toBeFocused()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(potvrdenie).toHaveCount(0)
    await expect(odoslat).toBeFocused()
    await expect(p.stavVerzie).toBeEmpty()

    // odoslanie: jedna veta stavu (dostane focus), kontrola a odoslanie zmiznú, všetko iba na čítanie
    await odoslat.click()
    await potvrdenie.getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
    await expect(p.stavVerzie).toContainText(/^Verzia 1 je uzamknutá ako odoslaná \(\d+\. \d+\. \d{4}\)\. PDF pošlite klientovi – stiahnete ho tlačidlom Stiahnuť ponuku \(PDF\)\./)
    await expect(p.stavVerzie.locator('[tabindex="-1"]')).toBeFocused()
    await expect(p.kontrola).toHaveCount(0)
    await expect(odoslat).toHaveCount(0)
    await expect(p.zoznam.getByRole('link', { name: /^Upraviť/ })).toHaveCount(0)
    await expect(p.sucty.getByRole('button', { name: 'Zmeniť DPH zákazky' })).toHaveCount(0)
    const menu = await akcieKonfiguratora(page, 'Okná')
    await expect(menu.getByRole('menuitem')).toHaveText(['Zobraziť v tabuľke', 'PDF iba tohto konfigurátora'])
    await page.keyboard.press('Escape')
    const vydana = p.vydane.locator('tr[data-vydana="1"]')
    await expect(vydana).toContainText(/Ponuka \d{4}-\d{3,}\/1/)
    await expect(vydana).toContainText('Verzia 1')
    await expect(vydana).toContainText('E2E Rozpočtár')
    const pdfVerzie = (await vydana.getByRole('link', { name: 'PDF ponuky – Verzia 1' }).getAttribute('href')) as string
    expect(pdfVerzie).toMatch(/^\/api\/export\/pdf\?verzia=/)
    const pred = await textPdf(page, pdfVerzie)
    for (const t of [FIRMA_A.firmaNazov, FIRMA_A.firmaAdresa, 'Ján Pôvodný', 'Stará 1, Trnava', FIRMA_A.ponukaUvod]) expect(pred).toContain(t)

    // zmena firmy, loga a textov (Admin v Správe – tu v DB) a adresy klienta (dialóg upozorní na novú verziu)
    await nastavFirmuAPonuku(FIRMA_B)
    await page.getByRole('button', { name: 'Upraviť údaje klienta a platnosť ponuky' }).click()
    const dialog = page.getByRole('dialog', { name: 'Klient a platnosť ponuky' })
    await expect(dialog.locator('[data-rz="poznamka-upravy"]')).toContainText('nové údaje klienta budú až v novej verzii')
    await dialog.getByLabel('Adresa', { exact: true }).fill('Nová 3, Žilina')
    await dialog.getByRole('button', { name: 'Uložiť' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Odoslaná verzia 1 ostáva bez zmeny.' })).toBeVisible()
    await page.reload()
    await pockajNaHydrataciu(page)
    // hlavička, náhľad aj PDF odoslanej verzie (aj PDF aktívnej) = údaje z času odoslania
    await expect(p.hlavicka).toContainText('Ján Pôvodný · Stará 1, Trnava')
    for (const adresa of [pdfVerzie, '/api/export/pdf']) {
      const po = await textPdf(page, adresa)
      for (const t of [FIRMA_A.firmaNazov, FIRMA_A.firmaAdresa, 'Stará 1, Trnava', FIRMA_A.ponukaUvod]) expect(po, adresa).toContain(t)
      for (const t of [FIRMA_B.firmaNazov, FIRMA_B.firmaAdresa, 'Nová 3, Žilina', FIRMA_B.ponukaUvod]) expect(po, adresa).not.toContain(t)
    }
    await otvorStranku(page, '/ponuka?nahlad=1')
    const nahlad = page.locator('[data-rz="nahlad-ponuky"]:not([aria-busy])')
    await expect(nahlad).toContainText(FIRMA_A.firmaNazov, { timeout: 20_000 })
    await expect(nahlad).not.toContainText(FIRMA_B.firmaNazov)
    await expect(nahlad.locator('img').first()).toHaveAttribute('src', `data:image/png;base64,${LOGO_A.toString('base64')}`)

    // nová verzia = aktuálne údaje; odomknutá, odoslať sa dá znova (focus naň)
    await otvorStranku(page, '/ponuka')
    await p.stavVerzie.getByRole('button', { name: 'Vytvoriť novú verziu' }).click()
    await expect(p.koren).toHaveAttribute('data-verzia', '2')
    await expect(p.stavVerzie).toBeEmpty()
    await expect(p.ciny.getByRole('button', { name: 'Odoslať klientovi' })).toBeFocused()
    await expect(p.hlavicka).toContainText('Nová 3, Žilina')
    await expect(p.vydaneRiadky).toHaveCount(1)
    const nova = await textPdf(page, '/api/export/pdf')
    for (const t of [FIRMA_B.firmaNazov, 'Nová 3, Žilina', FIRMA_B.ponukaUvod]) expect(nova).toContain(t)
  } finally {
    await obnovNastavenia()
  }
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('všetko iba na čítanie: bez Upraviť, vypínania, DPH, odoslania a Excelu; PDF, náhľad a interné údaje áno', async ({ page }, testInfo) => {
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: ['stavba-praca', 'okna'] })
    await otvorPonuku(page, id)
    const p = ponuka(page)
    await expect(page.getByRole('button', { name: 'Upraviť údaje klienta a platnosť ponuky' })).toHaveCount(0)
    await expect(p.zoznam.getByRole('link', { name: /^Upraviť/ })).toHaveCount(0)
    await expect(p.sucty.getByRole('button')).toHaveCount(0)
    const menu = await akcieKonfiguratora(page, 'Stavba – práca')
    await expect(menu.getByRole('menuitem')).toHaveText(['Zobraziť v tabuľke', 'PDF iba tohto konfigurátora'])
    await page.keyboard.press('Escape')
    await expect(p.ciny.getByRole('link', { name: 'Stiahnuť ponuku (PDF)' })).toBeVisible()
    await expect(p.ciny.getByRole('link', { name: 'Náhľad pre klienta' })).toBeVisible()
    await expect(p.ciny.getByRole('button', { name: 'Odoslať klientovi' })).toHaveCount(0)
    await expect(p.ciny.getByRole('link', { name: /^Excel/ })).toHaveCount(0)
    await expect(page.locator('[data-rz="ukladanie"]')).toContainText('Máte prístup iba na čítanie')
    // kontrola je vidieť, ale opraviť klienta nemôže; skok do konfigurátora (na čítanie) áno – „Ukázať“ (kolo k19 C8)
    await expect(p.kontrola.locator('[data-nalez="klient"]').getByRole('button')).toHaveCount(0)
    await expect(p.kontrola.locator('[data-nalez="stavba-praca"]').getByRole('button', { name: /^Ukázať/ })).toBeVisible()
    // interné údaje podľa dnešných práv (vidí ich), prirážku nezmení
    await p.interne.check()
    await expect(p.interneBunka('stavba-praca', 'prirazka')).toHaveText(/^20,0\s%$/)
    await expect(p.riadok('stavba-praca').getByRole('button', { name: /zmeniť prirážku/ })).toHaveCount(0)
    // texty ponuky iba na čítanie
    const obsah = await otvorTextyKonfiguratora(page, '07 Okná')
    await expect(obsah.getByRole('button', { name: 'Pridať poznámku' })).toHaveCount(0)
    await expect(obsah.getByRole('button', { name: 'Pridať splátku' })).toHaveCount(0)
    await expect(obsah.getByRole('textbox').first()).toHaveAttribute('readonly', '')
  })

  test('odoslaná verzia: veta stavu bez „Vytvoriť novú verziu“', async ({ page }, testInfo) => {
    iba1440()
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: ['okna'] })
    await odosliPoslednuVerziu(id)
    await otvorPonuku(page, id)
    await expect(ponuka(page).stavVerzie).toContainText('Verzia 1 je uzamknutá ako odoslaná')
    await expect(ponuka(page).stavVerzie.getByRole('button')).toHaveCount(0)
  })
})

test('/zhrnutie trvalo presmeruje na /ponuka (Zhrnutie zaniklo)', async ({ page }, testInfo) => {
  iba1440()
  const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: ['okna'] })
  await otvorPonuku(page, id)
  const odpoved = await page.request.get('/zhrnutie', { maxRedirects: 0 })
  expect(odpoved.status()).toBe(308)
  expect(odpoved.headers().location).toBe('/ponuka')
  await page.goto('/zhrnutie')
  await expect(page).toHaveURL(/\/ponuka$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Ponuka pre klienta' })).toBeVisible()
})
