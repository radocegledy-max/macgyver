import { and, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { prihlas, zalozTestovacieho, type TestovaciPouzivatel } from '@/lib/auth/testy/pomocky'
import { db, zatvorDb } from '@/lib/db/klient'
import { aiNavrh, auditLog, polozka, ulozenaDavka } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import type { Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { aplikujDavku, dotknuteEntity, novaPolozka, type Davka, type Operacia, type Ulozit, type VysledokUlozenia } from '@/lib/operacie'
import { citajSubor } from '@/lib/testy/data'
import { historiaPolozky } from './historia'
import { jsonbAkoText } from './jadro/audit'
import { nacitajVerziu, type NacitanaVerzia } from './jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from './jadro/seed'
import { ulozDavkuDb } from './jadro/ukladanie'
import { odosliVerziuDb, zalozZakazkuZoVzoruDb } from './jadro/zakazky'
import { prihlasenyAko } from './testy/poziadavka'
import { ulozDavku } from './ukladanie'
import type { DefiniciaKonfiguratora, KonfigModulu, RychlyStart } from '@/lib/kalkulacia/konfigurator/typy'
import { konfigZRychlehoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { CHYBA_GENEROVANEHO } from '@/lib/konfigurator/dynamicky/overenie'
import { doplnZavisle, operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { zdrojeGenerovania } from '@/lib/kalkulacia/konfigurator/praca'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajDefinicie } from './jadro/definicie'
import { BEZ_DOPLNENIA, naplnSpravu } from './jadro/naplnenie-spravy'

vi.mock('next/headers', async () => (await import('./testy/poziadavka')).nextHeaders)

// server action má presne podpis transportu obchodu (lib/store dostane `ulozit: ulozDavku`)
ulozDavku satisfies Ulozit

let eva: TestovaciPouzivatel & { cookie: string }
let jan: TestovaciPouzivatel & { cookie: string }
let citatel: TestovaciPouzivatel & { cookie: string }
let verziaId: string

async function stav(): Promise<NacitanaVerzia> {
  return (await nacitajVerziu(db(), verziaId)) as NacitanaVerzia
}

/** Dávka s očakávanými verziami podľa aktuálneho stavu (ako ju pošle obchod). */
function davka(s: NacitanaVerzia, operacie: Operacia[], doplnok: Partial<Davka> = {}): Davka {
  return {
    id: crypto.randomUUID(),
    verziaRozpoctuId: s.verzia.id,
    operacie,
    ocakavaneVerzie: Object.fromEntries(dotknuteEntity(operacie).map((k) => [k, s.verzieRiadkov[k] ?? null])),
    zdroj: 'rucne',
    spatZnova: null,
    navrhId: null,
    ...doplnok,
  }
}

/** Audit dávky (stará a nová hodnota ako text → JSON, aby „40“ ostalo reťazcom). */
async function auditDavky(davkaId: string) {
  const riadky = await db()
    .select({ a: auditLog, stara: jsonbAkoText(auditLog.staraHodnota), nova: jsonbAkoText(auditLog.novaHodnota) })
    .from(auditLog)
    .where(eq(auditLog.davkaId, davkaId))
    .orderBy(auditLog.pole)
  return riadky.map(({ a, stara, nova }) => ({ ...a, stara: stara === null ? null : JSON.parse(stara), nova: nova === null ? null : JSON.parse(nova) }))
}

function stavba(r: Rozpocet) {
  return r.moduly.find((m) => m.kod === 'stavba-praca') as Rozpocet['moduly'][number]
}

function ok(v: VysledokUlozenia): Extract<VysledokUlozenia, { ok: true }> {
  if (!v.ok) throw new Error(`Očakávané ok, prišlo ${v.dovod}: ${'sprava' in v ? v.sprava : v.entita}`)
  return v
}

async function pouzivatel(rola: 'rozpoctar' | 'citatel', meno: string) {
  const u = await zalozTestovacieho(rola)
  await db().execute(sql`update pouzivatel set meno = ${meno} where id = ${u.id}`)
  return { ...u, cookie: (await prihlas(u.email, u.heslo)).cookie }
}

beforeAll(async () => {
  await vycistiDatabazu()
  eva = await pouzivatel('rozpoctar', 'Eva Nováková')
  jan = await pouzivatel('rozpoctar', 'Ján Kováč')
  citatel = await pouzivatel('citatel', 'Čitateľ')
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
})

beforeEach(async () => {
  // každý test má vlastnú zákazku zo vzoru
  const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Ukladanie' }, eva.id))
  verziaId = z.verziaId
  prihlasenyAko(eva.cookie)
})

afterAll(async () => {
  await zatvorDb()
})

describe('ulozDavku – úspešné uloženie', () => {
  it('zmena poľa: jedna transakcia, nová verzia riadku, AuditLog po poliach, stav v DB = aplikovaná dávka', async () => {
    const s = await stav()
    const p = stavba(s.rozpocet).polozky[0] as Rozpocet['moduly'][number]['polozky'][number]
    const ops: Operacia[] = [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p.id, zmeny: { nakupMj: '12.3456', poznamka: 'Pozor' } }]
    const d = davka(s, ops)
    const v = ok(await ulozDavku(d))
    expect(v.verzie).toEqual({ [`polozka:${p.id}`]: 2 })
    const po = await stav()
    const ocakavany = aplikujDavku(s.rozpocet, ops)
    if (!ocakavany.ok) throw new Error('aplikovanie')
    expect(po.rozpocet).toEqual(ocakavany.rozpocet)
    expect(po.verzieRiadkov[`polozka:${p.id}`]).toBe(2)
    const audit = await auditDavky(d.id)
    expect(audit.map((a) => [a.entita, a.entitaId, a.pole, a.stara, a.nova, a.zdroj, a.operacia, a.ktoId, a.spatZnova])).toEqual([
      ['polozka', p.id, 'nakupMj', p.nakupMj, '12.3456', 'rucne', 'polozka.uprav', eva.id, null],
      ['polozka', p.id, 'poznamka', '', 'Pozor', 'rucne', 'polozka.uprav', eva.id, null],
    ])
    const historia = await historiaPolozky(p.id)
    expect(historia[0]).toMatchObject({ davkaId: d.id, kto: { meno: 'Eva Nováková' }, zdroj: 'rucne' })
  })

  it('pridanie sekcie a položky, presun, odstránenie, výmera, modul a DPH v jednej dávke; Späť ako inverzná dávka', async () => {
    const s = await stav()
    const m = stavba(s.rozpocet)
    const sekciaId = crypto.randomUUID()
    const novaId = crypto.randomUUID()
    const presunuta = m.polozky[1] as (typeof m.polozky)[number]
    const zmazana = m.polozky[2] as (typeof m.polozky)[number]
    const ops: Operacia[] = [
      { typ: 'sekcia.pridaj', modul: 'stavba-praca', sekcia: { id: sekciaId, nazov: 'Hydroizolácie' } },
      { typ: 'polozka.pridaj', modul: 'stavba-praca', sekciaId, polozka: novaPolozka(novaId, { predmet: 'Hydroizolácia', mj: 'm2', mnozstvo: '6.4', nakupMj: '15', vazba: 'dlazba' }) },
      { typ: 'polozka.presun', modul: 'stavba-praca', id: presunuta.id, sekciaId, za: novaId },
      { typ: 'polozka.odstran', modul: 'stavba-praca', id: zmazana.id },
      { typ: 'vymera.uprav', kod: 'steny', zmeny: { hodnota: '80' } },
      { typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { prirazka: '0.2143587421', poznamky: ['Nová poznámka'] } },
      { typ: 'rozpocet.uprav', zmeny: { sadzbaDph: '0.2' } },
    ]
    const v = ok(await ulozDavku(davka(s, ops)))
    expect(v.verzie).toEqual({
      [`sekcia:${sekciaId}`]: 1,
      [`polozka:${novaId}`]: 1,
      [`polozka:${presunuta.id}`]: 2,
      [`polozka:${zmazana.id}`]: null,
      'vymera:steny': 2,
      'modul:stavba-praca': 2,
      rozpocet: 2,
    })
    const po = await stav()
    const ocakavany = aplikujDavku(s.rozpocet, ops)
    if (!ocakavany.ok) throw new Error('aplikovanie')
    expect(po.rozpocet).toEqual(ocakavany.rozpocet)
    expect(vypocitajZakazku(po.rozpocet).dph.sadzba).toBe('0.2')
    // nová položka má v DB kľúč = id
    const [r] = await db().select({ kluc: polozka.kluc }).from(polozka).where(eq(polozka.id, novaId))
    expect(r?.kluc).toBe(novaId)

    // Späť = inverzná dávka so zdrojom ručne a príznakom „spat“
    const spat = davka(po, ocakavany.inverzne, { spatZnova: 'spat' })
    ok(await ulozDavku(spat))
    const naspat = await stav()
    expect(vypocitajZakazku(naspat.rozpocet).dph.zaklad).toBe(vypocitajZakazku(s.rozpocet).dph.zaklad)
    expect(naspat.rozpocet.vymery).toEqual(s.rozpocet.vymery)
    const audit = await db().select().from(auditLog).where(eq(auditLog.davkaId, spat.id))
    expect(audit.length).toBeGreaterThan(0)
    expect(audit.every((a) => a.spatZnova === 'spat')).toBe(true)
    // zmazaná položka sa vrátila s pôvodným id aj stabilným kľúčom (porovnanie verzií ju spáruje)
    expect(naspat.verzieRiadkov[`polozka:${zmazana.id}`]).toBe(1)
    const [kluc] = await db().select({ kluc: polozka.kluc }).from(polozka).where(eq(polozka.id, zmazana.id))
    const povodny = s.riadky.polozky.find((x) => x.id === zmazana.id)?.kluc
    expect(kluc?.kluc).toBe(povodny)
    expect(povodny).not.toBe(zmazana.id)
  })

  it('prijatý AI návrh: zdroj ai a id návrhu v AuditLogu, návrh je prijatý (kto, kedy)', async () => {
    const s = await stav()
    const p = stavba(s.rozpocet).polozky.find((x) => x.nakupMj === null) as Rozpocet['moduly'][number]['polozky'][number]
    const ops: Operacia[] = [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p.id, zmeny: { nakupMj: '40' } }]
    const [navrh] = await db()
      .insert(aiNavrh)
      .values({ verziaId: s.verzia.id, typ: 'cena', operacie: ops, vytvorilId: eva.id })
      .returning()
    // dávka s inými operáciami, než má návrh, alebo so zdrojom „ručne“ sa odmietne
    const ina = davka(s, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p.id, zmeny: { nakupMj: '45' } }], { zdroj: 'ai', navrhId: navrh?.id as string })
    expect(await ulozDavku(ina)).toMatchObject({ ok: false, dovod: 'neplatne' })
    expect(await ulozDavku(davka(s, ops, { zdroj: 'rucne', navrhId: navrh?.id as string }))).toMatchObject({ ok: false, dovod: 'neplatne' })
    const d = davka(s, ops, { zdroj: 'ai', navrhId: navrh?.id as string })
    ok(await ulozDavku(d))
    const [a] = await auditDavky(d.id)
    expect(a).toMatchObject({ zdroj: 'ai', aiNavrhId: navrh?.id, stara: null, nova: '40' })
    const [n] = await db().select().from(aiNavrh).where(eq(aiNavrh.id, navrh?.id as string))
    expect(n).toMatchObject({ stav: 'prijaty', rozhodolId: eva.id })
    expect(n?.rozhodnute).toBeInstanceOf(Date)
    // druhé prijatie toho istého návrhu (iná dávka) sa odmietne
    expect(await ulozDavku(davka(await stav(), ops, { zdroj: 'ai', navrhId: navrh?.id as string }))).toMatchObject({
      ok: false,
      dovod: 'neplatne',
      sprava: 'Návrh už bol prijatý.',
    })
    // navrhId, ktorý nie je v tabuľke návrhov (napr. plán sprievodcu), sa uloží iba pri dávke
    const d2 = davka(await stav(), [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p.id, zmeny: { nakupMj: '41' } }], { zdroj: 'ai', navrhId: 'plan-1' })
    ok(await ulozDavku(d2))
    const [a2] = await db().select().from(auditLog).where(eq(auditLog.davkaId, d2.id))
    expect(a2?.aiNavrhId).toBeNull()
    const [u] = await db().select().from(ulozenaDavka).where(eq(ulozenaDavka.id, d2.id))
    expect(u).toMatchObject({ navrhId: 'plan-1', zdroj: 'ai', ktoId: eva.id, pocetOperacii: 1 })
  })
})

describe('ulozDavku – súbežnosť a idempotencia', () => {
  it('opakované doručenie tej istej dávky vráti pôvodný výsledok a zmenu nevykoná druhýkrát', async () => {
    const s = await stav()
    const p = stavba(s.rozpocet).polozky[0] as Rozpocet['moduly'][number]['polozky'][number]
    const d = davka(s, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p.id, zmeny: { mnozstvo: '3' } }])
    const prvy = await ulozDavku(d)
    const druhy = await ulozDavku(structuredClone(d))
    expect(druhy).toEqual(prvy)
    expect((await stav()).verzieRiadkov[`polozka:${p.id}`]).toBe(2)
    expect(await db().select().from(auditLog).where(eq(auditLog.davkaId, d.id))).toHaveLength(1)
    // súbežné opakovanie (dávka odišla dvakrát naraz)
    const d2 = davka(await stav(), [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p.id, zmeny: { mnozstvo: '4' } }])
    const [a, b] = await Promise.all([ulozDavkuDb(db(), d2, eva.id), ulozDavkuDb(db(), structuredClone(d2), eva.id)])
    expect(a).toEqual(b)
    expect((await stav()).verzieRiadkov[`polozka:${p.id}`]).toBe(3)
    // aj keď verziu medzitým odoslali
    await db().transaction((tx) => odosliVerziuDb(tx, verziaId, jan.id))
    expect(await ulozDavku(d2)).toEqual(a)
  })

  it('dve dávky na ten istý riadok: druhá dostane konflikt s menom autora, časom a aktuálnym stavom', async () => {
    const s = await stav()
    const p = stavba(s.rozpocet).polozky[3] as Rozpocet['moduly'][number]['polozky'][number]
    const kluc = `polozka:${p.id}`
    const odJana = davka(s, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p.id, zmeny: { predmet: 'Janova zmena' } }])
    const odEvy = davka(s, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p.id, zmeny: { predmet: 'Evina zmena' } }])
    ok(await ulozDavkuDb(db(), odJana, jan.id))
    const v = await ulozDavku(odEvy)
    expect(v).toMatchObject({ ok: false, dovod: 'konflikt', entita: kluc, kto: 'Ján Kováč' })
    if (v.ok || v.dovod !== 'konflikt') return
    expect(Date.now() - new Date(v.kedy).getTime()).toBeLessThan(60_000)
    expect(v.aktualnyStav.verzie[kluc]).toBe(2)
    expect(stavba(v.aktualnyStav.rozpocet).polozky.find((x) => x.id === p.id)?.predmet).toBe('Janova zmena')
    expect(stavba((await stav()).rozpocet).polozky.find((x) => x.id === p.id)?.predmet).toBe('Janova zmena')
    // zmazaná entita: kto a kedy z AuditLogu
    const zmaz = davka(await stav(), [{ typ: 'polozka.odstran', modul: 'stavba-praca', id: p.id }])
    ok(await ulozDavkuDb(db(), zmaz, jan.id))
    const neskoro = await ulozDavku(davka(s, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p.id, zmeny: { predmet: 'X' } }], {
      ocakavaneVerzie: { [kluc]: 2 },
    }))
    expect(neskoro).toMatchObject({ ok: false, dovod: 'konflikt', entita: kluc, kto: 'Ján Kováč' })
  })

  it('súbežne: dve dávky na ten istý riadok → jedna prejde, druhá konflikt; na rôzne riadky → obe prejdú', async () => {
    const s = await stav()
    const [p1, p2] = stavba(s.rozpocet).polozky as [Rozpocet['moduly'][number]['polozky'][number], Rozpocet['moduly'][number]['polozky'][number]]
    const rovnaky = await Promise.all([
      ulozDavkuDb(db(), davka(s, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p1.id, zmeny: { mnozstvo: '10' } }]), eva.id),
      ulozDavkuDb(db(), davka(s, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p1.id, zmeny: { mnozstvo: '20' } }]), jan.id),
    ])
    expect(rovnaky.map((v) => (v.ok ? 'ok' : v.dovod)).sort()).toEqual(['konflikt', 'ok'])
    const rozne = await Promise.all([
      ulozDavkuDb(db(), davka(s, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p2.id, zmeny: { mnozstvo: '7' } }]), eva.id),
      ulozDavkuDb(db(), davka(s, [{ typ: 'vymera.uprav', kod: 'stropy', zmeny: { hodnota: '40' } }]), jan.id),
    ])
    expect(rozne.every((v) => v.ok)).toBe(true)
    const po = await stav()
    expect(po.verzieRiadkov[`polozka:${p2.id}`]).toBe(2)
    expect(po.verzieRiadkov['vymera:stropy']).toBe(2)
  })

  it('nová entita, ktorá už existuje (očakávaná null), je konflikt', async () => {
    const s = await stav()
    const id = crypto.randomUUID()
    const sekciaId = stavba(s.rozpocet).sekcie[0]?.id as string
    const ops: Operacia[] = [{ typ: 'polozka.pridaj', modul: 'stavba-praca', sekciaId, polozka: novaPolozka(id, { predmet: 'A' }) }]
    ok(await ulozDavku(davka(s, ops)))
    const znova = await ulozDavku(davka(s, ops))
    expect(znova).toMatchObject({ ok: false, dovod: 'konflikt', entita: `polozka:${id}`, kto: 'Eva Nováková' })
  })
})

describe('ulozDavku – odmietnutie', () => {
  it('ručná úprava generovaného riadku dynamického konfigurátora cez server action → neplatne s hláškou strážcu', async () => {
    await naplnSpravu(db(), BEZ_DOPLNENIA)
    const s = await stav()
    const definiciaId = (await aktivneDefinicieDb(db(), ['stavba-praca']))['stavba-praca'] as string
    const definicia = (await nacitajDefinicie(db(), [definiciaId]))[definiciaId] as DefiniciaKonfiguratora
    const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(definicia))
    const uuid = () => crypto.randomUUID()
    const prazdny: KonfigModulu = { definiciaId, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
    const konfig = konfigZRychlehoStartu(definicia, definicia.rychleStarty[0] as RychlyStart, prazdny, s.rozpocet.miestnosti, s.rozpocet.vypocetMiestnosti, uuid)
    ok(await ulozDavku(davka(s, operacieKonfiguratora(s.rozpocet, { [definiciaId]: definicia }, { modul: 'stavba-praca', konfig }, uuid, { ceny }))))
    const s2 = await stav()
    const gen = stavba(s2.rozpocet).polozky.find((p) => p.konfigKluc !== null) as Rozpocet['moduly'][number]['polozky'][number]
    expect(await ulozDavku(davka(s2, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: gen.id, zmeny: { mnozstvo: '99' } }]))).toEqual({ ok: false, dovod: 'neplatne', sprava: CHYBA_GENEROVANEHO })
    expect(await ulozDavku(davka(s2, [{ typ: 'polozka.odstran', modul: 'stavba-praca', id: gen.id }]))).toEqual({ ok: false, dovod: 'neplatne', sprava: CHYBA_GENEROVANEHO })
    // poznámka a výkres generovaného riadku sa zapísať dajú (§4.2)
    ok(await ulozDavku(davka(s2, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: gen.id, zmeny: { poznamka: 'Pre klienta', vykres: 'V-7' } }])))
  })

  it('závislý modul 02: zmena 01 s riadkami 02 prejde, Vrátiť obnoví oboje; zmena zdroja bez riadkov 02 = konflikt modulu 02', async () => {
    await naplnSpravu(db(), BEZ_DOPLNENIA)
    const uuid = () => crypto.randomUUID()
    const aktivne = await aktivneDefinicieDb(db(), ['stavba-praca', 'stavba-material'])
    const ids = [aktivne['stavba-praca'] as string, aktivne['stavba-material'] as string]
    const definicie = await nacitajDefinicie(db(), ids)
    const [d01, d02] = ids.map((id) => definicie[id] as DefiniciaKonfiguratora) as [DefiniciaKonfiguratora, DefiniciaKonfiguratora]
    const ceny = { ...(await cenyKatalogovDb(db(), katalogyDefinicie(d01))).ceny, ...(await cenyKatalogovDb(db(), katalogyDefinicie(d02))).ceny }
    const prazdny = (definiciaId: string): KonfigModulu => ({ definiciaId, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} })
    const s1 = await stav()
    const k01 = konfigZRychlehoStartu(d01, d01.rychleStarty[0] as RychlyStart, prazdny(ids[0]!), s1.rozpocet.miestnosti, s1.rozpocet.vypocetMiestnosti, uuid)
    ok(await ulozDavku(davka(s1, operacieKonfiguratora(s1.rozpocet, definicie, { modul: 'stavba-praca', konfig: k01 }, uuid, { ceny }))))
    const s2 = await stav()
    const zdroje = zdrojeGenerovania(s2.rozpocet, definicie, d02)
    const k02 = konfigZRychlehoStartu(d02, d02.rychleStarty[0] as RychlyStart, prazdny(ids[1]!), s2.rozpocet.miestnosti, s2.rozpocet.vypocetMiestnosti, uuid, zdroje)
    ok(await ulozDavku(davka(s2, operacieKonfiguratora(s2.rozpocet, definicie, { modul: 'stavba-material', konfig: k02 }, uuid, { ceny }))))
    const s3 = await stav()
    const material = (r: Rozpocet) => r.moduly.find((m) => m.kod === 'stavba-material')?.polozky.filter((p) => p.konfigKluc !== null) ?? []
    const hmota = (r: Rozpocet) => material(r).find((p) => p.predmet === 'Samonivelizačná hmota – nivelizácia')?.mnozstvo
    expect(material(s3.rozpocet)).toHaveLength(21)
    expect(hmota(s3.rozpocet)).toBe('15')

    // hrúbka nivelizácie v 01 → riadok hmoty v 02 v tej istej dávke
    const k01b = stavba(s3.rozpocet).konfig as KonfigModulu
    const niv = k01b.dlazdice.nivelizacia!
    const hrubsia: KonfigModulu = { ...k01b, dlazdice: { ...k01b.dlazdice, nivelizacia: { ...niv, vyskyty: niv.vyskyty.map((v) => ({ ...v, parametre: { ...v.parametre, hr: 'h10' } })) } } }
    const ops = operacieKonfiguratora(s3.rozpocet, definicie, { modul: 'stavba-praca', konfig: hrubsia }, uuid, { ceny })
    ok(await ulozDavku(davka(s3, ops)))
    const s4 = await stav()
    // 68,43 m² × 10 mm × 1,6 kg = 1 094,88 × 1,1 = 1 204,368 ÷ 25 → 49 vriec
    expect(hmota(s4.rozpocet)).toBe('49')
    // Vrátiť = inverzia celej dávky (aj riadkov 02), strážca ju prijme
    const v = aplikujDavku(s3.rozpocet, ops)
    if (!v.ok) throw new Error(v.chyba.sprava)
    ok(await ulozDavku(davka(s4, v.inverzne, { spatZnova: 'spat' })))
    const s5 = await stav()
    expect(hmota(s5.rozpocet)).toBe('15')
    expect(vypocitajZakazku(s5.rozpocet).predaj.zaokruhlene).toBe(vypocitajZakazku(s3.rozpocet).predaj.zaokruhlene)

    // vypnutie 01 bez zosúladenia 02 (zabudnutá cesta alebo súbeh) = konflikt modulu 02, nie „neplatné“
    const vypni: Operacia[] = [{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { zapnuty: false } }]
    const konflikt = await ulozDavku(davka(s5, vypni))
    expect(konflikt).toMatchObject({ ok: false, dovod: 'konflikt', entita: 'modul:stavba-material', kto: 'Eva Nováková' })
    // s doplnením (hák obchodu) prejde; skupiny sú stíšené, voľby ostanú
    ok(await ulozDavku(davka(s5, doplnZavisle(s5.rozpocet, definicie, vypni, uuid))))
    const s6 = await stav()
    expect(material(s6.rozpocet)).toHaveLength(0)
    expect(Object.keys(s6.rozpocet.moduly.find((m) => m.kod === 'stavba-material')?.konfig?.dlazdice ?? {})).toHaveLength(10)
    // úprava generovaného riadku 02 ostáva neplatná (strážca, nie konflikt)
    const s7 = await stav()
    const zapni = doplnZavisle(s7.rozpocet, definicie, [{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { zapnuty: true } }], uuid)
    ok(await ulozDavku(davka(s7, zapni)))
    const s8 = await stav()
    const riadok = material(s8.rozpocet)[0]!
    expect(await ulozDavku(davka(s8, [{ typ: 'polozka.uprav', modul: 'stavba-material', id: riadok.id, zmeny: { mnozstvo: '1' } }]))).toEqual({ ok: false, dovod: 'neplatne', sprava: CHYBA_GENEROVANEHO })
  })

  it('uzamknutá verzia → zamknute', async () => {
    const s = await stav()
    await db().transaction((tx) => odosliVerziuDb(tx, verziaId, eva.id))
    const p = stavba(s.rozpocet).polozky[0] as Rozpocet['moduly'][number]['polozky'][number]
    const v = await ulozDavku(davka(s, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p.id, zmeny: { mnozstvo: '1' } }]))
    expect(v).toMatchObject({ ok: false, dovod: 'zamknute' })
  })

  it('k24 a-A3: prihlásenie skončilo (bez relácie, zmazaná relácia, dočasné heslo) → neprihlaseny, nič sa neuloží; po prihlásení tá istá dávka prejde', async () => {
    const s = await stav()
    const p = stavba(s.rozpocet).polozky[0] as Rozpocet['moduly'][number]['polozky'][number]
    const d = davka(s, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p.id, zmeny: { mnozstvo: '7' } }])
    const NEPRIHLASENY = { ok: false, dovod: 'neprihlaseny', sprava: 'Prihlásenie skončilo – prihláste sa znova.' }
    prihlasenyAko(null)
    expect(await ulozDavku(d)).toEqual(NEPRIHLASENY)
    // relácia v DB zanikla (reset hesla, deaktivácia, „Odhlásiť z ostatných zariadení“), cookie v prehliadači ostala
    const docasny = await pouzivatel('rozpoctar', 'Brat')
    await db().execute(sql`delete from relacia where pouzivatel_id = ${docasny.id}`)
    prihlasenyAko(docasny.cookie)
    expect(await ulozDavku(d)).toEqual(NEPRIHLASENY)
    // prihlásený dočasným heslom, ktoré si ešte nezmenil – prihlásenie nie je dokončené
    const novy = await pouzivatel('rozpoctar', 'Nový')
    await db().execute(sql`update pouzivatel set musi_zmenit_heslo = true where id = ${novy.id}`)
    prihlasenyAko(novy.cookie)
    expect(await ulozDavku(d)).toEqual(NEPRIHLASENY)
    expect((await stav()).verzieRiadkov[`polozka:${p.id}`]).toBe(1)
    expect(await db().select().from(ulozenaDavka).where(eq(ulozenaDavka.id, d.id))).toEqual([])
    prihlasenyAko(eva.cookie)
    ok(await ulozDavku(d))
    expect(stavba((await stav()).rozpocet).polozky.find((x) => x.id === p.id)?.mnozstvo).toBe('7')
  })

  it('rola Len na čítanie → pristup', async () => {
    const s = await stav()
    prihlasenyAko(citatel.cookie)
    const p = stavba(s.rozpocet).polozky[0] as Rozpocet['moduly'][number]['polozky'][number]
    const v = await ulozDavku(davka(s, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p.id, zmeny: { mnozstvo: '1' } }]))
    expect(v).toEqual({ ok: false, dovod: 'pristup', sprava: 'Máte prístup iba na čítanie – zmeny nie je možné uložiť.' })
    expect((await stav()).verzieRiadkov[`polozka:${p.id}`]).toBe(1)
  })

  it('neplatná dávka, neznáma položka, id novej položky nie je UUID, chýba očakávaná verzia → neplatne', async () => {
    const s = await stav()
    expect(await ulozDavku({ id: 'x' } as never)).toMatchObject({ ok: false, dovod: 'neplatne' })
    const v1 = await ulozDavku(davka(s, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: crypto.randomUUID(), zmeny: { mnozstvo: '1' } }]))
    expect(v1).toMatchObject({ ok: false, dovod: 'neplatne' })
    if (!v1.ok && v1.dovod === 'neplatne') expect(v1.sprava).toMatch(/^Operácia 1 z 1 \(polozka\.uprav\)/)
    const sekciaId = stavba(s.rozpocet).sekcie[0]?.id as string
    const v2 = await ulozDavku(davka(s, [{ typ: 'polozka.pridaj', modul: 'stavba-praca', sekciaId, polozka: novaPolozka('nova-1') }]))
    expect(v2).toMatchObject({ ok: false, dovod: 'neplatne' })
    if (!v2.ok && v2.dovod === 'neplatne') expect(v2.sprava).toMatch(/UUID/)
    const p = stavba(s.rozpocet).polozky[0] as Rozpocet['moduly'][number]['polozky'][number]
    const v3 = await ulozDavku(davka(s, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p.id, zmeny: { mnozstvo: '1' } }], { ocakavaneVerzie: {} }))
    expect(v3).toMatchObject({ ok: false, dovod: 'neplatne' })
    const v4 = await ulozDavku(davka(s, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p.id, zmeny: { mnozstvo: '1' } }], { verziaRozpoctuId: crypto.randomUUID() }))
    expect(v4).toMatchObject({ ok: false, dovod: 'neplatne', sprava: 'Verzia rozpočtu neexistuje.' })
    // nič sa nezapísalo
    const po = await stav()
    expect(po.rozpocet).toEqual(s.rozpocet)
    expect(await db().select().from(ulozenaDavka).where(eq(ulozenaDavka.verziaId, verziaId))).toEqual([])
    const audit = await db().select().from(auditLog).where(and(eq(auditLog.verziaId, verziaId), sql`${auditLog.davkaId} is not null`))
    expect(audit).toEqual([])
  })
})
