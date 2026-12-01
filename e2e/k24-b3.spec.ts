import type { Locator, Page } from '@playwright/test'
import { and, asc, eq, isNotNull } from 'drizzle-orm'
import { katalogPolozka } from '../lib/db/schema/index.ts'
import { polozkyDefinicieDb } from '../lib/data/sprava/definicie.ts'
import { prirazkyModulov } from '../lib/data/sprava/spolocne.ts'
import { eur, mjL } from '../lib/kalkulacia/format.ts'
import type { Dlazdica } from '../lib/kalkulacia/konfigurator/typy.ts'
import { otvorStranku } from './priprava/hydratacia'
import { otvorZakazku, prihlasenyAko } from './priprava/k4'
import { overBezPretecenia, panelSpravy, sDatabazou, sledujChyby } from './priprava/k4-sprava'
import { nastavVolbyModulu, upracK7, zalozZakazkuSMiestnostami } from './priprava/k7'
import { hlavickaDlazdice, otazkaKroku, otvorDynamicky, otvorRozpocet } from './priprava/k7-skladanie'
import { aktivnaDefinicia, obnovDefiniciu, zalohaDefinicie, type ZalohaDefinicie } from './priprava/k7-sprava'
import { expect, test } from './priprava/test'

/**
 * Editor konfigurátora – kolo k24, balík B3 (docs/KOLO-K24.md R7, R8):
 * - **b-C1, b-A2** nový krok, dlaždica a riadok bez predvoleného názvu (povinné, veta pri poli), „+ Pridať súčasť“
 *   bez názvu nepridá nič, názov riadku v rozpočte ide za názvom súčasti – uložená šablóna a Rozpočet naživo novej
 *   zákazky;
 * - **b-B3, b-B6** oznam po uložení menuje rozpracovanú zákazku, ktorá si nechá starú podobu, aj pri ďalšej úprave;
 * - **b-A1** návrh z iného konfigurátora bez predvoľby, veta ide za výberom, kým ju Admin neprepíše;
 * - **b-B2** miesto prvého kusu „Miestnosť so značkou“ bez predvolenej značky, značky ľudsky;
 * - **b-B1** výber položky iného konfigurátora: jeho meno a cena „tu“.
 * Toky editora pri 1 440, obrazovka nového kroku a dlaždice pri každej šírke. Definície sa po teste vrátia.
 */

const PREDPONA = 'E2E K24 B3'
const KOD_01 = 'stavba-praca'
const KOD_09 = 'baterie-sanita-obklad-dlazba-radiatory'
const adresa = (kod: string) => `/sprava/konfiguratory/${kod}?zalozka=dlazdice`
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok editora nezávisí od šírky okna')
const nb = (t: string | null) => (t ?? '').replace(/[  ]/g, ' ')

async function otvorDlazdicu(page: Page, nazov: string): Promise<Locator> {
  await page.locator(`button[data-dlazdica="${nazov}"]`).first().click()
  const panel = panelSpravy(page, nazov)
  await expect(panel).toBeVisible()
  return panel
}

test.describe('Admin – editor konfigurátora (k24 B3)', () => {
  test.use(prihlasenyAko('admin'))
  let zalohy: ZalohaDefinicie[] = []

  test.beforeEach(async () => {
    zalohy = [await zalohaDefinicie(KOD_01), await zalohaDefinicie(KOD_09)]
  })
  test.afterEach(async () => {
    await upracK7(PREDPONA)
    for (const z of zalohy) await obnovDefiniciu(z)
  })

  test('obrazovka: nový krok a nová dlaždica bez predvoleného názvu, chyba pri poli, bez pretečenia', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorStranku(page, adresa(KOD_01))
    await page.locator('[data-rz="novy-krok"]').click()
    const krok = panelSpravy(page, 'Nový krok')
    await expect(krok).toBeVisible()
    await expect(krok.getByLabel('Názov v páse krokov')).toHaveValue('')
    await expect(krok.getByLabel('Názov v páse krokov')).toHaveAttribute('aria-invalid', 'true')
    await expect(krok.getByLabel('Otázka (nadpis kroku)')).toHaveValue('')
    await expect(krok.getByText('Napíšte názov kroku – rozpočtár ho uvidí v páse krokov a otázka sa z neho zloží.').first()).toBeVisible()
    await expect(krok.getByRole('button', { name: 'Pridať krok' })).toHaveAttribute('aria-disabled', 'true')
    await overBezPretecenia(page)
    // panel s rozpísaným krokom by sa pri zatvorení pýtal – stránka znova
    await otvorStranku(page, adresa(KOD_01))
    await page.locator('[data-rz="nova-dlazdica"]').first().click()
    const dl = panelSpravy(page, 'Nová dlaždica')
    await expect(dl).toBeVisible()
    await expect(dl.getByLabel('Názov', { exact: true })).toHaveValue('')
    await expect(dl.getByLabel('Názov', { exact: true })).toHaveAttribute('aria-invalid', 'true')
    await expect(dl).toContainText('Riadok v rozpočte: —')
    await expect(dl).not.toContainText('Nová práca')
    await overBezPretecenia(page)
    expect(chyby).toEqual([])
  })

  test('b-C1, b-A2, b-B3 – krok, dlaždica a riadok od nuly; zákazka na starej podobe; Rozpočet naživo s názvami', async ({ page }) => {
    iba1440()
    test.setTimeout(180_000)
    const chyby = sledujChyby(page)
    const stara = `${PREDPONA} R – rozpracovaná`
    const r = await zalozZakazkuSMiestnostami(stara)
    await nastavVolbyModulu(r, KOD_01, 'kompletna')
    const krokNazov = `${PREDPONA} Bidet`
    const dlNazov = `${PREDPONA} Montáž bidetu`
    const pred = await aktivnaDefinicia(KOD_01)

    await otvorStranku(page, adresa(KOD_01))
    await page.locator('[data-rz="novy-krok"]').click()
    const krok = panelSpravy(page, 'Nový krok')
    await krok.getByLabel('Názov v páse krokov').fill(krokNazov)
    await expect(krok.getByLabel('Otázka (nadpis kroku)')).toHaveValue(`${krokNazov}?`)
    await expect(krok.getByLabel('Názov v páse krokov')).not.toHaveAttribute('aria-invalid', 'true')
    const sekcia = krok.getByLabel('Sekcia v rozpočte')
    const sekcie = (await sekcia.locator('option').allTextContents()).filter((x) => x !== '— vyberte sekciu —')
    await sekcia.selectOption(sekcie[0]!)
    await krok.getByRole('button', { name: 'Pridať krok' }).click()
    await expect(panelSpravy(page, 'Nový krok')).toHaveCount(0)
    // b-B3: rozpracovaná zákazka s obsahom si nechá starú podobu, prázdne dostanú novú – v paneli aj na stránke
    const ulozeny = panelSpravy(page, krokNazov)
    const vPaneli = ulozeny.getByText(/^Krok je uložený\. Starú podobu si nechá/)
    await expect(vPaneli).toContainText(stara)
    await expect(vPaneli).toContainText('v konfigurátore už niečo')
    await expect(vPaneli).toContainText('Zákazky s prázdnym konfigurátorom dostanú novú podobu.')
    await ulozeny.getByRole('button', { name: 'Zavrieť' }).click()
    await expect(panelSpravy(page, krokNazov)).toHaveCount(0)
    const oznam = page.getByText(`Krok „${krokNazov}“ je uložený.`)
    await expect(oznam).toBeVisible()
    await expect(oznam).toContainText(stara)

    // nová dlaždica v novom kroku: názov povinný, názov riadku ide zaň
    await page.getByRole('button', { name: `Nová dlaždica v kroku ${krokNazov}` }).click()
    const panel = panelSpravy(page, 'Nová dlaždica')
    await expect(panel).toContainText('Riadok v rozpočte: —')
    await expect(panel.locator('[data-rz="chyby-definicie"]')).toContainText('Napíšte názov dlaždice')
    await panel.getByLabel('Názov', { exact: true }).fill(dlNazov)
    await expect(panel).toContainText(`Riadok v rozpočte: ${dlNazov}`)
    await expect(panel.locator('[data-rz="chyby-definicie"]')).toHaveCount(0)

    // súčasť bez názvu sa nepridá; s názvom áno a jej názov riadku ide za názvom
    await panel.getByRole('tab', { name: 'Súčasti' }).click()
    await panel.locator('[data-rz="pridat-sucast"]').click()
    await expect(panel.getByText('Napíšte názov – bez neho sa riadok nepridá.')).toBeVisible()
    await expect(panel.locator('[data-sucast]')).toHaveCount(0)
    await panel.getByLabel('Nová súčasť').fill('Montáž')
    await panel.locator('[data-rz="pridat-sucast"]').click()
    const sucast = panel.locator('[data-sucast="Montáž"]')
    await expect(sucast).toBeVisible()
    await sucast.locator('[data-rz="nazov-sucasti"]').fill('Montáž bidetu závesného')
    const s2 = panel.locator('[data-sucast="Montáž bidetu závesného"]')
    await expect(s2).toContainText('V ponuke bude riadok „Montáž bidetu závesného')
    await expect(s2).toContainText('ide za týmto názvom')
    await expect(s2).not.toContainText('V ponuke je názov položky cenníka')
    // prázdny názov súčasti je označený pri poli
    await s2.locator('[data-rz="nazov-sucasti"]').fill('')
    await expect(panel.getByText('Napíšte názov riadku – rozpočtár ho uvidí pri prepínači v zákazke.').first()).toBeVisible()
    await panel.locator('[data-rz="nazov-sucasti"]').fill('Montáž bidetu závesného')
    await overBezPretecenia(page)
    await panel.getByRole('button', { name: 'Pridať dlaždicu' }).click()
    await expect(panelSpravy(page, 'Nová dlaždica')).toHaveCount(0)
    // b-B6: aj ďalšia úprava (nepoužitej revízie) povie, kto si nechá starú podobu
    const dlUlozena = panelSpravy(page, dlNazov)
    await expect(dlUlozena.getByText(/^Dlaždica je uložená\. Starú podobu si nechá/)).toContainText(stara)
    await dlUlozena.getByRole('button', { name: 'Zavrieť' }).click()
    await expect(page.getByText(`Dlaždica „${dlNazov}“ je uložená.`)).toContainText(stara)

    // uložené: krok s otázkou z názvu, dlaždica a súčasť s názvom riadku za názvom; staré kroky bez zmeny
    const po = await aktivnaDefinicia(KOD_01)
    const k = po.definicia.kroky.at(-1)!
    expect(k).toMatchObject({ nazov: krokNazov, otazka: `${krokNazov}?`, sekcia: sekcie[0] })
    const d = k.dlazdice[0]!
    expect(d.nazovRiadku).toEqual([dlNazov])
    expect(d.sucasti.map((s) => [s.nazov, s.nazovRiadku])).toEqual([['Montáž bidetu závesného', ['Montáž bidetu závesného', { miestnosti: true }]]])
    expect(po.definicia.kroky.slice(0, -1)).toEqual(pred.definicia.kroky)

    // nová zákazka: krok s otázkou, Rozpočet naživo s názvom dlaždice a riadku (nie „Riadok“, „Nová práca“)
    const n = await zalozZakazkuSMiestnostami(`${PREDPONA} N – nová`)
    await otvorZakazku(page, n)
    await otvorDynamicky(page, po.definicia.kroky.length)
    await expect(otazkaKroku(page)).toHaveText(`${krokNazov}?`)
    await hlavickaDlazdice(page, d.id).click()
    const rozpocet = await otvorRozpocet(page)
    await expect(rozpocet).toContainText(dlNazov)
    await expect(rozpocet).toContainText('Montáž bidetu závesného')
    await expect(rozpocet).not.toContainText('Nová práca')
    await expect(rozpocet).not.toContainText(/\bRiadok –/)
    expect(chyby).toEqual([])
  })

  test('b-A1, b-B2 – návrh z iného konfigurátora a značka prvého kusu bez predvoľby, veta za výberom', async ({ page }) => {
    iba1440()
    test.setTimeout(120_000)
    const chyby = sledujChyby(page)
    const def = (await aktivnaDefinicia(KOD_09)).definicia
    const vec = def.kroky.flatMap((k) => k.dlazdice).find((x: Dlazdica) => x.mnozstvo.druh === 'kusyVMiestnostiach' && !x.prepojenie)!
    await otvorStranku(page, adresa(KOD_09))
    const panel = await otvorDlazdicu(page, vec.nazov)

    // b-B2: ďalšie miesto „Miestnosť so značkou“ bez značky, ľudské názvy značiek
    const kam = panel.locator('[data-rz="kam-ide-prvy-kus"]')
    await kam.locator('[data-rz="pridat-miesto"]').click()
    const znacka = kam.locator('[data-rz="znacka-miesta"]').last()
    await expect(znacka).toHaveValue('')
    await expect(znacka).toHaveAttribute('aria-invalid', 'true')
    await expect(kam.getByText('Vyberte značku miestnosti, kam ide prvý kus – bez nej sa dlaždica neuloží.').first()).toBeVisible()
    await expect(panel.getByRole('button', { name: 'Uložiť dlaždicu' })).toHaveAttribute('aria-disabled', 'true')
    const moznosti = (await znacka.locator('option').allTextContents()).filter((x) => x !== '— vyberte —')
    expect(moznosti.length).toBeGreaterThan(0)
    for (const m of moznosti) expect(m).not.toMatch(/^[a-z0-9-]+ · /)
    await znacka.selectOption({ label: moznosti[0]! })
    await expect(znacka).not.toHaveAttribute('aria-invalid', 'true')

    // b-A1: konfigurátor a vec bez predvoľby
    await panel.getByRole('tab', { name: 'Návrhy' }).click()
    await panel.locator('[data-rz="prepojenie-zaskrtnutie"] input').check()
    const konf = panel.locator('[data-rz="prepojenie-konfigurator"]')
    await expect(konf).toHaveValue('')
    await expect(konf).toHaveAttribute('aria-invalid', 'true')
    await expect(panel.locator('[data-rz="prepojenie-dlazdica"]')).toHaveCount(0)
    await expect(panel.locator('[data-rz="veta-prepojenia"]')).toHaveCount(0)
    const konfigy = (await konf.locator('option').allTextContents()).filter((x) => x !== '— vyberte konfigurátor —')
    await konf.selectOption({ label: konfigy[0]! })
    const tam = panel.locator('[data-rz="prepojenie-dlazdica"]')
    await expect(tam).toHaveValue('')
    await expect(tam).toHaveAttribute('aria-invalid', 'true')
    const veci = (await tam.locator('option').allTextContents()).filter((x) => x !== '— vyberte vec —')
    await tam.selectOption({ label: veci[0]! })
    const veta = panel.locator('[data-rz="veta-prepojenia"]')
    await expect(veta).toHaveValue(`V konfigurátore ${konfigy[0]} je ${veci[0]!.toLowerCase()}`)
    if (veci.length > 1) {
      await tam.selectOption({ label: veci[1]! })
      await expect(veta).toHaveValue(`V konfigurátore ${konfigy[0]} je ${veci[1]!.toLowerCase()}`)
    }
    if (konfigy.length > 1) {
      await konf.selectOption({ label: konfigy[1]! })
      await expect(panel.locator('[data-rz="veta-prepojenia"]')).toHaveCount(0)
      const ine = (await tam.locator('option').allTextContents()).filter((x) => x !== '— vyberte vec —')
      await tam.selectOption({ label: ine[0]! })
      await expect(veta).toHaveValue(`V konfigurátore ${konfigy[1]} je ${ine[0]!.toLowerCase()}`)
    }
    // vetu, ktorú Admin prepísal, výber veci nezmení
    await veta.fill('Vlastná veta K24')
    const teraz = (await tam.locator('option').allTextContents()).filter((x) => x !== '— vyberte vec —')
    if (teraz.length > 1) await tam.selectOption({ label: teraz[teraz.length - 1]! })
    await expect(veta).toHaveValue('Vlastná veta K24')
    await expect(panel.locator('[data-rz="chyby-definicie"]')).toHaveCount(0)
    await overBezPretecenia(page)
    expect(chyby).toEqual([])
  })

  test('b-B1 – výber položky iného konfigurátora: jeho meno a cena tak, ako ju ráta tento', async ({ page }) => {
    iba1440()
    test.setTimeout(120_000)
    const chyby = sledujChyby(page)
    const def = (await aktivnaDefinicia(KOD_09)).definicia
    const vec = def.kroky.flatMap((k) => k.dlazdice).find((x: Dlazdica) => x.bezHlavnehoRiadku === true)!
    // položka 03 s cenou a jej predaj pri prirážke a predaji z cenníka 09 (to isté, čo dá editor po výbere)
    const { polozka, tu } = await sDatabazou(async (db) => {
      const [p] = await db
        .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, mj: katalogPolozka.mj })
        .from(katalogPolozka)
        .where(and(eq(katalogPolozka.modulKod, 'zdravotechnika'), eq(katalogPolozka.aktivna, true), isNotNull(katalogPolozka.sekcia)))
        .orderBy(asc(katalogPolozka.nazov))
        .limit(1)
      const pr = await prirazkyModulov(db)
      const x = await polozkyDefinicieDb(db, [p!.id], pr.moduly.get(KOD_09) ?? pr.globalna, def.predajZCennika === true)
      return { polozka: p!, tu: x.polozky[p!.id]?.predajMj ?? null }
    })
    await otvorStranku(page, adresa(KOD_09))
    const panel = await otvorDlazdicu(page, vec.nazov)
    await panel.getByRole('tab', { name: 'Z čoho sa skladá' }).click()
    await panel.getByLabel('Nový riadok').fill(`${PREDPONA} riadok`)
    await panel.locator('[data-rz="pridat-sucast"]').click()
    const riadok = panel.locator(`[data-sucast="${PREDPONA} riadok"]`)
    await riadok.getByLabel('Cena', { exact: true }).selectOption('katalog')
    await riadok.getByRole('button', { name: 'Vybrať' }).first().click()
    await riadok.getByRole('searchbox').fill(polozka.nazov)
    const vysledok = riadok.locator('li', { has: page.getByRole('button', { name: `Vybrať ${polozka.nazov}` }) }).first()
    await expect(vysledok.locator('[data-rz="popis-vysledku"]')).toContainText('03 Zdravotechnika')
    await expect.poll(async () => nb(await vysledok.locator('[data-rz="popis-vysledku"]').textContent())).toContain(tu === null ? 'tu bez ceny' : `tu ${nb(eur(tu))} / ${mjL(polozka.mj)}`)
    await overBezPretecenia(page)
    expect(chyby).toEqual([])
  })
})
