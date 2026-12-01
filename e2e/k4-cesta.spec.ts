import type { Page } from '@playwright/test'
import { eur } from '../lib/kalkulacia/format.ts'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { zostavHlavicku, zostavPonuku } from '../lib/klient/zostav.ts'
import { bezUdajov, najdiZakazane, textyUdajov, zakazanePodoby } from '../lib/testy/strazca.ts'
import { pockajNaHydrataciu } from './priprava/hydratacia'
import {
  cakajNaUlozenie,
  hornaLista,
  krokVPase,
  nazovZakazky,
  otvorZakazky,
  riadokZakazky,
  spodnaLista,
  upracZakazky,
  zalozZakazkuVUi,
} from './priprava/k4'
import { dlazdica, poleVymery, vybraneDlazdice, zapnuteModuly } from './priprava/k4-kroky12'
import { ponuka, sledujChyby, suma, textPdf, vysledokZakazky } from './priprava/k4-ponuka'
import { dialog, GENERICKY, riadokPolozky, mnozstvo, nadpisKroku, SANITA, upracCennik, zalozPolozkuCennika, zalozZostavu } from './priprava/k4-skladanie'
import { zakazkaPodlaNazvu } from './priprava/plan'
import { BEZ_PRIHLASENIA, HESLO_E2E, POUZIVATELIA_E2E } from './priprava/stav'
import { expect, test } from './priprava/test'
import { modulyBezDefinicie } from './priprava/bez-definicie'

/**
 * Celá cesta rozpočtára Konceptu 3 na prázdnych dátach – jeden produkt, jedna cesta (náhrada zmazaných `cely-tok`
 * a `cesta-ponuky`): Nová zákazka (nič vybrané) → krok 1 (štyri konfigurátory) → krok 2 (výmery, odvodená vznikne
 * sama) → krok 3 (01 dynamický – dlaždica; Podlaha z cenníka – zostava, výmera s prepočtom súčtov z enginu,
 * chýbajúca výmera → Výmery → späť na tú istú položku,
 * vlastná položka uložená do cenníka, položka bez ceny) → krok 4 (kontrola s opravou: Doplniť cenu s focusom,
 * adresa klienta; PDF so strážcom interných údajov; odoslanie) → stav Odoslaná v Zákazkách → otvorenie na Ponuke →
 * nová verzia → zmena množstva → porovnanie verzií → druhá vydaná ponuka. Skrátená cesta na mobile. AI sprievodca
 * (mock) s prihlásením z `/novy` a návratom: plán → založenie (súčet = stred odhadu) → skladanie. Porušenia CSP,
 * cudzie domény a `/_blob/` stráži spoločná príprava (`e2e/priprava/test.ts`), chyby konzoly `sledujChyby`.
 *
 * Kolo k16: Podlaha je dynamický konfigurátor 05 (výmeru „Podlaha – laminát“ nepotrebuje) – zostavu z cenníka s výmerou
 * (laminát × 1,1) a väzbu „z výmery“ overuje konfigurátor bez definície Režijné náklady (`GENERICKY`) so skúšobnou
 * položkou a zostavou, ktoré test založí a po sebe zmaže (docs/KONFIGURATOR-PODLAHA.md §8.5).
 */

const ZAKLAD = 'K4 cesta'
const CENNIK = 'E2E cesta'
const GENERICKY_NAZOV = 'Režijné náklady'

/**
 * Skúšobná položka konfigurátora bez definície s väzbou na „Podlaha – laminát“ (17,50 € / m²) a zostava s ňou
 * (výmera × 1,1 – rezerva na prerez): krok 2 ponúkne pole laminátu, krok 3 zostavu. Názvy s predponou `CENNIK` –
 * `upracCennik` ich zmaže.
 */
async function laminatVGenerickom(projekt: string): Promise<{ polozka: string; zostava: string }> {
  const polozka = `${CENNIK} laminát ${projekt}`
  const zostava = `${CENNIK} laminát s rezervou ${projekt}`
  const id = await zalozPolozkuCennika({ nazov: polozka, modul: GENERICKY, sekcia: 'Práca', mj: 'm2', nakup: '17.5', vazba: 'podlaha_laminat' })
  await zalozZostavu({ modul: GENERICKY, nazov: zostava, polozky: [{ id, pravidlo: 'vymera', vymera: 'podlaha_laminat', koeficient: '1.1' }] })
  return { polozka, zostava }
}

// tabuľkový konfigurátor (bez definície): po k17 má definíciu každý modul 01 – 18, tento súbor si ju zruší (docs/KOLO-K17.md K6)
modulyBezDefinicie([GENERICKY, SANITA, 'okna'])

test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
  await upracCennik(CENNIK)
})

/** presne tento text (medzery aj pevné – sumy a počty ich majú) */
const presne = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s')}$`)
/** obsahuje text (medzery aj pevné) */
const obsahuje = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s'))

/** Zákazka podľa názvu (založená v UI) – id pre kontroly nad uloženými dátami. */
async function idZakazky(nazov: string): Promise<string> {
  const z = await zakazkaPodlaNazvu(nazov)
  if (!z) throw new Error(`Zákazka „${nazov}“ nevznikla.`)
  return z.zakazkaId
}

/** „Zákazka spolu“ v lište = súčet bez DPH z enginu nad uloženou zákazkou. */
async function spoluSedi(page: Page, id: string): Promise<void> {
  await cakajNaUlozenie(page)
  const { vysledok } = await vysledokZakazky(id)
  await expect(hornaLista(page).locator('[data-rz="zakazka-spolu"]')).toContainText(suma(vysledok.dph.zaklad))
}

/** Nákupné ceny, prirážky a zisk (vo všetkých podobách), ktoré sa našli v texte pre klienta. */
async function uniknute(id: string, text: string): Promise<string[]> {
  const { rozpocet, vysledok } = await vysledokZakazky(id)
  const moduly = zostavPonuku({ rozpocet, hlavicka: zostavHlavicku({ firma: {}, zakazka: 'E2E', verzia: 1, datum: '2026-11-13' }) })?.moduly ?? []
  return najdiZakazane(bezUdajov(text, textyUdajov(moduly)), zakazanePodoby(rozpocet, vysledok)).map((z) => `${z.podoba} (${z.popis})`)
}

test('celá cesta rozpočtára: prázdna zákazka → konfigurátory → výmery → skladanie → ponuka s kontrolou → PDF → odoslanie → nová verzia', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobil-390', 'na mobile je skrátená cesta (samostatný test)')
  test.setTimeout(300_000)
  const chyby = sledujChyby(page)
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  const vlastna = `${CENNIK} vyspravenie ${testInfo.project.name}`
  const bezCeny = `${CENNIK} bez ceny ${testInfo.project.name}`
  const genericky = await laminatVGenerickom(testInfo.project.name)

  // ——— Zákazky → Nová zákazka (názov, klient; adresa nie – doplní sa z kontroly ponuky)
  await otvorZakazky(page)
  await pockajNaHydrataciu(page)
  await zalozZakazkuVUi(page, { nazov, klient: 'Jana Cestová' })
  const id = await idZakazky(nazov)
  await pockajNaHydrataciu(page)

  // ——— krok 1: nič vybrané, Ďalej nepustí; tri konfigurátory
  await expect(krokVPase(page, 1)).toHaveAttribute('aria-current', 'step')
  expect(await vybraneDlazdice(page)).toEqual([])
  await expect(spodnaLista(page).dalej).toBeDisabled()
  for (const n of ['Stavba – práca', GENERICKY_NAZOV, 'Okná', 'Batérie / sanita / obklad / dlažba / radiátory']) await dlazdica(page, n).click()
  await expect(spodnaLista(page).stav).toHaveText(presne('Vybrané: 4 konfigurátory'))
  await cakajNaUlozenie(page)
  expect(await zapnuteModuly(id)).toEqual(['stavba-praca', 'okna', SANITA, GENERICKY])
  await spodnaLista(page).dalej.click()

  // ——— krok 2: výmery – iba tie, ktoré potrebujú zapnuté konfigurátory bez definície (01 počíta z miestností):
  // laminát pre položku a zostavu Režijných nákladov; vyplnenie založí iba ju (kolo k8 – žiadne výmery vzorového
  // bytu navyše)
  await expect(page).toHaveURL(/\/vymery$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Aké sú miestnosti a výmery?' })).toBeVisible()
  await expect(page.locator('[data-rz="polia-vymer"] input')).toHaveCount(1)
  await expect(poleVymery(page, 'Plocha stien')).toHaveCount(0)
  await expect(poleVymery(page, 'Maľba biela')).toHaveCount(0)
  await poleVymery(page, 'Podlaha – laminát').fill('30,24')
  await poleVymery(page, 'Podlaha – laminát').press('Tab')
  await cakajNaUlozenie(page)
  expect(vypocitajZakazku((await vysledokZakazky(id)).rozpocet).vymery.hodnoty).toEqual({ podlaha_laminat: '30.24' })
  await spodnaLista(page).dalej.click()

  // ——— krok 3: prvý konfigurátor (01 má dynamický konfigurátor – dlaždice, nie tabuľka cenníka), prvý krok
  await expect(page).toHaveURL(/\/modul\/stavba-praca$/)
  await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toHaveAttribute('data-ovladanie', 'dynamicke')
  await expect(page.locator('[data-rz="nadpis-konfiguratora"]')).toHaveText('Stavba – práca')
  await expect(nadpisKroku(page)).toHaveText('Čo sa bude búrať a odstraňovať?')
  await expect(spodnaLista(page).stav).toHaveText(presne('V tomto konfigurátore 0 položiek · 0,00 €'))
  // jednoduchá dlaždica (kusy) – riadok rozpočtu vznikne z voľby, súčet z enginu
  await page.locator('[data-rz="hlavicka-dlazdice"][data-dlazdica="vchodDem"]').click()
  await expect(page.locator('[data-rz="hlavicka-dlazdice"][data-dlazdica="vchodDem"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(spodnaLista(page).stav).toContainText(obsahuje('1 položka · 67,20 €'))
  await spoluSedi(page, id)

  // ďalší konfigurátor cez spodnú lištu: posledný krok 01 → „Ďalej: Okná“ (prázdny, bez definície)
  await page.goto('/modul/stavba-praca?krok=posledny')
  await expect(spodnaLista(page).dalej).toHaveText('Ďalej: Okná')
  await spodnaLista(page).dalej.click()
  await expect(page).toHaveURL(/\/modul\/okna/)
  await expect(nadpisKroku(page)).toHaveText('Okná – Materiál a montáž')

  // konfigurátor z cenníka (Režijné náklady): zostava jedným tlačidlom; množstvo z výmery Podlaha – laminát × 1,1
  await page.goto(`/modul/${GENERICKY}`)
  await expect(nadpisKroku(page)).toHaveText(`${GENERICKY_NAZOV} – Práca`)
  await page.locator('[data-rz="zostavy-kroku"]').getByRole('button', { name: `Pridať zostavu ${genericky.zostava}` }).click()
  const panel = dialog(page, `Hotová zostava · ${genericky.zostava}`)
  await panel.getByRole('button', { name: /^Pridať do ponuky/ }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.locator('[data-rz="zostava-pridana"]')).toContainText(`Pridaná zostava „${genericky.zostava}“`)
  const laminat = riadokPolozky(page, genericky.polozka)
  await expect(mnozstvo(laminat)).toHaveValue('33,26')
  // väzba na výmeru čipom „z výmery“ (množstvo = výmera, prepočíta sa s ňou)
  await laminat.getByRole('button', { name: `z výmery – ${genericky.polozka}` }).click()
  await laminat.getByRole('group', { name: 'Výmery zákazky' }).getByRole('button', { name: /^Podlaha – laminát/ }).click()
  await expect(laminat.locator('[data-rz="z-vymery"][data-naviazana]')).toHaveAccessibleName(/^z výmery Podlaha – laminát/)
  await expect(mnozstvo(laminat)).toHaveValue('30,24')
  await spoluSedi(page, id)

  // zmena výmery → množstvá a súčty z enginu (bez obnovenia stránky)
  await krokVPase(page, 2).click()
  await expect(page).toHaveURL(/\/vymery$/)
  await poleVymery(page, 'Podlaha – laminát').fill('40')
  await poleVymery(page, 'Podlaha – laminát').press('Enter')
  await spoluSedi(page, id)
  await krokVPase(page, 3).click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca/)
  await page.goto(`/modul/${GENERICKY}`)
  await expect(mnozstvo(riadokPolozky(page, genericky.polozka))).toHaveValue('40,00')
  await page.goto(`/modul/${SANITA}`)
  await pockajNaHydrataciu(page)

  // chýbajúca výmera: Dlažba → z výmery → Pridať výmeru → Výmery (formulár novej výmery je otvorený; cenník sanity
  // na dlažbu väzbu nemá, preto ju krok 2 ako pole neponúka) → Späť do konfigurátora na tú istú položku
  const dlazba = riadokPolozky(page, 'Dlažba')
  await dlazba.getByRole('button', { name: 'Pridať Dlažba' }).click()
  await dlazba.getByRole('button', { name: 'z výmery – Dlažba' }).click()
  await dlazba.locator('[data-rz="pridat-vymeru"]').click()
  await expect(page).toHaveURL(/\/vymery\?z=/)
  await pockajNaHydrataciu(page)
  await expect(poleVymery(page, 'Dlažba 60 × 60')).toHaveCount(0)
  const novaVymera = page.locator('[data-rz="nova-vymera"]')
  await novaVymera.getByLabel('Názov').fill('Dlažba 60 × 60')
  await novaVymera.getByLabel(/^Hodnota/).fill('6,4')
  await novaVymera.getByRole('button', { name: 'Pridať výmeru' }).click()
  await expect(novaVymera).toHaveCount(0)
  await expect(poleVymery(page, 'Dlažba 60 × 60')).toHaveValue('6,40')
  await cakajNaUlozenie(page)
  await page.locator('[data-rz="spat-do-konfiguratora"]').click()
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}`))
  const vymeryKarty = dlazba.getByRole('group', { name: 'Výmery zákazky' })
  await expect(vymeryKarty).toBeVisible()
  await vymeryKarty.getByRole('button', { name: /^Dlažba 60 × 60/ }).click()
  await expect(dlazba.locator('[data-rz="z-vymery"][data-naviazana]')).toHaveAccessibleName(/^z výmery Dlažba 60 × 60/)
  await expect(mnozstvo(dlazba)).toHaveValue('6,40')

  // vlastná položka uložená aj do cenníka; druhá bez ceny
  await page.locator('button[data-rz="vlastna-polozka"]').click()
  let v = dialog(page, 'Vlastná položka')
  await v.getByLabel('Názov').fill(vlastna)
  await v.getByLabel('Nákup / MJ (nepovinné)').fill('12')
  await v.getByRole('checkbox', { name: 'Uložiť aj do cenníka' }).check()
  await v.getByRole('button', { name: 'Pridať položku' }).click()
  await expect(v).toHaveCount(0)
  await page.locator('button[data-rz="vlastna-polozka"]').click()
  v = dialog(page, 'Vlastná položka')
  await v.getByLabel('Názov').fill(bezCeny)
  await v.getByRole('button', { name: 'Pridať položku' }).click()
  await expect(v).toHaveCount(0)
  await expect(spodnaLista(page).stav).toContainText(obsahuje('1 bez ceny'))
  await cakajNaUlozenie(page)
  const sanita = (await vysledokZakazky(id)).rozpocet.moduly.find((m) => m.kod === SANITA)!
  // uložená do cenníka = položka zákazky má odkaz na cenník; druhá ostáva mimo cenníka
  expect(sanita.polozky.find((p) => p.predmet === vlastna)?.katalogPolozkaId).toBeTruthy()
  expect(sanita.polozky.find((p) => p.predmet === bezCeny)?.katalogPolozkaId ?? null).toBeNull()

  // ——— krok 4: Ponuka – kontrola s opravou
  await spodnaLista(page).dalej.click()
  // z posledného konfigurátora (Režijné náklady – za Batériami / sanitou) na ponuku
  await page.goto('/modul/' + SANITA + '?krok=posledny')
  await expect(spodnaLista(page).dalej).toHaveText(`Ďalej: ${GENERICKY_NAZOV}`)
  await page.goto(`/modul/${GENERICKY}?krok=posledny`)
  await expect(spodnaLista(page).dalej).toHaveText('Ďalej: Ponuka')
  await spodnaLista(page).dalej.click()
  await expect(page).toHaveURL(/\/ponuka$/)
  const p = ponuka(page)
  // konfigurátor bez položiek (Okná) sa v ponuke nevypisuje
  await expect(p.riadky).toHaveCount(3)
  await expect(p.riadok('okna')).toHaveCount(0)
  const k = p.kontrola
  await expect(k.locator(`[data-nalez="${SANITA}"]`)).toContainText(obsahuje('1 položka bez ceny'))

  // Doplniť → krok položky, Podrobnosti s focusom v Nákup / MJ (súhra kontroly so skladaním)
  await k.getByRole('button', { name: /^Doplniť – \d+ Batérie/ }).click()
  await expect(page).toHaveURL(new RegExp(`/modul/${SANITA}`))
  const podrobnosti = dialog(page, bezCeny)
  await expect(podrobnosti.getByRole('textbox', { name: /Nákup/ })).toBeFocused()
  await page.keyboard.type('20')
  await page.keyboard.press('Enter')
  await podrobnosti.getByRole('button', { name: 'Hotovo' }).click()
  await expect(spodnaLista(page).stav).not.toContainText('bez ceny')
  await krokVPase(page, 4).click()
  await expect(page).toHaveURL(/\/ponuka$/)
  await expect(k.locator(`[data-nalez="${SANITA}"]`)).toHaveCount(0)

  // adresa klienta z kontroly → dialóg s focusom na Adrese
  await k.getByRole('button', { name: 'Doplniť adresu klienta' }).click()
  const klient = page.getByRole('dialog', { name: 'Klient a platnosť ponuky' })
  await expect(klient.getByLabel('Adresa', { exact: true })).toBeFocused()
  await page.keyboard.type('Cestová 7, Banská Bystrica')
  await klient.getByRole('button', { name: 'Uložiť' }).click()
  await expect(p.hlavicka).toContainText('Jana Cestová · Cestová 7, Banská Bystrica')
  await expect(k.locator('[data-nalez="adresa"]')).toHaveCount(0)

  // súčty Ponuky = engine; PDF pre klienta bez nákupu, prirážky a zisku
  await cakajNaUlozenie(page)
  const { vysledok } = await vysledokZakazky(id)
  await expect(p.spoluSDph).toContainText(suma(vysledok.dph.sDph))
  const pdf = await textPdf(page, '/api/export/pdf')
  for (const t of [nazov, 'Jana Cestová', 'Cestová 7, Banská Bystrica', 'Stavba – práca', vlastna]) expect(pdf).toContain(t)
  expect(await uniknute(id, pdf)).toEqual([])

  // odoslanie (potvrdenie) → verzia uzamknutá, vydaná ponuka
  await p.ciny.getByRole('button', { name: 'Odoslať klientovi' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
  await expect(p.stavVerzie).toContainText(/^Verzia 1 je uzamknutá ako odoslaná/)
  await expect(p.vydaneRiadky).toHaveCount(1)

  // ——— Zákazky: stav Odoslaná; zákazka s položkami sa otvorí na Ponuke (kde pokračovať)
  await otvorZakazky(page)
  const riadok = riadokZakazky(page, nazov)
  // stav je štítok v riadku (Vzhľad B §4.1), riadok nesie data-stav; popis riadku = číslo · klient
  await expect(riadok).toHaveAttribute('data-stav', 'odoslane')
  await expect(riadok.locator('[data-rz="stav-zakazky"]:visible')).toHaveText('odoslaná')
  await expect(riadok.locator('[data-rz="popis-zakazky"]')).toHaveText(/ · Jana Cestová$/)
  await pockajNaHydrataciu(page)
  await riadok.getByRole('button', { name: new RegExp(`^${nazov}`) }).click()
  await expect(page).toHaveURL(/\/ponuka$/)

  // nová verzia → zmena množstva → porovnanie → druhá vydaná ponuka
  await p.stavVerzie.getByRole('button', { name: 'Vytvoriť novú verziu' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Vytvorená verzia 2' })).toBeVisible()
  await page.goto(`/modul/${SANITA}`)
  const karta = riadokPolozky(page, vlastna)
  await mnozstvo(karta).press('ArrowUp')
  await expect(mnozstvo(karta)).toHaveValue(/^2/)
  await cakajNaUlozenie(page)
  await hornaLista(page).locator('[data-rz="nazov-zakazky"]').click()
  await expect(page).toHaveURL(new RegExp(`/zakazky/${id}$`))
  const verzie = page.locator('[data-rz="verzie"]')
  await verzie.getByRole('button', { name: 'Porovnať verzie' }).click()
  await verzie.getByRole('group', { name: 'Porovnanie verzií' }).getByRole('button', { name: 'Porovnať' }).click()
  const porovnanie = page.locator('[data-rz="porovnanie"]')
  await expect(porovnanie).toContainText('Verzia 1 → Verzia 2')
  await expect(porovnanie).toContainText(vlastna)
  await page.getByRole('link', { name: 'Otvoriť zákazku' }).click()
  await expect(page).toHaveURL(/\/ponuka$/)
  await p.ciny.getByRole('button', { name: 'Odoslať klientovi' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
  await expect(p.stavVerzie).toContainText(/^Verzia 2 je uzamknutá ako odoslaná/)
  await expect(p.vydaneRiadky).toHaveCount(2)
  expect(chyby).toEqual([])
})

test('skrátená cesta na mobile: nová zákazka → jeden konfigurátor → výmera → položka → ponuka → PDF', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobil-390', 'iba na mobile')
  test.setTimeout(180_000)
  const chyby = sledujChyby(page)
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  await otvorZakazky(page)
  await pockajNaHydrataciu(page)
  await zalozZakazkuVUi(page, { nazov, klient: 'Ján Mobilný', adresa: 'Mobilná 1, Košice' })
  const id = await idZakazky(nazov)
  await pockajNaHydrataciu(page)
  // konfigurátor z cenníka s položkou naviazanou na výmeru (kolo k16 – Podlaha je dynamická)
  await laminatVGenerickom(testInfo.project.name)
  await dlazdica(page, GENERICKY_NAZOV).click()
  await expect(spodnaLista(page).stav).toHaveText(presne('Vybrané: 1 konfigurátor'))
  await spodnaLista(page).dalej.click()
  await expect(page).toHaveURL(/\/vymery$/)
  await poleVymery(page, 'Podlaha – laminát').fill('30,24')
  await poleVymery(page, 'Podlaha – laminát').press('Enter')
  await spodnaLista(page).dalej.click()
  await expect(page).toHaveURL(new RegExp(`/modul/${GENERICKY}`))
  // stav lišty v jednom riadku
  await expect(spodnaLista(page).stav).toHaveText(presne('V tomto konfigurátore 0 položiek · 0,00 €'))
  const vyska = await spodnaLista(page).stav.evaluate((el) => el.getBoundingClientRect().height)
  expect(vyska).toBeLessThan(30)
  const prva = page.locator('[data-karta]').first()
  await prva.getByRole('button', { name: /^Pridať / }).click()
  await spoluSedi(page, id)
  // Režijné náklady majú jednu sekciu a sú jediným konfigurátorom – Ďalej vedie rovno na ponuku
  await expect(spodnaLista(page).dalej).toHaveText('Ďalej: Ponuka')
  await spodnaLista(page).dalej.click()
  await expect(page).toHaveURL(/\/ponuka$/)
  await expect(ponuka(page).riadky).toHaveCount(1)
  const pdf = await textPdf(page, '/api/export/pdf')
  expect(pdf).toContain('Ján Mobilný')
  expect(await uniknute(id, pdf)).toEqual([])
  const [w, okno] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
  expect(w).toBeLessThanOrEqual(okno as number)
  expect(chyby).toEqual([])
})

test.describe('AI sprievodca (mock) s prihlásením', () => {
  test.use({ storageState: BEZ_PRIHLASENIA })

  test('/novy bez prihlásenia → prihlásenie s návratom → plán → zákazka (súčet = stred odhadu) → skladanie', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
    test.setTimeout(180_000)
    const chyby = sledujChyby(page)
    const nazov = nazovZakazky(ZAKLAD, testInfo)
    await page.goto('/novy')
    await expect(page).toHaveURL(/\/prihlasenie\?spat=%2Fnovy$/)
    await page.getByLabel('E-mail').fill(POUZIVATELIA_E2E.rozpoctar.email)
    await page.getByLabel('Heslo', { exact: true }).fill(HESLO_E2E)
    await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
    await expect(page).toHaveURL(/\/novy$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Čo sa bude rekonštruovať?' })).toBeVisible()
    await pockajNaHydrataciu(page)
    for (const [kluc, hodnota] of [['typ', 'byt'], ['rozsah', 'kompletná rekonštrukcia'], ['plocha', '68'], ['standard', 'stredný']] as const) {
      await page.locator(`[data-w="${kluc}"]`).fill(hodnota)
    }
    await page.getByRole('button', { name: 'Navrhnúť plán', exact: true }).click()
    const plan = page.locator('[data-rz="plan"]')
    await expect(plan).toBeVisible({ timeout: 20_000 })
    const odhad = (await plan.locator('[data-rz="odhad-sumy"]').innerText()).split('±')[0]?.trim() ?? ''
    await plan.getByLabel('Názov zákazky').fill(nazov)
    await plan.getByRole('button', { name: 'Založiť zákazku' }).click()
    await expect(page).toHaveURL(/\/$/, { timeout: 20_000 })
    await pockajNaHydrataciu(page)
    await expect(page.locator('[data-rz="hlaska-planu"]')).toContainText('Zákazka je založená podľa plánu.')
    // konfigurátory podľa zadania (nie podľa predvýberu prázdnej zákazky)
    const id = await idZakazky(nazov)
    expect((await zapnuteModuly(id)).length).toBeGreaterThan(5)
    // bez zmeny konfigurátorov je súčet zákazky presne stred odhadu z plánu (engine nad uloženými dátami)
    const { vysledok } = await vysledokZakazky(id)
    expect(eur(vysledok.dph.zaklad)).toBe(odhad)
    await expect(hornaLista(page).locator('[data-rz="zakazka-spolu"]')).toContainText(suma(vysledok.dph.zaklad))
    await spodnaLista(page).dalej.click()
    await expect(page).toHaveURL(/\/vymery$/)
    await spodnaLista(page).dalej.click()
    await expect(page).toHaveURL(/\/modul\/stavba-praca/)
    // 01 má dynamický konfigurátor: riadky skopírované zo vzoru sú „Pôvodné položky“ v rozpočte naživo (§8.1)
    await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toHaveAttribute('data-ovladanie', 'dynamicke')
    await expect(page.locator('[data-rz="nadpis-konfiguratora"]')).toHaveText('Stavba – práca')
    await expect(page.locator('[data-rz="rozpocet-stlpec"] [data-rz="povodne-polozky"]')).toContainText(/Pôvodné položky \(\d+\)/)
    expect(chyby).toEqual([])
  })
})
