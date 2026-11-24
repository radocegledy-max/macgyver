/**
 * Kompletné nastavenia (KONCEPT-2 §7.2) nad testovacou databázou: nastavenia konfigurátora (popis na dlaždici,
 * minimálna prirážka, predvolené poznámky, termín a splátky), stránka konfigurátora, Ceny a prirážky (spoločné
 * pravidlá, rabaty dodávateľov, upozornenie na starú cenu), minimum konfigurátora v enginu, rabat dodávateľa pri
 * importe a migrácia 0008 nad existujúcimi dátami – vrátane oprávnení (Admin / Rozpočtár / Čitateľ).
 */
import { readFileSync } from 'node:fs'
import { and, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { hranicaStarejCeny } from '@/lib/cennik'
import { db, zatvorDb } from '@/lib/db/klient'
import { PRIECINOK_MIGRACII } from '@/lib/db/migracie'
import { auditLog, dodavatel, katalogPolozka, nastavenia, nastavenieModulu } from '@/lib/db/schema'
import { minimumModulu, vypocitajZakazku } from '@/lib/kalkulacia'
import {
  cennikModulu,
  cenyAPrirazky,
  detailKonfiguratora,
  hladajVCenniku,
  nahladImportuCennika,
  nastaveniaKonfiguratorov,
  novaCenaPolozky,
  pouziImportCennika,
  ulozPravidlaCien,
  upravDodavatela,
  upravNastavenieKonfiguratora,
  zalozDodavatela,
  zobrazenieKonfiguratorov,
  zoznamCennika,
  zoznamDodavatelov,
} from '@/lib/sprava/akcie'
import { minimalnaPrirazkaDb } from '../jadro/nastavenia'
import { nacitajVerziu } from '../jadro/riadky'
import { zalozZakazkuZoVzoruDb } from '../jadro/zakazky'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let pouzivatelia: PouzivateliaTestu
let ako: (rola: Rola) => void
const ZAPIS = { ok: false, dovod: 'pristup', sprava: expect.stringContaining('iba administrátor') }
const PRISTUP = { ok: false, dovod: 'pristup', sprava: expect.any(String) }

const verziaNastaveni = async () => (await db().select({ v: nastavenia.verziaRiadku }).from(nastavenia).where(eq(nastavenia.id, 1)))[0]!.v
const auditPoli = (entita: string, id: string) =>
  db()
    .select({ pole: auditLog.pole, operacia: auditLog.operacia, stara: auditLog.staraHodnota, nova: auditLog.novaHodnota })
    .from(auditLog)
    .where(and(eq(auditLog.entita, entita), eq(auditLog.entitaId, id)))
    .orderBy(auditLog.id)

beforeAll(async () => {
  ;({ pouzivatelia, ako } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('nastavenia konfigurátora', () => {
  it('popis na dlaždici, minimálna prirážka, predvolené poznámky, termín a splátky: uloženie, AuditLog po poliach, súbežná úprava', async () => {
    const pred = ok(await nastaveniaKonfiguratorov()).moduly.find((m) => m.kod === 'podlaha')!
    expect(pred).toMatchObject({ popis: '', minimalnaPrirazka: null, efektivnaMinimalnaPrirazka: null, predvolenyTermin: { text: 'cca. 5 týždňov' } })
    const u = ok(
      await upravNastavenieKonfiguratora(
        'podlaha',
        {
          popis: '  Laminát, vinyl   a lišty  ',
          minimalnaPrirazka: '15',
          predvolenePoznamky: ['Podklad musí byť suchý.', '  ', 'Lišty sú v cene.\r\n'],
          predvolenyTermin: { text: ' do 2 týždňov ' },
          predvolenePlatby: [
            { podiel: '30', udalost: 'záloha' },
            { podiel: '70', udalost: 'po pokládke' },
          ],
        },
        pred.verziaRiadku ?? undefined,
      ),
    ).moduly.find((m) => m.kod === 'podlaha')!
    expect(u).toMatchObject({
      popis: 'Laminát, vinyl a lišty',
      minimalnaPrirazka: '0.15',
      efektivnaMinimalnaPrirazka: '0.15',
      predvolenePoznamky: ['Podklad musí byť suchý.', 'Lišty sú v cene.'],
      predvolenyTermin: { rezim: 'dohoda', od: null, do: null, text: 'do 2 týždňov' },
      predvolenePlatby: [
        { podiel: '0.3', udalost: 'záloha' },
        { podiel: '0.7', udalost: 'po pokládke' },
      ],
    })
    expect((await auditPoli('nastavenie_modulu', 'podlaha')).filter((a) => a.operacia === 'konfigurator.uprav').map((a) => a.pole)).toEqual([
      'minimalnaPrirazka',
      'popis',
      'predvolenePoznamky',
      'predvolenyTermin',
      'predvolenePlatby',
    ])
    // rovnaké hodnoty = bez zápisu; stará verzia = konflikt
    expect(ok(await upravNastavenieKonfiguratora('podlaha', { minimalnaPrirazka: '15,0', popis: 'Laminát, vinyl a lišty' })).moduly.find((m) => m.kod === 'podlaha')?.verziaRiadku).toBe(u.verziaRiadku)
    expect(await upravNastavenieKonfiguratora('podlaha', { popis: 'x' }, pred.verziaRiadku ?? undefined)).toMatchObject({ ok: false, dovod: 'konflikt' })

    // validácia so slovenskou hláškou
    expect(await upravNastavenieKonfiguratora('podlaha', { popis: 'x'.repeat(161) })).toMatchObject({ ok: false, dovod: 'neplatne', sprava: 'Popis smie mať najviac 160 znakov.' })
    expect(await upravNastavenieKonfiguratora('podlaha', { predvolenePlatby: [{ podiel: '50', udalost: 'a' }, { podiel: '40', udalost: 'b' }] })).toMatchObject({
      ok: false,
      sprava: 'Súčet splátok je 90 %, musí byť 100 % (alebo bez splátok).',
    })
    expect(await upravNastavenieKonfiguratora('podlaha', { predvolenePlatby: [{ podiel: '0', udalost: 'a' }] })).toMatchObject({ ok: false, sprava: expect.stringContaining('od 0 do 100 %') })
    expect(await upravNastavenieKonfiguratora('podlaha', { minimalnaPrirazka: 'veľa' })).toMatchObject({ ok: false, sprava: expect.stringContaining('Minimálna prirážka') })

    // prázdne = spoločná; bez splátok je platné
    const v = ok(await upravNastavenieKonfiguratora('podlaha', { minimalnaPrirazka: '', predvolenePlatby: [], popis: '' })).moduly.find((m) => m.kod === 'podlaha')!
    expect(v).toMatchObject({ minimalnaPrirazka: null, predvolenePlatby: [], popis: '' })
    // pôvodný stav (texty z naplnenia)
    await db()
      .update(nastavenieModulu)
      .set({ predvolenePoznamky: pred.predvolenePoznamky, predvolenyTermin: pred.predvolenyTermin, predvolenePlatby: pred.predvolenePlatby })
      .where(eq(nastavenieModulu.modulKod, 'podlaha'))
  })

  it('stránka konfigurátora: nastavenie, spoločné prirážky, súhrn cenníka, susedia v poradí 1 – 18; neznámy kód', async () => {
    const d = ok(await detailKonfiguratora('stavba-praca')).detail
    expect(d.nastavenie).toMatchObject({ kod: 'stavba-praca', cislo: 1, nazov: 'Stavba – práca' })
    expect(d.spolocne).toEqual({ predvolenaPrirazka: '0.2', minimalnaPrirazka: null })
    expect(d.predchadzajuci).toBeNull()
    expect(d.dalsi).toEqual({ kod: 'stavba-material', nazov: 'Stavba – materiál', cislo: 2 })
    const cennik = ok(await zoznamCennika({ modul: 'stavba-praca', naStranu: 500 }))
    expect(d.cennik).toEqual({ pocetPoloziek: cennik.spolu, bezCeny: cennik.polozky.filter((p) => p.rezim === 'bezCeny').length })
    expect(ok(await detailKonfiguratora('rezijne-naklady')).detail).toMatchObject({ predchadzajuci: { kod: 'klimatizacie', cislo: 17 }, dalsi: null })
    expect(await detailKonfiguratora('nic')).toMatchObject({ ok: false, dovod: 'neexistuje' })
  })

  it('popis na dlaždici vidí každý prihlásený; nastavenia číta a mení iba Admin', async () => {
    ok(await upravNastavenieKonfiguratora('okna', { popis: 'Plastové a drevené okná, parapety' }))
    ako('citatel')
    expect(ok(await zobrazenieKonfiguratorov()).konfiguratory.find((k) => k.kod === 'okna')?.popis).toBe('Plastové a drevené okná, parapety')
    expect(await detailKonfiguratora('okna')).toEqual(PRISTUP)
    expect(await upravNastavenieKonfiguratora('okna', { popis: 'x' })).toEqual(ZAPIS)
    ako('rozpoctar')
    expect(await detailKonfiguratora('okna')).toEqual(PRISTUP)
    expect(await upravNastavenieKonfiguratora('okna', { minimalnaPrirazka: '10' })).toEqual(ZAPIS)
    expect(await upravNastavenieKonfiguratora('okna', { predvolenePoznamky: [] })).toEqual(ZAPIS)
    ako('admin')
    ok(await upravNastavenieKonfiguratora('okna', { popis: '' }))
  })
})

describe('minimálna prirážka konfigurátora v enginu', () => {
  it('konfigurátor bez vlastného minima má spoločné; vlastné mení upozornenie „pod minimom“ iba v ňom', async () => {
    expect(await minimalnaPrirazkaDb(db())).toBeNull()
    const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Minimum' }, pouzivatelia.rozpoctar.id))
    const r = (await nacitajVerziu(db(), z.verziaId))!.rozpocet
    const kody = (m: Awaited<ReturnType<typeof minimalnaPrirazkaDb>>, kod: string) =>
      vypocitajZakazku(r, { minimalnaPrirazka: m }).moduly[kod]!.upozornenia.map((u) => u.kod)

    ok(await ulozPravidlaCien({ minimalnaPrirazka: '15' }, await verziaNastaveni()))
    // spoločné minimum 15 %: Stavba – materiál (prirážka 10 %) je pod minimom
    expect(await minimalnaPrirazkaDb(db())).toBe('0.15')
    expect(kody(await minimalnaPrirazkaDb(db()), 'stavba-material')).toContain('prirazkaModuluPodMinimom')

    ok(await upravNastavenieKonfiguratora('stavba-material', { minimalnaPrirazka: '8' }))
    ok(await upravNastavenieKonfiguratora('stavba-praca', { minimalnaPrirazka: '25' }))
    const m = await minimalnaPrirazkaDb(db())
    expect(m).toEqual({ spolocna: '0.15', moduly: { 'stavba-material': '0.08', 'stavba-praca': '0.25' } })
    expect(minimumModulu(m, 'okna')).toBe('0.15')
    expect(kody(m, 'stavba-material')).not.toContain('prirazkaModuluPodMinimom')
    expect(kody(m, 'stavba-praca')).toContain('prirazkaModuluPodMinimom')

    ok(await upravNastavenieKonfiguratora('stavba-material', { minimalnaPrirazka: '' }))
    ok(await upravNastavenieKonfiguratora('stavba-praca', { minimalnaPrirazka: '' }))
    ok(await ulozPravidlaCien({ minimalnaPrirazka: '' }, await verziaNastaveni()))
    expect(await minimalnaPrirazkaDb(db())).toBeNull()
  })
})

describe('Ceny a prirážky', () => {
  it('prehľad: pravidlá, 18 konfigurátorov v poradí čísel, aktívni dodávatelia s rabatom, dátumy cien', async () => {
    const c = ok(await cenyAPrirazky())
    expect(c.pravidla).toMatchObject({ sadzbaDph: '0.23', predvolenaPrirazka: '0.2', minimalnaPrirazka: null, staraCenaMesiacov: null })
    expect(c.konfiguratory.map((k) => k.cislo)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1))
    expect(c.dodavatelia.every((d) => d.aktivny && 'predvolenyRabat' in d)).toBe(true)
    const vsetky = ok(await zoznamCennika({ naStranu: 500 }))
    expect(c.datumyCien.length + c.bezCeny).toBe(vsetky.spolu)
    expect(c.dnes).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('uloženie pravidiel: iba zmenené polia, AuditLog nastavenia.ceny, verzia riadku, validácia, Nastavenia vidia to isté', async () => {
    const v = await verziaNastaveni()
    const auditPred = (await auditPoli('nastavenia', '1')).length
    const p = ok(await ulozPravidlaCien({ sadzbaDph: '20', predvolenaPrirazka: '22,5', minimalnaPrirazka: '', staraCenaMesiacov: '6' }, v)).pravidla
    expect(p).toMatchObject({ sadzbaDph: '0.2', predvolenaPrirazka: '0.225', staraCenaMesiacov: 6, verziaRiadku: v + 1 })
    const audit = (await auditPoli('nastavenia', '1')).slice(auditPred)
    expect(audit.map((a) => [a.operacia, a.pole])).toEqual([
      ['nastavenia.ceny', 'predvolenaSadzbaDph'],
      ['nastavenia.ceny', 'predvolenaPrirazka'],
      ['nastavenia.ceny', 'staraCenaMesiacov'],
    ])
    expect(await ulozPravidlaCien({ sadzbaDph: '21' }, v)).toMatchObject({ ok: false, dovod: 'konflikt', sprava: expect.stringContaining('medzitým') })
    expect(await ulozPravidlaCien({ staraCenaMesiacov: '0' }, p.verziaRiadku)).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('od 1 do 120') })
    expect(await ulozPravidlaCien({ staraCenaMesiacov: 'pol roka' }, p.verziaRiadku)).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(await ulozPravidlaCien({ sadzbaDph: '200' }, p.verziaRiadku)).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(await ulozPravidlaCien({}, p.verziaRiadku)).toMatchObject({ ok: false, dovod: 'neplatne' })
    // nastavenia konfigurátorov počítajú so spoločnou prirážkou
    expect(ok(await nastaveniaKonfiguratorov()).predvolenaPrirazka).toBe('0.225')
    const spat = ok(await ulozPravidlaCien({ sadzbaDph: '23', predvolenaPrirazka: '20', staraCenaMesiacov: '' }, p.verziaRiadku)).pravidla
    expect(spat).toMatchObject({ sadzbaDph: '0.23', predvolenaPrirazka: '0.2', staraCenaMesiacov: null })
  })

  it('Rozpočtár a Čitateľ obrazovku nečítajú ani nemenia', async () => {
    const v = await verziaNastaveni()
    for (const rola of ['rozpoctar', 'citatel'] as const) {
      ako(rola)
      expect(await cenyAPrirazky()).toEqual(PRISTUP)
      expect(await ulozPravidlaCien({ staraCenaMesiacov: '6' }, v)).toEqual(ZAPIS)
    }
  })
})

describe('rabat dodávateľa', () => {
  it('založenie a úprava rabatu v %, prázdne = žiadny, AuditLog, validácia; Rozpočtár rabat vidí, nemení', async () => {
    const d = ok(await zalozDodavatela({ nazov: 'Siko Test', predvolenyRabat: '12' })).dodavatel
    expect(d.predvolenyRabat).toBe('0.12')
    const u = ok(await upravDodavatela(d.id, { predvolenyRabat: '15,5' }, d.verziaRiadku)).dodavatel
    expect(u.predvolenyRabat).toBe('0.155')
    expect(await upravDodavatela(d.id, { predvolenyRabat: '120' })).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('Rabat') })
    expect(ok(await upravDodavatela(d.id, { predvolenyRabat: '' })).dodavatel.predvolenyRabat).toBeNull()
    expect((await auditPoli('dodavatel', d.id)).map((a) => [a.pole, a.nova])).toEqual([
      [null, { nazov: 'Siko Test', ico: '', dic: '', icDph: '', adresa: '', kontakt: '', email: '', telefon: '', web: '', poznamka: '', predvolenyRabat: '0.12' }],
      ['predvolenyRabat', 0.155],
      ['predvolenyRabat', null],
    ])
    ako('rozpoctar')
    expect(ok(await zoznamDodavatelov({ hladat: 'Siko Test' })).dodavatelia[0]?.predvolenyRabat).toBeNull()
    expect(await upravDodavatela(d.id, { predvolenyRabat: '5' })).toEqual(ZAPIS)
  })

  it('DIČ, IČ DPH, adresa a výsledok VIES (kolo k9): uloží sa iba k tomu istému IČ DPH, zmena čísla ho zruší, audit', async () => {
    const vies = { stav: 'platne' as const, icDph: 'SK2020000001', kedy: '2026-11-24T10:00:00.000Z', nazov: 'VZOROVÁ STAVEBNÁ s. r. o.', adresa: 'Skúšobná 12\n811 01 Bratislava' }
    const d = ok(await zalozDodavatela({ nazov: 'VIES Test', icDph: 'sk 2020000001', dic: '2020000001', adresa: ' Skúšobná 12 \n 811 01 Bratislava ', vies })).dodavatel
    expect(d).toMatchObject({ icDph: 'SK2020000001', dic: '2020000001', adresa: 'Skúšobná 12\n811 01 Bratislava', vies })
    // iný formulár bez výsledku a s rovnakým číslom = výsledok ostane; iné číslo bez výsledku ho zruší
    let u = ok(await upravDodavatela(d.id, { kontakt: 'Peter' }, d.verziaRiadku)).dodavatel
    expect(u.vies).toEqual(vies)
    u = ok(await upravDodavatela(d.id, { icDph: '2020000002' }, u.verziaRiadku)).dodavatel
    expect(u).toMatchObject({ icDph: 'SK2020000002', vies: null })
    // výsledok k inému číslu sa neuloží
    u = ok(await upravDodavatela(d.id, { vies }, u.verziaRiadku)).dodavatel
    expect(u.vies).toBeNull()
    expect(await upravDodavatela(d.id, { icDph: 'X' })).toMatchObject({ ok: false, dovod: 'neplatne', pole: 'icDph' })
    expect(await upravDodavatela(d.id, { dic: '12' })).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('DIČ') })
    expect((await auditPoli('dodavatel', d.id)).map((a) => a.pole)).toEqual([null, 'kontakt', 'icDph', 'vies'])
    ako('rozpoctar')
    expect(ok(await zoznamDodavatelov({ hladat: 'VIES Test' })).dodavatelia[0]).toMatchObject({ dic: '2020000001', icDph: 'SK2020000002', vies: null })
    // hľadanie nájde aj IČ DPH a DIČ
    expect(ok(await zoznamDodavatelov({ hladat: 'sk2020000002' })).dodavatelia.map((x) => x.nazov)).toEqual(['VIES Test'])
    expect(ok(await zoznamDodavatelov({ hladat: '2020000001' })).dodavatelia.map((x) => x.nazov)).toEqual(['VIES Test'])
  })

  it('import: cenníková cena bez rabatu dostane rabat dodávateľa (náhľad ho ukáže); rabat zo súboru má prednosť', async () => {
    const d = ok(await zalozDodavatela({ nazov: 'Rabat Import', predvolenyRabat: '10' })).dodavatel
    const csv = [
      'Názov;Konfigurátor;MJ;Cenníková cena;Rabat %;Dodávateľ',
      'Dlažba s rabatom dodávateľa;Podlaha;m2;40;;Rabat Import',
      'Dlažba s vlastným rabatom;Podlaha;m2;50;5;Rabat Import',
      'Dlažba bez dodávateľa;Podlaha;m2;30;;',
    ].join('\n')
    const f = () => {
      const x = new FormData()
      x.set('subor', new File([csv], 'rabat.csv'))
      return x
    }
    const n = ok(await nahladImportuCennika(f())).nahlad
    const riadok = (nazov: string) => n.nove.find((r) => r.nazov === nazov)!
    expect(riadok('Dlažba s rabatom dodávateľa')).toMatchObject({ cena: { cennikovaCena: '40', rabat: '0.1' }, rabatDodavatela: { dodavatel: 'Rabat Import', rabat: '0.1' } })
    expect(riadok('Dlažba s vlastným rabatom')).toMatchObject({ cena: { rabat: '0.05' }, rabatDodavatela: null })
    expect(riadok('Dlažba bez dodávateľa')).toMatchObject({ cena: { rabat: null }, rabatDodavatela: null })
    ok(await pouziImportCennika(f(), n.odtlacok))
    const [k] = await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(eq(katalogPolozka.nazov, 'Dlažba s rabatom dodávateľa'))
    expect(ok(await zoznamCennika({ hladat: 'Dlažba s rabatom dodávateľa' })).polozky[0]?.cena).toMatchObject({ cennikovaCena: '40', rabat: '0.1' })

    // zmena existujúcej položky bez stĺpca Rabat: rabat dodávateľa položky
    await db().update(dodavatel).set({ predvolenyRabat: '0.12' }).where(eq(dodavatel.id, d.id))
    const x = new FormData()
    x.set('subor', new File(['Názov;Konfigurátor;Cenníková cena\nDlažba s rabatom dodávateľa;Podlaha;44'], 'zmena.csv'))
    const n2 = ok(await nahladImportuCennika(x)).nahlad
    expect(n2.zmenene[0]).toMatchObject({ katalogPolozkaId: k!.id, rabatDodavatela: { dodavatel: 'Rabat Import', rabat: '0.12' } })
    expect(n2.zmenene[0]?.rozdiel.find((r) => r.pole === 'cena')?.nova).toContain('rabat 12')
  })
})

describe('stará cena', () => {
  it('cenník modulu a hľadanie nesú príznak starej ceny podľa nastavenia (aj pre Rozpočtára); vypnuté = nič', async () => {
    const polozka = ok(await zoznamCennika({ modul: 'dvere', naStranu: 500 })).polozky.find((p) => p.rezim !== 'bezCeny')
    expect(ok(await cennikModulu('dvere')).staraCena).toBeNull()
    // cena položky platí od začiatku roka 2024 (ostatné ceny cenníka sú zo dňa seedu)
    await db().execute(sql`update katalog_cena set platnost_od = '2024-01-15' where katalog_polozka_id = ${polozka!.id}`)
    ok(await ulozPravidlaCien({ staraCenaMesiacov: '6' }, await verziaNastaveni()))

    ako('rozpoctar')
    const c = ok(await cennikModulu('dvere'))
    expect(c.staraCena).toEqual({ mesiacov: 6, hranica: hranicaStarejCeny(6) })
    const vsetky = c.sekcie.flatMap((s) => s.polozky)
    expect(vsetky.find((p) => p.id === polozka!.id)).toMatchObject({ staraCena: true, cenaPlatiOd: '2024-01-15' })
    expect(vsetky.filter((p) => p.id !== polozka!.id).every((p) => !p.staraCena)).toBe(true)
    expect(ok(await hladajVCenniku(polozka!.nazov, { modulKod: 'dvere' })).polozky.find((p) => p.id === polozka!.id)?.staraCena).toBe(true)

    // nová cena dnes → už nie je stará
    ako('admin')
    const c2 = ok(await cenyAPrirazky())
    expect(c2.datumyCien.filter((x) => x < hranicaStarejCeny(6, c2.dnes))).toEqual(['2024-01-15'])
    ok(await novaCenaPolozky(polozka!.id, { nakupMj: '99' }))
    expect(ok(await cennikModulu('dvere')).sekcie.flatMap((s) => s.polozky).find((p) => p.id === polozka!.id)?.staraCena).toBe(false)
    ok(await ulozPravidlaCien({ staraCenaMesiacov: '' }, await verziaNastaveni()))
    expect(ok(await cennikModulu('dvere')).staraCena).toBeNull()
  })
})

describe('migrácia 0008 nad existujúcimi dátami', () => {
  it('pridá stĺpce s predvolenými hodnotami, existujúce riadky sa nezmenia, obmedzenia platia', async () => {
    const pred = await db().select({ kod: nastavenieModulu.modulKod, p: nastavenieModulu.predvolenaPrirazka, v: nastavenieModulu.verziaRiadku }).from(nastavenieModulu).orderBy(nastavenieModulu.modulKod)
    // stav pred migráciou 0008: bez nových stĺpcov
    await db().execute(sql`alter table nastavenie_modulu drop column popis, drop column minimalna_prirazka, drop column predvolene_poznamky, drop column predvoleny_termin, drop column predvolene_platby`)
    await db().execute(sql`alter table dodavatel drop column predvoleny_rabat`)
    await db().execute(sql`alter table nastavenia drop column stara_cena_mesiacov`)
    const subor = readFileSync(`${PRIECINOK_MIGRACII}/0008_sprava_nastavenia.sql`, 'utf8')
    for (const prikaz of subor.split('--> statement-breakpoint').map((x) => x.trim()).filter(Boolean)) await db().execute(sql.raw(prikaz))

    const po = await db().select().from(nastavenieModulu).orderBy(nastavenieModulu.modulKod)
    expect(po.map((r) => ({ kod: r.modulKod, p: r.predvolenaPrirazka, v: r.verziaRiadku }))).toEqual(pred)
    expect(po.every((r) => r.popis === '' && r.minimalnaPrirazka === null && r.predvolenePoznamky.length === 0 && r.predvolenePlatby.length === 0)).toBe(true)
    expect(po[0]?.predvolenyTermin).toEqual({ rezim: 'dohoda', od: null, do: null, text: '' })
    expect((await db().select({ r: dodavatel.predvolenyRabat }).from(dodavatel)).every((d) => d.r === null)).toBe(true)
    expect((await db().select({ m: nastavenia.staraCenaMesiacov }).from(nastavenia))[0]?.m).toBeNull()

    const kod = async (akcia: Promise<unknown>) => akcia.then(() => null).catch((e: { code?: string; cause?: { code?: string } }) => e.cause?.code ?? e.code ?? 'chyba')
    expect(await kod(db().execute(sql`update nastavenie_modulu set popis = ${'x'.repeat(161)} where modul_kod = 'okna'`))).toBe('23514')
    expect(await kod(db().execute(sql`update nastavenie_modulu set predvolene_platby = '{}'::jsonb where modul_kod = 'okna'`))).toBe('23514')
    expect(await kod(db().execute(sql`update dodavatel set predvoleny_rabat = 1.5`))).toBe('23514')
    expect(await kod(db().execute(sql`update nastavenia set stara_cena_mesiacov = 0`))).toBe('23514')
  })
})
