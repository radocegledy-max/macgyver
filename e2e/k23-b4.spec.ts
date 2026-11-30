import { sql } from 'drizzle-orm'
import type { Page } from '@playwright/test'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { prihlasenyAko, upracZakazky, zalozZakazku } from './priprava/k4'
import { otvorPonuku, textPdf } from './priprava/k4-ponuka'
import { datumOd, fd, otvorSpravu, overBezPretecenia, panelSpravy, sDatabazou, sledujChyby, textBezNb, upracCennik, zalozPolozkuCennika, znackaTestu } from './priprava/k4-sprava'
import { nastavVolbyModulu, upracK7, zalozZakazkuSMiestnostami } from './priprava/k7'
import { obnovDefiniciu, zalohaDefinicie } from './priprava/k7-sprava'
import { expect, test } from './priprava/test'

/**
 * Správa – kolo k23, balík B4 (docs/KOLO-K23.md R8):
 * - **b-B4** uloženie ceny povie, ktorých rozpracovaných zákaziek sa týka, a má „Vrátiť“ (doterajšia cena platí znova);
 * - **b-B1** náhľad importu ukáže predaj pred a po (vlastná prirážka) a povie, že „Predaj / MJ“ zo súboru sa neimportuje;
 * - **b-A1** starý export (staršie „Platí od“) je v Zmenených, cena platí od dnes s vetou „v súbore je staršia cena“;
 *   „Vrátiť import“ vráti cenník ako pred importom (história cien bez ceny importu);
 * - **b-A2** premenovaná sekcia ponuky je aj v kroku „Na záver“ (nová revízia definície) – PDF novej zákazky má nové meno
 *   na mieste podľa šablóny, stará zákazka staré.
 * Desk 1 440 a mobil 390; testovacie dáta (cenník, zákazky, definícia 01 a sekcia) po sebe uprace.
 */

const PREDPONA = 'E2E K23 B4'
const NOVA_SEKCIA = 'Upratovanie a doprava'
const STARA_SEKCIA = 'Ostatné práce'

/** Nákup / MJ ceny položky platnej dnes a celá história (dátum, nákup, zdroj) z DB. */
async function cenyPolozky(id: string): Promise<{ platny: string; historia: string[][] }> {
  return sDatabazou(async (db) => {
    const r = await db.execute<{ d: string; n: string; z: string }>(
      sql`select platnost_od::text d, nakup_mj::text n, zdroj::text z from katalog_cena where katalog_polozka_id = ${id} order by platnost_od desc, vytvorene desc, id desc`,
    )
    const dnes = datumOd(0)
    const platny = r.rows.find((x) => x.d <= dnes)?.n ?? ''
    return { platny, historia: r.rows.map((x) => [x.d, x.n, x.z]).sort((a, b) => a.join().localeCompare(b.join())) }
  })
}

/** Rozbalí „Zmeniť cenu“ v paneli položky. */
async function rozbalCenu(page: Page, nazov: string) {
  const t = panelSpravy(page, nazov).getByRole('button', { name: /^(Zmeniť|Doplniť) cenu/ })
  if ((await t.getAttribute('aria-expanded')) !== 'true') await t.click()
}

async function otvorImport(page: Page) {
  await page.getByRole('button', { name: 'Import a export' }).click()
  await page.getByRole('menuitem', { name: 'Importovať z Excelu alebo CSV…' }).click()
  return panelSpravy(page, 'Import z Excelu alebo CSV')
}

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test.afterEach(async () => {
    await upracZakazky(PREDPONA)
    await upracCennik(PREDPONA)
  })

  test('b-B4, b-B1, b-A1 – cena s „koho sa týka“ a Vrátiť, predaj v náhľade importu, starý export a Vrátiť import', async ({ page }, testInfo) => {
    test.slow()
    const chyby = sledujChyby(page)
    const tag = znackaTestu(testInfo.project.name)
    const nazov = `${PREDPONA} Okno ${tag}`
    const id = await zalozPolozkuCennika(nazov, { modul: 'okna', nakup: '520' })
    // 07 Okná predáva podľa cenníka – vlastná prirážka položky 14 %
    await sDatabazou((db) => db.execute(sql`update katalog_polozka set vlastna_prirazka = 0.14 where id = ${id}`))
    // rozpracovaná zákazka, v ktorej je položka
    const zakazka = `${PREDPONA} R ${tag}`
    const zakazkaId = await zalozZakazku(zakazka, { vzor: true })
    await sDatabazou((db) =>
      db.execute(sql`update polozka set katalog_polozka_id = ${id} where id = (
        select p.id from polozka p join modul m on m.id = p.modul_id join verzia_rozpoctu v on v.id = m.verzia_id where v.zakazka_id = ${zakazkaId} order by p.id limit 1)`),
    )
    const dnes = fd(datumOd(0))

    // 1. uloženie ceny: koho sa týka + Vrátiť (b-B4)
    await otvorSpravu(page, 'cennik', `?hladat=${encodeURIComponent(tag)}&polozka=${id}`)
    await pockajNaHydrataciu(page)
    const p = panelSpravy(page, nazov)
    await expect(p).toBeVisible()
    await rozbalCenu(page, nazov)
    await p.getByLabel('Nákup / m²', { exact: true }).fill('540')
    await p.getByRole('button', { name: 'Uložiť cenu' }).click()
    const stavCeny = p.locator('[data-rz="nova-cena"] [role="status"]')
    await expect(stavCeny).toContainText(`Nová cena je uložená a platí od ${dnes}. Položka je v 1 rozpracovanej zákazke: ${zakazka} – tá si doterajšiu cenu nechá, kým ju rozpočtár nenačíta.`)
    await overBezPretecenia(page)
    await stavCeny.getByRole('button', { name: 'Vrátiť' }).click()
    await expect(stavCeny).toHaveText('Nová cena je vrátená – platí doterajšia.')
    expect((await cenyPolozky(id)).platny).toBe('520.0000')
    expect(await textBezNb(p.locator('[data-rz="suhrn-ceny"]'))).toContain('592,80 €')
    await p.getByRole('button', { name: 'Zavrieť' }).click()
    await expect(p).toBeHidden()

    // 2. import upraveného exportu: nákup 560, „Predaj / MJ“ 650 – predaj pred a po, veta o stĺpci (b-B1)
    let imp = await otvorImport(page)
    await imp.getByLabel('Súbor cenníka').setInputFiles({ name: 'cennik-upraveny.csv', mimeType: 'text/csv', buffer: Buffer.from(`Názov;Konfigurátor;MJ;Nákup / MJ;Predaj / MJ\r\n${nazov};Okná;m2;560;650\r\n`) })
    let nahlad = imp.locator('[data-rz="nahlad-importu"]')
    await expect(nahlad.locator('[data-pocet="zmenene"] dd')).toHaveText('1')
    expect(await textBezNb(nahlad.locator('[data-rz="predaj-importu"]'))).toMatch(/^Predaj \/ MJ:\s*592,80 €\s*→\s*na\s*638,40 €$/)
    expect(await textBezNb(nahlad.locator('[data-rz="predaj-zo-suboru"]'))).toBe(
      `Predaj sa počíta z nákupu a prirážky – stĺpec Predaj / MJ sa neimportuje (${nazov}: v súbore 650,00 €, bude 638,40 €).`,
    )
    await overBezPretecenia(page)
    await nahlad.getByRole('button', { name: 'Použiť import' }).click()
    let vysledok = imp.locator('[data-rz="vysledok-importu"]')
    await expect(vysledok.getByRole('status')).toHaveText(/^Import je hotový: 1\szmenená položka, 1\snová cena\.$/)
    await expect(vysledok.locator('[data-rz="zakazky-importu"]')).toHaveText(`Položky sú v 1 rozpracovanej zákazke: ${zakazka} – tá si doterajšie ceny nechá, kým ich rozpočtár nenačíta.`)
    expect((await cenyPolozky(id)).platny).toBe('560.0000')

    // 3. starý export (b-A1): „Platí od“ 1. 1. 2026 a cena spred zmeny – Zmenené, od dnes, veta; potom Vrátiť import (b-B4)
    await vysledok.getByRole('button', { name: 'Importovať ďalší súbor' }).click()
    await imp.getByLabel('Súbor cenníka').setInputFiles({ name: 'cennik-stary.csv', mimeType: 'text/csv', buffer: Buffer.from(`Názov;Konfigurátor;MJ;Nákup / MJ;Platí od\r\n${nazov};Okná;m2;520;2026-01-01\r\n`) })
    nahlad = imp.locator('[data-rz="nahlad-importu"]')
    await expect(nahlad.locator('[data-pocet="zmenene"] dd')).toHaveText('1')
    await expect(nahlad.locator('[data-pocet="bez-zmeny"] dd')).toHaveText('0')
    const zmenene = await textBezNb(nahlad.locator('[data-rz="import-zmenene"]'))
    expect(zmenene).toMatch(new RegExp(`Cena \\(od ${dnes.replace(/\./g, '\\.')}\\):\\s*nákup 560,00 €\\s*→\\s*na\\s*nákup 520,00 €`))
    expect(zmenene).toContain('V súbore je staršia cena (platí od 1. 1. 2026) – nahradí dnešnú.')
    expect(zmenene).toMatch(/Predaj \/ MJ:\s*638,40 €\s*→\s*na\s*592,80 €/)
    await nahlad.getByRole('button', { name: 'Použiť import' }).click()
    vysledok = imp.locator('[data-rz="vysledok-importu"]')
    await expect(vysledok.getByRole('status')).toHaveText(/^Import je hotový: 1\szmenená položka, 1\snová cena\.$/)
    expect((await cenyPolozky(id)).platny).toBe('520.0000')
    await overBezPretecenia(page)
    await vysledok.getByRole('button', { name: 'Vrátiť import' }).click()
    await expect(vysledok.getByRole('status')).toHaveText('Import je vrátený – cenník je ako pred ním.')
    await expect(vysledok.getByRole('button', { name: 'Vrátiť import' })).toHaveCount(0)
    // cenník ako pred importom; história pravdivá: 1. 1. 2026 (pôvodná), dnes 560 (prvý import) – ceny vrátené zmizli
    const c = await cenyPolozky(id)
    expect(c.platny).toBe('560.0000')
    expect(c.historia).toEqual(
      [
        ['2026-01-01', '520.0000', 'rucne'],
        [datumOd(0), '560.0000', 'import'],
      ].sort((a, b) => a.join().localeCompare(b.join())),
    )
    imp = panelSpravy(page, 'Import z Excelu alebo CSV')
    await expect(imp).toBeVisible()
    expect(chyby).toEqual([])
  })

  test('b-A2 – premenovaná sekcia je aj v kroku Na záver: PDF novej zákazky má nové meno na mieste šablóny, stará zákazka staré', async ({ page }, testInfo) => {
    test.slow()
    const chyby = sledujChyby(page)
    const tag = znackaTestu(testInfo.project.name)
    const zaloha = await zalohaDefinicie('stavba-praca')
    const stara = await zalozZakazkuSMiestnostami(`${PREDPONA} stará ${tag}`)
    await nastavVolbyModulu(stara, 'stavba-praca', 'kompletna')
    try {
      await otvorStranku(page, '/sprava/konfiguratory/stavba-praca?zalozka=kroky')
      await pockajNaHydrataciu(page)
      const sekcie = page.locator('[data-rz="kroky-konfiguratora"]')
      await sekcie.getByRole('button', { name: `Upraviť – ${STARA_SEKCIA}` }).click()
      const forma = page.getByRole('form', { name: `Úprava sekcie ${STARA_SEKCIA}` })
      await forma.getByLabel('Názov sekcie').fill(NOVA_SEKCIA)
      await forma.getByRole('button', { name: 'Uložiť' }).click()
      const oznam = page.getByRole('status').filter({ hasText: `Sekcia je uložená ako „${NOVA_SEKCIA}“.` })
      await expect(oznam).toBeVisible()
      expect(await textBezNb(oznam)).toMatch(/V cenníku sa premenovala pri \d+ položk\S+ a v Stavbe – práca v kroku Na záver\.$/)
      await overBezPretecenia(page)

      // Dlaždice a voľby: krok Na záver posiela riadky do novej sekcie
      await otvorStranku(page, '/sprava/konfiguratory/stavba-praca?zalozka=dlazdice')
      await pockajNaHydrataciu(page)
      await expect(page.getByRole('main')).toContainText(`· sekcia ${NOVA_SEKCIA}`)
      await expect(page.getByRole('main')).not.toContainText(`· sekcia ${STARA_SEKCIA}`)

      // nová zákazka: PDF s novým menom pred sekciou, ktorá je v šablóne za ňou; stará zákazka ostala
      const poradie = await sDatabazou(async (db) =>
        (await db.execute<{ nazov: string }>(sql`select nazov from sablona_sekcie where modul_kod = 'stavba-praca' and aktivna order by poradie, nazov`)).rows.map((r) => r.nazov),
      )
      const za = poradie[poradie.indexOf(NOVA_SEKCIA) + 1]
      const nova = await zalozZakazkuSMiestnostami(`${PREDPONA} nová ${tag}`)
      await nastavVolbyModulu(nova, 'stavba-praca', 'kompletna')
      await otvorPonuku(page, nova)
      const pdfNovej = await textPdf(page, '/api/export/pdf')
      expect(pdfNovej).toContain(NOVA_SEKCIA)
      expect(pdfNovej).not.toContain(STARA_SEKCIA)
      if (za && pdfNovej.includes(za)) expect(pdfNovej.indexOf(NOVA_SEKCIA)).toBeLessThan(pdfNovej.indexOf(za))
      await otvorPonuku(page, stara)
      const pdfStarej = await textPdf(page, '/api/export/pdf')
      expect(pdfStarej).toContain(STARA_SEKCIA)
      expect(pdfStarej).not.toContain(NOVA_SEKCIA)
      expect(chyby).toEqual([])
    } finally {
      // najprv zákazky (pripínajú revízie), potom sekcia a definícia
      await upracK7(PREDPONA)
      await sDatabazou(async (db) => {
        await db.execute(sql`update sablona_sekcie set nazov = ${STARA_SEKCIA} where modul_kod = 'stavba-praca' and nazov = ${NOVA_SEKCIA}`)
        await db.execute(sql`update katalog_polozka set sekcia = ${STARA_SEKCIA} where modul_kod = 'stavba-praca' and sekcia = ${NOVA_SEKCIA}`)
      })
      await obnovDefiniciu(zaloha)
    }
  })
})
