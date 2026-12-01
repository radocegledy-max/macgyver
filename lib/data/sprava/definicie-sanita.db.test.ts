/**
 * Naplnenie konfigurátora 09 Batérie / sanita / obklad / dlažba / radiátory nad testovacou DB (docs/KONFIGURATOR-SANITA.md
 * §4, docs/KOLO-K17.md K4, K5, K11): vzorová zákazka a 01 – 05 naplnené, potom riadok registra 09 – 11 nových položiek
 * (4 obnovené s cenou firmy, 7 s cenou „príklad“), príklad dvom položkám firmy bez ceny, 36 vlastných prirážok, revízia 1
 * a ukazovateľ, definícia = `definiciaSanita` nad cenníkom z DB a prejde so zdrojmi 01 – 05; ceny, položky firmy (aj
 * zlúčené „Obklad“ a „Súprava kotviaca“), nastavenie modulu ani vzorová zákazka (4 780,38 €) sa nezmenia; štart
 * „Kúpeľňa so sprchou“ nad definíciou a cenníkom z DB = 3 561,03 €; druhé naplnenie nič nezmení; opätovné naplnenie
 * po zmazaní revízie neprepíše cenu ani prirážku, ktorú zmenil Admin.
 */
import { and, asc, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { katalogCena, katalogPolozka, konfiguratorDefinicia, nastavenieModulu, sablonaMiestnosti } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { odhadVolieb } from '@/lib/kalkulacia/konfigurator/odhad'
import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { konfigZRychlehoStartu, pridajZoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import { katalogyDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { snimkaVolieb } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { citajSubor } from '@/lib/testy/data'
import { cena09, CENNIK_09, vlastnaPrirazka09 } from '@/lib/testy/sanita'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajDefinicie, nacitajRevizie, POPIS_PRIKLADU_CENY } from '../jadro/definicie'
import { definiciaSanita, KOD_MODULU_09, NOVE_POLOZKY_09, POLOZKY_09 as P, PRIKLADY_09 } from '../jadro/definicie/sanita'
import { NAPLNENIE_SANITA } from '../jadro/naplnenie/sanita'
import { popisModulov } from '../jadro/naplnenie/pomocnik'
import type { OdkazyNaplnenia } from '../jadro/naplnenie/typy'
import { BEZ_DOPLNENIA, naplnSpravu, popisNaplnenia } from '../jadro/naplnenie-spravy'
import { nacitajVerziu, type NacitanaVerzia } from '../jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from '../jadro/seed'
import { poslednaVerzia, VZOR_ZAKAZKA_ID } from '../jadro/zakazky'

const KOD = KOD_MODULU_09

const polozky09 = () => db().select().from(katalogPolozka).where(eq(katalogPolozka.modulKod, KOD)).orderBy(asc(katalogPolozka.poradie), asc(katalogPolozka.id))
const ceny09 = () =>
  db()
    .select({ id: katalogCena.id, polozka: katalogCena.katalogPolozkaId, nazov: katalogPolozka.nazov, nakup: katalogCena.nakupMj, predaj: katalogCena.predajMj, zdroj: katalogCena.zdroj, popis: katalogCena.zdrojPopis })
    .from(katalogCena)
    .innerJoin(katalogPolozka, eq(katalogPolozka.id, katalogCena.katalogPolozkaId))
    .where(eq(katalogPolozka.modulKod, KOD))
    .orderBy(asc(katalogCena.id))
const nastavenie09 = async () => (await db().select().from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, KOD)))[0]
const pocetAuditu = async () => (await db().execute<{ n: number }>(sql`select count(*)::int n from audit_log where operacia = 'sprava.naplnenie' and zdroj = 'system'`)).rows[0]!.n

async function stavZakazky(zakazkaId: string): Promise<NacitanaVerzia> {
  const v = await poslednaVerzia(db(), zakazkaId)
  return (await nacitajVerziu(db(), v!.id)) as NacitanaVerzia
}

/** Stav tabuliek, ktoré naplnenie mení. */
async function snimka() {
  return {
    katalog: await db().select().from(katalogPolozka).orderBy(asc(katalogPolozka.id)),
    ceny: await db().select().from(katalogCena).orderBy(asc(katalogCena.id)),
    definicie: await db().select().from(konfiguratorDefinicia).orderBy(asc(konfiguratorDefinicia.id)),
    moduly: await db().select().from(nastavenieModulu).orderBy(asc(nastavenieModulu.modulKod)),
    sablony: await db().select().from(sablonaMiestnosti).orderBy(asc(sablonaMiestnosti.id)),
    audit: await pocetAuditu(),
  }
}

/** Odkazy naplnenia nad cenníkom 09 z DB (aktívne položky, pri zhode najmenšie id) – na porovnanie zapísanej definície. */
async function odkazyZDb(): Promise<OdkazyNaplnenia> {
  const r = [...(await polozky09())].filter((p) => p.aktivna).sort((a, b) => (a.id < b.id ? -1 : 1))
  const podla = (nazov: string) => r.find((p) => p.nazov.trim() === nazov.trim())
  return { kat: (nazov) => podla(nazov)?.id ?? null, sekcia: (nazov) => podla(nazov)?.sekcia || null, mj: (nazov) => podla(nazov)?.mj || null, definicie: {} }
}

async function definicia(kod: string): Promise<DefiniciaKonfiguratora> {
  const id = (await aktivneDefinicieDb(db(), [kod]))[kod] as string
  return (await nacitajDefinicie(db(), [id]))[id]!
}

let pred: { polozky: Awaited<ReturnType<typeof polozky09>>; ceny: Awaited<ReturnType<typeof ceny09>>; nastavenie: Awaited<ReturnType<typeof nastavenie09>>; vzor: string; auditu: number }

beforeAll(async () => {
  await vycistiDatabazu()
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  expect((await naplnSpravu(db(), { register: [], ...BEZ_DOPLNENIA })).moduly).toEqual({})
  pred = {
    polozky: await polozky09(),
    ceny: await ceny09(),
    nastavenie: await nastavenie09(),
    vzor: vypocitajZakazku((await stavZakazky(VZOR_ZAKAZKA_ID)).rozpocet).moduly[KOD]!.predaj.zaokruhlene,
    auditu: await pocetAuditu(),
  }
})

afterAll(async () => {
  await zatvorDb()
})

describe('naplnenie 09 (§4)', () => {
  it('pred naplnením: 35 položiek firmy (2 bez ceny), vzorová zákazka 4 780,38 €, modul bez definície', async () => {
    expect(pred.polozky.map((p) => p.nazov).sort()).toEqual(Object.keys(CENNIK_09).sort())
    expect(pred.ceny).toHaveLength(33)
    expect(pred.nastavenie?.definiciaId ?? null).toBeNull()
    expect(pred.vzor).toBe('4780.38')
  })

  it('prvé naplnenie: 11 nových položiek, 9 cien „príklad“, 4 ceny firmy, 36 vlastných prirážok, revízia 1 a ukazovateľ', async () => {
    const v = await naplnSpravu(db(), { register: [NAPLNENIE_SANITA], ...BEZ_DOPLNENIA })
    expect(v.moduly).toEqual({ [KOD]: { novePolozky: 11, cenyPrikladu: 9, cenyFirmy: 4, vlastnePrirazky: 36, doplneneMj: 0, znackySablon: 0, chybajucePolozky: [], vynechane: [] } })
    expect(popisModulov(v.moduly)).toEqual([
      'definícia konfigurátora 09 Batérie / sanita / obklad / dlažba / radiátory: revízia 1 (nové položky cenníka: 11, ceny „príklad“: 9, ceny firmy: 4, vlastná prirážka položkám cenníka: 36, doplnené merné jednotky položkám cenníka: 0)',
    ])
    // každý zápis = jeden záznam AuditLogu: 11 položiek + 13 cien + 36 prirážok + revízia + ukazovateľ
    expect(await pocetAuditu()).toBe(pred.auditu + 11 + 13 + 36 + 2)

    // nové položky: za položkami firmy, sekcia, MJ, údaje iba obnoveným; prirážka iba obnoveným (príklad = 20 % modulu)
    const po = await polozky09()
    const nove = po.filter((p) => !pred.polozky.some((x) => x.id === p.id))
    const posledne = Math.max(...pred.polozky.map((p) => p.poradie))
    expect(nove.map((p) => [p.nazov, p.mj, p.sekcia, p.poradie, p.aktivna])).toEqual(NOVE_POLOZKY_09.map((n, i) => [n.nazov, n.mj, n.sekcia, posledne + i + 1, true]))
    expect(Object.fromEntries(nove.map((p) => [p.nazov, p.udaje]))).toEqual(Object.fromEntries(NOVE_POLOZKY_09.map((n) => [n.nazov, n.udaje ?? {}])))
    expect(Object.fromEntries(nove.filter((p) => p.vlastnaPrirazka !== null).map((p) => [p.nazov, p.vlastnaPrirazka]))).toEqual({
      'Obklad 60 × 120 cm': '0.1557610242',
      'Mozaika 30 × 30 (5 × 15) cm': '0.1543394613',
      'Súprava kotviaca k umývadlu': '0.3338491296',
      'Súprava kotviaca k WC': '0.2660194175',
    })
    // vlastná prirážka položkám firmy: 32 s predajom ≠ nákup × 1,2 (Polsifón 0,3322, Vešiaky 0,3512, ostatné round10),
    // Polička a príklady bez nej; inak sa položky firmy nezmenili (názov, MJ, sekcia, údaje, poradie, aktívna)
    for (const p of po) {
      const ocak = vlastnaPrirazka09(p.nazov)
      expect([p.nazov, p.vlastnaPrirazka === null ? null : d(p.vlastnaPrirazka).toFixed()], p.nazov).toEqual([p.nazov, ocak === null ? null : d(ocak).toFixed()])
    }
    expect(po.filter((p) => pred.polozky.some((x) => x.id === p.id) && p.vlastnaPrirazka !== null)).toHaveLength(32)
    expect(Object.fromEntries(po.filter((p) => ['Polsifón nábytkový', 'Vešiaky', 'Dlažba', 'Polička do sprchy pod obklad', 'Obklad', 'Súprava kotviaca'].includes(p.nazov)).map((p) => [p.nazov, p.vlastnaPrirazka]))).toEqual({
      Dlažba: '0.1559440812',
      Obklad: '0.1543394613',
      'Polsifón nábytkový': '0.3322000000',
      'Súprava kotviaca': '0.2660194175',
      Vešiaky: '0.3512000000',
      'Polička do sprchy pod obklad': null,
    })
    for (const x of pred.polozky) {
      const y = po.find((p) => p.id === x.id)!
      expect({ ...y, vlastnaPrirazka: x.vlastnaPrirazka, zmenene: x.zmenene, verziaRiadku: x.verziaRiadku, zmenilId: x.zmenilId }, x.nazov).toEqual(x)
    }

    // ceny: firmy bez zmeny; príklad (rucne + popis) novým typom, jolly a revíznym dvierkam; cena firmy (import) obnoveným
    const c = await ceny09()
    expect(c.filter((x) => pred.ceny.some((y) => y.id === x.id))).toEqual(pred.ceny)
    const nov = c.filter((x) => !pred.ceny.some((y) => y.id === x.id))
    expect(nov.map((x) => [x.nazov, d(x.nakup!).toFixed(), d(x.predaj!).toFixed(), x.zdroj, x.popis]).sort()).toEqual(
      [
        ...NOVE_POLOZKY_09.map((n) => [n.nazov, n.cena.nakup, n.cena.predaj, n.cena.druh === 'firmy' ? 'import' : 'rucne', n.cena.druh === 'firmy' ? n.cena.zdrojPopis : POPIS_PRIKLADU_CENY]),
        ...Object.entries(PRIKLADY_09).map(([n, x]) => [n, x.nakup, x.predaj, 'rucne', POPIS_PRIKLADU_CENY]),
      ].sort(),
    )
    expect(nov.find((x) => x.nazov === P.obklad120)?.popis).toBe('ROZPOCET_VZOR_opraveny.xlsx, hárok Bateria_sanita_dlažba, riadok 8')
    for (const n of Object.values(P)) expect(c.filter((x) => x.nazov === n), n).toHaveLength(1)

    // revízia 1, ukazovateľ; nastavenie modulu (prirážka, termín, poznámky) bez zmeny
    const n = await nastavenie09()
    const revizie = await nacitajRevizie(db(), [n!.definiciaId!])
    expect(revizie.get(n!.definiciaId!)).toMatchObject({ modulKod: KOD, revizia: 1 })
    expect({ ...n, definiciaId: null, zmenene: null, verziaRiadku: null }).toEqual({ ...pred.nastavenie, definiciaId: null, zmenene: null, verziaRiadku: null })
    expect(n?.predvolenaPrirazka).toBe('0.2000000000')
  })

  it('definícia = definiciaSanita nad cenníkom z DB, prejde so zdrojmi 01 – 05; odkazuje iba na položky 09 (nie zlúčené „Obklad“, „Súprava kotviaca“)', async () => {
    const def09 = await definicia(KOD)
    expect(def09).toEqual(definiciaSanita(await odkazyZDb()))
    const zdroje = Object.fromEntries(await Promise.all(['stavba-praca', 'stavba-material', 'zdravotechnika', 'elektroinstalacia', 'podlaha'].map(async (k) => [k, await definicia(k)] as const)))
    expect(overDefiniciu(def09, { zdroje }).ok).toBe(true)
    const po = await polozky09()
    const ids = katalogyDefinicie(def09)
    expect(ids).toHaveLength(44)
    expect(ids.every((id) => po.some((p) => p.id === id && p.aktivna))).toBe(true)
    expect(po.filter((p) => ids.includes(p.id)).map((p) => p.nazov).sort()).toEqual(Object.values(P).sort())
    // obnovené položky majú v snímke predaj firmy (riadok own), príklady nie (inherit) a štítok „príklad“
    const { ceny } = await cenyKatalogovDb(db(), ids)
    const podla = (nazov: string) => ceny[po.find((p) => p.nazov === nazov)!.id]!
    expect(podla(P.obklad120)).toMatchObject({ predaj: '45.5', priklad: false, udaje: { vyrobca: 'RAKO' } })
    expect(podla(P.umyvadloZavesne)).toMatchObject({ priklad: true })
    expect(podla(P.umyvadloZavesne).predaj).toBeUndefined()
    expect(podla(P.jolly)).toMatchObject({ nakupMj: '9', priklad: true })
    expect(Object.values(ceny).filter((x) => x.predaj !== undefined)).toHaveLength(Object.values(P).filter((nazov) => vlastnaPrirazka09(nazov) !== null).length)
    expect(Object.values(ceny).filter((x) => x.priklad)).toHaveLength(9)
  })

  it('vzorová zákazka: modul 09 bez volieb, 37 pôvodných položiek, 4 780,38 € ako pred naplnením (K11)', async () => {
    const vzor = await stavZakazky(VZOR_ZAKAZKA_ID)
    const m = vzor.rozpocet.moduly.find((x) => x.kod === KOD)!
    expect([m.konfig, m.polozky.length, m.prirazka]).toEqual([null, 37, '0.2'])
    expect(vypocitajZakazku(vzor.rozpocet).moduly[KOD]!.predaj.zaokruhlene).toBe(pred.vzor)
  })

  it('štart „Kúpeľňa so sprchou“ nad definíciou a cenníkom z DB (01 = štart „Kúpeľňa“ nad miestnosťami vzoru): 23 riadkov · 3 561,03 €', async () => {
    const def09 = await definicia(KOD)
    const def01 = await definicia('stavba-praca')
    const def03 = await definicia('zdravotechnika')
    const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(def09))
    const vzor = await stavZakazky(VZOR_ZAKAZKA_ID)
    const { miestnosti, vypocetMiestnosti: vypocet } = vzor.rozpocet
    const prazdne = (definiciaId: string): KonfigModulu => ({ definiciaId, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} })
    const k01 = konfigZRychlehoStartu(def01, def01.rychleStarty.find((s) => s.id === 'kupelna')!, prazdne('01'), miestnosti, vypocet, () => crypto.randomUUID())
    const ine = { 'stavba-praca': { zapnuty: true, definicia: def01, konfig: k01 }, zdravotechnika: { zapnuty: true, definicia: def03, konfig: null } }
    const k = pridajZoStartu(def09, def09.rychleStarty.find((s) => s.id === 'sprcha')!, { ...prazdne('09'), ceny }, miestnosti, vypocet, () => crypto.randomUUID(), ine, ine).konfig
    // snímka volieb (uloží sa do zákazky) si nechá predaj, názov aj údaje
    const o = odhadVolieb({ definicia: def09, konfig: { ...k, ceny: snimkaVolieb(def09, k, null) }, miestnosti, vypocet, zdroje: ine, prirazka: '0.2' })
    expect(o.generovanie.chyby).toEqual([])
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([23, 0, '3561.03'])
    expect(o.generovanie.riadky.find((r) => r.predmet.startsWith('Obklad'))?.udaje).toMatchObject({ vyrobca: 'RAKO', rozmer: '600 x 1200', kodProduktu: 'DAKV1793' })
  })

  it('druhé naplnenie nič nezmení', async () => {
    const s = await snimka()
    const v = await naplnSpravu(db(), { register: [NAPLNENIE_SANITA], ...BEZ_DOPLNENIA })
    expect(v.moduly).toEqual({})
    expect(popisNaplnenia(v)).toEqual(['Nič nebolo treba doplniť.'])
    expect(await snimka()).toEqual(s)
  })

  it('opätovné naplnenie po zmazaní revízie: nič nové nezaloží, cenu a prirážku od Admina neprepíše, revízia 1 znova', async () => {
    const dlazba = (await polozky09()).find((p) => p.nazov === P.dlazba)!
    const silikon = (await polozky09()).find((p) => p.nazov === P.silikon)!
    await db().update(katalogPolozka).set({ vlastnaPrirazka: '0.5' }).where(eq(katalogPolozka.id, silikon.id))
    await db().update(katalogCena).set({ predajMj: '33' }).where(eq(katalogCena.katalogPolozkaId, dlazba.id))
    await db().update(nastavenieModulu).set({ definiciaId: null }).where(eq(nastavenieModulu.modulKod, KOD))
    await db().delete(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.modulKod, KOD))
    const cenyPred = await ceny09()
    const v = await naplnSpravu(db(), { register: [NAPLNENIE_SANITA], ...BEZ_DOPLNENIA })
    expect(v.moduly[KOD]).toEqual({ novePolozky: 0, cenyPrikladu: 0, cenyFirmy: 0, vlastnePrirazky: 0, doplneneMj: 0, znackySablon: 0, chybajucePolozky: [], vynechane: [] })
    expect(await ceny09()).toEqual(cenyPred)
    expect((await db().select({ p: katalogPolozka.vlastnaPrirazka }).from(katalogPolozka).where(and(eq(katalogPolozka.id, silikon.id))))[0]!.p).toBe('0.5000000000')
    expect(cena09(P.dlazba).predaj).toBe('32')
    const n = await nastavenie09()
    expect((await nacitajRevizie(db(), [n!.definiciaId!])).get(n!.definiciaId!)).toMatchObject({ revizia: 1 })
  })
})
