import type { Locator, Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { nacitajZositExcel } from '../lib/import/zosit.ts'
import { otvorStranku, pockajNaHydrataciu } from './priprava/hydratacia'
import { cakajNaUlozenie, krokVPase, nastrojeRamu, nazovZakazky, otvorZakazku, otvorZakazky, prihlasenyAko, spodnaLista, upracZakazky, zalozZakazkuVUi } from './priprava/k4'
import { dlazdica as konfiguratorVKroku1 } from './priprava/k4-kroky12'
import { nastavUdajeFirmy, ponuka, sledujChyby, suma, textPdf, vysledokZakazky } from './priprava/k4-ponuka'
import { obnovNastavenia } from './priprava/databaza'
import { panelSpravy, sDatabazou, upracCennik } from './priprava/k4-sprava'
import { boxMiestnosti, poleMiestnosti } from './priprava/k7-miestnosti'
import { dlazdica, editor, krok, lista, otazkaKroku, otvorDynamicky, otvorRozpocet, riadokVyskytu, volba, vyskyty } from './priprava/k7-skladanie'
import { aktivnaDefinicia, obnovDefiniciu, zalohaDefinicie, type ZalohaDefinicie } from './priprava/k7-sprava'
import { stavStavby } from './priprava/k13-integracie'
import { nastavPrace01, pasPrac, pocetVRiadku, riadokMaterialu, rychlyStart02, volbyModulu, zalozZakazku0102 } from './priprava/k13-skladanie'
import { spotrebaRiadku, variant } from './priprava/k13-sprava'
import { zakazkaPodlaNazvu } from './priprava/plan'
import { expect, test } from './priprava/test'

/**
 * Švy medzi balíkmi kola k13 (fáza C, docs/KONFIGURATOR-MATERIAL.md §10.3): obrazovka 02 v zákazke × Správa ×
 * integrácie. Celá cesta cez rozhranie (nová zákazka → miestnosti → 01 → 02 → zmena práce v 01 → Ponuka s cenami
 * „príklad“ → PDF a XLSX s riadkami materiálu → nová verzia a porovnanie); Admin: „Ako sa to ráta“ → Uložiť do Správy
 * (spotreba, cena variantu, vlastný variant) – nová revízia, nová zákazka ráta podľa nej, pôvodná ostáva; zmena
 * v Správe → nová zákazka áno, rozpracovaná nie; položka cenníka v inej MJ než riadok; Agent v 02 („vypni stavbu
 * prácu“, „pridaj materiál na …“); súbeh dvoch okien (01 a 02). Desk 1 440; testy po sebe upracú zákazky, ceny
 * a definíciu 02.
 */

const ZAKLAD = 'K13 švy'
const CENNIK = 'E2E K13 švy'
const KOD_02 = 'stavba-material'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
const obsahuje = (text: string) => new RegExp(vyraz(text))
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok nezávisí od šírky okna – desk 1 440')

test.describe.configure({ mode: 'serial' })

/** Ceny, ktoré „Uložiť do Správy“ zapísalo zo zákaziek testu (zdroj zákazka), a potom zákazky. */
async function upracSvy(): Promise<void> {
  await sDatabazou((db) => db.execute(sql`delete from katalog_cena where zdroj_zakazka_id in (select id from zakazka where nazov like ${`${ZAKLAD}%`})`))
  await upracZakazky(ZAKLAD)
}

test.afterAll(async () => {
  await upracSvy()
  await upracCennik(CENNIK)
  await obnovNastavenia()
})

/** 1 × 1 px PNG – logo firmy (inak Kontrola pred odoslaním hlási chýbajúce údaje firmy). */
const LOGO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')

/** Stav spodnej lišty 02 = engine nad uloženou zákazkou (suma modulu 02). */
async function listaSediSEnginom(page: Page, id: string): Promise<void> {
  await cakajNaUlozenie(page)
  const { vysledok } = await vysledokZakazky(id)
  await expect(lista(page).stav).toContainText(suma(vysledok.moduly[KOD_02]!.predaj.zaokruhlene))
}

/** Zákazka so 7 miestnosťami, 01 Kompletná rekonštrukcia + priečka a 02 „Materiál ku všetkým prácam“. */
async function zakazkaSMaterialom(nazov: string): Promise<string> {
  const id = await zalozZakazku0102(nazov)
  await nastavPrace01(id)
  await rychlyStart02(id, 'vsetko')
  return id
}

/** Otvorí 02 na kroku Obklady a vráti riadok lepidla. */
async function lepidloObkladu(page: Page): Promise<Locator> {
  await otvorDynamicky(page, 1, KOD_02)
  await krok(page, 'Obklady').click()
  await expect(otazkaKroku(page)).toHaveText('Aký materiál treba na obklady?')
  return riadokMaterialu(dlazdica(page, 'matObklad'), 'lepidlo')
}

/** Napíše číslo do poľa „Ako sa to ráta“ a potvrdí ho (jedno písanie = jeden krok). */
async function napis(pole: Locator, text: string): Promise<void> {
  await pole.click()
  await pole.pressSequentially(text)
  await pole.press('Enter')
}

/** Texty všetkých buniek zošita (bez okrajových medzier). */
async function textyXlsx(data: Buffer): Promise<Set<string>> {
  const zosit = await nacitajZositExcel(new Uint8Array(data))
  const texty = new Set<string>()
  for (const n of zosit.nazvyHarkov) {
    const h = zosit.harok(n)
    if (!h) continue
    for (let r = 1; r <= h.maxRiadok; r++) {
      for (const s of 'ABCDEFGHIJKLMNOPQRST') {
        const b = h.bunka(s, r).hodnota
        if (typeof b === 'string') texty.add(b.trim())
      }
    }
  }
  return texty
}

const panel = (page: Page) => page.getByRole('dialog', { name: 'Agent' })
const pole = (page: Page) => panel(page).getByRole('textbox', { name: 'Čo mám spraviť?' })
const res = (page: Page) => panel(page).locator('[data-rz="cmd-stav"] [data-rz="cmd-res"]')
async function prikaz(page: Page, text: string): Promise<void> {
  if (!(await panel(page).isVisible())) {
    await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
    await expect(pole(page)).toBeFocused()
  }
  await pole(page).fill(text)
  await pole(page).press('Enter')
}

test('celá cesta: nová zákazka → miestnosti → 01 Kompletná rekonštrukcia → 02 ku všetkým prácam → zmena v 01 → Ponuka („príklad“ neblokuje) → PDF a XLSX s materiálom → nová verzia', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(300_000)
  const chyby = sledujChyby(page)
  const nazov = nazovZakazky(ZAKLAD, testInfo)

  // ——— Nová zákazka → krok 1: 01 aj 02
  await otvorZakazky(page)
  await pockajNaHydrataciu(page)
  await zalozZakazkuVUi(page, { nazov, klient: 'Ivan Materiál', adresa: 'Skladová 2, Nitra' })
  const id = (await zakazkaPodlaNazvu(nazov))?.zakazkaId as string
  expect(id).toBeTruthy()
  await pockajNaHydrataciu(page)
  for (const n of ['Stavba – práca', 'Stavba – materiál']) {
    const k = konfiguratorVKroku1(page, n)
    if ((await k.getAttribute('aria-pressed')) !== 'true') await k.click()
    await expect(k).toHaveAttribute('aria-pressed', 'true')
  }
  await cakajNaUlozenie(page)
  await spodnaLista(page).dalej.click()

  // ——— krok 2: miestnosti z čipov šablóny (čipy ostanú otvorené – každá miestnosť jedným klikom, k19 B9)
  await expect(page).toHaveURL(/\/vymery$/)
  const box = boxMiestnosti(page)
  const cipy = box.getByRole('group', { name: 'Pridať miestnosť' })
  for (const [i, n] of ['Obývačka', 'Kuchyňa', 'Spálňa', 'Detská izba', 'Kúpeľňa', 'WC', 'Chodba'].entries()) {
    await cipy.getByRole('button', { name: n, exact: true }).click()
    await expect(poleMiestnosti(page, `m${i + 1}`, 'nazov')).toHaveValue(n)
  }
  await cakajNaUlozenie(page)

  // ——— 01: Kompletná rekonštrukcia; 02 zatiaľ bez materiálu
  await otvorDynamicky(page)
  await page.locator('[data-rz="rychly-start"][data-start="kompletna"]').click()
  await expect(lista(page).oznam).toContainText('Nastavené: Kompletná rekonštrukcia bytu')
  // dvere a ich kovanie bez ceny (ako v k7) – doplniť skokom, aby Kontrola pred odoslaním mala iba ceny „príklad“
  await lista(page).bezCeny.click()
  await expect(page.locator(':focus')).toHaveAttribute('data-k', /^cena:/)
  await page.keyboard.type('120')
  await page.keyboard.press('Tab')
  const rozpocet = await otvorRozpocet(page)
  await rozpocet.locator('[data-rz="rozpocet-bez-ceny"]').click()
  await expect(page.locator(':focus')).toHaveAttribute('data-k', /^cena:.+:kov$/)
  await page.keyboard.type('15')
  await page.keyboard.press('Enter')
  await expect(lista(page).bezCeny).toHaveCount(0)
  await cakajNaUlozenie(page)
  await otvorDynamicky(page, 1, KOD_02)
  await expect(pasPrac(page).locator('[data-rz="suhrn-prac"]')).toHaveText(/materiál zatiaľ nepridaný$/)

  // ——— 02: Materiál ku všetkým prácam jedným klikom
  await page.locator('[data-rz="rychly-start"][data-start="vsetko"]').click()
  await expect(lista(page).oznam).toContainText('Nastavené: Materiál ku všetkým prácam')
  await expect(pasPrac(page).locator('[data-rz="suhrn-prac"]')).toHaveText(/materiál pri všetkých$/)
  await listaSediSEnginom(page, id)
  expect((await stavStavby(id)).riadky.length).toBeGreaterThan(15)

  // ——— zmena práce v 01 (nivelizácia do 10 mm) → riadok hmoty v 02 sa prepočíta, suma sedí s enginom
  await otvorDynamicky(page, 2)
  await riadokVyskytu(vyskyty(page, 'nivelizacia').first()).click()
  await volba(editor(page), 'do 10 mm').click()
  await cakajNaUlozenie(page)
  await otvorDynamicky(page, 2, KOD_02)
  const hmota = riadokMaterialu(dlazdica(page, 'matNivelizacia'), 'hmota')
  await expect(hmota.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 10 mm'))
  await listaSediSEnginom(page, id)
  const stav = await stavStavby(id)

  // ——— Ponuka: suma 02 z enginu, Kontrola pred odoslaním – jediné nálezy sú ceny „príklad“ v 01 a 02, neblokujú
  // (údaje firmy úplné, aby veta potvrdenia hovorila iba o príkladoch)
  await nastavUdajeFirmy(LOGO)
  await krokVPase(page, 4).click()
  await expect(page).toHaveURL(/\/ponuka$/)
  const p = ponuka(page)
  const { vysledok } = await vysledokZakazky(id)
  await expect(p.riadok(KOD_02)).toContainText(suma(vysledok.moduly[KOD_02]!.predaj.zaokruhlene))
  const priklad = p.kontrola.locator(`[data-nalez="${KOD_02}"]`)
  await expect(priklad).toContainText(/02 Stavba – materiál:\s*\d+\s+(položka má|položky majú|položiek má) cenu „príklad“ – overte (ich|ju)\./)
  await expect(p.kontrola.locator('[data-nalez]')).toHaveCount(2)
  await expect(p.kontrola.locator('[data-nalez="stavba-praca"]')).toContainText('cenu „príklad“')
  await p.ciny.getByRole('button', { name: 'Odoslať klientovi' }).click()
  const potvrdenie = page.getByRole('alertdialog')
  await expect(potvrdenie).toHaveAccessibleDescription('PDF klientovi pošlete sami. Uzamknutie sa nedá vrátiť. Ďalšie zmeny urobíte v novej verzii (kópii). Kontrola pred odoslaním upozorňuje na ceny označené „príklad“.')
  await expect(potvrdenie.getByRole('button', { name: 'Odoslať a uzamknúť' })).toBeEnabled()
  await potvrdenie.getByRole('button', { name: 'Zrušiť' }).click()
  await expect(potvrdenie).toHaveCount(0)
  // skok z Kontroly na prvý riadok 02 s cenou „príklad“: krok s jeho skupinou, štítok vidno
  await priklad.getByRole('button').click()
  await expect(page).toHaveURL(/\/modul\/stavba-material/)
  await expect(page.locator('[data-rz="riadok-materialu"] [data-rz="stitok-ceny"]').filter({ hasText: 'príklad' }).first()).toBeInViewport()
  await krokVPase(page, 4).click()
  await expect(page).toHaveURL(/\/ponuka$/)

  // ——— PDF a interný XLSX: riadky materiálu sú bežné položky ponuky
  const pdf = (await textPdf(page, '/api/export/pdf', { raw: true })).replace(/\s+/g, ' ')
  expect(pdf).toContain('Stavba – materiál')
  const hmotaRiadok = stav.riadky.find((x) => x.startsWith('Samonivelizačná hmota'))
  expect(hmotaRiadok).toBeTruthy()
  for (const r of [hmotaRiadok as string, stav.riadky[0] as string]) expect(pdf).toContain(r.replace(/\s+/g, ' '))
  const odpoved = await page.request.get('/api/export/xlsx')
  expect(odpoved.status()).toBe(200)
  const texty = await textyXlsx(Buffer.from(await odpoved.body()))
  expect(stav.riadky.filter((x) => !texty.has(x.trim()))).toEqual([])

  // ——— odoslanie (príklad neblokuje) → nová verzia (kópia volieb 01 aj 02) → porovnanie bez falošných zmien
  await p.ciny.getByRole('button', { name: 'Odoslať klientovi' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Odoslať a uzamknúť' }).click()
  await expect(p.stavVerzie).toContainText(/^Verzia 1 je uzamknutá ako odoslaná/)
  await p.stavVerzie.getByRole('button', { name: 'Vytvoriť novú verziu' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Vytvorená verzia 2' })).toBeVisible({ timeout: 20_000 })
  const v2 = await stavStavby(id)
  expect([v2.skupiny, v2.riadky]).toEqual([stav.skupiny, stav.riadky])
  await otvorDynamicky(page, 2, KOD_02)
  await expect(hmota.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 10 mm'))
  await listaSediSEnginom(page, id)
  await otvorStranku(page, `/zakazky/${id}`)
  const verzie = page.locator('[data-rz="verzie"]')
  await verzie.getByRole('button', { name: 'Porovnať verzie' }).click()
  await verzie.getByRole('group', { name: 'Porovnanie verzií' }).getByRole('button', { name: 'Porovnať' }).click()
  const porovnanie = page.locator('[data-rz="porovnanie"]')
  await expect(porovnanie).toContainText('Verzia 1 → Verzia 2')
  await expect(porovnanie).toContainText('Verzie sa nelíšia.')
  expect(chyby).toEqual([])
})

test.describe('Admin: zákazka ↔ Správa', () => {
  test.use(prihlasenyAko('admin'))
  let zaloha: ZalohaDefinicie | null = null

  test.beforeEach(async () => {
    zaloha = await zalohaDefinicie(KOD_02)
  })
  test.afterEach(async () => {
    await upracSvy()
    if (zaloha) await obnovDefiniciu(zaloha)
    await upracCennik(CENNIK)
  })

  test('„Ako sa to ráta“ → Uložiť do Správy: nová revízia, nová zákazka ráta s novou spotrebou, pôvodná ostáva na svojej', async ({ page }, testInfo) => {
    iba1440()
    test.setTimeout(150_000)
    const chyby = sledujChyby(page)
    const stara = await zakazkaSMaterialom(nazovZakazky(`${ZAKLAD} stará`, testInfo))
    const revizia1 = (await aktivnaDefinicia(KOD_02)).id
    await otvorZakazku(page, stara)
    const lep = await lepidloObkladu(page)
    await expect(lep.locator('input[type="radio"][value="flex"]')).toBeChecked()
    await expect(lep.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 5,5 kg ='))
    const pred = await pocetVRiadku(lep)

    await lep.locator('[data-rz="ako-prepni"]').click()
    const ako = lep.locator('[data-rz="ako-sa-to-rata"]')
    // bez úpravy sa nič neponúka
    await expect(ako.locator('[data-rz="ulozit-do-spravy"]')).toHaveCount(0)
    await napis(ako.locator('[data-rz="ako-spotreba"] input'), '7')
    await cakajNaUlozenie(page)
    await expect(lep.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 7 kg ='))
    await ako.locator('[data-rz="ulozit-do-spravy"]').getByRole('button', { name: 'Uložiť do Správy' }).click()
    const d = page.getByRole('dialog', { name: 'Uložiť do Správy' })
    await expect(d).toContainText('Spotreba 7 sa uloží do Správy ako predvolené – platí pre nové zákazky.')
    await expect(d).toContainText('Táto zákazka sa nemení – ráta ďalej tak, ako ste nastavili.')
    await d.locator('[data-rz="potvrdit-ulozit-do-spravy"]').click()
    await expect(d).toBeHidden()
    await expect(ako.locator('[data-rz="ulozene-do-spravy"]')).toHaveText('Uložené do Správy – nové zákazky to budú rátať takto, táto zákazka ostáva, ako je.')

    // Správa: nová revízia so spotrebou 7 kg pri Flexibilnom; stará zákazka ostáva na pôvodnej revízii
    const aktivna = await aktivnaDefinicia(KOD_02)
    expect(aktivna.id).not.toBe(revizia1)
    expect(variant(aktivna.definicia, 'matObklad', 'lepidlo')?.volby.find((v) => v.id === 'flex')).toMatchObject({ spotreba: '7' })
    expect((await volbyModulu(stara, KOD_02))?.definiciaId).toBe(revizia1)
    // „vrátiť predvolené hodnoty“ v starej zákazke = predvolené jej revízie (5,5 kg), nie nové zo Správy
    await ako.locator('[data-rz="ako-predvolene"]').click()
    await cakajNaUlozenie(page)
    await expect(lep.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 5,5 kg ='))
    expect(await pocetVRiadku(lep)).toBe(pred)

    // nová zákazka: Flexibilné ráta 7 kg bez úpravy („Ako sa to ráta“ bez „Uložiť do Správy“)
    const nova = await zakazkaSMaterialom(nazovZakazky(`${ZAKLAD} nová`, testInfo))
    expect((await volbyModulu(nova, KOD_02))?.definiciaId).toBe(aktivna.id)
    await otvorZakazku(page, nova)
    const lepNova = await lepidloObkladu(page)
    await expect(lepNova.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 7 kg ='))
    expect(await pocetVRiadku(lepNova)).toBeGreaterThan(pred)
    await lepNova.locator('[data-rz="ako-prepni"]').click()
    await expect(lepNova.locator('[data-rz="ako-spotreba"] input')).toHaveValue('7')
    await expect(lepNova.locator('[data-rz="ako-sa-to-rata"] [data-rz="ulozit-do-spravy"]')).toHaveCount(0)
    expect(chyby).toEqual([])
  })

  test('cena variantu → Uložiť do Správy (nová cena v cenníku); vlastný variant: spotreba „najprv uložte variant“, variant pri cene → nová zákazka ho ponúkne', async ({ page }, testInfo) => {
    iba1440()
    test.setTimeout(150_000)
    const chyby = sledujChyby(page)
    const stara = await zakazkaSMaterialom(nazovZakazky(`${ZAKLAD} ceny`, testInfo))
    await otvorZakazku(page, stara)
    const lep = await lepidloObkladu(page)

    // cena Flexibilného: prepis v zákazke → „Uložiť do Správy“ pri cene → nová cena položky (zdroj zákazka)
    const cena = lep.locator('[data-rz="cena-riadku"] [data-rz="cena-vyskytu"] input')
    await cena.fill('15')
    await cena.press('Enter')
    await cakajNaUlozenie(page)
    await expect(lep.locator('[data-rz="stitok-ceny"]')).toHaveText('upravené')
    await lep.locator('[data-rz="cena-riadku"] [data-rz="ulozit-do-spravy"]').getByRole('button', { name: 'Uložiť do Správy' }).click()
    const d = page.getByRole('dialog', { name: 'Uložiť do Správy' })
    await expect(d).toContainText(obsahuje('Cena 15,00 € za jednotku sa uloží do cenníka ako nová cena – ďalšie zákazky ju dostanú.'))
    await d.locator('[data-rz="potvrdit-ulozit-do-spravy"]').click()
    await expect(d).toBeHidden()
    await expect(lep.locator('[data-rz="ulozene-do-spravy"]')).toBeVisible()
    const zapisane = await sDatabazou(async (db) => (await db.execute<{ n: string }>(sql`select count(*)::text as n from katalog_cena where zdroj_zakazka_id = ${stara}`)).rows[0]?.n)
    expect(zapisane).toBe('1')

    // vlastný variant (+ vlastné): spotrebu do Správy nepustí, kým nie je uložený variant; variant sa uloží pri cene
    await lep.locator('[data-rz="pridat-vlastnu-volbu"]').click()
    const f = lep.locator('[data-rz="vlastna-volba"]')
    await f.getByLabel('Názov z cenníka').fill(`${CENNIK} Mapei`)
    await f.getByLabel(/^Cena za/).fill('20')
    await f.getByLabel(/^Cena za/).press('Enter')
    await cakajNaUlozenie(page)
    await expect(lep.getByRole('radio', { name: new RegExp(`^${CENNIK} Mapei`) })).toBeChecked()
    await lep.locator('[data-rz="ako-prepni"]').click()
    const ako = lep.locator('[data-rz="ako-sa-to-rata"]')
    await napis(ako.locator('[data-rz="ako-spotreba"] input'), '6')
    await cakajNaUlozenie(page)
    await ako.locator('[data-rz="ulozit-do-spravy"]').getByRole('button', { name: 'Uložiť do Správy' }).click()
    await d.locator('[data-rz="potvrdit-ulozit-do-spravy"]').click()
    await expect(d).toContainText('Vlastný variant najprv uložte do Správy („Uložiť do Správy“ pri jeho cene) – jeho spotrebu potom upravte v Správe.')
    await d.getByRole('button', { name: 'Zrušiť' }).click()
    await expect(d).toBeHidden()
    const ulozVariant = lep.locator('[data-rz="cena-riadku"] [data-rz="ulozit-do-spravy"]').getByRole('button', { name: 'Uložiť do Správy' })
    await ulozVariant.click()
    await expect(d).toContainText(obsahuje(`Voľba „${CENNIK} Mapei“ pribudne v Správe – ďalšie zákazky ju ponúknu. S cenou 20,00 € za jednotku sa založí položka cenníka.`))
    await d.locator('[data-rz="potvrdit-ulozit-do-spravy"]').click()
    await expect(d).toBeHidden()
    const def = (await aktivnaDefinicia(KOD_02)).definicia
    expect(variant(def, 'matObklad', 'lepidlo')?.volby.map((v) => v.nazov)).toContain(`${CENNIK} Mapei`)

    // nová zákazka: Flexibilné za novú cenu z cenníka, variant Mapei medzi variantmi s cenou 20,00 €
    const nova = await zakazkaSMaterialom(nazovZakazky(`${ZAKLAD} ceny nová`, testInfo))
    await otvorZakazku(page, nova)
    const lepNova = await lepidloObkladu(page)
    await expect(lepNova.locator('[data-rz="cena-riadku"] [data-rz="cena-vyskytu"] input')).toHaveValue('15,00')
    await expect(lepNova.locator('[data-rz="stitok-ceny"]')).toHaveText('z cenníka')
    const mapei = lepNova.locator('label').filter({ hasText: `${CENNIK} Mapei` })
    await expect(mapei).toContainText(obsahuje('20,00 €'))
    expect(chyby).toEqual([])
  })

  test('zmena v Správe (spotreba, balenie, nový riadok) → nová zákazka ju použije; rozpracovaná ani po zmene práce v 01 nie', async ({ page }, testInfo) => {
    iba1440()
    test.setTimeout(150_000)
    const chyby = sledujChyby(page)
    const rozpracovana = await zakazkaSMaterialom(nazovZakazky(`${ZAKLAD} rozpracovaná`, testInfo))
    const revizia1 = (await aktivnaDefinicia(KOD_02)).id

    // Správa → Stavba – materiál → Materiál na obklad stien: Flexibilné 6 kg, vrece 20 kg; nový riadok s balením
    await otvorStranku(page, `/sprava/konfiguratory/${KOD_02}?zalozka=dlazdice`)
    await page.getByRole('button', { name: 'Upraviť dlaždicu Materiál na obklad stien' }).click()
    const p = panelSpravy(page, 'Materiál na obklad stien')
    await p.getByRole('tab', { name: 'Riadky materiálu' }).click()
    const r = p.locator('[data-sucast="Lepidlo na obklad"]')
    await r.getByRole('button', { name: /^Lepidlo na obklad/ }).click()
    const flex = r.locator('[data-variant="Flexibilné"]')
    await flex.getByLabel('Spotreba – Flexibilné').fill('6')
    await flex.getByLabel('Balenie – Flexibilné').fill('20')
    await p.getByLabel('Nový riadok materiálu').fill('Škárovacia hmota')
    await p.getByRole('button', { name: '+ Pridať riadok materiálu' }).click()
    const novy = p.locator('[data-sucast="Škárovacia hmota"]')
    await novy.getByLabel('Spotreba na 1 m²').fill('0,3')
    await novy.getByLabel('Jednotka spotreby').fill('kg')
    await novy.getByLabel('Predáva sa v baleniach').check()
    await novy.getByLabel('Veľkosť balenia').fill('5')
    await novy.getByLabel('Jednotka riadku').selectOption('vrece')
    await p.getByRole('button', { name: 'Uložiť dlaždicu' }).click()
    await expect(p.getByText(/^Dlaždica je uložená\. (Starú podobu si nechá|Zákazky s prázdnym konfigurátorom dostanú novú podobu)/)).toBeVisible()
    const aktivna = await aktivnaDefinicia(KOD_02)
    expect(aktivna.id).not.toBe(revizia1)
    expect(spotrebaRiadku(aktivna.definicia, 'matObklad', 'Škárovacia hmota')).toMatchObject({ spotreba: '0.3', balenie: '5' })

    // nová zákazka: 6 kg a vrecia po 20 kg; nový riadok je v skupine
    const nova = await zakazkaSMaterialom(nazovZakazky(`${ZAKLAD} po Správe`, testInfo))
    await otvorZakazku(page, nova)
    const lepNova = await lepidloObkladu(page)
    await expect(lepNova.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 6 kg ='))
    await expect(lepNova.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('po 20 kg'))
    await expect(dlazdica(page, 'matObklad').locator('[data-rz="riadok-materialu"]').filter({ hasText: 'Škárovacia hmota' })).toHaveCount(1)
    expect((await stavStavby(nova)).riadky.some((x) => x.includes('Škárovacia hmota'))).toBe(true)

    // rozpracovaná: ráta podľa svojej revízie – aj po zmene práce v 01 (02 sa prepočíta tou istou revíziou)
    await otvorZakazku(page, rozpracovana)
    const lep = await lepidloObkladu(page)
    await expect(lep.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 5,5 kg ='))
    await otvorDynamicky(page, 2)
    await riadokVyskytu(vyskyty(page, 'nivelizacia').first()).click()
    await volba(editor(page), 'do 10 mm').click()
    await cakajNaUlozenie(page)
    await lepidloObkladu(page)
    await expect(lep.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 5,5 kg ='))
    await expect(lep.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('po 25 kg'))
    await expect(dlazdica(page, 'matObklad').locator('[data-rz="riadok-materialu"]').filter({ hasText: 'Škárovacia hmota' })).toHaveCount(0)
    const po = await stavStavby(rozpracovana)
    expect(po.riadky.some((x) => x.includes('Škárovacia hmota'))).toBe(false)
    expect((await volbyModulu(rozpracovana, KOD_02))?.definiciaId).toBe(revizia1)
    expect(chyby).toEqual([])
  })

  test('Správa: položka cenníka v inej MJ, než v akej riadok počíta – jedna veta, uloženie neblokuje', async ({ page }) => {
    iba1440()
    const chyby = sledujChyby(page)
    await otvorStranku(page, `/sprava/konfiguratory/${KOD_02}?zalozka=dlazdice`)
    await page.getByRole('button', { name: 'Upraviť dlaždicu Materiál na obklad stien' }).click()
    const p = panelSpravy(page, 'Materiál na obklad stien')
    await p.getByRole('tab', { name: 'Riadky materiálu' }).click()
    const r = p.locator('[data-sucast="Lepidlo na obklad"]')
    await r.getByRole('button', { name: /^Lepidlo na obklad/ }).click()
    // po seede majú položky 02 MJ riadku: cena „… € / vrece“, nie „/ —“; rovnaká MJ = bez vety
    const vybery = r.locator('[data-rz="vyber-polozky"]')
    await expect(vybery.first().locator('[data-rz="cena-polozky"]')).toHaveText(/\/ vrece/)
    await expect(r.locator('[data-rz="ina-mj-polozky"]')).toHaveCount(0)
    // položka v kusoch pri riadku vo vreciach
    const stan = vybery.filter({ hasText: 'Pri voľbe Štandardné' })
    await stan.getByRole('button', { name: 'Zmeniť' }).click()
    await stan.getByRole('searchbox').fill('YTONG 75')
    await stan.getByRole('button', { name: /^Vybrať YTONG 75/ }).click()
    await expect(stan.locator('[data-rz="cena-polozky"]')).toHaveText(/\/ ks/)
    await expect(stan.locator('[data-rz="ina-mj-polozky"]')).toHaveText('Cena položky je za ks, riadok počíta vrecia – skontrolujte cenu.')
    await expect(p.getByRole('button', { name: 'Uložiť dlaždicu' })).not.toHaveAttribute('aria-disabled', 'true')
    expect(chyby).toEqual([])
  })
})

test('Rozpočtár: „Ako sa to ráta“, cenu ani vlastný variant do Správy neuloží (tlačidlo nevidí)', async ({ page }, testInfo) => {
  iba1440()
  const id = await zakazkaSMaterialom(nazovZakazky(`${ZAKLAD} rozpočtár`, testInfo))
  await otvorZakazku(page, id)
  const lep = await lepidloObkladu(page)
  await lep.locator('[data-rz="ako-prepni"]').click()
  const ako = lep.locator('[data-rz="ako-sa-to-rata"]')
  await napis(ako.locator('[data-rz="ako-spotreba"] input'), '7')
  await cakajNaUlozenie(page)
  await expect(ako.locator('[data-rz="ako-predvolene"]')).toBeVisible()
  const cena = lep.locator('[data-rz="cena-riadku"] [data-rz="cena-vyskytu"] input')
  await cena.fill('15')
  await cena.press('Enter')
  await cakajNaUlozenie(page)
  await expect(lep.locator('[data-rz="stitok-ceny"]')).toHaveText('upravené')
  await expect(page.locator('[data-rz="ulozit-do-spravy"]')).toHaveCount(0)
})

test('Agent v 02: „vypni stavbu prácu“ → materiál stíšený, suma 0 → Vrátiť; „pridaj materiál na …“ bez AI', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(120_000)
  const chyby = sledujChyby(page)
  const id = await zakazkaSMaterialom(nazovZakazky(`${ZAKLAD} agent`, testInfo))
  const pred = await stavStavby(id)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, KOD_02)
  await listaSediSEnginom(page, id)
  await prikaz(page, 'vypni stavbu prácu')
  await expect(res(page)).toContainText('Vypnuté: Stavba – práca.')
  await expect(res(page)).toContainText('bez AI')
  await cakajNaUlozenie(page)
  // obrazovka 02: pás prác povie prečo, skupiny ostanú stíšené, riadky preč, suma 0
  await expect(pasPrac(page)).toContainText('Konfigurátor Stavba – práca je v tejto zákazke vypnutý – materiál z prác sa neráta.')
  await expect(dlazdica(page, 'matNivelizacia')).toHaveAttribute('data-stisena', 'true')
  await expect(dlazdica(page, 'matNivelizacia').locator('[data-rz="stisena-skupina"]')).toContainText('Konfigurátor Stavba – práca je v tejto zákazke vypnutý – materiál sa neráta.')
  const vyp = await stavStavby(id)
  expect([vyp.zapnuty01, vyp.riadky, vyp.skupiny]).toEqual([false, [], pred.skupiny])
  await listaSediSEnginom(page, id)
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  await expect(pasPrac(page).locator('[data-rz="suhrn-prac"]')).toHaveText(/materiál pri všetkých$/)
  await expect(dlazdica(page, 'matNivelizacia')).not.toHaveAttribute('data-stisena', 'true')
  expect((await stavStavby(id)).riadky).toEqual(pred.riadky)

  // „pridaj materiál na …“: skupina s prácou v zákazke sa pridá ako klik (bez AI), jedno Vrátiť
  const prazdna = await zalozZakazku0102(nazovZakazky(`${ZAKLAD} agent pridaj`, testInfo))
  await nastavPrace01(prazdna)
  await otvorZakazku(page, prazdna)
  await otvorDynamicky(page, 1, KOD_02)
  await prikaz(page, 'pridaj materiál na obklad stien')
  await expect(res(page)).toContainText('bez AI')
  await expect(res(page)).toContainText('Pridaný materiál: Materiál na obklad stien')
  await cakajNaUlozenie(page)
  expect((await stavStavby(prazdna)).skupiny).toEqual(['matObklad'])
  await res(page).getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res(page)).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  expect((await stavStavby(prazdna)).skupiny).toEqual([])
  expect(chyby).toEqual([])
})

test('súbeh dvoch okien: jedno mení prácu v 01, druhé má otvorený 02 → konflikt prevezme stav servera s vetou, nič sa nestratí', async ({ page, context }, testInfo) => {
  iba1440()
  test.setTimeout(120_000)
  const id = await zakazkaSMaterialom(nazovZakazky(`${ZAKLAD} súbeh`, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, KOD_02)
  const niv = dlazdica(page, 'matNivelizacia')
  const hmota = riadokMaterialu(niv, 'hmota')
  await expect(hmota.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 3 mm'))

  // druhé okno: 01 nivelizácia do 10 mm (materiál 02 sa na serveri prepočíta v tej istej dávke)
  const druhe = await context.newPage()
  await otvorDynamicky(druhe, 2)
  await riadokVyskytu(vyskyty(druhe, 'nivelizacia').first()).click()
  await volba(editor(druhe), 'do 10 mm').click()
  await cakajNaUlozenie(druhe)
  expect((await stavStavby(id)).riadky.find((x) => x.startsWith('Samonivelizačná hmota'))).toBeTruthy()

  // prvé okno (starý stav) mení rezervu nivelizácie → konflikt: veta, stav servera (10 mm), rezerva sa neuložila
  await volba(niv.locator('[data-rz="parameter-rezerva"]'), '15 %').click()
  await expect(page.locator('[data-rz="hlaska-ukladania"]')).toContainText('medzitým zmenil používateľ')
  await expect(page.locator('[data-rz="hlaska-ukladania"]')).toContainText('Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila.')
  await expect(hmota.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 10 mm'))
  await expect(hmota.locator('[data-rz="vypocet"]')).not.toHaveText(obsahuje('15 % rezerva'))
  const k01 = (await volbyModulu(id, 'stavba-praca'))?.dlazdice.nivelizacia?.vyskyty[0]?.parametre
  expect(k01).toMatchObject({ hr: 'h10' })
  expect((await volbyModulu(id, KOD_02))?.dlazdice.matNivelizacia?.vyskyty[0]?.parametre.rezerva ?? null).not.toBe('r15')

  // znova (už nad stavom servera) – uloží sa a platí oboje
  await volba(niv.locator('[data-rz="parameter-rezerva"]'), '15 %').click()
  await cakajNaUlozenie(page)
  await expect(hmota.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('× 10 mm'))
  await expect(hmota.locator('[data-rz="vypocet"]')).toHaveText(obsahuje('15 % rezerva'))
  expect((await volbyModulu(id, 'stavba-praca'))?.dlazdice.nivelizacia?.vyskyty[0]?.parametre).toMatchObject({ hr: 'h10' })
  await druhe.close()
})
