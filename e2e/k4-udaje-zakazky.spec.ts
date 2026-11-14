import { aiZakazky, odosliPoslednuVerziu } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { hornaLista, nazovZakazky, otvorZakazku, pasKrokov, prihlasenyAko, upracZakazky } from './priprava/k4'
import { BEZ_UPOZORNENI, bezVodorovnehoPosuvu, odstranPrvuPolozku, sledujChyby, suma, vysledokZakazky, zalozZakazkuPonuky } from './priprava/k4-ponuka'
import type { Page } from '@playwright/test'
import { expect, test } from './priprava/test'

/**
 * Údaje zákazky (`/zakazky/[id]`, Vzhľad B §4.6, Koncept 3 §4.6): hlavička (názov, číslo a stav slovom, Otvoriť
 * zákazku, ‹ Zákazky), boxy Klient a adresa (dialóg, Admin aj AI pre zákazku) a Stav (štítok, Zmeniť stav), tabuľka
 * Verzie (jedna suma = engine, nová verzia, porovnanie, otvorenie staršej), tabuľka Vydané ponuky (PDF), Posledné
 * zmeny, Archivácia, Čitateľ. Zákazky sa pripravujú v databáze a po teste zmažú. Projekty desk-1440 a mobil-390.
 */

const ZAKLAD = 'K4 udaje'

let chyby: string[] = []
test.beforeEach(({ page }, info) => {
  test.skip(info.project.name === 'lap-1024', 'údaje zákazky sa overujú pri 1440 a 390 px')
  chyby = sledujChyby(page)
})
test.afterEach(() => expect(chyby, 'chyby v konzole prehliadača').toEqual([]))
test.afterAll(() => upracZakazky(ZAKLAD))

const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok nezávisí od šírky okna')
const detail = (page: Page) => page.locator('[data-rz="detail-zakazky"]')
const verzie = (page: Page) => page.locator('[data-rz="verzie"]')
/** riadok verzie v tabuľke Verzie (`data-verzia` = číslo verzie) */
const verzia = (page: Page, cislo?: number) => verzie(page).locator(cislo === undefined ? 'tbody tr[data-verzia]' : `tbody tr[data-verzia="${cislo}"]`)
const vydane = (page: Page) => page.locator('[data-rz="vydane-ponuky"]')

async function otvorUdaje(page: Page, id: string) {
  await otvorStranku(page, `/zakazky/${id}`)
  await expect(detail(page)).toBeVisible()
}

test('hlavička: z lišty zákazky cez názov; ← Zákazky, číslo a stav slovom, jediný hlavný čin „Otvoriť zákazku“ → Ponuka (zákazka má položky)', async ({ page }, testInfo) => {
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  const id = await zalozZakazkuPonuky(nazov, { konfiguratory: ['okna'], klient: 'Oľga Údajová', adresa: 'Údajová 4, Prešov' })
  await otvorZakazku(page, id, 4)
  await hornaLista(page).locator('[data-rz="nazov-zakazky"]').click()
  await expect(page).toHaveURL(new RegExp(`/zakazky/${id}$`))
  await expect(page).toHaveTitle(/^Údaje zákazky/)
  await expect(pasKrokov(page)).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: nazov })).toBeVisible()
  await expect(detail(page).getByRole('link', { name: 'Zákazky' })).toHaveAttribute('href', '/zakazky')
  await expect(detail(page).locator('[data-rz="stav-zakazky-text"]')).toHaveText(/^\d{4}-\d{3,} · rozpracovaná$/)
  // žiadne karty so sumami navyše – jedna suma pri verzii
  await expect(detail(page)).not.toContainText(/Zisk|Spolu s DPH/)
  const { vysledok } = await vysledokZakazky(id)
  await expect(verzia(page, 1)).toContainText(suma(vysledok.dph.zaklad))
  // boxy Klient a adresa a Stav, stav zákazky štítkom
  await expect(page.locator('[data-rz="stav-zakazky-box"] [data-rz="stav-zakazky"]')).toHaveText('rozpracovaná')
  await expect(page.locator('[data-rz="stav-zakazky-box"] [aria-current="step"]')).toHaveText('Rozpracovaná')
  await bezVodorovnehoPosuvu(page)
  const otvorit = detail(page).getByRole('link', { name: 'Otvoriť zákazku' })
  // zákazka s ocenenými položkami sa otvorí na Ponuke (tam je vidieť, kde pokračovať)
  await expect(otvorit).toHaveAttribute('href', `/zakazky/${id}/otvorit?ciel=ponuka`)
  await otvorit.click()
  await expect(page).toHaveURL(/\/ponuka$/)
  await expect(pasKrokov(page)).toBeVisible()
})

test('Zmeniť stav: dialóg s doterajším potvrdením; stav slovom sa zmení', async ({ page }, testInfo) => {
  const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: ['okna'] })
  await otvorUdaje(page, id)
  await pockajNaHydrataciu(page)
  const tlacidlo = detail(page).getByRole('button', { name: 'Zmeniť stav' })
  await tlacidlo.click()
  const dialog = page.getByRole('dialog', { name: 'Zmeniť stav zákazky' })
  await expect(dialog.getByLabel('Stav')).toBeFocused()
  await dialog.getByLabel('Stav').selectOption({ label: 'Realizácia' })
  await dialog.getByRole('button', { name: 'Uložiť stav' }).click()
  const potvrdenie = dialog.getByRole('alertdialog')
  await expect(potvrdenie).toHaveAccessibleName('Verzia 1 ešte nie je odoslaná. Odoslať ju a zmeniť stav na Realizácia?')
  await potvrdenie.getByRole('button', { name: 'Iba zmeniť stav' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: 'je v stave Realizácia.' })).toBeVisible()
  await expect(detail(page).locator('[data-rz="stav-zakazky-text"]')).toHaveText(/ · realizácia$/)
  // Esc zavrie dialóg a vráti focus na „Zmeniť stav“
  await tlacidlo.click()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(tlacidlo).toBeFocused()
})

test('Zmeniť stav s odoslaním verzie a späť s novou verziou: verzia sa uzamkne, návrat do Rozpracovanej vytvorí verziu 2', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desk-1440', 'správanie nezávisí od šírky okna')
  const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: ['okna'] })
  await otvorUdaje(page, id)
  await pockajNaHydrataciu(page)
  const dialog = page.getByRole('dialog', { name: 'Zmeniť stav zákazky' })
  const zmen = async (stav: string) => {
    await detail(page).getByRole('button', { name: 'Zmeniť stav' }).click()
    await dialog.getByLabel('Stav').selectOption({ label: stav })
    await dialog.getByRole('button', { name: 'Uložiť stav' }).click()
    return dialog.getByRole('alertdialog')
  }
  // Realizácia s neodoslanou verziou → odoslať a uzamknúť
  let potvrdenie = await zmen('Realizácia')
  await potvrdenie.getByRole('button', { name: 'Odoslať verziu 1 a zmeniť stav' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: 'je v stave Realizácia.' })).toContainText('Verzia 1 je odoslaná a uzamknutá.')
  await expect(verzia(page, 1)).toContainText('odoslaná')
  // späť do Rozpracovanej: Zrušiť nič nezmení; potom nová verzia na úpravy
  potvrdenie = await zmen('Rozpracovaná')
  await expect(potvrdenie).toHaveAccessibleName('Vrátiť zákazku do stavu Rozpracovaná?')
  await potvrdenie.getByRole('button', { name: 'Zrušiť' }).click()
  await expect(potvrdenie).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(detail(page).locator('[data-rz="stav-zakazky-text"]')).toHaveText(/ · realizácia$/)
  potvrdenie = await zmen('Rozpracovaná')
  await potvrdenie.getByRole('button', { name: 'Vytvoriť novú verziu a zmeniť stav' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Vznikla nová verzia' })).toBeVisible()
  await expect(verzia(page)).toHaveCount(2)
  await expect(detail(page).locator('[data-rz="stav-zakazky-text"]')).toHaveText(/ · rozpracovaná$/)
})

test('Klient a adresa: úprava v dialógu (focus, Esc), hodnoty v zozname; AI pre zákazku iba Admin', async ({ page }, testInfo) => {
  const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: ['okna'] })
  await otvorUdaje(page, id)
  await pockajNaHydrataciu(page)
  const klient = page.locator('[data-rz="klient-zakazky"]')
  await expect(klient).toContainText(/Klient\s*nezadané/)
  const upravit = klient.getByRole('button', { name: 'Upraviť klienta a adresu' })
  await upravit.click()
  const dialog = page.getByRole('dialog', { name: 'Klient a adresa' })
  await expect(dialog.getByLabel('Názov zákazky')).toBeFocused()
  await expect(dialog.getByLabel('AI asistent pre túto zákazku')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(upravit).toBeFocused()
  await upravit.click()
  await dialog.getByLabel('Klient', { exact: true }).fill('Juraj Upravený')
  await dialog.getByLabel('Adresa', { exact: true }).fill('Upravená 8, Banská Bystrica')
  await dialog.getByLabel('E-mail').fill('juraj@example.sk')
  await dialog.getByRole('button', { name: 'Uložiť' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: 'sú uložené' })).toBeVisible()
  await expect(klient).toContainText(/Klient\s*Juraj Upravený/)
  await expect(klient).toContainText(/Adresa\s*Upravená 8, Banská Bystrica/)
  await expect(klient).toContainText(/E-mail\s*juraj@example\.sk/)
  await expect(klient).toContainText(/Telefón\s*nezadané/)
})

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('AI asistent pre jednu zákazku: vypínač v dialógu Klient a adresa', async ({ page }, testInfo) => {
    iba1440()
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: ['okna'] })
    await otvorUdaje(page, id)
    await page.locator('[data-rz="klient-zakazky"]').getByRole('button', { name: 'Upraviť klienta a adresu' }).click()
    const dialog = page.getByRole('dialog', { name: 'Klient a adresa' })
    const prepinac = dialog.getByLabel('AI asistent pre túto zákazku')
    await expect(prepinac).toBeChecked()
    await prepinac.uncheck()
    await dialog.getByRole('button', { name: 'Uložiť' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'sú uložené' })).toBeVisible()
    await expect.poll(() => aiZakazky(id)).toBe(false)
  })
})

test('Verzie: vydaná ponuka s PDF, nová verzia, porovnanie, otvorenie staršej verzie na čítanie', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(90_000)
  const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: BEZ_UPOZORNENI })
  await odosliPoslednuVerziu(id)
  await otvorUdaje(page, id)
  await pockajNaHydrataciu(page)
  const v1 = verzia(page, 1)
  await expect(v1).toContainText('Verzia 1')
  await expect(v1.locator('[data-rz="stav-verzie"]')).toHaveText('odoslaná')
  // odoslaná verzia = vydaná ponuka s číslom a PDF
  const ponuka1 = vydane(page).locator('tr[data-vydana="1"]')
  await expect(ponuka1).toContainText(/Ponuka \d{4}-\d{3,}\/1/)
  await expect(ponuka1.getByRole('link', { name: 'PDF ponuky – Verzia 1' })).toHaveAttribute('href', /^\/api\/export\/pdf\?verzia=/)
  // jedna verzia – porovnanie nie je
  await expect(verzie(page).getByRole('button', { name: 'Porovnať verzie' })).toHaveCount(0)

  await verzie(page).getByRole('button', { name: /^Vytvoriť novú verziu/ }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Vytvorená verzia 2 (kópia poslednej)' })).toBeVisible()
  await expect(verzia(page)).toHaveCount(2)
  await expect(verzia(page).first()).toContainText('Verzia 2')
  await expect(verzia(page).first().locator('[data-rz="stav-verzie"]')).toHaveText('rozpracovaná')
  // zmena v novej verzii (príprava v DB) → porovnanie ju ukáže
  const predmet = await odstranPrvuPolozku(id, 'okna')
  await page.reload()
  await pockajNaHydrataciu(page)
  await verzie(page).getByRole('button', { name: 'Porovnať verzie' }).click()
  await verzie(page).getByRole('group', { name: 'Porovnanie verzií' }).getByRole('button', { name: 'Porovnať' }).click()
  const porovnanie = page.locator('[data-rz="porovnanie"]')
  await expect(porovnanie).toContainText('Verzia 1 → Verzia 2')
  await expect(porovnanie).toContainText('Odobraté položky (1)')
  await expect(porovnanie).toContainText(predmet)
  const { vysledok } = await vysledokZakazky(id)
  await expect(verzia(page, 2)).toContainText(suma(vysledok.dph.zaklad))

  // otvoriť staršiu verziu – iba na čítanie (označenie v lište)
  await verzie(page).getByRole('button', { name: 'Otvoriť verziu 1' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(hornaLista(page).locator('[data-rz="nazov-zakazky"]')).toContainText('·')
})

test('Posledné zmeny (zbalené) a Archivácia s Vrátiť a Obnoviť; archivovaná sa neotvára', async ({ page }, testInfo) => {
  iba1440()
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  const id = await zalozZakazkuPonuky(nazov, { konfiguratory: ['okna'] })
  await otvorUdaje(page, id)
  await pockajNaHydrataciu(page)
  const zmeny = page.locator('[data-rz="posledne-zmeny"]')
  await zmeny.getByRole('button', { name: /^Posledné zmeny \(\d+\)$/ }).click()
  await expect(zmeny).toContainText('Založená zákazka zo vzoru')

  const archivacia = page.locator('[data-rz="archivacia"]')
  await archivacia.getByRole('button', { name: 'Archivovať zákazku' }).click()
  await expect(page.getByRole('status').filter({ hasText: `Zákazka „${nazov}“ je archivovaná` })).toBeVisible()
  await expect(detail(page).locator('[data-rz="stav-zakazky-text"]')).toContainText('· archivovaná')
  await expect(detail(page).getByRole('link', { name: 'Otvoriť zákazku' })).toHaveCount(0)
  await expect(detail(page).getByRole('button', { name: 'Zmeniť stav' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Vrátiť', exact: true }).click()
  await expect(detail(page).getByRole('link', { name: 'Otvoriť zákazku' })).toBeVisible()
  await archivacia.getByRole('button', { name: 'Archivovať zákazku' }).click()
  await expect(archivacia.getByRole('button', { name: 'Obnoviť zákazku' })).toBeVisible()
  await archivacia.getByRole('button', { name: 'Obnoviť zákazku' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'je späť v zozname zákaziek' })).toBeVisible()
  await expect(archivacia.getByRole('button', { name: 'Archivovať zákazku' })).toBeVisible()
})

test.describe('Čitateľ', () => {
  test.use(prihlasenyAko('citatel'))

  test('iba na čítanie: bez Upraviť, Zmeniť stav, novej verzie a archivácie; PDF vydanej ponuky áno', async ({ page }, testInfo) => {
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: ['okna'], klient: 'Čítaná Klientka' })
    await odosliPoslednuVerziu(id)
    await otvorUdaje(page, id)
    await expect(page.locator('[data-rz="klient-zakazky"]')).toContainText('Čítaná Klientka')
    await expect(detail(page).getByRole('button', { name: /Upraviť|Zmeniť stav|Vytvoriť novú verziu|Archivovať/ })).toHaveCount(0)
    await expect(page.locator('[data-rz="archivacia"]')).toHaveCount(0)
    await expect(vydane(page).getByRole('link', { name: 'PDF ponuky – Verzia 1' })).toBeVisible()
    await expect(detail(page).getByRole('link', { name: 'Otvoriť zákazku' })).toBeVisible()
    await bezVodorovnehoPosuvu(page)
  })
})
