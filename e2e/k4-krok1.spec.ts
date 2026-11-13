import { expect, test } from './priprava/test'
import { odosliPoslednuVerziu } from './priprava/databaza'
import { pockajNaHydrataciu } from './priprava/hydratacia'
import { cakajNaUlozenie, nazovZakazky, otvorZakazku, prejdiNaKrok, prihlasenyAko, spodnaLista, upracZakazky, vratitZmenu, zalozZakazku, zalozZakazkuVUi } from './priprava/k4'
import {
  bezPretecenia,
  dlazdica,
  dlazdicaPodlaKodu,
  kodyDlazdic,
  krok1,
  nastavDlazdiceVSprave,
  nastavZapnuteModuly,
  potvrdenieVypnutia,
  vybraneDlazdice,
  zapnuteModuly,
} from './priprava/k4-kroky12'

/**
 * Krok 1 zákazky – Konfigurátory (Koncept 3 §4.2): otázka, dlaždice v štyroch tichých skupinách, výber = zapnutie
 * konfigurátora (operácia, Vrátiť zmenu), potvrdenie pri konfigurátore s položkami, poradie a skrytie zo Správy, nová
 * zákazka, žiadny výber, Čitateľ, odoslaná verzia, klávesnica a 390 px. Zákazky z testu sa po ňom zmažú.
 */

const ZAKLAD = 'K4 krok 1'

test.afterAll(() => upracZakazky(ZAKLAD))

test('otázka, štyri tiché skupiny, dlaždice s počtom položiek bez peňazí; lišta Zákazky · Vybrané · Ďalej na Výmery', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  await expect(page).toHaveTitle('Konfigurátory – MacGuyver')
  const k = krok1(page)
  await expect(k.getByRole('heading', { level: 1 })).toHaveText('Čo sa bude v tejto zákazke robiť?')
  await expect(k).toContainText('Vyberte konfigurátory. Ďalšie pridáte kedykoľvek neskôr.')
  await expect(k.getByRole('heading', { level: 2 })).toHaveText(['Stavebné práce a inštalácie', 'Povrchy, okná a dvere', 'Interiér a vybavenie', 'Réžia'])
  // skupina má názov (region s nadpisom)
  await expect(k.getByRole('region', { name: 'Povrchy, okná a dvere' }).locator('[data-kod]')).toHaveCount(6)
  expect(await kodyDlazdic(page)).toHaveLength(18)
  expect(await vybraneDlazdice(page)).toHaveLength(18)
  await expect(dlazdica(page, 'Stavba – práca')).toContainText(/51\spoložiek/)
  await expect(dlazdica(page, 'Kamenárstvo')).toContainText(/1\spoložka/)
  await expect(dlazdica(page, 'Podlaha')).toContainText(/4\spoložky/)
  await expect(dlazdica(page, 'Podlaha').locator('img')).toHaveAttribute('src', '/assets/ikony/ikona-05.webp')
  // žiadne peniaze, odkazy ani farby skupín – dlaždica je prepínacie tlačidlo
  await expect(k).not.toContainText('€')
  await expect(k.locator('a')).toHaveCount(0)
  await expect(k.locator('[data-g]')).toHaveCount(0)
  expect(await dlazdica(page, 'Podlaha').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(243, 245, 255)')
  expect(await dlazdica(page, 'Podlaha').evaluate((el) => getComputedStyle(el).boxShadow)).toContain('inset')

  const s = spodnaLista(page)
  await expect(s.stav).toHaveText(/^Vybrané:\s18\skonfigurátorov$/)
  await expect(s.lista.getByRole('link', { name: 'Zákazky' })).toHaveAttribute('href', '/zakazky')
  await expect(s.dalej).toHaveText('Ďalej')
  await expect(s.dalej).toHaveAttribute('href', '/vymery')
  await s.dalej.click()
  await expect(page).toHaveURL(/\/vymery$/)
})

test('klik iba vyberá a ruší výber (nenaviguje); počet v lište; Vrátiť zmenu; výber sa uloží', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await nastavZapnuteModuly(id, ['podlaha', 'dvere'])
  await otvorZakazku(page, id)
  const s = spodnaLista(page)
  await expect(s.stav).toHaveText(/^Vybrané:\s2\skonfigurátory$/)
  expect(await vybraneDlazdice(page)).toEqual(['podlaha', 'dvere'])
  // prázdny konfigurátor nemá počet položiek
  await expect(dlazdica(page, 'Okná')).toHaveText('Okná')

  await dlazdica(page, 'Okná').click()
  await expect(dlazdica(page, 'Okná')).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(/\/$/)
  await expect(s.stav).toHaveText(/^Vybrané:\s3\skonfigurátory$/)
  // bez položiek sa zrušenie výberu nepýta
  await dlazdica(page, 'Podlaha').click()
  await expect(potvrdenieVypnutia(page)).toHaveCount(0)
  await expect(dlazdica(page, 'Podlaha')).toHaveAttribute('aria-pressed', 'false')
  await expect(s.stav).toHaveText(/^Vybrané:\s2\skonfigurátory$/)
  await cakajNaUlozenie(page)
  expect(await zapnuteModuly(id)).toEqual(['okna', 'dvere'])

  await vratitZmenu(page).click()
  await expect(dlazdica(page, 'Podlaha')).toHaveAttribute('aria-pressed', 'true')
  await cakajNaUlozenie(page)
  expect(await zapnuteModuly(id)).toEqual(['podlaha', 'okna', 'dvere'])
  await page.reload()
  await pockajNaHydrataciu(page)
  expect(await vybraneDlazdice(page)).toEqual(['podlaha', 'okna', 'dvere'])
  // Skladanie v páse krokov začína prvým vybraným konfigurátorom
  await expect(page.getByRole('navigation', { name: 'Postup zákazky' }).getByRole('link', { name: /^Krok 3/ })).toHaveAttribute('href', '/modul/podlaha')
})

test('bez výberu: výzva v lište a Ďalej neaktívne (aj na Výmerách); po výbere vedie Ďalej ďalej', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await nastavZapnuteModuly(id, [])
  await otvorZakazku(page, id)
  const s = spodnaLista(page)
  await expect(s.stav).toHaveText('Vyberte aspoň jeden konfigurátor')
  await expect(s.dalej).toBeDisabled()
  expect(await vybraneDlazdice(page)).toEqual([])

  // Výmery bez vybraného konfigurátora: Ďalej vedie späť na krok 1 a stav povie prečo
  await prejdiNaKrok(page, 2)
  await expect(spodnaLista(page).stav).toHaveText('Najprv vyberte aspoň jeden konfigurátor')
  await expect(spodnaLista(page).dalej).toHaveText('Vybrať konfigurátory')
  await spodnaLista(page).dalej.click()
  await expect(page).toHaveURL(/\/$/)

  await dlazdica(page, 'Režijné náklady').click()
  await expect(s.stav).toHaveText(/^Vybrané:\s1\skonfigurátor$/)
  await expect(s.dalej).toBeEnabled()
  await s.dalej.click()
  await expect(page).toHaveURL(/\/vymery$/)
  await expect(spodnaLista(page).dalej).toHaveAttribute('href', '/modul/rezijne-naklady')
  await cakajNaUlozenie(page)
})

test('konfigurátor s položkami: zrušenie výberu sa spýta (Nechať zapnutý / Esc / Vypnúť), focus späť na dlaždicu', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  const podlaha = dlazdica(page, 'Podlaha')
  const d = potvrdenieVypnutia(page)

  await podlaha.click()
  await expect(d).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Vypnúť konfigurátor Podlaha?' })).toBeVisible()
  await expect(d).toContainText(/Konfigurátor má 4\spoložky\. Ostanú v zákazke, len nepôjdu do ponuky\./)
  await expect(d.getByRole('button', { name: 'Vypnúť' })).toBeFocused()
  await d.getByRole('button', { name: 'Nechať zapnutý' }).click()
  await expect(d).toHaveCount(0)
  await expect(podlaha).toHaveAttribute('aria-pressed', 'true')
  await expect(podlaha).toBeFocused()

  // klávesnicou: Medzera otvorí potvrdenie, Esc ho zavrie bez zmeny
  await page.keyboard.press('Space')
  await expect(d).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(d).toHaveCount(0)
  await expect(podlaha).toHaveAttribute('aria-pressed', 'true')
  await expect(podlaha).toBeFocused()

  await podlaha.click()
  await d.getByRole('button', { name: 'Vypnúť' }).click()
  await expect(podlaha).toHaveAttribute('aria-pressed', 'false')
  // položky ostali v zákazke
  await expect(podlaha).toContainText(/4\spoložky/)
  await expect(spodnaLista(page).stav).toHaveText(/^Vybrané:\s17\skonfigurátorov$/)
  await cakajNaUlozenie(page)
  expect(await zapnuteModuly(id)).not.toContain('podlaha')
  // Ctrl Z mimo poľa vráti vypnutie
  await page.keyboard.press('Control+z')
  await expect(podlaha).toHaveAttribute('aria-pressed', 'true')
  await cakajNaUlozenie(page)
  expect(await zapnuteModuly(id)).toContain('podlaha')
})

test('poradie a skrytie dlaždíc zo Správy: poradie v skupine, skrytý konfigurátor sa ukáže, iba ak má položky alebo je vybraný', async ({ page }, testInfo) => {
  const obnov = await nastavDlazdiceVSprave({
    klimatizacie: { poradie: 4 },
    elektroinstalacia: { poradie: 17 },
    okna: { skryty: true },
    mobiliar: { skryty: true },
    kamenarstvo: { skryty: true },
  })
  try {
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
    await nastavZapnuteModuly(id, ['kamenarstvo', 'podlaha'])
    await otvorZakazku(page, id)
    expect(await kodyDlazdic(page, 'stavba')).toEqual(['stavba-praca', 'stavba-material', 'zdravotechnika', 'klimatizacie', 'elektroinstalacia'])
    expect(await kodyDlazdic(page)).toHaveLength(16)
    await expect(dlazdicaPodlaKodu(page, 'okna')).toHaveCount(0)
    await expect(dlazdicaPodlaKodu(page, 'mobiliar')).toHaveCount(0)
    // skrytý, ale vybraný: ukáže sa (inak by šiel do skladania neviditeľný) a po zrušení výberu nezmizne pod rukou
    await expect(dlazdicaPodlaKodu(page, 'kamenarstvo')).toHaveAttribute('data-skryta', 'true')
    await dlazdicaPodlaKodu(page, 'kamenarstvo').click()
    await expect(dlazdicaPodlaKodu(page, 'kamenarstvo')).toHaveAttribute('aria-pressed', 'false')
    await cakajNaUlozenie(page)
    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(dlazdicaPodlaKodu(page, 'kamenarstvo')).toHaveCount(0)

    // skrytý s položkami (vzor): ukáže sa
    const vzor = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
    await otvorZakazku(page, vzor)
    await expect(dlazdicaPodlaKodu(page, 'okna')).toBeVisible()
    await expect(dlazdicaPodlaKodu(page, 'mobiliar')).toBeVisible()
    expect(await kodyDlazdic(page)).toHaveLength(18)
  } finally {
    await obnov()
  }
})

test('nová prázdna zákazka z dialógu: nič nie je vybrané (Ďalej nepustí), predvybrané sú iba konfigurátory „Predvybraný v novej zákazke“', async ({ page }, testInfo) => {
  // naplnenie Správy (a migrácia 0012) nič nepredvyberá
  await zalozZakazkuVUi(page, { nazov: nazovZakazky(ZAKLAD, testInfo) })
  await pockajNaHydrataciu(page)
  expect(await vybraneDlazdice(page)).toEqual([])
  await expect(spodnaLista(page).stav).toHaveText('Vyberte aspoň jeden konfigurátor')
  await expect(spodnaLista(page).dalej).toBeDisabled()

  const obnov = await nastavDlazdiceVSprave({ kamenarstvo: { predvoleneZapnuty: true }, podlaha: { predvoleneZapnuty: true } })
  try {
    await zalozZakazkuVUi(page, { nazov: nazovZakazky(`${ZAKLAD} predvýber`, testInfo) })
    await pockajNaHydrataciu(page)
    expect(await vybraneDlazdice(page)).toEqual(['podlaha', 'kamenarstvo'])
    await expect(spodnaLista(page).stav).toHaveText(/^Vybrané:\s2\skonfigurátory$/)
  } finally {
    await obnov()
  }
})

test('odoslaná verzia: výber sa nedá meniť, jedna veta prečo; Ďalej funguje', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await odosliPoslednuVerziu(id)
  await otvorZakazku(page, id)
  await expect(krok1(page).locator('[data-rz="iba-na-citanie"]')).toHaveText(
    'Táto verzia je odoslaná klientovi, preto sa výber konfigurátorov nedá meniť. Zmeny urobte v novej verzii.',
  )
  await expect(dlazdica(page, 'Podlaha')).toHaveAttribute('aria-disabled', 'true')
  // aria-disabled: dlaždica ostáva v poradí Tab (čítačka povie stav), klik nič nezmení
  await dlazdica(page, 'Podlaha').click({ force: true })
  await expect(potvrdenieVypnutia(page)).toHaveCount(0)
  await dlazdica(page, 'Okná').click({ force: true })
  await expect(dlazdica(page, 'Okná')).toHaveAttribute('aria-pressed', 'true')
  await expect(vratitZmenu(page)).toBeDisabled()
  await spodnaLista(page).dalej.click()
  await expect(page).toHaveURL(/\/vymery$/)
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('vidí, čo je vybrané, bez možnosti meniť; Ďalej funguje', async ({ page }, testInfo) => {
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
    await nastavZapnuteModuly(id, ['stavba-praca', 'podlaha'])
    await otvorZakazku(page, id)
    await expect(krok1(page).locator('[data-rz="iba-na-citanie"]')).toHaveText('Máte prístup iba na čítanie – výber konfigurátorov nemôžete meniť.')
    expect(await vybraneDlazdice(page)).toEqual(['stavba-praca', 'podlaha'])
    await dlazdica(page, 'Podlaha').click({ force: true })
    await dlazdica(page, 'Okná').click({ force: true })
    await expect(potvrdenieVypnutia(page)).toHaveCount(0)
    expect(await vybraneDlazdice(page)).toEqual(['stavba-praca', 'podlaha'])
    await expect(spodnaLista(page).stav).toHaveText(/^Vybrané:\s2\skonfigurátory$/)
    await spodnaLista(page).dalej.click()
    await expect(page).toHaveURL(/\/vymery$/)
  })
})

test('klávesnica: dlaždice v poradí Tab s aria-pressed, Medzera a Enter prepnú, šípky presúvajú focus; číslice nikam nevedú', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await nastavZapnuteModuly(id, ['stavba-praca'])
  await otvorZakazku(page, id)
  // Tab z pásu krokov: ďalšia zastávka po kroku 4 je prvá dlaždica
  await page.getByRole('navigation', { name: 'Postup zákazky' }).getByRole('link', { name: /^Krok 4/ }).focus()
  await page.keyboard.press('Tab')
  await expect(dlazdica(page, 'Stavba – práca')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  const material = dlazdica(page, 'Stavba – materiál')
  await expect(material).toBeFocused()
  await page.keyboard.press('Space')
  await expect(material).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Enter')
  await expect(material).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('ArrowLeft')
  await expect(dlazdica(page, 'Stavba – práca')).toBeFocused()
  const pred = await dlazdica(page, 'Stavba – práca').boundingBox()
  await page.keyboard.press('ArrowDown')
  const dalsia = page.locator(':focus')
  await expect(dalsia).toHaveAttribute('data-kod', /.+/)
  expect(((await dalsia.boundingBox())?.y ?? 0) > (pred?.y ?? 0)).toBe(true)
  // zrušené číselné skratky rozcestníka
  await page.keyboard.press('5')
  await page.waitForTimeout(700)
  await expect(page).toHaveURL(/\/$/)
  await cakajNaUlozenie(page)
})

test('390 px: dve dlaždice v riadku, lišta bez vodorovného pretečenia', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobil-390', 'iba 390 px')
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  const [a, b, c] = await Promise.all(['Stavba – práca', 'Stavba – materiál', 'Zdravotechnika'].map((n) => dlazdica(page, n).boundingBox()))
  expect(a && b && Math.abs(a.y - b.y) < 1).toBe(true)
  expect(a && c && c.y > a.y + a.height - 1).toBe(true)
  expect((a?.height ?? 0) >= 44).toBe(true)
  await bezPretecenia(page)
  await expect(spodnaLista(page).lista).toBeVisible()
})
