import type { Locator, Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { otvorStranku } from './priprava/hydratacia'
import { prihlasenyAko } from './priprava/k4'
import { overBezPretecenia, panelSpravy, sDatabazou, sledujChyby, upracCennik } from './priprava/k4-sprava'
import { nastavVolbyModulu, upracK7, zalozZakazkuSMiestnostami } from './priprava/k7'
import { aktivnaDefinicia, obnovDefiniciu, zalohaDefinicie, type ZalohaDefinicie } from './priprava/k7-sprava'
import { expect, test } from './priprava/test'

/**
 * Správa → Konfigurátory → 01 → **Dlaždice a voľby** – nálezy tretieho prechodu očami (kolo k21, balík B1;
 * docs/KOLO-K21.md §4):
 * - **A1** „Upraviť v cenníku“ pri neuložených zmenách: otázka krížika (Uložiť a zavrieť / Zahodiť / Pokračovať), po
 *   voľbe položka v cenníku; Späť v prehliadači vráti Dlaždice a voľby s uloženou (alebo pôvodnou) dlaždicou; bez
 *   zmien odkaz ako doteraz;
 * - **A2** odobratie predvolenej voľby a skrytie dlaždice vymenujú dotknuté rýchle štarty, karty štartov ukážu nový
 *   stav; pri skrytí bez druhej vety o existujúcich zákazkách (C10);
 * - **B1** nová položka cenníka so zápornou cenou sa nezaloží, „Zahodiť zmeny“ zahodí položku založenú v tejto úprave;
 * - **B7** odobratá voľba, ktorú používa štart a ďalší výskyt: jedna ľudská veta, stará zelená veta zmizne;
 * - **C9** „Túto podobu používa 1 zákazka“ / „používajú 2 zákazky“.
 * Definícia 01 sa po každom teste vráti zo zálohy, zákazky a položky „E2E K21 B1“ sa upracú.
 */

const PREDPONA = 'E2E K21 B1'
const KOD = 'stavba-praca'
const ADRESA = `/sprava/konfiguratory/${KOD}?zalozka=dlazdice`
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok nezávisí od šírky okna')
const nb = (t: string | null) => (t ?? '').replace(/[\u00a0\u202f]/g, ' ')

/** Karta dlaždice v Dlaždiciach a voľbách podľa presného názvu (tlačidlo „Upraviť dlaždicu … cena“). */
const kartaDlazdice = (page: Page, nazov: string) => page.locator(`button[data-dlazdica="${nazov}"]`)

async function otvorPanelDlazdice(page: Page, nazov: string): Promise<Locator> {
  await kartaDlazdice(page, nazov).click()
  const panel = panelSpravy(page, nazov)
  await expect(panel).toBeVisible()
  return panel
}

/** Text karty rýchleho štartu („30 položiek · 12 847 € · 2 bez ceny“). */
const kartaStartu = async (page: Page, nazov: string) => nb(await page.locator(`[data-start="${nazov}"] [data-rz="nahlad-startu"]`).textContent())
const pocetPoloziek = (text: string) => Number(/^(\d+) polož/.exec(text)?.[1] ?? NaN)

/** Položky cenníka s názvom (testovacie). */
async function polozkySNazvom(nazov: string): Promise<number> {
  return sDatabazou(async (db) => Number((await db.execute<{ n: string }>(sql`select count(*)::text as n from katalog_polozka where nazov = ${nazov}`)).rows[0]!.n))
}

test.describe('Admin', () => {
  test.use(prihlasenyAko('admin'))
  let zaloha: ZalohaDefinicie

  test.beforeEach(async () => {
    zaloha = await zalohaDefinicie(KOD)
  })
  test.afterEach(async () => {
    // najprv zákazky (pripínajú revízie), potom definícia
    await upracK7(PREDPONA)
    await obnovDefiniciu(zaloha)
    await upracCennik(PREDPONA)
  })

  test('A1 – „Upraviť v cenníku“ pri neuložených zmenách sa opýta; Uložiť a zavrieť → cenník, Späť → uložená dlaždica', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorStranku(page, ADRESA)
    let panel = await otvorPanelDlazdice(page, 'Stará omietka')
    const odkaz = panel.getByRole('link', { name: /^Upraviť v cenníku – / })
    await expect(odkaz).toHaveCount(1)

    // rozpracovaná dlaždica: odkaz nezavrie editor – otázka krížika s vetou o cenníku
    await panel.getByLabel('Názov', { exact: true }).fill('Stará omietka – K21')
    await expect(panel.locator('[data-rz="neulozene"]')).toBeVisible()
    await odkaz.click()
    const otazka = panel.getByRole('alertdialog', { name: 'Zmeny nie sú uložené.' })
    await expect(otazka).toBeVisible()
    await expect(otazka).toContainText('potom sa otvorí položka v cenníku')
    await expect(page).toHaveURL(/zalozka=dlazdice$/)
    await expect(panel.getByRole('button', { name: 'Uložiť a zavrieť' })).toBeFocused()
    await overBezPretecenia(page)

    // Pokračovať v úprave: editor ostáva s rozpracovaným názvom
    await panel.getByRole('button', { name: 'Pokračovať v úprave' }).click()
    await expect(otazka).toHaveCount(0)
    await expect(panel.getByLabel('Názov', { exact: true })).toHaveValue('Stará omietka – K21')

    // Uložiť a zavrieť: uloží, zavrie a otvorí položku v cenníku konfigurátora
    await odkaz.click()
    await panel.getByRole('button', { name: 'Uložiť a zavrieť' }).click()
    await expect(page).toHaveURL(new RegExp(`/sprava/konfiguratory/${KOD}\\?polozka=[0-9a-f-]{36}$`))
    await expect(page.getByRole('tab', { name: 'Položky a ceny', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('dialog').filter({ has: page.getByRole('heading', { level: 2 }) }).first()).toBeVisible()
    expect((await aktivnaDefinicia(KOD)).definicia.kroky.flatMap((k) => k.dlazdice).find((d) => d.id === 'omietka')?.nazov).toBe('Stará omietka – K21')

    // Späť v prehliadači: Dlaždice a voľby s uloženou dlaždicou
    await page.goBack()
    await expect(page).toHaveURL(/zalozka=dlazdice$/)
    await expect(kartaDlazdice(page, 'Stará omietka – K21')).toBeVisible()

    // Zahodiť zmeny: nič sa neuloží, položka v cenníku sa otvorí; Späť ukáže dlaždicu bez rozpracovanej zmeny
    panel = await otvorPanelDlazdice(page, 'Stará omietka – K21')
    await panel.getByLabel('Názov', { exact: true }).fill('Stará omietka – zahodená')
    await panel.getByRole('link', { name: /^Upraviť v cenníku – / }).click()
    await panel.getByRole('button', { name: 'Zahodiť zmeny' }).click()
    await expect(page).toHaveURL(/\?polozka=[0-9a-f-]{36}$/)
    await page.goBack()
    await expect(kartaDlazdice(page, 'Stará omietka – K21')).toBeVisible()
    await expect(kartaDlazdice(page, 'Stará omietka – zahodená')).toHaveCount(0)

    // bez zmien ide odkaz rovno (ako doteraz)
    panel = await otvorPanelDlazdice(page, 'Stará omietka – K21')
    await panel.getByRole('link', { name: /^Upraviť v cenníku – / }).click()
    await expect(page).toHaveURL(/\?polozka=[0-9a-f-]{36}$/)
    expect(chyby).toEqual([])
  })

  test('B1 – nová položka cenníka: záporný nákup nezaloží, „Zahodiť zmeny“ zahodí položku z tejto úpravy', async ({ page }) => {
    const nazov = `${PREDPONA} ${test.info().project.name} omietka`
    await otvorStranku(page, ADRESA)
    const panel = await otvorPanelDlazdice(page, 'Stará omietka')
    const vyber = panel.locator('[data-rz="vyber-polozky"]').first()
    await vyber.getByRole('button', { name: 'Zmeniť', exact: true }).click()
    await vyber.getByRole('button', { name: '+ Nová položka cenníka' }).click()
    const nova = vyber.locator('[data-rz="nova-polozka-z-vyberu"]')
    await nova.getByLabel('Názov položky').fill(nazov)
    await nova.getByLabel('Nákup / MJ (nepovinné)').fill('-3')
    await expect(nova.getByText('Číslo nesmie byť záporné.')).toBeVisible()
    const pridat = nova.getByRole('button', { name: 'Pridať do cenníka a vybrať' })
    await expect(pridat).toHaveAttribute('aria-disabled', 'true')
    // aria-disabled ostáva zastávkou a dá sa stlačiť (Playwright ho bez `force` za stlačiteľný nepovažuje)
    await pridat.click({ force: true })
    await expect(nova.getByText('Opravte označené číslo – až potom sa položka pridá.')).toBeVisible()
    expect(await polozkySNazvom(nazov)).toBe(0)
    await overBezPretecenia(page)

    // opravená cena: položka vznikne s cenou a je vybraná
    await nova.getByLabel('Nákup / MJ (nepovinné)').fill('3')
    await expect(pridat).not.toHaveAttribute('aria-disabled', 'true')
    await pridat.click()
    await expect(vyber.locator('[data-rz="polozka-cennika"]')).toContainText(nazov)
    await expect(vyber.locator('[data-rz="cena-polozky"]')).toContainText('nákup 3,00')
    expect(await polozkySNazvom(nazov)).toBe(1)

    // Zahodiť zmeny: dlaždica bez zmeny a položka, ktorú nič nepoužíva, zmizne aj z cenníka
    await panel.getByRole('button', { name: 'Zavrieť' }).click()
    await panel.getByRole('button', { name: 'Zahodiť zmeny' }).click()
    await expect(panel).toHaveCount(0)
    await expect.poll(() => polozkySNazvom(nazov)).toBe(0)
    await expect(page.locator('[data-rz="dlazdice-a-volby"] [role="status"]').first()).not.toContainText('ostala v cenníku')
  })

  test('A2 – odobratá predvolená voľba povie, čo budú dávať štarty; karty štartov ukážu nový stav', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    await otvorStranku(page, ADRESA)
    const pred = { komplet: await kartaStartu(page, 'Kompletná rekonštrukcia bytu'), malpod: await kartaStartu(page, 'Maľovanie a podlahy'), kupelna: await kartaStartu(page, 'Kúpeľňa') }
    const panel = await otvorPanelDlazdice(page, 'Plávajúca podlaha')
    await panel.getByRole('tab', { name: 'Parametre' }).click()
    await panel.getByRole('button', { name: 'Odobrať voľbu Laminát' }).click()
    await expect(panel.getByText('Voľba „Laminát“ je odstránená – uloží sa s dlaždicou. Rýchle štarty „Kompletná rekonštrukcia bytu“ a „Maľovanie a podlahy“ ju budú pridávať s voľbou Vinyl.')).toBeVisible()
    // bez potvrdzovacej otázky – Vrátiť je pri vete
    await expect(panel.getByRole('alertdialog')).toHaveCount(0)
    await expect(panel.getByRole('button', { name: 'Vrátiť' })).toBeVisible()
    await panel.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
    await expect(panel.getByText(/^Dlaždica je uložená/)).toBeVisible()
    await panel.getByRole('button', { name: 'Zavrieť' }).click()

    // karty štartov: Vinyl má inú cenu – suma sa zmení, počet ostane; štart bez podlahy bez zmeny
    await expect.poll(() => kartaStartu(page, 'Maľovanie a podlahy')).not.toBe(pred.malpod)
    expect(pocetPoloziek(await kartaStartu(page, 'Maľovanie a podlahy'))).toBe(pocetPoloziek(pred.malpod))
    expect(await kartaStartu(page, 'Kompletná rekonštrukcia bytu')).not.toBe(pred.komplet)
    expect(await kartaStartu(page, 'Kúpeľňa')).toBe(pred.kupelna)
    expect(chyby).toEqual([])
  })

  test('A2 + C9 + C10 – skrytie dlaždice vymenuje štarty, ktoré ju prestanú pridávať, bez vety dvakrát; Vrátiť', async ({ page }) => {
    iba1440()
    // zákazky na aktívnej podobe: zmena vytvorí novú revíziu (inak by sa dovetok o existujúcich zákazkách neukázal ani predtým)
    const naposledy = page.locator('[data-rz="naposledy-zmenene"]')
    await nastavVolbyModulu(await zalozZakazkuSMiestnostami(`${PREDPONA} prvá`), KOD, 'malpod')
    await otvorStranku(page, ADRESA)
    await expect(naposledy).toContainText('Túto podobu používa 1 zákazka – zmena platí pre nové, tá si nechá svoju.')
    await nastavVolbyModulu(await zalozZakazkuSMiestnostami(`${PREDPONA} druhá`), KOD, 'malpod')
    await otvorStranku(page, ADRESA)
    await expect(naposledy).toContainText('Túto podobu používajú 2 zákazky – zmena platí pre nové, tie si nechajú svoju.')
    const pred = { komplet: await kartaStartu(page, 'Kompletná rekonštrukcia bytu'), malpod: await kartaStartu(page, 'Maľovanie a podlahy') }
    await page.getByRole('button', { name: 'Ďalšie akcie – Zakrývanie' }).click()
    await page.getByRole('menuitem', { name: 'Skryť v nových zákazkách' }).click()
    const oznam = page.getByText('Dlaždica „Zakrývanie“ je skrytá – nové zákazky ju neponúknu, existujúce si ju nechajú.')
    await expect(oznam).toBeVisible()
    await expect(oznam).toHaveText('Dlaždica „Zakrývanie“ je skrytá – nové zákazky ju neponúknu, existujúce si ju nechajú. Rýchle štarty „Kompletná rekonštrukcia bytu“ a „Maľovanie a podlahy“ ju prestanú pridávať.')
    // skrytie povie dopad samo – bez vety o zákazkách na starej podobe (k24 b-B3)
    await expect(page.getByText(/Starú podobu si nechá|Zákazky s prázdnym konfigurátorom dostanú novú podobu/)).toHaveCount(0)
    // nová revízia – zákazky si nechali svoju
    await expect(naposledy).toContainText('Zmena platí pre nové zákazky.')
    // karty štartov: o položku menej
    await expect.poll(async () => pocetPoloziek(await kartaStartu(page, 'Maľovanie a podlahy'))).toBe(pocetPoloziek(pred.malpod) - 1)
    expect(pocetPoloziek(await kartaStartu(page, 'Kompletná rekonštrukcia bytu'))).toBe(pocetPoloziek(pred.komplet) - 1)

    // Vrátiť: karty ako predtým
    await page.getByRole('button', { name: 'Vrátiť' }).click()
    await expect(page.getByText('Zmena je vrátená.')).toBeVisible()
    await expect.poll(() => kartaStartu(page, 'Maľovanie a podlahy')).toBe(pred.malpod)

    // znova ponúkať: štarty ju budú znova pridávať
    await page.getByRole('button', { name: 'Ďalšie akcie – Zakrývanie' }).click()
    await page.getByRole('menuitem', { name: 'Skryť v nových zákazkách' }).click()
    await expect(oznam).toBeVisible()
    await page.getByRole('button', { name: 'Ďalšie akcie – Zakrývanie' }).click()
    await page.getByRole('menuitem', { name: 'Zobraziť v zákazkách' }).click()
    await expect(page.getByText('Dlaždica „Zakrývanie“ sa znova ponúka v nových zákazkách. Rýchle štarty „Kompletná rekonštrukcia bytu“ a „Maľovanie a podlahy“ ju budú znova pridávať.')).toBeVisible()
  })

  test('B7 – odobratá voľba, ktorú používa štart a ďalší výskyt: ľudská veta, stará zelená veta zmizne', async ({ page }) => {
    const chyby = sledujChyby(page)
    await otvorStranku(page, ADRESA)
    const panel = await otvorPanelDlazdice(page, 'Maľba')
    // uložená zmena – zelená veta pod pätkou
    await panel.getByLabel('Názov', { exact: true }).fill('Maľba K21')
    await panel.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
    const zelena = panel.getByText(/^Dlaždica je uložená/)
    await expect(zelena).toBeVisible()

    await panel.getByRole('tab', { name: 'Parametre' }).click()
    // Farba je prvý parameter – rozbalený hneď; rozbaliť iba ak nie je
    const farba = panel.locator('[data-parameter="Farba"]').getByRole('button', { name: /^Farba/ }).first()
    if ((await farba.getAttribute('aria-expanded')) === 'false') await farba.click()
    await panel.getByRole('button', { name: 'Odobrať voľbu Farebná' }).click()
    const hlasky = panel.locator('[data-rz="chyby-definicie"]')
    await expect(hlasky).toContainText('Voľbu „Farebná“ ešte používa rýchly štart Kompletná rekonštrukcia bytu')
    await expect(hlasky).toContainText('ďalší výskyt dlaždice Maľba K21')
    await expect(hlasky).toContainText('– najprv ju odtiaľ odoberte.')
    expect(nb(await hlasky.textContent())).not.toMatch(/›|nemá voľbu/)
    await expect(zelena).toHaveCount(0)
    await expect(panel.getByRole('button', { name: 'Uložiť dlaždicu' })).toHaveAttribute('aria-disabled', 'true')
    await overBezPretecenia(page)

    // Vrátiť pri voľbe: chyba zmizne
    await panel.getByRole('button', { name: 'Vrátiť' }).click()
    await expect(hlasky).toHaveCount(0)
    expect(chyby).toEqual([])
  })
})
