import { eq, isNotNull } from 'drizzle-orm'
import type { Locator, Page } from '@playwright/test'
import { konfiguratorDefinicia, nastavenieModulu } from '../lib/db/schema/index.ts'
import type { DefiniciaKonfiguratora, Dlazdica } from '../lib/kalkulacia/konfigurator/typy.ts'
import { MODULY } from '../lib/moduly.ts'
import { otvorStranku } from './priprava/hydratacia'
import { prihlasenyAko } from './priprava/k4'
import { overBezPretecenia, panelSpravy, sDatabazou, sledujChyby } from './priprava/k4-sprava'
import { aktivnaDefinicia, obnovDefiniciu, zalohaDefinicie, type ZalohaDefinicie } from './priprava/k7-sprava'
import { expect, test } from './priprava/test'

/**
 * Správa → Konfigurátory nad konfigurátormi 06 – 18 (kolo k17, balík B-spr – docs/KOLO-K17.md U1 – U22): každý
 * konfigurátor s definíciou otvorí Dlaždice a voľby bez chyby a bez vodorovného pretečenia; Réžia – „Kedy sa hodí
 * k zákazke“, frázy agenta (normalizované po opustení poľa), štart „Podľa zákazky“, súčty v hodinách a MJ vlastnej
 * činnosti; Vstavaný nábytok – „Kam pôjde text“, „× číslo pri veci“ s vetou, „okrem“, „+ Výrobok z cenníka“;
 * Svietidlá – karty veci s cenou za kus a prepojenie s „podľa miestnosti“; Cenník – štítok „príklad“ a vlastná
 * prirážka pri konfigurátoroch s predajom z cenníka. Definície sa po každom teste vrátia.
 */

const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const adresa = (kod: string) => `/sprava/konfiguratory/${kod}?zalozka=dlazdice`

/** Kódy konfigurátorov, ktoré majú v testovacej DB aktívnu definíciu, a ich definície. */
async function definicie(): Promise<Map<string, DefiniciaKonfiguratora>> {
  return sDatabazou(async (db) => {
    const riadky = await db
      .select({ kod: nastavenieModulu.modulKod, dokument: konfiguratorDefinicia.dokument })
      .from(nastavenieModulu)
      .innerJoin(konfiguratorDefinicia, eq(konfiguratorDefinicia.id, nastavenieModulu.definiciaId))
      .where(isNotNull(nastavenieModulu.definiciaId))
    return new Map(riadky.map((r) => [r.kod, r.dokument as unknown as DefiniciaKonfiguratora]))
  })
}

const dlazdice = (def: DefiniciaKonfiguratora): Dlazdica[] => def.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])])

async function otvorDlazdicu(page: Page, nazov: string): Promise<Locator> {
  await page.getByRole('button', { name: new RegExp(`^Upraviť dlaždicu ${nazov}`) }).first().click()
  const panel = panelSpravy(page, nazov)
  await expect(panel).toBeVisible()
  return panel
}

async function ulozDlazdicu(panel: Locator): Promise<void> {
  await panel.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
  await expect(panel.getByText(/^Dlaždica je uložená\./)).toBeVisible()
  await panel.getByRole('button', { name: 'Zavrieť' }).click()
  await expect(panel).toHaveCount(0)
}

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('každý konfigurátor s definíciou: Dlaždice a voľby s krokmi a štartmi, bez chyby a pretečenia', async ({ page }) => {
    test.setTimeout(240_000)
    const chyby = sledujChyby(page)
    const defs = await definicie()
    // všetky definičné balíky 06 – 18, ktoré sú v testovacej DB (01 – 05 sú overené v kolách k7 – k16)
    const kody = MODULY.filter((m) => m.cislo >= 6 && defs.has(m.kod)).map((m) => m.kod)
    expect(kody.length).toBeGreaterThan(0)
    for (const kod of kody) {
      const def = defs.get(kod)!
      await otvorStranku(page, adresa(kod))
      const editor = page.locator('[data-rz="dlazdice-a-volby"]')
      await expect(editor, kod).toBeVisible()
      for (const k of def.kroky) await expect(editor.locator(`[data-krok-id="${k.id}"]`), `${kod} · ${k.nazov}`).toBeVisible()
      for (const r of def.rychleStarty) await expect(editor.locator(`[data-start="${r.nazov}"]`), `${kod} · ${r.nazov}`).toBeVisible()
      await expect(page.locator('[data-rz="bez-definicie"]')).toHaveCount(0)
      await overBezPretecenia(page)
    }
    expect(chyby).toEqual([])
  })

  test.describe('úpravy', () => {
    let zalohy: ZalohaDefinicie[] = []
    test.afterEach(async () => {
      for (const z of zalohy) await obnovDefiniciu(z)
      zalohy = []
    })

    test('Réžia: kedy sa hodí k zákazke, frázy normalizované, štart „Podľa zákazky“, súčty v hodinách, MJ vlastnej činnosti', async ({ page }) => {
      iba1440()
      test.setTimeout(120_000)
      const chyby = sledujChyby(page)
      const kod = 'rezijne-naklady'
      zalohy.push(await zalohaDefinicie(kod))
      const def = (await aktivnaDefinicia(kod)).definicia
      const s = dlazdice(def).find((d) => d.kZakazke !== undefined && 'obsah' in d.kZakazke)!
      await otvorStranku(page, adresa(kod))
      // celá stránka: súčty v hodinách a MJ vlastnej činnosti
      await expect(page.locator('[data-rz="sucet-mnozstva-zaskrtnutie"]')).toBeChecked()
      await expect(page.locator('[data-rz="sucet-mnozstva"] select')).toHaveValue(def.sucetMnozstva!.mj)
      if (def.texty.mjVlastnej) await expect(page.locator('[data-rz="mj-vlastnej"]')).toHaveValue(def.texty.mjVlastnej)
      // štart „Podľa zákazky“ – bez sumy, panel s vetou
      const start = def.rychleStarty.find((r) => r.podlaZakazky)!
      await expect(page.locator(`[data-start="${start.nazov}"] [data-rz="nahlad-startu"]`)).toHaveText('Závisí od zákazky – v náhľade sa neráta')
      await page.getByRole('button', { name: `Upraviť rýchly štart ${start.nazov}` }).click()
      const ps = page.locator('[data-rz="panel-startu"]')
      await expect(ps.locator('[data-rz="podla-zakazky-zaskrtnutie"] input')).toBeChecked()
      await expect(ps.locator('[data-rz="vyskyty-startu"]')).toHaveCount(0)
      await expect(ps.locator('[data-rz="frazy-startu"]')).toHaveValue((start.frazy ?? []).join(', '))
      await ps.getByRole('button', { name: 'Zavrieť' }).click()

      // dlaždica s väzbou: veta, zmena na „ku každej zákazke“, frázy
      const panel = await otvorDlazdicu(page, s.nazov)
      const vazba = panel.locator('[data-rz="vazba-na-zakazku"]')
      await expect(vazba.locator('[data-rz="veta-vazby"]')).toContainText('Hodí sa, keď je v zákazke:')
      await expect(vazba.locator('[data-rz="obsah-vazby"]').first()).toBeVisible()
      await vazba.locator('[data-rz="druh-vazby"]').selectOption('vzdy')
      await expect(vazba.locator('[data-rz="veta-vazby"]')).toContainText('Hodí sa ku každej zákazke')
      const frazy = panel.locator('[data-rz="frazy-dlazdice"]')
      await frazy.fill('Dohľad NA STAVBE, dohľad na stavbe')
      await frazy.blur()
      await expect(frazy).toHaveValue('dohlad na stavbe')
      await overBezPretecenia(page)
      await ulozDlazdicu(panel)
      const po = dlazdice((await aktivnaDefinicia(kod)).definicia).find((d) => d.id === s.id)!
      expect(po.kZakazke).toEqual({ vzdy: true })
      expect(po.frazy).toEqual(['dohlad na stavbe'])
      expect(chyby).toEqual([])
    })

    test('Vstavaný nábytok: kam pôjde text, × číslo pri veci s vetou, „okrem“ pri mieste kusu', async ({ page }) => {
      iba1440()
      test.setTimeout(120_000)
      const chyby = sledujChyby(page)
      const kod = 'vstavany-nabytok'
      zalohy.push(await zalohaDefinicie(kod))
      const def = (await aktivnaDefinicia(kod)).definicia
      const linka = dlazdice(def).find((d) => d.parametre.some((p) => p.typ === 'text' && p.udaj) && d.sucasti.some((x) => x.mnozstvo.druh === 'hlavne' && x.mnozstvo.zParametra))!
      const text = linka.parametre.find((p) => p.typ === 'text' && p.udaj)!
      const sucast = linka.sucasti.find((x) => x.mnozstvo.druh === 'hlavne' && x.mnozstvo.zParametra)!
      await otvorStranku(page, adresa(kod))
      const panel = await otvorDlazdicu(page, linka.nazov)
      // Základ: miesto prvého kusu s „okrem“ (ak ho vec má)
      if (linka.mnozstvo.druh === 'kusyVMiestnostiach' && linka.mnozstvo.predvolene.some((k) => 'znacka' in k)) await expect(panel.locator('[data-rz="okrem-miesta"]').first()).toBeVisible()
      // Parametre: text do „Materiál / popis“ → do „Výrobca“
      await panel.getByRole('tab', { name: 'Parametre' }).click()
      const p = panel.locator(`[data-parameter="${text.nazov}"]`)
      await p.getByRole('button', { name: new RegExp(`^${text.nazov}`) }).click()
      const udaj = p.locator('[data-rz="udaj-textu"] select').first()
      await expect(udaj).toHaveValue('popis')
      await udaj.selectOption('vyrobca')
      // Z čoho sa skladá: násobok číslom a veta náhľadu
      await panel.getByRole('tab', { name: 'Z čoho sa skladá' }).click()
      const r = panel.locator(`[data-sucast="${sucast.nazov}"]`)
      await r.getByRole('button', { name: new RegExp(`^${sucast.nazov}`) }).click()
      await expect(r.locator('[data-rz="z-parametra"] select')).toHaveValue((sucast.mnozstvo as { zParametra: string }).zParametra)
      await expect(r.locator('[data-rz="nahlad-z-parametra"]')).toContainText(/^2\skusy × /)
      await overBezPretecenia(page)
      await ulozDlazdicu(panel)
      const po = dlazdice((await aktivnaDefinicia(kod)).definicia).find((d) => d.id === linka.id)!
      expect(po.parametre.find((x) => x.id === text.id)).toMatchObject({ udaj: { pole: 'vyrobca' } })
      expect(chyby).toEqual([])
    })

    test('Svietidlá: karty veci s cenou za kus, prepojenie s pravidlom podľa miestnosti', async ({ page }) => {
      iba1440()
      test.setTimeout(120_000)
      const chyby = sledujChyby(page)
      const kod = 'svietidla'
      zalohy.push(await zalohaDefinicie(kod))
      const def = (await aktivnaDefinicia(kod)).definicia
      const sv = dlazdice(def).find((d) => d.kartyVolieb && d.prepojenie?.podlaMiestnosti)!
      await otvorStranku(page, adresa(kod))
      const karty = page.locator(`[data-dlazdica-kariet="${sv.id}"]`)
      await expect(karty.locator('[data-rz="cena-karty"]').first()).toContainText(/za kus|bez ceny/)
      await expect(karty).not.toContainText('Neráta sa do podložky')
      const panel = await otvorDlazdicu(page, sv.nazov)
      await panel.getByRole('tab', { name: 'Návrhy' }).click()
      const pm = panel.locator('[data-rz="podla-miestnosti"]')
      const pred = await pm.locator('[data-rz="pravidlo-miestnosti"]').count()
      expect(pred).toBe(sv.prepojenie!.podlaMiestnosti!.length)
      await pm.locator('[data-rz="pridat-pravidlo-miestnosti"]').click()
      await expect(pm.locator('[data-rz="pravidlo-miestnosti"]')).toHaveCount(pred + 1)
      await expect(panel.locator('[data-rz="nahlad-prepojenia"]')).toBeVisible()
      await overBezPretecenia(page)
      await ulozDlazdicu(panel)
      const po = dlazdice((await aktivnaDefinicia(kod)).definicia).find((d) => d.id === sv.id)!
      expect(po.prepojenie?.podlaMiestnosti).toHaveLength(pred + 1)
      expect(chyby).toEqual([])
    })
  })

  test('Cenník: štítok „príklad“ pri cene z ukážky konfigurátora a vlastná prirážka pri predaji z cenníka', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    await otvorStranku(page, '/sprava/cennik?modul=vstavany-nabytok')
    const stitok = page.locator('[data-rz="stitok-priklad"]').first()
    await expect(stitok).toBeVisible()
    await expect(stitok).toHaveText('príklad')
    // položka s príkladom: panel ukáže „príklad – overte“ a vlastnú prirážku (13 predáva podľa cenníka)
    await page.locator('tr', { has: stitok }).first().getByRole('button').first().click()
    const panel = page.getByRole('dialog')
    await expect(panel.locator('[data-rz="suhrn-ceny"] [data-rz="stitok-priklad"]')).toHaveText('príklad – overte')
    await expect(panel.locator('[data-rz="prirazka-polozky"]')).toBeVisible()
    await overBezPretecenia(page)
    expect(chyby).toEqual([])
  })
})

test.describe('Rozpočtár', () => {
  test.use(prihlasenyAko('rozpoctar'))
  test('editor Dlaždíc a volieb nevidí', async ({ page }) => {
    iba1440()
    await otvorStranku(page, adresa('rezijne-naklady'))
    await expect(page.locator('[data-rz="dlazdice-a-volby"]')).toHaveCount(0)
  })
})
