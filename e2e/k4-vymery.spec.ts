import { vazbaZCennika } from '../lib/cennik/polozka.ts'
import { TRASY } from '../lib/moduly.ts'
import { expect, test } from './priprava/test'
import { odosliPoslednuVerziu } from './priprava/databaza'
import { pockajNaHydrataciu } from './priprava/hydratacia'
import { cakajNaUlozenie, nazovZakazky, otvorZakazku, prihlasenyAko, spodnaLista, upracZakazky, vratitZmenu, zalozZakazku } from './priprava/k4'
import { bezPretecenia, dialogVymery, idPolozky, krok2, polozkaCennikaSVazbou, poleVymery, riadokVymery, viacVymer, vymeryZakazky } from './priprava/k4-kroky12'
import { boxMiestnosti, kodyMiestnosti } from './priprava/k7-miestnosti'
import { boxVymer, docasnaPolozkaCennika } from './priprava/k8'
import { GENERICKY } from './priprava/k4-skladanie'
import { modulyBezDefinicie } from './priprava/bez-definicie'

/**
 * Krok 2 zákazky – Výmery (Vzhľad B §4.3, Koncept 3 §4.3): box Miestnosti nad výmerami (miestnosti zákazky – podrobne
 * e2e/k7-miestnosti.spec.ts), polia zadaných výmer v boxe „Ďalšie výmery“ s odvodenými výmerami ako tichým
 * výsledkom, bežné výmery v prázdnej zákazke – iba tie, ktoré potrebuje zapnutý konfigurátor bez definície (kolo k8,
 * podrobne e2e/k8-vymery.spec.ts; väzba cenníka na ne sadne), „Viac výmer a úpravy“ (tabuľka všetkých
 * výmer, naviazané položky, pridanie v m a bm, premenovanie a editor výrazu v dialógu, odstránenie), návrat
 * z konfigurátora, Čitateľ, odoslaná verzia a 390 px. Zákazky z testu sa po ňom zmažú.
 */

const ZAKLAD = 'K4 výmery'

// tabuľkový konfigurátor (bez definície): po k17 má definíciu každý modul 01 – 18, tento súbor si ju zruší (docs/KOLO-K17.md K6)
modulyBezDefinicie([GENERICKY])

test.afterAll(() => upracZakazky(ZAKLAD))

test('jednoduché polia zadaných výmer: otázka, 7 polí s hodnotou (odvodené nie); zmena hodnoty a Vrátiť zmenu', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id, 2)
  await expect(page).toHaveTitle('Výmery – MacGuyver')
  const k = krok2(page)
  await expect(k.getByRole('heading', { level: 1 })).toHaveText('Aké sú miestnosti a výmery?')
  await expect(k).toContainText('Zadajte miestnosti – konfigurátory z nich vypočítajú plochy. Ostatné výmery sú nepovinné, množstvá sa z nich predvyplnia a doplniť ich môžete aj neskôr.')
  // zákazka zo vzoru má 7 miestností vzoru v boxe Miestnosti nad výmerami
  await expect.poll(() => kodyMiestnosti(page)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'])
  await expect(page.locator('[data-rz="box-vymer"]').getByRole('heading', { name: 'Ďalšie výmery' })).toBeVisible()
  const [m, v] = await Promise.all([boxMiestnosti(page).boundingBox(), page.locator('[data-rz="box-vymer"]').boundingBox()])
  expect(m && v && m.y + m.height <= v.y).toBe(true)
  await expect(page.locator('[data-rz="polia-vymer"] input')).toHaveCount(7)
  await expect(poleVymery(page, 'Plocha stien')).toHaveValue('72,80')
  await expect(poleVymery(page, 'Maľba zelená')).toHaveValue('13,20')
  await expect(poleVymery(page, 'Maľba biela')).toHaveCount(0)
  // odvodené výmery pod poľami ako tichý výsledok (bez poľa)
  await expect(page.locator('[data-rz="odvodene-vymery"] [data-odvodena="malba_biela"]')).toHaveText(/Maľba biela\s*95,60\s*m²/)
  // hlavné tlačidlo lišty vedie do skladania
  await expect(spodnaLista(page).dalej).toHaveText('Ďalej: Skladanie')
  await expect(viacVymer(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('[data-rz="vsetky-vymery"]')).toHaveCount(0)
  // pokojný vzhľad: žiadne karty s tieňom, žiadne farby skupín
  await expect(k.locator('.elev-card, [data-g]')).toHaveCount(0)
  await expect(spodnaLista(page).stav).toHaveText('Výmery môžete doplniť aj neskôr')
  await expect(spodnaLista(page).lista.getByRole('link', { name: 'Späť' })).toHaveAttribute('href', '/')

  const steny = poleVymery(page, 'Plocha stien')
  await steny.fill('80')
  await steny.press('Enter')
  await expect(steny).toHaveValue('80,00')
  await expect(page.locator('[data-odvodena="malba_biela"]')).toHaveText(/102,80\s*m²/)
  await cakajNaUlozenie(page)
  expect((await vymeryZakazky(id)).find((v) => v.kod === 'steny')?.hodnota).toMatch(/^80(\.0+)?$/)
  // slovenské číslo s čiarkou, Tab potvrdí
  await steny.fill('81,5')
  await steny.press('Tab')
  await expect(steny).toHaveValue('81,50')
  await vratitZmenu(page).click()
  await expect(steny).toHaveValue('80,00')
  await vratitZmenu(page).click()
  await expect(steny).toHaveValue('72,80')
  await cakajNaUlozenie(page)
  await page.reload()
  await pockajNaHydrataciu(page)
  await expect(poleVymery(page, 'Plocha stien')).toHaveValue('72,80')
})

test('prázdna zákazka: polia potrebných bežných výmer (odvodené nie); prvý operand založí odvodenú aj chýbajúce operandy s nulou; väzba cenníka sadne; Vrátiť zmenu po dávkach', async ({ page }, testInfo) => {
  // 01 – 04 a od kola k16 aj 05 Podlaha sú dynamické (výmery nepotrebujú) – Maľbu bielu a laminát potrebujú dočasné
  // položky cenníka Režijných nákladov (`GENERICKY` – konfigurátor bez definície; posledný v poradí, aby sa test so
  // stavbou ďalších dynamických konfigurátorov nesťahoval); ostatné konfigurátory prázdnej zákazky výmery vzoru nepotrebujú
  const zmazPolozku = await docasnaPolozkaCennika({ nazov: `${ZAKLAD} farba biela ${testInfo.project.name}`, modulKod: GENERICKY, vazba: 'malba_biela' })
  const zmazLaminat = await docasnaPolozkaCennika({ nazov: `${ZAKLAD} laminát ${testInfo.project.name}`, modulKod: GENERICKY, vazba: 'podlaha_laminat' })
  try {
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
    await otvorZakazku(page, id, 2)
    const polia = page.locator('[data-rz="polia-vymer"] input')
    // Maľba biela je odvodená (steny + stropy − maľba zelená) – polia dostanú jej operandy, ona sama nie; laminát áno;
    // dlažba, obklad a mozaika nie (nepotrebuje ich žiadny zapnutý konfigurátor bez definície)
    await expect(polia).toHaveCount(4)
    await expect(page.locator('[data-rz="polia-vymer"] [data-bezna]')).toHaveCount(4)
    await expect(page.locator('[data-rz="polia-vymer"] label')).toHaveText([/^Plocha stien/, /^Plocha stropov/, /^Podlaha – laminát/, /^Maľba zelená/])
    for (const nazov of ['Plocha stien', 'Plocha stropov', 'Podlaha – laminát']) await expect(poleVymery(page, nazov)).toHaveValue('')
    await expect(poleVymery(page, 'Maľba biela')).toHaveCount(0)
    await expect(poleVymery(page, 'Podlahy spolu')).toHaveCount(0)
    await expect(poleVymery(page, 'Dlažba 60 × 60')).toHaveCount(0)
    expect(await vymeryZakazky(id)).toEqual([])

    const cennik = await polozkaCennikaSVazbou('steny')
    // bez výmery sa položka cenníka nenaviaže
    expect(vazbaZCennika(cennik, [])).toBeNull()

    // prvý operand Maľby bielej (stropy) → steny a maľba zelená vzniknú s nulou, Maľba biela s výrazom (jedna dávka)
    await poleVymery(page, 'Plocha stropov').fill('36')
    await poleVymery(page, 'Plocha stropov').press('Tab')
    await expect(poleVymery(page, 'Plocha stien')).toHaveValue('0,00')
    await expect(poleVymery(page, 'Maľba zelená')).toHaveValue('0,00')
    await poleVymery(page, 'Plocha stien').fill('72,8')
    await poleVymery(page, 'Plocha stien').press('Enter')
    await expect(poleVymery(page, 'Plocha stien')).toHaveValue('72,80')
    // ostatné polia ostali (bez hodnoty laminát)
    await expect(polia).toHaveCount(4)
    await expect(page.locator('[data-rz="polia-vymer"] [data-bezna]')).toHaveCount(1)
    await cakajNaUlozenie(page)
    const vymery = await vymeryZakazky(id)
    expect(vymery.map((v) => [v.kod, v.mj, v.vyraz])).toEqual([
      ['steny', 'm2', null],
      ['stropy', 'm2', null],
      ['malba_zelena', 'm2', null],
      ['malba_biela', 'm2', 'steny + stropy - malba_zelena'],
    ])
    expect(Number(vymery[0]?.hodnota)).toBe(72.8)
    expect(Number(vymery[2]?.hodnota)).toBe(0)
    // položka cenníka s predvolenou väzbou „steny“ sa na novú výmeru naviaže (kód bežnej výmery sedí)
    expect(vazbaZCennika(cennik, vymery.map((v, i) => ({ ...v, poradie: i })))?.kod).toBe('steny')

    // neplatné číslo sa zahodí, výmera nevznikne
    await poleVymery(page, 'Podlaha – laminát').fill('abc')
    await poleVymery(page, 'Podlaha – laminát').press('Enter')
    await expect(poleVymery(page, 'Podlaha – laminát')).toHaveValue('')
    // Vrátiť zmenu: najprv hodnota stien, potom celé prvé vyplnenie (stropy, nuly aj Maľba biela) jedným krokom
    await vratitZmenu(page).click()
    await expect(poleVymery(page, 'Plocha stien')).toHaveValue('0,00')
    await vratitZmenu(page).click()
    await expect(poleVymery(page, 'Plocha stien')).toHaveValue('')
    await expect(poleVymery(page, 'Plocha stropov')).toHaveValue('')
    await cakajNaUlozenie(page)
    expect(await vymeryZakazky(id)).toEqual([])
  } finally {
    await zmazPolozku()
    await zmazLaminat()
  }
})

test('Viac výmer a úpravy: rozbalenie v adrese, odvodená výmera s výrazom, naviazané položky vedú do konfigurátora', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id, 2)
  await viacVymer(page).click()
  await expect(viacVymer(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(page).toHaveURL(/\/vymery\?vsetky=1$/)
  await page.reload()
  await pockajNaHydrataciu(page)
  await expect(viacVymer(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('[data-rz="vsetky-vymery"] [data-vymera]')).toHaveCount(9)
  const tabulka = page.getByRole('table', { name: 'Výmery zákazky' })
  await expect(tabulka.locator('thead th')).toHaveText(['Názov', 'Kód', 'Hodnota', 'Výraz', 'Kde sa používa', 'Akcie'])

  const biela = riadokVymery(page, 'malba_biela')
  await expect(biela).toContainText('odvodená')
  await expect(biela).toContainText('malba_biela')
  await expect(biela).toContainText(/Steny\s*\+\s*Stropy\s*−\s*Zelená/)
  await expect(biela).toContainText(/95,60\s*m²/)
  await expect(riadokVymery(page, 'podlahy_spolu')).toContainText(/Laminát\s*\+\s*Dlažba/)
  // zmena zadanej výmery v poliach prepočíta odvodenú
  await poleVymery(page, 'Plocha stien').fill('80')
  await poleVymery(page, 'Plocha stien').press('Enter')
  await expect(biela).toContainText(/102,80\s*m²/)

  const steny = riadokVymery(page, 'steny')
  const prepinac = steny.getByRole('button', { name: '5 položiek' })
  await expect(prepinac).toHaveAttribute('aria-expanded', 'false')
  await prepinac.click()
  await expect(prepinac).toHaveAttribute('aria-expanded', 'true')
  const zoznam = steny.getByRole('list', { name: 'Položky naviazané na výmeru Plocha stien' })
  await expect(zoznam.getByRole('button')).toHaveCount(5)
  await cakajNaUlozenie(page)
  await zoznam.getByRole('button', { name: /^Penetrovanie stien murárske práce/ }).click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca(\?.*)?$/)
  // zbalenie zmaže parameter
  await page.goto('/vymery?vsetky=1')
  await pockajNaHydrataciu(page)
  await viacVymer(page).click()
  await expect(page).toHaveURL(/\/vymery$/)
})

test('pridanie výmery v m a bm (aj medzi poliami), odvodená s chybou výrazu, premenovanie, odstránenie; použitú odstrániť nemožno', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id, 2)
  await viacVymer(page).click()
  const vsetky = page.locator('[data-rz="vsetky-vymery"]')

  const pridaj = async (nazov: string, hodnota: string, jednotka: 'm2' | 'm' | 'bm') => {
    await vsetky.getByRole('button', { name: 'Pridať výmeru' }).click()
    const f = page.locator('[data-rz="nova-vymera"]')
    await expect(f.getByLabel('Názov')).toBeFocused()
    await f.getByLabel('Názov').fill(nazov)
    await f.getByLabel(/^Hodnota/).fill(hodnota)
    await f.locator('[data-rz="jednotka-vymery"]').selectOption(jednotka)
    await f.getByRole('button', { name: 'Pridať výmeru' }).click()
    await expect(f).toHaveCount(0)
  }
  await pridaj('Obvod kúpeľne', '9,6', 'm')
  await expect(riadokVymery(page, 'obvod_kupelne')).toContainText(/9,60\s*m(?!²)/)
  await expect(poleVymery(page, 'Obvod kúpeľne', 'm')).toHaveValue('9,60')
  await pridaj('Lišty', '12', 'bm')
  await expect(riadokVymery(page, 'listy')).toContainText(/12,00\s*bm/)
  await expect(poleVymery(page, 'Lišty', 'bm')).toHaveValue('12,00')

  // odvodená: chyba výrazu pri poli, výmery na vloženie
  await vsetky.getByRole('button', { name: 'Pridať výmeru' }).click()
  const f = page.locator('[data-rz="nova-vymera"]')
  await f.getByLabel('Názov').fill('Steny a stropy')
  await f.getByRole('button', { name: 'Odvodená' }).click()
  const vyraz = f.getByLabel('Výraz', { exact: true })
  await vyraz.fill('steny + kuchyna')
  await f.getByRole('button', { name: 'Pridať výmeru' }).click()
  await expect(f.getByRole('status').filter({ hasText: 'kuchyna' })).toBeVisible()
  await vyraz.fill('')
  await f.getByRole('button', { name: /^Steny/ }).click()
  await expect(vyraz).toHaveValue('steny')
  await vyraz.press('End')
  await vyraz.pressSequentially(' + ')
  await f.getByRole('button', { name: /^Stropy/ }).click()
  await expect(vyraz).toHaveValue('steny + stropy')
  await f.getByRole('button', { name: 'Pridať výmeru' }).click()
  const nova = riadokVymery(page, 'steny_a_stropy')
  await expect(nova).toContainText('odvodená')
  await expect(nova).toContainText(/Steny\s*\+\s*Stropy/)
  await expect(nova).toContainText(/108,80\s*m²/)

  // úprava výrazu a premenovanie cez ponuku ⋯ – v dialógu (Enter uloží, Esc zruší, focus späť na ⋯)
  const akcie = nova.getByRole('button', { name: 'Ďalšie akcie – Steny a stropy' })
  await akcie.click()
  await page.getByRole('menuitem', { name: 'Upraviť výraz' }).click()
  const editor = dialogVymery(page, 'vyraz')
  const pole = editor.getByLabel('Výraz', { exact: true })
  await expect(pole).toBeFocused()
  await expect(pole).toHaveValue('steny + stropy')
  await pole.fill('steny * 2')
  await pole.press('Escape')
  await expect(editor).toHaveCount(0)
  await expect(nova).toContainText(/108,80\s*m²/)
  await akcie.click()
  await page.getByRole('menuitem', { name: 'Upraviť výraz' }).click()
  await pole.fill('steny * 2')
  await pole.press('Enter')
  await expect(editor).toHaveCount(0)
  await expect(nova).toContainText(/145,60\s*m²/)
  await akcie.click()
  await page.getByRole('menuitem', { name: 'Premenovať' }).click()
  const dialogNazvu = dialogVymery(page, 'nazov')
  const nazov = dialogNazvu.getByLabel('Nový názov výmery')
  await expect(nazov).toBeFocused()
  await nazov.fill('Plocha stropov')
  await nazov.press('Enter')
  await expect(dialogNazvu.getByText('Výmera „Plocha stropov“ už v zákazke je.')).toBeVisible()
  await nazov.fill('Steny dvakrát')
  await nazov.press('Enter')
  await expect(dialogNazvu).toHaveCount(0)
  await expect(nova.locator('td').first()).toContainText('Steny dvakrát')

  // nepoužitá výmera sa dá odstrániť (focus sa vráti na rozbaľovač), použitá nie – dôvod pri riadku
  await nova.getByRole('button', { name: 'Ďalšie akcie – Steny dvakrát' }).click()
  await page.getByRole('menuitem', { name: 'Odstrániť výmeru' }).click()
  await expect(riadokVymery(page, 'steny_a_stropy')).toHaveCount(0)
  await expect(viacVymer(page)).toBeFocused()
  const steny = riadokVymery(page, 'steny')
  await steny.getByRole('button', { name: 'Ďalšie akcie – Plocha stien' }).click()
  await page.getByRole('menuitem', { name: 'Odstrániť výmeru' }).click()
  await expect(steny.getByRole('status')).toHaveText('Výmeru nemožno odstrániť – je na ňu naviazaných 5 položiek a používa ju výraz výmery „Maľba biela“.')
  await expect(steny).toBeVisible()

  await cakajNaUlozenie(page)
  const vymery = await vymeryZakazky(id)
  expect(vymery.filter((v) => ['obvod_kupelne', 'listy'].includes(v.kod)).map((v) => [v.kod, v.mj, Number(v.hodnota)])).toEqual([
    ['obvod_kupelne', 'm', 9.6],
    ['listy', 'bm', 12],
  ])
  expect(vymery.some((v) => v.kod === 'steny_a_stropy')).toBe(false)
})

test('návrat z konfigurátora: blok „Späť do konfigurátora … – k položke …“, formulár s jednotkou položky; Späť vedie do konfigurátora', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  const polozka = await idPolozky(id, 'Penetrovanie stien murárske práce')
  await otvorZakazku(page, id)
  const adresa = TRASY.vymeryZKonfiguratora('stavba-praca', { polozka, mj: 'bm' })
  expect(adresa).toBe(`/vymery?z=stavba-praca&polozka=${polozka}&mj=bm&vsetky=1`)
  await page.goto(adresa)
  await pockajNaHydrataciu(page)
  const blok = page.locator('[data-rz="spat-do-konfiguratora"]')
  await expect(blok).toHaveText('Späť do konfigurátora 01 Stavba – práca – k položke Penetrovanie stien murárske práce')
  await expect(blok).toHaveRole('button')
  // formulár novej výmery je hneď otvorený s jednotkou položky
  await expect(viacVymer(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('[data-rz="nova-vymera"] [data-rz="jednotka-vymery"]')).toHaveValue('bm')
  // Späť v spodnej lište vedie do konfigurátora (nie na krok 1)
  const spat = spodnaLista(page).lista.getByRole('button', { name: 'Späť' })
  await expect(spat).toBeVisible()
  await spat.click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca(\?.*)?$/)

  await page.goto(adresa)
  await pockajNaHydrataciu(page)
  await page.locator('[data-rz="spat-do-konfiguratora"]').click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca(\?.*)?$/)

  // zostava: návrat do panela zostavy; neznámy konfigurátor = bez bloku
  await page.goto(TRASY.vymeryZKonfiguratora('okna', { zostava: 'z1' }))
  await pockajNaHydrataciu(page)
  await expect(page.locator('[data-rz="spat-do-konfiguratora"]')).toHaveText('Späť do konfigurátora 07 Okná – k zostave')
  await expect(viacVymer(page)).toHaveAttribute('aria-expanded', 'false')
  await page.goto('/vymery?z=neexistuje')
  await pockajNaHydrataciu(page)
  await expect(page.locator('[data-rz="spat-do-konfiguratora"]')).toHaveCount(0)
  await expect(spodnaLista(page).lista.getByRole('link', { name: 'Späť' })).toHaveAttribute('href', '/')
})

test('odoslaná verzia: výmery iba na čítanie s jednou vetou prečo', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await odosliPoslednuVerziu(id)
  await otvorZakazku(page, id, 2)
  await expect(krok2(page).locator('[data-rz="iba-na-citanie"]')).toHaveText('Táto verzia je odoslaná (uzamknutá), preto sa výmery nedajú meniť. Zmeny urobte v novej verzii.')
  await expect(poleVymery(page, 'Plocha stien')).toHaveAttribute('readonly', '')
  await viacVymer(page).click()
  await expect(page.locator('[data-rz="vsetky-vymery"] [data-vymera]')).toHaveCount(9)
  await expect(page.getByRole('button', { name: 'Pridať výmeru' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Ďalšie akcie – / })).toHaveCount(0)
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('vidí výmery aj naviazané položky, nemení ich, nepridáva ani neodstraňuje; prázdna zákazka bez bežných polí a bez boxu výmer', async ({ page }, testInfo) => {
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
    await otvorZakazku(page, id, 2)
    await expect(krok2(page).locator('[data-rz="iba-na-citanie"]')).toHaveText('Máte prístup iba na čítanie – výmery nemôžete meniť.')
    await expect(page.locator('[data-rz="polia-vymer"] input')).toHaveCount(7)
    await expect(poleVymery(page, 'Plocha stien')).toHaveAttribute('readonly', '')
    await viacVymer(page).click()
    await expect(riadokVymery(page, 'steny').getByRole('button', { name: '5 položiek' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Pridať výmeru' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Ďalšie akcie – / })).toHaveCount(0)

    const prazdna = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
    await otvorZakazku(page, prazdna, 2)
    await expect(page.locator('[data-rz="polia-vymer"]')).toHaveCount(0)
    await expect(boxVymer(page)).toHaveCount(0)
    await expect(krok2(page)).toContainText('Zadajte miestnosti – konfigurátory z nich vypočítajú plochy. Zmeniť a doplniť ich môžete kedykoľvek.')
    await expect(boxMiestnosti(page)).toContainText('Zákazka nemá zadané miestnosti.')
    // prázdna tabuľka je iba v rozbalení „Viac výmer a úpravy“
    await expect(krok2(page)).not.toContainText('Ďalšie výmery (mimo miestností) zatiaľ nie sú.')
    await viacVymer(page).click()
    await expect(page.locator('[data-rz="vsetky-vymery"]')).toContainText('Ďalšie výmery (mimo miestností) zatiaľ nie sú.')
  })
})

test('390 px: polia v jednom stĺpci, rozbalené „Viac výmer“ bez vodorovného pretečenia', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobil-390', 'iba 390 px')
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id, 2)
  const [a, b] = await Promise.all([poleVymery(page, 'Plocha stien').boundingBox(), poleVymery(page, 'Plocha stropov').boundingBox()])
  expect(a && b && b.y > a.y + a.height - 1).toBe(true)
  expect((a?.height ?? 0) >= 44).toBe(true)
  await bezPretecenia(page)
  await viacVymer(page).click()
  await riadokVymery(page, 'malba_biela').getByRole('button', { name: /položk/ }).click()
  await bezPretecenia(page)
})
