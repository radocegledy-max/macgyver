import type { BrowserContext, Page } from '@playwright/test'
import { notInArray, sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { nastavenieModulu } from '../lib/db/schema/sprava.ts'
import { archivujZakazkyPodlaNazvu, zalozTestovaciuZakazku, zalozZakazkuZoVzoru, zmazTestovaciuZakazku } from './priprava/databaza'
import { otvorStranku } from './priprava/hydratacia'
import { STAV_PRIHLASENIA } from './priprava/stav'
import { expect, test } from './priprava/test'

/**
 * Správa · Konfigurátory (Koncept 2 §4, iba Admin): skrytie a poradie dlaždice sa prejaví na rozcestníku (v rámci
 * skupiny; skrytá dlaždica s položkami ostane s označením) a po vrátení je všetko ako predtým; predvolená prirážka a
 * vypnutie v novej zákazke sa prejavia v novej prázdnej zákazke. Rozpočtár ani Čitateľ obrazovku nevidia.
 * Nastavenia konfigurátorov test po sebe vráti priamo v databáze (aj keď zlyhá) – ostatné testy rátajú s poradím
 * a viditeľnosťou dlaždíc.
 */

const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const dlazdica = (page: Page, cislo: number) => page.locator(`[data-rz="hub"] [data-tile="${cislo}"]`)
const dlazdiceSkupiny = (page: Page, skupina: string) =>
  page.locator(`[data-rz="hub"] [data-group="${skupina}"] [data-tile]`).evaluateAll((el) => el.map((x) => Number(x.getAttribute('data-tile'))))
/** dlaždice konfigurátorov 1–18 (bez dlaždíc-akcií Zhrnutie a Ponuka pre klienta) */
const dlazdiceKonfiguratorov = (page: Page) => page.locator('[data-rz="hub"] [data-tile]:not([data-tile="19"]):not([data-tile="ponuka"])')
const riadkySkupiny = (page: Page, skupina: string) =>
  page.locator(`[data-skupina="${skupina}"] [data-konfigurator]`).evaluateAll((el) => el.map((x) => x.getAttribute('data-konfigurator')))
const stav = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ }).first()

type Riadok = { modul_kod: string; poradie: number; skryty: boolean; predvolene_zapnuty: boolean; predvolena_prirazka: string | null }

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

let zaloha: Riadok[] = []
const zakazky: string[] = []

test.beforeAll(async () => {
  zaloha = await sDatabazou(async (db) => (await db.execute(sql`select modul_kod, poradie, skryty, predvolene_zapnuty, predvolena_prirazka from nastavenie_modulu`)).rows as Riadok[])
})

test.afterAll(async () => {
  for (const id of zakazky.splice(0)) await zmazTestovaciuZakazku(id)
  // zákazka založená cez UI, ktorej id test nestihol zapísať (zlyhanie pred presmerovaním) – aspoň do archívu
  await archivujZakazkyPodlaNazvu('E2E Konfigurátory')
  await sDatabazou(async (db) => {
    const kody = zaloha.map((r) => r.modul_kod)
    for (const r of zaloha) {
      await db.execute(
        sql`update nastavenie_modulu set poradie = ${r.poradie}, skryty = ${r.skryty}, predvolene_zapnuty = ${r.predvolene_zapnuty}, predvolena_prirazka = ${r.predvolena_prirazka} where modul_kod = ${r.modul_kod}`,
      )
    }
    // riadky, ktoré test založil (pred ním neboli) – predvolené hodnoty
    if (kody.length > 0) await db.delete(nastavenieModulu).where(notInArray(nastavenieModulu.modulKod, kody))
  })
})

async function aktivnaZakazka(context: BrowserContext): Promise<string> {
  const c = (await context.cookies()).find((x) => x.name === 'rozpocet.zakazka')
  if (!c) throw new Error('chýba cookie aktívnej zákazky')
  return decodeURIComponent(c.value).split('.')[0] as string
}

async function otvorZakazku(page: Page, id: string) {
  await otvorStranku(page, `/zakazky/${id}/otvorit`)
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('[data-rz="hub"]')).toBeVisible()
}

test.describe('Admin', () => {
  test.use({ storageState: STAV_PRIHLASENIA.admin })

  test('skrytie a poradie dlaždice na rozcestníku; skrytá s položkami ostane označená; po vrátení ako predtým', async ({ page }, info) => {
    iba1440()
    // dlhý tok cez viac obrazoviek (zakladá zákazky, ukladá) – na zaťaženom serveri trvá dlhšie
    test.slow()
    const prazdna = await zalozTestovaciuZakazku(`E2E Konfigurátory ${info.project.name} prázdna`)
    zakazky.push(prazdna)
    const vzor = await zalozZakazkuZoVzoru(`E2E Konfigurátory ${info.project.name} vzor`)
    zakazky.push(vzor)

    await otvorZakazku(page, prazdna)
    await expect(dlazdiceKonfiguratorov(page)).toHaveCount(18)
    expect(await dlazdiceSkupiny(page, 'stavba')).toEqual([1, 2, 3, 4, 17])

    // Správa → Konfigurátory: skryť Mobiliár, Klimatizácie o miesto vyššie (klávesnicou)
    await otvorStranku(page, '/sprava/konfiguratory')
    await expect(page.getByRole('heading', { level: 1, name: 'Konfigurátory' })).toBeVisible()
    await expect(page.locator('[data-konfigurator]')).toHaveCount(18)
    await page.getByRole('checkbox', { name: 'Skrytý na rozcestníku – Mobiliár' }).check()
    await expect(page.getByText('Dlaždica Mobiliár je skrytá na rozcestníku.')).toBeVisible()
    await expect(page.locator('[data-rz="pocet-konfiguratorov"]')).toContainText(/1\sskrytý/)
    const vyssie = page.getByRole('button', { name: 'Posunúť Klimatizácie vyššie' })
    await vyssie.focus()
    await page.keyboard.press('Enter')
    await expect(vyssie).toBeFocused()
    await expect.poll(() => riadkySkupiny(page, 'stavba')).toEqual(['stavba-praca', 'stavba-material', 'zdravotechnika', 'klimatizacie', 'elektroinstalacia'])
    await expect(page.locator('[data-konfigurator="klimatizacie"]')).toContainText('4. dlaždica v skupine')
    await expect(page.locator('[data-rz="zoznam-konfiguratorov"][aria-busy="true"]')).toHaveCount(0)

    // rozcestník prázdnej zákazky: Mobiliár zmizol, Klimatizácie pred Elektroinštaláciou; čísla sa nemenia
    await otvorZakazku(page, prazdna)
    await expect(dlazdiceKonfiguratorov(page)).toHaveCount(17)
    await expect(dlazdica(page, 16)).toHaveCount(0)
    expect(await dlazdiceSkupiny(page, 'stavba')).toEqual([1, 2, 3, 17, 4])
    await expect(dlazdica(page, 17)).toContainText('17')
    // dlaždice-akcie na konci ostávajú
    await expect(dlazdica(page, 19)).toBeVisible()
    await expect(page.locator('[data-rz="hub"] [data-tile="ponuka"]')).toBeVisible()

    // zákazka s položkami v Mobiliári: dlaždica ostane s tichým označením
    await otvorZakazku(page, vzor)
    await expect(dlazdica(page, 16)).toBeVisible()
    await expect(dlazdica(page, 16)).toContainText('skrytá v Správe')
    await expect(page.locator('[data-rz="hub"] [data-tile] [data-rz="skryta"]')).toHaveCount(1)

    // vrátiť: zobraziť Mobiliár, Klimatizácie späť nižšie
    await otvorStranku(page, '/sprava/konfiguratory')
    await page.getByRole('checkbox', { name: 'Skrytý na rozcestníku – Mobiliár' }).uncheck()
    await expect(page.getByText('Dlaždica Mobiliár je znova na rozcestníku.')).toBeVisible()
    await page.getByRole('button', { name: 'Posunúť Klimatizácie nižšie' }).click()
    await expect.poll(() => riadkySkupiny(page, 'stavba')).toEqual(['stavba-praca', 'stavba-material', 'zdravotechnika', 'elektroinstalacia', 'klimatizacie'])
    await expect(page.locator('[data-rz="zoznam-konfiguratorov"][aria-busy="true"]')).toHaveCount(0)
    await expect(page.locator('[data-rz="pocet-konfiguratorov"]')).toContainText('všetky na rozcestníku')
    await otvorZakazku(page, vzor)
    await expect(dlazdiceKonfiguratorov(page)).toHaveCount(18)
    expect(await dlazdiceSkupiny(page, 'stavba')).toEqual([1, 2, 3, 4, 17])
    await expect(page.locator('[data-rz="hub"] [data-rz="skryta"]')).toHaveCount(0)
  })

  test('predvolená prirážka a vypnutie v novej zákazke sa prejavia v novej prázdnej zákazke; neplatná prirážka pri poli', async ({ page, context }, info) => {
    iba1440()
    // dlhý tok cez viac obrazoviek (zakladá zákazky, ukladá) – na zaťaženom serveri trvá dlhšie
    test.slow()
    await otvorStranku(page, '/sprava/konfiguratory')
    const prirazka = page.getByRole('textbox', { name: 'Predvolená prirážka – Okná' })
    const povodna = await prirazka.inputValue()
    const zapnuty = page.getByRole('checkbox', { name: 'Zapnutý v novej zákazke – Kovovýroba' })
    await expect(zapnuty).toBeChecked()

    await prirazka.fill('abc')
    await prirazka.press('Enter')
    await expect(prirazka).toHaveAttribute('aria-invalid', 'true')
    await expect(page.locator('[data-konfigurator="okna"]')).toContainText('Predvolená prirážka musí byť od 0 do 1 000 %')
    await prirazka.fill('33')
    await prirazka.press('Enter')
    await expect(page.getByText('Okná: predvolená prirážka 33,0 %.')).toBeVisible()
    await zapnuty.uncheck()
    await expect(page.getByText('Kovovýroba bude v novej zákazke vypnutý.')).toBeVisible()
    await expect(page.locator('[data-rz="pocet-konfiguratorov"]')).toContainText(/1\svypnutý v novej zákazke/)

    // nová prázdna zákazka z UI
    await otvorStranku(page, '/zakazky')
    await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
    const formular = page.locator('[data-rz="nova-zakazka"]')
    await formular.getByRole('button', { name: 'Prázdna' }).click()
    await formular.getByLabel('Názov zákazky').fill(`E2E Konfigurátory ${info.project.name} prirážka`)
    await formular.getByRole('button', { name: 'Založiť zákazku' }).click()
    // založenie zákazky so šablónou a presmerovanie na rozcestník môže na zaťaženom serveri chvíľu trvať
    await expect(page).toHaveURL(/\/$/, { timeout: 30_000 })
    zakazky.push(await aktivnaZakazka(context))
    await expect(dlazdica(page, 8)).toContainText('Vypnutý')
    await expect(dlazdica(page, 7)).not.toContainText('Vypnutý')
    await otvorStranku(page, '/modul/okna')
    // pohľad Konfigurátor má prirážku v súhrne (od 1 280 px vpravo, inak pás dole) – stačí prvé pole
    await expect(page.getByLabel('Prirážka modulu presne, v percentách').first()).toHaveValue('33')

    // späť
    await otvorStranku(page, '/sprava/konfiguratory')
    await page.getByRole('textbox', { name: 'Predvolená prirážka – Okná' }).fill(povodna)
    await page.getByRole('textbox', { name: 'Predvolená prirážka – Okná' }).press('Enter')
    await expect(stav(page)).toContainText('Okná:')
    await page.getByRole('checkbox', { name: 'Zapnutý v novej zákazke – Kovovýroba' }).check()
    await expect(page.getByText('Kovovýroba bude v novej zákazke zapnutý.')).toBeVisible()
    await page.reload()
    await expect(page.getByRole('textbox', { name: 'Predvolená prirážka – Okná' })).toHaveValue(povodna)
    await expect(page.getByRole('checkbox', { name: 'Zapnutý v novej zákazke – Kovovýroba' })).toBeChecked()
  })

  test('rozloženie: skupiny s 18 konfigurátormi, bez vodorovného posuvu vo všetkých šírkach', async ({ page }) => {
    await otvorStranku(page, '/sprava/konfiguratory')
    await expect(page.locator('[data-konfigurator]')).toHaveCount(18)
    await expect(page.locator('[data-skupina]')).toHaveCount(4)
    const [sirkaDok, okno] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
    expect(sirkaDok).toBeLessThanOrEqual(okno as number)
  })
})

for (const [rola, popis] of [
  ['rozpoctar', 'Rozpočtár'],
  ['citatel', 'Len na čítanie'],
] as const) {
  test.describe(popis, () => {
    test.use({ storageState: STAV_PRIHLASENIA[rola] })

    test('Konfigurátory nevidí (ani v navigácii)', async ({ page }) => {
      iba1440()
      await otvorStranku(page, '/sprava/konfiguratory')
      await expect(page.getByRole('heading', { level: 1, name: 'Konfigurátory' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Nemáte oprávnenie' })).toBeVisible()
      await expect(page.locator('[data-konfigurator]')).toHaveCount(0)
      await expect(page.getByRole('navigation', { name: 'Správa' }).getByRole('link', { name: 'Konfigurátory' })).toHaveCount(0)
    })
  })
}
