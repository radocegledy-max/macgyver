import type { Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../lib/db/klient.ts'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { prihlasenyAko } from './priprava/k4'
import { iba1440, otvorSpravu, overBezPretecenia, panelSpravy, sledujChyby } from './priprava/k4-sprava'
import { expect, test } from './priprava/test'

/**
 * Správa · História zmien vo Vzhľade B (§4.7, iba Admin): zmena, ktorú test práve spravil (úprava dodávateľa), je
 * navrchu tabuľky v boxe čitateľne (čo, čoho sa týka, pole, stará → nová, kto, Správa); filtre zákazka, kto a druh
 * zmeny v jednom riadku, obdobie pod „Viac filtrov“ – všetky v adrese (aj po obnovení stránky); stránkovanie Novšie /
 * Staršie v pätke boxu. Rozpočtár ani Čitateľ históriu nevidia. Dodávateľa z testu po sebe zmaže priamo v databáze.
 */

const ZAKLAD = 'K4 E2E história'
const zaznamy = (page: Page) => page.getByRole('table', { name: 'Zmeny' }).locator('tbody > tr')

async function zmazDodavatelovZTestu(): Promise<void> {
  const adresa = process.env.DATABASE_URL_TEST as string
  overTestovaciuDatabazu(adresa)
  const db = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e' })
  try {
    await db.execute(sql`delete from dodavatel where nazov like ${`${ZAKLAD}%`}`)
  } finally {
    await db.$client.end()
  }
}

test.afterAll(() => zmazDodavatelovZTestu())

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))

  test('zmena z testu je navrchu čitateľne; druh, kto, zákazka a obdobie v adrese; stránkovanie', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    test.slow()
    const chyby = sledujChyby(page)
    const meno = `${ZAKLAD} ${testInfo.project.name} ${Date.now().toString(36)}`

    // zmena v Správe: nový dodávateľ a jeho kontakt
    await otvorSpravu(page, 'dodavatelia')
    await pockajNaHydrataciu(page)
    await page.getByRole('button', { name: 'Nový dodávateľ' }).click()
    await panelSpravy(page, 'Nový dodávateľ').getByLabel('Názov').fill(meno)
    await panelSpravy(page, 'Nový dodávateľ').getByRole('button', { name: 'Pridať dodávateľa' }).click()
    await page.locator(`[data-dodavatel="${meno}"]`).getByRole('button').click()
    await panelSpravy(page, meno).getByLabel('Kontaktná osoba').fill('Ján Testovací')
    await panelSpravy(page, meno).getByRole('button', { name: 'Uložiť zmeny' }).click()
    await expect(panelSpravy(page, meno)).toHaveCount(0)

    await otvorSpravu(page, 'historia')
    await pockajNaHydrataciu(page)
    await expect(page.locator('[data-rz="pocet-zaznamov"]')).toContainText(/záznam/)
    const prvy = zaznamy(page).first()
    await expect(prvy).toContainText('Upravený dodávateľ')
    await expect(prvy).toContainText(meno)
    await expect(prvy).toContainText('Ján Testovací')
    await expect(prvy).toContainText('E2E Admin')
    await expect(prvy).toContainText('Správa')
    // technický kľúč operácie sa neukazuje; hlavička tabuľky
    await expect(page.getByRole('table', { name: 'Zmeny' })).not.toContainText('dodavatel.uprav')
    await expect(page.getByRole('table', { name: 'Zmeny' }).getByRole('columnheader')).toHaveText(['Kedy', 'Kto', 'Zákazka', 'Čo', 'Zmena'])

    const filtre = page.locator('[data-rz="filtre-historie"]')
    // druh zmeny → adresa a iba zmeny dodávateľov; po obnovení stránky ostane
    await filtre.getByLabel('Druh zmeny').selectOption({ label: 'Dodávatelia' })
    await expect(page).toHaveURL(/druh=dodavatelia/)
    await expect(zaznamy(page).first()).toContainText(meno)
    for (const text of await zaznamy(page).allInnerTexts()) expect(text).toMatch(/dodávateľ/i)
    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(page.locator('[data-rz="filtre-historie"]').getByLabel('Druh zmeny')).toHaveValue('dodavatelia')

    // kto → iba E2E Admin
    await filtre.getByLabel('Kto').selectOption({ label: 'E2E Admin' })
    await expect(page).toHaveURL(/kto=/)
    await expect(page).toHaveURL(/druh=dodavatelia/)
    await expect(zaznamy(page)).not.toHaveCount(0)
    for (const text of await zaznamy(page).allInnerTexts()) expect(text).toContain('E2E Admin')

    // obdobie pod „Viac filtrov“: v budúcnosti → prázdny stav; Do pred Od → hláška pri poli, filter sa nezmení
    const viac = filtre.getByRole('button', { name: 'Viac filtrov' })
    await expect(viac).toHaveAttribute('aria-expanded', 'false')
    await viac.click()
    await expect(viac).toHaveAttribute('aria-expanded', 'true')
    const od = filtre.getByLabel('Od', { exact: true })
    await od.fill('1.1.2099')
    await expect(page).toHaveURL(/od=2099-01-01/)
    await od.press('Tab')
    await expect(od).toHaveValue('1. 1. 2099')
    const doPole = filtre.getByLabel('Do', { exact: true })
    await doPole.fill('31. 12. 2098')
    await doPole.press('Tab')
    await expect(doPole).toHaveAttribute('aria-invalid', 'true')
    await expect(doPole).toHaveAccessibleDescription('Dátum musí byť 1. 1. 2099 alebo neskôr.')
    await expect(page).not.toHaveURL(/do=/)
    await expect(page.getByText('Pre tento výber nie sú žiadne zmeny.')).toBeVisible()
    // obdobie v adrese → „Viac filtrov“ je po obnovení rozbalené
    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(page.locator('[data-rz="obdobie-historie"]')).toBeVisible()
    await page.getByRole('link', { name: 'Zrušiť filtre' }).click()
    await expect(page).toHaveURL(/\/sprava\/historia$/)

    // zákazka → riadky so zákazkou a odkazom na jej údaje
    const vyberZakazky = page.locator('[data-rz="filtre-historie"]').getByLabel('Zákazka')
    const vzor = vyberZakazky.locator('option').filter({ hasText: /^\d{4}-\d{3,} · VZOR – s klimatizáciami$/ })
    await vyberZakazky.selectOption((await vzor.first().getAttribute('value')) ?? '')
    await expect(page).toHaveURL(/zakazka=[0-9a-f-]{36}/)
    await expect(zaznamy(page).first().getByRole('link', { name: /VZOR – s klimatizáciami/ })).toHaveAttribute('href', /^\/zakazky\/[0-9a-f-]{36}$/)
    // mimo zákaziek = zmeny Správy
    await vyberZakazky.selectOption('mimo')
    await expect(page).toHaveURL(/zakazka=mimo/)
    await expect(zaznamy(page).first()).toContainText('Správa')

    // stránkovanie (naplnenie Správy má stovky záznamov)
    await page.getByRole('link', { name: 'Zrušiť filtre' }).click()
    await expect(page).toHaveURL(/\/sprava\/historia$/)
    await expect(page.locator('[data-rz="filtre-historie"]').getByLabel('Zákazka')).toHaveValue('')
    await expect(page.locator('[data-rz="pocet-zaznamov"]')).toContainText(/Strana 1 z \d+/)
    const strankovanie = page.getByRole('region', { name: 'Záznamy histórie' }).locator('..').getByRole('navigation', { name: 'Stránkovanie histórie' })
    await strankovanie.getByRole('link', { name: 'Staršie' }).click()
    await expect(page).toHaveURL(/strana=2/)
    await expect(page.locator('[data-rz="pocet-zaznamov"]')).toContainText(/Strana 2 z \d+/)
    await expect(zaznamy(page)).toHaveCount(50)
    await strankovanie.getByRole('link', { name: 'Novšie' }).click()
    await expect(page).toHaveURL(/\/sprava\/historia$/)
    expect(chyby).toEqual([])
  })

  test('ručne upravená adresa: neplatné hodnoty filtra sa ignorujú, stránka sa nerozbije', async ({ page }, testInfo) => {
    test.skip(!iba1440(testInfo.project.name), 'funkčný tok nezávisí od šírky okna')
    await otvorSpravu(page, 'historia', '?druh=nezmysel&od=zajtra&zakazka=123&strana=-4')
    const filtre = page.locator('[data-rz="filtre-historie"]')
    await expect(filtre.getByLabel('Druh zmeny')).toHaveValue('')
    await expect(filtre.getByLabel('Zákazka')).toHaveValue('')
    await expect(zaznamy(page).first()).toBeVisible()
  })
})

for (const [rola, popis] of [
  ['rozpoctar', 'Rozpočtár'],
  ['citatel', 'Len na čítanie'],
] as const) {
  test.describe(popis, () => {
    test.use(prihlasenyAko(rola))

    test('Históriu zmien nevidí', async ({ page }, testInfo) => {
      test.skip(!iba1440(testInfo.project.name), 'oprávnenie nezávisí od šírky okna')
      await otvorSpravu(page, 'historia')
      await expect(page.getByText('Nemáte oprávnenie')).toBeVisible()
      await expect(page.getByRole('table', { name: 'Zmeny' })).toHaveCount(0)
    })
  })
}

/** Stav sondy v prehliadači (test „obnovenie stránky pri neskoro odhalenom obsahu“). */
type Sonda = { __odlozene: number; __najviacFiltrov: number }
const sonda = (page: Page) => page.evaluate(() => ({ odlozene: (window as unknown as Sonda).__odlozene, najviacFiltrov: (window as unknown as Sonda).__najviacFiltrov }))

/**
 * Kolo k21 T – príčina nestáleho „dva výbery Druh zmeny po obnovení“ na konci celej sady desk-1440: obsah stránky,
 * ktorý server dostreamoval (hranica `loading.tsx`), React odhalí až na najbližší snímok prehliadača (skript `$RV`).
 * Pri veľkých dátach rámu (aktívna vzorová zákazka) je prehliadač zaneprázdnený a hydratácia rámu príde skôr. Keď vtedy
 * provider rámu zmení hodnotu kontextu (registrácie palety, kontajner Agenta, modálnosť panela pod 768 px, téma podľa
 * systému), React obsah stránky nehydratuje, ale vykreslí nanovo na klientovi – a serverová kópia ostane v skrytom
 * `<div hidden id="S:0">`, kým ju odhalenie neodstráni: v DOM sú dva filtre. Test odhalenie odloží o 1,5 s (ako
 * vyhladovaný snímok) a overí, že sa filter ani na chvíľu nezdvojí a po odhalení funguje. Beží pri každej šírke
 * (modálnosť) v tmavom režime bez uloženej voľby témy (téma podľa systému sa po hydratácii opraví).
 */
test.describe('obnovenie stránky pri neskoro odhalenom obsahu zo servera', () => {
  test.use({ ...prihlasenyAko('admin'), colorScheme: 'dark' })

  test('filter sa nezdvojí: obsah zo servera sa po odhalení hydratuje, nevykreslí sa nanovo', async ({ page }) => {
    const chyby = sledujChyby(page)
    await page.addInitScript(() => {
      const w = window as unknown as Sonda
      w.__odlozene = 0
      w.__najviacFiltrov = 0
      // React v prúde HTML definuje `$RV` (odhalenie dokončených hraníc) – každé volanie sa odloží o 1,5 s
      let odhal: ((...a: unknown[]) => void) | undefined
      Object.defineProperty(window, '$RV', {
        configurable: true,
        get: () =>
          odhal &&
          ((...a: unknown[]) => {
            w.__odlozene++
            setTimeout(() => odhal?.(...a), 1500)
          }),
        set: (f: (...a: unknown[]) => void) => {
          odhal = f
        },
      })
      // najväčší počet filtrov v DOM po každej zmene stromu (zachytí aj prechodný stav)
      new MutationObserver(() => {
        w.__najviacFiltrov = Math.max(w.__najviacFiltrov, document.querySelectorAll('[data-rz="filtre-historie"]').length)
      }).observe(document, { childList: true, subtree: true })
    })
    // filter z adresy, ktorý je vždy medzi voľbami („Mimo zákaziek“ – druhy zmien a ľudia sú iba tí z histórie)
    await otvorStranku(page, '/sprava/historia?zakazka=mimo')
    // odhalenie sa naozaj odložilo – inak test nič neoveruje (React zmenil skript odhalenia → test treba upraviť)
    await expect.poll(async () => (await sonda(page)).odlozene, { message: 'odhalenie obsahu zo servera sa neodložilo' }).toBeGreaterThan(0)
    const filtre = page.locator('[data-rz="filtre-historie"]')
    await expect(filtre.getByRole('combobox', { name: 'Zákazka' })).toHaveValue('mimo', { timeout: 10_000 })
    await expect(filtre).toHaveCount(1)
    expect((await sonda(page)).najviacFiltrov).toBe(1)
    // po odhalení je stránka živá (hydratovaná): „Viac filtrov“ rozbalí obdobie
    const viac = filtre.getByRole('button', { name: 'Viac filtrov' })
    await expect(viac).toHaveAttribute('aria-expanded', 'false')
    await viac.click()
    await expect(viac).toHaveAttribute('aria-expanded', 'true')
    await expect(page.locator('[data-rz="obdobie-historie"]')).toBeVisible()
    await expect(filtre).toHaveCount(1)
    expect((await sonda(page)).najviacFiltrov).toBe(1)
    expect(chyby).toEqual([])
  })
})

test.describe('rozloženie', () => {
  test.use(prihlasenyAko('admin'))

  test('stránka nepreteká; široká tabuľka sa na úzkej obrazovke posúva vo vlastnom boxe (aj klávesnicou)', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorSpravu(page, 'historia')
    await pockajNaHydrataciu(page)
    await expect(zaznamy(page).first()).toBeVisible()
    await overBezPretecenia(page)
    const box = page.getByRole('region', { name: 'Záznamy histórie' })
    await expect(box).toHaveAttribute('tabindex', '0')
    if ((page.viewportSize()?.width ?? 0) < 768) {
      expect(await box.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
      await box.focus()
      await page.keyboard.press('ArrowRight')
      await expect.poll(() => box.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
    }
    expect(chyby).toEqual([])
  })
})
