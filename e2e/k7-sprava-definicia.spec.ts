import type { Page } from '@playwright/test'
import type { ParameterCeny, ParameterPriplatku } from '../lib/kalkulacia/konfigurator/typy.ts'
import { otvorStranku } from './priprava/hydratacia'
import { prihlasenyAko } from './priprava/k4'
import { overBezPretecenia, panelSpravy, sledujChyby } from './priprava/k4-sprava'
import { nastavVolbyModulu, upracK7, zalozZakazkuSMiestnostami } from './priprava/k7'
import { aktivnaDefinicia, definiciaRevizie, idPolozkyCennika, obnovDefiniciu, rozpocetZakazkyK7, zalohaDefinicie, type ZalohaDefinicie } from './priprava/k7-sprava'
import { expect, test } from './priprava/test'

/**
 * Správa → Konfigurátory → 01 Stavba – práca → **Dlaždice a voľby** (docs/KONFIGURATOR-DYNAMICKY.md §7): kroky
 * s kartami dlaždíc ako v zákazke a cenou na čítanie, panel dlaždice (parametre, voľby ↔ cenník), copy-on-write
 * revízií (nová zákazka ponúka zmenu, stará ostane na svojej podobe), odkaz „Upraviť v cenníku“, odstránenie dlaždice
 * s oznamom a Vrátiť a Rozpočtár bez prístupu. Definícia sa po každom teste vráti zo zálohy, zákazky „E2E K7 Správa“
 * sa upracú.
 */

const PREDPONA = 'E2E K7 Správa'
const KOD = 'stavba-praca'
const ADRESA = `/sprava/konfiguratory/${KOD}?zalozka=dlazdice`
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const nb = (t: string) => t.replaceAll(' ', ' ')

async function otvorPanelDlazdice(page: Page, nazov: string) {
  await page.getByRole('button', { name: `Upraviť dlaždicu ${nazov}` }).click()
  const panel = panelSpravy(page, nazov)
  await expect(panel).toBeVisible()
  return panel
}

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))
  let zaloha: ZalohaDefinicie

  test.beforeEach(async () => {
    zaloha = await zalohaDefinicie(KOD)
  })
  test.afterEach(async () => {
    await upracK7(PREDPONA)
    await obnovDefiniciu(zaloha)
  })

  test('záložka: 7 krokov s kartami ako v zákazke, cena na čítanie, rýchle štarty s náhľadom, bez pretečenia', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorStranku(page, ADRESA)
    await expect(page.getByRole('tab', { name: 'Dlaždice a voľby', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('[data-rz="naposledy-zmenene"]')).toContainText('(podoba 1)')
    await expect(page.locator('[data-krok-id]')).toHaveCount(7)
    await expect(page.locator('[data-krok-id]').first().getByRole('heading', { level: 2 })).toHaveText('1. Búranie')
    expect(nb((await page.getByRole('button', { name: 'Upraviť dlaždicu Stará omietka' }).textContent()) ?? '')).toContain('4,80 € / m²')
    expect(nb((await page.getByRole('button', { name: 'Upraviť dlaždicu Priečky' }).textContent()) ?? '')).toMatch(/od \d+,\d{2} € \/ m²/)
    await expect(page.locator('[data-start]')).toHaveCount(3)
    expect(nb((await page.locator('[data-start="Kompletná rekonštrukcia bytu"] [data-rz="nahlad-startu"]').textContent()) ?? '')).toMatch(/^30 položiek · [\d ]+ € · 2 bez ceny$/)
    await overBezPretecenia(page)
    // panel dlaždice: náhľad ako v zákazke a názov riadku
    const panel = await otvorPanelDlazdice(page, 'Dlažba')
    await expect(panel.locator('[data-rz="nahlad-dlazdice"]')).toContainText('Dlažba')
    await expect(panel.getByText('Pokládka dlažby 60 × 60 cm – Kúpeľňa, WC')).toBeVisible()
    await panel.getByRole('tab', { name: 'Parametre' }).click()
    await expect(panel.locator('[data-parameter]')).toHaveCount(2)
    await overBezPretecenia(page)
    expect(chyby).toEqual([])
  })

  test('príplatok Diagonálne 20 % a formát 90 × 90 s položkou cenníka → nová zákazka ho ponúka, stará nie', async ({ page }) => {
    iba1440()
    const stara = await zalozZakazkuSMiestnostami(`${PREDPONA} stará`)
    await nastavVolbyModulu(stara, KOD, 'kompletna')
    const pred = (await rozpocetZakazkyK7(stara)).moduly.find((m) => m.kod === KOD)!
    const revizia1 = (await aktivnaDefinicia(KOD)).id
    expect(pred.konfig?.definiciaId).toBe(revizia1)

    await otvorStranku(page, ADRESA)
    const panel = await otvorPanelDlazdice(page, 'Dlažba')
    await panel.getByRole('tab', { name: 'Parametre' }).click()
    // Kladenie → Diagonálne 20 %
    await panel.locator('[data-parameter="Kladenie"]').getByRole('button', { name: /^Kladenie/ }).click()
    await panel.locator('[data-volba="Diagonálne"]').getByLabel('Príplatok').fill('20')
    // Formát → nová voľba 90 × 90 s rozmerom a položkou cenníka
    await panel.locator('[data-parameter="Formát"]').getByRole('button', { name: /^Formát/ }).click()
    await panel.getByLabel('Nová voľba').fill('90 × 90')
    await panel.getByRole('button', { name: '+ Pridať voľbu' }).click()
    const v90 = panel.locator('[data-volba="90 × 90"]')
    await expect(v90).toBeVisible()
    await v90.getByLabel('Rozmer (formát)').check()
    await v90.getByLabel('Strana a').fill('90')
    await v90.getByLabel('Strana b').fill('90')
    // bez vlastnej položky by cenu dalo pásmo – editor to povie
    await expect(v90.locator('[data-rz="bez-polozky"]')).toContainText('cena z pásma „formát do 90 cm“')
    await v90.getByRole('button', { name: 'Vybrať', exact: true }).click()
    await v90.getByRole('searchbox').fill('formát do 90')
    await v90.getByRole('button', { name: 'Vybrať Pokládka dlažby – formát do 90 cm' }).click()
    await expect(v90.locator('[data-rz="cena-polozky"]')).toHaveText(/^46,00\s€ \/ m²/)
    await expect(v90.getByText('príklad – overte')).toBeVisible()
    await expect(v90.getByRole('link', { name: 'Upraviť v cenníku – Pokládka dlažby – formát do 90 cm' })).toBeVisible()
    await expect(panel.locator('[data-rz="neulozene"]')).toBeVisible()
    await panel.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
    await expect(panel.getByText(/^Dlaždica je uložená\. (Starú podobu si nechá|Zákazky s prázdnym konfigurátorom dostanú novú podobu)/)).toBeVisible()
    await expect(panel.locator('[data-rz="neulozene"]')).toHaveCount(0)

    // aktívna je nová revízia so zmenou; stará zákazka ostala na pôvodnej (bez 90 × 90, diagonálne 15 %)
    const aktivna = await aktivnaDefinicia(KOD)
    expect(aktivna.id).not.toBe(revizia1)
    expect(aktivna.revizia).toBe(2)
    const dlazba = (def: typeof aktivna.definicia) => def.kroky.flatMap((k) => k.dlazdice).find((d) => d.id === 'dlazba')!
    const format = dlazba(aktivna.definicia).parametre.find((p) => p.id === 'format') as ParameterCeny
    const v = format.volby.find((x) => x.nazov === '90 × 90')!
    expect(v).toMatchObject({ rozmer: { a: '90', b: '90' }, katalog: await idPolozkyCennika('Pokládka dlažby – formát do 90 cm') })
    expect((dlazba(aktivna.definicia).parametre.find((p) => p.id === 'klad') as ParameterPriplatku).volby.find((x) => x.id === 'diag')?.percento).toBe('20')
    const r1 = await definiciaRevizie(revizia1)
    expect((dlazba(r1).parametre.find((p) => p.id === 'format') as ParameterCeny).volby.map((x) => x.nazov)).not.toContain('90 × 90')
    const po = (await rozpocetZakazkyK7(stara)).moduly.find((m) => m.kod === KOD)!
    expect(po.konfig).toEqual(pred.konfig)
    expect(po.polozky).toEqual(pred.polozky)
    await expect(page.locator('[data-rz="naposledy-zmenene"]')).toContainText('(podoba 2)')

    // nová zákazka dostane novú podobu: 90 × 90 diagonálne = položka „formát do 90 cm“ × 1,20
    const nova = await zalozZakazkuSMiestnostami(`${PREDPONA} nová`)
    await nastavVolbyModulu(nova, KOD, (konfig, { definicia, noveId }) => {
      const f = (definicia.kroky.flatMap((k) => k.dlazdice).find((d) => d.id === 'dlazba')!.parametre.find((p) => p.id === 'format') as ParameterCeny).volby.find((x) => x.nazov === '90 × 90')!
      return { ...konfig, dlazdice: { dlazba: { zapnuta: true, vyskyty: [{ id: noveId(), parametre: { format: f.id, klad: 'diag' }, miestnosti: ['m5'], vlastne: null, kusy: null, rozmer: null, sucasti: {} }] } } }
    })
    const m = (await rozpocetZakazkyK7(nova)).moduly.find((x) => x.kod === KOD)!
    expect(m.konfig?.definiciaId).toBe(aktivna.id)
    const hl = m.polozky.find((p) => p.konfigKluc?.endsWith(':hl'))!
    expect(hl).toMatchObject({ predmet: 'Pokládka dlažby 90 × 90 cm, diagonálne – Kúpeľňa', katalogPolozkaId: v.katalog, nakupMj: '45.996', rezim: 'inherit' })
  })

  test('„Upraviť v cenníku“ otvorí tú istú položku v cenníku konfigurátora', async ({ page }) => {
    await otvorStranku(page, ADRESA)
    const panel = await otvorPanelDlazdice(page, 'Stará omietka')
    const odkaz = panel.getByRole('link', { name: /^Upraviť v cenníku – / })
    await expect(odkaz).toHaveCount(1)
    const nazov = ((await odkaz.getAttribute('aria-label')) ?? (await odkaz.textContent()) ?? '').replace(/^Upraviť v cenníku – /, '')
    await expect(panel.locator('[data-rz="cena-polozky"]')).toHaveText(/^4,80\s€ \/ m² · nákup 4,00\s€$/)
    await odkaz.click()
    await expect(page).toHaveURL(new RegExp(`/sprava/konfiguratory/${KOD}\\?polozka=[0-9a-f-]{36}$`))
    await expect(page.getByRole('tab', { name: 'Položky a ceny', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('dialog', { name: nazov })).toBeVisible()
    await overBezPretecenia(page)
  })

  test('odstránenie dlaždice: odkazovanú nepustí, inú odstráni s oznamom a Vrátiť ju vráti', async ({ page }) => {
    iba1440()
    await otvorStranku(page, ADRESA)
    await page.getByRole('button', { name: 'Ďalšie akcie – Kontajner na odpad' }).click()
    await page.getByRole('menuitem', { name: 'Odstrániť' }).click()
    await expect(page.getByText('Dlaždicu „Kontajner na odpad“ ešte používa odporúčanie v kroku Búranie, rýchly štart Kompletná rekonštrukcia bytu, rýchly štart Kúpeľňa – najprv ju odtiaľ odoberte.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Upraviť dlaždicu Kontajner na odpad' })).toBeVisible()

    await page.getByRole('button', { name: 'Ďalšie akcie – Garniža' }).click()
    await page.getByRole('menuitem', { name: 'Odstrániť' }).click()
    await expect(page.getByText('Dlaždica „Garniža“ je odstránená.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Upraviť dlaždicu Garniža' })).toHaveCount(0)
    expect((await aktivnaDefinicia(KOD)).definicia.kroky.flatMap((k) => k.dlazdice).some((d) => d.id === 'garniza')).toBe(false)
    await page.getByRole('button', { name: 'Vrátiť' }).click()
    await expect(page.getByText('Zmena je vrátená.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Upraviť dlaždicu Garniža' })).toBeVisible()
    expect((await aktivnaDefinicia(KOD)).definicia.kroky.flatMap((k) => k.dlazdice).some((d) => d.id === 'garniza')).toBe(true)
  })

  test('skrytie dlaždice: štítok „skrytá“, nová zákazka ju neponúka; Zobraziť ju vráti', async ({ page }) => {
    iba1440()
    await otvorStranku(page, ADRESA)
    await page.getByRole('button', { name: 'Ďalšie akcie – Stúpačka' }).click()
    await page.getByRole('menuitem', { name: 'Skryť v nových zákazkách' }).click()
    await expect(page.getByText('Dlaždica „Stúpačka“ je skrytá – nové zákazky ju neponúknu, existujúce si ju nechajú.')).toBeVisible()
    await expect(page.locator('[data-dlazdica="Stúpačka"] [data-rz="skryta-dlazdica"]')).toHaveText('skrytá')
    const skryta = (await aktivnaDefinicia(KOD)).definicia.kroky.flatMap((k) => k.dlazdice).find((d) => d.id === 'stupacka')
    expect(skryta?.skryta).toBe(true)

    // nová zákazka: krok Búranie Stúpačku neponúka, ostatné dlaždice áno
    const nova = await zalozZakazkuSMiestnostami(`${PREDPONA} skrytá`)
    await otvorStranku(page, `/zakazky/${nova}/otvorit`)
    await otvorStranku(page, `/modul/${KOD}`)
    await expect(page.locator('[data-rz="dlazdica"][data-dlazdica="priecky"]')).toBeVisible()
    await expect(page.locator('[data-rz="dlazdica"][data-dlazdica="stupacka"]')).toHaveCount(0)

    // Zobraziť: štítok zmizne, nová podoba ju znova ponúka
    await otvorStranku(page, ADRESA)
    await page.getByRole('button', { name: 'Ďalšie akcie – Stúpačka' }).click()
    await page.getByRole('menuitem', { name: 'Zobraziť v zákazkách' }).click()
    await expect(page.getByText('Dlaždica „Stúpačka“ sa znova ponúka v nových zákazkách.')).toBeVisible()
    await expect(page.locator('[data-dlazdica="Stúpačka"] [data-rz="skryta-dlazdica"]')).toHaveCount(0)
  })
})

test.describe('Rozpočtár', () => {
  test.use(prihlasenyAko('rozpoctar'))

  test('záložku Dlaždice a voľby nevidí', async ({ page }) => {
    await otvorStranku(page, ADRESA)
    await expect(page.getByText('Nemáte oprávnenie')).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Dlaždice a voľby' })).toHaveCount(0)
    await expect(page.locator('[data-rz="dlazdice-a-volby"]')).toHaveCount(0)
  })
})
