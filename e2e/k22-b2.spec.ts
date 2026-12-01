import type { Locator, Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { textNakladuAi } from '../components/sprava/agent/texty.ts'
import { rozpisNakladu } from '../lib/ai/naklad.ts'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { otvorZakazku, prihlasenyAko } from './priprava/k4'
import { otvorSpravu, overBezPretecenia, panelSpravy, sDatabazou, sledujChyby } from './priprava/k4-sprava'
import { upracK7, zalozZakazkuSMiestnostami } from './priprava/k7'
import { hlavickaDlazdice, otvorDynamicky, otvorRozpocet } from './priprava/k7-skladanie'
import { aktivnaDefinicia, obnovDefiniciu, zalohaDefinicie, type ZalohaDefinicie } from './priprava/k7-sprava'
import { expect, test } from './priprava/test'

/**
 * Správa – kolo k22, balík B2 (docs/KOLO-K22.md §4, R5, R7, R8):
 * - **A4** nová dlaždica: názov riadku ide za názvom dlaždice – hlavička panelu hneď, uložená šablóna a v novej zákazke
 *   Rozpočet naživo s názvom dlaždice (nie „Nová práca“);
 * - **C5** nový krok bez predvolenej sekcie (ľudská chyba pri poli, krok sa bez nej neuloží), nový parameter s cenou
 *   „žiadna – vyberie rozpočtár“, nový odpočet bez dlaždice a popis za dlaždicou (B4);
 * - **C10** cenník pri 390 ukáže predaj pod názvom položky (pri 1 440 nie), bez vodorovného pretečenia;
 * - **k21 C11** AI a kredit: náklad mesiaca s rozpisom podľa účelu – celok = súčet častí.
 * Toky editora iba pri 1 440, obrazovky pri každej šírke. Definícia 01 sa po teste vráti zo zálohy.
 */

const PREDPONA = 'E2E K22 B2'
const KOD = 'stavba-praca'
const ADRESA = `/sprava/konfiguratory/${KOD}?zalozka=dlazdice`
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok editora nezávisí od šírky okna')
const nb = (t: string | null) => (t ?? '').replace(/[  ]/g, ' ')

const kartaDlazdice = (page: Page, nazov: string) => page.locator(`button[data-dlazdica="${nazov}"]`)

async function otvorPanelDlazdice(page: Page, nazov: string): Promise<Locator> {
  await kartaDlazdice(page, nazov).click()
  const panel = panelSpravy(page, nazov)
  await expect(panel).toBeVisible()
  return panel
}

test.describe('Admin – editor definície', () => {
  test.use(prihlasenyAko('admin'))
  let zaloha: ZalohaDefinicie

  test.beforeEach(async () => {
    zaloha = await zalohaDefinicie(KOD)
  })
  test.afterEach(async () => {
    await upracK7(PREDPONA)
    await obnovDefiniciu(zaloha)
  })

  test('A4 – nová dlaždica: názov riadku ide za názvom (hlavička, uložená šablóna, Rozpočet naživo v novej zákazke)', async ({ page }) => {
    iba1440()
    test.setTimeout(120_000)
    const chyby = sledujChyby(page)
    const nazov = `${PREDPONA} upratovanie`
    const pred = await aktivnaDefinicia(KOD)
    const krok = pred.definicia.kroky[0]!
    await otvorStranku(page, ADRESA)
    await page.getByRole('button', { name: `Nová dlaždica v kroku ${krok.nazov}` }).click()
    const panel = panelSpravy(page, 'Nová dlaždica')
    await expect(panel).toBeVisible()
    // k24 b-C1: nová dlaždica bez predvoleného názvu – riadok v rozpočte zatiaľ prázdny
    await expect(panel).toContainText('Riadok v rozpočte: —')
    await panel.getByLabel('Názov', { exact: true }).fill(nazov)
    // hlavička panelu ide hneď za názvom
    await expect(panel).toContainText(`Riadok v rozpočte: ${nazov}`)
    await panel.getByRole('tab', { name: 'Názov' }).click()
    await expect(panel.locator('[data-rz="nahlad-nazvu"]')).toHaveText(nazov)
    await expect(panel.locator('[data-rz="blok-nazvu-riadku"]')).toContainText('Prvý text ide za názvom dlaždice, kým ho nezmeníte.')
    await expect(panel.locator('[data-rz="blok-nazvu-riadku"]')).not.toContainText('Názov sa začína ako položka cenníka')
    await overBezPretecenia(page)
    await panel.getByRole('button', { name: 'Pridať dlaždicu' }).click()
    await expect(panelSpravy(page, 'Nová dlaždica')).toHaveCount(0)
    await expect(kartaDlazdice(page, nazov)).toBeVisible()

    // uložená šablóna: prvý text = názov dlaždice; ostatné dlaždice bez zmeny
    const po = await aktivnaDefinicia(KOD)
    const nova = po.definicia.kroky[0]!.dlazdice.find((d) => d.nazov === nazov)!
    expect(nova.nazovRiadku).toEqual([nazov])
    const bezNovej = { ...po.definicia, kroky: po.definicia.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.filter((d) => d.id !== nova.id) })) }
    expect(bezNovej.kroky).toEqual(pred.definicia.kroky)

    // nová zákazka: Rozpočet naživo s názvom dlaždice
    const id = await zalozZakazkuSMiestnostami(`${PREDPONA} zákazka`)
    await otvorZakazku(page, id)
    await otvorDynamicky(page, 1)
    await hlavickaDlazdice(page, nova.id).click()
    const r = await otvorRozpocet(page)
    await expect(r).toContainText(nazov)
    await expect(r).not.toContainText('Nová práca')
    expect(chyby).toEqual([])
  })

  test('C5 – nový krok bez sekcie: chyba pri poli, „Pridať krok“ nepustí; so sekciou sa uloží', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    await otvorStranku(page, ADRESA)
    await page.locator('[data-rz="novy-krok"]').click()
    const panel = panelSpravy(page, 'Nový krok')
    await expect(panel).toBeVisible()
    const sekcia = panel.getByLabel('Sekcia v rozpočte')
    await expect(sekcia).toHaveValue('')
    await expect(sekcia).toHaveAttribute('aria-invalid', 'true')
    await expect(panel.getByText('Vyberte sekciu, do ktorej pôjdu riadky dlaždíc kroku – bez nej sa krok neuloží.').first()).toBeVisible()
    await expect(panel.locator('[data-rz="chyby-definicie"]')).toContainText('Vyberte sekciu')
    const pridat = panel.getByRole('button', { name: 'Pridať krok' })
    await expect(pridat).toHaveAttribute('aria-disabled', 'true')
    // otázka ide za názvom
    await panel.getByLabel('Názov v páse krokov').fill(`${PREDPONA} Upratovanie`)
    await expect(panel.getByLabel('Otázka (nadpis kroku)')).toHaveValue(`${PREDPONA} Upratovanie?`)
    await overBezPretecenia(page)
    const ponuka = (await sekcia.locator('option').allTextContents()).filter((x) => x !== '— vyberte sekciu —')
    await sekcia.selectOption(ponuka[1]!)
    await expect(sekcia).not.toHaveAttribute('aria-invalid', 'true')
    await expect(panel.locator('[data-rz="chyby-definicie"]')).toHaveCount(0)
    await pridat.click()
    await expect(panelSpravy(page, 'Nový krok')).toHaveCount(0)
    const po = await aktivnaDefinicia(KOD)
    expect(po.definicia.kroky.at(-1)).toMatchObject({ nazov: `${PREDPONA} Upratovanie`, otazka: `${PREDPONA} Upratovanie?`, sekcia: ponuka[1] })
    expect(chyby).toEqual([])
  })

  test('C5 / B4 – nový parameter s cenou bez predvolenej voľby; nový odpočet bez dlaždice, popis za dlaždicou', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    await otvorStranku(page, ADRESA)
    const panel = await otvorPanelDlazdice(page, 'Maľba')

    await panel.getByRole('tab', { name: 'Parametre' }).click()
    const novy = panel.locator('[data-rz="novy-parameter"]')
    await novy.getByLabel('Druh', { exact: true }).selectOption('cena')
    await novy.getByLabel('Názov', { exact: true }).fill('Lesk K22')
    await novy.getByRole('button', { name: '+ Pridať parameter' }).click()
    const odtien = panel.locator('[data-parameter="Lesk K22"]')
    const predvolena = odtien.locator('[data-rz="predvolena-volba"]')
    await expect(predvolena).toHaveValue('')
    await expect(predvolena.locator('option:checked')).toHaveText('žiadna – vyberie rozpočtár')
    await expect(odtien).toContainText('Nič nie je vybrané – kým rozpočtár nevyberie, riadok s cenou podľa tejto voľby je bez ceny.')

    await panel.getByRole('tab', { name: 'Odpočty' }).click()
    const pocet = await panel.locator('[data-rz="odpocet"]').count()
    await panel.locator('[data-rz="pridat-odpocet"]').click()
    const odpocet = panel.locator('[data-rz="odpocet"]').nth(pocet)
    const dlazdica = odpocet.locator('[data-rz="dlazdica-odpoctu"]')
    await expect(dlazdica).toHaveValue('')
    await expect(dlazdica).toHaveAttribute('aria-invalid', 'true')
    await expect(odpocet).toContainText('Vyberte dlaždicu, ktorej plochu odpočet odpočíta.')
    await expect(odpocet).not.toContainText('Ktoré časti jej plochy')
    await expect(panel.getByRole('button', { name: 'Uložiť dlaždicu' })).toHaveAttribute('aria-disabled', 'true')
    await dlazdica.selectOption({ label: 'Stará omietka' })
    await expect(odpocet.locator('[data-rz="popis-odpoctu"]')).toHaveValue('stará omietka')
    // B4: zmena dlaždice zmení popis, kým ho Admin neprepíše
    await dlazdica.selectOption({ label: 'Dlažba' })
    await expect(odpocet.locator('[data-rz="popis-odpoctu"]')).toHaveValue('dlažba')
    await expect(odpocet.locator('p').first()).toContainText('− dlažba')
    await odpocet.locator('[data-rz="popis-odpoctu"]').fill('dlažba v kúpeľni')
    await dlazdica.selectOption({ label: 'Stará omietka' })
    await expect(odpocet.locator('[data-rz="popis-odpoctu"]')).toHaveValue('dlažba v kúpeľni')
    await overBezPretecenia(page)
    expect(chyby).toEqual([])
  })
})

test.describe('Admin – obrazovky', () => {
  test.use(prihlasenyAko('admin'))

  test('C10 – cenník: pri úzkej šírke predaj pod názvom položky, pri širokej nie; bez pretečenia', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorSpravu(page, 'cennik')
    await pockajNaHydrataciu(page)
    const riadok = page.locator('[data-rz="tabulka-cennika"] tbody tr[data-polozka]').filter({ has: page.locator('[data-rz="predaj-uzky"]') }).first()
    const predaj = riadok.locator('[data-rz="predaj-uzky"]')
    const uzke = (page.viewportSize()?.width ?? 1440) < 700
    if (uzke) {
      await expect(predaj).toBeVisible()
      expect(nb(await predaj.textContent())).toMatch(/^predaj \d[\d ]*,\d{2} € \/ \S+$/)
      // ten istý predaj ako v stĺpci Predaj / MJ (za posunom)
      const stlpec = nb(await riadok.locator('td').nth(3).textContent())
      expect(nb(await predaj.textContent())).toContain(stlpec.trim())
    } else {
      await expect(predaj).toBeHidden()
    }
    await overBezPretecenia(page)
    expect(chyby).toEqual([])
  })

  test('k21 C11 – AI a kredit: náklad mesiaca s rozpisom podľa účelu, celok = súčet častí', async ({ page }) => {
    const chyby = sledujChyby(page)
    await sDatabazou((db) =>
      db.execute(sql`insert into ai_spotreba (model, ucel, naklad_usd) values ('e2e-k22-b2', 'sprievodca', '0.2'), ('e2e-k22-b2', 'text_ponuky', '0.05'), ('e2e-k22-b2', 'agent', '0.02')`),
    )
    try {
      const riadky = await sDatabazou(async (db) =>
        (
          await db.execute<{ ucel: string; naklad: string }>(
            sql`select ucel, sum(naklad_usd)::text as naklad from ai_spotreba where kedy >= (date_trunc('month', now() at time zone 'Europe/Bratislava') at time zone 'Europe/Bratislava') group by ucel`,
          )
        ).rows.map((r) => ({ ucel: r.ucel, nakladUsd: r.naklad })),
      )
      const rozpis = rozpisNakladu(riadky)
      await otvorStranku(page, '/sprava/agent?zalozka=ai')
      await pockajNaHydrataciu(page)
      const veta = page.locator('[data-rz="statistika-agenta"] [data-rz="naklad-ai"]')
      await expect(veta).toHaveText(textNakladuAi(rozpis.spolu, rozpis))
      const text = nb(await veta.textContent())
      expect(text).toContain('sprievodca novej zákazky')
      expect(text).toContain('texty ponuky')
      expect(text).toContain('voľné príkazy agenta')
      expect(text).not.toContain('platí sa pri')
      expect(text).not.toMatch(/token|cache/i)
      await overBezPretecenia(page)
    } finally {
      await sDatabazou((db) => db.execute(sql`delete from ai_spotreba where model = 'e2e-k22-b2'`))
    }
    expect(chyby).toEqual([])
  })
})
