import { expect, test } from './priprava/test'
import { pockajNaHydrataciu } from './priprava/hydratacia'
import { cakajNaUlozenie, nazovZakazky, otvorZakazku, otvorZakazky, spodnaLista, upracZakazky, vratitZmenu, zalozZakazku, zalozZakazkuVUi } from './priprava/k4'
import { dlazdica, krok2, nastavZapnuteModuly, poleVymery, viacVymer, vymeryZakazky } from './priprava/k4-kroky12'
import { pridajVymeru } from './priprava/k4-skladanie'
import { boxMiestnosti, poleMiestnosti } from './priprava/k7-miestnosti'
import { dynamicky } from './priprava/k7-skladanie'
import { zakazkaPodlaNazvu } from './priprava/plan'
import { boxVymer, docasnaPolozkaCennika } from './priprava/k8'
import { GENERICKY } from './priprava/k4-skladanie'
import { modulyBezDefinicie } from './priprava/bez-definicie'

/**
 * Kolo k8 – krok 2 „Výmery“ ponúka prázdne pole bežnej výmery iba vtedy, keď ju potrebuje zapnutý konfigurátor bez
 * definície (predvolená väzba aktívnej položky jeho cenníka alebo výmera jeho aktívnej zostavy, s operandmi odvodených).
 * Nová zákazka iba s 01 Stavba – práca (dynamický – počíta z miestností) nemá box „Ďalšie výmery“ ani výmery vzorového
 * bytu; s konfigurátorom bez definície, ktorého položka je naviazaná na laminát, ponúkne iba „Podlaha – laminát“ a jej
 * vyplnenie nič iné nezaloží; výmery, ktoré zákazka už má, sa ukazujú ako doteraz. Zákazky z testu sa po ňom zmažú.
 *
 * Kolo k16: Podlaha je dynamický konfigurátor 05 (výmery nepotrebuje) – konfigurátor bez definície je Režijné náklady
 * (`GENERICKY`) s dočasnou položkou cenníka s predvolenou väzbou „Podlaha – laminát“ (ako zostava Podlahy kedysi).
 */

const ZAKLAD = 'K8 výmery'
/** výmery vzorového bytu, ktoré majiteľ v kroku 2 novej zákazky vidieť nechcel */
const VYMERY_VZORU = ['Plocha stien', 'Plocha stropov', 'Podlaha – laminát', 'Dlažba 60 × 60', 'Obklad 120 × 60', 'Mozaika 30 × 30', 'Maľba zelená']
const VETA_IBA_MIESTNOSTI = 'Zadajte miestnosti – konfigurátory z nich vypočítajú plochy. Zmeniť a doplniť ich môžete kedykoľvek.'
const VETA_S_VYMERAMI = 'Zadajte miestnosti – konfigurátory z nich vypočítajú plochy. Ostatné výmery sú nepovinné, množstvá sa z nich predvyplnia a doplniť ich môžete aj neskôr.'

// tabuľkový konfigurátor (bez definície): po k17 má definíciu každý modul 01 – 18, tento súbor si ju zruší (docs/KOLO-K17.md K6)
modulyBezDefinicie([GENERICKY])

test.afterAll(() => upracZakazky(ZAKLAD))

test('nová zákazka iba s 01 Stavba – práca: krok 2 bez „Ďalšie výmery“ a bez výmer vzoru; miestnosť → Ďalej otvorí dynamický konfigurátor', async ({ page }, testInfo) => {
  const nazov = nazovZakazky(ZAKLAD, testInfo)
  // ——— Zákazky → Nová zákazka → krok 1: iba Stavba – práca → Ďalej
  await otvorZakazky(page)
  await pockajNaHydrataciu(page)
  await zalozZakazkuVUi(page, { nazov })
  const id = (await zakazkaPodlaNazvu(nazov))?.zakazkaId as string
  expect(id).toBeTruthy()
  await pockajNaHydrataciu(page)
  await dlazdica(page, 'Stavba – práca').click()
  await cakajNaUlozenie(page)
  await spodnaLista(page).dalej.click()

  // ——— krok 2: otázka, veta o miestnostiach, box Miestnosti a pod ním iba zbalené „Viac výmer a úpravy“
  await expect(page).toHaveURL(/\/vymery$/)
  await pockajNaHydrataciu(page)
  const k = krok2(page)
  await expect(k.getByRole('heading', { level: 1 })).toHaveText('Aké sú miestnosti a výmery?')
  await expect(k).toContainText(VETA_IBA_MIESTNOSTI)
  await expect(k).not.toContainText('Ostatné výmery sú nepovinné')
  await expect(boxMiestnosti(page)).toContainText('Zatiaľ žiadne miestnosti.')
  await expect(boxVymer(page)).toHaveCount(0)
  await expect(page.locator('[data-rz="polia-vymer"]')).toHaveCount(0)
  await expect(k).not.toContainText('Ďalšie výmery')
  await expect(k).not.toContainText('Ďalšie výmery (mimo miestností) zatiaľ nie sú.')
  for (const n of VYMERY_VZORU) await expect(k).not.toContainText(n)
  await expect(viacVymer(page)).toHaveAttribute('aria-expanded', 'false')
  const [m, v] = await Promise.all([boxMiestnosti(page).boundingBox(), viacVymer(page).boundingBox()])
  expect(m && v && m.y + m.height <= v.y).toBe(true)

  // miestnosť čipom šablóny; žiadna výmera nevznikne, box výmer sa neobjaví
  await boxMiestnosti(page).getByRole('group', { name: 'Pridať miestnosť' }).getByRole('button', { name: 'Obývačka', exact: true }).click()
  await expect(poleMiestnosti(page, 'm1', 'nazov')).toHaveValue('Obývačka')
  await cakajNaUlozenie(page)
  await expect(boxVymer(page)).toHaveCount(0)
  expect(await vymeryZakazky(id)).toEqual([])

  // „Viac výmer a úpravy“: prázdna tabuľka s vetou a pridaním vlastnej výmery
  await viacVymer(page).click()
  const vsetky = page.locator('[data-rz="vsetky-vymery"]')
  await expect(vsetky).toContainText('Ďalšie výmery (mimo miestností) zatiaľ nie sú.')
  await expect(vsetky.getByRole('button', { name: 'Pridať výmeru' })).toBeVisible()
  for (const n of VYMERY_VZORU) await expect(vsetky).not.toContainText(n)

  // ——— Ďalej: Skladanie → dynamický konfigurátor 01 s tou istou miestnosťou
  await expect(spodnaLista(page).dalej).toHaveText('Ďalej: Skladanie')
  await spodnaLista(page).dalej.click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca$/)
  await expect(dynamicky(page)).toBeVisible()
  await expect(page.locator('[data-rz="pas-miestnosti"]')).toContainText('Obývačka')
})

test('01 + konfigurátor bez definície s položkou na laminát: jediné pole „Podlaha – laminát“; vyplnenie založí iba ju (bez dlažby a Podlahy spolu), Vrátiť zmenu ju vráti', async ({ page }, testInfo) => {
  const zmazPolozku = await docasnaPolozkaCennika({ nazov: `${ZAKLAD} laminát ${testInfo.project.name}`, modulKod: GENERICKY, vazba: 'podlaha_laminat' })
  try {
    const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
    await nastavZapnuteModuly(id, ['stavba-praca', GENERICKY])
    await otvorZakazku(page, id, 2)
    const k = krok2(page)
    await expect(k).toContainText(VETA_S_VYMERAMI)
    await expect(boxVymer(page).getByRole('heading', { name: 'Ďalšie výmery' })).toBeVisible()
    await expect(page.locator('[data-rz="polia-vymer"] input')).toHaveCount(1)
    const laminat = poleVymery(page, 'Podlaha – laminát')
    await expect(laminat).toHaveValue('')
    for (const n of VYMERY_VZORU.filter((x) => x !== 'Podlaha – laminát')) await expect(k).not.toContainText(n)

    await laminat.fill('30,24')
    await laminat.press('Enter')
    await expect(laminat).toHaveValue('30,24')
    await cakajNaUlozenie(page)
    const vymery = await vymeryZakazky(id)
    expect(vymery.map((x) => [x.kod, x.nazov, x.vyraz])).toEqual([['podlaha_laminat', 'Podlaha – laminát', null]])
    expect(Number(vymery[0]?.hodnota)).toBe(30.24)
    // nič navyše: jediné pole, žiadne odvodené výmery
    await expect(page.locator('[data-rz="polia-vymer"] input')).toHaveCount(1)
    await expect(page.locator('[data-rz="odvodene-vymery"]')).toHaveCount(0)

    await vratitZmenu(page).click()
    await expect(laminat).toHaveValue('')
    await cakajNaUlozenie(page)
    expect(await vymeryZakazky(id)).toEqual([])
  } finally {
    await zmazPolozku()
  }
})

test('výmery, ktoré zákazka už má, ostávajú: iba 01 so stenami → jedno vyplnené pole; s konfigurátorom na laminát aj prázdny laminát', async ({ page }, testInfo) => {
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo))
  await nastavZapnuteModuly(id, ['stavba-praca'])
  await pridajVymeru(id, { kod: 'steny', nazov: 'Plocha stien', hodnota: '30' })
  await otvorZakazku(page, id, 2)
  await expect(krok2(page)).toContainText(VETA_S_VYMERAMI)
  await expect(page.locator('[data-rz="polia-vymer"] input')).toHaveCount(1)
  await expect(poleVymery(page, 'Plocha stien')).toHaveValue('30,00')

  // konfigurátor bez definície s položkou naviazanou na laminát (kolo k16 – Podlaha je dynamická)
  const zmazPolozku = await docasnaPolozkaCennika({ nazov: `${ZAKLAD} laminát ostávajú ${testInfo.project.name}`, modulKod: GENERICKY, vazba: 'podlaha_laminat' })
  try {
    await nastavZapnuteModuly(id, ['stavba-praca', GENERICKY])
    await page.reload()
    await pockajNaHydrataciu(page)
    await expect(page.locator('[data-rz="polia-vymer"] label')).toHaveText([/^Plocha stien/, /^Podlaha – laminát/])
    await expect(poleVymery(page, 'Plocha stien')).toHaveValue('30,00')
    await expect(poleVymery(page, 'Podlaha – laminát')).toHaveValue('')
    await expect(krok2(page)).not.toContainText('Dlažba 60 × 60')
  } finally {
    await zmazPolozku()
  }
})
