import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { zalozTestovaciuZakazku, zalozZakazkuZoVzoru, zmazTestovaciuZakazku } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { adresaModulu, otvorTabulku } from './priprava/modul'
import { overModalnePotvrdenie } from './priprava/potvrdenie'
import { STAV_PRIHLASENIA } from './priprava/stav'

// Ručná správa sekcií (ANALYZA R57): prázdna zákazka založená v UI bez AI → modul so sekciami zo šablóny (Správa,
// KONCEPT-2) → Pridať sekciu → položka → súčet modulu aj dlaždica → po obnovení uložené (vo všetkých šírkach); modul
// bez sekcií (zákazka bez šablóny) v palete a pri čítaní; premenovanie (Enter, blur, Esc,
// prázdny názov), odstránenie prázdnej a neprázdnej sekcie + Späť, Výmery a AI návrhy po odstránení, ponuka ⋯
// klávesnicou, paleta Ctrl K a Len na čítanie (pri 1440 px). Každý test zmaže zákazky, ktoré založil.

const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)
const obsahuje = (text: string) => new RegExp(vyraz(text))
/** text hlavičky sekcie – medzi časťami (span) medzera v texte nie je */
const volne = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]+/g, `${NB}*`))
/** odpovede servera, ktoré čítajú katalóg a históriu zákaziek (návrhy cien z mocku) */
const SERVER = { timeout: 20_000 }

const chyby: string[] = []
const zakazky: string[] = []

test.beforeEach(async ({ page }) => {
  chyby.length = 0
  page.on('console', (sprava) => {
    if (sprava.type() === 'error') chyby.push(sprava.text())
  })
  page.on('pageerror', (chyba) => chyby.push(chyba.message))
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(`CSP: ${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`)
    })
  })
})

test.afterEach(async ({ page }) => {
  // dobehnú požiadavky na server, potom sa zákazky zmažú (ich ceny nesmú prejsť do „histórie zákaziek“)
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.close()
  for (const id of zakazky.splice(0)) await zmazTestovaciuZakazku(id)
  expect(chyby, 'chyby a porušenia CSP v konzole prehliadača').toEqual([])
})

const KOD = 'stavba-praca'
/** sekcie šablóny Stavby – práce (db:napln-spravu zo vzoru; E2E príprava napĺňa Správu ako nasadenie) */
const SEKCIE_SABLONY = 9
const konfigurator = (page: Page) => page.locator(`[data-rz="konfigurator"][data-modul="${KOD}"]`)
const sekcia = (page: Page, nazov: string) => page.getByRole('region', { name: nazov, exact: true })
const hlavicka = (s: Locator) => s.locator(':scope > h3 > button')
const akcie = (s: Locator) => s.locator('[data-rz="akcie-sekcie"]')
const ponuka = (page: Page) => page.getByRole('menu')
const volba = (page: Page, nazov: 'Premenovať sekciu' | 'Odstrániť sekciu') => page.getByRole('menuitem', { name: nazov })
const poleNazvu = (page: Page) => page.getByRole('textbox', { name: 'Názov sekcie' })
const pridatSekciu = (page: Page) => konfigurator(page).getByRole('button', { name: 'Pridať sekciu' })
const riadok = (page: Page, predmet: string) => page.locator('[data-row]').filter({ has: page.locator('p', { hasText: presne(predmet) }) })
const sucet = (page: Page, popis: string) =>
  page.locator('[data-rz="ovl"] dl > div').filter({ has: page.locator('dt', { hasText: presne(popis) }) }).locator('dd')
const spat = (page: Page) => konfigurator(page).getByRole('button', { name: /^Späť/ })
const ulozene = (page: Page) => expect(page.locator('[data-rz="ukladanie"]')).toHaveAttribute('data-stav', 'ulozene')
const oznam = (page: Page) => konfigurator(page).locator('p.sr-only[role="status"]')
const pripraveny = (page: Page) => expect(page.locator(`[data-rz="konfigurator"][data-modul="${KOD}"][data-pripravene]`)).toBeVisible()

async function otvorModul(page: Page, zakazkaId: string) {
  await otvorStranku(page, `/zakazky/${zakazkaId}/otvorit`)
  await expect(page).toHaveURL(/\/$/)
  await otvorStranku(page, adresaModulu(KOD))
  await pripraveny(page)
}

async function otvorSekciu(s: Locator) {
  if ((await hlavicka(s).getAttribute('aria-expanded')) !== 'true') await hlavicka(s).click()
  await expect(hlavicka(s)).toHaveAttribute('aria-expanded', 'true')
}

/** Id aktívnej zákazky z cookie (zákazka založená cez UI – test ju po sebe zmaže). */
async function aktivnaZakazka(context: BrowserContext): Promise<string> {
  const c = (await context.cookies()).find((x) => x.name === 'rozpocet.zakazka')
  if (!c) throw new Error('chýba cookie aktívnej zákazky')
  return decodeURIComponent(c.value).split('.')[0] as string
}

/** Výber textu v poli (focus + celý text označený). */
const vyber = (pole: Locator) => pole.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd, el.value.length])

test('prázdna zákazka založená v UI → sekcie zo šablóny → Pridať sekciu → položka → súčet modulu a dlaždica → po obnovení uložené', async ({
  page,
  context,
}, info) => {
  const nazov = `E2E Sekcie ${info.project.name} prázdna`
  await otvorStranku(page, '/zakazky')
  await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
  const formular = page.locator('[data-rz="nova-zakazka"]')
  await formular.getByRole('button', { name: 'Prázdna' }).click()
  await formular.getByLabel('Názov zákazky').fill(nazov)
  await formular.getByRole('button', { name: 'Založiť zákazku' }).click()
  await expect(page).toHaveURL(/\/$/)
  zakazky.push(await aktivnaZakazka(context))
  await expect(page.locator('[data-rz="hub"]')).toContainText(`${nazov} · verzia 1`)
  // prázdna zákazka: každý konfigurátor „Nič nevybrané“
  await expect(page.locator('[data-rz="hub"] [data-tile="1"]')).toContainText('Nič nevybrané')

  // dlaždica → modul so sekciami zo šablóny (zatiaľ bez položiek) a „Pridať sekciu“
  await page.locator('[data-rz="hub"] [data-tile="1"]').click()
  await expect(page).toHaveURL(`/modul/${KOD}`)
  await pripraveny(page)
  // nová zákazka: Konfigurátor s krokmi zo šablóny; správa sekcií je v Tabuľke
  await expect(page.getByRole('navigation', { name: 'Sekcie konfigurátora' }).getByRole('listitem')).toHaveCount(SEKCIE_SABLONY)
  await otvorTabulku(page)
  await expect(konfigurator(page).locator('[data-sec]')).toHaveCount(SEKCIE_SABLONY)
  await expect(page.locator('[data-rz="bez-sekcii"]')).toHaveCount(0)
  await expect(hlavicka(sekcia(page, 'Práce búracie'))).toContainText(volne('01 Práce búracie 0 položiek'))

  // Pridať sekciu: otvorená sekcia „Nová sekcia“, pole názvu s focusom a vybraným textom, jeden krok histórie
  await pridatSekciu(page).click()
  const nova = sekcia(page, 'Nová sekcia')
  await expect(hlavicka(nova)).toHaveAttribute('aria-expanded', 'true')
  await expect(poleNazvu(page)).toBeFocused()
  await expect(poleNazvu(page)).toHaveValue('Nová sekcia')
  expect(await vyber(poleNazvu(page))).toEqual([0, 11, 11])
  await expect(spat(page)).toContainText('Späť1')
  await expect(page.locator('[data-rz="bez-sekcii"]')).toHaveCount(0)
  await expect(pridatSekciu(page)).toBeVisible()
  await poleNazvu(page).pressSequentially('Obklady a dlažby')
  await poleNazvu(page).press('Enter')
  const obklady = sekcia(page, 'Obklady a dlažby')
  await expect(hlavicka(obklady)).toContainText(volne(`${SEKCIE_SABLONY + 1} Obklady a dlažby 0 položiek`))
  await expect(poleNazvu(page)).toHaveCount(0)
  // po pomenovaní novej sekcie ide focus na „Pridať položku“
  const pridatPolozku = obklady.getByRole('button', { name: 'Pridať položku' })
  await expect(pridatPolozku).toBeFocused()
  await expect(oznam(page)).toHaveText('Sekcia je premenovaná na „Obklady a dlažby“.')

  // položka: názov, MJ, množstvo, nákup
  await page.keyboard.press('Enter')
  const predmet = obklady.locator('[data-k^="pr:"]')
  await expect(predmet).toBeFocused()
  await page.keyboard.type('Pokládka obkladu')
  await page.keyboard.press('Tab')
  await expect(obklady.locator('[data-k^="mj:"]')).toBeFocused()
  await page.keyboard.type('m2')
  await page.keyboard.press('Tab')
  const id = (await obklady.locator('[data-row]').getAttribute('data-row')) as string
  const mnozstvo = page.locator(`[data-k="q:${id}"]`)
  await mnozstvo.click()
  await mnozstvo.fill('12,5')
  await mnozstvo.press('Tab')
  // Nákup / MJ je od 1 280 px v riadku, pod ním v detaile riadku (otvorený po pridaní)
  const nakup = page.locator(`[data-k="c:${id}"]:visible`).first()
  await nakup.click()
  await nakup.fill('18')
  await nakup.press('Tab')
  await expect(riadok(page, 'Pokládka obkladu')).toContainText(obsahuje('270,00 €'))
  await expect(sucet(page, 'Náklad')).toHaveText(presne('225,00 €'))
  await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne('270,00 €'))
  await expect(hlavicka(obklady)).toContainText(volne('1 položka'))
  await expect(hlavicka(obklady)).toContainText(volne('270,00 €'))
  await ulozene(page)
  expect(await page.locator('[data-rz="ovl-scroll"]').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)

  // rozcestník: dlaždica modulu bez sumy, s počtom položiek v ponuke; suma modulu je v Zhrnutí
  await otvorStranku(page, '/')
  const dlazdica = page.locator('[data-rz="hub"] [data-tile="1"]')
  await expect(dlazdica).toContainText('Stavba – práca')
  await expect(dlazdica).toContainText(obsahuje('1 položka v ponuke'))
  await expect(dlazdica).not.toContainText('€')
  await otvorStranku(page, '/zhrnutie')
  await expect(page.locator('[data-rz="zhrnutie"] button[data-modul="1"]')).toContainText(obsahuje('270,00 €'))

  // po obnovení stránky je všetko uložené
  await otvorStranku(page, adresaModulu(KOD))
  await pripraveny(page)
  await expect(konfigurator(page).locator('[data-sec]')).toHaveCount(SEKCIE_SABLONY + 1)
  // predvolene je otvorená prvá sekcia (R51) – tou je teraz prázdna „Práce búracie“ zo šablóny
  await otvorSekciu(obklady)
  await expect(hlavicka(obklady)).toContainText(volne(`${SEKCIE_SABLONY + 1} Obklady a dlažby 1 položka`))
  await expect(riadok(page, 'Pokládka obkladu')).toContainText(obsahuje('270,00 €'))
  await expect(page.locator(`[data-k="q:${id}"]`)).toHaveValue('12,50')
  await expect(sucet(page, 'Náklad')).toHaveText(presne('225,00 €'))
  await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne('270,00 €'))
})

test('potvrdenie odstránenia neprázdnej sekcie je modálne: pasca focusu, Esc aj Zrušiť zavrú iba potvrdenie a vrátia focus na ⋯', async ({ page }, info) => {
  const zakazkaId = await zalozZakazkuZoVzoru(`E2E Sekcie potvrdenie ${info.project.name} ${Date.now()}`)
  zakazky.push(zakazkaId)
  await otvorModul(page, zakazkaId)
  const s = sekcia(page, 'Práce búracie')
  await otvorSekciu(s)
  await akcie(s).click()
  await volba(page, 'Odstrániť sekciu').click()
  const potvrdenie = page.getByRole('alertdialog')
  await overModalnePotvrdenie(page, potvrdenie, {
    nazov: 'Odstrániť sekciu „Práce búracie“ a jej 6 položiek?',
    popis: 'Späť vráti sekciu aj položky na pôvodné miesto.',
    tlacidla: ['Odstrániť sekciu', 'Zrušiť'],
  })
  // Esc zavrie iba potvrdenie – konfigurátor ostane otvorený (Esc v ňom inak vedie na rozcestník)
  await page.keyboard.press('Escape')
  await expect(potvrdenie).toHaveCount(0)
  await expect(akcie(s)).toBeFocused()
  await expect(page).toHaveURL(adresaModulu(KOD))
  // Zrušiť klávesnicou (Tab z „Odstrániť sekciu“ a Enter)
  await akcie(s).click()
  await volba(page, 'Odstrániť sekciu').click()
  await expect(potvrdenie.getByRole('button', { name: 'Odstrániť sekciu' })).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(potvrdenie).toHaveCount(0)
  await expect(akcie(s)).toBeFocused()
  await expect(s).toHaveCount(1)
})

test.describe('pri 1440 px', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440, 'správanie nezávisí od šírky okna')

  let zakazkaId = ''
  test.beforeEach(async ({}, info) => {
    zakazkaId = await zalozZakazkuZoVzoru(`E2E Sekcie ${info.project.name} ${info.title}`.slice(0, 200))
    zakazky.push(zakazkaId)
  })

  test('premenovanie: prázdny názov s hláškou, Esc zahodí, Enter a blur uložia, Späť vráti; po obnovení uložené', async ({ page }) => {
    await otvorModul(page, zakazkaId)
    const s = sekcia(page, 'Práce búracie')
    await otvorSekciu(s)
    await expect(akcie(s)).toHaveAccessibleName('Akcie sekcie Práce búracie')
    await expect(akcie(s)).toHaveAttribute('aria-expanded', 'false')
    await akcie(s).click()
    await expect(akcie(s)).toHaveAttribute('aria-expanded', 'true')
    await expect(ponuka(page)).toHaveAccessibleName('Akcie sekcie Práce búracie')
    await expect(volba(page, 'Premenovať sekciu')).toBeFocused()
    await volba(page, 'Premenovať sekciu').click()
    await expect(ponuka(page)).toHaveCount(0)
    await expect(poleNazvu(page)).toBeFocused()
    await expect(poleNazvu(page)).toHaveValue('Práce búracie')
    expect(await vyber(poleNazvu(page))).toEqual([0, 13, 13])

    // prázdny názov sa neuloží: hláška pri poli, pole ostane s focusom
    await poleNazvu(page).fill('   ')
    await poleNazvu(page).press('Enter')
    await expect(poleNazvu(page)).toBeFocused()
    await expect(poleNazvu(page)).toHaveAttribute('aria-invalid', 'true')
    await expect(poleNazvu(page)).toHaveAccessibleDescription('Zadajte názov sekcie, napr. „Práce murárske“.')
    await expect(spat(page)).toBeDisabled()
    // Esc zahodí, focus späť na ⋯ (Esc nezavrie modul)
    await poleNazvu(page).press('Escape')
    await expect(poleNazvu(page)).toHaveCount(0)
    await expect(akcie(s)).toBeFocused()
    await expect(page).toHaveURL(adresaModulu(KOD))
    await expect(hlavicka(s)).toContainText(volne('01 Práce búracie 6 položiek'))

    // Enter uloží (orezaný názov), focus späť na ⋯
    await akcie(s).click()
    await volba(page, 'Premenovať sekciu').click()
    await poleNazvu(page).fill('  Búracie práce ')
    await poleNazvu(page).press('Enter')
    const b = sekcia(page, 'Búracie práce')
    await expect(hlavicka(b)).toContainText(volne('01 Búracie práce 6 položiek'))
    await expect(akcie(b)).toBeFocused()
    await expect(akcie(b)).toHaveAccessibleName('Akcie sekcie Búracie práce')
    await expect(oznam(page)).toHaveText('Sekcia je premenovaná na „Búracie práce“.')
    await expect(spat(page)).toContainText('Späť1')

    // blur uloží
    await akcie(b).click()
    await volba(page, 'Premenovať sekciu').click()
    await poleNazvu(page).fill('Búranie')
    await page.getByRole('heading', { level: 1, name: 'Stavba – práca', exact: true }).click()
    await expect(poleNazvu(page)).toHaveCount(0)
    await expect(hlavicka(sekcia(page, 'Búranie'))).toBeVisible()
    await expect(spat(page)).toContainText('Späť2')

    // Späť vráti predchádzajúci názov (každé premenovanie je jeden krok)
    await spat(page).click()
    await expect(hlavicka(b)).toBeVisible()
    await ulozene(page)
    await otvorStranku(page, adresaModulu(KOD))
    await pripraveny(page)
    await expect(hlavicka(sekcia(page, 'Búracie práce'))).toContainText(volne('01 Búracie práce 6 položiek'))
    await expect(sekcia(page, 'Práce búracie')).toHaveCount(0)
  })

  test('odstránenie: prázdna hneď, neprázdna po potvrdení jednou dávkou; Späť vráti sekciu, položky aj súčty; Výmery a uloženie', async ({ page }) => {
    await otvorModul(page, zakazkaId)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne('8 893,58 €'))
    const pocet = await konfigurator(page).locator('[data-sec]').count()

    // prázdna sekcia: bez potvrdenia, focus na „Pridať sekciu“ (bola posledná)
    await pridatSekciu(page).click()
    await poleNazvu(page).press('Escape')
    const nova = sekcia(page, 'Nová sekcia')
    await expect(nova.getByRole('button', { name: 'Pridať položku' })).toBeFocused()
    await akcie(nova).click()
    await volba(page, 'Odstrániť sekciu').click()
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await expect(nova).toHaveCount(0)
    await expect(pridatSekciu(page)).toBeFocused()
    await expect(oznam(page)).toHaveText('Sekcia „Nová sekcia“ je odstránená. Späť ju vráti.')
    await expect(spat(page)).toContainText('Späť2')
    await spat(page).click()
    await expect(nova).toHaveCount(1)
    await spat(page).click()
    await expect(nova).toHaveCount(0)
    await expect(konfigurator(page).locator('[data-sec]')).toHaveCount(pocet)

    // neprázdna sekcia: potvrdenie (Zrušiť / Esc vráti focus na ⋯), potom jedna dávka
    const s = sekcia(page, 'Práce búracie')
    await otvorSekciu(s)
    await akcie(s).click()
    await volba(page, 'Odstrániť sekciu').click()
    const potvrdenie = page.getByRole('alertdialog', { name: 'Odstrániť sekciu „Práce búracie“ a jej 6 položiek?' })
    await expect(potvrdenie).toHaveAttribute('aria-modal', 'true')
    await expect(potvrdenie).toHaveAccessibleDescription('Späť vráti sekciu aj položky na pôvodné miesto.')
    await expect(potvrdenie.getByRole('button', { name: 'Odstrániť sekciu' })).toBeFocused()
    await potvrdenie.getByRole('button', { name: 'Zrušiť' }).click()
    await expect(potvrdenie).toHaveCount(0)
    await expect(akcie(s)).toBeFocused()
    await akcie(s).click()
    await volba(page, 'Odstrániť sekciu').click()
    await page.keyboard.press('Escape')
    await expect(potvrdenie).toHaveCount(0)
    await expect(akcie(s)).toBeFocused()
    await expect(page).toHaveURL(adresaModulu(KOD))

    await akcie(s).click()
    await volba(page, 'Odstrániť sekciu').click()
    await potvrdenie.getByRole('button', { name: 'Odstrániť sekciu' }).click()
    await expect(s).toHaveCount(0)
    await expect(riadok(page, 'Odstránenie starej omietky vo všetkých miestnostiach')).toHaveCount(0)
    await expect(konfigurator(page).locator('[data-sec]')).toHaveCount(pocet - 1)
    // focus na nasledujúcu sekciu
    await expect(hlavicka(sekcia(page, 'Práce murárske'))).toBeFocused()
    await expect(oznam(page)).toHaveText(`Sekcia „Práce búracie“ je odstránená aj s 6${'\u00a0'}položkami. Späť ju vráti.`)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne('8 074,94 €'))
    await expect(spat(page)).toContainText('Späť1')

    // jedno Späť vráti sekciu aj všetky položky na pôvodné miesta
    await spat(page).click()
    await expect(konfigurator(page).locator('[data-sec]')).toHaveCount(pocet)
    await expect(hlavicka(s)).toContainText(volne('01 Práce búracie 6 položiek'))
    await expect(hlavicka(sekcia(page, 'Práce murárske'))).toContainText(volne('02 Práce murárske'))
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne('8 893,58 €'))
    await otvorSekciu(s)
    await expect(s.locator('[data-row]').first()).toContainText('Demontáž časti nenosných murovaných stien do hr. 100cm')
    await expect(riadok(page, 'Odstránenie starej omietky vo všetkých miestnostiach')).toContainText('Plocha stien')

    // znova odstrániť, uložiť a overiť Výmery (naviazaná „Odstránenie starej omietky“ zmizla) aj obnovenie
    await akcie(s).click()
    await volba(page, 'Odstrániť sekciu').click()
    await potvrdenie.getByRole('button', { name: 'Odstrániť sekciu' }).click()
    await expect(s).toHaveCount(0)
    await ulozene(page)
    await otvorStranku(page, '/vymery')
    const steny = page.locator('[data-vymera="steny"]')
    await expect(steny).toContainText('Naviazané položky: 4')
    await expect(steny).not.toContainText('Odstránenie starej omietky')
    await otvorStranku(page, adresaModulu(KOD))
    await pripraveny(page)
    await expect(konfigurator(page).locator('[data-sec]')).toHaveCount(pocet - 1)
    await expect(sekcia(page, 'Práce búracie')).toHaveCount(0)
    await expect(sucet(page, 'Predaj bez DPH')).toHaveText(presne('8 074,94 €'))
  })

  test('AI návrhy cien (mock) na položky odstránenej sekcie zmiznú bez chyby; Späť ich vráti', async ({ page }) => {
    test.skip(process.env.E2E_AI === 'bez', 'beží s mockom AI')
    await otvorModul(page, zakazkaId)
    const fab = page.locator('[data-rz="fab"]')
    const panel = page.getByRole('dialog', { name: 'Asistent a kontrola' })
    await fab.click()
    const navrh = panel.locator('li[data-navrh-ceny]').filter({ has: page.locator('p', { hasText: presne('Osadenie interiérových dverí') }) })
    await expect(navrh).toHaveAttribute('data-stav', 'navrh', SERVER)
    await page.keyboard.press('Escape')
    await expect(fab).toContainText('5')
    const dvere = riadok(page, 'Osadenie interiérových dverí')
    await expect(dvere.locator('[data-ghost]')).toHaveCount(1)

    const s = sekcia(page, 'Montáž dverí')
    await otvorSekciu(s)
    // duchové riadky mimo sekcie ostanú – ich počet závisí od „histórie zákaziek“, ktorú zanechali skoršie testy
    // (napr. „Montáž rozvodov - vzduchotechnika“ s cenou z inej zákazky), preto sa počíta pred odstránením
    const mimoSekcie = (await page.locator('[data-ghost]').count()) - (await s.locator('[data-ghost]').count())
    await akcie(s).click()
    await volba(page, 'Odstrániť sekciu').click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Odstrániť sekciu' }).click()
    await expect(s).toHaveCount(0)
    await expect(page.locator('[data-ghost]')).toHaveCount(mimoSekcie)
    await expect(fab).toContainText('2')
    await fab.click()
    await expect(panel.getByRole('heading', { name: 'Návrhy cien pre položky bez ceny (1)' })).toBeVisible()
    await expect(navrh).toHaveCount(0)
    await page.keyboard.press('Escape')

    await spat(page).click()
    await expect(s).toHaveCount(1)
    await expect(dvere.locator('[data-ghost]')).toHaveCount(1)
    await expect(fab).toContainText('5')
    await ulozene(page)
  })

  test('ponuka ⋯ klávesnicou: Enter / ↓ / ↑ otvorí, šípky cyklicky, Home / End, Esc vráti focus, Tab zavrie', async ({ page }) => {
    await otvorModul(page, zakazkaId)
    const s = sekcia(page, 'Práce búracie')
    await otvorSekciu(s)
    const premenovat = volba(page, 'Premenovať sekciu')
    const odstranit = volba(page, 'Odstrániť sekciu')
    await akcie(s).focus()
    await page.keyboard.press('Enter')
    await expect(premenovat).toBeFocused()
    await expect(akcie(s)).toHaveAttribute('aria-controls', (await ponuka(page).getAttribute('id')) as string)
    await page.keyboard.press('ArrowDown')
    await expect(odstranit).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(premenovat).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(odstranit).toBeFocused()
    await page.keyboard.press('Home')
    await expect(premenovat).toBeFocused()
    await page.keyboard.press('End')
    await expect(odstranit).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(ponuka(page)).toHaveCount(0)
    await expect(akcie(s)).toBeFocused()
    await expect(akcie(s)).toHaveAttribute('aria-expanded', 'false')
    await expect(page).toHaveURL(adresaModulu(KOD))
    // ↑ na ⋯ otvorí s focusom na poslednej voľbe, ↓ na prvej
    await page.keyboard.press('ArrowUp')
    await expect(odstranit).toBeFocused()
    await page.keyboard.press('Escape')
    await page.keyboard.press('ArrowDown')
    await expect(premenovat).toBeFocused()
    // Tab odíde z ponuky a zavrie ju
    await page.keyboard.press('Tab')
    await expect(ponuka(page)).toHaveCount(0)
    await expect(akcie(s)).toHaveAttribute('aria-expanded', 'false')
    // klik na ⋯ ponuku prepína; Enter na voľbe ju vykoná
    await akcie(s).click()
    await expect(ponuka(page)).toBeVisible()
    await akcie(s).click()
    await expect(ponuka(page)).toHaveCount(0)
    await akcie(s).focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await expect(poleNazvu(page)).toBeFocused()
  })

  test('paleta Ctrl K: v module bez sekcií „Pridať sekciu“ (nie „Pridať položku“); potom aj „Pridať položku – sekcia“', async ({ page }) => {
    const prazdna = await zalozTestovaciuZakazku(`E2E Sekcie paleta ${test.info().project.name}`)
    zakazky.push(prazdna)
    await otvorModul(page, prazdna)
    const paleta = page.getByRole('dialog', { name: 'Hľadať' })
    await page.keyboard.press('ControlOrMeta+k')
    await paleta.getByRole('combobox').fill('Pridať')
    const moznosti = paleta.getByRole('option')
    await expect(moznosti.filter({ hasText: 'Pridať sekciu' })).toHaveCount(1)
    await expect(moznosti.filter({ hasText: /Pridať položku/ })).toHaveCount(0)
    await moznosti.filter({ hasText: 'Pridať sekciu' }).click()
    await expect(paleta).toHaveCount(0)
    await expect(poleNazvu(page)).toBeFocused()
    await expect(poleNazvu(page)).toHaveValue('Nová sekcia')
    await poleNazvu(page).press('Enter')
    await page.keyboard.press('ControlOrMeta+k')
    await paleta.getByRole('combobox').fill('Pridať')
    await expect(moznosti.filter({ hasText: 'Pridať položku – Nová sekcia' })).toHaveCount(1)
    await moznosti.filter({ hasText: 'Pridať položku – Nová sekcia' }).click()
    await expect(sekcia(page, 'Nová sekcia').locator('[data-k^="pr:"]')).toBeFocused()
    await ulozene(page)
  })
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })
  test.skip(({ viewport }) => viewport?.width !== 1440, 'správanie nezávisí od šírky okna')

  test('prázdny modul iba s vetou; v plnom module žiadne „Pridať sekciu“, ⋯ sekcie ani akcia palety', async ({ page }) => {
    const prazdna = await zalozTestovaciuZakazku(`E2E Sekcie čítanie ${test.info().project.name}`)
    const vzor = await zalozZakazkuZoVzoru(`E2E Sekcie čítanie vzor ${test.info().project.name}`)
    zakazky.push(prazdna, vzor)
    await otvorModul(page, prazdna)
    await expect(page.locator('[data-rz="bez-sekcii"]')).toHaveText('Modul zatiaľ nemá žiadne sekcie.')
    await expect(konfigurator(page).getByRole('button', { name: 'Pridať sekciu' })).toHaveCount(0)

    await otvorModul(page, vzor)
    await pockajNaHydrataciu(page)
    const zbalene = konfigurator(page).locator('[data-sec] > h3 > button[aria-expanded="false"]')
    while ((await zbalene.count()) > 0) await zbalene.first().click()
    await expect(konfigurator(page).locator('[data-sec]')).toHaveCount(9)
    await expect(konfigurator(page).locator('[data-rz="akcie-sekcie"]')).toHaveCount(0)
    await expect(konfigurator(page).getByRole('button', { name: /^(Pridať sekciu|Pridať položku)$/ })).toHaveCount(0)
    await page.keyboard.press('ControlOrMeta+k')
    const paleta = page.getByRole('dialog', { name: 'Hľadať' })
    await paleta.getByRole('combobox').fill('Pridať')
    await expect(paleta.getByRole('option').filter({ hasText: /Pridať (sekciu|položku)/ })).toHaveCount(0)
  })
})
