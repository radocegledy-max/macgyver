import type { Locator, Page } from '@playwright/test'
import { otvorStranku } from './priprava/hydratacia'
import { prihlasenyAko } from './priprava/k4'
import { overBezPretecenia, panelSpravy, sledujChyby } from './priprava/k4-sprava'
import { nastavVolbyModulu, upracK7 } from './priprava/k7'
import { aktivnaDefinicia, definiciaRevizie, idPolozkyCennika, obnovDefiniciu, rozpocetZakazkyK7, zalohaDefinicie, type ZalohaDefinicie } from './priprava/k7-sprava'
import { dlazdica03, KOD_03, parameter03, sucast03, typRadiatora, vyskytVeci, zakazkaS03 } from './priprava/k14-sprava'
import { expect, test } from './priprava/test'

/**
 * Správa → Konfigurátory → 03 Zdravotechnika → **Dlaždice a voľby** (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §6): veci
 * ľudskou rečou – „Kam ide prvý kus“, riadok montáže s počtom na kus a „Iba pri voľbe“, nová revízia (stará zákazka
 * ostane na svojej, nová ju použije), Rozvody s počtom kusov dlaždíc so značkou, Radiátor s cenou telesa podľa typu
 * a novou voľbou, odporúčanie „Iba keď v inom konfigurátore“, rýchly štart s „Kde“ a náhľadom, neplatná definícia =
 * veta, Rozpočtár a Čitateľ editor nevidia. Definícia 03 sa po každom teste vráti zo zálohy, zákazky „E2E K14 Správa“
 * sa upracú.
 */

const PREDPONA = 'E2E K14 Správa'
const ADRESA = `/sprava/konfiguratory/${KOD_03}?zalozka=dlazdice`
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const nb = (t: string | null) => (t ?? '').replace(/[\u00a0\u202f]/g, ' ')

async function otvorDlazdicu(page: Page, nazov: string): Promise<Locator> {
  await page.getByRole('button', { name: `Upraviť dlaždicu ${nazov}` }).click()
  const panel = panelSpravy(page, nazov)
  await expect(panel).toBeVisible()
  return panel
}

/** Otvorí riadok veci v záložke „Z čoho sa skladá“ a vráti ho. */
async function otvorRiadok(panel: Locator, nazov: string): Promise<Locator> {
  await panel.getByRole('tab', { name: 'Z čoho sa skladá' }).click()
  const r = panel.locator(`[data-sucast="${nazov}"]`)
  await r.getByRole('button', { name: new RegExp(`^${nazov}`) }).click()
  await expect(r.getByLabel('Názov (prepínač v zákazke)')).toBeVisible()
  return r
}

/** Vyberie položku cenníka hľadaním (pole „Vybrať“ / „Zmeniť“ → hľadanie → „Vybrať <názov>“). */
async function vyberPolozku(kde: Locator, hladat: string, nazov: string) {
  await kde.getByRole('button', { name: /^(Vybrať|Zmeniť)$/ }).first().click()
  await kde.getByRole('searchbox').fill(hladat)
  await kde.getByRole('button', { name: `Vybrať ${nazov}` }).first().click()
}

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))
  let zaloha: ZalohaDefinicie

  test.beforeEach(async () => {
    zaloha = await zalohaDefinicie(KOD_03)
  })
  test.afterEach(async () => {
    await upracK7(PREDPONA)
    await obnovDefiniciu(zaloha)
  })

  test('prehľad: 6 krokov, veci „od … € za kus · N riadkov“, rýchle štarty s náhľadom; WC – kam ide prvý kus, bez hlavného riadku', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorStranku(page, ADRESA)
    // 6. krok Podlahové kúrenie z doplnenia k25 (globálna príprava E2E ako ostrá)
    await expect(page.locator('[data-krok-id]')).toHaveCount(6)
    await expect(page.locator('[data-dlazdica="WC závesné"] [data-rz="cena-dlazdice"]')).toHaveText(/^od 141,57\s€ za kus · 5\s+riadkov$/)
    await expect(page.locator('[data-dlazdica="Vaňa"] [data-rz="cena-dlazdice"]')).toContainText('príklad')
    expect(nb(await page.locator('[data-start="Kompletná zdravotechnika bytu"] [data-rz="nahlad-startu"]').textContent())).toMatch(/^44 položiek · 2 628 €$/)
    await expect(page.locator('[data-rz="odporucanie-kroku"]').first()).toContainText('a v konfigurátore Stavba – práca je vybraná')
    await expect(page.locator('[data-rz="prepis-podla-polozky-zaskrtnutie"]')).toBeChecked()
    await expect(page.locator('[data-rz="nazov-inde"]')).toHaveValue('Inde')
    await overBezPretecenia(page)

    const panel = await otvorDlazdicu(page, 'WC závesné')
    await expect(panel.getByLabel('Zdroj množstva')).toHaveValue('kusyVMiestnostiach')
    const kam = panel.locator('[data-rz="kam-ide-prvy-kus"]')
    await expect(kam.locator('[data-rz="miesto-kusu"]')).toHaveCount(2)
    await expect(kam.locator('[data-rz="inak-inde"]')).toHaveText('Inak pôjde pod „Inde“ (bez miestnosti).')
    await expect(kam.locator('[data-rz="nahlad-miesta"]')).toContainText('pôjde prvý kus do: WC')
    await expect(panel.locator('[data-rz="bez-hlavneho-riadku"] input')).toBeChecked()
    // definícia 03 po doplnení k25 má polia k17 (pásma výkonu) – editor ukáže pri veciach aj záložku Návrhy
    await expect(panel.getByRole('tab')).toHaveText(['Základ', 'Parametre', 'Z čoho sa skladá', 'Návrhy'])
    await overBezPretecenia(page)
    const rv = await otvorRiadok(panel, 'Rohový ventil')
    await expect(rv.locator('[data-rz="pocet-na-kus"]')).toHaveValue('1')
    await expect(rv.locator('[data-rz="iba-pri-volbe"]')).toContainText('Vždy')
    await overBezPretecenia(page)
    await expect(panel.locator('[data-rz="chyby-definicie"]')).toHaveCount(0)
    expect(chyby).toEqual([])
  })

  test('WC: kam ide prvý kus, riadok s počtom na kus 2 iba pri voľbe → nová revízia, stará zákazka ostane, nová ju použije', async ({ page }) => {
    iba1440()
    test.setTimeout(120_000)
    const chyby = sledujChyby(page)
    const stara = await zakazkaS03(`${PREDPONA} stará`)
    const revizia1 = (await aktivnaDefinicia(KOD_03)).id

    await otvorStranku(page, ADRESA)
    const panel = await otvorDlazdicu(page, 'WC závesné')
    // kúpeľňa pred WC – náhľad na šablóne sa zmení hneď
    const kam = panel.locator('[data-rz="kam-ide-prvy-kus"]')
    await kam.getByRole('button', { name: 'Posunúť 2. miesto vyššie' }).click()
    await expect(kam.locator('[data-rz="nahlad-miesta"]')).toContainText('pôjde prvý kus do: Kúpeľňa')

    // parameter „Prípojka“ s voľbami Jedna / S bidetom
    await panel.getByRole('tab', { name: 'Parametre' }).click()
    await panel.getByLabel('Druh', { exact: true }).selectOption('info')
    await panel.getByLabel('Názov', { exact: true }).fill('Prípojka')
    await panel.getByRole('button', { name: '+ Pridať parameter' }).click()
    const pripojka = panel.locator('[data-parameter="Prípojka"]')
    await pripojka.getByLabel('1. voľba').fill('Jedna')
    await pripojka.getByLabel('Nová voľba').fill('S bidetom')
    await pripojka.getByRole('button', { name: '+ Pridať voľbu' }).click()
    await expect(pripojka.locator('[data-volba="S bidetom"]')).toBeVisible()

    // nový riadok montáže: Ventil rohový, 2 na kus, iba pri prípojke S bidetom
    await panel.getByRole('tab', { name: 'Z čoho sa skladá' }).click()
    await panel.getByLabel('Nový riadok').fill('Rohový ventil – bidet')
    await panel.getByRole('button', { name: '+ Pridať riadok' }).click()
    const novy = panel.locator('[data-sucast="Rohový ventil – bidet"]')
    await novy.getByLabel('Cena', { exact: true }).selectOption('katalog')
    await vyberPolozku(novy, 'Ventil rohový', 'Ventil rohový')
    await novy.locator('[data-rz="pocet-na-kus"]').fill('2')
    const ibaPri = novy.locator('[data-rz="iba-pri-volbe"]')
    await ibaPri.getByRole('button', { name: 'Keď…' }).click()
    await ibaPri.getByLabel('S bidetom').check()
    await ibaPri.getByLabel('Jedna').uncheck()
    await expect(novy.getByRole('button', { name: /^Rohový ventil – bidet/ })).toContainText('2 na kus · iba keď Prípojka je S bidetom · položka cenníka')
    await expect(panel.locator('[data-rz="chyby-definicie"]')).toHaveCount(0)
    await overBezPretecenia(page)
    await panel.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
    await expect(panel.getByText(/^Dlaždica je uložená\. (Starú podobu si nechá|Zákazky s prázdnym konfigurátorom dostanú novú podobu)/)).toBeVisible()

    // nová revízia so zmenou; stará zákazka a jej revízia bez zmeny
    const aktivna = await aktivnaDefinicia(KOD_03)
    expect(aktivna.revizia).toBe(2)
    expect(aktivna.id).not.toBe(revizia1)
    const wc = dlazdica03(aktivna.definicia, 'wc')!
    expect(wc.mnozstvo).toEqual({ druh: 'kusyVMiestnostiach', predvolene: [{ znacka: 'kupelna' }, { znacka: 'wc' }] })
    const p = parameter03(aktivna.definicia, 'wc', 'Prípojka')!
    const bidet = p.volby.find((v) => v.nazov === 'S bidetom')!
    const ventil = await idPolozkyCennika('Ventil rohový', KOD_03)
    expect(sucast03(aktivna.definicia, 'wc', 'Rohový ventil – bidet')).toMatchObject({ mnozstvo: { druh: 'hlavne', krat: '2' }, podmienka: { parameter: p.id, je: [bidet.id] }, cena: { druh: 'katalog', katalog: ventil } })
    expect(sucast03(await definiciaRevizie(revizia1), 'wc', 'Rohový ventil – bidet')).toBeUndefined()
    expect((await rozpocetZakazkyK7(stara)).moduly.find((m) => m.kod === KOD_03)?.konfig?.definiciaId).toBe(revizia1)
    await expect(page.locator('[data-rz="naposledy-zmenene"]')).toContainText('(podoba 2)')

    // nová zákazka dostane novú podobu: WC s bidetom v kúpeľni (m5) = riadok ventilu 2 ks
    const nova = await zakazkaS03(`${PREDPONA} nová`)
    await nastavVolbyModulu(nova, KOD_03, (konfig, { noveId }) => ({ ...konfig, dlazdice: { wc: { zapnuta: true, vyskyty: [vyskytVeci(noveId(), { m5: 1 }, { [p.id]: bidet.id })] } } }))
    const m = (await rozpocetZakazkyK7(nova)).moduly.find((x) => x.kod === KOD_03)!
    expect(m.konfig?.definiciaId).toBe(aktivna.id)
    const riadok = m.polozky.find((x) => x.konfigKluc?.endsWith(`:${sucast03(aktivna.definicia, 'wc', 'Rohový ventil – bidet')!.id}`))
    expect(riadok).toMatchObject({ katalogPolozkaId: ventil, mnozstvo: '2', predmet: 'Rohový ventil – bidet – Kúpeľňa' })
    expect(chyby).toEqual([])
  })

  test('Rozvody: počet kusov dlaždíc so značkou; Radiátor: nová voľba typu s cenou telesa v riadku Radiátor', async ({ page }) => {
    iba1440()
    test.setTimeout(120_000)
    await otvorStranku(page, ADRESA)
    const rozvody = await otvorDlazdicu(page, 'Nové rozvody vody a kanalizácie')
    await rozvody.getByRole('tab', { name: 'Z čoho sa skladá' }).click()
    await rozvody.getByLabel('Nový riadok').fill('Tlaková skúška')
    await rozvody.getByRole('button', { name: '+ Pridať riadok' }).click()
    const skuska = rozvody.locator('[data-sucast="Tlaková skúška"]')
    await skuska.getByLabel('Množstvo', { exact: true }).selectOption('kusyDlazdic')
    const pravidlo = skuska.locator('[data-rz="pravidlo-kusov-dlazdic"]')
    await expect(pravidlo.getByLabel('Značka dlaždíc, ktoré sa rátajú')).toHaveValue('pripojenie')
    await expect(pravidlo.locator('[data-rz="ratane-dlazdice"]')).toHaveText('Ráta sa každý kus: WC závesné, Umývadlo, Sprchový kút, Vaňa, Práčka, Drez, Umývačka riadu')
    await pravidlo.getByLabel('Pri 1').fill('skúška')
    await pravidlo.getByLabel('Pri 2 – 4').fill('skúšky')
    await pravidlo.getByLabel('Pri 5 a viac').fill('skúšok')
    await expect(skuska.getByRole('button', { name: /^Tlaková skúška/ })).toContainText('počet kusov dlaždíc so značkou pripojenie')
    await rozvody.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
    await expect(rozvody.getByText('Dlaždica je uložená.', { exact: true })).toBeVisible()
    let def = (await aktivnaDefinicia(KOD_03)).definicia
    expect(sucast03(def, 'rozvody', 'Tlaková skúška')).toMatchObject({ mnozstvo: { druh: 'kusyDlazdic', znacka: 'pripojenie', tvary: ['skúška', 'skúšky', 'skúšok'] }, zapnuta: true })
    await rozvody.getByRole('button', { name: 'Zavrieť' }).click()

    // Radiátor → Parametre → typ: cenu voľby nesie riadok Radiátor; nová voľba „Doskový typ 33“ (typ 22 už má doplnenie
    // k25 z globálnej prípravy E2E – voľby 600 × 600 až 2000)
    const radiator = await otvorDlazdicu(page, 'Radiátor')
    await radiator.getByRole('tab', { name: 'Parametre' }).click()
    const typ = radiator.locator('[data-parameter="Radiátor"]')
    await typ.getByRole('button', { name: /^Radiátor/ }).click()
    await expect(typ.locator('[data-volba="Doskový typ 21, 600 × 1600"] [data-rz="cenu-nesie-sucast"]')).toHaveText('Cenu určuje riadok Radiátor: Teleso vykurovacie doskové typ 21 600x1600 (Z čoho sa skladá › Cena).')
    await expect(typ.locator('[data-volba="Dodá klient"] [data-rz="cenu-nesie-sucast"]')).toContainText('pri tejto voľbe sa nepridá')
    await typ.getByLabel('Nová voľba').fill('Doskový typ 33, 600 × 1000')
    await typ.getByRole('button', { name: '+ Pridať voľbu' }).click()
    await expect(typ.locator('[data-volba="Doskový typ 33, 600 × 1000"] [data-rz="cenu-nesie-sucast"]')).toContainText('zatiaľ bez položky')
    // Z čoho sa skladá → Radiátor: položka pri novej voľbe
    const teleso = await otvorRiadok(radiator, 'Radiátor')
    await expect(teleso.locator('[data-rz="cena-podla-volby"]')).toBeVisible()
    const priVolbe = teleso.locator('[data-rz="vyber-polozky"]').filter({ hasText: 'Pri voľbe Doskový typ 33, 600 × 1000' })
    await vyberPolozku(priVolbe, 'Teleso vykurovacie', 'Teleso vykurovacie doskové typ 21 600x1600')
    await radiator.getByRole('tab', { name: 'Parametre' }).click()
    await radiator.locator('[data-parameter="Radiátor"]').getByRole('button', { name: /^Radiátor/ }).click()
    await expect(radiator.locator('[data-volba="Doskový typ 33, 600 × 1000"] [data-rz="cenu-nesie-sucast"]')).toContainText('Teleso vykurovacie doskové typ 21 600x1600')
    await expect(radiator.locator('[data-rz="chyby-definicie"]')).toHaveCount(0)
    await radiator.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
    await expect(radiator.getByText('Dlaždica je uložená.', { exact: true })).toBeVisible()
    def = (await aktivnaDefinicia(KOD_03)).definicia
    const v22 = typRadiatora(def)!.volby.find((v) => v.nazov === 'Doskový typ 33, 600 × 1000')!
    expect(v22).toMatchObject({ katalog: null })
    expect(sucast03(def, 'radiator', 'Radiátor')?.cena).toMatchObject({ druh: 'podlaParametra', parameter: 'typ', volby: { [v22.id]: await idPolozkyCennika('Teleso vykurovacie doskové typ 21 600x1600', KOD_03) } })
  })

  test('odporúčanie „Iba keď v inom konfigurátore“ a rýchly štart s „Kde“ a náhľadom', async ({ page }) => {
    iba1440()
    test.setTimeout(120_000)
    await otvorStranku(page, ADRESA)
    await page.getByRole('button', { name: 'Upraviť krok Kúrenie' }).click()
    const krok = panelSpravy(page, 'Kúrenie')
    await expect(krok).toBeVisible()
    const odp = krok.locator('[data-rz="odporucanie"]').first()
    await expect(odp.locator('[data-rz="iba-ked-iny"] input')).toBeChecked()
    await expect(odp.getByLabel('Konfigurátor', { exact: true })).toHaveValue('stavba-praca')
    const podmienka = odp.locator('[data-rz="z-konfiguratora"] [data-rz="podmienka-stavu"]')
    await expect(podmienka.getByRole('button', { name: 'Všetky', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(podmienka.getByText('Keď sú vybrané všetky z', { exact: true })).toBeVisible()
    // stačí jedna z: stierkovanie alebo maľba
    await podmienka.getByRole('button', { name: 'Stačí jedna' }).click()
    await expect(podmienka.getByText('Keď je vybraná ktorákoľvek z', { exact: true })).toBeVisible()
    // čo pridá: radiátor zložiť a vrátiť podľa návrhu – náhľad kusov na šablóne
    await expect(odp.locator('[data-rz="s-vyskytom"] input')).toBeChecked()
    await expect(odp.locator('[data-rz="kde-vyskytu"]').getByLabel('Kde', { exact: true })).toHaveValue('navrh')
    await expect(odp.locator('[data-rz="nahlad-vyskytu"]')).toHaveText(/^Na šablóne miestností: \d+\s?ks – .+/)
    await odp.locator('[data-rz="text-tlacidla"]').fill('Zložiť a vrátiť späť')
    await krok.getByRole('button', { name: 'Uložiť krok' }).click()
    await expect(krok.getByText(/^Krok je uložený\./)).toBeVisible()
    let def = (await aktivnaDefinicia(KOD_03)).definicia
    expect(def.kroky.find((k) => k.id === 'kurenie')!.odporucania[0]).toMatchObject({
      tlacidlo: 'Zložiť a vrátiť späť',
      zKonfiguratora: { modul: 'stavba-praca', podmienka: { niektora: [{ dlazdica: 'stierkovanie' }, { dlazdica: 'malba' }] } },
      vyskyt: { dlazdica: 'radiator', parametre: { co: 'zlozit' }, mnozstvo: { druh: 'navrh' } },
    })
    await krok.getByRole('button', { name: 'Zavrieť' }).click()

    // rýchly štart Iba kúpeľňa a WC: WC do vybraných miestností (mokré), 2 kusy v každej – náhľad kusov a sumy
    await page.getByRole('button', { name: 'Upraviť rýchly štart Iba kúpeľňa a WC' }).click()
    const start = panelSpravy(page, 'Iba kúpeľňa a WC')
    await expect(start).toBeVisible()
    const sumaPred = nb(await start.locator('[data-rz="nahlad-startu-panel"]').textContent())
    const wc = start.locator('[data-vyskyt="WC závesné"]')
    await expect(wc.getByLabel('Kde', { exact: true })).toHaveValue('predvolene')
    await expect(wc.locator('[data-rz="nahlad-vyskytu"]')).toHaveText(/^Na šablóne miestností: 1\s?ks – WC$/)
    await wc.getByLabel('Kde', { exact: true }).selectOption('vybrane')
    // predvolená značka výberu (prvá známa) → mokra
    const prva = await wc.getByRole('button', { name: /^Odobrať značku / }).first().getAttribute('aria-label')
    await wc.getByRole('combobox', { name: 'Pridať značku – Aspoň jedna z týchto značiek' }).fill('mokra')
    await wc.getByRole('button', { name: 'Pridať značku – Aspoň jedna z týchto značiek' }).click()
    if (prva !== 'Odobrať značku mokrá miestnosť') await wc.getByRole('button', { name: prva!, exact: true }).click()
    await expect(wc.getByRole('button', { name: /^Odobrať značku / })).toHaveCount(1)
    await wc.locator('[data-rz="kusy-vyskytu"]').fill('2')
    await expect(wc.locator('[data-rz="nahlad-vyskytu"]')).toHaveText(/^Na šablóne miestností: 4\s?ks – Kúpeľňa 2×, WC 2×$/)
    await expect(start.locator('[data-rz="nahlad-startu-panel"]')).not.toHaveText(sumaPred)
    await start.getByRole('button', { name: 'Uložiť rýchly štart' }).click()
    await expect(start.getByText('Rýchly štart je uložený.')).toBeVisible()
    def = (await aktivnaDefinicia(KOD_03)).definicia
    expect(def.rychleStarty.find((r) => r.id === 'kupelna')!.vyskyty[0]).toEqual({ dlazdica: 'wc', miestnosti: { druh: 'soZnackou', znacky: ['mokra'] }, parametre: {}, mnozstvo: { druh: 'pevne', hodnota: '2' } })
  })

  test('neplatná definícia = veta: to isté miesto dvakrát, vec bez riadkov; uložiť sa nedá', async ({ page }) => {
    iba1440()
    await otvorStranku(page, ADRESA)
    const panel = await otvorDlazdicu(page, 'Sprchový kút')
    const kam = panel.locator('[data-rz="kam-ide-prvy-kus"]')
    await kam.locator('[data-rz="pridat-miesto"]').click()
    await kam.locator('[data-rz="miesto-kusu"]').nth(1).getByLabel('2. Potom').selectOption('znacka')
    await kam.locator('[data-rz="miesto-kusu"]').nth(1).getByLabel('Značka miestnosti').selectOption('kupelna')
    await expect(kam.getByText('Toto miesto už v zozname je.')).toBeVisible()
    await expect(panel.locator('[data-rz="chyby-definicie"]')).toContainText('Kúpeľňa a WC › Sprchový kút › množstvo: V „Kam ide prvý kus“ je „miestnosť so značkou kupelna“ dvakrát – jedno odoberte.')
    await expect(panel.getByRole('button', { name: 'Uložiť dlaždicu' })).toHaveAttribute('aria-disabled', 'true')
    await kam.getByRole('button', { name: 'Odobrať 2. miesto' }).click()
    await expect(panel.locator('[data-rz="chyby-definicie"]')).toHaveCount(0)
    // bez riadkov vec nemá čo rátať
    await panel.getByRole('tab', { name: 'Z čoho sa skladá' }).click()
    for (let i = 0; i < 2; i++) await panel.locator('[data-sucast]').first().getByRole('button', { name: /^Odobrať riadok / }).click()
    await expect(panel.locator('[data-rz="chyby-definicie"]')).toContainText('Kúpeľňa a WC › Sprchový kút › súčasti: Dlaždica bez hlavného riadku potrebuje aspoň jeden riadok v „Z čoho sa skladá“')
    await expect(panel.getByRole('button', { name: 'Uložiť dlaždicu' })).toHaveAttribute('aria-disabled', 'true')
  })
})

for (const rola of ['rozpoctar', 'citatel'] as const) {
  test.describe(rola === 'rozpoctar' ? 'Rozpočtár' : 'Čitateľ', () => {
    test.use(prihlasenyAko(rola))

    test('editor Dlaždice a voľby 03 nevidí', async ({ page }) => {
      await otvorStranku(page, ADRESA)
      await expect(page.getByText('Nemáte oprávnenie')).toBeVisible()
      await expect(page.getByRole('tab', { name: 'Dlaždice a voľby' })).toHaveCount(0)
      await expect(page.locator('[data-rz="dlazdice-a-volby"]')).toHaveCount(0)
    })
  })
}
