import { sql } from 'drizzle-orm'
import type { Locator, Page } from '@playwright/test'
import { otvorStranku } from './priprava/hydratacia'
import { prihlasenyAko } from './priprava/k4'
import { otvorSpravu, overBezPretecenia, sDatabazou, sledujChyby } from './priprava/k4-sprava'
import { overModalnePotvrdenie } from './priprava/potvrdenie'
import { expect, test } from './priprava/test'

/**
 * Správa → Jednotky a miestnosti (Vzhľad B §4.7, doterajšie Číselníky bez sekcií konfigurátorov): záložky Merné
 * jednotky · Miestnosti (vybraná v adrese `?zalozka=`), zoznam v boxe s hlavičkou stĺpcov. Šablóna miestností má
 * rozmery, dvere, okná a značky; výpočet plôch a „V novej zákazke“ podrobne v e2e/k7-miestnosti.spec.ts. Nová jednotka / miestnosť
 * za jedným klikom („Nová …“), hláška pri poli, úprava riadku (Enter uloží, Esc zavrie a vráti focus), poradie
 * klávesnicou s oznámením, deaktivácia, zmazanie s modálnym potvrdením. Rozpočtár iba číta, Čitateľ nemá prístup.
 * Testovacie jednotky `e2e…` a miestnosti `9.9…` / `komora-e2e…` (kód z názvu – kolo k21 B8) sa po teste zmažú,
 * poradie vráti.
 */

const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const zoznam = (page: Page, nazov: string) => page.getByRole('list', { name: nazov, exact: true })
const oznam = (page: Page) => page.locator('p.sr-only[role="status"]:visible')
const zalozky = (page: Page) => page.getByRole('tablist', { name: 'Jednotky a miestnosti' })

/** Prepne záložku Merné jednotky / Miestnosti a počká na jej panel. */
async function zalozka(page: Page, nazov: 'Merné jednotky' | 'Miestnosti'): Promise<void> {
  await zalozky(page).getByRole('tab', { name: nazov }).click()
  await expect(zalozky(page).getByRole('tab', { name: nazov })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('tabpanel', { name: nazov })).toBeVisible()
}

type Zaloha = { znacka: string; nazov: string; poradie: number; aktivna: boolean }[]
let zaloha: Zaloha

test.beforeAll(async () => {
  zaloha = await sDatabazou(async (db) => (await db.execute(sql`select znacka, nazov, poradie, aktivna from merna_jednotka`)).rows as Zaloha)
})

test.afterAll(async () => {
  await sDatabazou(async (db) => {
    await db.execute(sql`delete from merna_jednotka where znacka like 'e2e%'`)
    for (const j of zaloha) await db.execute(sql`update merna_jednotka set nazov = ${j.nazov}, poradie = ${j.poradie}, aktivna = ${j.aktivna} where znacka = ${j.znacka}`)
    await db.execute(sql`delete from sablona_miestnosti where kod like '9.9%' or kod like 'komora-e2e%'`)
  })
})

/** Hlavné údaje riadkov zoznamu v poradí. */
async function hlavne(l: Locator): Promise<string[]> {
  return l.locator(':scope > li').evaluateAll((li) => li.map((x) => (x.querySelector('[data-hlavny]')?.textContent ?? '').trim()))
}

/** Otvorí formulár „Nová …“ (za jedným klikom) a vráti ho. */
async function novy(page: Page, nazov: string): Promise<Locator> {
  await page.getByRole('button', { name: nazov, exact: true }).click()
  const formular = page.getByRole('form', { name: nazov })
  await expect(formular).toBeVisible()
  return formular
}

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('záložky Merné jednotky · Miestnosti (vybraná v adrese), zoznam v boxe; sekcie konfigurátorov tu nie sú; bez vodorovného posuvu', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorSpravu(page, 'ciselniky')
    await expect(zalozky(page).getByRole('tab')).toHaveText(['Merné jednotky', 'Miestnosti'])
    await expect(zalozky(page).getByRole('tab', { name: 'Merné jednotky' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('heading', { level: 2, name: 'Merné jednotky' })).toBeAttached()
    await expect(page.getByRole('heading', { name: /Sekcie/ })).toHaveCount(0)
    await expect(zoznam(page, 'Merné jednotky').locator(':scope > li').first()).toBeVisible()
    await expect(zoznam(page, 'Miestnosti')).toBeHidden()
    // zoznam je v boxe (rámik, polomer 12 px)
    expect(await page.locator('[data-rz="zoznam-ciselnika"]').first().evaluate((el) => getComputedStyle(el).borderRadius)).toBe('12px')
    // pridanie je za jedným klikom – formulár sa ukáže až po „Nová …“
    await expect(page.getByRole('form', { name: 'Nová merná jednotka' })).toHaveCount(0)
    await overBezPretecenia(page)

    // druhá záložka: šípka doprava + Enter, v adrese ?zalozka=miestnosti; obnovenie stránky ju zachová
    await zalozky(page).getByRole('tab', { name: 'Merné jednotky' }).focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')
    await expect(zoznam(page, 'Miestnosti').locator(':scope > li').first()).toBeVisible()
    await expect(page).toHaveURL(/\?zalozka=miestnosti$/)
    await page.reload()
    await expect(zalozky(page).getByRole('tab', { name: 'Miestnosti' })).toHaveAttribute('aria-selected', 'true')
    await expect(zoznam(page, 'Miestnosti').locator(':scope > li').first()).toBeVisible()
    await overBezPretecenia(page)
    await zalozka(page, 'Merné jednotky')
    await expect(page).toHaveURL(/\/sprava\/ciselniky$/)
    expect(chyby).toEqual([])
  })

  test('merné jednotky: pridanie s hláškou pri poli, poradie klávesnicou s oznámením, úprava (Enter, Esc), deaktivácia', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    await otvorSpravu(page, 'ciselniky')
    const mj = zoznam(page, 'Merné jednotky')
    const pocet = await mj.locator(':scope > li').count()

    const nova = await novy(page, 'Nová merná jednotka')
    await expect(nova.getByLabel('Značka')).toBeFocused()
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
    // Esc zbalí formulár a vráti focus na „Nová merná jednotka“
    await nova.getByLabel('Značka').focus()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('form', { name: 'Nová merná jednotka' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Nová merná jednotka', exact: true })).toBeFocused()

    const hore = page.getByRole('button', { name: 'Posunúť e2ekg vyššie' })
    await hore.focus()
    await page.keyboard.press('Enter')
    await expect(hore).toBeFocused()
    await expect(oznam(page).first()).toHaveText(`„e2ekg“ je na ${pocet}. mieste z ${pocet + 1}.`)
    expect((await hlavne(mj)).at(-2)).toBe('e2ekg')
    await otvorSpravu(page, 'ciselniky')
    expect((await hlavne(zoznam(page, 'Merné jednotky'))).at(-2)).toBe('e2ekg')
    await expect(page.getByRole('button', { name: 'Posunúť m² vyššie' })).toHaveAttribute('aria-disabled', 'true')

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

    await upravit.click()
    await page.locator('[data-mj="e2ekg"]').getByRole('button', { name: 'Deaktivovať' }).click()
    await expect(page.locator('[data-mj="e2ekg"]')).toContainText('neaktívna')
    expect(chyby).toEqual([])
  })

  test('zmazanie nepoužitej jednotky: potvrdenie je modálne, Esc aj Nechať zavrú iba potvrdenie a vrátia focus na „Zmazať“', async ({ page }, info) => {
    iba1440()
    const znacka = `e2ez${info.project.name.slice(-3)}${Date.now().toString(36).slice(-4)}`
    await otvorSpravu(page, 'ciselniky')
    const nova = await novy(page, 'Nová merná jednotka')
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
      popis: 'Dá sa iba, ak ju nič nepoužíva – inak ju deaktivujte.',
      tlacidla: ['Zmazať natrvalo', 'Nechať'],
    })
    await page.keyboard.press('Escape')
    await expect(potvrdenie).toHaveCount(0)
    await expect(page.getByRole('form', { name: `Úprava jednotky ${znacka}` })).toBeVisible()
    await expect(zmazat).toBeFocused()
    await zmazat.click()
    await potvrdenie.getByRole('button', { name: 'Nechať' }).click()
    await expect(zmazat).toBeFocused()
    await zmazat.click()
    await potvrdenie.getByRole('button', { name: 'Zmazať natrvalo' }).click()
    await expect(page.getByRole('status').filter({ hasText: `Jednotka „${znacka}“ je zmazaná.` })).toBeVisible()
    await expect(r).toHaveCount(0)
  })

  test('miestnosti: pridanie s hláškou pri poli (aj rozmery a značky), úprava názvu a rozmerov, deaktivácia', async ({ page }) => {
    iba1440()
    await otvorSpravu(page, 'ciselniky')
    await zalozka(page, 'Miestnosti')
    const m = zoznam(page, 'Miestnosti')
    const nova = await novy(page, 'Nová miestnosť')
    // k21 B8: pole Kód nie je, názov je povinný a prvý; kód vytvorí server z názvu
    await expect(nova.getByLabel('Kód')).toHaveCount(0)
    await nova.getByRole('button', { name: 'Pridať', exact: true }).click()
    await expect(nova.getByLabel('Názov', { exact: true })).toHaveAttribute('aria-invalid', 'true')
    await expect(nova).toContainText('Zadajte názov miestnosti, napríklad „Pracovňa“.')
    await expect(nova).not.toContainText('číselník')
    await nova.getByLabel('Názov', { exact: true }).fill('Komora E2E')
    await nova.getByLabel('Dĺžka').fill('-2')
    await nova.getByRole('button', { name: 'Pridať', exact: true }).click()
    await expect(nova.getByLabel('Dĺžka')).toHaveAttribute('aria-invalid', 'true')
    await nova.getByLabel('Dĺžka').fill('2')
    await nova.getByLabel('Šírka').fill('1,5')
    await nova.getByRole('group', { name: 'Značky' }).getByRole('checkbox', { name: 'izba' }).check()
    await nova.getByRole('button', { name: 'Pridať', exact: true }).click()
    await expect(m.locator(':scope > li').last()).toContainText('Komora E2E')
    await expect(m.locator(':scope > li').last()).toContainText(/2,00 × 1,50\sm · 1\sdvere · 0\sokien/)
    await expect(m.locator(':scope > li').last()).toContainText('izba')
    await m.getByRole('button', { name: 'Upraviť – Komora E2E' }).click()
    const uprava = page.getByRole('form', { name: 'Úprava miestnosti Komora E2E' })
    await expect(uprava.getByLabel('Dĺžka')).toHaveValue('2,00')
    await expect(uprava.getByLabel('Kód')).toHaveCount(0)
    await uprava.getByLabel('Názov', { exact: true }).fill('Šatník E2E')
    await uprava.getByLabel('Dvere').fill('2')
    await uprava.getByRole('button', { name: 'Uložiť' }).click()
    // kód sa nezmenil (komora-e2e), ale v zozname sa neukazuje
    await expect(m.locator(':scope > li').last()).toContainText('Šatník E2E')
    await expect(m.locator(':scope > li').last()).not.toContainText('komora')
    await expect(m.locator(':scope > li').last()).toContainText(/2\sdvere/)
    await m.getByRole('button', { name: 'Upraviť – Šatník E2E' }).click()
    await page.locator('[data-miestnost]').last().getByRole('button', { name: 'Deaktivovať' }).click()
    await expect(m.locator(':scope > li').last()).toContainText('neaktívna')
  })
})

test.describe('Rozpočtár', () => {
  test.use(prihlasenyAko('rozpoctar'))

  test('číta jednotky aj miestnosti bez úprav, poradia a pridávania', async ({ page }) => {
    await otvorSpravu(page, 'ciselniky')
    await expect(page.getByText('Iba na čítanie – upravuje administrátor.')).toBeVisible()
    await expect(zoznam(page, 'Merné jednotky').locator(':scope > li').first()).toBeVisible()
    await expect(page.getByRole('button', { name: /^Upraviť|^Posunúť|^Nová/ })).toHaveCount(0)
    await zalozka(page, 'Miestnosti')
    await expect(zoznam(page, 'Miestnosti').locator(':scope > li').first()).toBeVisible()
    await expect(zoznam(page, 'Miestnosti')).toContainText(/Kúpeľňa.*2,40 × 1,80\sm/)
    await expect(page.getByRole('button', { name: /^Upraviť|^Posunúť|^Nová|^Uložiť/ })).toHaveCount(0)
    // výpočet plôch iba na čítanie
    await expect(page.getByRole('form', { name: 'Výpočet plôch' }).getByLabel('Plocha dverí')).toHaveAttribute('readonly', '')
    await overBezPretecenia(page)
  })
})

test.describe('Len na čítanie', () => {
  test.use(prihlasenyAko('citatel'))

  test('nemá prístup', async ({ page }) => {
    await otvorStranku(page, '/sprava/ciselniky')
    await expect(page.locator('[data-rz="bez-opravnenia"]')).toContainText('Nemáte oprávnenie')
    await expect(page.getByRole('list', { name: 'Merné jednotky' })).toHaveCount(0)
  })
})
