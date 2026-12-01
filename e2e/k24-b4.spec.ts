import { sql } from 'drizzle-orm'
import type { Page } from '@playwright/test'
import { katalogyDlazdicDefinicie } from '../lib/agent/zvyklosti.ts'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { prihlasenyAko, upracZakazky, zalozZakazku } from './priprava/k4'
import { otvorSpravu, overBezPretecenia, panelSpravy, sDatabazou, sledujChyby, textBezNb, upracCennik, znackaTestu } from './priprava/k4-sprava'
import { upracSkripty } from './priprava/k10-agent-zaklad'
import { firmaZDb, nastavPlatitela } from './priprava/k10-firmy'
import { aktivnaDefinicia, obnovDefiniciu, zalohaDefinicie } from './priprava/k7-sprava'
import { idPredvolenejFirmy, udajeFirmy } from './priprava/k9-firmy'
import { expect, test } from './priprava/test'

/**
 * Ostatná Správa – kolo k24, balík B4 (docs/KOLO-K24.md R7, §4):
 * - **b-A3** sekcia, do ktorej posiela riadky dlaždica, sa v editore nedá zmazať – veta ju menuje, odkaz do Dlaždíc a volieb;
 * - **b-A4** text pri Deaktivovať a oznam povedia, ktoré dlaždice do sekcie posielajú riadky a že bude na konci ponuky;
 * - **b-A5** Zvyklosti nenavrhnú skript z položiek dlaždíc (Kovovýroba, Okná, Stavba – práca); prijatý skript zo
 *   zvyklosti s nimi to povie na karte kroku;
 * - **b-B4, b-C6, b-B5** surový CSV dodávateľa s „Konfigurátor 09“, „Zľava %“ a budúcim „Platí od“ – náhľad;
 * - **b-C7** chybný riadok nezhodí platný zdvojený;
 * - **b-C8** uloženie Platiteľa DPH povie rozpracované zákazky a „Vrátiť“ vráti predošlé údaje.
 * Desk 1 440, lap 1 024 a mobil 390; testovacie dáta (cenník, zákazky, definícia 01, sekcie, návrhy, skripty, firma)
 * po sebe uprace.
 */

const PREDPONA = 'E2E K24 B4'

async function otvorImport(page: Page) {
  await page.getByRole('button', { name: 'Import a export' }).click()
  await page.getByRole('menuitem', { name: 'Importovať z Excelu alebo CSV…' }).click()
  return panelSpravy(page, 'Import z Excelu alebo CSV')
}

/** Aktívnej definícii 01 dá dlaždica `dlazdica` sekciu `sekcia` (priamo v DB – zálohu vráti `obnovDefiniciu`). */
async function nastavSekciuDlazdice(dlazdica: string, sekcia: string): Promise<void> {
  const a = await aktivnaDefinicia('stavba-praca')
  const kroky = a.definicia.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((d) => (d.id === dlazdica ? { ...d, sekcia } : d)) }))
  await sDatabazou((db) => db.execute(sql`update konfigurator_definicia set dokument = ${JSON.stringify({ ...a.definicia, kroky })}::jsonb where id = ${a.id}`))
}

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test.afterEach(async () => {
    await upracZakazky(PREDPONA)
    await upracCennik(PREDPONA)
  })

  test('b-A3, b-A4 – sekcia používaná dlaždicou sa nezmaže (veta, odkaz); deaktivácia povie pravdu', async ({ page }, testInfo) => {
    test.slow()
    const chyby = sledujChyby(page)
    const sekcia = `${PREDPONA} Doprava ${znackaTestu(testInfo.project.name)}`
    const zaloha = await zalohaDefinicie('stavba-praca')
    try {
      await sDatabazou((db) =>
        db.execute(sql`insert into sablona_sekcie (modul_kod, nazov, poradie) select 'stavba-praca', ${sekcia}, coalesce(max(poradie), 0) + 1 from sablona_sekcie where modul_kod = 'stavba-praca'`),
      )
      await nastavSekciuDlazdice('kontajner', sekcia)
      await otvorStranku(page, '/sprava/konfiguratory/stavba-praca?zalozka=kroky')
      await pockajNaHydrataciu(page)
      const zoznam = page.locator('[data-rz="kroky-konfiguratora"]')

      // b-A3: Zmazať sa neponúkne, veta menuje dlaždicu, odkaz do Dlaždíc a volieb na jej krok
      await zoznam.getByRole('button', { name: `Upraviť – ${sekcia}` }).click()
      const riadok = page.locator(`li:has(form[aria-label="Úprava sekcie ${sekcia}"])`)
      await expect(riadok.getByRole('form', { name: `Úprava sekcie ${sekcia}` })).toBeVisible()
      await expect(riadok.getByRole('button', { name: 'Zmazať', exact: true })).toHaveCount(0)
      const bez = riadok.locator('[data-rz="bez-zmazania"]')
      await expect(bez).toContainText('Dlaždica „Kontajner na odpad“ posiela riadky do tejto sekcie – zmeňte jej sekciu v Dlaždiciach a voľbách.')
      await expect(riadok).toContainText('Dlaždica „Kontajner na odpad“ do nej posiela riadky – neaktívna bude v nových zákazkách s jej riadkami na konci ponuky, kým jej sekciu nezmeníte.')
      const odkaz = bez.getByRole('link', { name: 'Otvoriť Dlaždice a voľby' })
      await expect(odkaz).toHaveAttribute('href', /^\/sprava\/konfiguratory\/stavba-praca\?zalozka=dlazdice&krok=/)
      await overBezPretecenia(page)

      // b-A4: Montáž doplnkov – Vešiak a Garniža do nej posielajú riadky; deaktivácia to povie aj v ozname
      await zoznam.getByRole('button', { name: 'Upraviť – Montáž doplnkov' }).click()
      const doplnky = page.locator('li:has(form[aria-label="Úprava sekcie Montáž doplnkov"])')
      const veta = await textBezNb(doplnky)
      expect(veta).toMatch(/„Vešiak na uteráky“/)
      expect(veta).toMatch(/„Garniža“/)
      expect(veta).toContain('do nej posielajú riadky – neaktívna bude v nových zákazkách s ich riadkami na konci ponuky, kým im sekciu nezmeníte. Položky cenníka v nej ostanú.')
      await doplnky.getByRole('button', { name: 'Deaktivovať' }).click()
      const oznam = page.getByRole('status').filter({ hasText: 'Sekcia „Montáž doplnkov“ je deaktivovaná.' })
      await expect(oznam).toContainText('V nových zákazkách bude na konci ponuky s riadkami, ktoré do nej posielajú')
      await expect(oznam).toContainText('– kým im sekciu nezmeníte.')
      await overBezPretecenia(page)
      // späť aktívna (editor ostal otvorený)
      await doplnky.getByRole('button', { name: 'Aktivovať' }).click()
      await expect(page.getByRole('status').filter({ hasText: 'Sekcia „Montáž doplnkov“ je znova aktívna.' })).toBeVisible()

      // odkaz otvorí Dlaždice a voľby
      await zoznam.getByRole('button', { name: `Upraviť – ${sekcia}` }).click()
      await page.locator('[data-rz="odkaz-pouzitia-sekcie"]').click()
      await expect(page).toHaveURL(/zalozka=dlazdice&krok=/)
      expect(chyby).toEqual([])
    } finally {
      await sDatabazou(async (db) => {
        await db.execute(sql`delete from sablona_sekcie where modul_kod = 'stavba-praca' and nazov = ${sekcia}`)
        await db.execute(sql`update sablona_sekcie set aktivna = true where modul_kod = 'stavba-praca' and nazov = 'Montáž doplnkov'`)
      })
      await obnovDefiniciu(zaloha)
    }
  })

  test('b-A5 – Zvyklosti nenavrhnú skript z položiek dlaždíc; skript zo zvyklosti s nimi to povie', async ({ page }, testInfo) => {
    test.slow()
    const chyby = sledujChyby(page)
    const tag = znackaTestu(testInfo.project.name)
    const skript = `${PREDPONA} skript ${tag}`
    const zaciatok = new Date()
    try {
      // tri odoslané kópie vzoru (ako prechod P6b)
      for (const i of [1, 2, 3]) {
        const id = await zalozZakazku(`${PREDPONA} V${i} ${tag}`, { vzor: true })
        await sDatabazou((db) => db.execute(sql`update verzia_rozpoctu set stav = 'odoslana', uzamknuta_kedy = now() where zakazka_id = ${id}`))
      }
      await otvorSpravu(page, 'agent', '?zalozka=zvyklosti')
      await pockajNaHydrataciu(page)
      await page.locator('[data-rz="prepocitat"]').click()
      await expect(page.getByRole('status').filter({ hasText: /^Prepočítané/ })).toBeVisible()
      const navrhy = page.locator('[data-rz="navrhy-zvyklosti"]')
      await expect(navrhy.locator('[data-navrh="skript"]').first()).toBeVisible()
      for (const k of ['Kovovýroba', 'Okná', 'Stavba – práca']) await expect(navrhy.getByText(`Nový skript: Zvyčajné položky – ${k}`, { exact: true })).toHaveCount(0)
      await overBezPretecenia(page)

      // starší prijatý skript zo zvyklosti z položiek dlaždíc Kovovýroby – karta kroku to povie
      const def = await aktivnaDefinicia('kovovyroba')
      const ids = katalogyDlazdicDefinicie(def.definicia).slice(0, 2)
      const polozky = await sDatabazou(async (db) => (await db.execute<{ id: string; nazov: string }>(sql`select id, nazov from katalog_polozka where id in ${sql.raw(`('${ids.join("','")}')`)}`)).rows)
      const kroky = [
        { druh: 'konfiguratory', kody: ['kovovyroba'] },
        { druh: 'polozky', modul: 'kovovyroba', polozky: polozky.map((p) => ({ katalogPolozkaId: p.id, nazov: p.nazov, pravidlo: { druh: 'cennik' } })) },
      ]
      const idSkriptu = await sDatabazou(
        async (db) =>
          (await db.execute<{ id: string }>(sql`insert into agent_skript (nazov, popis, frazy, kroky, aktivny, povod) values (${skript}, '', '{}', ${JSON.stringify(kroky)}::jsonb, true, 'zvyklost') returning id`)).rows[0]!.id,
      )
      await otvorStranku(page, `/sprava/agent/${idSkriptu}`)
      await pockajNaHydrataciu(page)
      await expect(page.locator('[data-rz="polozky-dlazdic"]')).toHaveText('Tieto položky dávajú dlaždice – v nových zákazkách ich skript nepridá.')
      await overBezPretecenia(page)
      expect(chyby).toEqual([])
    } finally {
      await upracSkripty(skript)
      await sDatabazou((db) => db.execute(sql`delete from agent_navrh where vytvorene >= ${zaciatok.toISOString()}::timestamptz`))
    }
  })

  test('b-B4, b-C6, b-B5, b-C7 – surový CSV dodávateľa, konfigurátor číslom, budúca cena, zdvojený riadok s chybou', async ({ page }, testInfo) => {
    test.slow()
    const chyby = sledujChyby(page)
    const tag = znackaTestu(testInfo.project.name)
    await otvorSpravu(page, 'cennik')
    await pockajNaHydrataciu(page)

    // b-C6: bez stĺpca Názov – hláška vymenuje stĺpce
    let imp = await otvorImport(page)
    await imp.getByLabel('Súbor cenníka').setInputFiles({ name: 'bez-nazvu.csv', mimeType: 'text/csv', buffer: Buffer.from('Kód;Popis tovaru;Cena\r\nA1;Batéria;100\r\n') })
    await expect(imp.getByRole('status')).toContainText('V súbore chýba stĺpec „Názov“. Prvý riadok má stĺpce „Kód“, „Popis tovaru“, „Cena“ – stĺpec s názvom položky premenujte na „Názov“')

    // b-C6, b-B4, b-B5: surový CSV dodávateľa – aliasy, „09“, budúci dátum; neznámy konfigurátor s vetou
    const surovy = [
      'Kód tovaru;Názov tovaru;Merná jednotka;Cenníková cena;Zľava %;Konfigurátor;Platí od',
      `${PREDPONA}-1-${tag};${PREDPONA} Bidet závesný ${tag};ks;245,90;12;09;1. 1. 2099`,
      `${PREDPONA}-2-${tag};${PREDPONA} Batéria ${tag};ks;100;10;9 Batérie / sanita …;`,
      `${PREDPONA}-3-${tag};${PREDPONA} Bazén ${tag};ks;100;10;Bazény;`,
    ].join('\r\n')
    await imp.getByLabel('Súbor cenníka').setInputFiles({ name: 'dodavatel.csv', mimeType: 'text/csv', buffer: Buffer.from(surovy) })
    let nahlad = imp.locator('[data-rz="nahlad-importu"]')
    await expect(nahlad.locator('[data-pocet="nove"] dd')).toHaveText('2')
    await expect(nahlad.locator('[data-pocet="chybne"] dd')).toHaveText('1')
    expect(await textBezNb(nahlad)).toContain('Rozpoznané stĺpce: Kód tovaru, Názov tovaru, Merná jednotka, Cenníková cena, Zľava %, Konfigurátor, Platí od.')
    await expect(nahlad.locator('[data-rz="import-chybne"]')).toContainText('Konfigurátor „Bazény“ nepoznám – napíšte číslo 01 – 18 alebo názov, napríklad „09“.')
    const buduca = nahlad.locator('[data-rz="import-nove"] [data-rz="buduca-cena"]')
    await expect(buduca).toHaveCount(1)
    expect(await textBezNb(buduca)).toBe('Od 1. 1. 2099: nákup 216,39 €, predaj 245,90 € – dovtedy bez ceny.')
    await overBezPretecenia(page)
    await nahlad.getByRole('button', { name: 'Použiť import' }).click()
    const vysledok = imp.locator('[data-rz="vysledok-importu"]')
    await expect(vysledok.getByRole('status')).toContainText('Import je hotový')

    // b-C7: chybný riadok nezhodí platný zdvojený
    await vysledok.getByRole('button', { name: 'Importovať ďalší súbor' }).click()
    imp = panelSpravy(page, 'Import z Excelu alebo CSV')
    const zdvojeny = ['Kód;Názov;Nákup / MJ', `${PREDPONA}-2-${tag};${PREDPONA} Batéria ${tag};abc`, `${PREDPONA}-2-${tag};${PREDPONA} Batéria ${tag};95`].join('\r\n')
    await imp.getByLabel('Súbor cenníka').setInputFiles({ name: 'zdvojeny.csv', mimeType: 'text/csv', buffer: Buffer.from(zdvojeny) })
    nahlad = imp.locator('[data-rz="nahlad-importu"]')
    await expect(nahlad.locator('[data-pocet="chybne"] dd')).toHaveText('1')
    await expect(nahlad.locator('[data-pocet="zmenene"] dd')).toHaveText('1')
    await expect(nahlad.locator('[data-rz="import-chybne"]')).toContainText('Nákup / MJ: „abc“ nie je cena – napíšte číslo, napríklad 12,50.')
    await expect(nahlad.locator('[data-rz="import-chybne"]')).not.toContainText('mení aj riadok')
    await overBezPretecenia(page)
    expect(chyby).toEqual([])
  })

  test('b-C8 – Platiteľ DPH: oznam povie rozpracované zákazky, Vrátiť vráti predošlé údaje', async ({ page }, testInfo) => {
    test.slow()
    const chyby = sledujChyby(page)
    const nazov = `${PREDPONA} Firma R ${znackaTestu(testInfo.project.name)}`
    const firmaId = await idPredvolenejFirmy()
    const povodne = (await firmaZDb(firmaId))!.platitelDph
    try {
      await zalozZakazku(nazov)
      await otvorStranku(page, `/sprava/firma/${firmaId}`)
      await pockajNaHydrataciu(page)
      const prepinac = page.getByRole('switch', { name: 'Platiteľ DPH' })
      await prepinac.click()
      await udajeFirmy(page).getByRole('button', { name: 'Uložiť údaje firmy' }).click()
      const stav = udajeFirmy(page).getByRole('status').filter({ hasText: 'Údaje firmy sú uložené.' })
      await expect(stav).toBeVisible()
      expect(await textBezNb(stav)).toMatch(new RegExp(`Platí hneď pre \\d+ rozpracovan\\S+ zákaz\\S+: ${nazov}`))
      expect((await firmaZDb(firmaId))?.platitelDph).toBe(!povodne)
      await overBezPretecenia(page)
      await stav.getByRole('button', { name: 'Vrátiť' }).click()
      await expect(udajeFirmy(page).getByRole('status').filter({ hasText: 'Údaje firmy sú vrátené – platia doterajšie.' })).toBeVisible()
      await expect(prepinac).toHaveAttribute('aria-checked', String(povodne))
      expect((await firmaZDb(firmaId))?.platitelDph).toBe(povodne)
      await expect(udajeFirmy(page)).not.toContainText('Neuložené zmeny')
      expect(chyby).toEqual([])
    } finally {
      await nastavPlatitela(firmaId, povodne)
    }
  })
})
