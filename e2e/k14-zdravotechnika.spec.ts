import type { Page } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { pridajKusy, type KontextAkcie } from '../lib/konfigurator/dynamicky/akcie.ts'
import { odosliPoslednuVerziu } from './priprava/databaza'
import { cakajNaUlozenie, nastrojeRamu, nazovZakazky, otvorZakazku, prihlasenyAko, upracZakazky, zalozZakazku } from './priprava/k4'
import { sledujChyby, suma, vysledokZakazky } from './priprava/k4-ponuka'
import { sDatabazou } from './priprava/k4-sprava'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './priprava/k7'
import { dlazdica, editor, hlavickaDlazdice, krok, lista, otazkaKroku, otvorDynamicky, otvorRozpocet, volba, vyskyty, zavriRozpocet } from './priprava/k7-skladanie'
import { aktivnaDefinicia, idPolozkyCennika, obnovDefiniciu, rozpocetZakazkyK7, zalohaDefinicie, type ZalohaDefinicie } from './priprava/k7-sprava'
import { cipKusov, editorVeci, hlavickaVeci, kusyNaCipoch, pridatKus, riadokMontaze, ubratKus, zalozZakazku03, zdravotechnikaVTvareK14 } from './priprava/k14-skladanie'
import { expect, test } from './priprava/test'

/**
 * Švy medzi balíkmi kola k14 (fáza C, docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §9.3) – obrazovka 03 v zákazke × Správa ×
 * integrácie, čo specy balíkov nevideli spojené: „Uložiť do Správy“ zo zákazky (prepísaná cena položky `k-<uuid>`,
 * vlastný radiátor, vlastná položka veci → nová revízia / cena, nová zákazka ju použije, pôvodná ostáva; Rozpočtár
 * tlačidlo nevidí), agent „pridaj 4 radiátory“ a „pridaj umývadlo do kúpeľne“ na obrazovke veci (krok, rozbalená
 * vec, čipy), rýchle štarty v zákazke bez miestností (čo vypadne, stíšený štart), editor miestností („Vrátiť“
 * z oznamu, kód miestnosti sa neopakuje), „bez ceny“ so skokom, staršia zákazka (pôvodné položky, WC bez značky),
 * klávesnica na čipoch, súbeh dvoch okien a odoslaná verzia na čítanie. Ostatné časti celej cesty overujú
 * `k14-skladanie-zdravotechnika`, `k14-sprava-zdravotechnika` a `k14-integracie`. Testy po sebe upracú zákazky,
 * ceny a položky cenníka, ktoré zapísalo „Uložiť do Správy“, a definíciu 03.
 */

const ZAKLAD = 'K14 švy'
/** Značka v názvoch položiek, ktoré test založí cez „Uložiť do Správy“ (upratanie podľa nej). */
const ZNACKA = 'K14Z'
const KOD_03 = 'zdravotechnika'
const NB = '[\\s\\u00A0\\u202F]'
const vyraz = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0\u202f]/g, NB)
const obsahuje = (text: string) => new RegExp(vyraz(text))
const presne = (text: string) => new RegExp(`^${vyraz(text)}$`)
const iba1440 = () => test.skip(test.info().project.name !== 'desk-1440', 'tok nezávisí od šírky okna – desk 1 440')

test.describe.configure({ mode: 'serial' })

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name === 'lap-1024', 'tok nezávisí od šírky – desk 1 440 (a mobil 390, kde na šírke záleží)')
})

/** Ceny a položky cenníka, ktoré „Uložiť do Správy“ zapísalo zo zákaziek testu, a potom zákazky. */
async function upracSvy(): Promise<void> {
  await sDatabazou(async (db) => {
    await db.execute(sql`delete from katalog_cena where zdroj_zakazka_id in (select id from zakazka where nazov like ${`${ZAKLAD}%`})`)
  })
  await upracZakazky(ZAKLAD)
}

async function upracPolozky(): Promise<void> {
  await sDatabazou((db) => db.execute(sql`delete from katalog_polozka where modul_kod = ${KOD_03} and nazov like ${`%${ZNACKA}%`}`))
}

// 03 v tvare kola k14 (bez pásiem výkonu a kroku Podlahové kúrenie z doplnenia k25) – fáza C k25
let obnov03: (() => Promise<void>) | null = null
test.beforeAll(async () => {
  obnov03 = await zdravotechnikaVTvareK14()
})

test.afterAll(async () => {
  await upracSvy()
  await upracPolozky()
  await obnov03?.()
})

/** Kusy vecí cez akciu jadra (rovnako ako ťuknutia v rozhraní). */
async function pridajVeci(id: string, veci: { dlazdica: string; kusy?: string; miestnosti?: string[] }[]): Promise<void> {
  await nastavVolbyModulu(id, KOD_03, (konfig, { definicia, rozpocet, noveId }) => {
    const k: KontextAkcie = { definicia, miestnosti: rozpocet.miestnosti, vypocet: rozpocet.vypocetMiestnosti, noveId }
    return veci.reduce((c, v) => {
      const r = pridajKusy(k, c, v.dlazdica, { ...(v.kusy ? { kusy: v.kusy } : {}), ...(v.miestnosti ? { miestnosti: v.miestnosti } : {}) })
      if (!r.ok) throw new Error(`Vec ${v.dlazdica}: ${r.dovod}`)
      return r.konfig
    }, konfig)
  })
}

/** Riadok výskytu veci (n-tý výskyt dlaždice). */
function riadok(page: Page, id: string, n = 0) {
  const v = vyskyty(page, id).nth(n)
  return { kratko: v.locator('[data-rz="kratko"]'), suma: v.locator('[data-rz="suma-vyskytu"]'), tlacidlo: v.locator('[data-rz="riadok-vyskytu"]') }
}

/** Prepíše cenu v poli riadku montáže (Enter). */
async function prepisCenu(page: Page, sucast: string, cena: string): Promise<void> {
  const pole = riadokMontaze(page, sucast).locator('[data-rz="cena-vyskytu"] input')
  await pole.fill(cena)
  await pole.press('Enter')
  await cakajNaUlozenie(page)
}

/** Klik „Uložiť do Správy“ v koreni, dialóg s vetou, potvrdenie; vráti oznam po uložení. */
async function ulozDoSpravy(page: Page, koren: ReturnType<Page['locator']>, veta: string): Promise<string> {
  await koren.locator('[data-rz="ulozit-do-spravy"]').getByRole('button', { name: 'Uložiť do Správy' }).click()
  const d = page.getByRole('dialog', { name: 'Uložiť do Správy' })
  await expect(d).toContainText(obsahuje(veta))
  await d.locator('[data-rz="potvrdit-ulozit-do-spravy"]').click()
  await expect(d).toBeHidden()
  const ok = koren.locator('[data-rz="ulozene-do-spravy"]')
  await expect(ok).toBeVisible()
  return ok.innerText()
}

test.describe('Admin: zákazka → Správa', () => {
  test.use(prihlasenyAko('admin'))
  let zaloha: ZalohaDefinicie | null = null

  test.beforeEach(async () => {
    zaloha = await zalohaDefinicie(KOD_03)
  })
  test.afterEach(async () => {
    await upracSvy()
    if (zaloha) await obnovDefiniciu(zaloha)
    await upracPolozky()
  })

  test('Uložiť do Správy: prepísaná cena položky, vlastný radiátor, vlastná položka veci → nová zákazka ich použije, pôvodná ostáva', async ({ page }, testInfo) => {
    iba1440()
    test.setTimeout(240_000)
    const chyby = sledujChyby(page)
    const stara = await zalozZakazku03(nazovZakazky(`${ZAKLAD} stará`, testInfo))
    await pridajVeci(stara, [{ dlazdica: 'wc' }, { dlazdica: 'umyvadlo', miestnosti: ['m5'] }, { dlazdica: 'radiator', miestnosti: ['m1'] }])
    const revizia1 = (await aktivnaDefinicia(KOD_03)).id
    await otvorZakazku(page, stara)
    await otvorDynamicky(page, 2, KOD_03)

    // 1. prepísaná cena montáže rohového ventilu (kľúč k-<položka>) → nová cena tej položky v cenníku
    await riadok(page, 'wc').tlacidlo.click()
    await editorVeci(page, 'wc')
    await expect(riadokMontaze(page, 'rvMont').locator('[data-rz="ulozit-do-spravy"]')).toHaveCount(0)
    await prepisCenu(page, 'rvMont', '8')
    await expect(riadokMontaze(page, 'rvMont').locator('[data-rz="stitok-ceny"]')).toHaveText('upravené')
    const ok1 = await ulozDoSpravy(page, riadokMontaze(page, 'rvMont'), 'Cena 8,00 € za jednotku sa uloží do cenníka ako nová cena – ďalšie zákazky ju dostanú.')
    expect(ok1).toContain('Uložené do Správy')
    const ceny = await sDatabazou(async (db) => (await db.execute<{ n: string }>(sql`select count(*)::text as n from katalog_cena where zdroj_zakazka_id = ${stara}`)).rows[0]?.n)
    expect(ceny).toBe('1')
    // cena položky nemení definíciu (žiadna nová revízia)
    expect((await aktivnaDefinicia(KOD_03)).id).toBe(revizia1)

    // 2. vlastný radiátor s cenou → nová voľba typu + nová položka cenníka (nová revízia)
    await krok(page, 'Kúrenie').click()
    await expect(otazkaKroku(page)).toHaveText('Čo sa bude robiť s radiátormi?')
    await riadok(page, 'radiator').tlacidlo.click()
    const rad = await editorVeci(page, 'radiator')
    await rad.locator('[data-rz="pridat-vlastnu-volbu"]').click()
    await rad.getByRole('textbox', { name: 'Názov', exact: true }).fill(`Korado ${ZNACKA}`)
    await rad.getByRole('textbox', { name: 'Cena za ks', exact: true }).fill('210')
    await rad.getByRole('textbox', { name: 'Cena za ks', exact: true }).press('Enter')
    await cakajNaUlozenie(page)
    await expect(riadokMontaze(page, 'teleso')).toContainText(`Korado ${ZNACKA}`)
    await ulozDoSpravy(page, riadokMontaze(page, 'teleso'), `Voľba „Korado ${ZNACKA}“ pribudne v Správe – ďalšie zákazky ju ponúknu. S cenou 210,00 € za jednotku sa založí položka cenníka.`)
    const revizia2 = (await aktivnaDefinicia(KOD_03)).id
    expect(revizia2).not.toBe(revizia1)

    // 3. vlastná položka veci (umývadlo) → nový riadok veci s čipom „Ešte sa hodí“ (ďalšia revízia)
    await krok(page, 'Kúpeľňa a WC').click()
    await riadok(page, 'umyvadlo').tlacidlo.click()
    const um = await editorVeci(page, 'umyvadlo')
    await um.locator('[data-rz="vlastny-material"]').click()
    const f = um.locator('[data-rz="vlastny-material-formular"]')
    await f.getByLabel('Názov').fill(`Zrkadlo ${ZNACKA}`)
    await f.getByLabel(/^Cena za/).fill('20')
    await f.locator('[data-rz="vlastny-material-pridat"]').click()
    await cakajNaUlozenie(page)
    const vlastna = um.locator('[data-rz="riadok-materialu"][data-vlastny]')
    await expect(vlastna).toContainText(`Zrkadlo ${ZNACKA}`)
    const ok3 = await ulozDoSpravy(page, vlastna, `Položka „Zrkadlo ${ZNACKA}“ s cenou 20,00 € za jednotku pribudne v Správe pri tejto veci`)
    expect(ok3).toContain('pri veci Umývadlo ponúkne v „Ešte sa hodí“')
    // revízia z predošlého uloženia ešte nemá zákazku – zmení sa na mieste (copy-on-write iba pri použitej revízii)
    const revizia3 = await aktivnaDefinicia(KOD_03)
    expect(revizia3.id).toBe(revizia2)
    expect(revizia3.definicia.kroky.flatMap((k) => k.dlazdice).find((d) => d.id === 'radiator')?.parametre.find((p) => p.id === 'typ')).toMatchObject({ volby: expect.arrayContaining([expect.objectContaining({ nazov: `Korado ${ZNACKA}` })]) as unknown })
    const umyvadlo = revizia3.definicia.kroky.flatMap((k) => k.dlazdice).find((d) => d.id === 'umyvadlo')!
    expect(umyvadlo.sucasti.find((s) => s.nazov === `Zrkadlo ${ZNACKA}`)).toMatchObject({ zapnuta: false, cip: `Zrkadlo ${ZNACKA}` })

    // pôvodná zákazka ostáva na svojej revízii a svojich voľbách (prepis, vlastný radiátor, vlastná položka)
    const r1 = await rozpocetZakazkyK7(stara)
    const m1 = r1.moduly.find((m) => m.kod === KOD_03)!
    expect(m1.konfig?.definiciaId).toBe(revizia1)
    expect(m1.konfig?.vlastneDlazdice.map((v) => v.nazov)).toEqual([`Zrkadlo ${ZNACKA}`])

    // nová zákazka: cena montáže ventilu z cenníka 8,00 €, radiátor ponúkne Korado s cenou, umývadlo čip Zrkadlo
    const nova = await zalozZakazku03(nazovZakazky(`${ZAKLAD} nová`, testInfo))
    await pridajVeci(nova, [{ dlazdica: 'wc' }, { dlazdica: 'umyvadlo', miestnosti: ['m5'] }, { dlazdica: 'radiator', miestnosti: ['m1'] }])
    expect((await rozpocetZakazkyK7(nova)).moduly.find((m) => m.kod === KOD_03)?.konfig?.definiciaId).toBe(revizia3.id)
    await otvorZakazku(page, nova)
    await otvorDynamicky(page, 2, KOD_03)
    await riadok(page, 'wc').tlacidlo.click()
    await editorVeci(page, 'wc')
    await expect(riadokMontaze(page, 'rvMont').locator('[data-rz="stitok-ceny"]')).toHaveText('z cenníka')
    await expect(riadokMontaze(page, 'rvMont').locator('[data-rz="cena-vyskytu"] input')).toHaveValue('8,00')
    await riadok(page, 'umyvadlo').tlacidlo.click()
    const um2 = await editorVeci(page, 'umyvadlo')
    await expect(um2.locator('[data-rz="este-sa-hodi-cip"]').filter({ hasText: `Zrkadlo ${ZNACKA}` })).toHaveText(obsahuje(`Zrkadlo ${ZNACKA}20,00 €`))
    await krok(page, 'Kúrenie').click()
    await riadok(page, 'radiator').tlacidlo.click()
    const rad2 = await editorVeci(page, 'radiator')
    await expect(rad2.locator('[data-rz="parameter-typ"]')).toContainText(obsahuje(`Korado ${ZNACKA}210,00 €`))
    await volba(rad2, `Korado ${ZNACKA}`).click()
    await cakajNaUlozenie(page)
    await expect(riadokMontaze(page, 'teleso').locator('[data-rz="stitok-ceny"]')).toHaveText('z cenníka')
    await expect(riadokMontaze(page, 'teleso').locator('[data-rz="suma-riadku"]')).toHaveText(presne('210,00 €'))

    // pôvodná zákazka v rozhraní: prepis stále „upravené“, vlastný radiátor „vaša cena“
    await otvorZakazku(page, stara)
    await otvorDynamicky(page, 2, KOD_03)
    await riadok(page, 'wc').tlacidlo.click()
    await editorVeci(page, 'wc')
    await expect(riadokMontaze(page, 'rvMont').locator('[data-rz="stitok-ceny"]')).toHaveText('upravené')
    expect(chyby).toEqual([])
  })
})

test('Rozpočtár: „Uložiť do Správy“ pri prepísanej cene ani pri vlastnej položke veci nevidí', async ({ page }, testInfo) => {
  iba1440()
  const id = await zalozZakazku03(nazovZakazky(ZAKLAD, testInfo))
  await pridajVeci(id, [{ dlazdica: 'wc' }])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, KOD_03)
  await riadok(page, 'wc').tlacidlo.click()
  const ed = await editorVeci(page, 'wc')
  await prepisCenu(page, 'rvMont', '8')
  await expect(riadokMontaze(page, 'rvMont').locator('[data-rz="stitok-ceny"]')).toHaveText('upravené')
  await ed.locator('[data-rz="vlastny-material"]').click()
  const f = ed.locator('[data-rz="vlastny-material-formular"]')
  await f.getByLabel('Názov').fill('Revízne dvierka')
  await f.getByLabel(/^Cena za/).fill('20')
  await f.locator('[data-rz="vlastny-material-pridat"]').click()
  await cakajNaUlozenie(page)
  await expect(ed.locator('[data-rz="riadok-materialu"][data-vlastny]')).toContainText('Revízne dvierka')
  await expect(page.locator('[data-rz="ulozit-do-spravy"]')).toHaveCount(0)
})

test('agent na obrazovke veci: „pridaj 4 radiátory“ prejde na Kúrenie a rozbalí radiátor s kusmi, Vrátiť; „pridaj umývadlo do kúpeľne“', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(120_000)
  const chyby = sledujChyby(page)
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), MIESTNOSTI_UKAZKY, [KOD_03])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, undefined, KOD_03)
  await expect(otazkaKroku(page)).toHaveText('Budú sa robiť nové rozvody vody a odpadu?')
  await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  const panel = page.getByRole('dialog', { name: 'Agent' })
  const pole = panel.getByRole('textbox', { name: 'Čo mám spraviť?' })
  // pod 768 px focus na nadpis panela – klávesnica telefónu nezakryje Kontrolu súvislostí (kolo k23 a-C2)
  await expect((page.viewportSize()?.width ?? 1440) < 768 ? panel.getByRole('heading', { name: 'Agent' }) : pole).toBeFocused()
  // príklad pod poľom ukáže, čo agent s vecami vie (počet = kusy návrhu v zákazke – 4 miestnosti s oknom)
  await expect(panel.locator('[data-rz="agent-priklady"]')).toContainText('pridaj 4× radiátor')

  await pole.fill('pridaj 4 radiátory')
  await pole.press('Enter')
  const res = panel.locator('[data-rz="cmd-stav"] [data-rz="cmd-res"]')
  await expect(res).toContainText('Pridané: Radiátor – Obývačka, Kuchyňa, Spálňa, Detská izba.')
  await cakajNaUlozenie(page)
  await expect(otazkaKroku(page)).toHaveText('Čo sa bude robiť s radiátormi?')
  await editorVeci(page, 'radiator')
  expect(await kusyNaCipoch(page)).toEqual([['Obývačka', 1], ['Kuchyňa', 1], ['Spálňa', 1], ['Detská izba', 1]])
  await expect(editor(page).locator('[data-rz="navrh-vyskytu"]')).toHaveAttribute('aria-pressed', 'true')
  expect(await hlavickaVeci(page, 'radiator')).toBe('4 ks · spolu 1 411,52 €')
  await res.getByRole('button', { name: 'Vrátiť' }).click()
  await expect(res).toContainText('Vrátené')
  await cakajNaUlozenie(page)
  await expect(hlavickaDlazdice(page, 'radiator')).toHaveAttribute('aria-pressed', 'false')

  // vec do miestnosti zákazky v inom páde
  await pole.fill('pridaj umývadlo do kúpeľne')
  await pole.press('Enter')
  await expect(res).toContainText('Pridané: Umývadlo – Kúpeľňa.')
  await cakajNaUlozenie(page)
  await expect(otazkaKroku(page)).toHaveText('Čo bude v kúpeľni a na WC?')
  await editorVeci(page, 'umyvadlo')
  expect(await kusyNaCipoch(page)).toEqual([['Kúpeľňa', 1]])
  await expect(riadok(page, 'umyvadlo').kratko).toHaveText('Kúpeľňa · stojanková batéria')
  // druhý výskyt „Inde“ a ďalší kus do kúpeľne: „spolu“ = všetky kusy veci v zákazke
  await nastavVolbyModulu(id, KOD_03, (konfig, { noveId }) => ({
    ...konfig,
    dlazdice: { ...konfig.dlazdice, umyvadlo: { zapnuta: true, vyskyty: [...(konfig.dlazdice.umyvadlo?.vyskyty ?? []), { id: noveId(), parametre: { bat: 'podom' }, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, rozmiestnenie: { miestnosti: {}, inde: '1' } }] } },
  }))
  await page.reload()
  await expect(page.locator('[data-rz="konfigurator"][data-pripravene]')).toBeVisible()
  if (!(await panel.isVisible())) await nastrojeRamu(page).getByRole('button', { name: /^Agent/ }).first().click()
  await pole.fill('pridaj umývadlo do kúpeľne')
  await pole.press('Enter')
  await expect(res).toContainText(obsahuje('Pridané: Umývadlo – Kúpeľňa (spolu 3 ks).'))
  await cakajNaUlozenie(page)
  expect(chyby).toEqual([])
})

test('zákazka bez miestností: rýchle štarty povedia pravdu – čo vypadne a prečo, štart bez výsledku je stíšený', async ({ page }, testInfo) => {
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), [], [KOD_03])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, KOD_03)
  const starty = page.locator('[data-rz="rychly-start"]')
  await expect(starty).toHaveCount(3)
  const kompletna = starty.filter({ hasText: 'Kompletná zdravotechnika bytu' })
  await expect(kompletna).toHaveText(obsahuje('20 položiek · 1 597 €'))
  await expect(kompletna.locator('[data-rz="start-nepridane"]')).toHaveText('Nepridané: Radiátor – zákazka nemá miestnosť s oknom')
  await expect(starty.filter({ hasText: 'Iba kúpeľňa a WC' }).locator('[data-rz="start-nepridane"]')).toHaveCount(0)
  // „Iba výmena radiátorov“ by nepridal nič: stíšená karta bez kliku, namiesto „0 položiek · 0 €“ čo urobiť
  const radiatory = starty.filter({ hasText: 'Iba výmena radiátorov' })
  await expect(radiatory).toHaveAttribute('data-nedostupny', '')
  await expect(radiatory.locator('[data-rz="start-nedostupny"]')).toHaveText('Najprv pridajte miestnosť s oknom.')
  await expect(radiatory).not.toContainText('0 položiek')
  await expect(page.locator('[data-rz="rychle-starty"]').getByRole('button')).toHaveCount(2)

  // Kompletná pridá to, čo povedala (20 položiek), oznam s Vrátiť je vidno aj na mobile
  await kompletna.click()
  await cakajNaUlozenie(page)
  await expect(lista(page).stav).toContainText(obsahuje('20 položiek · 1 596,65 €'))
  await expect(lista(page).oznam).toBeVisible()
  await expect(lista(page).oznam).toContainText('Nastavené: Kompletná zdravotechnika bytu')
  await expect(lista(page).vratit).toBeVisible()
  expect((await vysledokZakazky(id)).vysledok.moduly[KOD_03]?.predaj.zaokruhlene).toBe('1596.65')
})

test('7 miestností: oznam „Nastavené … · Vrátiť“ po rýchlom štarte je vidno (aj pri 390)', async ({ page }, testInfo) => {
  const id = await zalozZakazku03(nazovZakazky(ZAKLAD, testInfo))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, KOD_03)
  await page.locator('[data-rz="rychly-start"]').first().click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toBeVisible()
  await expect(lista(page).oznam).toContainText('Nastavené: Kompletná zdravotechnika bytu')
  await expect(lista(page).vratit).toBeInViewport()
})

test('editor miestností: odobratá miestnosť s kusmi → „Vrátiť“ z oznamu vráti kusy; nová miestnosť nedostane kód odobratej', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(120_000)
  const id = await zalozZakazku03(nazovZakazky(ZAKLAD, testInfo))
  await pridajVeci(id, [{ dlazdica: 'wc' }, { dlazdica: 'umyvadlo', miestnosti: ['m6'] }])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, KOD_03)
  const pas = page.locator('[data-rz="pas-miestnosti"]')
  const pred = (await lista(page).stav.innerText()).replace(/\s+/g, ' ')
  await pas.locator('[data-rz="upravit-miestnosti"]').click()
  await pas.locator('[data-miestnost="m6"] [data-rz="odobrat-miestnost"]').click()
  await cakajNaUlozenie(page)
  await expect(lista(page).oznam).toContainText(obsahuje('Odobratá miestnosť: WC – 2 kusy prešli pod „Inde“'))
  await expect(riadok(page, 'wc').kratko).toHaveText('Inde')

  // „Vrátiť“ z oznamu (nie Ctrl Z): miestnosť je späť a kusy v nej
  await lista(page).vratit.click()
  await cakajNaUlozenie(page)
  await expect(riadok(page, 'wc').kratko).toHaveText('WC')
  await expect(riadok(page, 'umyvadlo').kratko).toHaveText(obsahuje('WC'))
  expect((await lista(page).stav.innerText()).replace(/\s+/g, ' ')).toBe(pred)
  expect((await rozpocetZakazkyK7(id)).miestnosti.find((m) => m.nazov === 'WC')?.kod).toBe('m6')

  // znova odobrať WC a pridať nové WC zo šablóny: iný kód – kusy starého WC ostanú pod „Inde“, neprilepia sa
  await pas.locator('[data-miestnost="m6"] [data-rz="odobrat-miestnost"]').click()
  await cakajNaUlozenie(page)
  await pas.locator('[data-rz="pridat-miestnost"]').click()
  await pas.locator('[data-rz="cipy-miestnosti"] button').filter({ hasText: /^WC$/ }).click()
  await cakajNaUlozenie(page)
  const wcNove = (await rozpocetZakazkyK7(id)).miestnosti.find((m) => m.nazov === 'WC')
  expect(wcNove?.kod).not.toBe('m6')
  await expect(riadok(page, 'wc').kratko).toHaveText('Inde')
  expect((await lista(page).stav.innerText()).replace(/\s+/g, ' ')).toBe(pred)
  await riadok(page, 'wc').tlacidlo.click()
  await editorVeci(page, 'wc')
  expect(await kusyNaCipoch(page)).toEqual([['Inde', 1]])
  // ťuk na nové WC pridá kus tam (presun = ťuk + „−“ pri „Inde“)
  await pridatKus(page, 'WC').click()
  await cakajNaUlozenie(page)
  await ubratKus(page, 'Inde').click()
  await cakajNaUlozenie(page)
  expect(await kusyNaCipoch(page)).toEqual([['WC', 1]])
})

test('bez ceny: položka riadku montáže bez ceny → „1 bez ceny“ skočí z iného kroku na pole ceny riadku, doplnenie ho odstráni', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const id = await zalozZakazku03(nazovZakazky(ZAKLAD, testInfo))
  await pridajVeci(id, [{ dlazdica: 'radiator', miestnosti: ['m1'] }])
  // položka „Montáž vykurovacieho telesa“ bez ceny v čase pridania (snímka ceny zákazky bez ceny – ako nová položka v cenníku)
  const montaz = await idPolozkyCennika('Montáž vykurovacieho telesa', KOD_03)
  await nastavVolbyModulu(id, KOD_03, (konfig) => ({ ...konfig, ceny: { ...konfig.ceny, [montaz]: { nakupMj: null, cennikovaCena: null, rabat: null, platnostOd: null, priklad: false } } }))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 1, KOD_03)
  await expect(lista(page).bezCeny).toBeVisible()
  await expect(lista(page).bezCeny).toHaveText(obsahuje('1 bez ceny'))
  // skok z kroku Rozvody: Kúrenie, rozbalený radiátor, focus na pole ceny riadku montáže
  await lista(page).bezCeny.click()
  await expect(otazkaKroku(page)).toHaveText('Čo sa bude robiť s radiátormi?')
  await expect(page.locator(':focus')).toHaveAttribute('data-k', /^cena:.+:mont$/)
  await expect(riadokMontaze(page, 'mont')).toBeInViewport()
  await page.keyboard.type('55')
  await page.keyboard.press('Enter')
  await cakajNaUlozenie(page)
  await expect(lista(page).bezCeny).toHaveCount(0)
  await expect(riadokMontaze(page, 'mont').locator('[data-rz="suma-riadku"]')).toHaveText(presne('55,00 €'))
})

test('staršia zákazka (vzor): ručné riadky 03 pod „Pôvodné položky (N)“, suma sa nezmenila; vec popri nich ich nemení', async ({ page }, testInfo) => {
  iba1440()
  test.setTimeout(120_000)
  const id = await zalozZakazku(nazovZakazky(ZAKLAD, testInfo), { vzor: true })
  const pred = await vysledokZakazky(id)
  const m03 = pred.rozpocet.moduly.find((m) => m.kod === KOD_03)!
  const rucne = m03.polozky.filter((p) => p.konfigKluc === null).length
  expect(rucne).toBeGreaterThan(0)
  const sumaPred = pred.vysledok.moduly[KOD_03]!.predaj.zaokruhlene
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, KOD_03)
  await expect(lista(page).stav).toContainText(suma(sumaPred))
  const r = await otvorRozpocet(page)
  await expect(r.locator('[data-rz="povodne-prepni"]')).toHaveText(new RegExp(`^Pôvodné položky \\(${rucne}\\)`))
  await zavriRozpocet(page)
  // vec popri pôvodných riadkoch: pribudnú jej riadky, pôvodné ostanú
  await hlavickaDlazdice(page, 'umyvadlo').click()
  await cakajNaUlozenie(page)
  const po = await vysledokZakazky(id)
  expect(po.rozpocet.moduly.find((m) => m.kod === KOD_03)!.polozky.filter((p) => p.konfigKluc === null)).toHaveLength(rucne)
})

test('staršia zákazka s WC bez značky wc: prvé WC ide do Kúpeľne, ťuk ho presunie do WC', async ({ page }, testInfo) => {
  iba1440()
  // miestnosti zákaziek spred kola k14 – šablóna WC ešte nemala značku wc
  const bezWc = MIESTNOSTI_UKAZKY.map((m) => ({ ...m, znacky: m.znacky.filter((z) => z !== 'wc') }))
  const id = await zalozZakazkuSMiestnostami(nazovZakazky(ZAKLAD, testInfo), bezWc, [KOD_03])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, KOD_03)
  await hlavickaDlazdice(page, 'wc').click()
  await cakajNaUlozenie(page)
  await editorVeci(page, 'wc')
  expect(await kusyNaCipoch(page)).toEqual([['Kúpeľňa', 1]])
  await pridatKus(page, 'WC').click()
  await cakajNaUlozenie(page)
  await ubratKus(page, 'Kúpeľňa').click()
  await cakajNaUlozenie(page)
  expect(await kusyNaCipoch(page)).toEqual([['WC', 1]])
  await expect(riadok(page, 'wc').kratko).toHaveText('WC')
  expect(await hlavickaVeci(page, 'wc')).toBe('1 ks · spolu 141,57 €')
})

test('klávesnica: Enter a medzera na čipe miestnosti pridajú kus, Tab na „−“, posledný ubratý kus vypne vec s focusom na hlavičke', async ({ page }, testInfo) => {
  iba1440()
  const id = await zalozZakazku03(nazovZakazky(ZAKLAD, testInfo))
  await pridajVeci(id, [{ dlazdica: 'wc' }])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, KOD_03)
  await riadok(page, 'wc').tlacidlo.click()
  await editorVeci(page, 'wc')
  await pridatKus(page, 'Kúpeľňa').focus()
  await page.keyboard.press('Enter')
  await cakajNaUlozenie(page)
  await expect(pridatKus(page, 'Kúpeľňa')).toBeFocused()
  await page.keyboard.press('Space')
  await cakajNaUlozenie(page)
  expect(await kusyNaCipoch(page)).toEqual([['Kúpeľňa', 2], ['WC', 1]])
  await page.keyboard.press('Tab')
  await expect(ubratKus(page, 'Kúpeľňa')).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await cakajNaUlozenie(page)
  expect(await kusyNaCipoch(page)).toEqual([['WC', 1]])
  await expect(pridatKus(page, 'Kúpeľňa')).toBeFocused()
  // posledný kus: „−“ pri WC vypne vec, oznam s Vrátiť, focus na hlavičku dlaždice
  await ubratKus(page, 'WC').focus()
  await page.keyboard.press('Enter')
  await cakajNaUlozenie(page)
  await expect(hlavickaDlazdice(page, 'wc')).toHaveAttribute('aria-pressed', 'false')
  await expect(hlavickaDlazdice(page, 'wc')).toBeFocused()
  await expect(lista(page).vratit).toBeVisible()
  await expect(cipKusov(page, 'WC')).toHaveCount(0)
})

test('súbeh dvoch okien: jedno odoberie miestnosť, druhé má otvorenú vec → zrozumiteľná veta, stav servera, nič sa nestratí', async ({ page, context }, testInfo) => {
  iba1440()
  test.setTimeout(120_000)
  const id = await zalozZakazku03(nazovZakazky(ZAKLAD, testInfo))
  await pridajVeci(id, [{ dlazdica: 'wc' }])
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, KOD_03)
  await riadok(page, 'wc').tlacidlo.click()
  await editorVeci(page, 'wc')

  // druhé okno: odobrať WC (kus prejde pod „Inde“)
  const druhe = await context.newPage()
  await otvorDynamicky(druhe, 2, KOD_03)
  const pas = druhe.locator('[data-rz="pas-miestnosti"]')
  await pas.locator('[data-rz="upravit-miestnosti"]').click()
  await pas.locator('[data-miestnost="m6"] [data-rz="odobrat-miestnost"]').click()
  await cakajNaUlozenie(druhe)
  expect((await rozpocetZakazkyK7(id)).miestnosti.some((m) => m.kod === 'm6')).toBe(false)

  // prvé okno (starý stav) ťukne Kúpeľňu → konflikt: veta, stav servera (bez WC), kus ostal pod „Inde“
  await pridatKus(page, 'Kúpeľňa').click()
  await expect(page.locator('[data-rz="hlaska-ukladania"]')).toContainText('medzitým zmenil')
  await expect(page.locator('[data-rz="hlaska-ukladania"]')).toContainText('Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila.')
  await expect(riadok(page, 'wc').kratko).toHaveText('Inde')
  // znova nad stavom servera – uloží sa
  if (!(await editor(page).isVisible())) await riadok(page, 'wc').tlacidlo.click()
  await editorVeci(page, 'wc')
  await pridatKus(page, 'Kúpeľňa').click()
  await cakajNaUlozenie(page)
  expect(await kusyNaCipoch(page)).toEqual([['Kúpeľňa', 1], ['Inde', 1]])
  const r = await rozpocetZakazkyK7(id)
  expect(r.miestnosti.some((m) => m.kod === 'm6')).toBe(false)
  expect(r.moduly.find((m) => m.kod === KOD_03)?.konfig?.dlazdice.wc?.vyskyty[0]?.rozmiestnenie).toMatchObject({ miestnosti: { m5: '1' } })
  await druhe.close()
})

test('odoslaná verzia: 03 iba na čítanie (bez rýchlych štartov, prepínačov a „Kde a koľko“)', async ({ page }, testInfo) => {
  iba1440()
  const id = await zalozZakazku03(nazovZakazky(ZAKLAD, testInfo))
  await pridajVeci(id, [{ dlazdica: 'wc', kusy: '2' }])
  await odosliPoslednuVerziu(id)
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 2, KOD_03)
  expect(await hlavickaVeci(page, 'wc')).toBe('2 ks · spolu 283,14 €')
  await expect(page.locator('[data-rz="rychle-starty"]')).toHaveCount(0)
  await expect(page.locator('[data-rz="skladanie-dynamicke"] [aria-pressed]')).toHaveCount(0)
  await expect(page.locator('[data-rz="upravit-miestnosti"]')).toHaveCount(0)
  await expect(dlazdica(page, 'umyvadlo')).toHaveCount(0)
  await expect(page.locator('[data-rz="riadok-vyskytu"]')).not.toHaveAttribute('aria-expanded')
  await expect(page.locator('[data-rz="kus-pridat"]')).toHaveCount(0)
})

test('Rozvody podľa pripojení v rozpočte naživo: „3 ks × 145,00 €“ (MJ položky, nie „set“)', async ({ page }, testInfo) => {
  iba1440()
  const id = await zalozZakazku03(nazovZakazky(ZAKLAD, testInfo))
  await pridajVeci(id, [{ dlazdica: 'wc' }, { dlazdica: 'umyvadlo', kusy: '2', miestnosti: ['m5'] }])
  await nastavVolbyModulu(id, KOD_03, (konfig, { noveId }) => ({
    ...konfig,
    dlazdice: { ...konfig.dlazdice, rozvody: { zapnuta: true, vyskyty: [{ id: noveId(), parametre: { ako: 'pripojenia' }, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {} }] } },
  }))
  await otvorZakazku(page, id)
  await otvorDynamicky(page, 1, KOD_03)
  const r = await otvorRozpocet(page)
  await expect(r.locator('[data-rz="riadok-rozpoctu"]').filter({ hasText: 'Rozvod vody a odpadu k jednému pripojeniu' })).toContainText(obsahuje('3 ks × 145,00 €'))
  await zavriRozpocet(page)
  await riadok(page, 'rozvody').tlacidlo.click()
  await expect(riadokMontaze(page, 'pripojenia')).toContainText('Pripojenia')
  await expect(riadokMontaze(page, 'pripojenia')).toContainText('Rozvod vody a odpadu k jednému pripojeniu')
})
