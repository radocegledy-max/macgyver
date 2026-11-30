import type { Locator, Page } from '@playwright/test'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { hlavnaNavigacia, jeMobil, otvorPanel, prihlasenyAko } from './priprava/k4'
import { zavriZasuvkuAkTreba } from './priprava/k4-nastavenia'
import { overBezPretecenia, sledujChyby } from './priprava/k4-sprava'
import { KONFIGURATOR, POLOZKY, PREDPONA_SKRIPTU, PREDPONA_ZAKAZKY, predvolenaPrirazka, pripravZvyklosti, upracZvyklosti } from './priprava/k10-agent-sprava'
import { expect, test } from './priprava/test'

/**
 * Správa → Agent (kolo k10, iba Admin): Skripty – nový skript s krokmi (zapnúť konfigurátory, položky z cenníka
 * s pevným množstvom), detail s krokmi ako vetami a rozbalením položiek, posun a odstránenie kroku s „Vrátiť“, úprava
 * kroku v paneli, frázy, prepínač, názov a popis, kópia a zmazanie s jedným potvrdením, História zmien; Zvyklosti –
 * 6 odoslaných ponúk s opakujúcimi sa položkami (príprava v DB) → Prepočítať → návrhy s dôkazom a zákazkami, Prijať
 * skript a Vrátiť, Upraviť a prijať, Prijať „zvyčajne aj“ (pravidlo s prepínačom), Zamietnuť (po prepočte sa
 * nevráti), Prijať prirážku (predvolená v Správe); AI a kredit s počtami mesiaca. Rozpočtár a Čitateľ obrazovku
 * nevidia. Desk 1 440 celé toky, mobil 390 cesta bez vodorovného pretečenia. Test po sebe uprace.
 */

const SKRIPT = `${PREDPONA_SKRIPTU} Kúpeľňa`

const tabpanel = (page: Page) => page.getByRole('tabpanel')
const stav = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ }).first()
const kroky = (page: Page) => page.getByRole('list', { name: 'Kroky skriptu' })
/** kroky skriptu (bez vnorených zoznamov položiek po rozbalení) */
const krokySkriptu = (page: Page) => kroky(page).locator(':scope > li')
const panelKroku = (page: Page) => page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: /krok$/ }) })
const navrh = (page: Page, text: string | RegExp) => page.locator('[data-navrh]').filter({ hasText: text })
/** voľba (čip s rádiom skrytým v štítku) – klik na štítok, ako to robí človek */
const volba = (koren: Locator, nazov: string) => koren.locator('label').filter({ has: koren.page().getByRole('radio', { name: nazov, exact: true }) }).click()
/** text ako regulárny výraz, medzera = akákoľvek (aj pevná medzera v „2 položky“) */
const re = (t: string) => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s'))

/** Nový skript → názov a krok „Zapnúť konfigurátory“ (Podlaha a Okná) → Založiť → detail. */
async function zalozSkript(page: Page, nazov: string): Promise<void> {
  await otvorStranku(page, '/sprava/agent')
  await page.getByRole('link', { name: 'Nový skript' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Nový skript' })).toBeVisible()
  await pockajNaHydrataciu(page)
  await page.getByLabel('Názov skriptu').fill(nazov)
  await page.getByRole('button', { name: 'Pridať krok' }).click()
  const p = panelKroku(page)
  await expect(p.getByRole('heading', { name: 'Nový krok' })).toBeVisible()
  // nič nie je vybrané vopred
  await expect(p.getByRole('radio', { checked: true })).toHaveCount(0)
  await volba(p, 'Zapnúť konfigurátory')
  await expect(p.getByRole('checkbox', { checked: true })).toHaveCount(0)
  await p.getByRole('checkbox', { name: '05 Podlaha' }).check()
  await p.getByRole('checkbox', { name: '07 Okná' }).check()
  await p.getByRole('button', { name: 'Pridať krok' }).click()
  await expect(panelKroku(page)).toHaveCount(0)
  await expect(krokySkriptu(page)).toHaveText([re('Zapnúť konfigurátory: Podlaha a Okná')])
  await page.getByRole('button', { name: 'Založiť skript' }).click()
  await expect(page).toHaveURL(/\/sprava\/agent\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { level: 1, name: nazov })).toBeVisible()
  await expect(page.locator('[data-rz="editor-skriptu"]').getByRole('status').first()).toContainText(`Skript „${nazov}“ je založený.`)
}

/** Krok „Pridať položky z cenníka“ – Kovovýroba, Zábradlie s pevným množstvom 2. */
async function pridajKrokPoloziek(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Pridať krok' }).click()
  const p = panelKroku(page)
  await volba(p, 'Pridať položky z cenníka')
  await p.getByLabel('Konfigurátor', { exact: true }).selectOption(KONFIGURATOR.kod)
  await p.getByRole('searchbox').fill('Zábradlie')
  await p.getByRole('button', { name: `+ Pridať ${POLOZKY.zabradlie}` }).click()
  const riadok = p.locator('[data-polozka-kroku]').filter({ hasText: POLOZKY.zabradlie })
  await riadok.getByLabel('Množstvo').selectOption('pevne')
  await riadok.getByLabel('Pevné množstvo').fill('2')
  await p.getByRole('button', { name: 'Pridať krok' }).click()
  await expect(panelKroku(page)).toHaveCount(0)
}

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))
  test.beforeAll(async () => {
    await pripravZvyklosti()
  })
  test.afterAll(async () => {
    await upracZvyklosti()
  })

  test('Skripty: nový skript, kroky ako vety, posun / odstránenie s Vrátiť, úprava kroku, frázy, prepínač, kópia, zmazanie, História', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desk-1440', 'funkčný tok pri 1 440 px')
    const chyby = sledujChyby(page)
    await otvorStranku(page, '/sprava/agent')
    await expect(page.getByRole('heading', { level: 1, name: 'Agent' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Skripty' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('tab', { name: /Zvyklosti/ })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'AI a kredit' })).toBeVisible()

    await zalozSkript(page, SKRIPT)
    await pockajNaHydrataciu(page)
    await pridajKrokPoloziek(page)
    await expect(krokySkriptu(page)).toHaveText([re('Zapnúť konfigurátory: Podlaha a Okná'), re('Pridať 1 položku do konfigurátora Kovovýroba')])
    await expect(stav(page)).toContainText('je pridaný')
    // rozbalenie položiek kroku: názov a množstvo slovami
    await kroky(page).getByRole('button', { name: 'Položky (1)' }).click()
    await expect(kroky(page)).toContainText(`${POLOZKY.zabradlie} – vždy 2 ks`)

    // posun kroku platí hneď, Vrátiť ho vráti
    await page.getByRole('button', { name: 'Posunúť krok 2 vyššie' }).click()
    await expect(krokySkriptu(page).first()).toContainText('Pridať 1 položku')
    await page.getByRole('button', { name: 'Vrátiť', exact: true }).click()
    await expect(krokySkriptu(page).first()).toContainText('Zapnúť konfigurátory')
    await expect(stav(page)).toContainText('Vrátené.')

    // úprava kroku v paneli: Okná von
    await page.getByRole('button', { name: /^Upraviť krok 1:/ }).click()
    await expect(panelKroku(page).getByRole('checkbox', { name: '07 Okná' })).toBeChecked()
    await panelKroku(page).getByRole('checkbox', { name: '07 Okná' }).uncheck()
    await panelKroku(page).getByRole('button', { name: 'Uložiť krok' }).click()
    await expect(krokySkriptu(page).first()).toContainText('Zapnúť konfigurátor: Podlaha')

    // odstránenie kroku bez potvrdenia, s Vrátiť
    await page.getByRole('button', { name: /^Odstrániť krok 2:/ }).click()
    await expect(krokySkriptu(page)).toHaveCount(1)
    await page.getByRole('button', { name: 'Vrátiť', exact: true }).click()
    await expect(krokySkriptu(page)).toHaveCount(2)

    // spúšťacie frázy
    await page.getByLabel('Nová fráza').fill('kúpeľňa test')
    await page.getByRole('button', { name: 'Pridať', exact: true }).click()
    const frazy = page.getByRole('list', { name: 'Frázy' })
    await expect(frazy).toContainText('kúpeľňa test')
    await page.getByRole('button', { name: 'Odobrať frázu kúpeľňa test' }).click()
    await expect(page.getByRole('list', { name: 'Frázy' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Vrátiť', exact: true }).click()
    await expect(frazy).toContainText('kúpeľňa test')

    // prepínač Aktívny platí hneď
    const aktivny = page.getByRole('switch', { name: 'Aktívny' })
    await expect(aktivny).toHaveAttribute('aria-checked', 'true')
    await aktivny.click()
    await expect(aktivny).toHaveAttribute('aria-checked', 'false')
    await expect(stav(page)).toContainText('Skript je vypnutý')
    await aktivny.click()
    await expect(aktivny).toHaveAttribute('aria-checked', 'true')

    // popis formulárom
    const formular = page.getByRole('form', { name: 'Názov a popis skriptu' })
    await formular.getByLabel('Krátky popis (nepovinný)').fill('Podlaha a zábradlie do každej kúpeľne.')
    await formular.getByRole('button', { name: 'Uložiť' }).click()
    await expect(formular.getByRole('status')).toContainText('Názov a popis sú uložené.')

    // kópia a jej zmazanie (jedno potvrdenie)
    await page.getByRole('button', { name: 'Vytvoriť kópiu' }).click()
    await expect(page.getByRole('heading', { level: 1, name: `${SKRIPT} (kópia)` })).toBeVisible()
    await pockajNaHydrataciu(page)
    await expect(krokySkriptu(page)).toHaveCount(2)
    await page.getByRole('button', { name: 'Zmazať skript' }).click()
    const potvrdenie = page.getByRole('alertdialog')
    await expect(potvrdenie).toContainText(`Zmazať skript „${SKRIPT} (kópia)“ natrvalo?`)
    await potvrdenie.getByRole('button', { name: 'Zmazať natrvalo' }).click()
    await expect(page).toHaveURL(/\/sprava\/agent$/)
    await expect(tabpanel(page)).toContainText(`Skript „${SKRIPT} (kópia)“ je zmazaný.`)

    // zoznam: riadok skriptu s počtom krokov, použitím a prepínačom s Vrátiť
    const riadok = page.locator('tr[data-skript]').filter({ hasText: SKRIPT })
    await expect(riadok).toHaveCount(1)
    await expect(riadok).toContainText('2 kroky')
    await expect(riadok).toContainText('zatiaľ nepoužitý')
    const prepinac = riadok.getByRole('switch', { name: `Aktívny – ${SKRIPT}` })
    await prepinac.click()
    await expect(prepinac).toHaveAttribute('aria-checked', 'false')
    await expect(tabpanel(page)).toContainText(`Skript „${SKRIPT}“ je vypnutý`)
    await tabpanel(page).getByRole('button', { name: 'Vrátiť', exact: true }).click()
    await expect(prepinac).toHaveAttribute('aria-checked', 'true')
    // riadok otvorí detail
    await riadok.getByRole('link', { name: SKRIPT }).click()
    await expect(page.getByRole('heading', { level: 1, name: SKRIPT })).toBeVisible()

    // História zmien: skripty agenta ľudsky
    await otvorStranku(page, '/sprava/historia?druh=agent')
    const historia = page.locator('main')
    for (const t of ['Nový skript', 'Upravený skript', 'Kópia skriptu', 'Zmazaný skript']) await expect(historia.getByText(t, { exact: true }).first()).toBeVisible()
    await expect(historia).toContainText(SKRIPT)
    expect(chyby).toEqual([])
  })

  test('Zvyklosti: Prepočítať → návrhy s dôkazom; Prijať skript a Vrátiť, Upraviť a prijať, zvyčajne aj, Zamietnuť, prirážka', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desk-1440', 'funkčný tok pri 1 440 px')
    const chyby = sledujChyby(page)
    await otvorStranku(page, '/sprava/agent?zalozka=zvyklosti')
    await expect(page.getByRole('tab', { name: /Zvyklosti/ })).toHaveAttribute('aria-selected', 'true')
    await pockajNaHydrataciu(page)
    await page.getByRole('button', { name: 'Prepočítať' }).click()
    await expect(tabpanel(page)).toContainText(/Prepočítané – /)
    await expect(page.locator('[data-rz="cas-prepoctu"]')).toContainText('Naposledy prepočítané')

    const skript = navrh(page, `Nový skript: Zvyčajné položky – ${KONFIGURATOR.nazov}`)
    await expect(skript).toHaveCount(1)
    await expect(skript.locator('[data-rz="dokaz"]')).toHaveText('Dôkaz: v 6 zo 6 ponúk')
    await skript.getByRole('button', { name: 'Z ktorých ponúk (6)' }).click()
    for (let i = 1; i <= 6; i++) await expect(skript.getByRole('link', { name: new RegExp(`${PREDPONA_ZAKAZKY} ${i}$`) })).toBeVisible()
    await skript.getByRole('button', { name: 'Čo skript spraví' }).click()
    await expect(skript).toContainText(`Zapnúť konfigurátor: ${KONFIGURATOR.nazov}`)
    await expect(skript).toContainText(`Pridať 2 položky do konfigurátora ${KONFIGURATOR.nazov}`)
    await expect(skript).toContainText(`${POLOZKY.zabradlie} – vždy 1 ks`)

    // Prijať → v Skriptoch; Vrátiť → návrh znova čaká
    await skript.getByRole('button', { name: /^Prijať:/ }).click()
    await expect(tabpanel(page)).toContainText(`Skript „Zvyčajné položky – ${KONFIGURATOR.nazov}“ je v Skriptoch.`)
    await expect(navrh(page, `Nový skript: Zvyčajné položky – ${KONFIGURATOR.nazov}`)).toHaveCount(0)
    await tabpanel(page).getByRole('button', { name: 'Vrátiť', exact: true }).click()
    await expect(tabpanel(page)).toContainText('Vrátené – návrh znova čaká na rozhodnutie.')
    await expect(navrh(page, `Nový skript: Zvyčajné položky – ${KONFIGURATOR.nazov}`)).toHaveCount(1)

    // Upraviť a prijať: editor s predvyplnenými krokmi → iný názov → Uložiť a prijať
    await navrh(page, `Nový skript: Zvyčajné položky – ${KONFIGURATOR.nazov}`).getByRole('link', { name: 'Upraviť a prijať' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Upraviť a prijať návrh' })).toBeVisible()
    await pockajNaHydrataciu(page)
    await expect(krokySkriptu(page)).toHaveText([re(`Zapnúť konfigurátor: ${KONFIGURATOR.nazov}`), re(`Pridať 2 položky do konfigurátora ${KONFIGURATOR.nazov}`)])
    await page.getByLabel('Názov skriptu').fill(`${PREDPONA_SKRIPTU} zo zvyklostí`)
    await page.getByRole('button', { name: 'Uložiť a prijať' }).click()
    await expect(page).toHaveURL(/\/sprava\/agent\?zalozka=zvyklosti$/)
    await expect(tabpanel(page)).toContainText(`Návrh je prijatý – skript „${PREDPONA_SKRIPTU} zo zvyklostí“ je v Skriptoch.`)
    await expect(navrh(page, 'Nový skript: Zvyčajné položky')).toHaveCount(0)

    // zvyčajne aj → pravidlo s prepínačom
    const zvycajne = navrh(page, `K „${POLOZKY.nater}“ zvyčajne aj „${POLOZKY.doprava}“`)
    // dôkaz iba z ponúk s položkou A, konfigurátor skloňovaný (k23 b-C9)
    await expect(zvycajne.locator('[data-rz="dokaz"]')).toHaveText(`Dôkaz: v 3 z 3 ponúk s položkou „${POLOZKY.nater}“`)
    await zvycajne.getByRole('button', { name: /^Prijať:/ }).click()
    await expect(tabpanel(page)).toContainText(`Pravidlo je prijaté – v konfigurátore ${KONFIGURATOR.nazov} ho agent v Skladaní ukáže v Súvislostiach.`)
    const pravidlo = page.getByRole('table', { name: 'Pravidlá zvyčajne aj' }).getByRole('row').filter({ hasText: `K „${POLOZKY.nater}“ zvyčajne aj „${POLOZKY.doprava}“` })
    const prepinac = pravidlo.getByRole('switch')
    await expect(prepinac).toHaveAttribute('aria-checked', 'true')
    await prepinac.click()
    await expect(prepinac).toHaveAttribute('aria-checked', 'false')
    await expect(tabpanel(page)).toContainText('Pravidlo je vypnuté')

    // Zamietnuť → po Prepočítať sa nevráti
    const opacne = `K „${POLOZKY.doprava}“ zvyčajne aj „${POLOZKY.nater}“`
    await navrh(page, opacne).getByRole('button', { name: /^Zamietnuť:/ }).click()
    await expect(tabpanel(page)).toContainText('Návrh je zamietnutý – agent ho už neponúkne.')
    await expect(navrh(page, opacne)).toHaveCount(0)
    await page.getByRole('button', { name: 'Prepočítať' }).click()
    await expect(tabpanel(page)).toContainText(/Prepočítané – /)
    await expect(navrh(page, opacne)).toHaveCount(0)
    await expect(navrh(page, `K „${POLOZKY.nater}“ zvyčajne aj „${POLOZKY.doprava}“`)).toHaveCount(0)

    // prirážka → predvolená v Správe → Konfigurátory
    const prirazka = navrh(page, `Predvolená prirážka ${KONFIGURATOR.nazov}: 30 %`)
    await expect(prirazka.locator('[data-rz="dokaz"]')).toHaveText('Dôkaz: v 4 zo 6 ponúk')
    await prirazka.getByRole('button', { name: /^Prijať:/ }).click()
    await expect(tabpanel(page)).toContainText(`Predvolená prirážka ${KONFIGURATOR.nazov} je 30 %.`)
    expect(Number(await predvolenaPrirazka())).toBe(0.3)
    await otvorStranku(page, `/sprava/konfiguratory/${KONFIGURATOR.kod}?zalozka=prirazka`)
    await expect(page.getByLabel('Predvolená prirážka')).toHaveValue('30')

    // skripty: nový skript zo zvyklostí so štítkom
    await otvorStranku(page, '/sprava/agent')
    await expect(page.locator('tr[data-skript]').filter({ hasText: `${PREDPONA_SKRIPTU} zo zvyklostí` })).toContainText('zo zvyklostí')
    expect(chyby).toEqual([])
  })

  test('AI a kredit: úlohy mesiaca, vypínač a spotreba; stará adresa /sprava/ai presmeruje', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desk-1440', 'funkčný tok pri 1 440 px')
    await otvorStranku(page, '/sprava/ai')
    await expect(page).toHaveURL(/\/sprava\/agent\?zalozka=ai$/)
    await expect(page.getByRole('tab', { name: 'AI a kredit' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('[data-rz="statistika-agenta"]')).toContainText(/Tento mesiac/)
    for (const nadpis of ['AI', 'Pripojenie', 'Spotreba']) await expect(page.getByRole('heading', { level: 2, name: nadpis, exact: true })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: 'Zapnúť AI v celej aplikácii' })).toBeVisible()
    // menu Správy: „Agent“ (nie „AI“)
    const nav = hlavnaNavigacia(await otvorPanel(page))
    await expect(nav.getByRole('link', { name: 'Agent', exact: true })).toHaveAttribute('aria-current', 'page')
    await expect(nav.getByRole('link', { name: 'AI', exact: true })).toHaveCount(0)
  })

  test('mobil a šírky: Skripty, detail, panel kroku a Zvyklosti bez vodorovného pretečenia', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobil-390' && testInfo.project.name !== 'desk-1440', 'šírky 1 440 a 390')
    const chyby = sledujChyby(page)
    const nazov = `${PREDPONA_SKRIPTU} ${testInfo.project.name}`
    await zalozSkript(page, nazov)
    await overBezPretecenia(page)
    await pockajNaHydrataciu(page)
    await page.getByRole('button', { name: 'Pridať krok' }).click()
    await volba(panelKroku(page), 'Texty ponuky')
    await panelKroku(page).getByLabel('Konfigurátor', { exact: true }).selectOption('okna')
    await panelKroku(page).getByRole('checkbox', { name: 'Splátky' }).check()
    await panelKroku(page).getByRole('button', { name: 'Pridať splátku' }).click()
    await overBezPretecenia(page)
    await panelKroku(page).getByRole('button', { name: 'Pridať krok' }).click()
    // splátka 100 % bez textu je platná
    await expect(krokySkriptu(page)).toHaveCount(2)
    await expect(krokySkriptu(page).nth(1)).toContainText('Texty Okná: splátky')
    await expect(krokySkriptu(page).nth(1)).toContainText('Splátky: 100 %')
    await overBezPretecenia(page)
    await otvorStranku(page, '/sprava/agent')
    await expect(page.locator('tr[data-skript]').filter({ hasText: nazov })).toBeVisible()
    await overBezPretecenia(page)
    await otvorStranku(page, '/sprava/agent?zalozka=zvyklosti')
    await pockajNaHydrataciu(page)
    await page.getByRole('button', { name: 'Prepočítať' }).click()
    await expect(tabpanel(page)).toContainText(/Prepočítané – /)
    await overBezPretecenia(page)
    if (jeMobil(page)) await zavriZasuvkuAkTreba(page)
    expect(chyby).toEqual([])
  })
})

for (const [nazov, rola] of [
  ['Rozpočtár', 'rozpoctar'],
  ['Len na čítanie', 'citatel'],
] as const) {
  test.describe(nazov, () => {
    test.use(prihlasenyAko(rola))

    test('Agenta v Správe nevidí – Nemáte oprávnenie, v menu nie je', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desk-1440', 'oprávnenie nezávisí od šírky okna')
      for (const adresa of ['/sprava/agent', '/sprava/agent?zalozka=zvyklosti', '/sprava/agent/novy', '/sprava/ai']) {
        await otvorStranku(page, adresa)
        await expect(page.locator('[data-rz="bez-opravnenia"]')).toContainText('Nemáte oprávnenie')
        await expect(page.locator('[data-rz="sprava-agenta"], [data-rz="editor-skriptu"]')).toHaveCount(0)
      }
      const menu: Locator = hlavnaNavigacia(await otvorPanel(page))
      await expect(menu.getByRole('link', { name: 'Agent', exact: true })).toHaveCount(0)
    })
  })
}
