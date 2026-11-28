/**
 * Naplnenie konfigurátorov výrobkov 06, 08, 13, 15, 16 nad testovacou DB (docs/KONFIGURATOR-VYROBKY.md §9, §11.1):
 * prvé naplnenie (13 nových položiek s cenou „príklad“, 6 vlastných prirážok presne podľa §2.5, sedačka s cenníkovou
 * cenou bez prirážky, 6 položiek Blanco nedotknutých, revízia 1 a `definicia_id`, odporúčanie 06 z 13 v tom istom behu
 * aj z 03 z databázy), existujúce ceny firmy bez zmeny, kontrola Excelu nad vzorovou zákazkou (tie isté výrobky
 * a množstvá voľbou z cenníka → ten istý predaj a náklad na cent ako pôvodné položky vzoru), štart nad vzorom, druhé
 * naplnenie = žiadna zmena, zmenená cena príkladu sa pri novom naplnení neprepíše.
 */
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { zalozTestovacieho } from '@/lib/auth/testy/pomocky'
import { db, zatvorDb } from '@/lib/db/klient'
import { katalogCena, katalogPolozka, konfiguratorDefinicia, nastavenieModulu, sablonaMiestnosti } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import { odhadVolieb } from '@/lib/kalkulacia/konfigurator/odhad'
import type { DefiniciaKonfiguratora, KonfigModulu, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { pridajZoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import { katalogyDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { dotknuteEntity } from '@/lib/operacie'
import { citajSubor } from '@/lib/testy/data'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { KODY_VYROBKOV, NAPLNENIA_VYROBKOV, vecV, vyskytV, type KodVyrobku } from '@/lib/testy/vyrobky'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajDefinicie, POPIS_PRIKLADU_CENY } from '../jadro/definicie'
import { NOVE_POLOZKY_06 } from '../jadro/definicie/kamenarstvo'
import { NOVE_POLOZKY_08 } from '../jadro/definicie/kovovyroba'
import { NOVE_POLOZKY_13 } from '../jadro/definicie/vstavany-nabytok'
import { NOVE_POLOZKY_15 } from '../jadro/definicie/calunenie'
import { naplnSpravu, popisNaplnenia } from '../jadro/naplnenie-spravy'
import { popisModulov } from '../jadro/naplnenie/pomocnik'
import { nacitajVerziu, type NacitanaVerzia } from '../jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from '../jadro/seed'
import { ulozDavkuDb } from '../jadro/ukladanie'
import { poslednaVerzia, VZOR_ZAKAZKA_ID, zalozZakazkuZoVzoruDb } from '../jadro/zakazky'

const REGISTER = KODY_VYROBKOV.map((k) => NAPLNENIA_VYROBKOV[k])

const polozkyModulov = () =>
  db()
    .select()
    .from(katalogPolozka)
    .where(inArray(katalogPolozka.modulKod, [...KODY_VYROBKOV]))
    .orderBy(asc(katalogPolozka.id))
const polozka = async (modul: KodVyrobku, nazov: string) => {
  const r = await db().select().from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, modul), eq(katalogPolozka.nazov, nazov)))
  expect(r, `${modul}: ${nazov}`).toHaveLength(1)
  return r[0]!
}
const ceny = (ids: readonly string[]) => db().select().from(katalogCena).where(inArray(katalogCena.katalogPolozkaId, [...ids])).orderBy(asc(katalogCena.id))
const definiciaModulu = async (kod: string): Promise<{ id: string; definicia: DefiniciaKonfiguratora }> => {
  const id = (await aktivneDefinicieDb(db(), [kod]))[kod]!
  return { id, definicia: (await nacitajDefinicie(db(), [id]))[id]! }
}
const vzor = async (): Promise<NacitanaVerzia> => (await nacitajVerziu(db(), (await poslednaVerzia(db(), VZOR_ZAKAZKA_ID))!.id)) as NacitanaVerzia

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

/** Voľby modulu nad definíciou z databázy a snímkou cien `cenyKatalogovDb` (ako rozhranie po načítaní). */
async function konfigZDb(kod: KodVyrobku, dlazdice: Record<string, Vyskyt[]>): Promise<{ definicia: DefiniciaKonfiguratora; konfig: KonfigModulu }> {
  const { id, definicia } = await definiciaModulu(kod)
  const { ceny: snimkaCien } = await cenyKatalogovDb(db(), katalogyDefinicie(definicia))
  return { definicia, konfig: { definiciaId: id, dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([d, v]) => [d, { zapnuta: true, vyskyty: v }])), vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: snimkaCien } }
}

let predNaplnenim: { polozky: Awaited<ReturnType<typeof polozkyModulov>>; ceny: Awaited<ReturnType<typeof ceny>> }

beforeAll(async () => {
  await vycistiDatabazu()
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  expect((await naplnSpravu(db(), { register: [] })).moduly).toEqual({})
  const polozky = await polozkyModulov()
  predNaplnenim = { polozky, ceny: await ceny(polozky.map((p) => p.id)) }
})

afterAll(zatvorDb)

describe('naplnenie konfigurátorov výrobkov (§9)', () => {
  it('prvé naplnenie: nové položky, ceny „príklad“, vlastné prirážky, revízia 1 v poradí čísel modulov', async () => {
    const v = await naplnSpravu(db(), { register: REGISTER })
    const m = (x: Partial<(typeof v.moduly)[string]>) => ({ novePolozky: 0, cenyPrikladu: 0, cenyFirmy: 0, vlastnePrirazky: 0, doplneneMj: 0, znackySablon: 0, chybajucePolozky: [], vynechane: [], ...x })
    expect(Object.keys(v.moduly)).toEqual(['kamenarstvo', 'kovovyroba', 'vstavany-nabytok', 'calunenie', 'mobiliar'])
    expect(v.moduly).toEqual({
      kamenarstvo: m({ novePolozky: 5, cenyPrikladu: 5 }),
      kovovyroba: m({ novePolozky: 1, cenyPrikladu: 1, vlastnePrirazky: 1 }),
      'vstavany-nabytok': m({ novePolozky: 5, cenyPrikladu: 5, vlastnePrirazky: 1 }),
      calunenie: m({ novePolozky: 2, cenyPrikladu: 2, vlastnePrirazky: 1 }),
      mobiliar: m({ vlastnePrirazky: 3 }),
    })
    expect(popisModulov(v.moduly)).toEqual([
      'definícia konfigurátora 06 Kamenárstvo: revízia 1 (nové položky cenníka: 5, ceny „príklad“: 5, vlastná prirážka položkám cenníka: 0, doplnené merné jednotky položkám cenníka: 0)',
      'definícia konfigurátora 08 Kovovýroba: revízia 1 (nové položky cenníka: 1, ceny „príklad“: 1, vlastná prirážka položkám cenníka: 1, doplnené merné jednotky položkám cenníka: 0)',
      'definícia konfigurátora 13 Vstavaný nábytok: revízia 1 (nové položky cenníka: 5, ceny „príklad“: 5, vlastná prirážka položkám cenníka: 1, doplnené merné jednotky položkám cenníka: 0)',
      'definícia konfigurátora 15 Čalúnenie: revízia 1 (nové položky cenníka: 2, ceny „príklad“: 2, vlastná prirážka položkám cenníka: 1, doplnené merné jednotky položkám cenníka: 0)',
      'definícia konfigurátora 16 Mobiliár: revízia 1 (nové položky cenníka: 0, ceny „príklad“: 0, vlastná prirážka položkám cenníka: 3, doplnené merné jednotky položkám cenníka: 0)',
    ])
  })

  it('nové položky: MJ, sekcia firmy, údaje do ponuky, poradie za položkami firmy, cena „príklad“ (nákup a predaj pri prirážke modulu), bez vlastnej prirážky', async () => {
    const nove: [KodVyrobku, typeof NOVE_POLOZKY_06][] = [
      ['kamenarstvo', NOVE_POLOZKY_06],
      ['kovovyroba', NOVE_POLOZKY_08],
      ['vstavany-nabytok', NOVE_POLOZKY_13],
      ['calunenie', NOVE_POLOZKY_15],
    ]
    expect(nove.reduce((s, [, p]) => s + p.length, 0)).toBe(13)
    for (const [kod, polozky] of nove) {
      const firmy = predNaplnenim.polozky.filter((p) => p.modulKod === kod)
      for (const p of polozky) {
        const x = await polozka(kod, p.nazov)
        expect(x, p.nazov).toMatchObject({ mj: p.mj, sekcia: p.sekcia, udaje: p.udaje ?? {}, vlastnaPrirazka: null, aktivna: true })
        expect(firmy.some((f) => f.sekcia === p.sekcia), p.nazov).toBe(true)
        expect(x.poradie, p.nazov).toBeGreaterThan(Math.max(...firmy.map((f) => f.poradie)))
        const c = await ceny([x.id])
        expect(c, p.nazov).toMatchObject([{ nakupMj: Number(p.cena.nakup).toFixed(4), predajMj: Number(p.cena.predaj).toFixed(4), zdroj: 'rucne', zdrojPopis: POPIS_PRIKLADU_CENY, cennikovaCena: null }])
      }
    }
  })

  it('vlastné prirážky presne podľa §2.5; sedačka (cenníková cena s rabatom) a položky, ktoré sedia s prirážkou modulu, bez nej', async () => {
    const prirazky = Object.fromEntries((await polozkyModulov()).filter((p) => p.vlastnaPrirazka !== null).map((p) => [`${p.modulKod}: ${p.nazov}`, p.vlastnaPrirazka]))
    expect(prirazky).toEqual({
      'kovovyroba: HÁČIKY': '0.1500000000',
      'vstavany-nabytok: Montáž, vynáška a doprava': '0.0000000000',
      'calunenie: Doprava BB-BS-BB (2x100km)': '0.0000000000',
      'mobiliar: Stolička jedálenská – Melody Chair 361-Dote': '0.4701986755',
      'mobiliar: Koľajnice – Kovová koľajnica Giada 2 exkluziv': '0.2000000000',
      'mobiliar: Tapety – Marbug EARTH 99112': '0.1764705882',
    })
    const sira = await polozka('mobiliar', 'Sedačka dvojboký modul + otoman – Sira')
    expect(await ceny([sira.id])).toMatchObject([{ cennikovaCena: '2142.0000', rabat: '0.1500000000' }])
  })

  it('existujúce položky a ceny firmy bez zmeny (aj 6 položiek Blanco bez ceny); revízia 1 a ukazovateľ; odporúčania 06 z 13 aj z 03', async () => {
    const po = await polozkyModulov()
    const zaklad = (p: (typeof po)[number]) => ({ nazov: p.nazov, mj: p.mj, modulKod: p.modulKod, sekcia: p.sekcia, poradie: p.poradie, udaje: p.udaje, aktivna: p.aktivna })
    for (const p of predNaplnenim.polozky) expect(zaklad(po.find((y) => y.id === p.id)!), p.nazov).toEqual(zaklad(p))
    expect(await ceny(predNaplnenim.polozky.map((p) => p.id))).toEqual(predNaplnenim.ceny)
    // vybavenie kuchynskej linky (drezy, batérie, koše) bez ceny ostáva v cenníku 13, definícia ho nepoužije
    const bezCeny = predNaplnenim.polozky.filter((p) => !predNaplnenim.ceny.some((c) => c.katalogPolozkaId === p.id))
    expect(bezCeny.every((p) => p.modulKod === 'vstavany-nabytok')).toBe(true)
    expect(bezCeny.map((p) => p.nazov.split(' ')[0]).sort()).toEqual(['BATÉRIA', 'BATÉRIA', 'DREZ', 'DREZ', 'KOŠOVÝ', 'KOŠOVÝ'])
    expect(bezCeny.every((p) => po.find((y) => y.id === p.id)!.vlastnaPrirazka === null)).toBe(true)
    const revizie = await db().select().from(konfiguratorDefinicia).where(inArray(konfiguratorDefinicia.modulKod, [...KODY_VYROBKOV]))
    expect(revizie.map((r) => [r.modulKod, r.revizia]).sort()).toEqual(KODY_VYROBKOV.map((k) => [k, 1]).sort())
    const moduly = await db().select().from(nastavenieModulu).where(inArray(nastavenieModulu.modulKod, [...KODY_VYROBKOV]))
    expect(moduly.every((x) => revizie.some((r) => r.id === x.definiciaId))).toBe(true)
    const d06 = (await definiciaModulu('kamenarstvo')).definicia
    expect(d06.kroky[0]!.odporucania.map((o) => o.zKonfiguratora?.modul)).toEqual(['vstavany-nabytok', 'zdravotechnika'])
    // definícia z databázy odkazuje na položky firmy a nové položky podľa názvu
    const d13 = (await definiciaModulu('vstavany-nabytok')).definicia
    expect(overDefiniciu(d13).ok).toBe(true)
    const ids = katalogyDefinicie(d13)
    const nazvy = po.filter((p) => ids.includes(p.id)).map((p) => p.nazov)
    expect(nazvy).toHaveLength(19)
    expect(nazvy.some((n) => n.includes('BLANCO'))).toBe(false)
  })
})

describe('kontrola Excelu nad vzorovou zákazkou (K1)', () => {
  /** Pôvodné položky modulu vzoru: predaj a náklad (engine) a ich počet. */
  async function vzorModulu(kod: KodVyrobku) {
    const r = (await vzor()).rozpocet
    const m = vypocitajZakazku(r).moduly[kod]!
    return { predaj: m.predaj.zaokruhlene, naklad: m.naklad.zaokruhlene, prirazka: r.moduly.find((x) => x.kod === kod)!.prirazka, miestnosti: r.miestnosti, pocet: r.moduly.find((x) => x.kod === kod)!.polozky.length }
  }
  const odhad = async (kod: KodVyrobku, dlazdice: Record<string, Vyskyt[]>) => {
    const z = await vzorModulu(kod)
    const { definicia, konfig } = await konfigZDb(kod, dlazdice)
    const o = odhadVolieb({ definicia, konfig, miestnosti: z.miestnosti, vypocet: V, zdroje: {}, prirazka: z.prirazka, sadzbaDph: '0.23' })
    return { o, z }
  }

  it('06 SIRIUS SOLID 242,00 € · 08 háčiky 11, zrkadlo, rám 574,65 € · 15 posteľ a 200 km 500,00 € – predaj aj náklad = vzor', async () => {
    const e06 = await odhad('kamenarstvo', { umyvadlova: [vecV('u', { m5: 1 }, { ako: 'sirius' })] })
    const e08 = await odhad('kovovyroba', { haciky: [vecV('h', { m7: 6, m5: 5 })], zrkadlo: [vecV('z', { m5: 1 })], ram: [vecV('r', { m5: 1 })] })
    const e15 = await odhad('calunenie', { postel: [vecV('p', { m3: 1 })], doprava: [vyskytV('d')] })
    for (const [e, predaj, pocet] of [
      [e06, '242.00', 1],
      [e08, '574.65', 3],
      [e15, '500.00', 2],
    ] as const) {
      expect(e.o.generovanie.chyby).toEqual([])
      expect([e.o.predaj.zaokruhlene, e.o.naklad.zaokruhlene, e.o.pocetRiadkov, e.o.bezCeny]).toEqual([e.z.predaj, e.z.naklad, e.z.pocet, 0])
      expect(e.o.predaj.zaokruhlene).toBe(predaj)
      expect(e.o.pocetRiadkov).toBe(pocet)
    }
  })

  it('13 – 13 výrobkov voľbou z cenníka + montáž = 25 866,05 € (vzor 20 položiek, 6 Blanco bez ceny patrí do 12)', async () => {
    const e = await odhad('vstavany-nabytok', {
      linka: [vecV('l1', { m2: 1 }, { ako: 'k02' }), vecV('l2', {}, { ako: 'k11' }, 1)],
      satnik: [vecV('s1', { m3: 1 }, { ako: 'k06' }), vecV('s2', { m4: 1 }, { ako: 'k15' })],
      chodbova: [vecV('c1', { m7: 1 }, { ako: 'k01' }), vecV('c2', {}, { ako: 'k09' }, 1)],
      tv: [vecV('t1', { m1: 1 }, { ako: 'k04' }), vecV('t2', {}, { ako: 'k14' }, 1)],
      komoda: [vecV('k1', { m3: 1 }, { ako: 'k19' })],
      toaletny: [vecV('to', { m3: 1 }, { ako: 'k07' })],
      zastena: [vecV('z1', { m3: 1 }, { ako: 'k16' }), vecV('z2', { m1: 1 }, { ako: 'k17' }), vecV('z3', { m4: 1 }, { ako: 'k18' })],
      montaz: [vyskytV('mo')],
    })
    expect([e.o.predaj.zaokruhlene, e.o.naklad.zaokruhlene]).toEqual([e.z.predaj, e.z.naklad])
    expect([e.o.predaj.zaokruhlene, e.o.pocetRiadkov, e.z.pocet]).toEqual(['25866.05', 14, 20])
  })

  it('16 – 10 položiek vzoru (koľajnice 2 × 3,18 m, tapety Obývačka + Kuchyňa 3,4 m = 4 rol, doprava koberca) = 5 226,24 €', async () => {
    const e = await odhad('mobiliar', {
      sedacka: [vecV('se', { m1: 1 }, { vyrobok: 'sira' })],
      stolik: [vecV('st', { m1: 1 }, { vyrobok: 'claris' })],
      koberec: [vecV('ko', { m1: 1 }, { vyrobok: 'focus' }, 0, { sucasti: { doprava: { zapnuta: true } } })],
      tv: [vecV('tv', { m1: 1 }, { vyrobok: 'alza' })],
      stol: [vecV('so', { m2: 1 }, { vyrobok: 'schickeria' })],
      stolicky: [vecV('sc', { m2: 4 }, { vyrobok: 'melody' })],
      kolajnice: [vecV('kj', { m1: 1, m3: 1 }, { vyrobok: 'giada', dlzka: '3.18' })],
      tapety: [vyskytV('ta', { parametre: { rozsah: 'jedna', stena: '3.4', tapeta: 'marburg' }, miestnosti: ['m1', 'm2'] })],
      montaz: [vyskytV('mo')],
    })
    expect([e.o.predaj.zaokruhlene, e.o.naklad.zaokruhlene, e.o.pocetRiadkov]).toEqual([e.z.predaj, e.z.naklad, 10])
    expect(e.o.predaj.zaokruhlene).toBe('5226.24')
  })

  it('štart nad vzorovou zákazkou (Chodba bez značky chodba): háčiky iba do kúpeľne – 3 × 7,59 = 22,77 €', async () => {
    const z = await vzorModulu('kovovyroba')
    const { definicia, konfig } = await konfigZDb('kovovyroba', {})
    const p = pridajZoStartu(definicia, definicia.rychleStarty[0]!, konfig, z.miestnosti, V, idVyskytov('s'))
    const o = odhadVolieb({ definicia, konfig: p.konfig, miestnosti: z.miestnosti, vypocet: V, zdroje: {}, prirazka: z.prirazka })
    expect([o.generovanie.riadky.map((r) => r.predmet), o.predaj.zaokruhlene]).toEqual([['HÁČIKY – Kúpeľňa 3×'], '22.77'])
  })
})

describe('druhé naplnenie a zmena firmy', () => {
  it('druhé naplnenie nič nezmení', async () => {
    const pred = await snimka()
    const v = await naplnSpravu(db(), { register: REGISTER })
    expect(v.moduly).toEqual({})
    expect(popisNaplnenia(v)).toEqual(['Nič nebolo treba doplniť.'])
    expect(await snimka()).toEqual(pred)
  })

  it('nové naplnenie modulu bez revízie (Admin zmenil cenu príkladu): položku nezaloží znova a cenu neprepíše', async () => {
    const doska = await polozka('kamenarstvo', NOVE_POLOZKY_06[0]!.nazov)
    await db().update(katalogCena).set({ predajMj: '399.0000' }).where(eq(katalogCena.katalogPolozkaId, doska.id))
    const { id } = await definiciaModulu('kamenarstvo')
    await db().update(nastavenieModulu).set({ definiciaId: null }).where(eq(nastavenieModulu.modulKod, 'kamenarstvo'))
    await db().delete(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, id))
    const v = await naplnSpravu(db(), { register: REGISTER })
    // predaj 399 ≠ nákup × 1,1 → položka dostane vlastnú prirážku podľa predaja firmy (predaj z cenníka)
    expect(v.moduly).toEqual({ kamenarstvo: { novePolozky: 0, cenyPrikladu: 0, cenyFirmy: 0, vlastnePrirazky: 1, doplneneMj: 0, znackySablon: 0, chybajucePolozky: [], vynechane: [] } })
    expect(await ceny([doska.id])).toMatchObject([{ nakupMj: '330.0000', predajMj: '399.0000' }])
    expect((await polozka('kamenarstvo', NOVE_POLOZKY_06[0]!.nazov)).vlastnaPrirazka).toBe('0.2090909091')
    expect(await db().select().from(katalogPolozka).where(eq(katalogPolozka.nazov, NOVE_POLOZKY_06[0]!.nazov))).toHaveLength(1)
  })
})

describe('voľby v zákazke zo vzoru (strážca, pôvodné položky) – revízie sa tým stanú použité', () => {
  it('všetky rýchle štarty každého modulu sa uložia jednou dávkou; pôvodné položky vzoru ostanú, suma modulu = pôvodné + generované', async () => {
    const kto = (await zalozTestovacieho('rozpoctar')).id
    const zakazkaId = (await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'D4 výrobky' }, kto))).zakazkaId
    for (const kod of KODY_VYROBKOV) {
      const s = (await nacitajVerziu(db(), (await poslednaVerzia(db(), zakazkaId))!.id)) as NacitanaVerzia
      const { id, definicia } = await definiciaModulu(kod)
      const { ceny: snimkaCien } = await cenyKatalogovDb(db(), katalogyDefinicie(definicia))
      let konfig: KonfigModulu = { definiciaId: id, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: snimkaCien }
      for (const st of definicia.rychleStarty) konfig = pridajZoStartu(definicia, st, konfig, s.rozpocet.miestnosti, s.rozpocet.vypocetMiestnosti, () => crypto.randomUUID()).konfig
      const ops = operacieKonfiguratora(s.rozpocet, { [id]: definicia }, { modul: kod, konfig }, () => crypto.randomUUID(), { ceny: snimkaCien })
      const v = await ulozDavkuDb(
        db(),
        { id: crypto.randomUUID(), verziaRozpoctuId: s.verzia.id, operacie: ops, ocakavaneVerzie: Object.fromEntries(dotknuteEntity(ops).map((k) => [k, s.verzieRiadkov[k] ?? null])), zdroj: 'rucne', spatZnova: null, navrhId: null },
        kto,
      )
      expect(v.ok ? 'ok' : `${v.dovod} ${'sprava' in v ? v.sprava : ''}`, kod).toBe('ok')
      const po = (await nacitajVerziu(db(), (await poslednaVerzia(db(), zakazkaId))!.id)) as NacitanaVerzia
      const m = po.rozpocet.moduly.find((x) => x.kod === kod)!
      const povodne = s.rozpocet.moduly.find((x) => x.kod === kod)!.polozky
      const generovane = m.polozky.filter((p) => p.konfigKluc !== null)
      expect(m.polozky.filter((p) => p.konfigKluc === null), kod).toEqual(povodne.filter((p) => p.konfigKluc === null))
      expect(generovane.length, kod).toBeGreaterThan(0)
      const o = odhadVolieb({ definicia, konfig: m.konfig!, miestnosti: po.rozpocet.miestnosti, vypocet: po.rozpocet.vypocetMiestnosti, zdroje: {}, prirazka: m.prirazka })
      expect(generovane.length, kod).toBe(o.generovanie.riadky.length)
    }
  })
})
