import { expect, test } from './priprava/test'
import { pockajNaHydrataciu } from './priprava/hydratacia'
import {
  cakajNaUlozenie,
  hornaLista,
  krokVPase,
  nazovZakazky,
  otvorZakazky,
  otvorZakazku,
  pasKrokov,
  ponukaUctu,
  prejdiNaKrok,
  spodnaLista,
  upracZakazky,
  vratitZmenu,
  zalozZakazku,
} from './priprava/k4'

/**
 * Rám aplikácie Konceptu 3 (§3): horná lišta mimo zákazky a v zákazke, pás krokov, spodná lišta na Výmerách,
 * Vrátiť zmenu, ponuka účtu, tmavý režim a ovládanie klávesnicou. Testovacia zákazka je kópia vzoru (výmery,
 * položky), po teste sa zmaže.
 */

const ZAKLAD = 'K4 rám'

test.afterAll(() => upracZakazky(ZAKLAD))

test('mimo zákazky: logo, Zákazky, Správa a ponuka účtu; žiadny pás krokov ani spodná lišta', async ({ page }) => {
  await otvorZakazky(page)
  await expect(page).toHaveTitle('Zákazky – MacGuyver')
  const lista = hornaLista(page)
  await expect(lista).toHaveAttribute('data-stav', 'mimo')
  await expect(lista.getByRole('link', { name: 'macguyver – Zákazky' })).toHaveAttribute('href', '/zakazky')
  const navigacia = lista.getByRole('navigation', { name: 'Hlavná navigácia' })
  await expect(navigacia.getByRole('link', { name: 'Zákazky' })).toHaveAttribute('aria-current', 'page')
  await expect(navigacia.getByRole('link', { name: 'Správa' })).toBeVisible()
  await expect(pasKrokov(page)).toHaveCount(0)
  await expect(page.locator('[data-rz="spodna-lista"]')).toHaveCount(0)
  // zrušené prvky starého rámu
  await expect(page.getByText('Prihlásený:')).toHaveCount(0)
  await expect(page.locator('[data-rz="sucty-listy"], [data-rz="pata"], [data-rz="fab"]')).toHaveCount(0)
  await expect(page.getByText('rozpočet', { exact: true })).toHaveCount(0)

  // ponuka účtu
  await pockajNaHydrataciu(page)
  await ponukaUctu(page).click()
  const ponuka = page.getByRole('menu')
  await expect(ponuka).toContainText('Prihlásený: E2E Rozpočtár')
  await expect(ponuka.getByRole('menuitem', { name: 'Môj účet' })).toBeVisible()
  await expect(ponuka.getByRole('menuitemcheckbox', { name: 'Tmavý režim' })).toHaveAttribute('aria-checked', 'false')
  await expect(ponuka.getByRole('menuitem', { name: 'Odhlásiť sa' })).toBeVisible()
  await ponuka.getByRole('menuitem', { name: 'Môj účet' }).click()
  await expect(page).toHaveURL(/\/ucet$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Môj účet' })).toBeVisible()
  await expect(hornaLista(page)).toHaveAttribute('data-stav', 'mimo')
})

test('v zákazke: názov → údaje, Zákazka spolu bez DPH, Vrátiť zmenu, Hľadať; pás krokov podľa trasy', async ({ page }, testInfo) => {
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  const id = await zalozZakazku(nazov, { vzor: true })
  await otvorZakazku(page, id)
  const lista = hornaLista(page)
  await expect(lista).toHaveAttribute('data-stav', 'zakazka')
  await expect(lista.locator('[data-rz="nazov-zakazky"]')).toHaveText(nazov)
  await expect(lista.locator('[data-rz="nazov-zakazky"]')).toHaveAttribute('href', `/zakazky/${id}`)
  // zlatý súčet vzoru bez DPH
  await expect(lista.locator('[data-rz="zakazka-spolu"]')).toHaveText(/Zákazka spolu\s*66\s131,21\s€\s*bez DPH/)
  await expect(vratitZmenu(page)).toBeDisabled()
  await expect(vratitZmenu(page)).toHaveAttribute('aria-keyshortcuts', 'Control+Z Meta+Z')
  await expect(lista.getByRole('button', { name: 'Hľadať' })).toBeVisible()
  // Asistent je iba na obrazovke, ktorá ho má (konfigurátor)
  await expect(lista.getByRole('button', { name: /Asistent/ })).toHaveCount(0)
  // mimo-zákazková navigácia v zákazke nie je
  await expect(lista.getByRole('navigation', { name: 'Hlavná navigácia' })).toHaveCount(0)

  // pás krokov: krok 1 aktuálny, Skladanie vedie na prvý zapnutý konfigurátor
  await expect(krokVPase(page, 1)).toHaveAttribute('aria-current', 'step')
  await expect(krokVPase(page, 2)).toHaveAttribute('href', '/vymery')
  await expect(krokVPase(page, 3)).toHaveAttribute('href', '/modul/stavba-praca')
  await expect(krokVPase(page, 4)).toHaveAttribute('href', '/ponuka')

  await prejdiNaKrok(page, 2)
  await expect(page).toHaveURL(/\/vymery$/)
  await expect(krokVPase(page, 1)).toHaveAttribute('data-stav', 'hotovy')
  await expect(krokVPase(page, 3)).toHaveAttribute('data-stav', 'dalsi')

  await prejdiNaKrok(page, 3)
  await expect(page).toHaveURL(/\/modul\/stavba-praca$/)
  await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toBeVisible()
  // asistent: tlačidlo v lište s počtom otvorí doterajší panel, Esc ho zavrie a focus sa vráti na tlačidlo
  const asistent = lista.getByRole('button', { name: /^Asistent/ })
  await expect(asistent).toBeVisible()
  await asistent.click()
  const panel = page.getByRole('dialog', { name: 'Asistent a kontrola' })
  await expect(panel).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(asistent).toBeFocused()

  await prejdiNaKrok(page, 4)
  await expect(page).toHaveURL(/\/ponuka$/)
  for (const c of [1, 2, 3] as const) await expect(krokVPase(page, c)).toHaveAttribute('data-stav', 'hotovy')
  await page.goto('/zhrnutie')
  await expect(krokVPase(page, 4)).toHaveAttribute('aria-current', 'step')

  // názov zákazky v lište → údaje zákazky (mimo zákazky)
  await lista.locator('[data-rz="nazov-zakazky"]').click()
  await expect(page).toHaveURL(new RegExp(`/zakazky/${id}$`))
  await expect(hornaLista(page)).toHaveAttribute('data-stav', 'mimo')
  await expect(pasKrokov(page)).toHaveCount(0)
})

test('spodná lišta na Výmerách: Späť → krok 1, stav, Ďalej → Skladanie; nič neprekrýva', async ({ page }, testInfo) => {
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

test('Vrátiť zmenu (doterajšie „Späť“ histórie): tlačidlo v lište aj Ctrl Z vráti zmenu výmery', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id, 2)
  const pole = page.getByLabel('Plocha stien v m²')
  await expect(pole).toHaveValue('72,80')
  await pole.fill('80')
  await pole.press('Enter')
  await expect(pole).toHaveValue('80,00')
  await cakajNaUlozenie(page)
  await expect(vratitZmenu(page)).toBeEnabled()
  await vratitZmenu(page).click()
  await expect(pole).toHaveValue('72,80')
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
  await expect(page.getByRole('button', { name: 'Späť', exact: true })).toHaveCount(0)
})

test('tmavý režim z ponuky účtu: prepne tokeny, uloží voľbu a po načítaní nebliká', async ({ page }) => {
  await otvorZakazky(page)
  const pozadie = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(await pozadie()).toBe('rgb(255, 255, 255)')
  await pockajNaHydrataciu(page)
  await ponukaUctu(page).click()
  await page.getByRole('menuitemcheckbox', { name: 'Tmavý režim' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(await pozadie()).toBe('rgb(17, 19, 24)')
  // focus sa vrátil na tlačidlo ponuky
  await expect(ponukaUctu(page)).toBeFocused()
  const cookie = (await page.context().cookies()).find((c) => c.name === 'tema')
  expect(cookie?.value).toBe('dark')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await ponukaUctu(page).click()
  await expect(page.getByRole('menuitemcheckbox', { name: 'Tmavý režim' })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('menuitemcheckbox', { name: 'Tmavý režim' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('klávesnica: preskočenie na obsah, ponuka účtu šípkami a Esc, pás krokov Tabom, Ctrl K', async ({ page }, testInfo) => {
  await otvorZakazky(page)
  await pockajNaHydrataciu(page)
  await page.keyboard.press('Tab')
  const skok = page.getByRole('link', { name: 'Preskočiť na obsah' })
  await expect(skok).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(hornaLista(page).getByRole('link', { name: 'macguyver – Zákazky' })).toBeFocused()

  // ponuka účtu: Enter otvorí, ↓ ide na prvú položku, ↑ dookola na poslednú, Esc zavrie a vráti focus
  await ponukaUctu(page).focus()
  await page.keyboard.press('ArrowDown')
  const ponuka = page.getByRole('menu')
  await expect(ponuka.getByRole('menuitem', { name: 'Môj účet' })).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(ponuka.getByRole('menuitem', { name: 'Odhlásiť sa' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(ponuka).toHaveCount(0)
  await expect(ponukaUctu(page)).toBeFocused()

  // v zákazke: pás krokov je v poradí Tab za lištou; Ctrl K otvorí hľadanie
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  await otvorZakazku(page, id)
  await hornaLista(page).getByRole('button', { name: 'Hľadať' }).focus()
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

test('lišta na mobile: v zákazke dva riadky, pás krokov iba s číslami (okrem aktuálneho), bez vodorovného posunu', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobil-390', 'iba 390 px')
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  const id = await zalozZakazku(nazov, { vzor: true })
  await otvorZakazku(page, id)
  const lista = hornaLista(page)
  const logo = await lista.getByRole('link', { name: 'macguyver – Zákazky' }).boundingBox()
  const nazovBox = await lista.locator('[data-rz="nazov-zakazky"]').boundingBox()
  expect(logo && nazovBox && nazovBox.y > logo.y + logo.height - 1).toBe(true)
  // aktuálny krok s názvom, ostatné iba číslo (názov pre čítačku)
  expect((await krokVPase(page, 1).boundingBox())?.width ?? 0).toBeGreaterThan(100)
  for (const c of [2, 3, 4] as const) expect((await krokVPase(page, c).boundingBox())?.width ?? 99, `krok ${c}`).toBeLessThanOrEqual(48)
  for (const cesta of ['/', '/vymery', '/zakazky']) {
    await page.goto(cesta)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), cesta).toBe(true)
  }
})

test('jedno písmo Inter z vlastnej domény, žiadna Sora ani cudzia doména', async ({ page, baseURL }) => {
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
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"?Inter"?,/)
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('h1') as Element).fontFamily)).toMatch(/^"?Inter"?,/)
  expect(await page.evaluate(() => [...document.fonts].some((f) => /sora/i.test(f.family)))).toBe(false)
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
    // niektoré farby skupín sa zhodujú s akcentom (Stavba ink = akcent, Stavba soft = akcent 2) – tie sú povolené
    for (const t of ['accent', 'accent-2', 'accent-soft']) {
      pomocny.style.color = s.getPropertyValue(`--color-${t}`).trim()
      rgb.delete(getComputedStyle(pomocny).color)
    }
    pomocny.remove()
    return [...document.querySelectorAll('body *')].filter((e) => {
      const c = getComputedStyle(e)
      return rgb.has(c.color) || rgb.has(c.backgroundColor) || rgb.has(c.borderTopColor)
    }).length
  })
  expect(sFarbouSkupiny).toBe(0)
})
