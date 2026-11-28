import { expect, test } from './priprava/test'
import { pockajNaHydrataciu } from './priprava/hydratacia'
import {
  bocnyPanel,
  cakajNaUlozenie,
  hlavnaNavigacia,
  jeMobil,
  kontextObrazovky,
  konfiguratorVPaneli,
  krokVPase,
  nazovZakazky,
  nazovZakazkyVRame,
  otvorPanel,
  otvorPonukuUctu,
  otvorZakazky,
  otvorZakazku,
  pasKrokov,
  ponukaUctu,
  prejdiNaKrok,
  prihlasenyAko,
  ram,
  spodnaLista,
  tlacidloAgenta,
  tlacidloHladat,
  tlacidloPonuky,
  upracZakazky,
  vratitZmenu,
  zakazkaSpolu,
  zalozZakazku,
  zasuvka,
  zavriPanel,
} from './priprava/k4'

/**
 * Rám Vzhľadu B (§3): bočný panel mimo zákazky a v zákazke (kroky so stavom a tichým údajom, zapnuté konfigurátory so
 * sumou, Zákazka spolu, ponuka účtu), prvý riadok obsahu (kontext, Agent, Vrátiť zmenu, Hľadať), spodná lišta,
 * horná lišta so zásuvkou a pásom krokov pod 1 024 px, tmavý režim, Správa v paneli a ovládanie klávesnicou.
 * Testovacia zákazka je kópia vzoru (výmery, položky, 18 zapnutých konfigurátorov), po teste sa zmaže.
 */

const ZAKLAD = 'K4 rám'

test.afterAll(() => upracZakazky(ZAKLAD))

test('mimo zákazky: logo, Zákazky, Správa a ponuka účtu v paneli; žiadne kroky ani spodná lišta', async ({ page }) => {
  await otvorZakazky(page)
  await expect(page).toHaveTitle('Zákazky – MacGuyver')
  await expect(ram(page)).toHaveAttribute('data-stav', 'mimo')
  await pockajNaHydrataciu(page)
  const panel = await otvorPanel(page)
  await expect(panel.getByRole('link', { name: 'macguyver – Zákazky' })).toHaveAttribute('href', '/zakazky')
  const navigacia = hlavnaNavigacia(panel)
  await expect(navigacia.getByRole('link', { name: 'Zákazky' })).toHaveAttribute('aria-current', 'page')
  await expect(navigacia.getByRole('link', { name: 'Správa' })).toBeVisible()
  // mimo Správy sa jej obrazovky nerozbaľujú; mimo zákazky nie je Zákazka spolu ani kroky
  await expect(navigacia.getByRole('link', { name: 'Položky a ceny' })).toHaveCount(0)
  await expect(panel.locator('[data-rz="zakazka-spolu"]')).toHaveCount(0)
  await expect(panel.getByRole('navigation', { name: 'Postup zákazky' })).toHaveCount(0)
  await expect(page.locator('[data-rz="spodna-lista"]')).toHaveCount(0)
  // zrušené prvky starého rámu
  await expect(page.locator('[data-rz="pas-krokov"]:visible, [data-rz="navigacia-spravy"]')).toHaveCount(0)
  await expect(page.getByText('rozpočet', { exact: true })).toHaveCount(0)

  // ponuka účtu na spodku panela (otvára sa nahor)
  await ponukaUctu(page).click()
  const ponuka = page.getByRole('menu')
  await expect(ponuka).toContainText('Prihlásený: E2E Rozpočtár')
  await expect(ponuka.getByRole('menuitem', { name: 'Môj účet' })).toBeVisible()
  await expect(ponuka.getByRole('menuitemcheckbox', { name: 'Tmavý režim' })).toHaveAttribute('aria-checked', 'false')
  await expect(ponuka.getByRole('menuitem', { name: 'Odhlásiť sa' })).toBeVisible()
  const tlacidlo = await ponukaUctu(page).boundingBox()
  const menu = await ponuka.boundingBox()
  expect(tlacidlo && menu && menu.y + menu.height <= tlacidlo.y + 1).toBe(true)
  await ponuka.getByRole('menuitem', { name: 'Môj účet' }).click()
  await expect(page).toHaveURL(/\/ucet$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Môj účet' })).toBeVisible()
  await expect(ram(page)).toHaveAttribute('data-stav', 'mimo')
  await expect(kontextObrazovky(page)).toHaveText('Účet')
})

test('v zákazke: číslo a názov → údaje, kroky so stavom a údajom, konfigurátory so sumou, Zákazka spolu, nástroje prvého riadku', async ({ page }, testInfo) => {
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  const id = await zalozZakazku(nazov, { vzor: true })
  await otvorZakazku(page, id)
  await expect(ram(page)).toHaveAttribute('data-stav', 'zakazka')
  await expect(nazovZakazkyVRame(page)).toHaveText(nazov)
  await expect(nazovZakazkyVRame(page)).toHaveAttribute('href', `/zakazky/${id}`)
  // zlatý súčet vzoru bez DPH a počet položiek zapnutých konfigurátorov
  await expect(zakazkaSpolu(page)).toHaveText(/Zákazka spolu\s*66\s131,21\s€\s*bez DPH · 365\spoložiek/)
  // prvý riadok obsahu: kontext kroku, Agent (bez počtu – počet je iba v Skladaní), Vrátiť zmenu (prázdna história), Hľadať
  await expect(kontextObrazovky(page)).toHaveText('Konfigurátory · krok 1 zo 4')
  await expect(vratitZmenu(page)).toBeDisabled()
  await expect(vratitZmenu(page)).toHaveAttribute('aria-keyshortcuts', 'Control+Z Meta+Z')
  await expect(tlacidloHladat(page)).toBeVisible()
  await expect(tlacidloAgenta(page)).toBeVisible()
  await expect(tlacidloAgenta(page).getByRole('img')).toHaveCount(0)

  // kroky: krok 1 aktuálny, Skladanie vedie na prvý zapnutý konfigurátor
  await expect(krokVPase(page, 1)).toHaveAttribute('aria-current', 'step')
  await expect(krokVPase(page, 2)).toHaveAttribute('href', '/vymery')
  await expect(krokVPase(page, 3)).toHaveAttribute('href', '/modul/stavba-praca')
  await expect(krokVPase(page, 4)).toHaveAttribute('href', '/ponuka')

  const panel = await otvorPanel(page)
  await expect(panel.locator('[data-rz="cislo-zakazky-panela"]')).toHaveText(/^Zákazka 2026-\d{3}$/)
  await expect(panel.getByRole('link', { name: /^Krok 1: Konfigurátory 18\svybraných/ })).toBeVisible()
  // zákazka zo vzoru nemá miestnosti – iba vyplnené výmery (kolo k19 C3: inak sa rátajú miestnosti)
  await expect(panel.getByRole('link', { name: /^Krok 2: Výmery 7\svýmer(?!\s·)/ })).toBeVisible()
  // zapnuté konfigurátory pod Skladaním so sumou bez DPH
  const zoznam = panel.getByRole('list', { name: 'Zapnuté konfigurátory' })
  await expect(zoznam.getByRole('listitem')).toHaveCount(18)
  await expect(konfiguratorVPaneli(panel, 'stavba-praca')).toHaveText(/^01\s*Stavba – práca\s*8\s893,58\s€$/)
  await expect(konfiguratorVPaneli(panel, 'stavba-praca')).not.toHaveAttribute('aria-current', 'page')
  if (!jeMobil(page)) {
    // dlhý zoznam sa posúva vo vlastnom boxe – panel ostane celý v okne (Zákazka spolu aj účet viditeľné)
    expect(await zoznam.evaluate((z) => z.scrollHeight > z.clientHeight + 1)).toBe(true)
    await expect(zakazkaSpolu(page)).toBeInViewport()
    await expect(ponukaUctu(page)).toBeInViewport()
  }
  await konfiguratorVPaneli(panel, 'podlaha').click()
  await expect(page).toHaveURL(/\/modul\/podlaha$/)
  await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toBeVisible()
  await expect(krokVPase(page, 3)).toHaveAttribute('aria-current', 'step')
  await expect(krokVPase(page, 1)).toHaveAttribute('data-stav', 'hotovy')
  await expect(krokVPase(page, 4)).toHaveAttribute('data-stav', 'dalsi')
  const panel3 = await otvorPanel(page)
  await expect(konfiguratorVPaneli(panel3, 'podlaha')).toHaveAttribute('aria-current', 'page')
  await zavriPanel(page)

  // agent: tlačidlo v prvom riadku otvorí panel Agent, Esc ho zavrie a focus sa vráti na tlačidlo
  const asistent = tlacidloAgenta(page)
  await expect(asistent).toBeVisible()
  await asistent.click()
  const panelAsistenta = page.getByRole('dialog', { name: 'Agent' })
  await expect(panelAsistenta).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panelAsistenta).toHaveCount(0)
  await expect(asistent).toBeFocused()

  await prejdiNaKrok(page, 4)
  await expect(page).toHaveURL(/\/ponuka$/)
  for (const c of [1, 2, 3] as const) await expect(krokVPase(page, c)).toHaveAttribute('data-stav', 'hotovy')
  await page.goto('/zhrnutie')
  await expect(krokVPase(page, 4)).toHaveAttribute('aria-current', 'step')

  // názov zákazky → údaje zákazky (mimo zákazky)
  await nazovZakazkyVRame(page).click()
  await expect(page).toHaveURL(new RegExp(`/zakazky/${id}$`))
  await expect(ram(page)).toHaveAttribute('data-stav', 'mimo')
  await expect(pasKrokov(page)).toHaveCount(0)
})

test('konfigurátory v paneli: názvy na jednom riadku (celý názov v title), aktuálny posunutý do výhľadu, prechod na spodku zoznamu', async ({ page }, testInfo) => {
  test.skip(jeMobil(page), 'zoznam v zásuvke má ten istý prvok – overené od 1 024 px')
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  const panel = bocnyPanel(page)
  const zoznam = panel.getByRole('list', { name: 'Zapnuté konfigurátory' })
  for (const kod of ['zdravotechnika', 'elektroinstalacia', 'stavba-material']) {
    const odkaz = konfiguratorVPaneli(panel, kod)
    // jeden riadok: výška ako cieľ dotyku, nič sa nezalomilo; bežné názvy sa vojdú celé
    expect((await odkaz.boundingBox())?.height ?? 99, kod).toBeLessThanOrEqual(46)
    expect(await odkaz.locator('.truncate').evaluate((e) => e.scrollWidth <= e.clientWidth), kod).toBe(true)
  }
  await expect(konfiguratorVPaneli(panel, 'baterie-sanita-obklad-dlazba-radiatory')).toHaveAttribute('title', 'Batérie / sanita / obklad / dlažba / radiátory')
  // zoznam pokračuje pod okrajom – jemný prechod do farby panela; na konci zoznamu zmizne
  await expect(zoznam).toHaveAttribute('data-dalsie', 'true')
  // posledný konfigurátor otvorený adresou je v dohľade boxu
  await page.goto('/modul/rezijne-naklady')
  await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toBeVisible()
  const posledny = konfiguratorVPaneli(panel, 'rezijne-naklady')
  await expect(posledny).toHaveAttribute('aria-current', 'page')
  const bz = await zoznam.boundingBox()
  const bp = await posledny.boundingBox()
  expect(bz && bp && bp.y >= bz.y - 1 && bp.y + bp.height <= bz.y + bz.height + 1).toBe(true)
  await expect(zoznam).not.toHaveAttribute('data-dalsie', 'true')
})

test('spodná lišta na Výmerách: stav vľavo, Späť → krok 1, Ďalej → Skladanie; prilepená, nič neprekrýva', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id, 2)
  const s = spodnaLista(page)
  await expect(s.lista).toBeVisible()
  await expect(s.lista).toHaveCSS('position', 'sticky')
  await expect(s.stav).toHaveText('Výmery môžete doplniť aj neskôr')
  await expect(s.stav).toHaveAttribute('role', 'status')
  await expect(s.lista.getByRole('link', { name: 'Späť' })).toHaveAttribute('href', '/')
  const dalej = s.lista.getByRole('link', { name: 'Ďalej' })
  await expect(dalej).toHaveAttribute('href', '/modul/stavba-praca')
  // stav vľavo (na mobile nad tlačidlami), hlavné tlačidlo 48 px vpravo
  const bStav = await s.stav.boundingBox()
  const bDalej = await dalej.boundingBox()
  expect(bDalej?.height).toBeGreaterThanOrEqual(48)
  expect(bStav && bDalej && (bStav.x < bDalej.x || bStav.y + bStav.height <= bDalej.y)).toBe(true)
  // lišta je prilepená k spodku okna a posledný obsah sa dá odrolovať nad ňu
  const okno = page.viewportSize()
  const box = await s.lista.boundingBox()
  expect(box && okno && Math.round(box.y + box.height)).toBe(okno?.height)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const posledna = page.locator('[data-vymera]').last()
  const b1 = await posledna.boundingBox()
  const b2 = await s.lista.boundingBox()
  expect(b1 && b2 && b1.y + b1.height <= b2.y + 1).toBe(true)
  // žiadny vodorovný posun stránky
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  await dalej.click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/vymery$/)
  await spodnaLista(page).lista.getByRole('link', { name: 'Späť' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(krokVPase(page, 1)).toHaveAttribute('aria-current', 'step')
})

test('Vrátiť zmenu: tlačidlo aj Ctrl Z vráti zmenu výmery; sumy v paneli sa menia naživo', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id, 2)
  const pole = page.getByLabel('Plocha stien v m²')
  await expect(pole).toHaveValue('72,80')
  const spolu = zakazkaSpolu(page)
  await expect(spolu).toContainText(/66\s131,21\s€/)
  await pole.fill('80')
  await pole.press('Enter')
  await expect(pole).toHaveValue('80,00')
  // Zákazka spolu a suma konfigurátora s naviazanou položkou sa zmenia bez obnovenia stránky
  await expect(spolu).not.toContainText(/66\s131,21\s€/)
  const panel = await otvorPanel(page)
  await expect(konfiguratorVPaneli(panel, 'stavba-praca')).not.toContainText(/8\s893,58\s€/)
  await zavriPanel(page)
  await cakajNaUlozenie(page)
  await expect(vratitZmenu(page)).toBeEnabled()
  await vratitZmenu(page).click()
  await expect(pole).toHaveValue('72,80')
  await expect(spolu).toContainText(/66\s131,21\s€/)
  await cakajNaUlozenie(page)
  await expect(vratitZmenu(page)).toBeDisabled()

  // Ctrl Z mimo poľa
  await pole.fill('81')
  await pole.press('Enter')
  await expect(pole).toHaveValue('81,00')
  await page.locator('h1').click()
  await page.keyboard.press('Control+z')
  await expect(pole).toHaveValue('72,80')
  await cakajNaUlozenie(page)
})

test('tmavý režim z ponuky účtu: prepne obsah, panel ostane tmavý, voľba sa uloží a po načítaní nebliká', async ({ page }) => {
  await otvorZakazky(page)
  const pozadie = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  const panelu = () => page.evaluate(() => getComputedStyle(document.querySelector('[data-rz="bocny-panel"], [data-rz="horna-lista"]:not([hidden])') as Element).backgroundColor)
  expect(await pozadie()).toBe('rgb(246, 247, 251)')
  expect(await panelu()).toBe('rgb(14, 16, 32)')
  await pockajNaHydrataciu(page)
  let menu = await otvorPonukuUctu(page)
  await menu.getByRole('menuitemcheckbox', { name: 'Tmavý režim' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(await pozadie()).toBe('rgb(11, 13, 26)')
  expect(await panelu()).toBe('rgb(14, 16, 32)')
  // focus sa vrátil na tlačidlo ponuky
  await expect(ponukaUctu(page)).toBeFocused()
  const cookie = (await page.context().cookies()).find((c) => c.name === 'tema')
  expect(cookie?.value).toBe('dark')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  menu = await otvorPonukuUctu(page)
  await expect(menu.getByRole('menuitemcheckbox', { name: 'Tmavý režim' })).toHaveAttribute('aria-checked', 'true')
  await menu.getByRole('menuitemcheckbox', { name: 'Tmavý režim' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('klávesnica: preskočenie na obsah, logo, ponuka účtu šípkami a Esc, kroky v paneli Tabom, Ctrl K', async ({ page }, testInfo) => {
  test.skip(jeMobil(page), 'pod 1 024 px má klávesnicu zásuvka – test nižšie')
  await otvorZakazky(page)
  await pockajNaHydrataciu(page)
  await page.keyboard.press('Tab')
  const skok = page.getByRole('link', { name: 'Preskočiť na obsah' })
  await expect(skok).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(bocnyPanel(page).getByRole('link', { name: 'macguyver – Zákazky' })).toBeFocused()

  // ponuka účtu: ↓ otvorí a ide na prvú položku, ↑ dookola na poslednú, Esc zavrie a vráti focus
  await ponukaUctu(page).focus()
  await page.keyboard.press('ArrowDown')
  const ponuka = page.getByRole('menu')
  await expect(ponuka.getByRole('menuitem', { name: 'Môj účet' })).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(ponuka.getByRole('menuitem', { name: 'Odhlásiť sa' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(ponuka).toHaveCount(0)
  await expect(ponukaUctu(page)).toBeFocused()

  // v zákazke: názov a kroky v poradí Tab; Enter prejde na krok; Ctrl K otvorí hľadanie
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  await nazovZakazkyVRame(page).focus()
  await page.keyboard.press('Tab')
  await expect(krokVPase(page, 1)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(krokVPase(page, 2)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/vymery$/)
  await page.keyboard.press('Control+k')
  const hladat = page.getByRole('combobox', { name: 'Hľadať konfigurátor, obrazovku alebo položku' })
  await expect(hladat).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(hladat).toHaveCount(0)
})

test('pod 1 024 px: horná lišta s názvom zákazky, pás krokov a zásuvka (modálna, Esc, návrat focusu); bez vodorovného posunu', async ({ page }, testInfo) => {
  test.skip(!jeMobil(page), 'iba pod 1 024 px')
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  const id = await zalozZakazku(nazov, { vzor: true })
  await otvorZakazku(page, id)
  // bočný panel nie je, je horná lišta: logo, názov zákazky, Ponuka
  await expect(page.locator('[data-rz="bocny-panel"]:not([data-zasuvka])')).toBeHidden()
  const lista = page.locator('[data-rz="horna-lista"]')
  await expect(lista.getByRole('link', { name: 'macguyver – Zákazky' })).toBeVisible()
  await expect(nazovZakazkyVRame(page)).toHaveText(nazov)
  // pás krokov: aktuálny krok s názvom, ostatné iba kruh (názov pre čítačku); ciele 44 px
  expect((await krokVPase(page, 1).boundingBox())?.width ?? 0).toBeGreaterThan(100)
  for (const c of [2, 3, 4] as const) expect((await krokVPase(page, c).boundingBox())?.width ?? 99, `krok ${c}`).toBeLessThanOrEqual(48)
  for (const c of [1, 2, 3, 4] as const) expect((await krokVPase(page, c).boundingBox())?.height ?? 0, `krok ${c}`).toBeGreaterThanOrEqual(44)

  // zásuvka: modálna, focus v nej, Esc zavrie a vráti focus na Ponuka
  await pockajNaHydrataciu(page)
  await tlacidloPonuky(page).click()
  const z = zasuvka(page)
  await expect(z).toBeVisible()
  await expect(tlacidloPonuky(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(z.getByRole('button', { name: 'Zavrieť ponuku' })).toBeFocused()
  await expect(z.locator('[data-rz="zakazka-spolu"]')).toContainText(/66\s131,21\s€/)
  await expect(z.getByRole('list', { name: 'Zapnuté konfigurátory' }).getByRole('listitem')).toHaveCount(18)
  // obsah pod zásuvkou je inertný (modálny dialóg) – Tab ostáva v zásuvke
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab')
  expect(await page.evaluate(() => !!document.activeElement?.closest('[data-rz="zasuvka"]'))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(z).toHaveCount(0)
  await expect(tlacidloPonuky(page)).toBeFocused()

  // odkaz v zásuvke prejde na obrazovku a zásuvku zavrie
  await tlacidloPonuky(page).click()
  await z.getByRole('link', { name: /^Krok 2: Výmery/ }).click()
  await expect(page).toHaveURL(/\/vymery$/)
  await expect(z).toHaveCount(0)
  // ponuka účtu je v zásuvke
  const menu = await otvorPonukuUctu(page)
  await expect(menu.getByRole('menuitem', { name: 'Môj účet' })).toBeVisible()
  await page.keyboard.press('Escape')
  await zavriPanel(page)

  for (const cesta of ['/', '/vymery', '/modul/stavba-praca', '/ponuka', '/zakazky', '/ucet']) {
    await page.goto(cesta)
    await expect(page.locator('h1').first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), cesta).toBe(true)
  }
})

test('jedno písmo Manrope z vlastnej domény, žiadny Inter ani cudzia doména; farby skupín v rozhraní nie sú', async ({ page, baseURL }) => {
  const povod = new URL(baseURL ?? '').origin
  const cudzie: string[] = []
  page.on('request', (poziadavka) => {
    const url = poziadavka.url()
    if (!url.startsWith('data:') && !url.startsWith('blob:') && new URL(url).origin !== povod) cudzie.push(url)
  })
  const pisma: string[] = []
  page.on('response', (odpoved) => {
    if (odpoved.request().resourceType() === 'font') pisma.push(odpoved.url())
  })
  await page.goto('/zakazky', { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  expect(cudzie).toEqual([])
  expect(pisma.length).toBeGreaterThan(0)
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"?Manrope"?,/)
  // nadpis 30 px / 800, základ 14 px
  const h1 = await page.evaluate(() => {
    const s = getComputedStyle(document.querySelector('h1') as Element)
    return [s.fontFamily, s.fontWeight, s.fontSize]
  })
  expect(h1[0]).toMatch(/^"?Manrope"?,/)
  expect(h1.slice(1)).toEqual(['800', '30px'])
  expect(await page.evaluate(() => getComputedStyle(document.body).fontSize)).toBe('14px')
  expect(await page.evaluate(() => [...document.fonts].some((f) => /inter|sora/i.test(f.family)))).toBe(false)
  // farby skupín v rozhraní nie sú – tokeny skupín ostali iba pre PDF a žiadny prvok stránky ich nemá
  const sFarbouSkupiny = await page.evaluate(() => {
    const s = getComputedStyle(document.documentElement)
    const pomocny = document.createElement('i')
    document.body.append(pomocny)
    const rgb = new Set(
      ['stavba', 'povrchy', 'interier', 'rezia'].flatMap((g) =>
        ['', '-ink', '-soft'].map((k) => {
          pomocny.style.color = s.getPropertyValue(`--color-${g}${k}`).trim()
          return getComputedStyle(pomocny).color
        }),
      ),
    )
    pomocny.remove()
    return [...document.querySelectorAll('body *')].filter((e) => {
      const c = getComputedStyle(e)
      return rgb.has(c.color) || rgb.has(c.backgroundColor) || rgb.has(c.borderTopColor)
    }).length
  })
  expect(sFarbouSkupiny).toBe(0)
})

test.describe('Správa v bočnom paneli', () => {
  test.use(prihlasenyAko('admin'))

  test('v Správe sú pod ňou jej obrazovky v troch skupinách; vlastné menu Správy nie je', async ({ page }) => {
    await page.goto('/sprava')
    await expect(page).toHaveURL(/\/sprava\/cennik$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Položky a ceny' })).toBeVisible()
    await expect(page.locator('[data-rz="navigacia-spravy"]')).toHaveCount(0)
    await expect(kontextObrazovky(page)).toHaveText('Správa · Cenník')
    await pockajNaHydrataciu(page)
    const nav = hlavnaNavigacia(await otvorPanel(page))
    for (const [skupina, obrazovky] of [
      ['Cenník', ['Položky a ceny', 'Dodávatelia', 'Ceny a prirážky']],
      ['Konfigurátory', ['Konfigurátory', 'Jednotky a miestnosti']],
      ['Firma', ['Firmy a ponuka', 'Používatelia', 'Agent', 'História zmien']],
    ] as const) {
      await expect(nav.getByRole('list', { name: skupina }).getByRole('link')).toHaveText([...obrazovky])
    }
    await expect(nav.getByRole('link', { name: 'Položky a ceny' })).toHaveAttribute('aria-current', 'page')
    await nav.getByRole('link', { name: 'Dodávatelia' }).click()
    await expect(page).toHaveURL(/\/sprava\/dodavatelia$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Dodávatelia' })).toBeVisible()
    await expect(hlavnaNavigacia(await otvorPanel(page)).getByRole('link', { name: 'Dodávatelia' })).toHaveAttribute('aria-current', 'page')
  })
})

test.describe('Správa v bočnom paneli – Rozpočtár', () => {
  test('rozpočtár vidí v Správe iba svoje tri obrazovky', async ({ page }) => {
    await page.goto('/sprava/cennik')
    await pockajNaHydrataciu(page)
    const nav = hlavnaNavigacia(await otvorPanel(page))
    await expect(nav.getByRole('link')).toHaveText(['Zákazky', 'Správa', 'Položky a ceny', 'Dodávatelia', 'Jednotky a miestnosti'])
  })
})
