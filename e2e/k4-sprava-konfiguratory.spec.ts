import { sql } from 'drizzle-orm'
import type { Page } from '@playwright/test'
import { otvorStranku } from './priprava/hydratacia'
import { jeMobil, prihlasenyAko, upracZakazkuPodlaNazvu, zalozZakazkuVUi } from './priprava/k4'
import { overBox, riadokKonfiguratora, tabulkaKonfiguratorov } from './priprava/k4-nastavenia'
import { otvorSpravu, overBezPretecenia, panelSpravy, sDatabazou, sledujChyby, upracCennik, zalozPolozkuCennika, znackaTestu } from './priprava/k4-sprava'
import { rozpocetZakazky, zakazkaPodlaNazvu } from './priprava/plan'
import { bezDefinicie } from './priprava/bez-definicie'
import { overModalnePotvrdenie } from './priprava/potvrdenie'
import { expect, test } from './priprava/test'

/**
 * Správa → Konfigurátory (Vzhľad B §4.7): tabuľka 18 konfigurátorov v boxe (číslo, názov, skupina, položky, zostavy,
 * prirážka, predvybraný v novej zákazke, ⋯ so skokom na záložku; celý riadok otvorí nastavenie) a nastavenie
 * konfigurátora v záložkách so stavom v adrese (`?zalozka=`) a ovládaním šípkami – Položky a ceny
 * (filtrovaný cenník), Zostavy (založenie, položky z cenníka, uloženie, kópia, zmazanie), Kroky (pridať, premenovať,
 * poradie), Prirážka a zobrazenie (prirážky s chybou pri poli, zapnutý v novej zákazke, skrytie, poradie v kroku 1 –
 * účinok overený na novej zákazke v databáze) a Texty ponuky (poznámky, termín, splátky so súčtom 100 %). Rozpočtár
 * a Čitateľ Konfigurátory nevidia. Testovacie dáta s predponou „E2E K4 Konf“ sa po sebe upracú.
 */

const PREDPONA = 'E2E K4 Konf'
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const zalozka = (page: Page, nazov: string) => page.getByRole('tab', { name: nazov, exact: true })
const panelZalozky = (page: Page) => page.getByRole('tabpanel')

/** Zálohy riadkov nastavení konfigurátorov (vrátenie po teste). */
type Zaloha = Record<string, unknown>[]
async function zalohujNastavenia(): Promise<Zaloha> {
  return sDatabazou(async (db) => (await db.execute<Record<string, unknown>>(sql`select * from nastavenie_modulu`)).rows)
}
async function obnovNastavenia(zaloha: Zaloha): Promise<void> {
  await sDatabazou(async (db) => {
    await db.execute(sql`delete from nastavenie_modulu`)
    for (const r of zaloha) {
      const stlpce = Object.keys(r)
      await db.execute(
        sql.raw(
          `insert into nastavenie_modulu (${stlpce.map((s) => `"${s}"`).join(', ')}) values (${stlpce
            .map((s) => {
              const v = r[s]
              if (v === null || v === undefined) return 'null'
              if (typeof v === 'number' || typeof v === 'boolean') return String(v)
              if (v instanceof Date) return `'${v.toISOString()}'`
              if (typeof v === 'object') return `'${JSON.stringify(v).replaceAll("'", "''")}'::jsonb`
              return `'${String(v).replaceAll("'", "''")}'`
            })
            .join(', ')})`,
        ),
      )
    }
  })
}

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('zoznam 18 konfigurátorov s počtami → nastavenie v záložkách; záložka v adrese, šípky, Späť na zoznam, ďalší, 404', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorSpravu(page, 'konfiguratory')
    await expect(tabulkaKonfiguratorov(page).locator('tbody tr')).toHaveCount(18)
    // box tabuľky (components/ui/Tabulka) – tabuľka je v ňom vo vrstve vodorovného posunu
    await overBox(page.locator('[data-rz="zoznam-konfiguratorov"]'))
    const okna = riadokKonfiguratora(page, 'okna')
    // počet položiek z dát (vzor + položky, ktoré pridalo naplnenie konfigurátora 07 – docs/KOLO-K17.md K4)
    const polozkyOkien = (await sDatabazou((db) => db.execute<{ n: number }>(sql`select count(*)::int as n from katalog_polozka where modul_kod = 'okna' and aktivna`))).rows[0]!.n
    await expect(okna.locator('td').first()).toHaveText('07')
    await expect(okna.getByRole('link')).toHaveText(/^Okná/)
    // všetkých 18 konfigurátorov má dlaždice – zostavy nepoužíva žiadny, stĺpec ani počet nie sú (kolo k21 B5)
    await expect(okna).toContainText(new RegExp(`${polozkyOkien}\\spolož(ka|ky|iek)`))
    await expect(okna).not.toContainText(/zostav/)
    if (!jeMobil(page)) {
      await expect(tabulkaKonfiguratorov(page).getByRole('columnheader')).toContainText(['Č.', 'Konfigurátor', 'Položky', 'Prirážka', 'Predvybraný v novej zákazke'])
      await expect(tabulkaKonfiguratorov(page).getByRole('columnheader', { name: 'Zostavy' })).toHaveCount(0)
      await expect(okna.locator('td').nth(3)).toHaveText(String(polozkyOkien))
      await expect(okna.locator('td').nth(4)).toContainText(/\d+,\d\s%/)
    }
    // ⋯ skočí rovno na záložku nastavenia (konfigurátor s dlaždicami: bez Zostáv, sekcie = „Sekcie ponuky“ – k21 B4, B5)
    await okna.getByRole('button', { name: 'Ďalšie akcie – Okná' }).click()
    const skoky = page.getByRole('menu', { name: 'Ďalšie akcie – Okná' })
    await expect(skoky.getByRole('menuitem')).toHaveText(['Položky a ceny', 'Dlaždice a voľby', 'Sekcie ponuky', 'Prirážka a zobrazenie', 'Texty ponuky'])
    await page.keyboard.press('Escape')
    await expect(skoky).toHaveCount(0)
    await overBezPretecenia(page)
    await okna.getByRole('link').click()
    await expect(page).toHaveURL(/\/sprava\/konfiguratory\/okna$/)
    await expect(page.getByRole('heading', { level: 1, name: '07 Okná' })).toBeVisible()
    await expect(page.getByRole('tablist', { name: 'Nastavenie konfigurátora' }).getByRole('tab')).toHaveText(['Položky a ceny', 'Dlaždice a voľby', 'Sekcie ponuky', 'Prirážka a zobrazenie', 'Texty ponuky'])
    await expect(zalozka(page, 'Položky a ceny')).toHaveAttribute('aria-selected', 'true')
    // Položky a ceny = ten istý cenník, iba tohto konfigurátora (bez výberu konfigurátora)
    await expect(panelZalozky(page).getByRole('table', { name: 'Položky cenníka podľa konfigurátora a sekcie' })).toBeVisible()
    await expect(panelZalozky(page).getByLabel('Konfigurátor', { exact: true })).toHaveCount(0)
    await expect(panelZalozky(page).locator('[data-rz="rozsah-cennika"]')).toHaveText(new RegExp(`^${polozkyOkien}\\spolož(ka|ky|iek)$`))

    if (test.info().project.name === 'desk-1440') {
      // klávesnica: šípky presúvajú focus, Enter záložku vyberie; Home / End
      await zalozka(page, 'Položky a ceny').focus()
      await page.keyboard.press('ArrowRight')
      await expect(zalozka(page, 'Dlaždice a voľby')).toBeFocused()
      await page.keyboard.press('End')
      await expect(zalozka(page, 'Texty ponuky')).toBeFocused()
      await page.keyboard.press('ArrowRight')
      await expect(zalozka(page, 'Položky a ceny')).toBeFocused()
      await page.keyboard.press('ArrowLeft')
      await page.keyboard.press('ArrowLeft')
      await expect(zalozka(page, 'Prirážka a zobrazenie')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(/\?zalozka=prirazka$/)
      await expect(zalozka(page, 'Prirážka a zobrazenie')).toHaveAttribute('aria-selected', 'true')
      await expect(panelZalozky(page).getByLabel('Predvolená prirážka')).toBeVisible()
      // popis na dlaždici sa už nikde nezobrazuje – vo formulári nie je
      await expect(panelZalozky(page).getByLabel(/Popis na dlaždici/)).toHaveCount(0)
    }

    // priamy odkaz na záložku a ďalší konfigurátor (záložka sa nezachová – nový konfigurátor začne položkami)
    await otvorStranku(page, '/sprava/konfiguratory/okna?zalozka=kroky')
    await expect(zalozka(page, 'Sekcie ponuky')).toHaveAttribute('aria-selected', 'true')
    await page.getByRole('link', { name: /^Ďalší konfigurátor: 08 Kovovýroba/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: '08 Kovovýroba' })).toBeVisible()
    await page.locator('[data-rz="spat-na-zoznam"]').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Konfigurátory' })).toBeVisible()
    await overBezPretecenia(page)

    expect(chyby).toEqual([])
    // neznámy konfigurátor → 404 (stránka 404 Next.js hlási v konzole vlastné chyby – nepočítajú sa)
    const odpoved = await otvorStranku(page, '/sprava/konfiguratory/neexistuje')
    expect(odpoved?.status()).toBe(404)
  })

  test('Prirážka a zobrazenie: chyba pri poli, uloženie a účinok na novú zákazku (prirážka, vypnutý); skrytý a poradie v zozname', async ({ page }, info) => {
    iba1440()
    test.slow()
    const chyby = sledujChyby(page)
    const zaloha = await zalohujNastavenia()
    const nazov = `${PREDPONA} prirážka ${info.project.name} ${Date.now().toString(36)}`
    try {
      await otvorSpravu(page, 'konfiguratory')
      await otvorStranku(page, '/sprava/konfiguratory/okna?zalozka=prirazka')
      const formular = page.locator('[data-rz="formular-prirazky"]')
      const prirazka = formular.getByLabel('Predvolená prirážka')
      await prirazka.fill('abc')
      await formular.getByRole('button', { name: 'Uložiť' }).click()
      await expect(prirazka).toHaveAttribute('aria-invalid', 'true')
      await expect(formular).toContainText('Predvolená prirážka musí byť od 0 do 1 000 %')
      await prirazka.fill('33')
      await expect(formular.locator('[data-rz="neulozene"]')).toBeVisible()
      await formular.getByRole('button', { name: 'Uložiť' }).click()
      await expect(formular.getByText('Prirážka a zobrazenie sú uložené.')).toBeVisible()

      // Kovovýroba: predvybraná v novej zákazke a skrytá v kroku 1 → výnimky v zozname
      await otvorStranku(page, '/sprava/konfiguratory/kovovyroba?zalozka=prirazka')
      await formular.getByRole('checkbox', { name: 'Predvybraný v novej zákazke' }).check()
      await formular.getByRole('checkbox', { name: 'Skrytý v kroku 1' }).check()
      await formular.getByRole('button', { name: 'Uložiť' }).click()
      await expect(formular.getByText('Prirážka a zobrazenie sú uložené.')).toBeVisible()

      // poradie v skupine: posun vyššie uloží hneď
      const poradie = page.locator('[data-rz="poradie-dlazdice"]')
      const pred = await poradie.locator('[data-rz="poradie-v-skupine"]').textContent()
      await poradie.getByRole('button', { name: 'Posunúť vyššie' }).click()
      await expect(poradie.getByRole('status')).toContainText(/Kovovýroba je teraz \d+\. z \d+ v skupine\./)
      await expect(poradie.locator('[data-rz="poradie-v-skupine"]')).not.toHaveText(pred ?? '')

      await otvorSpravu(page, 'konfiguratory')
      const kovovyroba = riadokKonfiguratora(page, 'kovovyroba')
      await expect(kovovyroba.getByText('skrytý v kroku 1')).toBeVisible()
      // stĺpec „Predvybraný v novej zákazke“ (od 768 px); stĺpec Zostavy nie je – všetky konfigurátory majú dlaždice (k21 B5)
      await expect(kovovyroba.locator('td').nth(5)).toHaveText('áno')
      await expect(riadokKonfiguratora(page, 'okna').locator('td').nth(5)).toHaveText('—')
      // prvý riadok bunky je prirážka (pod ňou od k25 marža z predaja)
      await expect(riadokKonfiguratora(page, 'okna').locator('td').nth(4).locator('span').first()).toHaveText(/^33,0\s%$/)

      // nová zákazka z dialógu dostane prirážku Okien 33 % a predvybranú (zapnutú) iba Kovovýrobu
      await zalozZakazkuVUi(page, { nazov })
      const z = await zakazkaPodlaNazvu(nazov)
      expect(z).not.toBeNull()
      const rozpocet = await rozpocetZakazky(z!.zakazkaId)
      expect(rozpocet.moduly.find((m) => m.kod === 'okna')?.prirazka).toBe('0.33')
      expect(rozpocet.moduly.filter((m) => m.zapnuty).map((m) => m.kod)).toEqual(['kovovyroba'])
      expect(chyby).toEqual([])
    } finally {
      await upracZakazkuPodlaNazvu(nazov)
      await obnovNastavenia(zaloha)
    }
  })

  test('Texty ponuky: poznámky s poradím, termín, splátky so súčtom 100 %; nová zákazka ich dostane', async ({ page }, info) => {
    iba1440()
    test.slow()
    const chyby = sledujChyby(page)
    const zaloha = await zalohujNastavenia()
    const nazov = `${PREDPONA} texty ${info.project.name} ${Date.now().toString(36)}`
    try {
      await otvorStranku(page, '/sprava/konfiguratory/podlaha?zalozka=texty')
      const texty = page.locator('[data-rz="texty-ponuky-konfiguratora"]')
      // začni bez poznámok a splátok
      for (const tlacidlo of await texty.getByRole('button', { name: /^Odstrániť (poznámku|\d+\. splátku)/ }).all()) await tlacidlo.click()
      await texty.getByRole('button', { name: 'Pridať poznámku' }).click()
      await expect(texty.getByRole('textbox', { name: 'Poznámka 1' })).toBeFocused()
      await texty.getByRole('textbox', { name: 'Poznámka 1' }).fill('Podklad musí byť suchý a rovný.')
      await texty.getByRole('button', { name: 'Pridať poznámku' }).click()
      await texty.getByRole('textbox', { name: 'Poznámka 2' }).fill('Lišty sú v cene.')
      await texty.getByRole('button', { name: 'Posunúť poznámku 2 vyššie' }).focus()
      await page.keyboard.press('Enter')
      await expect(texty.getByRole('textbox', { name: 'Poznámka 1' })).toHaveValue('Lišty sú v cene.')
      await texty.getByLabel('Text termínu (nepovinné)').fill('do 3 týždňov od objednávky')
      await expect(texty).toContainText('V ponuke bude: „do 3 týždňov od objednávky“')

      await texty.getByRole('button', { name: 'Pridať splátku' }).click()
      const podiel = (i: number) => texty.getByRole('textbox', { name: `Podiel ${i}. splátky v percentách` })
      await podiel(1).fill('30')
      await texty.getByRole('textbox', { name: 'Kedy sa platí 1. splátka' }).fill('záloha pri objednávke')
      await texty.getByRole('button', { name: 'Uložiť texty' }).click()
      await expect(texty).toContainText('Súčet splátok je 30 %, musí byť 100 %')
      await texty.getByRole('button', { name: 'Pridať splátku' }).click()
      await expect(podiel(2)).toHaveValue('70')
      await texty.getByRole('textbox', { name: 'Kedy sa platí 2. splátka' }).fill('po pokládke')
      await texty.getByRole('button', { name: 'Uložiť texty' }).click()
      await expect(texty.getByRole('status').filter({ hasText: /uložené/ })).toBeVisible()

      await zalozZakazkuVUi(page, { nazov })
      const z = await zakazkaPodlaNazvu(nazov)
      const podlaha = (await rozpocetZakazky(z!.zakazkaId)).moduly.find((m) => m.kod === 'podlaha')!
      expect(podlaha.poznamky).toEqual(['Lišty sú v cene.', 'Podklad musí byť suchý a rovný.'])
      expect(podlaha.termin.text).toBe('do 3 týždňov od objednávky')
      expect(podlaha.platby.map((p) => p.udalost)).toEqual(['záloha pri objednávke', 'po pokládke'])
      expect(chyby).toEqual([])
    } finally {
      await upracZakazkuPodlaNazvu(nazov)
      await obnovNastavenia(zaloha)
    }
  })

  test('Kroky: pridanie sekcie, premenovanie, poradie klávesnicou a odstránenie (deaktivácia / zmazanie)', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    const tag = znackaTestu(test.info().project.name)
    const sekcia = `${PREDPONA} krok ${tag}`
    try {
      await otvorStranku(page, '/sprava/konfiguratory/kamenarstvo?zalozka=kroky')
      const kroky = page.locator('[data-rz="kroky-konfiguratora"]')
      await kroky.getByRole('button', { name: 'Nová sekcia' }).click()
      const novy = kroky.getByRole('form', { name: 'Nová sekcia' })
      await expect(novy.getByRole('textbox').first()).toBeFocused()
      await novy.getByRole('textbox').first().fill(sekcia)
      await novy.getByRole('button', { name: 'Pridať' }).click()
      const riadok = kroky.locator('li').filter({ hasText: sekcia })
      await expect(riadok).toHaveCount(1)

      // premenovanie v úprave riadku
      await riadok.getByRole('button', { name: `Upraviť – ${sekcia}` }).click()
      const uprava = riadok.getByRole('form')
      await uprava.getByRole('textbox').first().fill(`${sekcia} B`)
      await uprava.getByRole('button', { name: 'Uložiť' }).click()
      await expect(kroky.locator('li').filter({ hasText: `${sekcia} B` })).toHaveCount(1)

      // poradie: posun vyššie klávesnicou s oznámením
      const posun = kroky.getByRole('button', { name: `Posunúť ${sekcia} B vyššie` })
      await posun.focus()
      await page.keyboard.press('Enter')
      await expect(kroky.getByText(new RegExp(`„${sekcia} B“ je na \\d+\\. mieste`))).toBeAttached()
      expect(chyby).toEqual([])
    } finally {
      await sDatabazou((db) => db.execute(sql`delete from sablona_sekcie where nazov like ${`${PREDPONA}%`}`))
    }
  })

  test('Zostavy: založenie, položky z cenníka, uloženie, kópia a zmazanie s modálnym potvrdením', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    const tag = znackaTestu(test.info().project.name)
    const zostava = `${PREDPONA} zostava ${tag}`
    const polozka = `${PREDPONA} položka ${tag}`
    await zalozPolozkuCennika(polozka, { modul: 'kamenarstvo', nakup: '15' })
    // zostavy má iba konfigurátor bez dlaždíc (kolo k21 B5) – 15 si definíciu na tento test zruší
    const vratDefiniciu = await bezDefinicie(['kamenarstvo'])
    try {
      await otvorStranku(page, '/sprava/konfiguratory/kamenarstvo?zalozka=zostavy')
      const zostavy = page.locator('[data-rz="zostavy-konfiguratora"]')
      await zostavy.getByRole('button', { name: 'Nová zostava' }).click()
      const novy = zostavy.getByRole('form', { name: 'Nová zostava' })
      await novy.getByLabel('Názov zostavy').fill(zostava)
      await novy.getByLabel('Krátky popis (nepovinný)').fill('Doska a montáž')
      await novy.getByRole('button', { name: 'Založiť zostavu' }).click()

      // panel zostavy sa otvorí: pridanie položky z cenníka konfigurátora a uloženie (pätka ostáva viditeľná)
      const panel = panelSpravy(page, zostava)
      await expect(panel).toBeVisible()
      await panel.getByRole('searchbox', { name: 'Hľadať v cenníku konfigurátora' }).fill(tag)
      await panel.getByRole('button', { name: `Pridať ${polozka}` }).click()
      await expect(panel.locator('[data-polozka-zostavy]')).toHaveCount(1)
      await expect(panel.locator('[data-rz="neulozene"]')).toBeVisible()
      await panel.getByRole('button', { name: 'Uložiť zostavu' }).click()
      await expect(panel.getByRole('status').filter({ hasText: /uložen/ })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(panel).toBeHidden()
      const riadok = zostavy.locator('[data-zostava]').filter({ hasText: zostava })
      await expect(riadok).toContainText(/1\spoložka/)

      // kópia a zmazanie (potvrdenie je modálne)
      await riadok.getByRole('button', { name: `Upraviť zostavu ${zostava}` }).click()
      await panel.getByRole('button', { name: /Duplikovať|Kópia/ }).click()
      await expect(panelSpravy(page, `${zostava} (kópia)`)).toBeVisible()
      const kopia = panelSpravy(page, `${zostava} (kópia)`)
      await kopia.getByRole('button', { name: 'Zmazať', exact: true }).click()
      const potvrdenie = kopia.getByRole('alertdialog')
      await overModalnePotvrdenie(page, potvrdenie, { nazov: new RegExp(`Zmazať zostavu`), tlacidla: ['Zmazať natrvalo', 'Nechať'] })
      await potvrdenie.getByRole('button', { name: 'Zmazať natrvalo' }).click()
      await expect(kopia).toBeHidden()
      await expect(zostavy.locator('[data-zostava]').filter({ hasText: `${zostava} (kópia)` })).toHaveCount(0)
      expect(chyby).toEqual([])
    } finally {
      await vratDefiniciu()
      await sDatabazou((db) => db.execute(sql`delete from zostava where nazov like ${`${PREDPONA}%`}`))
      await upracCennik(PREDPONA)
    }
  })
})

for (const [rola, popis] of [
  ['rozpoctar', 'Rozpočtár'],
  ['citatel', 'Len na čítanie'],
] as const) {
  test.describe(popis, () => {
    test.use(prihlasenyAko(rola))

    test('Konfigurátory nevidí – zoznam ani nastavenie konfigurátora', async ({ page }) => {
      for (const adresa of ['/sprava/konfiguratory', '/sprava/konfiguratory/okna?zalozka=prirazka']) {
        await otvorStranku(page, adresa)
        await expect(page.locator('[data-rz="bez-opravnenia"]')).toContainText('Nemáte oprávnenie')
        await expect(page.getByRole('tablist')).toHaveCount(0)
      }
    })
  })
}
