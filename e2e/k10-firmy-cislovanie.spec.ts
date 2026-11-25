import type { Locator, Page } from '@playwright/test'
import { obnovNastavenia } from './priprava/databaza'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { dialogNovejZakazky, nazovZakazky, otvorZakazky, prihlasenyAko, upracZakazky } from './priprava/k4'
import { BEZ_UPOZORNENI, bezVodorovnehoPosuvu, otvorPonuku, ponuka, sledujChyby, zalozZakazkuPonuky } from './priprava/k4-ponuka'
import { otvorSpravu } from './priprava/k4-sprava'
import { udajeFirmy } from './priprava/k9-firmy'
import { FIRMY_E2E, idFiriem, nastavFirmuZakazky, pripravFirmy, zakazkaPodlaNazvu } from './priprava/k9-zakazka'
import { cislaPonukZDb, cislo, cisloZakazkyZDb, firmaPodlaNazvu, firmaZDb, nastavPredponu, poslednePoradie, ROK } from './priprava/k10-firmy'
import { expect, test } from './priprava/test'

/**
 * Kolo k10 – vlastné číslovanie každej firmy: s jednou firmou čísla ako doteraz (RRRR-NNN, nič sa nepýta), pole
 * „Predpona čísla ponuky“ s ukážkou čísla ďalšej ponuky, Nová firma (prázdne texty, navrhnutá predpona z názvu,
 * prepísanie, obsadená predpona), nová zákazka s predponou firmy, zmena firmy na Ponuke (nové číslo v ozname, „Vrátiť“
 * vráti to isté číslo, opakované prepínanie nespotrebuje čísla), odoslaná verzia si číslo ponuky nechá a zmena predpony
 * platí iba pre nové zákazky. Firmy po teste späť na jednu predvolenú bez predpony (`obnovNastavenia`).
 */

const ZAKLAD = 'K10 číslovanie'
const [PRVA, DRUHA] = FIRMY_E2E as [(typeof FIRMY_E2E)[number], (typeof FIRMY_E2E)[number]]
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok nezávisí od šírky okna')

let chyby: string[] = []
test.beforeEach(({ page }) => {
  chyby = sledujChyby(page)
})
test.afterEach(() => expect(chyby, 'chyby v konzole prehliadača').toEqual([]))
test.afterAll(async () => {
  await upracZakazky(ZAKLAD)
  await obnovNastavenia()
})

/** Skupina čipov firiem (fieldset „Ponuku vystavuje“). */
const vyberFirmy = (koren: Page | Locator) => koren.getByRole('group', { name: 'Ponuku vystavuje' })
const zvolFirmu = (skupina: Locator, nazov: string) => skupina.locator('label', { hasText: nazov }).click()
const riadokFirmy = (page: Page) => page.locator('[data-rz="firma-ponuky"]')
const oznam = (page: Page, text: string | RegExp) => page.getByRole('status').filter({ hasText: text })
const polePredpony = (koren: Page | Locator) => koren.getByLabel('Predpona čísla ponuky')

test.describe('Admin – Správa → Firmy a ponuka', () => {
  test.use(prihlasenyAko('admin'))
  test.beforeEach(() => obnovNastavenia())

  test('jedna firma: predpona prázdna s ukážkou čísla; Nová firma navrhne predponu z názvu, texty prázdne; obsadená predpona hneď pri písaní', async ({ page }) => {
    const posledne = await poslednePoradie('')
    await otvorSpravu(page, 'firma')
    await pockajNaHydrataciu(page)
    const pole = polePredpony(udajeFirmy(page))
    await expect(pole).toHaveValue('')
    await expect(pole).toHaveAccessibleDescription(`Ďalšia ponuka dostane číslo ${cislo('', posledne + 1)}/1. Zmena platí iba pre nové zákazky – existujúce si číslo nechajú.`)
    await expect(page.getByRole('switch', { name: 'Platiteľ DPH' })).toHaveAttribute('aria-checked', 'true')
    await bezVodorovnehoPosuvu(page)

    // Nová firma: predpona sa navrhuje z názvu, kým ju používateľ neprepíše; ukážka čísla z radu predpony
    await page.getByRole('button', { name: 'Pridať ďalšiu firmu' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nová firma' })
    await expect(dialog).toHaveAccessibleDescription('Údaje, logo a texty ponuky doplníte v úprave firmy.')
    await dialog.getByLabel('Názov firmy').fill('K10 Malá Stavebná s. r. o.')
    const navrh = polePredpony(dialog)
    // „K10 Malá …“ → K a M
    await expect(navrh).toHaveValue('KM')
    await expect(navrh).toHaveAccessibleDescription(`Ďalšia ponuka dostane číslo ${cislo('KM', (await poslednePoradie('KM')) + 1)}/1.`)
    // prázdna predpona, ktorú má predvolená firma: ukážka s návrhom (server ho použije)
    await navrh.fill('')
    await expect(navrh).toHaveAccessibleDescription(`Ďalšia ponuka dostane číslo ${cislo('KM', (await poslednePoradie('KM')) + 1)}/1.`)
    // prepísanie: malé písmená s diakritikou → veľké bez diakritiky; zlý tvar = hláška
    await navrh.fill('ab-1')
    await expect(navrh).toHaveValue('AB-1')
    await expect(navrh).toHaveAccessibleDescription('Predpona môže mať iba písmená A – Z a číslice, bez medzier a pomlčiek.')
    await navrh.fill('mš')
    await expect(navrh).toHaveValue('MS')
    await dialog.getByRole('button', { name: 'Pridať firmu' }).click()
    await expect(page).toHaveURL(/\/sprava\/firma\/[0-9a-f-]{36}$/)
    await pockajNaHydrataciu(page)
    await expect(page.getByRole('status').filter({ hasText: 'Firma je pridaná.' })).toBeVisible()
    // nová firma začína prázdna (kolo k10): texty ponuky prázdne, platnosť 30 dní, platiteľ DPH
    const formTextov = page.getByRole('form', { name: 'Texty ponuky' })
    await expect(formTextov.getByLabel('Úvod')).toHaveValue('')
    await expect(formTextov.getByLabel('Záver')).toHaveValue('')
    await expect(formTextov.getByLabel('Platnosť ponuky')).toHaveValue('30')
    await expect(polePredpony(udajeFirmy(page))).toHaveValue('MS')
    const id = await firmaPodlaNazvu('K10 Malá Stavebná s. r. o.')
    expect(await firmaZDb(id!)).toMatchObject({ predponaCisla: 'MS', platitelDph: true, ponukaUvod: '', ponukaPlatnostDni: 30 })

    // obsadená predpona: prázdnu má predvolená firma – hláška hneď pri písaní, uloženie neprejde
    const pole2 = polePredpony(udajeFirmy(page))
    await pole2.fill('')
    await expect(pole2).toHaveAccessibleDescription('Bez predpony je už firma „Firma bez názvu“ – zadajte predponu.')
    await udajeFirmy(page).getByRole('button', { name: 'Uložiť údaje firmy' }).click()
    await expect(pole2).toBeFocused()
    expect((await firmaZDb(id!))?.predponaCisla).toBe('MS')
    await pole2.fill('ms2')
    await expect(pole2).toHaveAccessibleDescription(/^Ďalšia ponuka dostane číslo MS2-\d{4}-\d{3}\/1\. Zmena platí iba pre nové zákazky/)
    await udajeFirmy(page).getByRole('button', { name: 'Uložiť údaje firmy' }).click()
    await expect(udajeFirmy(page).getByRole('status').filter({ hasText: 'Údaje firmy sú uložené' })).toBeVisible()
    expect((await firmaZDb(id!))?.predponaCisla).toBe('MS2')

    // História zmien: predpona firmy (tabuľka zmien pri 1 440 px)
    if (test.info().project.name !== 'desk-1440') return
    await otvorSpravu(page, 'historia', '?druh=firmy')
    const zaznamy = page.getByRole('table', { name: 'Zmeny' }).locator('tbody > tr')
    await expect(zaznamy.filter({ hasText: 'Predpona čísla ponuky' }).filter({ hasText: 'MS2' }).first()).toBeVisible()
  })
})

test.describe('dve firmy – čísla zákaziek a ponúk', () => {
  test.beforeAll(async () => {
    await obnovNastavenia()
    await pripravFirmy([PRVA, DRUHA])
  })

  test('Nová zákazka s druhou firmou dostane číslo s predponou; prvá firma čísluje ako doteraz', async ({ page }, testInfo) => {
    iba1440()
    const [, druha] = await idFiriem()
    const predpona = (await firmaZDb(druha!))!.predponaCisla
    expect(predpona).toBe('DI')
    const pred = await poslednePoradie(predpona)
    const nazov = nazovZakazky(ZAKLAD, testInfo)
    await otvorZakazky(page)
    await page.getByRole('button', { name: 'Nová zákazka', exact: true }).click()
    const d = dialogNovejZakazky(page)
    await d.getByLabel('Názov zákazky').fill(nazov)
    await zvolFirmu(vyberFirmy(d), DRUHA.nazov)
    await d.getByRole('button', { name: 'Založiť zákazku', exact: true }).click()
    await expect(page).toHaveURL(/\/$/)
    const z = await zakazkaPodlaNazvu(nazov)
    expect(await cisloZakazkyZDb(z!.id)).toBe(cislo(predpona, pred + 1))
    // prvá (predvolená) firma: rad bez predpony
    const bez = await zalozZakazkuPonuky(`${nazov} – prvá`)
    expect(await cisloZakazkyZDb(bez)).toMatch(new RegExp(`^${ROK}-\\d{3,}$`))
    await otvorStranku(page, `/zakazky/${z!.id}`)
    await expect(page.locator('[data-rz="cislo-zakazky"]')).toHaveText(cislo(predpona, pred + 1))
  })

  test('Ponuka: zmena firmy povie nové číslo ponuky, „Vrátiť“ vráti to isté; opakované prepínanie nespotrebuje čísla; odoslaná verzia si číslo nechá', async ({ page }, testInfo) => {
    const id = await zalozZakazkuPonuky(nazovZakazky(ZAKLAD, testInfo), { konfiguratory: BEZ_UPOZORNENI, klient: 'Ján Číselný', adresa: 'Hlavná 1, Trnava' })
    const [, druha] = await idFiriem()
    const povodne = await cisloZakazkyZDb(id)
    await otvorPonuku(page, id)
    await pockajNaHydrataciu(page)
    const p = ponuka(page)
    await expect(p.hlavicka).toContainText(`ponuka ${povodne}/1`)
    const r = vyberFirmy(riadokFirmy(page))
    const pred = await poslednePoradie('DI')
    await zvolFirmu(r, DRUHA.nazov)
    const nove = cislo('DI', pred + 1)
    await expect(oznam(page, `Ponuku vystavuje ${DRUHA.nazov} Číslo ponuky je teraz ${nove}/1.`)).toBeVisible()
    await expect(p.hlavicka).toContainText(`ponuka ${nove}/1`)
    await bezVodorovnehoPosuvu(page)
    await oznam(page, 'Číslo ponuky je teraz').getByRole('button', { name: 'Vrátiť', exact: true }).click()
    await expect(oznam(page, `Ponuku znova vystavuje ${PRVA.nazov} Číslo ponuky je znova ${povodne}/1.`)).toBeVisible()
    await expect(p.hlavicka).toContainText(`ponuka ${povodne}/1`)
    // znova druhá firma: to isté číslo, počítadlo sa nezvýšilo
    await zvolFirmu(r, DRUHA.nazov)
    await expect(oznam(page, `Číslo ponuky je teraz ${nove}/1.`)).toBeVisible()
    expect(await poslednePoradie('DI')).toBe(pred + 1)
    expect(await cisloZakazkyZDb(id)).toBe(nove)

    if (test.info().project.name !== 'desk-1440') return
    // odoslanie: číslo ponuky sa uloží; zmena firmy zákazky ani predpony ho nezmení
    await p.ciny.getByRole('button', { name: 'Odoslať klientovi' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
    await expect(p.koren).toHaveAttribute('data-uzamknuta', 'true')
    expect(await cislaPonukZDb(id)).toEqual([`${nove}/1`])
    await nastavFirmuZakazky(id, (await idFiriem())[0]!)
    await nastavPredponu(druha!, 'DX')
    try {
      await page.reload()
      await pockajNaHydrataciu(page)
      await expect(p.hlavicka).toContainText(`ponuka ${nove}/1`)
      await expect(p.vydaneRiadky.first()).toContainText(`${nove}/1`)
      // nová verzia: číslo zákazky predvolenej firmy (rezervované) a „/2“
      await p.stavVerzie.getByRole('button', { name: 'Vytvoriť novú verziu' }).click()
      await expect(p.koren).toHaveAttribute('data-verzia', '2')
      await expect(p.hlavicka).toContainText(`ponuka ${povodne}/2`)
      // nová zákazka druhej firmy: nová predpona, existujúca zákazka si číslo nechala
      const nova = await zalozZakazkuPonuky(`${nazovZakazky(ZAKLAD, testInfo)} – nová predpona`)
      await nastavFirmuZakazky(nova, druha!)
      expect(await cisloZakazkyZDb(nova)).toBe(cislo('DX', (await poslednePoradie('DX'))))
      expect(await cisloZakazkyZDb(nova)).toMatch(/^DX-/)
    } finally {
      await nastavPredponu(druha!, 'DI')
    }
  })
})
