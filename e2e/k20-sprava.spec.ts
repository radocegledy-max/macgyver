import type { Locator, Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { prihlasenyAko } from './priprava/k4'
import { iba1440, otvorSpravu, overBezPretecenia, sDatabazou, sledujChyby, upracCennik, zalozPolozkuCennika } from './priprava/k4-sprava'
import { upracSkripty, zalozSkript } from './priprava/k10-agent'
import { zalohujSablonuAVypocet } from './priprava/k7-miestnosti'
import { expect, test } from './priprava/test'

/**
 * Správa – nálezy druhého prechodu očami (kolo k20, balík B3; docs/KOLO-K20.md §4):
 * - **C3** skript v Správe → Agent: práce kroku „Zvoliť N prác“ aj z detailov kroku (Silikónovanie), dve maľby
 *   odlíšené voľbami a miestnosťami, žiadny riadok „práca“ – práca, ktorú konfigurátor už neponúka, = štítok;
 * - **C7** Jednotky a miestnosti → Miestnosti: navrchu miestnosti s názvom bez technického kódu, značky ľudsky
 *   („mokrá miestnosť“, „vonkajšia“), kódy bez názvu zbalené pod „Kódy bez názvu (N)“; poradie miestností s názvom
 *   nepohne kódmi bez názvu;
 * - **C8** cenník a História zmien pri 1 024: tabuľka sa zmestí (Dodávateľ a Platí od pod názvom, Kto a Zákazka
 *   v iných stĺpcoch), pri 390 sa posúva s naznačeným pokračovaním vpravo, pri 1 440 všetky stĺpce;
 * - **C9** panel položky použitej v zákazkách: veta bez sľubu aktualizácie.
 * Desk 1 440, lap 1 024 a mobil 390 (toky iba 1 440); testovacie dáta po sebe uprace.
 */

const PREDPONA = 'E2E K20 Správa'
/** kód bez názvu (najviac 20 znakov; predpona `e2e` – obnova šablóny ho zmaže) */
const KOD_BEZ_NAZVU = 'e2e20'
const stav = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ }).first()
const sirka = (page: Page) => page.viewportSize()?.width ?? 0

/** Posuvná oblasť tabuľky: posúva sa (obsah je širší) a či je vpravo naznačené pokračovanie. */
async function posun(oblast: Locator): Promise<{ posuva: boolean; naznak: boolean }> {
  const posuva = await oblast.evaluate((el) => el.scrollWidth > el.clientWidth + 1)
  const naznak = (await oblast.locator('xpath=../..').locator('[data-rz="naznak-posunu"]').count()) > 0
  return { posuva, naznak }
}

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('C7 – miestnosti: s názvom navrchu bez technického kódu, značky ľudsky, kódy bez názvu zbalené na konci', async ({ page }, testInfo) => {
    const chyby = sledujChyby(page)
    const obnov = await zalohujSablonuAVypocet()
    const kod = `${KOD_BEZ_NAZVU}-${testInfo.project.name.slice(0, 4)}`
    try {
      // kód bez názvu (ako z Excelu) prvý v uloženom poradí
      await sDatabazou((db) => db.execute(sql`insert into sablona_miestnosti (kod, nazov, poradie) values (${kod}, '', -1)`))
      await otvorSpravu(page, 'ciselniky', '?zalozka=miestnosti')
      await pockajNaHydrataciu(page)
      const zoznam = page.getByRole('list', { name: 'Miestnosti', exact: true })
      const riadky = zoznam.locator(':scope > li')
      // navrchu iba miestnosti s názvom – žiadny kód bez názvu
      await expect(riadky.first()).toContainText('Obývačka')
      await expect(zoznam).not.toContainText(kod)
      await expect(zoznam).not.toContainText('bez názvu')
      // technický kód šablóny sa neukazuje (ani v popise tlačidla); značky ľudsky – uložené sa nemenia
      const obyvacka = riadky.filter({ hasText: 'Obývačka' })
      await expect(obyvacka).not.toContainText('obyvacka')
      await expect(obyvacka.getByRole('button', { name: 'Upraviť – Obývačka', exact: true })).toBeVisible()
      const kupelna = riadky.filter({ hasText: 'Kúpeľňa' })
      await expect(kupelna).toContainText('mokrá miestnosť')
      await expect(kupelna).toContainText('kúpeľňa')
      await expect(kupelna).not.toContainText(/\b(mokra|kupelna)\b/)
      await expect(riadky.filter({ hasText: 'Balkón' })).toContainText('vonkajšia')
      // kódy bez názvu sú zbalené pod zoznamom
      const rozbalenie = page.locator('[data-rz="kody-bez-nazvu"]').getByRole('button', { name: /^Kódy bez názvu \(\d+\)$/ })
      await expect(rozbalenie).toHaveAttribute('aria-expanded', 'false')
      await expect(page.getByRole('list', { name: 'Kódy bez názvu' })).toHaveCount(0)
      await rozbalenie.click()
      const kody = page.getByRole('list', { name: 'Kódy bez názvu' })
      await expect(kody).toContainText(kod)
      await overBezPretecenia(page)

      if (iba1440(testInfo.project.name)) {
        // poradie miestností s názvom: „Kuchyňa vyššie“ – kód bez názvu ostane v uloženom poradí prvý
        const nazvy = async () => (await riadky.locator('[data-hlavny]').allTextContents()).map((x) => x.trim())
        const pred = await nazvy()
        const druha = pred[1]!
        await zoznam.getByRole('button', { name: `Posunúť ${druha} vyššie` }).click()
        await expect.poll(nazvy).toEqual([druha, pred[0]!, ...pred.slice(2)])
        await expect(page.locator('[data-rz="zoznam-ciselnika"][aria-busy]')).toHaveCount(0)
        await expect
          .poll(() => sDatabazou(async (db) => (await db.execute<{ kod: string }>(sql`select kod from sablona_miestnosti order by poradie, kod limit 1`)).rows[0]?.kod))
          .toBe(kod)
        // úprava značiek: čip ľudsky, uloží sa značka
        await riadky.filter({ hasText: 'Balkón' }).getByRole('button', { name: 'Upraviť – Balkón' }).click()
        const f = page.getByRole('form', { name: 'Úprava miestnosti Balkón' })
        const znacky = f.getByRole('group', { name: 'Značky' })
        await expect(znacky.getByRole('checkbox', { name: 'vonkajšia' })).toBeChecked()
        await expect(znacky).toContainText('napríklad dlažbu do miestností so značkou „mokrá miestnosť“')
        await znacky.getByRole('checkbox', { name: 'mokrá miestnosť' }).check()
        await f.getByRole('button', { name: 'Uložiť' }).click()
        await expect(stav(page)).toContainText('Miestnosť „Balkón“ je uložená.')
        expect(await sDatabazou(async (db) => (await db.execute<{ znacky: string[] }>(sql`select znacky from sablona_miestnosti where nazov = 'Balkón'`)).rows[0]?.znacky)).toEqual(['vonkajsia', 'mokra'])
      }
      expect(chyby).toEqual([])
    } finally {
      await sDatabazou((db) => db.execute(sql`delete from sablona_miestnosti where kod = ${kod}`))
      await obnov()
    }
  })

  test('C3 – skript: práce aj z detailov kroku, dve maľby odlíšené, bez riadku „práca“', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'lap-1024', 'zoznam nezávisí od šírky – desk 1 440 a mobil 390')
    const chyby = sledujChyby(page)
    const nazov = `${PREDPONA} skript ${testInfo.project.name}`
    await upracSkripty(nazov)
    const id = await zalozSkript({
      nazov,
      kroky: [
        { druh: 'konfiguratory', kody: ['stavba-praca'] },
        {
          druh: 'rychlyStart',
          modul: 'stavba-praca',
          nazov: 'Stavba – práca',
          start: {
            druh: 'vyskyty',
            vyskyty: [
              { dlazdica: 'omietka', miestnosti: { druh: 'vsetky' }, parametre: {}, mnozstvo: null },
              { dlazdica: 'obklad', miestnosti: { druh: 'soZnackou', znacky: ['kupelna'] }, parametre: {}, mnozstvo: null },
              // dlaždica z detailov kroku Obklady
              { dlazdica: 'silikon', miestnosti: null, parametre: {}, mnozstvo: null },
              { dlazdica: 'malba', miestnosti: { druh: 'vsetky' }, parametre: {}, mnozstvo: null },
              { dlazdica: 'malba', miestnosti: { druh: 'prvaSoZnackou', znacka: 'obyvacka' }, parametre: { farba: 'far', rozsah: 'stena' }, mnozstvo: null },
              // dlaždica, ktorú konfigurátor už nemá
              { dlazdica: 'zrusena', miestnosti: null, parametre: {}, mnozstvo: null },
            ],
          },
        },
      ],
    })
    try {
      await otvorStranku(page, `/sprava/agent/${id}`)
      await expect(page.getByRole('heading', { level: 1, name: nazov })).toBeVisible()
      await pockajNaHydrataciu(page)
      const krok = page.getByRole('list', { name: 'Kroky skriptu' }).locator(':scope > li').nth(1)
      await expect(krok).toContainText('1 práca sa preskočí – konfigurátor ju už neponúka')
      await krok.getByRole('button', { name: 'Práce (5)' }).click()
      await expect(krok.locator('ul li')).toHaveText(['Stará omietka', 'Obklad stien', 'Silikónovanie', 'Maľba – Biela · celý byt', 'Maľba – Farebná · 1 stena · Obývačka'])
      await overBezPretecenia(page)
      expect(chyby).toEqual([])
    } finally {
      await upracSkripty(nazov)
    }
  })

  test('C8 – cenník: pri 1 024 sa tabuľka zmestí (Dodávateľ a Platí od pod názvom), pri 390 naznačený posun, pri 1 440 všetky stĺpce', async ({ page }, testInfo) => {
    const chyby = sledujChyby(page)
    const nazov = `${PREDPONA} ${testInfo.project.name} položka`
    await upracCennik(PREDPONA)
    await zalozPolozkuCennika(nazov, { modul: 'stavba-praca', nakup: '12' })
    try {
      await otvorSpravu(page, 'cennik', `?hladat=${encodeURIComponent(nazov)}`)
      await pockajNaHydrataciu(page)
      const tabulka = page.locator('[data-rz="tabulka-cennika"]')
      const riadok = tabulka.locator('tbody tr[data-polozka]').filter({ hasText: nazov })
      await expect(riadok).toBeVisible()
      const oblast = page.getByRole('region', { name: 'Tabuľka položiek cenníka' })
      const s = sirka(page)
      const pod = riadok.locator('[data-rz="dodavatel-a-platnost"]')
      if (s >= 1440) {
        await expect(tabulka.getByRole('columnheader', { name: 'Dodávateľ' })).toBeVisible()
        await expect(tabulka.getByRole('columnheader', { name: 'Platí od' })).toBeVisible()
        await expect(pod).toBeHidden()
        expect(await posun(oblast)).toEqual({ posuva: false, naznak: false })
      } else {
        await expect(tabulka.getByRole('columnheader', { name: 'Dodávateľ' })).toHaveCount(0)
        await expect(tabulka.getByRole('columnheader', { name: 'Platí od' })).toHaveCount(0)
        await expect(pod).toBeVisible()
        await expect(pod).toHaveText(/cena platí od 1\.\s1\.\s2026/)
        if (s >= 1000) expect(await posun(oblast)).toEqual({ posuva: false, naznak: false })
        else {
          expect(await posun(oblast)).toEqual({ posuva: true, naznak: true })
          // po posune na koniec náznak zmizne
          await oblast.evaluate((el) => el.scrollTo({ left: el.scrollWidth }))
          await expect(page.locator('[data-rz="naznak-posunu"]')).toHaveCount(0)
        }
      }
      await overBezPretecenia(page)
      expect(chyby).toEqual([])
    } finally {
      await upracCennik(PREDPONA)
    }
  })

  test('C8 – História zmien: pri 1 024 tri stĺpce bez posunu (kto pod časom, zákazka pod zmenou), pri 390 naznačený posun', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorSpravu(page, 'historia')
    await pockajNaHydrataciu(page)
    const tabulka = page.getByRole('table', { name: 'Zmeny' })
    await expect(tabulka.locator('tbody > tr').first()).toBeVisible()
    const oblast = page.getByRole('region', { name: 'Záznamy histórie' })
    const s = sirka(page)
    if (s >= 1440) {
      await expect(tabulka.getByRole('columnheader')).toHaveText(['Kedy', 'Kto', 'Zákazka', 'Čo', 'Zmena'])
      expect(await posun(oblast)).toEqual({ posuva: false, naznak: false })
    } else {
      await expect(tabulka.getByRole('columnheader')).toHaveText(['Kedy', 'Čo', 'Zmena'])
      // kto pod časom, zákazka (alebo „Správa“) pod tým, čo sa stalo – v prvom riadku viditeľne
      const prvy = tabulka.locator('tbody > tr').first()
      await expect(prvy.locator('td').first().locator('span.font-semibold').first()).toBeVisible()
      await expect(prvy.locator('td:visible')).toHaveCount(3)
      if (s >= 1000) expect(await posun(oblast)).toEqual({ posuva: false, naznak: false })
      else expect(await posun(oblast)).toEqual({ posuva: true, naznak: true })
    }
    await overBezPretecenia(page)
    expect(chyby).toEqual([])
  })

  test('C9 – položka použitá v zákazkách: veta bez sľubu aktualizácie', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'text nezávisí od šírky')
    const chyby = sledujChyby(page)
    const nazov = await sDatabazou(async (db) => (await db.execute<{ nazov: string }>(sql`select k.nazov from katalog_polozka k where exists (select 1 from polozka p where p.katalog_polozka_id = k.id) order by k.nazov limit 1`)).rows[0]?.nazov)
    expect(nazov, 'položka cenníka použitá v zákazke').toBeTruthy()
    await otvorSpravu(page, 'cennik', `?hladat=${encodeURIComponent(nazov!)}`)
    await pockajNaHydrataciu(page)
    await page.locator('[data-rz="tabulka-cennika"]').getByRole('button', { name: nazov!, exact: true }).first().click()
    const pouzitie = page.getByRole('dialog').locator('[data-rz="pouzitie-polozky"]')
    await expect(pouzitie).toContainText(/Použitá v \d+/)
    // k21 B2 / B3: pravda o cenách – riadok pridaný znova a „Načítať aktuálne ceny z cenníka“ v konfigurátore
    await expect(pouzitie.locator('[data-rz="ceny-v-zakazkach"]')).toHaveText(
      /^Zákazk(a si ceny nechá|y si ceny nechajú)\. Novú cenu dostane iba riadok, ktorý rozpočtár pridá znova, alebo celý konfigurátor cez ⋯ → Načítať aktuálne ceny z cenníka\.$/,
    )
    await expect(pouzitie).not.toContainText('aktualizuje')
    expect(chyby).toEqual([])
  })
})
