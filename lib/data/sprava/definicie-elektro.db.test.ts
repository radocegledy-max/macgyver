/**
 * Správa – konfigurátor 04 Elektroinštalácia nad testovacou DB (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6, §10.1 bod 11):
 * načítanie s predajom z cenníka, zvyčajné počty s copy-on-write revízií, voľby cien a riadkov, odmietnutia servera
 * vetou, „Uložiť do Správy“ zo zákazky – číslo pravidla (m na kus, deliteľ) a cena položky s vlastnou prirážkou (nákup
 * ostane, zmení sa prirážka) aj „Uložiť do cenníka“ –, Správa → Cenník: vlastná prirážka položky (uloženie, zrušenie,
 * súbeh, odmietnutie, iba v konfigurátore s predajom z cenníka, nová nákupná cena a import ju zachovajú), hrebeň
 * prepnutý na prirážku konfigurátora (Kompletná 2 954,00 €) a zmena predvolenej prirážky konfigurátora.
 */
import ExcelJS from 'exceljs'
import { and, eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, katalogCena, katalogPolozka } from '@/lib/db/schema'
import type { Miestnost } from '@/lib/kalkulacia'
import { odhadVolieb, pridajZoStartu } from '@/lib/kalkulacia/konfigurator'
import { prirazkaZPredaja } from '@/lib/kalkulacia/konfigurator/ceny'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, Krok, Sucast } from '@/lib/kalkulacia/konfigurator/typy'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { operacieKonfiguratora, snimkaVolieb } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { dotknuteEntity } from '@/lib/operacie'
import { detailPolozkyCennika, exportCennika, nahladImportuCennika, novaCenaPolozky, pouziImportCennika, ulozDoCennika, upravNastavenieKonfiguratora, upravPolozkuCennika } from '@/lib/sprava/akcie'
import { nacitajDefiniciuSpravy, ulozDefiniciu, ulozVolbuDoSpravy } from '@/lib/sprava/akcie-definicie'
import { nastavBunkuZvycajnych, typyZvycajnych } from '@/lib/sprava/definicia/formular'
import { miestoDlazdice, nahradKrok } from '@/lib/sprava/definicia/upravy'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajDefinicie, sablonaMiestnostiDb } from '../jadro/definicie'
import { nacitajVerziu, type NacitanaVerzia } from '../jadro/riadky'
import { ulozDavkuDb } from '../jadro/ukladanie'
import { poslednaVerzia, VZOR_ZAKAZKA_ID, zalozZakazkuZoVzoruDb } from '../jadro/zakazky'
import { STLPCE_CENNIKA } from './import'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

const KOD = 'elektroinstalacia'
let pouzivatelia: PouzivateliaTestu
let ako: (rola: Rola) => void

const nacitaj = async (kod = KOD) => ok(await nacitajDefiniciuSpravy(kod)).data
const dl = (def: DefiniciaKonfiguratora, id: string): Dlazdica => miestoDlazdice(def, id)!.dlazdica
const sucast = (d: Dlazdica, id: string): Sucast => d.sucasti.find((s) => s.id === id)!
const krok = (def: DefiniciaKonfiguratora, id: string): Krok => def.kroky.find((k) => k.id === id)!
const idPolozky = async (nazov: string, kod = KOD) => (await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(and(eq(katalogPolozka.nazov, nazov), eq(katalogPolozka.modulKod, kod))))[0]!.id
const vlastna = async (id: string) => (await db().select({ v: katalogPolozka.vlastnaPrirazka }).from(katalogPolozka).where(eq(katalogPolozka.id, id)))[0]!.v
const pocetCien = async (id: string) => (await db().select({ id: katalogCena.id }).from(katalogCena).where(eq(katalogCena.katalogPolozkaId, id))).length
const nb = (t: string) => t.replace(/[  ]/g, ' ')

async function stavZakazky(zakazkaId: string): Promise<NacitanaVerzia> {
  const v = await poslednaVerzia(db(), zakazkaId)
  return (await nacitajVerziu(db(), v!.id)) as NacitanaVerzia
}

/** Zákazka zo vzoru s modulom 04 na aktívnej revízii (prázdne voľby – revízia sa pripne). */
async function zakazka04(nazov: string): Promise<{ zakazkaId: string; verziaId: string; definiciaId: string }> {
  const kto = pouzivatelia.admin.id
  const zakazkaId = (await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov }, kto))).zakazkaId
  const s = await stavZakazky(zakazkaId)
  const d = await nacitaj()
  const konfig: KonfigModulu = { definiciaId: d.definiciaId!, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
  const ops = operacieKonfiguratora(s.rozpocet, { [d.definiciaId!]: d.definicia! }, { modul: KOD, konfig }, () => crypto.randomUUID(), { ceny: {} })
  const v = await ulozDavkuDb(
    db(),
    { id: crypto.randomUUID(), verziaRozpoctuId: s.verzia.id, operacie: ops, ocakavaneVerzie: Object.fromEntries(dotknuteEntity(ops).map((k) => [k, s.verzieRiadkov[k] ?? null])), zdroj: 'rucne', spatZnova: null, navrhId: null },
    kto,
  )
  if (!v.ok) throw new Error(`Voľby 04 sa neuložili: ${v.dovod}`)
  return { zakazkaId, verziaId: s.verzia.id, definiciaId: d.definiciaId! }
}

/** 7 miestností šablóny po seede 04 (Chodba so značkou chodba) – nová zákazka. */
async function miestnostiSablony(): Promise<Miestnost[]> {
  const sablona = await sablonaMiestnostiDb(db())
  return ['Obývačka', 'Kuchyňa', 'Spálňa', 'Detská izba', 'Kúpeľňa', 'WC', 'Chodba'].map((n, i) => {
    const s = sablona.find((x) => x.nazov === n)!
    return { kod: `m${i + 1}`, nazov: n, poradie: i + 1, dlzka: s.dlzka, sirka: s.sirka, vyska: null, dvere: s.dvere, okna: s.okna, znacky: [...s.znacky] }
  })
}

/** Nová zákazka s rýchlym štartom aktívnej definície 04 – počet riadkov, suma, predaj / MJ a množstvo riadku podľa predmetu. */
async function novaZakazka(start: string, prirazka = '0.1') {
  const id04 = (await aktivneDefinicieDb(db(), [KOD]))[KOD] as string
  const def04 = (await nacitajDefinicie(db(), [id04]))[id04]!
  const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(def04))
  const miestnosti = await miestnostiSablony()
  const vypocet = (await stavZakazky(VZOR_ZAKAZKA_ID)).rozpocet.vypocetMiestnosti
  const prazdne: KonfigModulu = { definiciaId: id04, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny }
  const k = pridajZoStartu(def04, def04.rychleStarty.find((s) => s.id === start)!, prazdne, miestnosti, vypocet, () => crypto.randomUUID()).konfig
  const o = odhadVolieb({ definicia: def04, konfig: { ...k, ceny: snimkaVolieb(def04, k, null) }, miestnosti, vypocet, zdroje: {}, prirazka })
  expect(o.generovanie.chyby).toEqual([])
  const riadok = (predmet: string) => o.generovanie.riadky.find((r) => r.predmet === predmet)!
  return { pocet: o.pocetRiadkov, suma: o.predaj.zaokruhlene, predaj: (predmet: string) => o.modul.polozky[riadok(predmet).konfigKluc]!.predajMj, mnozstvo: (predmet: string) => riadok(predmet).mnozstvo, konfig: k }
}

beforeAll(async () => {
  ;({ pouzivatelia, ako } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('Dlaždice a voľby 04', () => {
  it('načítanie: predaj z cenníka – položka s vlastnou prirážkou má v editore svoj predaj (kryt zásuvky 1,2112 €)', async () => {
    const d = await nacitaj()
    expect(d).toMatchObject({ modulKod: KOD, revizia: 1, prirazka: '0.1' })
    expect([d.definicia!.predajZCennika, d.definicia!.zlucitRiadky, d.definicia!.prepisPodlaPolozky]).toEqual([true, true, true])
    const kryt = await idPolozky('Kryt zásuvky s clonkami')
    expect(d.polozky[kryt]).toMatchObject({ nakupMj: '0.8777', predajMj: '1.2112' })
    expect(d.polozky[await idPolozky('krabičky univerzálne')]).toMatchObject({ nakupMj: '0.3', predajMj: '0.33' })
    expect(d.ceny[kryt]?.predaj).toBe('1.2112')
    // 03 predaj z cenníka nemá – jeho položky sa nemenia
    const d03 = await nacitaj('zdravotechnika')
    expect(Object.values(d03.polozky).every((p) => p.predajMj === null || !p.predajMj.includes('1.2112'))).toBe(true)
  })

  it('zvyčajné počty: kuchyňa 7 → 9 zásuviek v revízii, ktorú používa zákazka → nová revízia, zákazka ostane na svojej', async () => {
    const z = await zakazka04('K15 B2 zvyčajné')
    const d = await nacitaj()
    const m = krok(d.definicia!, 'miestnosti')
    const nova = nahradKrok(d.definicia!, nastavBunkuZvycajnych(m, 'zasuvky', 'kuchyna', '9', typyZvycajnych(m)))
    const v = ok(await ulozDefiniciu(KOD, nova, d.verziaRiadku!))
    expect(v).toMatchObject({ revizia: 2, novaRevizia: true, zmeny: 1, varovania: [] })
    const po = await nacitaj()
    expect(dl(po.definicia!, 'zasuvky').zvycajne?.pravidla.find((p) => p.znacka === 'kuchyna')?.pocet).toBe('9')
    expect((await stavZakazky(z.zakazkaId)).rozpocet.moduly.find((x) => x.kod === KOD)?.konfig?.definiciaId).toBe(z.definiciaId)
    // nová zákazka vyplní kuchyni 9 zásuviek (Kompletná – zvyčajné počty)
    const n = await novaZakazka('kompletna')
    expect(n.konfig.dlazdice.zasuvky!.vyskyty[0]!.rozmiestnenie!.miestnosti.m2).toBe('9')
  })

  it('voľby cien a riadkov sa uložia aj samy osebe (predaj z cenníka vypnúť a zapnúť)', async () => {
    const d = await nacitaj()
    const bez = { ...d.definicia! }
    delete bez.predajZCennika
    expect(ok(await ulozDefiniciu(KOD, bez, d.verziaRiadku!))).toMatchObject({ zmeny: 1 })
    const po = await nacitaj()
    expect(po.definicia!.predajZCennika).toBeUndefined()
    // bez predaja z cenníka ukazuje editor predaj pri prirážke konfigurátora
    expect(po.polozky[await idPolozky('Kryt zásuvky s clonkami')]?.predajMj).toBe('0.96547')
    expect(ok(await ulozDefiniciu(KOD, { ...po.definicia!, predajZCennika: true }, po.verziaRiadku!))).toMatchObject({ zmeny: 1 })
    expect((await nacitaj()).definicia!.predajZCennika).toBe(true)
  })

  it('neplatná definícia = veta: zlučovanie bez prepisu podľa položky, typ miestnosti dvakrát', async () => {
    const d = await nacitaj()
    const bez = { ...d.definicia!, prepisPodlaPolozky: false }
    expect(await ulozDefiniciu(KOD, bez, d.verziaRiadku!)).toMatchObject({
      ok: false,
      dovod: 'neplatne',
      sprava: 'rovnaké položky v jednom riadku: Zlučovanie riadkov potrebuje, aby prepísaná cena platila pre položku v celom konfigurátore.',
    })
    const m = krok(d.definicia!, 'miestnosti')
    const dup = nahradKrok(d.definicia!, { ...m, dlazdice: m.dlazdice.map((x) => (x.id === 'svetla' ? { ...x, zvycajne: { pravidla: [...x.zvycajne!.pravidla, { znacka: 'wc', pocet: '0' }], inak: '1' } } : x)) })
    expect(await ulozDefiniciu(KOD, dup, d.verziaRiadku!)).toMatchObject({ ok: false, sprava: 'Miestnosti › Svetlá › zvyčajné počty: Typ miestnosti „wc“ je v zvyčajných počtoch dvakrát – jeden riadok odoberte.' })
  })
})

describe('Uložiť do Správy zo zákazky (04)', () => {
  it('číslo pravidla: kábel 5 m na kus a ističe 1 na každých 5 → nová revízia, zákazka ostane; zhoda = „Správa už má“; ráta sa inak = veta', async () => {
    const z = await zakazka04('K15 B2 pravidlo')
    const pred = await nacitaj()
    const spolocne = { modul: KOD, verziaId: z.verziaId } as const
    const v = ok(await ulozVolbuDoSpravy({ ...spolocne, druh: 'pravidlo', dlazdica: 'zasuvky', sucast: 'kabel', krat: '5', delitel: null }))
    expect(v).toMatchObject({ revizia: pred.revizia! + 1, sprava: 'Uložené do Správy – nové zákazky to budú rátať takto, táto zákazka ostáva, ako je.' })
    let def = (await nacitaj()).definicia!
    expect(sucast(dl(def, 'zasuvky'), 'kabel').mnozstvo).toEqual({ druh: 'hlavne', krat: '5' })
    expect((await stavZakazky(z.zakazkaId)).rozpocet.moduly.find((x) => x.kod === KOD)?.konfig?.definiciaId).toBe(z.definiciaId)
    // tá istá hodnota – nič sa nezmenilo
    expect(ok(await ulozVolbuDoSpravy({ ...spolocne, druh: 'pravidlo', dlazdica: 'zasuvky', sucast: 'kabel', krat: '5', delitel: null })).sprava).toBe('Správa už má tieto hodnoty – nič sa nezmenilo.')
    // deliteľ ističov – nepoužitá revízia sa zmení na mieste
    expect(ok(await ulozVolbuDoSpravy({ ...spolocne, druh: 'pravidlo', dlazdica: 'rozvadzac', sucast: 'b16', krat: null, delitel: '5' })).revizia).toBe(v.revizia)
    def = (await nacitaj()).definicia!
    expect(sucast(dl(def, 'rozvadzac'), 'b16').mnozstvo).toMatchObject({ druh: 'kusyDlazdic', znacka: 'zasuvka', delitel: '5' })
    // odmietnutia: číslo k inému pravidlu, neznámy riadok, Rozpočtár
    expect(await ulozVolbuDoSpravy({ ...spolocne, druh: 'pravidlo', dlazdica: 'zasuvky', sucast: 'kabel', krat: null, delitel: '5' })).toMatchObject({
      ok: false,
      dovod: 'neplatne',
      sprava: 'Riadok „Kábel k zásuvke“ sa v Správe ráta inak – číslo upravte v Správe › Konfigurátory.',
    })
    expect(await ulozVolbuDoSpravy({ ...spolocne, druh: 'pravidlo', dlazdica: 'zasuvky', sucast: 'neznama', krat: '2', delitel: null })).toMatchObject({ ok: false, sprava: 'Tento riadok už v Správe nie je – upravte ho v Správe › Konfigurátory.' })
    ako('rozpoctar')
    expect(await ulozVolbuDoSpravy({ ...spolocne, druh: 'pravidlo', dlazdica: 'zasuvky', sucast: 'kabel', krat: '6', delitel: null })).toMatchObject({ ok: false, dovod: 'pristup' })
    ako('admin')
    // nová zákazka ráta 5 m na kus a ⌈zásuvky ÷ 5⌉ ističov (kuchyňa 9 z predošlého testu: 27 zásuviek)
    const n = await novaZakazka('kompletna')
    expect(n.mnozstvo('CYKY 3Cx2,5')).toBe('135')
    expect(n.mnozstvo('B16')).toBe('6')
  })

  it('cena položky s vlastnou prirážkou: nákup ostane, prirážka sa zmení; rovnaký predaj nič nemení; strata = veta; bez vlastnej nová cena', async () => {
    const z = await zakazka04('K15 B2 cena')
    const kryt = await idPolozky('Kryt zásuvky s clonkami')
    const krabicky = await idPolozky('krabičky univerzálne')
    const spolocne = { modul: KOD, verziaId: z.verziaId } as const
    const cenyPred = await pocetCien(kryt)
    const v = ok(await ulozVolbuDoSpravy({ ...spolocne, druh: 'cena', kluc: `k-${kryt}`, predajMj: '1.3', nakupMj: null }))
    expect(nb(v.sprava)).toBe('Uložené do Správy – nákup ostáva 0,8777 €, vlastná prirážka položky je teraz 48,11 %; ďalšie zákazky dostanú predaj 1,30 €.')
    expect(v).toMatchObject({ katalogPolozkaId: kryt, cenaId: null })
    expect(await pocetCien(kryt)).toBe(cenyPred)
    expect(Number(await vlastna(kryt))).toBe(Number(prirazkaZPredaja('1.3', '0.8777')))
    expect((await cenyKatalogovDb(db(), [kryt])).ceny[kryt]?.predaj).toBe('1.3')
    // audit ako ostatné polia položky
    const [a] = await db().select().from(auditLog).where(and(eq(auditLog.entitaId, kryt), eq(auditLog.pole, 'vlastnaPrirazka'), eq(auditLog.operacia, 'cennik.zZakazky')))
    expect(a).toMatchObject({ staraHodnota: 0.38, zdroj: 'rucne' })
    // ten istý predaj = prirážka sa nemení
    expect(nb(ok(await ulozVolbuDoSpravy({ ...spolocne, druh: 'cena', kluc: `k-${kryt}`, predajMj: '1.3', nakupMj: null })).sprava)).toMatch(/^Správa už má túto cenu – nákup 0,8777 €, vlastná prirážka položky ostáva 48,11 %\.$/)
    // strata
    const strata = await ulozVolbuDoSpravy({ ...spolocne, druh: 'cena', kluc: `k-${kryt}`, predajMj: '0.5', nakupMj: null })
    expect(strata).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(!strata.ok && nb(strata.sprava)).toBe('Predaj 0,50 € je nižší ako nákup 0,8777 € – položka s vlastnou prirážkou by predávala so stratou. Cenu zmeňte v Správe › Cenník.')
    // nový nákup zo zákazky: nový záznam ceny, prirážka podľa nového nákupu
    const s = ok(await ulozVolbuDoSpravy({ ...spolocne, druh: 'cena', kluc: `k-${kryt}`, predajMj: '1.38', nakupMj: '1' }))
    expect(s.cenaId).not.toBeNull()
    expect(await vlastna(kryt)).toBe('0.3800000000')
    // položka bez vlastnej prirážky: nová cena ako doteraz (nákup z predaja pri prirážke konfigurátora)
    const k = ok(await ulozVolbuDoSpravy({ ...spolocne, druh: 'cena', kluc: `k-${krabicky}`, predajMj: '0.44', nakupMj: null }))
    expect(k.sprava).toBe('Uložené do Správy – ponúkne sa v ďalších zákazkách.')
    expect(await vlastna(krabicky)).toBeNull()
    const [posledna] = await db().select({ nakup: katalogCena.nakupMj }).from(katalogCena).where(eq(katalogCena.id, k.cenaId!))
    expect(posledna?.nakup).toBe('0.4000')
    ok(await novaCenaPolozky(krabicky, { nakupMj: '0.3' }))
  })

  it('Uložiť do cenníka (pôvodná položka staršej zákazky) pri položke s vlastnou prirážkou: rovnaký predaj nič nemení, iný zmení prirážku', async () => {
    const kryt = await idPolozky('Kryt zásuvky s clonkami')
    // cenník ako po seede (predošlý test zmenil nákup aj prirážku)
    ok(await novaCenaPolozky(kryt, { nakupMj: '0.8777' }))
    ok(await upravPolozkuCennika(kryt, { vlastnaPrirazka: '38' }))
    const kto = pouzivatelia.admin.id
    const zakazkaId = (await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'K15 B2 cenník' }, kto))).zakazkaId
    const s = await stavZakazky(zakazkaId)
    const m = s.rozpocet.moduly.find((x) => x.kod === KOD)!
    const p = m.polozky.find((x) => x.katalogPolozkaId === kryt || x.predmet.startsWith('Kryt zásuvky s clonkami'))
    expect(p).toBeDefined()
    const cenyPred = await pocetCien(kryt)
    const prvy = ok(await ulozDoCennika({ verziaId: s.verzia.id, modulKod: KOD, polozkaId: p!.id, ciel: { druh: 'existujuca', katalogPolozkaId: kryt } }))
    expect(await vlastna(kryt)).toBe('0.3800000000')
    // dialóg „Aktualizovať cenník touto cenou“ ukáže vetu servera: prirážka položky ostala
    expect(prvy.sprava).toMatch(/vlastná prirážka položky ostáva 38\s%/)
    expect(await pocetCien(kryt)).toBe(cenyPred + (p!.nakupMj === '0.8777' ? 0 : 1))
    // položka zákazky s iným predajom (pevná cena 1,50 €)
    const ops = [{ typ: 'polozka.uprav' as const, modul: KOD, id: p!.id, zmeny: { rezim: 'fixed' as const, pevnaCena: '1.5' } }]
    const s2 = await stavZakazky(zakazkaId)
    const u = await ulozDavkuDb(db(), { id: crypto.randomUUID(), verziaRozpoctuId: s2.verzia.id, operacie: ops, ocakavaneVerzie: { [`polozka:${p!.id}`]: s2.verzieRiadkov[`polozka:${p!.id}`] ?? null }, zdroj: 'rucne', spatZnova: null, navrhId: null }, kto)
    expect(u.ok).toBe(true)
    const druhy = ok(await ulozDoCennika({ verziaId: s2.verzia.id, modulKod: KOD, polozkaId: p!.id, ciel: { druh: 'existujuca', katalogPolozkaId: kryt } }))
    expect(Number(await vlastna(kryt))).toBe(Number(prirazkaZPredaja('1.5', p!.nakupMj!)))
    // nákup ostal, zmenila sa prirážka – veta to povie číslami
    expect(druhy.sprava).toMatch(/vlastná prirážka položky je teraz [\d,]+\s%; ďalšie zákazky dostanú predaj 1,50\s€/)
    expect(await pocetCien(kryt)).toBe(cenyPred + (p!.nakupMj === '0.8777' ? 0 : 1))
    ok(await upravPolozkuCennika(kryt, { vlastnaPrirazka: '38' }))
  })
})

describe('Správa → Cenník: vlastná prirážka položky (iba konfigurátor s predajom z cenníka)', () => {
  it('detail: „vlastná prirážka 38 %“ a predaj 1,2112 € iba v 04; položka 03 pole nemá; zoznam a export ukazujú skutočný predaj', async () => {
    const kryt = await idPolozky('Kryt zásuvky s clonkami')
    const p = ok(await detailPolozkyCennika(kryt)).polozka
    expect(p).toMatchObject({ vlastnaPrirazka: '0.38', prirazka: '0.1', nakupMj: '0.8777', predajMj: '1.2112' })
    const krabicky = ok(await detailPolozkyCennika(await idPolozky('krabičky univerzálne'))).polozka
    expect(krabicky).toMatchObject({ vlastnaPrirazka: null, predajMj: '0.33' })
    const p03 = ok(await detailPolozkyCennika(await idPolozky('Ventil rohový', 'zdravotechnika'))).polozka
    expect('vlastnaPrirazka' in p03).toBe(false)
    // export: stĺpec Predaj / MJ = skutočný predaj (nový stĺpec nepribudol)
    const e = ok(await exportCennika('xlsx', { modul: KOD }))
    const zosit = new ExcelJS.Workbook()
    await zosit.xlsx.load(Buffer.from(e.subor.base64, 'base64') as unknown as ArrayBuffer)
    const h = zosit.worksheets[0]!
    const stlpecNazvu = STLPCE_CENNIKA.findIndex((s) => s.hlavicka === 'Názov') + 1
    let riadok: unknown[] = []
    h.eachRow((r) => {
      if (r.getCell(stlpecNazvu).value === 'Kryt zásuvky s clonkami') riadok = (r.values as unknown[]).slice(1)
    })
    expect(riadok.slice(STLPCE_CENNIKA.length)).toEqual([1.2112, 10, expect.any(Number)])
  })

  it('uloženie, súbeh, odmietnutia, zrušenie; nová nákupná cena prirážku zachová', async () => {
    const kryt = await idPolozky('Kryt zásuvky s clonkami')
    const p = ok(await detailPolozkyCennika(kryt)).polozka
    const v = ok(await upravPolozkuCennika(kryt, { vlastnaPrirazka: '40' }, p.verziaRiadku))
    expect(v.polozka).toMatchObject({ vlastnaPrirazka: '0.4', predajMj: '1.2288' })
    // súbeh: stará verzia riadku
    expect(await upravPolozkuCennika(kryt, { vlastnaPrirazka: '41' }, p.verziaRiadku)).toMatchObject({ ok: false, dovod: 'konflikt', konflikt: 'subezna' })
    // záporná a nezmyselná prirážka
    for (const x of ['-5', '2000', 'veľa']) {
      expect(await upravPolozkuCennika(kryt, { vlastnaPrirazka: x })).toMatchObject({ ok: false, dovod: 'neplatne', sprava: 'Vlastná prirážka musí byť od 0 do 1 000 %, napríklad „38“.' })
    }
    // položka konfigurátora bez predaja z cenníka
    expect(await upravPolozkuCennika(await idPolozky('Ventil rohový', 'zdravotechnika'), { vlastnaPrirazka: '30' })).toMatchObject({
      ok: false,
      dovod: 'neplatne',
      pole: 'vlastnaPrirazka',
      sprava: 'Vlastnú prirážku berie iba konfigurátor, ktorý predáva podľa cenníka – tento ju nepoužije.',
    })
    // nová nákupná cena: predaj s vlastnou prirážkou 40 %
    const n = ok(await novaCenaPolozky(kryt, { nakupMj: '1' }))
    expect(n.polozka).toMatchObject({ vlastnaPrirazka: '0.4', nakupMj: '1', predajMj: '1.4' })
    // zrušenie – podľa konfigurátora
    expect(ok(await upravPolozkuCennika(kryt, { vlastnaPrirazka: '' })).polozka).toMatchObject({ vlastnaPrirazka: null, predajMj: '1.1' })
    expect(ok(await upravPolozkuCennika(kryt, { vlastnaPrirazka: '38' })).polozka.vlastnaPrirazka).toBe('0.38')
    // Rozpočtár nemení
    ako('rozpoctar')
    expect(await upravPolozkuCennika(kryt, { vlastnaPrirazka: '50' })).toMatchObject({ ok: false, dovod: 'pristup' })
  })

  it('import existujúcej položky vlastnú prirážku zachová (stĺpec nepozná) – nová cena z importu ju použije', async () => {
    const kryt = await idPolozky('Kryt zásuvky s clonkami')
    const e = ok(await exportCennika('xlsx', { modul: KOD }))
    const zosit = new ExcelJS.Workbook()
    await zosit.xlsx.load(Buffer.from(e.subor.base64, 'base64') as unknown as ArrayBuffer)
    const h = zosit.worksheets[0]!
    const stlpec = (hlavicka: string) => STLPCE_CENNIKA.findIndex((s) => s.hlavicka === hlavicka) + 1
    h.eachRow((r) => {
      if (r.getCell(stlpec('Názov')).value === 'Kryt zásuvky s clonkami') r.getCell(stlpec('Nákup / MJ')).value = 0.9
    })
    const subor = new Uint8Array(await zosit.xlsx.writeBuffer())
    const f = () => {
      const x = new FormData()
      x.set('subor', new File([Buffer.from(subor)], 'cennik-04.xlsx'))
      return x
    }
    const nahlad = ok(await nahladImportuCennika(f())).nahlad
    expect(nahlad.zmenene.map((r) => r.nazov)).toEqual(['Kryt zásuvky s clonkami'])
    ok(await pouziImportCennika(f(), nahlad.odtlacok))
    expect(await vlastna(kryt)).toBe('0.3800000000')
    expect(ok(await detailPolozkyCennika(kryt)).polozka).toMatchObject({ nakupMj: '0.9', predajMj: '1.242' })
  })

  it('hrebeň prepnutý na prirážku konfigurátora: predaj 15,40 € a nová zákazka ráta Kompletnú 2 954,00 €', async () => {
    // pôvodné ceny a definícia (predošlé testy menili kryt, krabičky, zvyčajné počty, kábel a ističe)
    const kryt = await idPolozky('Kryt zásuvky s clonkami')
    ok(await novaCenaPolozky(kryt, { nakupMj: '0.8777' }))
    ok(await novaCenaPolozky(await idPolozky('krabičky univerzálne'), { nakupMj: '0.3' }))
    const d = await nacitaj()
    const m = krok(d.definicia!, 'miestnosti')
    let def = nahradKrok(d.definicia!, nastavBunkuZvycajnych(m, 'zasuvky', 'kuchyna', '7', typyZvycajnych(m)))
    def = { ...def, kroky: def.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((x) => (x.id === 'zasuvky' ? { ...x, sucasti: x.sucasti.map((s) => (s.id === 'kabel' ? { ...s, mnozstvo: { druh: 'hlavne' as const, krat: '4' } } : s)) } : x.id === 'rozvadzac' ? { ...x, sucasti: x.sucasti.map((s) => (s.id === 'b16' && s.mnozstvo.druh === 'kusyDlazdic' ? { ...s, mnozstvo: { ...s.mnozstvo, delitel: '4' } } : s)) } : x)) })) }
    ok(await ulozDefiniciu(KOD, def, d.verziaRiadku!))
    expect(await novaZakazka('kompletna')).toMatchObject({ pocet: 34, suma: '2969.40' })
    const hreben = await idPolozky('hrebeň prepojovací 1F')
    expect(ok(await detailPolozkyCennika(hreben)).polozka).toMatchObject({ vlastnaPrirazka: '1.2', predajMj: '30.8' })
    expect(ok(await upravPolozkuCennika(hreben, { vlastnaPrirazka: '' })).polozka).toMatchObject({ vlastnaPrirazka: null, predajMj: '15.4' })
    const n = await novaZakazka('kompletna')
    expect(n).toMatchObject({ pocet: 34, suma: '2954.00' })
    expect(n.predaj('hrebeň prepojovací 1F')).toBe('15.4')
  })

  it('zmena predvolenej prirážky konfigurátora (10 → 15 %): položky bez vlastnej prirážky sa v novej zákazke prepočítajú, s vlastnou nie', async () => {
    ok(await upravNastavenieKonfiguratora(KOD, { predvolenaPrirazka: '15' }))
    const kryt = await idPolozky('Kryt zásuvky s clonkami')
    expect(ok(await detailPolozkyCennika(kryt)).polozka).toMatchObject({ prirazka: '0.15', vlastnaPrirazka: '0.38', predajMj: '1.2112' })
    expect(ok(await detailPolozkyCennika(await idPolozky('krabičky univerzálne'))).polozka).toMatchObject({ prirazka: '0.15', predajMj: '0.345' })
    const n = await novaZakazka('kompletna', '0.15')
    expect(n.predaj('Kryt zásuvky s clonkami')?.slice(0, 6)).toBe('1.2111')
    expect(n.predaj('krabičky univerzálne')).toBe('0.345')
    expect(n.predaj('hrebeň prepojovací 1F')).toBe('16.1')
    ok(await upravNastavenieKonfiguratora(KOD, { predvolenaPrirazka: '10' }))
  })
})
