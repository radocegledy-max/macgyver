import { expect, test } from './priprava/test'
import { odosliPoslednuVerziu } from './priprava/databaza'
import { pockajNaHydrataciu } from './priprava/hydratacia'
import {
  cakajNaUlozenie,
  krokVPase,
  nazovZakazky,
  otvorZakazku,
  prejdiNaKrok,
  prihlasenyAko,
  spodnaLista,
  tlacidloHladat,
  upracZakazky,
  vratitZmenu,
  zalozZakazku,
  zalozZakazkuVUi,
} from './priprava/k4'
import {
  bezPretecenia,
  dlazdica,
  dlazdicaPodlaKodu,
  kodyDlazdic,
  krok1,
  nastavDlazdiceVSprave,
  nastavZapnuteModuly,
  oznamVypnutia,
  vybraneDlazdice,
  zapnuteModuly,
  zrusitVyber,
} from './priprava/k4-kroky12'

/**
 * Krok 1 zákazky – Konfigurátory (Vzhľad B §4.2, Koncept 3 §4.2): otázka, dlaždice v štyroch skupinách so štítkom
 * skupiny, výber = zapnutie konfigurátora (operácia, Vrátiť zmenu), vypnutie bez otázky s oznamom a „Vrátiť“ pri
 * konfigurátore s položkami, „Zrušiť výber“ (jeden krok histórie), poradie a skrytie zo Správy, nová zákazka, žiadny
 * výber, Čitateľ, odoslaná verzia, klávesnica, mriežka (dlhé názvy najviac na dva riadky) a 390 px. Zákazky z testu
 * sa po ňom zmažú.
 */

const ZAKLAD = 'K4 krok 1'

test.afterAll(() => upracZakazky(ZAKLAD))

test('otázka, štyri skupiny so štítkom, dlaždice s počtom položiek bez peňazí; lišta Zákazky · Vybrané · Ďalej: Výmery', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  await expect(page).toHaveTitle('Konfigurátory – MacGuyver')
  const k = krok1(page)
  await expect(k.getByRole('heading', { level: 1 })).toHaveText('Čo sa bude v tejto zákazke robiť?')
  await expect(k).toContainText('Vyberte konfigurátory. Ďalšie pridáte kedykoľvek neskôr.')
  await expect(k.getByRole('heading', { level: 2 })).toHaveText(['Stavebné práce a inštalácie', 'Povrchy, okná a dvere', 'Interiér a vybavenie', 'Réžia'])
  // štítok skupiny 11 px / 800 verzálkami (Vzhľad B §2)
  await expect(k.getByRole('heading', { level: 2 }).first()).toHaveCSS('font-size', '11px')
  await expect(k.getByRole('heading', { level: 2 }).first()).toHaveCSS('text-transform', 'uppercase')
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
  // vybraná = plocha `vybrany` (#F5F5FF) a rámik 2 px akcentom (inset)
  expect(await dlazdica(page, 'Podlaha').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(245, 245, 255)')
  expect(await dlazdica(page, 'Podlaha').evaluate((el) => getComputedStyle(el).boxShadow)).toContain('inset')

  const s = spodnaLista(page)
  await expect(s.stav).toHaveText(/^Vybrané:\s18\skonfigurátorov$/)
  // tiché „Zrušiť výber“ za stavom (mimo jeho živej oblasti), bez oznamu
  await expect(zrusitVyber(page)).toBeVisible()
  await expect(oznamVypnutia(page).oznam).toHaveText('')
  await expect(s.lista.getByRole('link', { name: 'Zákazky' })).toHaveAttribute('href', '/zakazky')
  await expect(s.dalej).toHaveText('Ďalej: Výmery')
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
  // prázdny konfigurátor nemá počet položiek (pred názvom číslo konfigurátora – kolo k22 C6)
  await expect(dlazdica(page, 'Okná')).toHaveText('07 Okná')

  await dlazdica(page, 'Okná').click()
  await expect(dlazdica(page, 'Okná')).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(/\/$/)
  await expect(s.stav).toHaveText(/^Vybrané:\s3\skonfigurátory$/)
  // bez položiek: samotné prepnutie, bez otázky aj bez oznamu
  await dlazdica(page, 'Podlaha').click()
  await expect(dlazdica(page, 'Podlaha')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(oznamVypnutia(page).oznam).toHaveText('')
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
  // Skladanie v krokoch zákazky začína prvým vybraným konfigurátorom
  await expect(krokVPase(page, 3)).toHaveAttribute('href', '/modul/podlaha')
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

test('konfigurátor s položkami: vypnutie hneď, bez otázky; oznam s Vrátiť (focus späť na dlaždicu), Ctrl Z', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  const podlaha = dlazdica(page, 'Podlaha')
  const o = oznamVypnutia(page)
  const s = spodnaLista(page)

  await podlaha.click()
  await expect(podlaha).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(podlaha).toBeFocused()
  // položky ostali v zákazke – oznam to povie aj s rozdielom ponuky (kolo k24 a-B1), dlaždica ich počíta ďalej
  await expect(o.text).toHaveText(/^Konfigurátor Podlaha nepôjde do ponuky ani PDF \(-[\d\s,]+€\) · položky ostávajú uložené$/)
  await expect(o.oznam.getByRole('status')).toContainText('Konfigurátor Podlaha nepôjde do ponuky ani PDF')
  await expect(podlaha).toContainText(/4\spoložky/)
  await expect(s.stav).toHaveText(/^Vybrané:\s17\skonfigurátorov$/)
  await cakajNaUlozenie(page)
  expect(await zapnuteModuly(id)).not.toContain('podlaha')

  // Vrátiť: konfigurátor je späť vo výbere, oznam zmizne, focus na dlaždicu
  await o.vratit.click()
  await expect(podlaha).toHaveAttribute('aria-pressed', 'true')
  await expect(o.oznam).toHaveText('')
  await expect(podlaha).toBeFocused()
  await expect(s.stav).toHaveText(/^Vybrané:\s18\skonfigurátorov$/)
  await cakajNaUlozenie(page)
  expect(await zapnuteModuly(id)).toContain('podlaha')

  // ďalšie prepnutie oznam nahradí; zapnutie konfigurátora s položkami povie, že je znova v ponuke (kolo k24 a-B1)
  await podlaha.click()
  await dlazdica(page, 'Kamenárstvo').click()
  await expect(o.text).toHaveText(/^Konfigurátor Kamenárstvo nepôjde do ponuky ani PDF \([+-]?[\d\s,]+€\) · položky ostávajú uložené$/)
  await dlazdica(page, 'Kamenárstvo').click()
  await expect(o.text).toHaveText(/^Konfigurátor Kamenárstvo je znova v ponuke \([+-]?[\d\s,]+€\)$/)
  await expect(podlaha).toHaveAttribute('aria-pressed', 'false')
  await podlaha.click()

  // klávesnicou: Medzera vypne hneď; Ctrl Z mimo poľa vypnutie vráti a oznam zmizne
  await podlaha.focus()
  await page.keyboard.press('Space')
  await expect(podlaha).toHaveAttribute('aria-pressed', 'false')
  await expect(o.vratit).toBeVisible()
  await cakajNaUlozenie(page)
  expect(await zapnuteModuly(id)).not.toContain('podlaha')
  await page.keyboard.press('Control+z')
  await expect(podlaha).toHaveAttribute('aria-pressed', 'true')
  await expect(o.oznam).toHaveText('')
  await cakajNaUlozenie(page)
  expect(await zapnuteModuly(id)).toHaveLength(18)
})

test('Zrušiť výber: vypne všetky naraz bez otázky, položky ostanú; jedno Vrátiť zmenu aj Vrátiť v ozname vráti všetkých', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  const s = spodnaLista(page)
  const o = oznamVypnutia(page)
  const vsetky = await kodyDlazdic(page)

  // klávesnicou (klik Playwrightu by stránku sám posunul k lište): focus bez posunu, Enter
  await zrusitVyber(page).evaluate((el) => el.focus({ preventScroll: true }))
  const posun = await page.evaluate(() => window.scrollY)
  await page.keyboard.press('Enter')
  await expect(s.stav).toHaveText('Vyberte aspoň jeden konfigurátor')
  expect(await vybraneDlazdice(page)).toEqual([])
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(s.dalej).toBeDisabled()
  // odkaz zmizol (nič nie je vybrané) – focus na Vrátiť v ozname
  await expect(zrusitVyber(page)).toHaveCount(0)
  await expect(o.text).toHaveText('Výber zrušený · položky ostávajú uložené')
  await expect(o.vratit).toBeFocused()
  // focus v lepenej lište stránku neodroluje
  expect(await page.evaluate(() => window.scrollY)).toBe(posun)
  await expect(dlazdica(page, 'Stavba – práca')).toContainText(/51\spoložiek/)
  if (testInfo.project.name === 'mobil-390') {
    // 390 px: lišta s oznamom sa nerozbije, oznam aj tlačidlá sú celé v okne
    await bezPretecenia(page)
    const okno = page.viewportSize()
    for (const prvok of [o.vratit, s.dalej, s.lista]) {
      const b = await prvok.boundingBox()
      expect(b && okno && b.x >= 0 && b.x + b.width <= okno.width && b.y + b.height <= okno.height + 1).toBe(true)
    }
  }
  await cakajNaUlozenie(page)
  expect(await zapnuteModuly(id)).toEqual([])

  // jedno Vrátiť zmenu (jeden krok histórie) vráti všetkých; oznam zmizne
  await vratitZmenu(page).click()
  await expect(s.stav).toHaveText(/^Vybrané:\s18\skonfigurátorov$/)
  expect(await vybraneDlazdice(page)).toEqual(vsetky)
  await expect(o.oznam).toHaveText('')
  await cakajNaUlozenie(page)
  expect(await zapnuteModuly(id)).toHaveLength(18)

  // Vrátiť v ozname tiež vráti všetkých; focus späť na „Zrušiť výber“
  await zrusitVyber(page).click()
  await expect(o.vratit).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(s.stav).toHaveText(/^Vybrané:\s18\skonfigurátorov$/)
  expect(await vybraneDlazdice(page)).toEqual(vsetky)
  await expect(o.oznam).toHaveText('')
  await expect(zrusitVyber(page)).toBeFocused()
  await cakajNaUlozenie(page)
  expect(await zapnuteModuly(id)).toHaveLength(18)

  // pri jednom vybranom odkaz nie je; pri dvoch znova je
  await nastavZapnuteModuly(id, ['podlaha'])
  await page.reload()
  await pockajNaHydrataciu(page)
  await expect(s.stav).toHaveText(/^Vybrané:\s1\skonfigurátor$/)
  await expect(zrusitVyber(page)).toHaveCount(0)
  await dlazdica(page, 'Okná').click()
  await expect(zrusitVyber(page)).toBeVisible()
  await cakajNaUlozenie(page)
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
    'Táto verzia je odoslaná (uzamknutá), preto sa výber konfigurátorov nedá meniť. Zmeny urobte v novej verzii.',
  )
  await expect(dlazdica(page, 'Podlaha')).toHaveAttribute('aria-disabled', 'true')
  // aria-disabled: dlaždica ostáva v poradí Tab (čítačka povie stav), klik nič nezmení
  await dlazdica(page, 'Podlaha').click({ force: true })
  await expect(dlazdica(page, 'Podlaha')).toHaveAttribute('aria-pressed', 'true')
  await expect(oznamVypnutia(page).oznam).toHaveText('')
  await dlazdica(page, 'Okná').click({ force: true })
  await expect(dlazdica(page, 'Okná')).toHaveAttribute('aria-pressed', 'true')
  await expect(vratitZmenu(page)).toBeDisabled()
  // 18 vybraných, ale verzia je odoslaná – Zrušiť výber nie je
  await expect(zrusitVyber(page)).toHaveCount(0)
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
    await expect(oznamVypnutia(page).oznam).toHaveText('')
    expect(await vybraneDlazdice(page)).toEqual(['stavba-praca', 'podlaha'])
    await expect(spodnaLista(page).stav).toHaveText(/^Vybrané:\s2\skonfigurátory$/)
    await expect(zrusitVyber(page)).toHaveCount(0)
    await spodnaLista(page).dalej.click()
    await expect(page).toHaveURL(/\/vymery$/)
  })
})

test('klávesnica: dlaždice v poradí Tab s aria-pressed, Medzera a Enter prepnú, šípky presúvajú focus; číslice nikam nevedú', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await nastavZapnuteModuly(id, ['stavba-praca'])
  await otvorZakazku(page, id)
  // poradie Tab: panel → nástroje prvého riadku (Vrátiť zmenu, Hľadať) → prvá dlaždica
  await tlacidloHladat(page).focus()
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

test('mriežka: dlhé názvy nikdy na štyri riadky, „Drez…“ na dva; dlaždice v riadku rovnako vysoké', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  // riadok názvu 14 px × 1,3 = 18,2 px
  const vyskaNazvu = (kod: string) => dlazdicaPodlaKodu(page, kod).locator('span').first().evaluate((el) => el.getBoundingClientRect().height)
  expect(await vyskaNazvu('baterie-sanita-obklad-dlazba-radiatory')).toBeLessThan(56)
  expect(await vyskaNazvu('drez-bateria-a-vybavenie-kuchyne')).toBeLessThan(testInfo.project.name === 'mobil-390' ? 56 : 38)
  // dlaždice v jednom riadku (rovnaký horný okraj) majú rovnakú výšku
  const riadky = await krok1(page)
    .locator('[data-kod]')
    .evaluateAll((el) => {
      const podlaY = new Map<number, Set<number>>()
      for (const x of el) {
        const r = x.getBoundingClientRect()
        const y = Math.round(r.top + window.scrollY)
        podlaY.set(y, (podlaY.get(y) ?? new Set()).add(Math.round(r.height)))
      }
      return [...podlaY.values()].map((v) => v.size)
    })
  expect(riadky.every((n) => n === 1)).toBe(true)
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
