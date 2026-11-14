import { expect, test } from './priprava/test'
import { pockajNaHydrataciu } from './priprava/hydratacia'
import {
  akcieZakazky,
  dialogNovejZakazky,
  hornaLista,
  nazovZakazky,
  otvorZakazky,
  pasKrokov,
  prihlasenyAko,
  riadokZakazky,
  upracZakazky,
  zalozZakazku,
  zalozZakazkuVUi,
} from './priprava/k4'
import { zapnuteModuly } from './priprava/k4-kroky12'
import { zakazkaPodlaNazvu } from './priprava/plan'
import { BEZ_PRIHLASENIA, HESLO_E2E, POUZIVATELIA_E2E } from './priprava/stav'

/**
 * Zákazky Konceptu 3 (§4.1): zoznam riadkov, otvorenie zákazky, Nová zákazka ako krátky dialóg, iný spôsob založenia
 * a akcie riadku v ponuke ⋯ (Údaje a verzie, Zmeniť stav s potvrdením, Archivovať s „Vrátiť“). Zákazky z testu sa
 * po ňom zmažú (`upracZakazky`).
 */

const ZAKLAD = 'K4 zákazky'
const VZOR = '5a0e1c2d-7f3b-4c1a-9e2d-000000000001'

test.afterAll(() => upracZakazky(ZAKLAD))

test('zoznam: riadok s názvom, číslom · klientom · stavom a sumou; klik otvorí zákazku s položkami na Ponuke, prázdnu na kroku 1', async ({ page }) => {
  await otvorZakazky(page)
  const vzor = riadokZakazky(page, 'VZOR – s klimatizáciami')
  await expect(vzor).toBeVisible()
  await expect(vzor.locator('[data-rz="popis-zakazky"]')).toHaveText(/^2026-001 · .*rozpracovaná$/)
  await expect(vzor).toContainText(/66\s131,21\s€/)
  // pri najviac 8 zákazkách nie je hľadanie ani výber stavu
  const pocet = await page.getByRole('list', { name: 'Zákazky' }).getByRole('listitem').count()
  if (pocet <= 8) await expect(page.locator('[data-rz="filtre-zakaziek"]')).toHaveCount(0)
  // žiadne tiene ani farebné plochy skupín – riadok je oddelený iba linkou
  expect(await vzor.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('1px')

  await pockajNaHydrataciu(page)
  await vzor.getByRole('button', { name: /^VZOR – s klimatizáciami/ }).click()
  await expect(page).toHaveURL(/\/ponuka$/)
  await expect(pasKrokov(page)).toBeVisible()
  await expect(hornaLista(page).locator('[data-rz="nazov-zakazky"]')).toHaveText('VZOR – s klimatizáciami')
  // otvorená zákazka je v zozname označená pre čítačku
  await otvorZakazky(page)
  await expect(riadokZakazky(page, 'VZOR – s klimatizáciami').getByRole('button', { name: /^VZOR/ })).toHaveAttribute('aria-current', 'true')
})

test('Nová zákazka: krátky dialóg (focus do názvu, Esc vráti focus), prázdny názov s hláškou, založenie → krok 1', async ({ page }, testInfo) => {
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  await otvorZakazky(page)
  await pockajNaHydrataciu(page)
  const tlacidlo = page.getByRole('button', { name: 'Nová zákazka', exact: true })
  await tlacidlo.click()
  const d = dialogNovejZakazky(page)
  await expect(d).toBeVisible()
  await expect(d.getByLabel('Názov zákazky')).toBeFocused()
  await expect(d.getByLabel('Klient (nepovinné)')).toBeVisible()
  await expect(d.getByLabel('Adresa (nepovinné)')).toBeVisible()
  // iné spôsoby sú schované
  await expect(d.getByRole('group', { name: 'Spôsob založenia' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(d).toHaveCount(0)
  await expect(tlacidlo).toBeFocused()

  await tlacidlo.click()
  await d.getByRole('button', { name: 'Založiť zákazku', exact: true }).click()
  await expect(d.getByRole('status')).toContainText('Zadajte názov zákazky.')
  await d.getByRole('button', { name: 'Zavrieť' }).click()
  await expect(d).toHaveCount(0)

  await zalozZakazkuVUi(page, { nazov, klient: 'Jana Nováková', adresa: 'Hlavná 1, Bratislava' })
  await expect(hornaLista(page).locator('[data-rz="nazov-zakazky"]')).toHaveText(nazov)
  await otvorZakazky(page)
  await expect(riadokZakazky(page, nazov).locator('[data-rz="popis-zakazky"]')).toHaveText(/ · Jana Nováková · rozpracovaná$/)
})

test('iný spôsob založenia: zo vzoru, z Excelu a s AI sprievodcom pod jedným tichým odkazom; ?nova otvorí dialóg', async ({ page }, testInfo) => {
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  await page.goto('/zakazky?nova=1')
  const d = dialogNovejZakazky(page)
  await expect(d).toBeVisible()
  const odkaz = d.getByRole('button', { name: 'Iný spôsob založenia' })
  await expect(odkaz).toHaveAttribute('aria-expanded', 'false')
  await odkaz.click()
  const sposob = d.getByRole('group', { name: 'Spôsob založenia' })
  await expect(sposob.getByRole('button', { name: 'Prázdna' })).toBeFocused()
  await expect(sposob.getByRole('button', { name: 'Prázdna' })).toHaveAttribute('aria-pressed', 'true')

  await sposob.getByRole('button', { name: 'S AI sprievodcom' }).click()
  await expect(d.getByLabel('Názov zákazky')).toHaveCount(0)
  await expect(d.getByRole('link', { name: 'Otvoriť sprievodcu' })).toHaveAttribute('href', '/novy')

  await sposob.getByRole('button', { name: 'Z Excelu' }).click()
  await expect(d.locator('[data-rz="popis-zdroja"]')).toContainText('Excelu')
  await expect(d.getByRole('button', { name: 'Skontrolovať súbor' })).toBeDisabled()
  await expect(d.getByText('Nie je vybraný žiadny súbor')).toBeVisible()

  await sposob.getByRole('button', { name: 'Zo vzoru' }).click()
  await expect(d.locator('[data-rz="popis-zdroja"]')).toContainText('VZOR – s klimatizáciami')
  await d.getByLabel('Názov zákazky').fill(nazov)
  await d.getByRole('button', { name: 'Založiť zákazku', exact: true }).click()
  // kópia vzoru (365 položiek, výmery, sekcie, audit v jednej transakcii) trvá na zaťaženom serveri aj viac než
  // predvolených 5 s – to bola príčina nestáleho pádu na mobile (server, nie rozhranie)
  await expect(page).toHaveURL(/\/$/, { timeout: 20_000 })
  // kópia vzoru má jeho zlatý súčet
  await expect(hornaLista(page).locator('[data-rz="zakazka-spolu"]')).toContainText(/66\s131,21\s€/)
})

test('akcie riadku v ponuke ⋯: Údaje a verzie, Zmeniť stav s potvrdením, Archivovať s „Vrátiť“', async ({ page }, testInfo) => {
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  const id = await zalozZakazku(nazov, { vzor: true })
  await otvorZakazky(page)
  await pockajNaHydrataciu(page)
  const riadok = riadokZakazky(page, nazov)

  // klávesnica: Enter otvorí ponuku, ↓ na prvú položku, Esc zavrie a vráti focus
  const tlacidlo = riadok.getByRole('button', { name: `Ďalšie akcie – ${nazov}` })
  await tlacidlo.focus()
  await page.keyboard.press('Enter')
  let menu = page.getByRole('menu', { name: `Ďalšie akcie – ${nazov}` })
  await expect(menu.getByRole('menuitem')).toHaveText(['Údaje a verzie', 'Zmeniť stav', 'Archivovať'])
  await page.keyboard.press('ArrowDown')
  await expect(menu.getByRole('menuitem', { name: 'Údaje a verzie' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(tlacidlo).toBeFocused()

  // Údaje a verzie
  menu = await akcieZakazky(page, nazov)
  await menu.getByRole('menuitem', { name: 'Údaje a verzie' }).click()
  await expect(page).toHaveURL(new RegExp(`/zakazky/${id}$`))
  await expect(page.getByRole('heading', { level: 1, name: nazov })).toBeVisible()

  // Zmeniť stav: Schválená s neodoslanou verziou → doterajšie potvrdenie, „Iba zmeniť stav“
  await otvorZakazky(page)
  menu = await akcieZakazky(page, nazov)
  await menu.getByRole('menuitem', { name: 'Zmeniť stav' }).click()
  const dialog = page.getByRole('dialog', { name: 'Zmeniť stav zákazky' })
  await expect(dialog.getByLabel('Stav')).toBeFocused()
  await dialog.getByLabel('Stav').selectOption({ label: 'Schválená' })
  await dialog.getByRole('button', { name: 'Uložiť stav' }).click()
  const potvrdenie = dialog.getByRole('alertdialog')
  await expect(potvrdenie).toHaveAccessibleName('Verzia 1 ešte nie je odoslaná. Odoslať ju a zmeniť stav na Schválená?')
  await potvrdenie.getByRole('button', { name: 'Iba zmeniť stav' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(riadokZakazky(page, nazov).locator('[data-rz="popis-zakazky"]')).toHaveText(/ · schválená$/)

  // voľná zmena (bez potvrdenia) – späť na Rozpracovaná s neodoslanou verziou
  menu = await akcieZakazky(page, nazov)
  await menu.getByRole('menuitem', { name: 'Zmeniť stav' }).click()
  await page.getByRole('dialog', { name: 'Zmeniť stav zákazky' }).getByLabel('Stav').selectOption({ label: 'Rozpracovaná' })
  await page.getByRole('dialog', { name: 'Zmeniť stav zákazky' }).getByRole('button', { name: 'Uložiť stav' }).click()
  await expect(page.getByRole('dialog', { name: 'Zmeniť stav zákazky' })).toHaveCount(0)
  await expect(riadokZakazky(page, nazov).locator('[data-rz="popis-zakazky"]')).toHaveText(/ · rozpracovaná$/)

  // Archivovať: zmizne zo zoznamu, hláška s „Vrátiť“; v archíve „Obnoviť“
  menu = await akcieZakazky(page, nazov)
  await menu.getByRole('menuitem', { name: 'Archivovať' }).click()
  await expect(page.getByRole('status').filter({ hasText: `Zákazka „${nazov}“ je archivovaná` })).toBeVisible()
  await expect(riadokZakazky(page, nazov)).toHaveCount(0)
  await page.getByRole('button', { name: 'Vrátiť', exact: true }).click()
  await expect(riadokZakazky(page, nazov)).toBeVisible()
  menu = await akcieZakazky(page, nazov)
  await menu.getByRole('menuitem', { name: 'Archivovať' }).click()
  await expect(riadokZakazky(page, nazov)).toHaveCount(0)
  await page.getByRole('button', { name: /^Archivované zákazky/ }).click()
  await page.getByRole('button', { name: `Obnoviť – ${nazov}` }).click()
  await expect(riadokZakazky(page, nazov)).toBeVisible()
})

test('viac než 8 zákaziek: hľadanie bez diakritiky a výber stavu nad zoznamom', async ({ page }, testInfo) => {
  const zaklad = nazovZakazky(`${ZAKLAD} filter`, testInfo)
  for (let i = 1; i <= 9; i++) await zalozZakazku(`${zaklad} ${i === 9 ? 'Kúpeľňa Žilina' : `byt ${i}`}`)
  await otvorZakazky(page)
  const filtre = page.locator('[data-rz="filtre-zakaziek"]')
  await expect(filtre).toBeVisible()
  await filtre.getByRole('searchbox', { name: /Hľadať zákazku/ }).fill('kupelna zilina')
  await expect(page.getByRole('list', { name: 'Zákazky' }).getByRole('listitem')).toHaveCount(1)
  await expect(riadokZakazky(page, `${zaklad} Kúpeľňa Žilina`)).toBeVisible()
  await filtre.getByRole('searchbox').fill('')
  await filtre.getByLabel('Stav zákazky').selectOption('ukoncene')
  await expect(page.getByRole('status').filter({ hasText: 'Žiadna zákazka v stave Ukončené.' })).toBeVisible()
  await filtre.getByLabel('Stav zákazky').selectOption('vsetky')
  await expect(riadokZakazky(page, `${zaklad} byt 1`)).toBeVisible()
})

test('neznáma zákazka v /zakazky/[id]/otvorit → Zákazky; údaje neexistujúcej zákazky = 404', async ({ page }) => {
  await page.goto(`/zakazky/${crypto.randomUUID()}/otvorit`)
  await expect(page).toHaveURL(/\/zakazky$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Zákazky' })).toBeVisible()
  for (const cesta of [`/zakazky/${crypto.randomUUID()}`, '/zakazky/nezmysel']) {
    expect((await page.request.get(cesta)).status(), cesta).toBe(404)
  }
  // ?ciel=vymery otvorí rovno krok 2
  await page.goto(`/zakazky/${VZOR}/otvorit?ciel=vymery`)
  await expect(page).toHaveURL(/\/vymery$/)
  await expect(pasKrokov(page).getByRole('link', { name: /^Krok 2: Výmery/ })).toHaveAttribute('aria-current', 'step')
})

test.describe('Len na čítanie', () => {
  test.use(prihlasenyAko('citatel'))

  test('čitateľ nezakladá: bez „Nová zákazka“, v ponuke ⋯ iba Údaje a verzie', async ({ page }) => {
    await otvorZakazky(page)
    await expect(page.getByRole('button', { name: 'Nová zákazka', exact: true })).toHaveCount(0)
    await pockajNaHydrataciu(page)
    const menu = await akcieZakazky(page, 'VZOR – s klimatizáciami')
    await expect(menu.getByRole('menuitem')).toHaveText(['Údaje a verzie'])
    await page.goto('/zakazky?nova=1')
    await expect(dialogNovejZakazky(page)).toHaveCount(0)
  })
})

test.describe('bez prihlásenia', () => {
  test.use({ storageState: BEZ_PRIHLASENIA })

  test('Zákazky aj otvorenie zákazky presmerujú na prihlásenie s návratom; po prihlásení bez cieľa sú domov Zákazky', async ({ page }) => {
    await page.goto('/zakazky')
    await expect(page).toHaveURL(/\/prihlasenie\?spat=%2Fzakazky$/)
    await page.goto(`/zakazky/${VZOR}/otvorit`)
    await expect(page).toHaveURL(/\/prihlasenie\?spat=%2Fzakazky%2F.*%2Fotvorit/)
    await expect(page).toHaveTitle('Prihlásenie – MacGuyver')
    await page.goto('/prihlasenie')
    await page.getByLabel('E-mail').fill(POUZIVATELIA_E2E.admin.email)
    await page.getByLabel('Heslo', { exact: true }).fill(HESLO_E2E)
    await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
    await expect(page).toHaveURL(/\/zakazky$/)
  })
})

test('zákazka z Excelu: náhľad (položky, hárky, súčty), založenie – konfigurátory podľa obsahu zošita, nie podľa predvýberu', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desk-1440', 'import nezávisí od šírky okna')
  test.setTimeout(120_000)
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  await otvorZakazky(page)
  await pockajNaHydrataciu(page)
  await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
  const d = dialogNovejZakazky(page)
  await d.getByRole('button', { name: 'Iný spôsob založenia' }).click()
  await d.getByRole('group', { name: 'Spôsob založenia' }).getByRole('button', { name: 'Z Excelu' }).click()
  await d.getByLabel('Názov zákazky').fill(nazov)
  await d.getByLabel('Súbor Excelu').setInputFiles('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx')
  await d.getByRole('button', { name: 'Skontrolovať súbor' }).click()
  const nahlad = d.locator('[data-rz="nahlad-importu"]')
  await expect(nahlad).toContainText(/365\spoložiek · 18\shárkov/, { timeout: 30_000 })
  await expect(nahlad).toContainText(/66\s131,21\s€/)
  await d.getByRole('button', { name: 'Založiť zákazku z Excelu' }).click()
  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 })
  await expect(hornaLista(page).locator('[data-rz="zakazka-spolu"]')).toContainText(/66\s131,21\s€/)
  const z = await zakazkaPodlaNazvu(nazov)
  expect(z).not.toBeNull()
  // naplnenie Správy nič nepredvyberá – konfigurátory zapína obsah zošita
  expect((await zapnuteModuly(z!.zakazkaId)).length).toBe(18)
})

