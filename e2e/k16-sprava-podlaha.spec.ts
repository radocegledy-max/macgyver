import type { Locator, Page } from '@playwright/test'
import { otvorStranku } from './priprava/hydratacia'
import { prihlasenyAko } from './priprava/k4'
import { overBezPretecenia, panelSpravy, sledujChyby, upracCennik, zalozPolozkuCennika } from './priprava/k4-sprava'
import { upracK7 } from './priprava/k7'
import { aktivnaDefinicia, definiciaRevizie, obnovDefiniciu, zalohaDefinicie, type ZalohaDefinicie } from './priprava/k7-sprava'
import { KOD_05, laminatDoIziebAKarta, stav05, zakazkaS05 } from './priprava/k16-sprava'
import { expect, test } from './priprava/test'

/**
 * Správa → Konfigurátory → 05 Podlaha (docs/KONFIGURATOR-PODLAHA.md §6, §10.1 body 3 a 10): Admin pridá „+ Podlaha
 * z cenníka“ (nová položka „Vinyl LVT“ s cenou, bez podložky) → nová revízia (stará zákazka ostane), nová zákazka má
 * štvrtú kartu a podložka sa pod ňu neráta; m² v balení podložky 15 → 12 → nová zákazka ráta 5 balení na 48,55 m²;
 * návrh „Naraz:“ s „okrem“ a náhľadom nad šablónou, mapovanie prepojenia (vinyl → nová podlaha), rýchly štart „ako
 * v Stavbe – práca“ s náhľadom a predpokladom, „Údaje výrobku do ponuky“ vypnúť a zapnúť. Odkaz „Ponúknuť
 * v konfigurátore“ z cenníka. Neplatná definícia = veta; Rozpočtár a Čitateľ editor nevidia. Definícia a cenník sa po
 * každom teste vrátia.
 */

const PREDPONA = 'E2E K16 Správa'
const ADRESA = `/sprava/konfiguratory/${KOD_05}?zalozka=dlazdice`
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const predpona = () => `${PREDPONA} ${test.info().project.name}`

async function otvorDlazdicu(page: Page, nazov: string): Promise<Locator> {
  await page.getByRole('button', { name: new RegExp(`^Upraviť dlaždicu ${nazov}`) }).click()
  const panel = panelSpravy(page, nazov)
  await expect(panel).toBeVisible()
  return panel
}

/** Otvorí riadok v záložke „Z čoho sa skladá“ a vráti ho. */
async function otvorRiadok(panel: Locator, nazov: string): Promise<Locator> {
  await panel.getByRole('tab', { name: 'Z čoho sa skladá' }).click()
  const r = panel.locator(`[data-sucast="${nazov}"]`)
  await r.getByRole('button', { name: new RegExp(`^${nazov}`) }).click()
  await expect(r.getByLabel('Názov (prepínač v zákazke)')).toBeVisible()
  return r
}

async function ulozDlazdicu(panel: Locator): Promise<void> {
  await panel.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
  await expect(panel.getByText(/^Dlaždica je uložená\./)).toBeVisible()
  await panel.getByRole('button', { name: 'Zavrieť' }).click()
  await expect(panel).toHaveCount(0)
}

const volby = (def: Awaited<ReturnType<typeof aktivnaDefinicia>>['definicia']) => {
  const p = def.kroky[0]!.dlazdice.find((d) => d.id === 'podlaha')!.parametre.find((x) => x.id === 'vyrobok')
  return p && 'volby' in p ? p.volby : []
}

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))
  let zaloha: ZalohaDefinicie

  test.beforeEach(async () => {
    zaloha = await zalohaDefinicie(KOD_05)
  })
  test.afterEach(async () => {
    await upracK7(predpona())
    await obnovDefiniciu(zaloha)
    await upracCennik(PREDPONA)
  })

  test('„+ Podlaha z cenníka“ (Vinyl LVT bez podložky) → nová revízia, nová zákazka má štvrtú kartu a podložka ju neráta; m² v balení 15 → 12', async ({ page }) => {
    test.setTimeout(180_000)
    const chyby = sledujChyby(page)
    const stara = await zakazkaS05(`${predpona()} stará`)
    const revizia1 = (await aktivnaDefinicia(KOD_05)).id
    const lvt = `${predpona()} Vinyl LVT`

    await otvorStranku(page, ADRESA)
    const karty = page.locator('[data-rz="karty-vyrobkov"]')
    await expect(karty.getByRole('heading')).toContainText('Podlaha: karty na výber (3)')
    await expect(karty.locator('[data-karta="Laminát HOME Classic"]')).toContainText('EGGER · Dub Lausanne svetlý · 1292 × 193 × 10 mm')
    await expect(karty.locator('[data-karta="Laminát HOME Classic"]')).toContainText('Ráta sa do: Podložka pod podlahu')
    await karty.locator('[data-rz="nova-karta"]').click()
    const panel = panelSpravy(page, 'Podlaha z cenníka')
    await expect(panel).toBeVisible()
    // jeden krok: hľadanie je otvorené – nová položka cenníka s cenou
    const vyber = panel.locator('[data-rz="polozka-karty"]')
    await vyber.locator('[data-rz="nova-polozka-cennika"]').click()
    const nova = vyber.locator('[data-rz="nova-polozka-z-vyberu"]')
    await nova.getByLabel('Názov položky').fill(lvt)
    await nova.getByLabel('Nákup / MJ (nepovinné)').fill('20')
    await expect(nova.getByText(/Predaj pri prirážke 20(?:,0)?\s%: 24,00\s€/)).toBeVisible()
    await nova.getByRole('button', { name: 'Pridať do cenníka a vybrať' }).click()
    await expect(vyber.locator('[data-rz="polozka-cennika"]')).toContainText(lvt)
    await expect(panel.locator('[data-rz="nazov-karty"]')).toHaveValue(lvt)
    await expect(panel.locator('[data-rz="rata-sa-do"] input')).not.toBeChecked()
    await expect(panel.locator('[data-rz="nahlad-karty"]')).toContainText('Neráta sa do podložky ani iného pravidla')
    await expect(panel.locator('[data-rz="nahlad-karty"]')).toContainText(/24,00\s€ \/ m²/)
    await overBezPretecenia(page)
    await panel.getByRole('button', { name: 'Pridať kartu' }).click()
    await expect(page.getByText(new RegExp(`^Karta „${lvt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}“ pribudla – ukáže sa v nových zákazkách\\. (Starú podobu si nechá|Zákazky s prázdnym konfigurátorom dostanú novú podobu)`))).toBeVisible()
    await expect(karty.getByRole('heading')).toContainText('(4)')

    const r2 = await aktivnaDefinicia(KOD_05)
    expect(r2.id).not.toBe(revizia1)
    const karta = volby(r2.definicia).find((v) => v.nazov === lvt)!
    expect(karta).toMatchObject({ znacky: [] })
    expect(volby(await definiciaRevizie(revizia1))).toHaveLength(3)
    expect((await stav05(stara)).definiciaId).toBe(revizia1)

    // nová zákazka: laminát do izieb + LVT v Kuchyni a Chodbe + podložka → podložka iba z laminátu (48,55 m² → 4 bal)
    const n1 = await zakazkaS05(`${predpona()} karta`)
    await laminatDoIziebAKarta(n1, karta.id, ['Kuchyňa', 'Chodba'])
    const s1 = await stav05(n1)
    expect(s1.riadok(lvt)?.mnozstvo).toBe('17.35')
    expect(s1.riadok('Podložka')?.mnozstvo).toBe('4')

    // Podložka: jedno balenie vystačí na 15 → 12 m²
    const podlozka = await otvorDlazdicu(page, 'Podložka pod podlahu')
    const riadok = await otvorRiadok(podlozka, 'Podložka')
    const plocha = riadok.locator('[data-rz="plocha-dlazdic"]')
    await expect(plocha.locator('[data-rz="delitel"]')).toHaveValue('15')
    await expect(plocha.locator('[data-rz="text-delitela"]')).toHaveValue('jedno vystačí na')
    await plocha.locator('[data-rz="delitel"]').fill('12')
    await expect(riadok.getByRole('button', { name: /^Podložka/ })).toContainText(/jedno vystačí na 12 m² · plocha dlaždíc so značkou podlaha/)
    await overBezPretecenia(page)
    await ulozDlazdicu(podlozka)
    const n2 = await zakazkaS05(`${predpona()} balenie`)
    await laminatDoIziebAKarta(n2, null)
    const s2 = await stav05(n2)
    expect(s2.riadok('Podlaha laminátová')?.mnozstvo).toBe('48.55')
    expect(s2.riadok('Podložka')?.mnozstvo).toBe('5')
    expect(chyby).toEqual([])
  })

  test('návrh „Naraz:“ s „okrem“ a náhľadom, mapovanie prepojenia (vinyl → nová karta), rýchly štart „ako v Stavbe – práca“, údaje výrobku do ponuky', async ({ page }) => {
    iba1440()
    test.setTimeout(180_000)
    const chyby = sledujChyby(page)
    // nová karta priamo v cenníku a cez odkaz „Ponúknuť v konfigurátore“
    const nazov = `${predpona()} Korok natur`
    const id = await zalozPolozkuCennika(nazov, { modul: KOD_05, sekcia: 'Materiál', nakup: '30' })
    await otvorStranku(page, `/sprava/cennik?modul=${KOD_05}&polozka=${id}`)
    const polozka = panelSpravy(page, nazov)
    await expect(polozka.locator('[data-rz="ponuknut-v-konfiguratore"]')).toContainText('Konfigurátor ponúka výrobky ako karty (Podlaha).')
    await polozka.getByRole('link', { name: 'Ponúknuť v konfigurátore' }).click()
    const pk = panelSpravy(page, 'Podlaha z cenníka')
    await expect(pk.locator('[data-rz="polozka-karty"]')).toContainText(nazov)
    await expect(pk.locator('[data-rz="nazov-karty"]')).toHaveValue(nazov)
    await pk.locator('[data-rz="rata-sa-do"] input').check()
    await pk.getByRole('button', { name: 'Pridať kartu' }).click()
    await expect(page.getByText(`Karta „${nazov}“ pribudla – ukáže sa v nových zákazkách.`)).toBeVisible()
    const korok = volby((await aktivnaDefinicia(KOD_05)).definicia).find((v) => v.nazov === nazov)!
    expect(korok.znacky).toEqual(['podlozka'])

    // Podlaha → Návrhy: nový návrh „Naraz:“ – izby s kuchyňou (okrem iba mokrých)
    const podlaha = await otvorDlazdicu(page, 'Podlaha')
    await podlaha.getByRole('tab', { name: 'Návrhy' }).click()
    const naraz = podlaha.locator('[data-rz="navrhy-naraz"]')
    await expect(naraz.locator('[data-navrh="Izby"] [data-rz="nahlad-navrhu"]').first()).toContainText(/Na \d+\smiestnostiach zo šablóny: Izby · 3: Obývačka, Spálňa, Detská izba/)
    await naraz.locator('[data-rz="pridat-navrh"]').click()
    const novy = naraz.locator('li[data-navrh]').last()
    await novy.locator('[data-rz="text-navrhu"]').fill('Obytné miestnosti')
    await novy.locator('[data-rz="okrem"]').getByRole('button', { name: 'Odobrať značku kuchyňa' }).click()
    await expect(novy.locator('[data-rz="nahlad-navrhu"]')).toContainText('Obytné miestnosti · 4: Obývačka, Kuchyňa, Spálňa, Detská izba')
    // prepojenie: vinyl v Stavbe – práca → nová karta Korok
    const prepojenie = podlaha.locator('[data-rz="prepojenie"]')
    await expect(prepojenie.locator('[data-rz="nahlad-prepojenia"]')).toContainText('Predpokladá, že v konfigurátore Stavba – práca je Plávajúca podlaha (Laminát)')
    await prepojenie.locator('[data-tam="Vinyl"] select').selectOption({ label: nazov })
    await overBezPretecenia(page)
    await ulozDlazdicu(podlaha)
    let def = (await aktivnaDefinicia(KOD_05)).definicia
    const dl = def.kroky[0]!.dlazdice.find((d) => d.id === 'podlaha')!
    expect(dl.navrhyMiestnosti?.find((x) => x.text === 'Obytné miestnosti')?.vyber).toEqual({ druh: 'soZnackou', znacky: ['izba'], okrem: ['mokra'] })
    expect(dl.prepojenie?.volby.vin).toBe(korok.id)

    // nový rýchly štart: podlaha „ako v Stavbe – práca“ + podložka – náhľad s predpokladom pokládky
    await page.locator('[data-rz="novy-start"]').click()
    // po uložení má panel nadpis podľa názvu – hľadá sa podľa miesta
    const start = page.locator('[data-rz="panel-startu"]')
    await expect(start.getByRole('heading', { name: 'Nový rýchly štart' })).toBeVisible()
    await start.getByLabel('Názov').fill('Podlaha podľa pokládky')
    // ikona bez predvoľby – povinná (k23 b-C4)
    await start.getByTitle('parkety').click()
    await start.locator('[data-rz="pridat-vyskyt"]').selectOption({ label: 'Podlaha' })
    await start.locator('[data-rz="kde-vyskytu-miestnosti"]').selectOption('prepojenie')
    await start.locator('[data-rz="pridat-vyskyt"]').selectOption({ label: 'Podložka pod podlahu' })
    await expect(start.locator('[data-rz="nahlad-startu-panel"]')).toContainText(/2\spoložky · \d[\d\s]*\s€ bez DPH/)
    await expect(start.locator('[data-rz="predpoklad-startu"]')).toContainText('Plávajúca podlaha (Laminát) v jej predvolených miestnostiach')
    await start.getByLabel('Veta, keď štart nemá kam').fill('V Stavbe – práca sa podlaha nekladie.')
    await start.getByRole('button', { name: 'Pridať rýchly štart' }).click()
    await expect(page.getByText('Rýchly štart „Podlaha podľa pokládky“ je uložený.')).toBeVisible()
    await start.getByRole('button', { name: 'Zavrieť' }).click()
    await expect(start).toHaveCount(0)
    def = (await aktivnaDefinicia(KOD_05)).definicia
    expect(def.rychleStarty.find((r) => r.nazov === 'Podlaha podľa pokládky')?.vyskyty[0]).toMatchObject({ dlazdica: 'podlaha', podlaPrepojenia: true, miestnosti: null })

    // Údaje výrobku do ponuky vypnúť a zapnúť
    const box = page.locator('[data-rz="prepis-podla-polozky"]')
    await box.locator('[data-rz="udaje-do-riadku-zaskrtnutie"]').uncheck()
    await box.getByRole('button', { name: 'Uložiť' }).click()
    await expect.poll(async () => (await aktivnaDefinicia(KOD_05)).definicia.udajeDoRiadku).toBeUndefined()
    await expect(box.locator('[data-rz="udaje-do-riadku-zaskrtnutie"]')).not.toBeChecked()
    await box.locator('[data-rz="udaje-do-riadku-zaskrtnutie"]').check()
    await box.getByRole('button', { name: 'Uložiť' }).click()
    await expect.poll(async () => (await aktivnaDefinicia(KOD_05)).definicia.udajeDoRiadku).toBe(true)
    await expect(box.locator('[data-rz="udaje-do-riadku-zaskrtnutie"]')).toBeChecked()
    expect(chyby).toEqual([])
  })

  test('neplatná definícia = veta: karty bez „Dá sa pridať viackrát“, podložka bez m² v balení; uložiť sa nedá', async ({ page }) => {
    iba1440()
    await otvorStranku(page, ADRESA)
    const podlaha = await otvorDlazdicu(page, 'Podlaha')
    await podlaha.getByLabel('Dá sa pridať viackrát').uncheck()
    await expect(podlaha.locator('[data-rz="chyby-definicie"]')).toContainText('Podlaha › Podlaha › ako sa ukážu výskyty: Karty výrobkov potrebujú „Dá sa pridať viackrát“')
    await expect(podlaha.getByRole('button', { name: 'Uložiť dlaždicu' })).toHaveAttribute('aria-disabled', 'true')
    await podlaha.getByRole('button', { name: 'Zavrieť' }).click()
    await podlaha.getByRole('button', { name: 'Zahodiť zmeny' }).click()

    const podlozka = await otvorDlazdicu(page, 'Podložka pod podlahu')
    const riadok = await otvorRiadok(podlozka, 'Podložka')
    await riadok.locator('[data-rz="plocha-dlazdic"] [data-rz="delitel"]').fill('')
    await expect(podlozka.locator('[data-rz="chyby-definicie"]')).toContainText('doplňte „Jedno vystačí na“ (napríklad 15 m² v balení)')
    await expect(podlozka.getByRole('button', { name: 'Uložiť dlaždicu' })).toHaveAttribute('aria-disabled', 'true')
  })
})

for (const rola of ['rozpoctar', 'citatel'] as const) {
  test.describe(rola === 'rozpoctar' ? 'Rozpočtár' : 'Čitateľ', () => {
    test.use(prihlasenyAko(rola))

    test('editor Dlaždice a voľby 05 nevidí', async ({ page }) => {
      await otvorStranku(page, ADRESA)
      await expect(page.getByText('Nemáte oprávnenie')).toBeVisible()
      await expect(page.locator('[data-rz="dlazdice-a-volby"]')).toHaveCount(0)
      await expect(page.locator('[data-rz="karty-vyrobkov"]')).toHaveCount(0)
    })
  })
}
