/**
 * Kolo k24, balík B4 – ostatná Správa nad testovacou DB (docs/KOLO-K24.md R7, §4):
 * - b-A3 – sekcia, do ktorej posiela riadky dlaždica aktívnej definície, sa nezmaže (aj na serveri), veta ju menuje;
 * - b-A4 – zoznam sekcií povie, kto do nej posiela riadky (text pri Deaktivovať);
 * - b-A5 – Zvyklosti dostanú položky dlaždíc (rozbor, obrazovka, editor skriptu) a návrh z nich neurobia;
 * - b-B4 – konfigurátor číslom („09“, „9“, „09 Batérie / sanita …“), inak hláška, čo napísať;
 * - b-B5 – nová položka s budúcim „Platí od“: nákup po rabate a predaj, dovtedy bez ceny;
 * - b-C6 – surový CSV dodávateľa (aliasy „Kód tovaru“, „Názov tovaru“, „Zľava %“), chýbajúca hlavička vymenuje stĺpce;
 * - b-C7 – zdvojenie iba medzi platnými riadkami, „„abc“ nie je cena …“;
 * - b-C8 – uloženie údajov firmy povie rozpracované zákazky firmy (bez vzoru), ktorých sa zmena týka.
 */
import { and, eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { agentNavrh, katalogPolozka, konfiguratorDefinicia, nastavenieModulu, sablonaSekcie, verziaRozpoctu, zakazka } from '@/lib/db/schema'
import { definiciaSchema } from '@/lib/konfigurator/dynamicky/definicia'
import { nahladImportuCennika, pouziImportCennika, zalozSablonuSekcie, zmazSablonuSekcie, zoznamSablonSekcii } from '@/lib/sprava/akcie'
import { rozborZvyklosti } from '@/lib/agent/zvyklosti'
import { kontextRozboruDb, podkladyEditoraDb, ponukyNaRozborDb, prepocitajZvyklostiDb, stavZvyklostiDb } from '../agent/zvyklosti'
import { ulozUdajeFirmy, zoznamFiriem } from '../firmy'
import { VZOR_ZAKAZKA_ID, zalozZakazkuZoVzoruDb } from '../jadro/zakazky'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let ako: (rola: Rola) => void
let pouzivatelia: PouzivateliaTestu
const P = 'K24B4'

function formular(data: string, nazov = 'cennik.csv'): FormData {
  const f = new FormData()
  f.set('subor', new File([data], nazov))
  return f
}

const csv = (hlavicka: string[], riadky: (string | number)[][]) => [hlavicka, ...riadky].map((r) => r.join(';')).join('\r\n')

/** Aktívna definícia 01 (dokument) a jej úprava v DB – dlaždica s id `dlazdica` dostane sekciu `sekcia`. */
async function nastavSekciuDlazdice(dlazdica: string, sekcia: string | null): Promise<void> {
  const [n] = await db().select().from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, 'stavba-praca'))
  const [r] = await db().select().from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, n!.definiciaId!))
  const def = definiciaSchema.parse(r!.dokument)
  const kroky = def.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((d) => (d.id === dlazdica ? { ...d, sekcia } : d)) }))
  await db()
    .update(konfiguratorDefinicia)
    .set({ dokument: { ...def, kroky } as unknown as Record<string, unknown> })
    .where(eq(konfiguratorDefinicia.id, r!.id))
}

beforeAll(async () => {
  ;({ ako, pouzivatelia } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('b-A3, b-A4 – sekcia a aktívna definícia', () => {
  it('sekcia, do ktorej posiela riadky dlaždica, sa nezmaže a veta ju menuje; po zmene dlaždice sa zmaže', async () => {
    const nazov = `${P} Doprava a odvoz`
    ok(await zalozSablonuSekcie({ modulKod: 'stavba-praca', nazov }))
    await nastavSekciuDlazdice('kontajner', nazov)
    let sekcia = ok(await zoznamSablonSekcii('stavba-praca')).sablony.find((s) => s.nazov === nazov)!
    expect(sekcia.pocetPoloziek).toBe(0)
    expect(sekcia.pouzitie).toEqual([{ druh: 'dlazdica', nazov: 'Kontajner na odpad', krokId: expect.any(String), dlazdica: null }])
    expect(await zmazSablonuSekcie(sekcia.id, sekcia.verziaRiadku)).toEqual({
      ok: false,
      dovod: 'neplatne',
      sprava: `Sekciu „${nazov}“ nejde zmazať. Dlaždica „Kontajner na odpad“ posiela riadky do tejto sekcie – zmeňte jej sekciu v Dlaždiciach a voľbách.`,
    })
    expect(await db().select().from(sablonaSekcie).where(eq(sablonaSekcie.id, sekcia.id))).toHaveLength(1)

    // dlaždica znova bez vlastnej sekcie → nič do nej neposiela, zmazať sa dá
    await nastavSekciuDlazdice('kontajner', null)
    sekcia = ok(await zoznamSablonSekcii('stavba-praca')).sablony.find((s) => s.nazov === nazov)!
    expect(sekcia.pouzitie).toEqual([])
    expect(ok(await zmazSablonuSekcie(sekcia.id, sekcia.verziaRiadku)).sablony.some((s) => s.nazov === nazov)).toBe(false)
  })

  it('sekcia so sekciou kroku aj dlaždíc v zozname (Montáž doplnkov: Vešiak, Garniža); konfigurátor bez definície nič', async () => {
    const sablony = ok(await zoznamSablonSekcii()).sablony
    const doplnky = sablony.find((s) => s.modulKod === 'stavba-praca' && s.nazov === 'Montáž doplnkov')!
    expect(doplnky.pouzitie.map((p) => [p.druh, p.nazov])).toEqual(expect.arrayContaining([['dlazdica', 'Vešiak na uteráky'], ['dlazdica', 'Garniža']]))
    // krok Na záver posiela riadky do sekcie Ostatné práce (sekcia kroku)
    expect(sablony.find((s) => s.modulKod === 'stavba-praca' && s.nazov === 'Ostatné práce')!.pouzitie).toContainEqual(expect.objectContaining({ druh: 'krok', nazov: 'Na záver' }))
    // každá sekcia má pole `pouzitie` (aj konfigurátor bez dlaždíc – prázdne)
    for (const s of sablony) expect(Array.isArray(s.pouzitie)).toBe(true)
  })
})

describe('b-A5 – Zvyklosti a dlaždice', () => {
  it('rozbor, obrazovka aj editor skriptu dostanú položky cenníka dlaždíc aktívnych definícií', async () => {
    const [kontajner] = await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, 'stavba-praca'), eq(katalogPolozka.nazov, 'Prenájom a odvoz kontajnera na odpad')))
    const k = await kontextRozboruDb(db())
    expect(k.katalogyDlazdic?.['stavba-praca']).toContain(kontajner!.id)
    const stav = await stavZvyklostiDb(db())
    expect(stav.katalogyDlazdic?.['stavba-praca']).toContain(kontajner!.id)
    const podklady = await podkladyEditoraDb(db(), [])
    expect(podklady.konfiguratory.find((x) => x.kod === 'stavba-praca')?.katalogyDlazdic).toContain(kontajner!.id)
    // konfigurátor bez definície (žiadny dnes nie je bez nej – pole ostane aspoň prázdne)
    for (const x of podklady.konfiguratory) expect(Array.isArray(x.katalogyDlazdic)).toBe(true)
  })

  it('prepočet nad odoslanými kópiami VZOR-u nenavrhne skript, ktorého položky dávajú dlaždice', async () => {
    for (const i of [1, 2, 3]) {
      const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: `${P} V${i}` }, pouzivatelia.admin.id))
      await db().update(verziaRozpoctu).set({ stav: 'odoslana', uzamknutaKedy: new Date() }).where(eq(verziaRozpoctu.id, z.verziaId))
    }
    await db().transaction((tx) => prepocitajZvyklostiDb(tx))
    const k = await kontextRozboruDb(db())
    const navrhy = await db().select().from(agentNavrh).where(eq(agentNavrh.stav, 'caka'))
    // P6b: Kovovýroba, Okná a Stavba – práca dávajú dlaždice – bez nich by skript v novej zákazke nepridal nič
    const skripty = navrhy.filter((x) => x.druh === 'skript').map((x) => x.modulKod)
    const bezDlazdic = rozborZvyklosti(await ponukyNaRozborDb(db()), { ...k, katalogyDlazdic: {} }).filter((x) => x.druh === 'skript').map((x) => x.modul)
    expect(bezDlazdic).toEqual(expect.arrayContaining(['kovovyroba', 'okna', 'stavba-praca']))
    expect(skripty).not.toContain('kovovyroba')
    expect(skripty).not.toContain('okna')
    expect(skripty).not.toContain('stavba-praca')
    expect(skripty.length).toBeLessThan(bezDlazdic.length)
    for (const n of navrhy.filter((x) => x.druh === 'skript')) {
      const kroky = (n.obsah as { kroky: { druh: string; modul?: string; polozky?: { katalogPolozkaId: string }[] }[] }).kroky
      for (const krok of kroky.filter((x) => x.druh === 'polozky')) {
        const dlazdic = new Set(k.katalogyDlazdic?.[krok.modul ?? ''] ?? [])
        expect(krok.polozky!.filter((p) => dlazdic.has(p.katalogPolozkaId))).toEqual([])
        expect(krok.polozky!.length).toBeGreaterThanOrEqual(2)
      }
    }
  })
})

describe('import cenníka', () => {
  it('b-B4: konfigurátor číslom 01 – 18 aj bez nuly a „09 Názov“ (aj skrátený), inak hláška, čo napísať', async () => {
    const subor = csv(
      ['Názov', 'Konfigurátor', 'MJ', 'Nákup / MJ'],
      [
        [`${P} Bidet 1`, '09', 'ks', '100'],
        [`${P} Bidet 2`, '9', 'ks', '100'],
        [`${P} Bidet 3`, '09 Batérie / sanita / obklad / dlažba / radiátory', 'ks', '100'],
        [`${P} Bidet 4`, '09 Batérie / sanita …', 'ks', '100'],
        [`${P} Okno`, '7', 'ks', '100'],
        [`${P} Zlé 1`, '19', 'ks', '100'],
        [`${P} Zlé 2`, '09 Podlaha', 'ks', '100'],
        [`${P} Zlé 3`, 'Bazény', 'ks', '100'],
      ],
    )
    const n = ok(await nahladImportuCennika(formular(subor))).nahlad
    expect(n.nove.map((r) => [r.nazov, r.modulKod])).toEqual([
      [`${P} Bidet 1`, 'baterie-sanita-obklad-dlazba-radiatory'],
      [`${P} Bidet 2`, 'baterie-sanita-obklad-dlazba-radiatory'],
      [`${P} Bidet 3`, 'baterie-sanita-obklad-dlazba-radiatory'],
      [`${P} Bidet 4`, 'baterie-sanita-obklad-dlazba-radiatory'],
      [`${P} Okno`, 'okna'],
    ])
    expect(n.chybne.map((r) => r.dovod)).toEqual([
      'Konfigurátor „19“ nepoznám – napíšte číslo 01 – 18 alebo názov, napríklad „09“.',
      'Konfigurátor „09 Podlaha“ nepoznám – napíšte číslo 01 – 18 alebo názov, napríklad „09“.',
      'Konfigurátor „Bazény“ nepoznám – napíšte číslo 01 – 18 alebo názov, napríklad „09“.',
    ])
  })

  it('b-C6: surový CSV dodávateľa spozná „Kód tovaru“, „Názov tovaru“, „Merná jednotka“, „Zľava %“; bez hlavičky vymenuje stĺpce', async () => {
    const surovy = csv(
      ['Kód tovaru', 'Názov tovaru', 'Merná jednotka', 'Cenníková cena', 'Zľava %', 'Konfigurátor'],
      [[`${P}-K1`, `${P} Batéria bidetová`, 'ks', '100', '12', '09']],
    )
    const n = ok(await nahladImportuCennika(formular(surovy))).nahlad
    expect(n.stlpce).toEqual({ rozpoznane: ['Kód tovaru', 'Názov tovaru', 'Merná jednotka', 'Cenníková cena', 'Zľava %', 'Konfigurátor'], ignorovane: [] })
    expect(n.nove[0]).toMatchObject({ kod: `${P}-K1`, nazov: `${P} Batéria bidetová`, mj: 'ks', cena: { cennikovaCena: '100', rabat: '0.12' } })

    const bezNazvu = csv(['Kód', 'Popis tovaru', 'MJ', 'Cena bez DPH'], [['A1', 'Batéria', 'ks', '100']])
    expect(await nahladImportuCennika(formular(bezNazvu))).toEqual({
      ok: false,
      dovod: 'neplatne',
      sprava: 'V súbore chýba stĺpec „Názov“. Prvý riadok má stĺpce „Kód“, „Popis tovaru“, „MJ“, „Cena bez DPH“ – stĺpec s názvom položky premenujte na „Názov“ (formát je v nápovede importu).',
    })
    const siroky = csv(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'], [['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']])
    expect((await nahladImportuCennika(formular(siroky))) as { sprava: string }).toMatchObject({ sprava: expect.stringContaining('„A“, „B“, „C“, „D“, „E“, „F“, „G“, „H“ a 2 ďalšie – ') })
  })

  it('b-C7: chybný riadok nezhodí platný zdvojený; veta „„abc“ nie je cena – napíšte číslo“', async () => {
    const subor = csv(
      ['Názov', 'Konfigurátor', 'MJ', 'Nákup / MJ'],
      [
        [`${P} Zdvojená`, 'Okná', 'ks', '50'],
        [`${P} Zdvojená 2`, 'Okná', 'ks', '60'],
      ],
    )
    const prvy = ok(await nahladImportuCennika(formular(subor)))
    ok(await pouziImportCennika(formular(subor), prvy.nahlad.odtlacok))
    const zdvojeny = csv(
      ['Názov', 'Konfigurátor', 'MJ', 'Nákup / MJ', 'Predvolené množstvo'],
      [
        [`${P} Zdvojená`, 'Okná', 'ks', 'abc', ''],
        [`${P} Zdvojená`, 'Okná', 'ks', '70', ''],
        [`${P} Zdvojená 2`, 'Okná', 'ks', '61', ''],
        [`${P} Zdvojená 2`, 'Okná', 'ks', '62', ''],
        [`${P} Množstvo`, 'Okná', 'ks', '1', 'tri'],
      ],
    )
    const n = ok(await nahladImportuCennika(formular(zdvojeny))).nahlad
    expect(n.chybne).toEqual([
      { riadok: 2, nazov: `${P} Zdvojená`, dovod: 'Nákup / MJ: „abc“ nie je cena – napíšte číslo, napríklad 12,50.' },
      { riadok: 5, nazov: `${P} Zdvojená 2`, dovod: 'Tú istú položku cenníka mení aj riadok 4.' },
      { riadok: 6, nazov: `${P} Množstvo`, dovod: 'Predvolené množstvo: „tri“ nie je množstvo – napíšte číslo, napríklad 2.' },
    ])
    expect(n.zmenene.map((r) => [r.riadok, r.nazov])).toEqual([
      [3, `${P} Zdvojená`],
      [4, `${P} Zdvojená 2`],
    ])
  })

  it('b-B5: nová položka s budúcim „Platí od“ – nákup po rabate a predaj (dovtedy bez ceny); s dnešným dátumom nič', async () => {
    const subor = csv(
      ['Názov', 'Konfigurátor', 'MJ', 'Cenníková cena', 'Rabat %', 'Platí od'],
      [
        [`${P} Bidet závesný`, '09', 'ks', '245,90', '12', '1. 1. 2099'],
        [`${P} Bidet dnes`, '09', 'ks', '245,90', '12', ''],
      ],
    )
    const n = ok(await nahladImportuCennika(formular(subor))).nahlad
    const buduca = n.nove.find((r) => r.nazov === `${P} Bidet závesný`)!
    expect(buduca.buduca).toEqual({ platnostOd: '2099-01-01', nakupMj: '216.392', predajMj: '245.9' })
    expect(n.nove.find((r) => r.nazov === `${P} Bidet dnes`)!.buduca).toBeUndefined()
  })
})

describe('b-C8 – údaje firmy: koho sa týka', () => {
  it('zmena platiteľa DPH a údajov v PDF povie rozpracované zákazky firmy (bez vzoru); predpona čísla nie', async () => {
    const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: `${P} Firma R` }, pouzivatelia.admin.id))
    const [r] = await db().select({ firmaId: zakazka.firmaId }).from(zakazka).where(eq(zakazka.id, z.zakazkaId))
    const firma = ok(await zoznamFiriem()).firmy.find((f) => f.id === r!.firmaId)!
    const [vzor] = await db().select({ firmaId: zakazka.firmaId }).from(zakazka).where(eq(zakazka.id, VZOR_ZAKAZKA_ID))
    expect(vzor!.firmaId).toBe(firma.id)
    const udaje = { ...firma.udaje, vies: firma.vies, platitelDph: firma.platitelDph, predponaCisla: firma.predponaCisla }

    const dph = ok(await ulozUdajeFirmy(firma.id, { ...udaje, platitelDph: !firma.platitelDph }, firma.verziaRiadku))
    expect(dph.zakazky.map((x) => x.nazov)).toContain(`${P} Firma R`)
    expect(dph.zakazky.some((x) => x.id === VZOR_ZAKAZKA_ID)).toBe(false)
    const nazov = ok(await ulozUdajeFirmy(firma.id, { ...udaje, nazov: `${firma.udaje.nazov} X` }, dph.firma.verziaRiadku))
    expect(nazov.zakazky.map((x) => x.nazov)).toContain(`${P} Firma R`)
    // „Vrátiť“ = predošlé údaje – zmena platí znova pre tie isté zákazky
    const spat = ok(await ulozUdajeFirmy(firma.id, udaje, nazov.firma.verziaRiadku))
    expect(spat.firma).toMatchObject({ udaje: firma.udaje, platitelDph: firma.platitelDph })
    expect(spat.zakazky.map((x) => x.nazov)).toContain(`${P} Firma R`)
    // predpona čísla rozpracované ponuky nemení; bez zmeny tiež nič
    const predpona = ok(await ulozUdajeFirmy(firma.id, { ...udaje, predponaCisla: `${P}X`.slice(0, 6) }, spat.firma.verziaRiadku))
    expect(predpona.zakazky).toEqual([])
    expect(ok(await ulozUdajeFirmy(firma.id, { ...udaje, predponaCisla: predpona.firma.predponaCisla }, predpona.firma.verziaRiadku)).zakazky).toEqual([])
    // archivovaná zákazka nie je rozpracovaná
    await db().update(zakazka).set({ archivovanaKedy: new Date() }).where(like(zakazka.nazov, `${P} Firma%`))
    const posledna = ok(await zoznamFiriem()).firmy.find((f) => f.id === firma.id)!
    expect(ok(await ulozUdajeFirmy(firma.id, { ...udaje, predponaCisla: posledna.predponaCisla, platitelDph: !firma.platitelDph }, posledna.verziaRiadku)).zakazky.map((x) => x.nazov)).not.toContain(`${P} Firma R`)
  })
})
