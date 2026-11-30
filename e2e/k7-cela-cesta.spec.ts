import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { vypocitajZakazku } from '../lib/kalkulacia/zakazka.ts'
import { zostavHlavicku, zostavPonuku } from '../lib/klient/zostav.ts'
import { bezUdajov, najdiZakazane, textyUdajov, zakazanePodoby } from '../lib/testy/strazca.ts'
import type { ParameterCeny } from '../lib/kalkulacia/konfigurator/typy.ts'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { cakajNaUlozenie, hornaLista, krokVPase, nazovZakazky, otvorZakazku, otvorZakazky, prihlasenyAko, spodnaLista, upracZakazky, zalozZakazkuVUi } from './priprava/k4'
import { dlazdica as konfiguratorVKroku1 } from './priprava/k4-kroky12'
import { ponuka, sledujChyby, suma, textPdf, vysledokZakazky } from './priprava/k4-ponuka'
import { upracCennik } from './priprava/k4-skladanie'
import { upracK7, zalozZakazkuSMiestnostami } from './priprava/k7'
import { skutocneCenyPrikladov } from './priprava/k13-integracie'
import { boxMiestnosti, poleMiestnosti, suhrnMiestnosti, textBezNb, vypocetMiestnosti } from './priprava/k7-miestnosti'
import { dlazdica, editor, hlavickaDlazdice, krok, lista, miestnostKde, otazkaKroku, otvorDynamicky, otvorRozpocet, riadokVyskytu, volba, vyskyty } from './priprava/k7-skladanie'
import { aktivnaDefinicia, obnovDefiniciu, rozpocetZakazkyK7, zalohaDefinicie, type ZalohaDefinicie } from './priprava/k7-sprava'
import { zakazkaPodlaNazvu } from './priprava/plan'
import { expect, test } from './priprava/test'

/**
 * Celý tok dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §9.3 bod 1) – jeden produkt, ako ho prejde
 * rozpočtár: Nová zákazka → krok 1 (01 Stavba – práca) → **krok 2: miestnosti** z čipov šablóny a písanie rozmeru
 * naživo → **modul 01**: rýchly štart Kompletná rekonštrukcia (30 položiek, 2 bez ceny) → doplnenie cien skokom
 * „bez ceny“ → dlažba v dvoch výskytoch s presunom miestnosti a Vrátiť → obklad a farebná maľba s odpočtom obkladu →
 * zmena rozmeru miestnosti z pásu miestností (prepočet naživo) → **Ponuka** (kontrola: jediný nález konfigurátora sú
 * ceny „príklad“ – neblokuje, skočí na riadok a po skutočnej cene v cenníku + „Načítať aktuálne ceny“ zmizne; PDF
 * a náhľad pre klienta bez interných údajov, interný XLSX) → odoslanie → nová verzia a porovnanie bez falošných zmien.
 * Admin: vlastný formát 90 × 90 s cenou → „Uložiť do Správy“ → nová zákazka ho ponúka, stará ostane na svojej
 * podobe; Rozpočtár odkaz nevidí.
 */

const ZAKLAD = 'K7 celá cesta'
const PREDPONA_SPRAVY = 'E2E K7 cesta Správa'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
/** obsahuje text (medzery aj pevné) */
const obsahuje = (text: string) => new RegExp(vyraz(text))
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'funkčný tok so Správou nezávisí od šírky okna')

/** Nákupné ceny, prirážky a zisk (vo všetkých podobách), ktoré sa našli v texte pre klienta. */
async function uniknute(id: string, text: string): Promise<string[]> {
  const { rozpocet, vysledok } = await vysledokZakazky(id)
  const moduly = zostavPonuku({ rozpocet, hlavicka: zostavHlavicku({ firma: {}, zakazka: 'E2E', verzia: 1, datum: '2026-11-14' }) })?.moduly ?? []
  return najdiZakazane(bezUdajov(text, textyUdajov(moduly)), zakazanePodoby(rozpocet, vysledok)).map((z) => `${z.podoba} (${z.popis})`)
}

/** Stav lišty konfigurátora = engine nad uloženou zákazkou (počet a suma modulu 01). */
async function listaSediSEnginom(page: Page, id: string): Promise<void> {
  await cakajNaUlozenie(page)
  const { vysledok } = await vysledokZakazky(id)
  const m = vysledok.moduly['stavba-praca']!
  await expect(lista(page).stav).toContainText(suma(m.predaj.zaokruhlene))
  await expect(hornaLista(page).locator('[data-rz="zakazka-spolu"]')).toContainText(suma(vysledok.dph.zaklad))
}

async function stiahni(page: Page, cesta: string): Promise<{ nazov: string; data: Buffer }> {
  const [download] = await Promise.all([page.waitForEvent('download'), page.goto(cesta).catch(() => null)])
  return { nazov: download.suggestedFilename(), data: readFileSync(await download.path()) }
}

/** skutočné ceny pridané do cenníka namiesto „príklad“ (zmažú sa hneď po načítaní, inak po testoch) */
let zmazCeny: (() => Promise<void>) | null = null

test.afterAll(async () => {
  await zmazCeny?.()
  await upracZakazky(ZAKLAD)
  await upracK7(PREDPONA_SPRAVY)
})

test('celá cesta: prázdna zákazka → miestnosti → Kompletná rekonštrukcia → ceny skokom → dlažba 2× s presunom → obklad a maľba → Ponuka → nová verzia', async ({ page }, testInfo) => {
  test.setTimeout(300_000)
  const chyby = sledujChyby(page)
  const nazov = nazovZakazky(ZAKLAD, testInfo)

  // ——— Zákazky → Nová zákazka → krok 1: iba 01 Stavba – práca
  await otvorZakazky(page)
  await pockajNaHydrataciu(page)
  await zalozZakazkuVUi(page, { nazov, klient: 'Eva Celá', adresa: 'Celá 1, Žilina' })
  const id = (await zakazkaPodlaNazvu(nazov))?.zakazkaId as string
  expect(id).toBeTruthy()
  await pockajNaHydrataciu(page)
  await konfiguratorVKroku1(page, 'Stavba – práca').click()
  await cakajNaUlozenie(page)
  await spodnaLista(page).dalej.click()

  // ——— krok 2: nová zákazka nemá miestnosti; čipy šablóny ostanú otvorené – každá ďalšia miestnosť jedným klikom (k19 B9)
  await expect(page).toHaveURL(/\/vymery$/)
  const box = boxMiestnosti(page)
  await expect(box).toContainText('Zatiaľ žiadne miestnosti.')
  const cipy = box.getByRole('group', { name: 'Pridať miestnosť' })
  const miestnosti = ['Obývačka', 'Kuchyňa', 'Spálňa', 'Detská izba', 'Kúpeľňa', 'WC', 'Chodba']
  for (const [i, n] of miestnosti.entries()) {
    await cipy.getByRole('button', { name: n, exact: true }).click()
    await expect(poleMiestnosti(page, `m${i + 1}`, 'nazov')).toHaveValue(n)
  }
  await expect.poll(() => textBezNb(suhrnMiestnosti(page))).toMatch(/^7 miestností · /)
  // písanie rozmeru prepočíta výpočet pod riadkom aj súhrn hneď (Kúpeľňa 3,00 × 1,80 m ako v ukážke)
  await poleMiestnosti(page, 'm5', 'dlzka').fill('3')
  await expect(vypocetMiestnosti(page, 'm5')).toHaveText(/^podlaha\s5,40\sm²/)
  await poleMiestnosti(page, 'm5', 'dlzka').press('Tab')
  await expect(poleMiestnosti(page, 'm5', 'dlzka')).toHaveValue('3,00')
  await cakajNaUlozenie(page)
  const suhrnKroku2 = await textBezNb(suhrnMiestnosti(page))
  await spodnaLista(page).dalej.click()

  // ——— krok 3: modul 01 – dynamický konfigurátor, pás miestností s tými istými miestnosťami
  await expect(page).toHaveURL(/\/modul\/stavba-praca$/)
  await otvorDynamicky(page)
  const pas = page.locator('[data-rz="pas-miestnosti"]')
  expect(await textBezNb(pas.locator('[data-rz="suhrn-miestnosti"]'))).toBe(suhrnKroku2)
  await expect(pas.getByRole('listitem')).toHaveCount(7)
  await expect(page.locator('[data-rz="rychly-start"]')).toHaveCount(3)

  // rýchly štart Kompletná rekonštrukcia: 30 položiek, 2 bez ceny (dvere a ich kovanie)
  await page.locator('[data-rz="rychly-start"][data-start="kompletna"]').click()
  await expect(lista(page).oznam).toContainText('Nastavené: Kompletná rekonštrukcia bytu')
  await expect(lista(page).stav).toHaveText(/30\s+položiek · .+ · 2\sbez ceny/)
  await listaSediSEnginom(page, id)

  // doplnenie cien skokom: „bez ceny“ → pole ceny dverí (krok Dvere), potom kovanie z rozpočtu naživo
  await lista(page).bezCeny.click()
  await expect(page).toHaveURL(/krok=3/)
  let pole = page.locator(':focus')
  await expect(pole).toHaveAttribute('data-k', /^cena:/)
  await page.keyboard.type('120')
  // cena platí naživo – počas písania
  await expect(lista(page).stav).toHaveText(obsahuje('1 bez ceny'))
  await page.keyboard.press('Tab')
  const r = await otvorRozpocet(page)
  await r.locator('[data-rz="rozpocet-bez-ceny"]').click()
  pole = page.locator(':focus')
  await expect(pole).toHaveAttribute('data-k', /^cena:.+:kov$/)
  await page.keyboard.type('15')
  await page.keyboard.press('Enter')
  await expect(lista(page).bezCeny).toHaveCount(0)
  await listaSediSEnginom(page, id)

  // dlažba v dvoch výskytoch: druhý výskyt, Kúpeľňa je v inej podlahe – presun s oznamom a Vrátiť
  await krok(page, 'Podlahy').click()
  await expect(otazkaKroku(page)).toHaveText('Aké podlahy sa budú klásť?')
  await expect(hlavickaDlazdice(page, 'dlazba')).toHaveAttribute('aria-pressed', 'true')
  await dlazdica(page, 'dlazba').locator('[data-rz="pridat-vyskyt"]').click()
  await expect(vyskyty(page, 'dlazba')).toHaveCount(2)
  const prvy = vyskyty(page, 'dlazba').first()
  const druhy = vyskyty(page, 'dlazba').nth(1)
  await expect(riadokVyskytu(druhy)).toHaveAttribute('aria-expanded', 'true')
  await volba(editor(page), '30 × 30').click()
  await miestnostKde(editor(page), 'Kúpeľňa').click()
  await expect(lista(page).oznam).toContainText(/Kúpeľňa presunutá z „Dlažba – /)
  await expect(riadokVyskytu(druhy)).toContainText(obsahuje('30 × 30 · Kúpeľňa'))
  await expect(riadokVyskytu(prvy)).not.toContainText('Kúpeľňa')
  await lista(page).vratit.click()
  await expect(riadokVyskytu(prvy)).toContainText('Kúpeľňa')
  await expect(riadokVyskytu(druhy)).not.toContainText('Kúpeľňa')
  // znova presunúť a nechať – dva výskyty s rôznym formátom (editor druhého výskytu ostal otvorený)
  await miestnostKde(editor(page), 'Kúpeľňa').click()
  await expect(riadokVyskytu(druhy)).toContainText(obsahuje('30 × 30 · Kúpeľňa'))
  await listaSediSEnginom(page, id)

  // obklad a maľba: farebná stena v obývačke; obklad sa odpočíta z maľby kúpeľne
  await krok(page, 'Obklady').click()
  await expect(hlavickaDlazdice(page, 'obklad')).toHaveAttribute('aria-pressed', 'true')
  await krok(page, 'Maľovanie').click()
  await expect(hlavickaDlazdice(page, 'malba')).toHaveAttribute('aria-pressed', 'true')
  const malby = vyskyty(page, 'malba')
  await expect(malby).toHaveCount(2)
  await riadokVyskytu(malby.first()).click()
  await expect(editor(page).locator('[data-rz="rozpis"]')).toContainText('obklad')
  await listaSediSEnginom(page, id)

  // zmena rozmeru miestnosti z pásu miestností: rozpočet sa prepočíta naživo, Esc vráti hodnotu spred písania
  const predaj = await lista(page).stav.textContent()
  await pas.locator('[data-rz="upravit-miestnosti"]').click()
  const dlzkaObyvacky = poleMiestnosti(page, 'm1', 'dlzka')
  await dlzkaObyvacky.fill('6')
  await expect(lista(page).stav).not.toHaveText(predaj ?? '')
  await dlzkaObyvacky.press('Escape')
  await expect(lista(page).stav).toHaveText(predaj ?? '')
  await dlzkaObyvacky.fill('6')
  await dlzkaObyvacky.press('Tab')
  await expect(dlzkaObyvacky).toHaveValue('6,00')
  await pas.locator('[data-rz="upravit-miestnosti"]').click()
  await listaSediSEnginom(page, id)
  // stav konfigurátora vo verzii 1 (počet a suma) – nová verzia ho musí mať presne taký istý
  const stavVerzie1 = ((await lista(page).stav.textContent()) ?? '').trim()
  const pocetVerzie1 = vypocitajZakazku(await rozpocetZakazkyK7(id)).moduly['stavba-praca']?.pocetPoloziek

  // ——— krok 4: Ponuka – kontrola: jediný nález konfigurátora sú ceny „príklad“ (vymyslené ceny z ukážky) – neblokuje
  // odoslanie, skočí na riadok; po skutočnej cene v cenníku a „Načítať aktuálne ceny“ zmizne. PDF a náhľad pre klienta
  // bez interných údajov, XLSX
  await krokVPase(page, 4).click()
  await expect(page).toHaveURL(/\/ponuka$/)
  const p = ponuka(page)
  await expect(p.riadky).toHaveCount(1)
  const nalezyKonfiguratorov = p.kontrola.locator('[data-nalez]:not([data-nalez="firma"], [data-nalez="klient"], [data-nalez="adresa"], [data-nalez="icDph"])')
  const priklad = p.kontrola.locator('[data-nalez="stavba-praca"]')
  await expect(nalezyKonfiguratorov).toHaveCount(1)
  await expect(priklad).toContainText(/01 Stavba – práca:\s*\d+\s+(položka má|položky majú|položiek má) cenu „príklad“ – overte (ich|ju)\./)
  // neblokuje: odoslanie sa dá potvrdiť (tu Zrušiť – odošle sa až nižšie)
  await p.ciny.getByRole('button', { name: 'Odoslať klientovi' }).click()
  const potvrdenie = page.getByRole('alertdialog')
  await expect(potvrdenie.getByRole('button', { name: 'Odoslať a uzamknúť' })).toBeEnabled()
  await potvrdenie.getByRole('button', { name: 'Zrušiť' }).click()
  await expect(potvrdenie).toHaveCount(0)
  // skok na prvý riadok s cenou „príklad“: konfigurátor 01 na kroku výskytu, výskyt rozbalený so štítkom „príklad“
  await priklad.getByRole('button').click()
  await expect(page).toHaveURL(/\/modul\/stavba-praca/)
  await expect(editor(page).locator('[data-rz="stitok-ceny"]').filter({ hasText: 'príklad' }).first()).toBeVisible()
  // skutočná cena v cenníku (rovnaký nákup) + „Načítať aktuálne ceny z cenníka“ → štítok „príklad“ zmizne, suma nie
  const ceny = await skutocneCenyPrikladov(id, 'stavba-praca')
  zmazCeny = ceny.zmaz
  expect(ceny.pocet).toBeGreaterThan(0)
  await otvorDynamicky(page)
  await page.getByRole('button', { name: 'Ďalšie akcie – Stavba – práca' }).click()
  await page.getByRole('menu', { name: 'Ďalšie akcie – Stavba – práca' }).getByRole('menuitem', { name: 'Načítať aktuálne ceny z cenníka' }).click()
  // ceny „príklad“ potvrdené cenníkom bez zmeny sumy – oznam to povie (kolo k23 b-C1)
  await expect(lista(page).oznam).toContainText('Ceny „príklad“ potvrdil cenník – suma sa nezmenila.')
  await expect(lista(page).stav).toHaveText(stavVerzie1)
  await cakajNaUlozenie(page)
  await ceny.zmaz()
  zmazCeny = null
  await krokVPase(page, 4).click()
  await expect(page).toHaveURL(/\/ponuka$/)
  await expect(p.riadky).toHaveCount(1)
  await expect(nalezyKonfiguratorov).toHaveCount(0)
  await cakajNaUlozenie(page)
  const { vysledok } = await vysledokZakazky(id)
  await expect(p.spoluSDph).toContainText(suma(vysledok.dph.sDph))
  const pdf = await textPdf(page, '/api/export/pdf')
  for (const t of [nazov, 'Eva Celá', 'Stavba – práca', 'Pokládka dlažby']) expect(pdf).toContain(t)
  expect(await uniknute(id, pdf)).toEqual([])
  const xlsx = await stiahni(page, '/api/export/xlsx')
  expect(xlsx.nazov).toMatch(/\.xlsx$/)
  expect(xlsx.data.subarray(0, 2).toString()).toBe('PK')
  await otvorStranku(page, '/ponuka?nahlad=1')
  const nahlad = page.locator('[data-rz="nahlad-ponuky"]:not([aria-busy])')
  await expect(nahlad).toBeVisible({ timeout: 20_000 })
  await expect(nahlad).toContainText('Stavba – práca')
  expect(await uniknute(id, (await nahlad.textContent()) ?? '')).toEqual([])
  // generované riadky sú pre klienta obyčajné riadky – bez štítkov konfigurátora a ceny „príklad“
  await expect(nahlad).not.toContainText('z konfigurátora')
  await expect(nahlad).not.toContainText('príklad')

  // odoslanie → nová verzia → porovnanie: nezmenené voľby = žiadne nové ani odstránené riadky
  await page.goto('/ponuka')
  await pockajNaHydrataciu(page)
  await p.ciny.getByRole('button', { name: 'Odoslať klientovi' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
  await expect(p.stavVerzie).toContainText(/^Verzia 1 je uzamknutá ako odoslaná/)
  await p.stavVerzie.getByRole('button', { name: 'Vytvoriť novú verziu' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Vytvorená verzia 2' })).toBeVisible()
  // nová verzia má tie isté voľby a miestnosti (kópia verzie) – modul 01 sa otvorí s tým istým súčtom
  await otvorDynamicky(page)
  await expect(lista(page).stav).toHaveText(stavVerzie1)
  await otvorStranku(page, `/zakazky/${id}`)
  const verzie = page.locator('[data-rz="verzie"]')
  await verzie.getByRole('button', { name: 'Porovnať verzie' }).click()
  await verzie.getByRole('group', { name: 'Porovnanie verzií' }).getByRole('button', { name: 'Porovnať' }).click()
  const porovnanie = page.locator('[data-rz="porovnanie"]')
  await expect(porovnanie).toContainText('Verzia 1 → Verzia 2')
  await expect(porovnanie).toContainText('Verzie sa nelíšia.')
  const v2 = await rozpocetZakazkyK7(id)
  expect(vypocitajZakazku(v2).moduly['stavba-praca']?.pocetPoloziek).toBe(pocetVerzie1)
  expect(chyby).toEqual([])
})

test.describe('Admin: Uložiť do Správy', () => {
  test.use(prihlasenyAko('admin'))
  let zaloha: ZalohaDefinicie

  test.beforeEach(async () => {
    zaloha = await zalohaDefinicie('stavba-praca')
  })
  test.afterEach(async () => {
    await upracK7(PREDPONA_SPRAVY)
    await obnovDefiniciu(zaloha)
    await upracCennik('Pokládka dlažby 90 × 90')
  })

  test('vlastný formát 90 × 90 s cenou → Uložiť do Správy → nová zákazka ho ponúka, stará ostane na svojej podobe', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    const stara = await zalozZakazkuSMiestnostami(`${PREDPONA_SPRAVY} stará`)
    await otvorZakazku(page, stara)
    await otvorDynamicky(page, 4)
    await hlavickaDlazdice(page, 'dlazba').click()
    await editor(page).locator('[data-rz="parameter-format"] [data-rz="pridat-vlastnu-volbu"]').click()
    const f = page.locator('[data-rz="vlastna-volba"]')
    await f.getByLabel('Šírka').fill('90')
    await f.getByLabel('Výška').fill('90')
    await f.getByLabel(/Cena za/).fill('50')
    await f.getByLabel(/Cena za/).press('Enter')
    await expect(editor(page).getByRole('radio', { name: '90 × 90' })).toBeChecked()
    await cakajNaUlozenie(page)
    const predUlozenim = (await rozpocetZakazkyK7(stara)).moduly.find((m) => m.kod === 'stavba-praca')!

    // odkaz pri poli ceny – dialóg s vetou, čo sa uloží
    const odkaz = editor(page).locator('[data-rz="ulozit-do-spravy"]').getByRole('button', { name: 'Uložiť do Správy' })
    await odkaz.click()
    const d = page.getByRole('dialog', { name: 'Uložiť do Správy' })
    await expect(d).toContainText('Voľba „90 × 90“ (90 × 90 cm) pribudne v Správe')
    await expect(d).toContainText('Táto zákazka sa nemení')
    await d.locator('[data-rz="potvrdit-ulozit-do-spravy"]').click()
    await expect(d).toBeHidden()
    await expect(editor(page).locator('[data-rz="ulozene-do-spravy"]')).toContainText('Uložené do Správy – ponúkne sa v ďalších zákazkách.')

    // Správa: aktívna revízia má voľbu 90 × 90 s položkou cenníka; stará zákazka sa nezmenila
    const aktivna = await aktivnaDefinicia('stavba-praca')
    expect(aktivna.id).not.toBe(zaloha.id)
    const format = aktivna.definicia.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === 'dlazba')!.parametre.find((x) => x.id === 'format') as ParameterCeny
    const v90 = format.volby.find((v) => v.nazov === '90 × 90')
    expect(v90?.katalog).toBeTruthy()
    const poUlozeni = (await rozpocetZakazkyK7(stara)).moduly.find((m) => m.kod === 'stavba-praca')!
    expect(poUlozeni.konfig).toEqual(predUlozenim.konfig)
    expect(poUlozeni.polozky).toEqual(predUlozenim.polozky)

    // nová zákazka ponúkne 90 × 90 medzi formátmi (už nie ako vlastnú voľbu)
    const nova = await zalozZakazkuSMiestnostami(`${PREDPONA_SPRAVY} nová`)
    await otvorZakazku(page, nova)
    await otvorDynamicky(page, 4)
    await hlavickaDlazdice(page, 'dlazba').click()
    const novy90 = editor(page).locator('[data-rz="parameter-format"]').getByRole('radio', { name: '90 × 90' })
    await expect(novy90).toBeVisible()
    await volba(editor(page).locator('[data-rz="parameter-format"]'), '90 × 90').click()
    await expect(novy90).toBeChecked()
    await expect(editor(page).locator('[data-rz="stitok-ceny"]')).toHaveText('z cenníka')
    await expect(page.locator('[data-rz="cena-vyskytu"] input')).toHaveValue('50,00')
    await cakajNaUlozenie(page)
    expect(chyby).toEqual([])
  })
})

test('Rozpočtár: pri vlastnom formáte s cenou odkaz „Uložiť do Správy“ nevidí', async ({ page }, testInfo) => {
  iba1440()
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 4)
  await hlavickaDlazdice(page, 'dlazba').click()
  await editor(page).locator('[data-rz="parameter-format"] [data-rz="pridat-vlastnu-volbu"]').click()
  const f = page.locator('[data-rz="vlastna-volba"]')
  await f.getByLabel('Šírka').fill('90')
  await f.getByLabel('Výška').fill('90')
  await f.getByLabel(/Cena za/).fill('50')
  await f.getByLabel(/Cena za/).press('Enter')
  await expect(editor(page).getByRole('radio', { name: '90 × 90' })).toBeChecked()
  await expect(editor(page).locator('[data-rz="stitok-ceny"]')).toHaveText('vaša cena')
  await expect(page.locator('[data-rz="ulozit-do-spravy"]')).toHaveCount(0)
  await cakajNaUlozenie(page)
})
