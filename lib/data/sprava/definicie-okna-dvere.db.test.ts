/**
 * Naplnenie konfigurátorov 07 Okná a 11 Dvere nad testovacou DB (docs/KONFIGURATOR-OKNA-DVERE.md §5, §7.1 bod 4):
 * vzorová zákazka a 01 – 05 naplnené, potom riadky registra 07 a 11 – nové položky s cenou „príklad“, vlastné
 * prirážky položiek s vlastným predajom, revízia 1 a `definicia_id`, definícia prejde overením so zdrojmi, štarty nad
 * miestnosťami vzoru dajú zlatú sadu; existujúce ceny a vzorová zákazka sa nemenia; druhé naplnenie nič nezmení;
 * cena, ktorú Admin zmenil, sa pri opätovnom naplnení neprepíše.
 */
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { katalogCena, katalogPolozka, konfiguratorDefinicia, nastavenieModulu, sablonaMiestnosti } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { odhadVolieb } from '@/lib/kalkulacia/konfigurator/odhad'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { pridajZoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import { katalogyDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { snimkaVolieb } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { citajSubor } from '@/lib/testy/data'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajDefinicie, POPIS_PRIKLADU_CENY } from '../jadro/definicie'
import { NOVE_POLOZKY_07 } from '../jadro/definicie/okna'
import { NOVE_POLOZKY_11 } from '../jadro/definicie/dvere'
import { naplnSpravu, popisNaplnenia } from '../jadro/naplnenie-spravy'
import { NAPLNENIE_DVERE } from '../jadro/naplnenie/dvere'
import { NAPLNENIE_OKNA } from '../jadro/naplnenie/okna'
import { popisModulov } from '../jadro/naplnenie/pomocnik'
import { nacitajVerziu, type NacitanaVerzia } from '../jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from '../jadro/seed'
import { poslednaVerzia, VZOR_ZAKAZKA_ID } from '../jadro/zakazky'

const REGISTER = [NAPLNENIE_OKNA, NAPLNENIE_DVERE]
const KODY = ['okna', 'dvere']

async function stavZakazky(zakazkaId: string): Promise<NacitanaVerzia> {
  const v = await poslednaVerzia(db(), zakazkaId)
  return (await nacitajVerziu(db(), (v as { id: string }).id)) as NacitanaVerzia
}
const polozky = (kod: string) => db().select().from(katalogPolozka).where(eq(katalogPolozka.modulKod, kod)).orderBy(asc(katalogPolozka.poradie), asc(katalogPolozka.id))
const cenyModulov = async () => {
  const ids = (await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(inArray(katalogPolozka.modulKod, KODY))).map((r) => r.id)
  return db().select().from(katalogCena).where(inArray(katalogCena.katalogPolozkaId, ids)).orderBy(asc(katalogCena.id))
}
const definiciaModulu = async (kod: string) => {
  const id = (await aktivneDefinicieDb(db(), [kod]))[kod] as string
  return { id, def: (await nacitajDefinicie(db(), [id]))[id]! }
}
/** Stav tabuliek, ktoré naplnenie mení. */
async function snimka() {
  return {
    katalog: await db().select().from(katalogPolozka).orderBy(asc(katalogPolozka.id)),
    ceny: await db().select().from(katalogCena).orderBy(asc(katalogCena.id)),
    definicie: await db().select().from(konfiguratorDefinicia).orderBy(asc(konfiguratorDefinicia.id)),
    moduly: await db().select().from(nastavenieModulu).orderBy(asc(nastavenieModulu.modulKod)),
    sablony: await db().select().from(sablonaMiestnosti).orderBy(asc(sablonaMiestnosti.id)),
  }
}

/** Štart nad miestnosťami vzorovej zákazky a cenníkom z DB (snímka volieb ako pri kliknutí). */
async function startNadVzorom(kod: string, start: string) {
  const vzor = await stavZakazky(VZOR_ZAKAZKA_ID)
  const { id, def } = await definiciaModulu(kod)
  const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(def))
  const prazdne: KonfigModulu = { definiciaId: id, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny }
  const s = def.rychleStarty.find((x) => x.id === start)!
  const k = pridajZoStartu(def, s, prazdne, vzor.rozpocet.miestnosti, vzor.rozpocet.vypocetMiestnosti, () => crypto.randomUUID()).konfig
  const prirazka = vzor.rozpocet.moduly.find((m) => m.kod === kod)!.prirazka
  const o = odhadVolieb({ definicia: def, konfig: { ...k, ceny: snimkaVolieb(def, k, ceny) }, miestnosti: vzor.rozpocet.miestnosti, vypocet: vzor.rozpocet.vypocetMiestnosti, zdroje: {}, prirazka })
  expect(o.generovanie.chyby).toEqual([])
  return o
}

let vzorPred: Record<string, string>
let cenyPred: Awaited<ReturnType<typeof cenyModulov>>

beforeAll(async () => {
  await vycistiDatabazu()
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  expect((await naplnSpravu(db(), { register: [] })).moduly).toEqual({})
  const z = vypocitajZakazku((await stavZakazky(VZOR_ZAKAZKA_ID)).rozpocet)
  vzorPred = { spolu: z.predaj.zaokruhlene, okna: z.moduly.okna!.predaj.zaokruhlene, dvere: z.moduly.dvere!.predaj.zaokruhlene }
  cenyPred = await cenyModulov()
})

afterAll(async () => {
  await zatvorDb()
})

describe('naplnenie 07 Okná a 11 Dvere', () => {
  it('prvé naplnenie: 5 + 1 nových položiek „príklad“, vlastné prirážky 5 + 7, revízia 1, bez chýbajúcich položiek a vynechaných odkazov', async () => {
    const v = await naplnSpravu(db(), { register: REGISTER })
    expect(v.moduly).toEqual({
      okna: { novePolozky: 5, cenyPrikladu: 5, cenyFirmy: 0, vlastnePrirazky: 5, doplneneMj: 0, znackySablon: 0, chybajucePolozky: [], vynechane: [] },
      dvere: { novePolozky: 1, cenyPrikladu: 1, cenyFirmy: 0, vlastnePrirazky: 7, doplneneMj: 0, znackySablon: 0, chybajucePolozky: [], vynechane: [] },
    })
    expect(popisModulov(v.moduly)).toEqual([
      'definícia konfigurátora 07 Okná: revízia 1 (nové položky cenníka: 5, ceny „príklad“: 5, vlastná prirážka položkám cenníka: 5, doplnené merné jednotky položkám cenníka: 0)',
      'definícia konfigurátora 11 Dvere: revízia 1 (nové položky cenníka: 1, ceny „príklad“: 1, vlastná prirážka položkám cenníka: 7, doplnené merné jednotky položkám cenníka: 0)',
    ])
  })

  it('cenník 07: nové položky v sekcii „Materiál a montáž“ s údajmi a cenou „príklad“; vlastná prirážka okna firmy 0,1416188267, nových okien 0,14', async () => {
    const p = await polozky('okna')
    expect(p.map((x) => [x.nazov, x.mj, x.sekcia, x.vlastnaPrirazka])).toEqual([
      ['Plastové okno 3-dielne DESIGN – 6 komorové s trojskolm', 'ks', 'Materiál a montáž', '0.1416188267'],
      ['Montáž a demontáž', 'set', 'Materiál a montáž', null],
      ['Plastové okno 2-krídlové – 6 komorové s trojsklom', 'ks', 'Materiál a montáž', '0.1400000000'],
      ['Plastové okno 1-krídlové – 6 komorové s trojsklom', 'ks', 'Materiál a montáž', '0.1400000000'],
      ['Plastové balkónové dvere – 6 komorové s trojsklom', 'ks', 'Materiál a montáž', '0.1400000000'],
      ['Vnútorný parapet plastový', 'ks', 'Materiál a montáž', '0.1400000000'],
      ['Montáž a demontáž okna', 'ks', 'Materiál a montáž', null],
    ])
    for (const n of NOVE_POLOZKY_07) {
      const x = p.find((y) => y.nazov === n.nazov)!
      expect(x.udaje).toEqual(n.udaje)
      const c = await db().select().from(katalogCena).where(eq(katalogCena.katalogPolozkaId, x.id))
      expect(c.map((y) => [y.nakupMj, y.predajMj, y.zdroj, y.zdrojPopis, y.cennikovaCena])).toEqual([[d4(n.cena.nakup), d4(n.cena.predaj), 'rucne', POPIS_PRIKLADU_CENY, null]])
    }
  })

  it('cenník 11: kľučka v Kovaní s cenou „príklad“; vlastné prirážky 7 položiek firmy, púzdro (cenníková cena) a krídla bez nej', async () => {
    const p = await polozky('dvere')
    const prirazky = Object.fromEntries(p.filter((x) => x.aktivna).map((x) => [x.nazov, x.vlastnaPrirazka]))
    expect(prirazky).toMatchObject({
      'Vstupné dvere bezpečnostné – plné bezfalcové, DPB 2': '0.1162575266',
      'Oceľová zárubňa pre dvere DPB2': '0.1047389073',
      'Bezpečnostná kľučka': '0.1200000000',
      'Vložka obojstranná': '0.3000000000',
      'DREVENÝ PRAH': '0.1500000000',
      'ZÁRUBŇA OBLÔŽKOVÁ': '0.1111111111',
      Doprava: '0.0000000000',
      'Aktive Standard s prípravou na DTDL dvere do SDK priečky': null,
      'Interiérové dvere posuvné do púzdra – KLASIK plné': null,
      'Kovanie – PR - Mušľa WC': null,
      'Kľučka interiérová s rozetami': null,
    })
    const klucka = p.find((x) => x.nazov === NOVE_POLOZKY_11[0]!.nazov)!
    expect([klucka.sekcia, klucka.mj, klucka.udaje]).toEqual(['Kovanie', 'ks', { popis: 'kľučka s rozetami na kľúč / WC / vložku' }])
  })

  it('existujúce ceny položiek 07 a 11 sú bez zmeny (iba pribudli ceny nových položiek)', async () => {
    const po = await cenyModulov()
    expect(po.filter((c) => cenyPred.some((x) => x.id === c.id))).toEqual(cenyPred)
    expect(po.length - cenyPred.length).toBe(6)
  })

  it('aktívne definície: revízia 1 a `definicia_id`, overenie so zdrojmi všetkých aktívnych definícií, zhody počtov s položkami 01', async () => {
    const aktivne = await aktivneDefinicieDb(db())
    const vsetky = await nacitajDefinicie(db(), Object.values(aktivne))
    const zdroje = Object.fromEntries(Object.entries(aktivne).map(([kod, id]) => [kod, vsetky[id]!]))
    for (const kod of KODY) {
      const [r] = await db().select().from(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.modulKod, kod))
      expect(r).toMatchObject({ revizia: 1, format: 1 })
      const [n] = await db().select().from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, kod))
      expect(n?.definiciaId).toBe(r!.id)
      const o = overDefiniciu(zdroje[kod], { zdroje: Object.fromEntries(Object.entries(zdroje).filter(([k]) => k !== kod)) })
      expect(o.ok ? [] : o.chyby).toEqual([])
    }
    const id01 = async (nazov: string) => (await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, 'stavba-praca'), eq(katalogPolozka.nazov, nazov))).orderBy(asc(katalogPolozka.id)))[0]!.id
    expect(zdroje.okna!.zhodyPoctov).toEqual([{ id: 'okna', nazov: 'Okná', dlazdice: ['okno'], modul: 'stavba-praca', polozky: [await id01('Úprava okenných špaliet a parapetov')], dlazdicaTam: 'spalety' }])
    expect(zdroje.dvere!.zhodyPoctov?.map((z) => [z.id, z.polozky, z.dlazdicaTam])).toEqual([
      ['interierove', [await id01('Osadenie interiérových dverí')], 'intDvere'],
      ['puzdra', [await id01('Montáž stavebného púzdra')], 'puzdro'],
      ['vstupne', [await id01('Osadenie a nastavenie bezpečnostných dverí')], 'bezpDvere'],
    ])
  })

  it('štarty nad miestnosťami vzorovej zákazky a cenníkom z DB dajú zlatú sadu: 07 A 3 233,28 € / 3, 07 B 2 501,97 €, 11 A 2 618,78 € / 9, 11 B 1 844,62 €, 11 C 792,15 €', async () => {
    const a07 = await startNadVzorom('okna', 'vsetky')
    expect([a07.pocetRiadkov, a07.bezCeny, a07.predaj.zaokruhlene]).toEqual([3, 0, '3233.28'])
    expect((await startNadVzorom('okna', 'izby')).predaj.zaokruhlene).toBe('2501.97')
    const a11 = await startNadVzorom('dvere', 'byt')
    expect([a11.pocetRiadkov, a11.bezCeny, a11.predaj.zaokruhlene]).toEqual([9, 0, '2618.78'])
    expect(a11.generovanie.riadky.map((r) => r.rezim)).toEqual(['own', 'own', 'own', 'own', 'own', 'inherit', 'own', 'inherit', 'own'])
    expect((await startNadVzorom('dvere', 'interierove')).predaj.zaokruhlene).toBe('1844.62')
    expect((await startNadVzorom('dvere', 'vstupne')).predaj.zaokruhlene).toBe('792.15')
  })

  it('vzorová zákazka: Okná a Dvere s pôvodnými položkami bez volieb, sumy bez zmeny (Okná 2 078,69 €, Dvere 2 739,80 €)', async () => {
    const r = (await stavZakazky(VZOR_ZAKAZKA_ID)).rozpocet
    const z = vypocitajZakazku(r)
    expect({ spolu: z.predaj.zaokruhlene, okna: z.moduly.okna!.predaj.zaokruhlene, dvere: z.moduly.dvere!.predaj.zaokruhlene }).toEqual(vzorPred)
    expect([vzorPred.okna, vzorPred.dvere]).toEqual(['2078.69', '2739.80'])
    for (const kod of KODY) expect(r.moduly.find((m) => m.kod === kod)?.konfig).toBeNull()
  })

  it('druhé naplnenie nič nezmení', async () => {
    const pred = await snimka()
    const v = await naplnSpravu(db(), { register: REGISTER })
    expect(v.moduly).toEqual({})
    expect(popisNaplnenia(v)).toEqual(['Nič nebolo treba doplniť.'])
    expect(await snimka()).toEqual(pred)
  })

  it('opätovné naplnenie (definícia zmazaná): cenu a prirážku, ktorú Admin zmenil, ani existujúce nové položky neprepíše', async () => {
    const [parapet] = await db().select().from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, 'okna'), eq(katalogPolozka.nazov, 'Vnútorný parapet plastový')))
    await db().update(katalogCena).set({ nakupMj: '50.0000', predajMj: '60.0000' }).where(eq(katalogCena.katalogPolozkaId, parapet!.id))
    await db().update(katalogPolozka).set({ vlastnaPrirazka: '0.2' }).where(eq(katalogPolozka.id, parapet!.id))
    await db().execute(sql`update nastavenie_modulu set definicia_id = null where modul_kod = 'okna'`)
    await db().execute(sql`delete from konfigurator_definicia where modul_kod = 'okna'`)
    const pocet = (await polozky('okna')).length
    const v = await naplnSpravu(db(), { register: REGISTER })
    expect(v.moduly).toEqual({ okna: { novePolozky: 0, cenyPrikladu: 0, cenyFirmy: 0, vlastnePrirazky: 0, doplneneMj: 0, znackySablon: 0, chybajucePolozky: [], vynechane: [] } })
    expect((await polozky('okna')).length).toBe(pocet)
    const c = await db().select().from(katalogCena).where(eq(katalogCena.katalogPolozkaId, parapet!.id))
    expect(c.map((x) => [x.nakupMj, x.predajMj])).toEqual([['50.0000', '60.0000']])
    expect((await db().select().from(katalogPolozka).where(eq(katalogPolozka.id, parapet!.id)))[0]!.vlastnaPrirazka).toBe('0.2000000000')
  })
})

/** Číslo na 4 desatinné miesta (stĺpce `numeric(…, 4)`). */
function d4(x: string): string {
  return Number(x).toFixed(4)
}
