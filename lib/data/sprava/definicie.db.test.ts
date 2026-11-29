/**
 * Definícia konfigurátora v Správe nad testovacou DB (lib/sprava/akcie-definicie.ts): načítanie pre editor, uloženie
 * s overením (aj položky cenníka a MJ v DB), copy-on-write revízií (nepoužitá sa upraví, použitá vytvorí novú a stará
 * zákazka ostane na svojej), zamykanie podľa verzie riadku nastavenia, audit po častiach, „Uložiť do Správy“ (cena,
 * vlastná voľba s položkou, príplatok, vlastná práca) a práva (Rozpočtár a Čitateľ odmietnutí).
 */
import { and, asc, desc, eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { bezDefinicie } from '@/lib/db/testy/bez-definicie'
import { auditLog, katalogCena, katalogPolozka, konfiguratorDefinicia, modul, nastavenieModulu } from '@/lib/db/schema'
import { konfigZRychlehoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import type { DefiniciaKonfiguratora, KonfigModulu, ParameterCeny, ParameterPriplatku } from '@/lib/kalkulacia/konfigurator/typy'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { dotknuteEntity } from '@/lib/operacie'
import { nacitajDefiniciuSpravy, polozkyPreDefiniciu, ulozDefiniciu, ulozVolbuDoSpravy } from '@/lib/sprava/akcie-definicie'
import { archivujPolozkyCennika, historiaZmien } from '@/lib/sprava/akcie'
import { miestoDlazdice, nahradDlazdicu, nahradParameter, novaVolba, pridajVolbu } from '@/lib/sprava/definicia/upravy'
import { cenyKatalogovDb } from '../jadro/definicie'
import { nacitajVerziu, type NacitanaVerzia } from '../jadro/riadky'
import { ulozDavkuDb } from '../jadro/ukladanie'
import { poslednaVerzia, zalozZakazkuZoVzoruDb } from '../jadro/zakazky'
import { ok, pripravSpravu, type PouzivateliaTestu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

const KOD = 'stavba-praca'
let pouzivatelia: PouzivateliaTestu
let ako: (rola: Rola) => void

const nacitaj = async () => ok(await nacitajDefiniciuSpravy(KOD)).data
const dlazba = (def: DefiniciaKonfiguratora) => miestoDlazdice(def, 'dlazba')!.dlazdica
const param = <T>(def: DefiniciaKonfiguratora, id: string) => dlazba(def).parametre.find((p) => p.id === id) as T
const idPolozky = async (nazov: string) => (await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(eq(katalogPolozka.nazov, nazov)))[0]!.id
const auditDefinicie = (id: string) =>
  db()
    .select({ pole: auditLog.pole, operacia: auditLog.operacia, stara: auditLog.staraHodnota, nova: auditLog.novaHodnota })
    .from(auditLog)
    .where(and(eq(auditLog.entita, 'konfigurator_definicia'), eq(auditLog.entitaId, id)))
    .orderBy(asc(auditLog.id))

/** Diagonálne kladenie dlažby na `percento`. */
function sPriplatkom(def: DefiniciaKonfiguratora, percento: string): DefiniciaKonfiguratora {
  const k = param<ParameterPriplatku>(def, 'klad')
  return nahradDlazdicu(def, nahradParameter(dlazba(def), { ...k, volby: k.volby.map((v) => (v.id === 'diag' ? { ...v, percento } : v)) }))
}

async function stavZakazky(zakazkaId: string): Promise<NacitanaVerzia> {
  const v = await poslednaVerzia(db(), zakazkaId)
  return (await nacitajVerziu(db(), v!.id)) as NacitanaVerzia
}

/** Zákazka zo vzoru s rýchlym štartom Kompletná rekonštrukcia v module 01 (pripne aktívnu revíziu). */
async function zakazkaSVolbami(nazov: string, definiciaId: string, def: DefiniciaKonfiguratora): Promise<string> {
  const kto = pouzivatelia.admin.id
  const zakazkaId = (await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov }, kto))).zakazkaId
  const s = await stavZakazky(zakazkaId)
  const prazdny: KonfigModulu = { definiciaId, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
  const konfig = konfigZRychlehoStartu(def, def.rychleStarty[0]!, prazdny, s.rozpocet.miestnosti, s.rozpocet.vypocetMiestnosti, () => crypto.randomUUID())
  const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(def))
  const ops = operacieKonfiguratora(s.rozpocet, { [definiciaId]: def }, { modul: KOD, konfig }, () => crypto.randomUUID(), { ceny })
  const v = await ulozDavkuDb(
    db(),
    {
      id: crypto.randomUUID(),
      verziaRozpoctuId: s.verzia.id,
      operacie: ops,
      ocakavaneVerzie: Object.fromEntries(dotknuteEntity(ops).map((k) => [k, s.verzieRiadkov[k] ?? null])),
      zdroj: 'rucne',
      spatZnova: null,
      navrhId: null,
    },
    kto,
  )
  if (!v.ok) throw new Error(`Voľby sa neuložili: ${v.dovod}`)
  return zakazkaId
}

beforeAll(async () => {
  ;({ pouzivatelia, ako } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('načítanie pre editor', () => {
  it('aktívna revízia 1, položky cenníka s cenou na čítanie, číselníky a šablóna miestností', async () => {
    const d = await nacitaj()
    expect(d).toMatchObject({ modulKod: KOD, revizia: 1, pouziva: 0, prirazka: '0.2' })
    expect(d.verziaRiadku).toBeGreaterThan(0)
    expect(d.definicia?.kroky.map((k) => k.nazov)).toEqual(['Búranie', 'Murovanie a omietky', 'Dvere', 'Podlahy', 'Obklady', 'Maľovanie', 'Na záver'])
    const p60 = d.polozky[await idPolozky('Pokládka dlažby 60 x 60cm')]
    expect(p60).toMatchObject({ nazov: 'Pokládka dlažby 60 x 60cm', nakupMj: '35', predajMj: '42', aktivna: true, modulKod: KOD, priklad: false })
    expect(d.polozky[await idPolozky('Pokládka dlažby – formát do 90 cm')]).toMatchObject({ priklad: true })
    expect(Object.keys(d.ceny).length).toBe(Object.keys(d.polozky).length)
    expect(d.jednotky.map((j) => j.znacka)).toEqual(expect.arrayContaining(['m²', 'ks', 'bm']))
    expect(d.sekcie).toEqual(expect.arrayContaining(['Práce búracie', 'Montáž podláh']))
    expect(d.sablonaMiestnosti.map((s) => s.nazov)).toEqual(expect.arrayContaining(['Obývačka', 'Kúpeľňa']))
    // konfigurátor bez definície (od k17 ju má každý modul – test si ju zruší)
    const obnov = await bezDefinicie(db(), ['okna'])
    try {
      expect(ok(await nacitajDefiniciuSpravy('okna')).data).toMatchObject({ definicia: null, revizia: null, polozky: {} })
    } finally {
      await obnov()
    }
    // ceny novo vybraných položiek
    const id = await idPolozky('Sokel z dlažby')
    expect(ok(await polozkyPreDefiniciu(KOD, [id])).polozky[id]).toMatchObject({ nazov: 'Sokel z dlažby', predajMj: '12' })
  })
})

describe('uloženie, revízie a zamykanie', () => {
  it('nepoužitá revízia sa upraví na mieste; audit po častiach; verzia riadku nastavenia sa zvýši', async () => {
    const d = await nacitaj()
    const v = ok(await ulozDefiniciu(KOD, sPriplatkom(d.definicia!, '20'), d.verziaRiadku!))
    expect(v).toMatchObject({ definiciaId: d.definiciaId, revizia: 1, novaRevizia: false, zmeny: 1, varovania: [] })
    expect(v.verziaRiadku).toBeGreaterThan(d.verziaRiadku!)
    expect(v.zmenene.kto).toBeTruthy()
    const po = await nacitaj()
    expect(param<ParameterPriplatku>(po.definicia!, 'klad').volby.find((x) => x.id === 'diag')?.percento).toBe('20')
    const audit = await auditDefinicie(d.definiciaId!)
    const posledny = audit.at(-1)!
    expect(posledny).toMatchObject({ pole: 'dlazdica:dlazba', operacia: 'definicia.uloz' })
    expect(JSON.stringify(posledny.stara)).toContain('"percento":"15"')
    expect(JSON.stringify(posledny.nova)).toContain('"percento":"20"')
  })

  it('história zmien Správy: revízia s názvom konfigurátora', async () => {
    const h = ok(await historiaZmien({ entita: 'konfigurator_definicia' }))
    expect(h.polozky[0]).toMatchObject({ entita: 'konfigurator_definicia', pole: 'dlazdica:dlazba', nazovEntity: 'Stavba – práca · revízia 1', operacia: 'definicia.uloz' })
  })

  it('bez zmeny sa nič nezapíše', async () => {
    const d = await nacitaj()
    const pred = (await auditDefinicie(d.definiciaId!)).length
    const v = ok(await ulozDefiniciu(KOD, d.definicia!, d.verziaRiadku!))
    expect(v).toMatchObject({ zmeny: 0, verziaRiadku: d.verziaRiadku, novaRevizia: false })
    expect(await auditDefinicie(d.definiciaId!)).toHaveLength(pred)
  })

  it('súbežná úprava: stará verzia riadku = konflikt „Načítať znova“', async () => {
    const d = await nacitaj()
    ok(await ulozDefiniciu(KOD, sPriplatkom(d.definicia!, '21'), d.verziaRiadku!))
    const v = await ulozDefiniciu(KOD, sPriplatkom(d.definicia!, '22'), d.verziaRiadku!)
    expect(v).toMatchObject({ ok: false, dovod: 'konflikt', konflikt: 'subezna' })
    expect(!v.ok && v.sprava).toMatch(/medzitým zmenil E2E|medzitým zmenil .+ Načítajte ho znova\./)
    expect(param<ParameterPriplatku>((await nacitaj()).definicia!, 'klad').volby.find((x) => x.id === 'diag')?.percento).toBe('21')
  })

  it('overenie: krížové odkazy ľudsky, položka cenníka a MJ v DB, archivovaná položka = varovanie', async () => {
    const d = await nacitaj()
    const f = param<ParameterCeny>(d.definicia!, 'format')
    const zlePasma = nahradDlazdicu(d.definicia!, nahradParameter(dlazba(d.definicia!), { ...f, pravidlo: { ...f.pravidlo!, pasma: f.pravidlo!.pasma.map((p, i) => (i === 1 ? { ...p, do: '10' } : p)) } }))
    expect(await ulozDefiniciu(KOD, zlePasma, d.verziaRiadku!)).toMatchObject({ ok: false, dovod: 'neplatne', sprava: 'Podlahy › Dlažba › parameter Formát: Pásma musia ísť vzostupne.' })
    const neznama = nahradDlazdicu(d.definicia!, { ...dlazba(d.definicia!), cena: { druh: 'katalog', katalog: '00000000-0000-4000-8000-000000000000' } })
    expect(await ulozDefiniciu(KOD, neznama, d.verziaRiadku!)).toMatchObject({ ok: false, dovod: 'neplatne', sprava: 'Niektorá vybraná položka cenníka už neexistuje – vyberte ju znova.' })
    const zlaMj = nahradDlazdicu(d.definicia!, { ...dlazba(d.definicia!), mj: 'm³x' })
    expect(await ulozDefiniciu(KOD, zlaMj, d.verziaRiadku!)).toMatchObject({ ok: false, sprava: 'Jednotka „m³x“ nie je v Správe › Jednotky a miestnosti – pridajte ju tam alebo vyberte inú.' })
    expect(await ulozDefiniciu(KOD, { ...d.definicia!, modulKod: 'okna' }, d.verziaRiadku!)).toMatchObject({ ok: false, sprava: 'Definícia patrí inému konfigurátoru.' })
    expect(await ulozDefiniciu(KOD, { nieco: 1 }, d.verziaRiadku!)).toMatchObject({ ok: false, dovod: 'neplatne' })
    // archivovaná položka voľby: uloží sa s varovaním
    const sokel = await idPolozky('Sokel z dlažby')
    ok(await archivujPolozkyCennika([sokel], true))
    const v = ok(await ulozDefiniciu(KOD, sPriplatkom(d.definicia!, '23'), d.verziaRiadku!))
    expect(v.varovania).toEqual(['Položka „Sokel z dlažby“ je v cenníku archivovaná – voľba ju ďalej používa.'])
    ok(await archivujPolozkyCennika([sokel], false))
  })

  it('použitá revízia sa nemení: vznikne revízia 2, ukazovateľ sa presunie, stará zákazka ostane na svojej', async () => {
    const d = await nacitaj()
    const zakazkaId = await zakazkaSVolbami('K7 Správa – stará zákazka', d.definiciaId!, d.definicia!)
    const pred = await stavZakazky(zakazkaId)
    const modulPred = pred.rozpocet.moduly.find((m) => m.kod === KOD)!
    expect(modulPred.konfig?.definiciaId).toBe(d.definiciaId)
    expect((await nacitaj()).pouziva).toBe(1)

    const f = param<ParameterCeny>(d.definicia!, 'format')
    const f90 = { ...novaVolba(f, '90 × 90'), katalog: await idPolozky('Pokládka dlažby – formát do 90 cm'), rozmer: { a: '90', b: '90' } } as ParameterCeny['volby'][number]
    const nova = nahradDlazdicu(sPriplatkom(d.definicia!, '20'), nahradParameter(dlazba(d.definicia!), pridajVolbu(f, f90)))
    const v = ok(await ulozDefiniciu(KOD, sPriplatkom(nova, '20'), (await nacitaj()).verziaRiadku!))
    expect(v).toMatchObject({ revizia: 2, novaRevizia: true })
    expect(v.definiciaId).not.toBe(d.definiciaId)
    const [n] = await db().select({ definiciaId: nastavenieModulu.definiciaId }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, KOD))
    expect(n?.definiciaId).toBe(v.definiciaId)
    // stará revízia sa nezmenila a zákazka je na nej (aj jej riadky)
    const [stara] = await db().select().from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, d.definiciaId!))
    expect(stara?.dokument).toEqual(d.definicia)
    const po = await stavZakazky(zakazkaId)
    const modulPo = po.rozpocet.moduly.find((m) => m.kod === KOD)!
    expect(modulPo.konfig).toEqual(modulPred.konfig)
    expect(modulPo.polozky).toEqual(modulPred.polozky)
    const [m] = await db().select({ definiciaId: modul.definiciaId }).from(modul).where(and(eq(modul.verziaId, po.verzia.id), eq(modul.kod, KOD)))
    expect(m?.definiciaId).toBe(d.definiciaId)
    // nová podoba: 90 × 90 a diagonálne 20 %; nová revízia nikto nepoužíva
    const aktivna = await nacitaj()
    expect(aktivna).toMatchObject({ revizia: 2, pouziva: 0 })
    expect(param<ParameterCeny>(aktivna.definicia!, 'format').volby.map((x) => x.nazov)).toContain('90 × 90')
    // audit novej revízie: založenie s pôvodom a zmenená časť; presun ukazovateľa
    const audit = await auditDefinicie(v.definiciaId)
    expect(audit[0]).toMatchObject({ pole: null, stara: null, nova: { modulKod: KOD, revizia: 2, zdrojovaRevizia: 1 } })
    expect(audit.map((a) => a.pole)).toContain('dlazdica:dlazba')
    const [ukazovatel] = await db()
      .select({ stara: auditLog.staraHodnota, nova: auditLog.novaHodnota })
      .from(auditLog)
      .where(and(eq(auditLog.entita, 'nastavenie_modulu'), eq(auditLog.entitaId, KOD), eq(auditLog.pole, 'definiciaId')))
      .orderBy(desc(auditLog.id))
      .limit(1)
    expect(ukazovatel).toEqual({ stara: d.definiciaId, nova: v.definiciaId })
    // ďalšie uloženie upraví revíziu 2 na mieste (nikto ju nepoužíva)
    const v3 = ok(await ulozDefiniciu(KOD, sPriplatkom(aktivna.definicia!, '25'), aktivna.verziaRiadku!))
    expect(v3).toMatchObject({ revizia: 2, novaRevizia: false, definiciaId: v.definiciaId })
  })
})

describe('Uložiť do Správy zo zákazky', () => {
  let zakazkaId: string
  let verziaId: string

  beforeAll(async () => {
    ako('admin')
    const d = await nacitaj()
    zakazkaId = await zakazkaSVolbami('K7 Správa – uložiť do Správy', d.definiciaId!, d.definicia!)
    verziaId = (await stavZakazky(zakazkaId)).verzia.id
  })

  const cenyPolozky = (id: string) =>
    db()
      .select({ nakup: katalogCena.nakupMj, predaj: katalogCena.predajMj, zdroj: katalogCena.zdroj, zakazka: katalogCena.zdrojZakazkaId, popis: katalogCena.zdrojPopis })
      .from(katalogCena)
      .where(eq(katalogCena.katalogPolozkaId, id))
      .orderBy(desc(katalogCena.vytvorene))

  it('cena voľby s pásmom → nová cena položky pásma (zdroj zákazka, nákup z predaja pri prirážke); definícia sa nemení', async () => {
    const pred = await nacitaj()
    const zakazkaPred = await stavZakazky(zakazkaId)
    const v = ok(await ulozVolbuDoSpravy({ druh: 'cena', modul: KOD, verziaId, kluc: 'dlazba.format.f60x60', predajMj: '50', nakupMj: null }))
    const p60 = await idPolozky('Pokládka dlažby 60 x 60cm')
    expect(v).toMatchObject({ katalogPolozkaId: p60, novaPolozka: false, definiciaId: null, sprava: 'Uložené do Správy – ponúkne sa v ďalších zákazkách.' })
    expect((await cenyPolozky(p60))[0]).toMatchObject({ nakup: '41.6667', predaj: '50.0000', zdroj: 'zakazka', zakazka: zakazkaId })
    expect((await cenyPolozky(p60))[0]?.popis).toContain('K7 Správa – uložiť do Správy')
    expect((await nacitaj()).revizia).toBe(pred.revizia)
    // rovnaká cena druhýkrát nič nezapíše
    expect(ok(await ulozVolbuDoSpravy({ druh: 'cena', modul: KOD, verziaId, kluc: 'dlazba.format.f60x60', predajMj: '50', nakupMj: '41.6667' })).cenaId).toBeNull()
    // zákazka sa nezmenila
    expect((await stavZakazky(zakazkaId)).rozpocet).toEqual(zakazkaPred.rozpocet)
  })

  it('cena dlaždice s položkou bez ceny → nová cena tej položky', async () => {
    const vzt = miestoDlazdice((await nacitaj()).definicia!, 'vzt')!.dlazdica
    const katalog = vzt.cena.druh === 'katalog' ? vzt.cena.katalog : ''
    const v = ok(await ulozVolbuDoSpravy({ druh: 'cena', modul: KOD, verziaId, kluc: 'vzt', predajMj: '30', nakupMj: '25' }))
    expect(v).toMatchObject({ katalogPolozkaId: katalog, novaPolozka: false, definiciaId: null })
    expect(v.cenaId).not.toBeNull()
    expect((await cenyPolozky(katalog))[0]).toMatchObject({ nakup: '25.0000', predaj: '30.0000', zdroj: 'zakazka' })
  })

  it('cena voľby bez položky a bez pásma → nová položka cenníka a odkaz v aktívnej definícii', async () => {
    const d = await nacitaj()
    const pl = miestoDlazdice(d.definicia!, 'plavajuca')!.dlazdica
    const typ = pl.parametre.find((p) => p.id === 'typ') as ParameterCeny
    const bez = nahradDlazdicu(d.definicia!, nahradParameter(pl, { ...typ, volby: typ.volby.map((x) => (x.id === 'vin' ? { ...x, katalog: null } : x)) }))
    ok(await ulozDefiniciu(KOD, bez, d.verziaRiadku!))
    const v = ok(await ulozVolbuDoSpravy({ druh: 'cena', modul: KOD, verziaId, kluc: 'plavajuca.typ.vin', predajMj: '11', nakupMj: null }))
    expect(v.novaPolozka).toBe(true)
    const po = miestoDlazdice((await nacitaj()).definicia!, 'plavajuca')!.dlazdica.parametre.find((p) => p.id === 'typ') as ParameterCeny
    expect(po.volby.find((x) => x.id === 'vin')?.katalog).toBe(v.katalogPolozkaId)
    const [kp] = await db().select().from(katalogPolozka).where(eq(katalogPolozka.id, v.katalogPolozkaId!))
    expect(kp).toMatchObject({ modulKod: KOD, sekcia: 'Montáž podláh', mj: 'm²' })
    expect(kp?.nazov).toMatch(/vinyl/i)
    expect((await cenyPolozky(v.katalogPolozkaId!))[0]).toMatchObject({ nakup: '9.1667', zdroj: 'zakazka' })
  })

  it('vlastná voľba s cenou → nová položka „Pokládka dlažby 95 × 95 cm“ a voľba v definícii; druhýkrát duplicita', async () => {
    const vstup = { druh: 'volba' as const, modul: KOD, verziaId, dlazdica: 'dlazba', parameter: 'format', volba: 'x-95', nazov: '95 × 95', rozmer: { a: '95', b: '95' }, percento: null, vyska: null, predajMj: '55', nakupMj: null }
    const v = ok(await ulozVolbuDoSpravy(vstup))
    expect(v.novaPolozka).toBe(true)
    const [kp] = await db().select().from(katalogPolozka).where(eq(katalogPolozka.id, v.katalogPolozkaId!))
    expect(kp).toMatchObject({ nazov: 'Pokládka dlažby 95 × 95 cm', sekcia: 'Montáž podláh', mj: 'm²' })
    const f = param<ParameterCeny>((await nacitaj()).definicia!, 'format')
    expect(f.volby.find((x) => x.nazov === '95 × 95')).toMatchObject({ katalog: v.katalogPolozkaId, rozmer: { a: '95', b: '95' } })
    expect(await ulozVolbuDoSpravy(vstup)).toMatchObject({ ok: false, dovod: 'konflikt', sprava: 'Voľba „95 × 95“ už v Správe je – ponúkne sa v ďalších zákazkách.' })
  })

  it('vlastný príplatok bez ceny a vlastná práca s cenou', async () => {
    ok(await ulozVolbuDoSpravy({ druh: 'volba', modul: KOD, verziaId, dlazdica: 'dlazba', parameter: 'klad', volba: 'x-kost', nazov: 'Rybia kosť', rozmer: null, percento: '25', vyska: null, predajMj: null, nakupMj: null }))
    expect(param<ParameterPriplatku>((await nacitaj()).definicia!, 'klad').volby.at(-1)).toMatchObject({ nazov: 'Rybia kosť', percento: '25' })
    const v = ok(await ulozVolbuDoSpravy({ druh: 'dlazdica', modul: KOD, verziaId, vlastnaDlazdica: 'x-lista', krok: 'zaver', nazov: 'Montáž lišty', mj: 'bm', zdroj: { velicina: 'obvod' }, katalog: null, predajMj: '6', nakupMj: '5' }))
    const def = (await nacitaj()).definicia!
    const lista = def.kroky.find((k) => k.id === 'zaver')!.dlazdice.at(-1)!
    expect(lista).toMatchObject({ nazov: 'Montáž lišty', mj: 'bm', cena: { druh: 'katalog', katalog: v.katalogPolozkaId }, nazovRiadku: ['Montáž lišty', { miestnosti: true }] })
    expect(lista.mnozstvo).toMatchObject({ druh: 'miestnosti', cleny: [{ velicina: 'obvod' }], predvoleneMiestnosti: { druh: 'vsetky' } })
    expect(await ulozVolbuDoSpravy({ druh: 'dlazdica', modul: KOD, verziaId, vlastnaDlazdica: 'x-l2', krok: 'zaver', nazov: 'Montáž lišty', mj: 'bm', zdroj: 'kusy', katalog: null, predajMj: null, nakupMj: null })).toMatchObject({
      ok: false,
      dovod: 'konflikt',
    })
    expect(await ulozVolbuDoSpravy({ druh: 'volba', modul: KOD, verziaId, dlazdica: 'neznama', parameter: 'format', volba: 'x-1', nazov: 'A', rozmer: null, percento: null, vyska: null, predajMj: null, nakupMj: null })).toMatchObject({
      ok: false,
      sprava: 'Táto práca už v Správe nie je – upravte ju v Správe › Konfigurátory.',
    })
  })
})

describe('práva', () => {
  it.each(['rozpoctar', 'citatel'] as const)('%s nesmie čítať ani ukladať definíciu ani ukladať do Správy', async (rola) => {
    ako('admin')
    const d = await nacitaj()
    ako(rola)
    expect(await nacitajDefiniciuSpravy(KOD)).toMatchObject({ ok: false, dovod: 'pristup' })
    expect(await polozkyPreDefiniciu(KOD, [])).toMatchObject({ ok: false, dovod: 'pristup' })
    expect(await ulozDefiniciu(KOD, d.definicia!, d.verziaRiadku!)).toMatchObject({ ok: false, dovod: 'pristup' })
    expect(await ulozVolbuDoSpravy({ druh: 'cena', modul: KOD, verziaId: crypto.randomUUID(), kluc: 'dlazba', predajMj: '1', nakupMj: null })).toMatchObject({ ok: false, dovod: 'pristup' })
  })
})

describe('AuditLog definície s názvami (kolo k21 B10)', () => {
  it('posun kroku zapíše k poradiu aj názvy krokov a štartov – História zmien povie „posunutý krok …“', async () => {
    ako('admin')
    const d = await nacitaj()
    const def = d.definicia!
    const [prvy, druhy, ...ostatne] = def.kroky
    const v = ok(await ulozDefiniciu(KOD, { ...def, kroky: [druhy!, prvy!, ...ostatne] }, d.verziaRiadku!))
    const poradie = (await auditDefinicie(v.definiciaId)).filter((a) => a.pole === 'poradie').at(-1)!
    expect(poradie.nova).toMatchObject({ kroky: [druhy!.id, prvy!.id, ...ostatne.map((k) => k.id)], nazvyKrokov: { [prvy!.id]: prvy!.nazov, [druhy!.id]: druhy!.nazov } })
    expect(poradie.stara).toMatchObject({ kroky: def.kroky.map((k) => k.id), nazvyKrokov: { [druhy!.id]: druhy!.nazov } })
    // jsonb poradie kľúčov nedrží
    expect(Object.keys((poradie.nova as { nazvyStartov: object }).nazvyStartov).sort()).toEqual(def.rychleStarty.map((s) => s.id).sort())
    // názvy sú iba v zápise histórie – definícia ich nemá a porovnanie častí ich neráta (bez zmeny nič nového)
    const po = await nacitaj()
    expect(JSON.stringify(po.definicia)).not.toContain('nazvyKrokov')
    const pred = (await auditDefinicie(v.definiciaId)).length
    ok(await ulozDefiniciu(KOD, po.definicia!, po.verziaRiadku!))
    expect(await auditDefinicie(v.definiciaId)).toHaveLength(pred)
    // poradie späť
    ok(await ulozDefiniciu(KOD, { ...po.definicia!, kroky: [prvy!, druhy!, ...ostatne] }, (await nacitaj()).verziaRiadku!))
  })
})
