import { expect, test } from './priprava/test'
import { dialogNovejZakazky, nastrojeRamu, otvorZakazky, upracZakazkuPodlaNazvu } from './priprava/k4'
import { upracCennik, zalozPolozkuCennika } from './priprava/k4-sprava'
import { otvorStranku } from './priprava/hydratacia'
import { pocetPoloziekModulu, upracSkripty, zalozSkript } from './priprava/k10-agent-zaklad'

/**
 * Kolo k10 / agent – zákazka: Nová zákazka „Začať skriptom“ (nič vybrané vopred, zákazka sa založí a skript použije
 * v jednej transakcii, výsledok s „Vrátiť“ na kroku 1) a predvyplnenie z panela agenta (`?nova=1&nazov=…&skript=…`).
 * Skripty, položky cenníka a zákazky testu sa po teste zmažú.
 */

const P = 'E2E K10 zakazka'
const NB = '[\\s\\u00A0\\u202F]'

let skript = ''
let polozky: string[] = []

test.beforeAll(async ({}, testInfo) => {
  const znacka = `${P} ${testInfo.project.name}`
  await upracSkripty(znacka)
  await upracCennik(znacka)
  polozky = [await zalozPolozkuCennika(`${znacka} laminát`, { modul: 'podlaha', nakup: '12' }), await zalozPolozkuCennika(`${znacka} lišta`, { modul: 'podlaha', nakup: '3' })]
  skript = await zalozSkript(
    `${znacka} skript`,
    [
      { druh: 'konfiguratory', kody: ['podlaha'] },
      {
        druh: 'polozky',
        modul: 'podlaha',
        polozky: [
          { katalogPolozkaId: polozky[0]!, nazov: 'laminát', pravidlo: { druh: 'pevne', mnozstvo: '20' } },
          { katalogPolozkaId: polozky[1]!, nazov: 'lišta', pravidlo: { druh: 'pevne', mnozstvo: '18' } },
        ],
      },
    ],
    { popis: 'Laminát s lištami.' },
  )
})

test.afterAll(async ({}, testInfo) => {
  const znacka = `${P} ${testInfo.project.name}`
  await upracZakazkuPodlaNazvu(`${znacka} nová`)
  await upracZakazkuPodlaNazvu(`${znacka} z panela`)
  await upracZakazkuPodlaNazvu(`${znacka} prázdna`)
  await upracSkripty(znacka)
  await upracCennik(znacka)
})

test('Nová zákazka so skriptom: nič vybrané vopred, jedna transakcia, výsledok s Vrátiť na kroku 1', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const znacka = `${P} ${testInfo.project.name}`
  const nazov = `${znacka} nová`
  await otvorZakazky(page)
  await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
  const d = dialogNovejZakazky(page)
  await expect(d).toBeVisible()
  const riadok = d.locator('[data-rz="zacat-skriptom"]')
  const cip = riadok.getByRole('button', { name: `${znacka} skript` })
  await expect(cip).toHaveAttribute('aria-pressed', 'false')
  await expect(riadok).toContainText('Bez skriptu začnete s prázdnou zákazkou.')
  await d.getByLabel('Názov zákazky').fill(nazov)
  await cip.click()
  await expect(cip).toHaveAttribute('aria-pressed', 'true')
  await expect(riadok).toContainText('Laminát s lištami.')
  // druhý klik výber zruší, tretí vráti
  await cip.click()
  await expect(cip).toHaveAttribute('aria-pressed', 'false')
  await cip.click()
  await d.getByRole('button', { name: 'Založiť zákazku', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  const hlaska = page.locator('[data-rz="hlaska-planu"]')
  await expect(hlaska).toContainText(new RegExp(`Zákazka je založená so skriptom „${znacka} skript“\\. Pridané 2${NB}položky do konfigurátora Podlaha`))
  await expect(hlaska).not.toContainText('Zapnuté:')
  expect(await pocetPoloziekModulu(nazov, 'podlaha')).toBe(2)
  await hlaska.getByRole('button', { name: 'Vrátiť' }).click()
  await expect(hlaska).toContainText('Skript je vrátený – zákazka je prázdna.')
  await expect.poll(() => pocetPoloziekModulu(nazov, 'podlaha')).toBe(0)
})

test('z panela agenta: názov a skript predvyplnené adresou; bez skriptu prázdna zákazka', async ({ page }, testInfo) => {
  const znacka = `${P} ${testInfo.project.name}`
  await otvorStranku(page, `/zakazky?nova=1&nazov=${encodeURIComponent(`${znacka} z panela`)}&skript=${skript}`)
  const d = dialogNovejZakazky(page)
  await expect(d).toBeVisible()
  await expect(d.getByLabel('Názov zákazky')).toHaveValue(`${znacka} z panela`)
  await expect(d.getByRole('button', { name: `${znacka} skript` })).toHaveAttribute('aria-pressed', 'true')
  // bez skriptu: odznačiť a založiť – prázdna zákazka, žiadna hláška skriptu
  await d.getByRole('button', { name: `${znacka} skript` }).click()
  await d.getByLabel('Názov zákazky').fill(`${znacka} prázdna`)
  await d.getByRole('button', { name: 'Založiť zákazku', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('[data-rz="hlaska-planu"]')).not.toContainText('skriptom')
  expect(await pocetPoloziekModulu(`${znacka} prázdna`, 'podlaha')).toBe(0)
})

test('čip skriptu v paneli Agent na Zákazkach: panel sa zavrie, Nová zákazka má skript vybraný a názov sa dá písať', async ({ page }, testInfo) => {
  const znacka = `${P} ${testInfo.project.name}`
  await otvorZakazky(page)
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  const panel = page.getByRole('dialog', { name: 'Agent' })
  await expect(panel).toBeVisible()
  await panel.locator('[data-rz="agent-skripty"]').getByRole('link', { name: `${znacka} skript` }).click()
  // dialóg Nová zákazka je modálny – panel za ním neostane (na mobile by ho zablokoval)
  await expect(panel).toHaveCount(0)
  const d = dialogNovejZakazky(page)
  await expect(d).toBeVisible()
  await expect(d.getByRole('button', { name: `${znacka} skript` })).toHaveAttribute('aria-pressed', 'true')
  await d.getByLabel('Názov zákazky').fill(`${znacka} z čipu`)
  await expect(d.getByLabel('Názov zákazky')).toHaveValue(`${znacka} z čipu`)
  await d.getByRole('button', { name: 'Zrušiť' }).click()
  await expect(d).toHaveCount(0)
})
