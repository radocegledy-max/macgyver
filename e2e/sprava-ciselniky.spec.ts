import type { BrowserContext, Locator, Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { archivujZakazkyPodlaNazvu, zmazTestovaciuZakazku } from './priprava/databaza'
import { otvorStranku } from './priprava/hydratacia'
import { overModalnePotvrdenie } from './priprava/potvrdenie'
import { STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Správa · Číselníky (Koncept 2 §4): merné jednotky, sekcie konfigurátorov a miestnosti – prepínač so stavom v adrese,
 * pridanie, úprava, deaktivácia a poradie tlačidlami (aj klávesnicou, s oznámením pre čítačky). Poradie sekcií sa
 * prejaví v novej prázdnej zákazke. Rozpočtár číta, Čitateľ nemá prístup. Test po sebe vráti číselníky do pôvodného
 * stavu priamo v databáze (aj keď zlyhá) – ostatné testy rátajú so šablónou Stavby (9 sekcií v poradí zo vzoru).
 */

const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const prepinac = (page: Page) => page.getByRole('group', { name: 'Číselník' })
const zoznam = (page: Page, nazov: string) => page.getByRole('list', { name: nazov, exact: true })
/** zoznam, ktorého poradie sa práve ukladá */
const uklada = (page: Page) => page.locator('[data-rz="zoznam-ciselnika"][aria-busy="true"]')
/** oznámenie pre čítačky po posune (v zobrazenom číselníku) */
const oznam = (page: Page) => page.locator('p.sr-only[role="status"]:visible')

type Zaloha = { sekcie: { id: string; nazov: string; poradie: number; aktivna: boolean }[]; jednotky: { znacka: string; nazov: string; poradie: number; aktivna: boolean }[] }

async function sDatabazou<T>(akcia: (db: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST as string
  overTestovaciuDatabazu(adresa)
  const db = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
  try {
    return await akcia(db)
  } finally {
    await db.$client.end()
  }
}

let zaloha: Zaloha
const zakazky: string[] = []

test.beforeAll(async () => {
  zaloha = await sDatabazou(async (db) => ({
    sekcie: (await db.execute(sql`select id, nazov, poradie, aktivna from sablona_sekcie where modul_kod = 'stavba-praca'`)).rows as Zaloha['sekcie'],
    jednotky: (await db.execute(sql`select znacka, nazov, poradie, aktivna from merna_jednotka`)).rows as Zaloha['jednotky'],
  }))
})

test.afterAll(async () => {
  for (const id of zakazky.splice(0)) await zmazTestovaciuZakazku(id)
  // zákazka založená cez UI, ktorej id test nestihol zapísať (zlyhanie pred presmerovaním) – aspoň do archívu
  await archivujZakazkyPodlaNazvu('E2E Číselníky')
  await sDatabazou(async (db) => {
    for (const s of zaloha.sekcie) await db.execute(sql`update sablona_sekcie set nazov = ${s.nazov}, poradie = ${s.poradie}, aktivna = ${s.aktivna} where id = ${s.id}`)
    await db.execute(sql`delete from sablona_sekcie where modul_kod = 'mobiliar' and nazov like 'E2E %'`)
    await db.execute(sql`delete from merna_jednotka where znacka like 'e2e%'`)
    for (const j of zaloha.jednotky) await db.execute(sql`update merna_jednotka set nazov = ${j.nazov}, poradie = ${j.poradie}, aktivna = ${j.aktivna} where znacka = ${j.znacka}`)
    await db.execute(sql`delete from sablona_miestnosti where kod like '9.9%'`)
  })
})

/** Texty riadkov zoznamu (hlavný údaj) v poradí. */
async function hlavne(l: Locator): Promise<string[]> {
  return l.locator(':scope > li').evaluateAll((li) => li.map((x) => (x.querySelector('.font-semibold')?.textContent ?? '').trim()))
}

/** Id aktívnej zákazky z cookie (zákazka založená cez UI – test ju po sebe zmaže). */
async function aktivnaZakazka(context: BrowserContext): Promise<string> {
  const c = (await context.cookies()).find((x) => x.name === 'rozpocet.zakazka')
  if (!c) throw new Error('chýba cookie aktívnej zákazky')
  return decodeURIComponent(c.value).split('.')[0] as string
}

test.describe('Admin', () => {
  test.use({ storageState: STAV_PRIHLASENIA.admin })

  test('merné jednotky: pridanie (hláška pri poli), úprava názvu, poradie klávesnicou s oznámením, deaktivácia', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/sprava/ciselniky')
    await expect(prepinac(page).getByRole('button', { name: 'Merné jednotky' })).toHaveAttribute('aria-pressed', 'true')
    const mj = zoznam(page, 'Merné jednotky')
    const pocet = await mj.locator(':scope > li').count()

    const nova = page.getByRole('form', { name: 'Nová merná jednotka' })
    await nova.getByLabel('Značka').fill('M²')
    await nova.getByRole('button', { name: 'Pridať' }).click()
    await expect(nova.getByLabel('Značka')).toHaveAttribute('aria-invalid', 'true')
    await expect(nova).toContainText('už v číselníku je')
    await nova.getByLabel('Značka').fill('e2ekg')
    await nova.getByLabel('Názov (nepovinný)').fill('kilogram E2E')
    await nova.getByRole('button', { name: 'Pridať' }).click()
    await expect(mj.locator(':scope > li')).toHaveCount(pocet + 1)
    await expect(mj.locator(':scope > li').last()).toContainText('e2ekg')
    await expect(page.getByRole('status').filter({ hasText: 'Jednotka „e2ekg“ je pridaná na koniec.' })).toBeVisible()

    // poradie klávesnicou: focus ostáva na tlačidle, oznámenie pre čítačky
    const hore = page.getByRole('button', { name: 'Posunúť e2ekg vyššie' })
    await hore.focus()
    await page.keyboard.press('Enter')
    await expect(hore).toBeFocused()
    await expect(oznam(page).first()).toHaveText(`„e2ekg“ je na ${pocet}. mieste z ${pocet + 1}.`)
    const poradie = await hlavne(mj)
    expect(poradie.at(-2)).toBe('e2ekg')
    await page.keyboard.press('Space')
    await expect.poll(async () => (await hlavne(mj)).at(-3)).toBe('e2ekg')
    await expect(uklada(page)).toHaveCount(0)
    // po obnovení stránky ostane
    await otvorStranku(page, '/sprava/ciselniky')
    expect((await hlavne(zoznam(page, 'Merné jednotky'))).at(-3)).toBe('e2ekg')
    // na okraji (prvá) je „vyššie“ neaktívne
    await expect(page.getByRole('button', { name: 'Posunúť m² vyššie' })).toHaveAttribute('aria-disabled', 'true')

    // úprava názvu (Enter uloží), Esc zavrie úpravu a vráti focus na „Upraviť“
    const upravit = page.getByRole('button', { name: 'Upraviť – e2ekg' })
    await upravit.click()
    const uprava = page.getByRole('form', { name: 'Úprava jednotky e2ekg' })
    await expect(uprava.getByLabel('Názov')).toBeFocused()
    await uprava.getByLabel('Názov').fill('kilogram')
    await page.keyboard.press('Enter')
    await expect(uprava).toHaveCount(0)
    await expect(page.locator('[data-mj="e2ekg"]')).toContainText('kilogram')
    await upravit.click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('form', { name: 'Úprava jednotky e2ekg' })).toHaveCount(0)
    await expect(upravit).toBeFocused()

    // deaktivácia
    await upravit.click()
    await page.locator('[data-mj="e2ekg"]').getByRole('button', { name: 'Deaktivovať' }).click()
    await expect(page.locator('[data-mj="e2ekg"]')).toContainText('neaktívna')
  })

  test('zmazanie nepoužitej jednotky: potvrdenie je modálne, Esc aj Nechať zavrú iba potvrdenie a vrátia focus na „Zmazať“', async ({ page }, info) => {
    const znacka = `e2ez${info.project.name.slice(-3)}${Date.now().toString(36).slice(-4)}`
    await otvorStranku(page, '/sprava/ciselniky')
    const nova = page.getByRole('form', { name: 'Nová merná jednotka' })
    await nova.getByLabel('Značka').fill(znacka)
    await nova.getByRole('button', { name: 'Pridať' }).click()
    const r = page.locator(`[data-mj="${znacka}"]`)
    await expect(r).toBeVisible()
    await r.getByRole('button', { name: `Upraviť – ${znacka}` }).click()
    const zmazat = r.getByRole('button', { name: 'Zmazať', exact: true })
    await zmazat.click()
    const potvrdenie = r.getByRole('alertdialog')
    await overModalnePotvrdenie(page, potvrdenie, {
      nazov: `Zmazať jednotku „${znacka}“ natrvalo?`,
      popis: 'Dá sa iba, ak ho nič nepoužíva – inak ho deaktivujte.',
      tlacidla: ['Zmazať natrvalo', 'Nechať'],
    })
    // Esc zavrie iba potvrdenie – úprava riadku ostane otvorená
    await page.keyboard.press('Escape')
    await expect(potvrdenie).toHaveCount(0)
    await expect(page.getByRole('form', { name: `Úprava jednotky ${znacka}` })).toBeVisible()
    await expect(zmazat).toBeFocused()
    await zmazat.click()
    await potvrdenie.getByRole('button', { name: 'Nechať' }).click()
    await expect(potvrdenie).toHaveCount(0)
    await expect(zmazat).toBeFocused()
    await zmazat.click()
    await potvrdenie.getByRole('button', { name: 'Zmazať natrvalo' }).click()
    await expect(page.getByRole('status').filter({ hasText: `Jednotka „${znacka}“ je zmazaná.` })).toBeVisible()
    await expect(r).toHaveCount(0)
  })

  test('sekcie konfigurátorov: poradie sa prejaví v novej prázdnej zákazke; pridanie, premenovanie a stav v adrese', async ({ page, context }, info) => {
    iba1440()
    // dlhý tok cez viac obrazoviek (zakladá zákazky, ukladá) – na zaťaženom serveri trvá dlhšie
    test.slow()
    await otvorStranku(page, '/sprava/ciselniky?ciselnik=sekcie&konfigurator=stavba-praca')
    await expect(prepinac(page).getByRole('button', { name: 'Sekcie konfigurátorov' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByLabel('Konfigurátor', { exact: true })).toHaveValue('stavba-praca')
    const sekcie = zoznam(page, 'Sekcie konfigurátora Stavba – práca')
    const povodne = await hlavne(sekcie)
    expect(povodne.slice(0, 2)).toEqual(['Práce búracie', 'Práce murárske'])

    // Práce murárske hore (klávesnica)
    await page.getByRole('button', { name: 'Posunúť Práce murárske vyššie' }).focus()
    await page.keyboard.press('Enter')
    await expect.poll(() => hlavne(sekcie)).toEqual(['Práce murárske', 'Práce búracie', ...povodne.slice(2)])
    await expect(page.getByRole('button', { name: 'Posunúť Práce murárske vyššie' })).toBeFocused()
    await expect(page.getByRole('button', { name: 'Posunúť Práce murárske vyššie' })).toHaveAttribute('aria-disabled', 'true')
    await expect(uklada(page)).toHaveCount(0)

    // nová prázdna zákazka dostane sekcie v novom poradí
    await otvorStranku(page, '/zakazky')
    await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
    const formular = page.locator('[data-rz="nova-zakazka"]')
    await formular.getByRole('button', { name: 'Prázdna' }).click()
    await formular.getByLabel('Názov zákazky').fill(`E2E Číselníky ${info.project.name} poradie sekcií`)
    await formular.getByRole('button', { name: 'Založiť zákazku' }).click()
    // založenie zákazky so šablónou a presmerovanie na rozcestník môže na zaťaženom serveri chvíľu trvať
    await expect(page).toHaveURL(/\/$/, { timeout: 30_000 })
    zakazky.push(await aktivnaZakazka(context))
    await otvorStranku(page, '/modul/stavba-praca')
    const konfigurator = page.locator('[data-rz="konfigurator"][data-modul="stavba-praca"][data-pripravene]')
    await expect(konfigurator).toBeVisible()
    // kroky konfigurátora (pohľad Konfigurátor), inak sekcie tabuľky – v oboch sú názvy sekcií v poradí
    const kroky = konfigurator.getByRole('navigation', { name: 'Sekcie konfigurátora' })
    const text = (await kroky.count()) > 0 ? await kroky.innerText() : await konfigurator.innerText()
    expect(text.indexOf('Práce murárske')).toBeGreaterThan(-1)
    expect(text.indexOf('Práce murárske')).toBeLessThan(text.indexOf('Práce búracie'))

    // späť do pôvodného poradia
    await otvorStranku(page, '/sprava/ciselniky?ciselnik=sekcie&konfigurator=stavba-praca')
    await page.getByRole('button', { name: 'Posunúť Práce murárske nižšie' }).click()
    await expect.poll(() => hlavne(zoznam(page, 'Sekcie konfigurátora Stavba – práca'))).toEqual(povodne)
    await expect(uklada(page)).toHaveCount(0)

    // výber konfigurátora sa zapíše do adresy; pridanie a premenovanie v Mobiliári
    await page.getByLabel('Konfigurátor', { exact: true }).selectOption('mobiliar')
    await expect(page).toHaveURL(/ciselnik=sekcie&konfigurator=mobiliar/)
    const mob = zoznam(page, 'Sekcie konfigurátora Mobiliár')
    const nova = page.getByRole('form', { name: 'Nová sekcia' }).filter({ visible: true })
    await nova.getByLabel('Názov sekcie').fill('E2E Doplnky')
    await nova.getByRole('button', { name: 'Pridať' }).click()
    await expect(mob.locator(':scope > li').last()).toContainText('E2E Doplnky')
    await mob.getByRole('button', { name: 'Upraviť – E2E Doplnky' }).click()
    const uprava = page.getByRole('form', { name: 'Úprava sekcie E2E Doplnky' })
    await uprava.getByLabel('Názov sekcie').fill('E2E Doplnky bytu')
    await uprava.getByRole('button', { name: 'Uložiť' }).click()
    await expect(mob.locator(':scope > li').last()).toContainText('E2E Doplnky bytu')
    await expect(page.getByRole('status').filter({ hasText: 'Sekcia je uložená ako „E2E Doplnky bytu“.' })).toBeVisible()
    // po obnovení ostane zvolený Mobiliár
    await page.reload()
    await expect(page.getByLabel('Konfigurátor', { exact: true })).toHaveValue('mobiliar')
    await expect(zoznam(page, 'Sekcie konfigurátora Mobiliár')).toContainText('E2E Doplnky bytu')
  })

  test('miestnosti: pridanie, úprava kódu a názvu, deaktivácia', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/sprava/ciselniky?ciselnik=miestnosti')
    const m = zoznam(page, 'Miestnosti')
    const nova = page.getByRole('form', { name: 'Nová miestnosť' })
    await nova.getByLabel('Kód').fill('1.01')
    await nova.getByRole('button', { name: 'Pridať' }).click()
    await expect(nova).toContainText('už v číselníku je')
    await nova.getByLabel('Kód').fill('9.98')
    await nova.getByLabel('Názov (nepovinný)').fill('Komora')
    await nova.getByRole('button', { name: 'Pridať' }).click()
    await expect(m.locator(':scope > li').last()).toContainText('9.98')
    await m.getByRole('button', { name: 'Upraviť – 9.98 Komora' }).click()
    const uprava = page.getByRole('form', { name: 'Úprava miestnosti 9.98 Komora' })
    await uprava.getByLabel('Kód').fill('9.99')
    await uprava.getByLabel('Názov').fill('Šatník')
    await uprava.getByRole('button', { name: 'Uložiť' }).click()
    await expect(m.locator(':scope > li').last()).toContainText('9.99')
    await expect(m.locator(':scope > li').last()).toContainText('Šatník')
    await m.getByRole('button', { name: 'Upraviť – 9.99 Šatník' }).click()
    await page.locator('[data-miestnost]').last().getByRole('button', { name: 'Deaktivovať' }).click()
    await expect(m.locator(':scope > li').last()).toContainText('neaktívna')
  })

  test('rozloženie: bez vodorovného posuvu, prepínač a zoznamy vo všetkých šírkach', async ({ page }) => {
    for (const druh of ['jednotky', 'sekcie', 'miestnosti']) {
      await otvorStranku(page, `/sprava/ciselniky?ciselnik=${druh}`)
      await expect(page.getByRole('heading', { level: 1, name: 'Číselníky' })).toBeVisible()
      const [sirkaDok, okno] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
      expect(sirkaDok, druh).toBeLessThanOrEqual(okno as number)
    }
  })
})

test.describe('Rozpočtár', () => {
  test('číta všetky tri číselníky bez úprav a poradia', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/sprava/ciselniky')
    await expect(page.getByText('Číselníky upravuje administrátor')).toBeVisible()
    await expect(zoznam(page, 'Merné jednotky')).toContainText('m²')
    await prepinac(page).getByRole('button', { name: 'Sekcie konfigurátorov' }).click()
    await expect(zoznam(page, 'Sekcie konfigurátora Stavba – práca')).toContainText('Práce búracie')
    await prepinac(page).getByRole('button', { name: 'Miestnosti' }).click()
    await expect(zoznam(page, 'Miestnosti')).toContainText('1.01')
    await expect(page.getByRole('button', { name: /^Upraviť/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Posunúť/ })).toHaveCount(0)
    await expect(page.getByRole('form')).toHaveCount(0)
  })
})

test.describe('Len na čítanie', () => {
  test.use({ storageState: STAV_PRIHLASENIA.citatel })

  test('nemá prístup', async ({ page }) => {
    iba1440()
    await otvorStranku(page, '/sprava/ciselniky')
    await expect(page.getByRole('heading', { name: 'Nemáte oprávnenie' })).toBeVisible()
  })
})
