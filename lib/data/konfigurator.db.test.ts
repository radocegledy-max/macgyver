/**
 * Dynamický konfigurátor nad testovacou DB: seed definície 01 a 02 (dvakrát), uloženie volieb a miestností, audit po
 * dlaždiciach, strážca, konflikt, kópia verzie, nemennosť revízie, miestnosti „v novej zákazke“.
 */
import { and, eq, sql } from 'drizzle-orm'
import { beforeAll, describe, expect, it } from 'vitest'
import { zalozTestovacieho } from '@/lib/auth/testy/pomocky'
import { db } from '@/lib/db/klient'
import { auditLog, katalogCena, katalogPolozka, konfiguratorDefinicia, mernaJednotka, miestnost, modul, nastavenia, nastavenieModulu, polozka, sablonaMiestnosti, verziaRozpoctu } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import type { Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { odhadVolieb } from '@/lib/kalkulacia/konfigurator/odhad'
import { konfigZRychlehoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { katalogyDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { zdrojeGenerovania } from '@/lib/kalkulacia/konfigurator/praca'
import { CENY_PRIKLADU_02, MJ_BALENI_02, NOVE_POLOZKY_02 } from './jadro/definicie/stavba-material'
import { CHYBA_GENEROVANEHO } from '@/lib/konfigurator/dynamicky/overenie'
import { operacieKonfiguratora, zosuladModul, type ZmenaKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { dotknuteEntity, novaPolozka, type Davka, type Operacia, type VysledokUlozenia } from '@/lib/operacie'
import { citajSubor } from '@/lib/testy/data'
import { porovnajRozpocty } from './porovnanie'
import { jsonbAkoText } from './jadro/audit'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajDefinicie, nacitajRevizie, POPIS_PRIKLADU_CENY, sablonaMiestnostiDb } from './jadro/definicie'
import { naplnSpravu } from './jadro/naplnenie-spravy'
import { doplnMjPoloziek, mjPoloziekDefinicie, prazdnyVysledokDefinicii, type Zaznam } from './jadro/definicie-seed'
import { rozpocetZRiadkov } from './jadro/prevod'
import { nacitajVerziu, riadkySKlucmi, type NacitanaVerzia } from './jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from './jadro/seed'
import { ulozDavkuDb } from './jadro/ukladanie'
import { novaVerziaDb, poslednaVerzia, VZOR_ZAKAZKA_ID, zalozPrazdnuZakazkuDb, zalozZakazkuZoVzoruDb } from './jadro/zakazky'

let eva: string
let jan: string
let definiciaId: string
let definicia: DefiniciaKonfiguratora

async function stavZakazky(zakazkaId: string): Promise<NacitanaVerzia> {
  const v = await poslednaVerzia(db(), zakazkaId)
  return (await nacitajVerziu(db(), (v as { id: string }).id)) as NacitanaVerzia
}

function davka(s: NacitanaVerzia, operacie: Operacia[]): Davka {
  return {
    id: crypto.randomUUID(),
    verziaRozpoctuId: s.verzia.id,
    operacie,
    ocakavaneVerzie: Object.fromEntries(dotknuteEntity(operacie).map((k) => [k, s.verzieRiadkov[k] ?? null])),
    zdroj: 'rucne',
    spatZnova: null,
    navrhId: null,
  }
}

function ok(v: VysledokUlozenia) {
  if (!v.ok) throw new Error(`Očakávané ok, prišlo ${v.dovod}: ${'sprava' in v ? v.sprava : v.entita}`)
  return v
}

const stavba = (r: Rozpocet) => r.moduly.find((m) => m.kod === 'stavba-praca') as Rozpocet['moduly'][number]

/** Úplná dávka kliknutia (zosúladenie s cenami cenníka) uložená za používateľa. */
async function klik(zakazkaId: string, zmena: ZmenaKonfiguratora, kto = eva): Promise<{ vysledok: VysledokUlozenia; davka: Davka }> {
  const s = await stavZakazky(zakazkaId)
  const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(definicia))
  const ops = operacieKonfiguratora(s.rozpocet, { [definiciaId]: definicia }, zmena, () => crypto.randomUUID(), { ceny })
  const d = davka(s, ops)
  return { vysledok: await ulozDavkuDb(db(), d, kto), davka: d }
}

function prazdny(): KonfigModulu {
  return { definiciaId, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
}

function kompletna(r: Rozpocet, konfig: KonfigModulu = prazdny()): KonfigModulu {
  return konfigZRychlehoStartu(definicia, definicia.rychleStarty[0]!, konfig, r.miestnosti, r.vypocetMiestnosti, () => crypto.randomUUID())
}

beforeAll(async () => {
  await vycistiDatabazu()
  eva = (await zalozTestovacieho('rozpoctar')).id
  jan = (await zalozTestovacieho('rozpoctar')).id
  await db().execute(sql`update pouzivatel set meno = 'Eva Nováková' where id = ${eva}`)
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
})

describe('seed definície 01 (naplnSpravu)', () => {
  it('prvé naplnenie: revízia 1, 16 položiek „príklad“, šablóny a 7 miestností vzoru; súčty vzoru sa nezmenia', async () => {
    const predtym = vypocitajZakazku((await stavZakazky(VZOR_ZAKAZKA_ID)).rozpocet).predaj.zaokruhlene
    const v1 = await naplnSpravu(db())
    expect(v1.definicie).toMatchObject({ definicia: true, novePolozky: 16, chybajucePolozky: [], miestnostiVzoru: 7 })
    expect(v1.definicie.sablonyMiestnosti.nove).toBe(9)
    const aktivne = await aktivneDefinicieDb(db())
    definiciaId = aktivne['stavba-praca'] as string
    // 01 a nad ňou 02 Stavba – materiál
    expect(Object.keys(aktivne).sort()).toEqual(['stavba-material', 'stavba-praca'])
    const revizia = (await nacitajRevizie(db(), [definiciaId])).get(definiciaId)
    expect(revizia).toMatchObject({ modulKod: 'stavba-praca', revizia: 1 })
    definicia = revizia!.definicia
    expect(overDefiniciu(definicia).ok).toBe(true)
    const priklady = await db()
      .select({ nazov: katalogPolozka.nazov, nakup: katalogCena.nakupMj, zdroj: katalogCena.zdroj, popis: katalogCena.zdrojPopis })
      .from(katalogCena)
      .innerJoin(katalogPolozka, eq(katalogPolozka.id, katalogCena.katalogPolozkaId))
      .where(and(eq(katalogCena.zdrojPopis, POPIS_PRIKLADU_CENY), eq(katalogPolozka.modulKod, 'stavba-praca')))
    expect(priklady).toHaveLength(16)
    expect(priklady.find((p) => p.nazov === 'Pokládka dlažby – formát do 90 cm')).toMatchObject({ nakup: '38.3300', zdroj: 'rucne' })
    const vzor = await stavZakazky(VZOR_ZAKAZKA_ID)
    expect(vzor.rozpocet.miestnosti.map((m) => [m.kod, m.nazov, m.dlzka, m.sirka, m.vyska, m.dvere, m.okna])).toEqual([
      ['m1', 'Obývačka', '5.2', '4.2', null, 2, 1],
      ['m2', 'Kuchyňa', '3.4', '2.8', null, 1, 1],
      ['m3', 'Spálňa', '4', '3.4', null, 1, 1],
      ['m4', 'Detská izba', '3.6', '3', null, 1, 1],
      ['m5', 'Kúpeľňa', '2.4', '1.8', null, 1, 0],
      ['m6', 'WC', '1.5', '0.9', null, 1, 0],
      ['m7', 'Chodba', '5', '1.4', null, 5, 0],
    ])
    expect(vypocitajZakazku(vzor.rozpocet).predaj.zaokruhlene).toBe(predtym)
    expect(stavba(vzor.rozpocet).konfig).toBeNull()
    expect(vzor.rozpocet.moduly.find((m) => m.kod === 'stavba-material')?.konfig).toBeNull()
  })

  it('definícia 02 nad 01: revízia 1, 5 nových položiek, 40 príkladov iba bez ceny (cena firmy ostane), 7 MJ balení', async () => {
    const aktivne = await aktivneDefinicieDb(db(), ['stavba-material'])
    const r02 = (await nacitajRevizie(db(), [aktivne['stavba-material'] as string])).get(aktivne['stavba-material'] as string)
    expect(r02).toMatchObject({ modulKod: 'stavba-material', revizia: 1 })
    expect(overDefiniciu(r02!.definicia, { zdroje: { 'stavba-praca': definicia } }).ok).toBe(true)
    expect(r02!.definicia.kroky.map((k) => [k.id, k.dlazdice.length])).toEqual([
      ['buranie', 1],
      ['murovanie', 5],
      ['podlahy', 1],
      ['obklady', 2],
      ['malovanie', 3],
      ['ostatne', 8],
    ])
    const polozky02 = await db()
      .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, mj: katalogPolozka.mj, sekcia: katalogPolozka.sekcia })
      .from(katalogPolozka)
      .where(eq(katalogPolozka.modulKod, 'stavba-material'))
    expect(polozky02).toHaveLength(53 + 5)
    for (const n of NOVE_POLOZKY_02) expect(polozky02.find((p) => p.nazov === n.nazov)).toMatchObject({ mj: n.mj, sekcia: 'Materiál stavebný' })
    const ceny02 = await db()
      .select({ nazov: katalogPolozka.nazov, nakup: katalogCena.nakupMj, popis: katalogCena.zdrojPopis })
      .from(katalogCena)
      .innerJoin(katalogPolozka, eq(katalogPolozka.id, katalogCena.katalogPolozkaId))
      .where(eq(katalogPolozka.modulKod, 'stavba-material'))
    const priklady = ceny02.filter((c) => c.popis === POPIS_PRIKLADU_CENY)
    expect(priklady.map((c) => c.nazov).sort()).toEqual([...Object.keys(CENY_PRIKLADU_02), ...NOVE_POLOZKY_02.map((p) => p.nazov)].sort())
    expect(priklady).toHaveLength(40)
    // predaj z ukážky ÷ (1 + prirážka 02 = 10 %), na desaťcenty: 13,90 ÷ 1,1 = 12,636 → 12,60 (predaj 13,86 €)
    expect(priklady.find((c) => c.nazov === 'Lepidlo S-line LFLEX20 flex')?.nakup).toBe('12.6000')
    expect(priklady.find((c) => c.nazov === 'YTONG 150')?.nakup).toBe('3.4000')
    // cena firmy sa neprepíše; položky bez ceny v ukážke ostanú bez ceny
    expect(ceny02.filter((c) => c.nazov === 'YTONG 50' || c.nazov === 'YTONG 100').map((c) => [c.nazov, c.nakup, c.popis === POPIS_PRIKLADU_CENY])).toEqual(
      expect.arrayContaining([
        ['YTONG 50', '1.8460', false],
        ['YTONG 100', '2.5000', false],
      ]),
    )
    expect(ceny02.filter((c) => c.nazov === 'YTONG 50' || c.nazov === 'YTONG 100')).toHaveLength(2)
    expect(ceny02.filter((c) => ['Vodoinštalačný materiál', 'Kurenársky materiál', 'Zrkadlo Float s opracovaním'].includes(c.nazov))).toEqual([])
    const mj = (await db().select({ z: mernaJednotka.znacka }).from(mernaJednotka)).map((x) => x.z)
    expect(mj).toEqual(expect.arrayContaining([...MJ_BALENI_02]))
    expect(MJ_BALENI_02).toHaveLength(7)
  })

  it('položky cenníka 02 bez mernej jednotky dostanú MJ riadku materiálu; vyplnená MJ firmy sa neprepíše', async () => {
    const aktivne = await aktivneDefinicieDb(db(), ['stavba-material'])
    const def02 = (await nacitajRevizie(db(), [aktivne['stavba-material'] as string])).get(aktivne['stavba-material'] as string)!.definicia
    const mjPodla = async (nazvy: readonly string[]) => {
      const r = await db().select({ nazov: katalogPolozka.nazov, mj: katalogPolozka.mj }).from(katalogPolozka).where(eq(katalogPolozka.modulKod, 'stavba-material'))
      return nazvy.map((n) => [n, r.find((p) => p.nazov === n)?.mj])
    }
    // seed: cena sa zadáva za balenie, v ktorom riadok materiálu počíta
    expect(await mjPodla(['Penetrácia hĺbková', 'Omietka sádrová', 'SDK Rigips biely', 'Stierka hydroizolačná', 'Vrtáky', 'Zrkadlo Float s opracovaním', 'YTONG 50'])).toEqual([
      ['Penetrácia hĺbková', 'kanister'],
      ['Omietka sádrová', 'vrece'],
      ['SDK Rigips biely', 'platňa'],
      ['Stierka hydroizolačná', 'vedro'],
      ['Vrtáky', 'sada'],
      ['Zrkadlo Float s opracovaním', 'm²'],
      ['YTONG 50', 'ks'],
    ])
    // položky, ktoré definícia nepoužíva, ostali bez zmeny
    const pouzite = mjPoloziekDefinicie(def02)
    const vsetky = await db().select({ id: katalogPolozka.id, mj: katalogPolozka.mj }).from(katalogPolozka).where(eq(katalogPolozka.modulKod, 'stavba-material'))
    expect(vsetky.filter((p) => pouzite.has(p.id)).every((p) => p.mj !== '')).toBe(true)
    expect(vsetky.filter((p) => !pouzite.has(p.id) && p.mj === '').length).toBeGreaterThan(0)
    const [auditMj] = (await db().execute<{ n: number }>(sql`select count(*)::int n from audit_log where entita = 'katalog_polozka' and pole = 'mj' and zdroj = 'system'`)).rows
    expect(auditMj?.n).toBe(38)

    // vyplnená MJ firmy (cena za liter) ostane, prázdna sa doplní; druhé volanie nič nezmení
    const nastav = (nazov: string, mj: string) => db().update(katalogPolozka).set({ mj }).where(and(eq(katalogPolozka.modulKod, 'stavba-material'), eq(katalogPolozka.nazov, nazov)))
    await nastav('Penetrácia hĺbková', 'l')
    await nastav('Omietka sádrová', '')
    const zaznamy: unknown[][] = []
    const zaznam: Zaznam = (entita, entitaId, pole, stara, nova) => {
      zaznamy.push([entita, pole, stara, nova])
      return { entita, entitaId, pole } as ReturnType<Zaznam>
    }
    expect(await doplnMjPoloziek(db(), def02, [], zaznam, null)).toBe(1)
    expect(zaznamy).toEqual([['katalog_polozka', 'mj', '', 'vrece']])
    expect(await mjPodla(['Penetrácia hĺbková', 'Omietka sádrová'])).toEqual([
      ['Penetrácia hĺbková', 'l'],
      ['Omietka sádrová', 'vrece'],
    ])
    expect(await doplnMjPoloziek(db(), def02, [], zaznam, null)).toBe(0)
    await nastav('Penetrácia hĺbková', 'kanister')
  })

  it('druhé naplnenie nič nezmení (definícia, cenník, šablóny, miestnosti vzoru)', async () => {
    const pocty = async () => {
      const [r] = (
        await db().execute<{ d: number; k: number; c: number; s: string; m: number }>(sql`
          select (select count(*)::int from konfigurator_definicia) d, (select count(*)::int from katalog_polozka) k,
                 (select count(*)::int from katalog_cena) c,
                 (select string_agg(kod || ':' || array_to_string(znacky, ',') || ':' || coalesce(dlzka::text, ''), '|' order by kod) from sablona_miestnosti) s,
                 (select count(*)::int from miestnost) m`)
      ).rows
      return r
    }
    const pred = await pocty()
    const v2 = await naplnSpravu(db())
    expect(v2.definicie).toEqual(prazdnyVysledokDefinicii())
    expect(v2.merneJednotky).toBe(0)
    expect(await pocty()).toEqual(pred)
  })

  it('generátor nad definíciou a cenníkom z DB dá kontrolné sumy (Kompletná rekonštrukcia)', async () => {
    const vzor = await stavZakazky(VZOR_ZAKAZKA_ID)
    const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(definicia))
    const o = odhadVolieb({ definicia, konfig: { ...kompletna(vzor.rozpocet), ceny }, miestnosti: vzor.rozpocet.miestnosti, vypocet: vzor.rozpocet.vypocetMiestnosti, zdroje: {}, prirazka: '0.2' })
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([30, 2, '11478.86'])
    expect(Object.values(ceny).filter((c) => c.priklad)).toHaveLength(16)
  })

  it('generátor 02 nad definíciami a cenníkom z DB dá zlatú sadu (Kompletná rekonštrukcia → Materiál ku všetkým prácam)', async () => {
    const vzor = await stavZakazky(VZOR_ZAKAZKA_ID)
    const id02 = (await aktivneDefinicieDb(db(), ['stavba-material']))['stavba-material'] as string
    const def02 = (await nacitajDefinicie(db(), [id02]))[id02]!
    const ceny01 = (await cenyKatalogovDb(db(), katalogyDefinicie(definicia))).ceny
    const ceny02 = (await cenyKatalogovDb(db(), katalogyDefinicie(def02))).ceny
    const k01 = { ...kompletna(vzor.rozpocet), ceny: ceny01 }
    const r = { moduly: [{ kod: 'stavba-praca', zapnuty: true, konfig: k01 }] } as unknown as Rozpocet
    const zdroje = zdrojeGenerovania(r, { [definiciaId]: definicia }, def02)
    const prazdne02 = { definiciaId: id02, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: ceny02 }
    const k02 = konfigZRychlehoStartu(def02, def02.rychleStarty[0]!, prazdne02, vzor.rozpocet.miestnosti, vzor.rozpocet.vypocetMiestnosti, () => crypto.randomUUID(), zdroje)
    const o = odhadVolieb({ definicia: def02, konfig: k02, miestnosti: vzor.rozpocet.miestnosti, vypocet: vzor.rozpocet.vypocetMiestnosti, zdroje, prirazka: '0.1' })
    expect(o.generovanie.chyby).toEqual([])
    // rovnaké čísla ako jednotková zlatá sada (lib/kalkulacia/konfigurator/material.test.ts)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([21, 0, '1244.32'])
    expect(o.generovanie.riadky[1]?.predmet).toBe('Omietka sádrová – stierkovanie')
  })

  it('šablóna miestností a aktívne revízie', async () => {
    const s = await sablonaMiestnostiDb(db())
    expect(s.find((x) => x.nazov === 'Kúpeľňa')).toMatchObject({ kod: 'kupelna', dlzka: '2.4', sirka: '1.8', dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'], vNovejZakazke: false })
    expect(await aktivneDefinicieDb(db(), [])).toEqual({})
    expect(await aktivneDefinicieDb(db(), ['stavba-praca', 'podlaha'])).toEqual({ 'stavba-praca': definiciaId })
    expect(await cenyKatalogovDb(db(), [])).toEqual({ ceny: {}, polozky: {} })
    expect(await nacitajDefinicie(db(), [])).toEqual({})
  })
})

describe('uloženie volieb a miestností', () => {
  let zakazkaId: string
  let prvaDavka: Davka

  it('prvý klik v zákazke zo vzoru: voľby + 30 generovaných riadkov, pôvodné položky ostanú; zosúladenie potom 0', async () => {
    zakazkaId = (await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'K7 voľby' }, eva))).zakazkaId
    const s0 = await stavZakazky(zakazkaId)
    const povodne = stavba(s0.rozpocet).polozky.length
    expect(s0.rozpocet.miestnosti).toHaveLength(7)
    const { vysledok, davka: d } = await klik(zakazkaId, { modul: 'stavba-praca', konfig: kompletna(s0.rozpocet) })
    ok(vysledok)
    prvaDavka = d
    const s1 = await stavZakazky(zakazkaId)
    const m = stavba(s1.rozpocet)
    expect(m.konfig?.definiciaId).toBe(definiciaId)
    expect(m.polozky.filter((p) => p.konfigKluc !== null)).toHaveLength(30)
    expect(m.polozky.filter((p) => p.konfigKluc === null)).toHaveLength(povodne)
    expect(zosuladModul(s1.rozpocet, { [definiciaId]: definicia }, 'stavba-praca', () => crypto.randomUUID())).toEqual([])
    // stĺpce v DB: definicia_id + volby (bez definiciaId), konfig_kluc
    const [riadok] = await db().select({ d: modul.definiciaId, v: modul.volby }).from(modul).where(and(eq(modul.verziaId, s1.verzia.id), eq(modul.kod, 'stavba-praca')))
    expect(riadok?.d).toBe(definiciaId)
    expect(riadok?.v).not.toHaveProperty('definiciaId')
  })

  it('audit volieb po dlaždiciach (nie celý dokument), generované riadky ako položky', async () => {
    const audit = await db()
      .select({ entita: auditLog.entita, entitaId: auditLog.entitaId, pole: auditLog.pole, nova: jsonbAkoText(auditLog.novaHodnota) })
      .from(auditLog)
      .where(eq(auditLog.davkaId, prvaDavka.id))
    const konfig = audit.filter((a) => a.entita === 'konfig')
    expect(konfig.filter((a) => a.pole === 'definiciaId')).toEqual([{ entita: 'konfig', entitaId: 'stavba-praca', pole: 'definiciaId', nova: JSON.stringify(definiciaId) }])
    const dlazdice = konfig.filter((a) => a.pole === 'dlazdica').map((a) => a.entitaId)
    expect(dlazdice).toHaveLength(18)
    expect(dlazdice).toContain('stavba-praca/malba')
    expect(konfig.filter((a) => a.pole === 'cena').length).toBeGreaterThan(20)
    expect(audit.filter((a) => a.entita === 'modul')).toEqual([])
    expect(audit.filter((a) => a.entita === 'polozka' && a.pole === null)).toHaveLength(30)
    expect(Math.max(...konfig.map((a) => (a.nova ?? '').length))).toBeLessThan(3000)
  })

  it('zmena miestnosti prepočíta riadky (jedna dávka); pridanie a odobratie miestnosti', async () => {
    ok((await klik(zakazkaId, { miestnosti: [{ typ: 'miestnost.uprav', kod: 'm5', zmeny: { dlzka: '3' } }] })).vysledok)
    const s = await stavZakazky(zakazkaId)
    expect(s.rozpocet.miestnosti.find((m) => m.kod === 'm5')?.dlzka).toBe('3')
    const dlazba = stavba(s.rozpocet).polozky.find((p) => p.predmet.startsWith('Pokládka dlažby'))
    expect(dlazba?.mnozstvo).toBe('16.27')
    ok(
      (
        await klik(zakazkaId, {
          miestnosti: [{ typ: 'miestnost.pridaj', miestnost: { kod: 'm8', nazov: 'Komora', dlzka: '2', sirka: '1.5', vyska: null, dvere: 1, okna: 0, znacky: [] } }],
        })
      ).vysledok,
    )
    ok((await klik(zakazkaId, { miestnosti: [{ typ: 'miestnost.odstran', kod: 'm8' }] })).vysledok)
    expect((await stavZakazky(zakazkaId)).rozpocet.miestnosti.map((m) => m.kod)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'])
    const audit = await db().select().from(auditLog).where(and(eq(auditLog.entita, 'miestnost'), eq(auditLog.entitaId, 'm8')))
    expect(audit.map((a) => [a.pole, a.staraHodnota === null, a.novaHodnota === null])).toEqual([
      [null, true, false],
      [null, false, true],
    ])
  })

  it('strážca: odmietne úpravu a falošný kľúč; dovolí poznámky a prvý klik v module s pôvodnými položkami', async () => {
    const s = await stavZakazky(zakazkaId)
    const gen = stavba(s.rozpocet).polozky.find((p) => p.konfigKluc !== null)!
    const neplatne = async (ops: Operacia[]) => ulozDavkuDb(db(), davka(s, ops), eva)
    expect(await neplatne([{ typ: 'polozka.uprav', modul: 'stavba-praca', id: gen.id, zmeny: { predmet: 'Iný' } }])).toEqual({ ok: false, dovod: 'neplatne', sprava: CHYBA_GENEROVANEHO })
    expect(await neplatne([{ typ: 'polozka.odstran', modul: 'stavba-praca', id: gen.id }])).toEqual({ ok: false, dovod: 'neplatne', sprava: CHYBA_GENEROVANEHO })
    const falosna = novaPolozka(crypto.randomUUID(), { predmet: 'Falošná', konfigKluc: 'x:hl' })
    expect(await neplatne([{ typ: 'polozka.pridaj', modul: 'stavba-praca', sekciaId: gen.sekciaId, polozka: falosna }])).toMatchObject({ ok: false, sprava: CHYBA_GENEROVANEHO })
    const podlaha = s.rozpocet.moduly.find((m) => m.kod === 'podlaha')!
    expect(await neplatne([{ typ: 'polozka.pridaj', modul: 'podlaha', sekciaId: podlaha.sekcie[0]!.id, polozka: falosna }])).toMatchObject({ ok: false, sprava: CHYBA_GENEROVANEHO })
    ok(await ulozDavkuDb(db(), davka(s, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: gen.id, zmeny: { poznamka: 'Pre klienta', vykres: 'V-7' } }]), eva))
    // revízia, ktorá nie je aktívna, sa pri prvom kliku nepripne
    const [ina] = await db().insert(konfiguratorDefinicia).values({ modulKod: 'stavba-praca', revizia: 2, dokument: definicia as unknown as Record<string, unknown> }).returning()
    const novaZakazka = (await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'K7 strážca' }, eva))).zakazkaId
    const s2 = await stavZakazky(novaZakazka)
    expect(stavba(s2.rozpocet).polozky.length).toBeGreaterThan(40)
    expect(await ulozDavkuDb(db(), davka(s2, [{ typ: 'konfig.nastav', modul: 'stavba-praca', konfig: { ...prazdny(), definiciaId: ina!.id } }]), eva)).toMatchObject({
      ok: false,
      dovod: 'neplatne',
    })
    ok(await ulozDavkuDb(db(), davka(s2, [{ typ: 'konfig.nastav', modul: 'stavba-praca', konfig: prazdny() }]), eva))
    await db().delete(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, ina!.id))
  })

  it('konflikt dvoch používateľov na module (voľby sú v riadku modulu)', async () => {
    const s = await stavZakazky(zakazkaId)
    const konfig = stavba(s.rozpocet).konfig!
    const zmena = (k: KonfigModulu) => operacieKonfiguratora(s.rozpocet, { [definiciaId]: definicia }, { modul: 'stavba-praca', konfig: k }, () => crypto.randomUUID())
    const evina = zmena({ ...konfig, dlazdice: { ...konfig.dlazdice, garniza: { zapnuta: true, vyskyty: [{ id: crypto.randomUUID(), parametre: {}, miestnosti: [], vlastne: null, kusy: '2', rozmer: null, sucasti: {} }] } } })
    const janova = zmena({ ...konfig, dlazdice: { ...konfig.dlazdice, vesiak: { zapnuta: true, vyskyty: [{ id: crypto.randomUUID(), parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {} }] } } })
    ok(await ulozDavkuDb(db(), davka(s, evina), eva))
    const v = await ulozDavkuDb(db(), davka(s, janova), jan)
    expect(v).toMatchObject({ ok: false, dovod: 'konflikt', entita: 'modul:stavba-praca', kto: 'Eva Nováková' })
  })

  it('kópia verzie prenesie voľby, konfig_kluc, kluc, miestnosti s kódmi a vypocet_miestnosti; porovnanie bez zmien', async () => {
    const pred = await stavZakazky(zakazkaId)
    await db().execute(sql`update verzia_rozpoctu set vypocet_miestnosti = '{"plochaDveri":"1.7","plochaOkna":"1.8","sirkaDveri":"0.8","vyskaDveri":"2","vyskaMiestnosti":"2.7"}' where id = ${pred.verzia.id}`)
    const stara = await stavZakazky(zakazkaId)
    const nova = await db().transaction((tx) => novaVerziaDb(tx, zakazkaId, eva))
    const po = (await nacitajVerziu(db(), nova.id)) as NacitanaVerzia
    expect(stavba(po.rozpocet).konfig).toEqual(stavba(stara.rozpocet).konfig)
    expect(po.rozpocet.miestnosti).toEqual(stara.rozpocet.miestnosti)
    expect(po.rozpocet.vypocetMiestnosti).toEqual({ plochaDveri: '1.7', plochaOkna: '1.8', sirkaDveri: '0.8', vyskaDveri: '2', vyskaMiestnosti: '2.7' })
    const kluce = (n: NacitanaVerzia) => n.riadky.polozky.filter((p) => p.konfigKluc !== null).map((p) => `${p.konfigKluc}|${p.kluc}`).sort()
    expect(kluce(po)).toEqual(kluce(stara))
    const p = porovnajRozpocty(rozpocetZRiadkov(stara.verzia, riadkySKlucmi(stara.riadky)), rozpocetZRiadkov(po.verzia, riadkySKlucmi(po.riadky)))
    expect([p.polozky.pridane, p.polozky.odobrate, p.polozky.zmenene, p.sekcie.pridane, p.sekcie.odobrate]).toEqual([[], [], [], [], []])
    // nová verzia sa dá ďalej konfigurovať (rovnaké id výskytov a riadkov → polozka.uprav, nie nové riadky)
    ok((await klik(zakazkaId, { miestnosti: [{ typ: 'miestnost.uprav', kod: 'm1', zmeny: { dlzka: '6' } }] })).vysledok)
    const posledna = await stavZakazky(zakazkaId)
    expect(posledna.verzia.id).toBe(nova.id)
    expect(kluce(posledna)).toEqual(kluce(stara))
  })

  it('zákazka zo vzoru s voľbami prenesie voľby a miestnosti vzoru', async () => {
    const vzor = await stavZakazky(VZOR_ZAKAZKA_ID)
    ok((await klik(VZOR_ZAKAZKA_ID, { modul: 'stavba-praca', konfig: kompletna(vzor.rozpocet) })).vysledok)
    const vzor2 = await stavZakazky(VZOR_ZAKAZKA_ID)
    const kopia = await stavZakazky((await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'K7 kópia vzoru' }, eva))).zakazkaId)
    expect(stavba(kopia.rozpocet).konfig).toEqual(stavba(vzor2.rozpocet).konfig)
    expect(stavba(kopia.rozpocet).polozky.filter((p) => p.konfigKluc !== null).map((p) => p.konfigKluc).sort()).toEqual(
      stavba(vzor2.rozpocet).polozky.filter((p) => p.konfigKluc !== null).map((p) => p.konfigKluc).sort(),
    )
    expect(kopia.rozpocet.miestnosti).toEqual(vzor2.rozpocet.miestnosti)
  })
})

describe('revízia definície a nová zákazka', () => {
  it('revízia použitá v zákazke sa nedá zmeniť ani zmazať; nepoužitú áno', async () => {
    await expect(db().update(konfiguratorDefinicia).set({ format: 1 }).where(eq(konfiguratorDefinicia.id, definiciaId))).rejects.toThrow()
    await expect(db().delete(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, definiciaId))).rejects.toThrow()
    const chyba = await db()
      .execute(sql`update konfigurator_definicia set format = 1 where id = ${definiciaId}`)
      .catch((e: { cause?: { message?: string } }) => e.cause?.message ?? String(e))
    expect(chyba).toBe('Revízia 1 konfigurátora stavba-praca je použitá v zákazke a nedá sa meniť.')
    const [r] = await db().insert(konfiguratorDefinicia).values({ modulKod: 'stavba-praca', revizia: 3, dokument: {} }).returning()
    const [u] = await db().update(konfiguratorDefinicia).set({ dokument: { a: 1 } }).where(eq(konfiguratorDefinicia.id, r!.id)).returning()
    expect(u?.verziaRiadku).toBe(2)
    // dokument, ktorý neprejde schémou, sa pri načítaní vynechá
    expect((await nacitajRevizie(db(), [r!.id])).size).toBe(0)
    await db().delete(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, r!.id))
  })

  it('nová prázdna zákazka: miestnosti „v novej zákazke“ zo šablóny a konštanty výpočtu z Nastavení', async () => {
    await db().update(sablonaMiestnosti).set({ vNovejZakazke: true }).where(sql`${sablonaMiestnosti.nazov} in ('Kúpeľňa', 'WC')`)
    // riadok nastavení po čistení DB nemusí byť (TRUNCATE … CASCADE cez zmenil_id) – vloží sa
    const vlastny = { plochaDveri: '1.5', plochaOkna: '1.8', sirkaDveri: '0.9', vyskaDveri: '2', vyskaMiestnosti: '2.5' }
    await db().insert(nastavenia).values({ id: 1, vypocetMiestnosti: vlastny }).onConflictDoUpdate({ target: nastavenia.id, set: { vypocetMiestnosti: vlastny } })
    try {
      const z = await db().transaction((tx) => zalozPrazdnuZakazkuDb(tx, { nazov: 'K7 nová' }, eva))
      const s = (await nacitajVerziu(db(), z.verziaId)) as NacitanaVerzia
      expect(s.rozpocet.miestnosti).toEqual([
        { kod: 'm1', nazov: 'Kúpeľňa', poradie: 1, dlzka: '2.4', sirka: '1.8', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'] },
        { kod: 'm2', nazov: 'WC', poradie: 2, dlzka: '1.5', sirka: '0.9', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'izba', 'wc'] },
      ])
      expect(s.rozpocet.vypocetMiestnosti).toEqual({ plochaDveri: '1.5', plochaOkna: '1.8', sirkaDveri: '0.9', vyskaDveri: '2', vyskaMiestnosti: '2.5' })
      expect(s.rozpocet.moduly.every((m) => m.konfig === null && m.polozky.length === 0)).toBe(true)
      const bez = await db().transaction((tx) => zalozPrazdnuZakazkuDb(tx, { nazov: 'K7 nová bez šablóny' }, eva, null))
      expect(((await nacitajVerziu(db(), bez.verziaId)) as NacitanaVerzia).rozpocet.miestnosti).toEqual([])
    } finally {
      await db().update(sablonaMiestnosti).set({ vNovejZakazke: false })
      await db().update(nastavenia).set({ vypocetMiestnosti: { plochaDveri: '1.6', plochaOkna: '1.8', sirkaDveri: '0.8', vyskaDveri: '2', vyskaMiestnosti: '2.6' } })
    }
  })

  it('zápis miestností a volieb ide do stĺpcov (kontrola DB)', async () => {
    const [m] = await db().select().from(miestnost).limit(1)
    expect(m).toHaveProperty('znacky')
    const [n] = await db().select({ d: nastavenieModulu.definiciaId }).from(nastavenieModulu).where(eq(nastavenieModulu.modulKod, 'stavba-praca'))
    expect(n?.d).toBe(definiciaId)
    const [p] = await db().select({ pocet: sql<number>`count(*)::int` }).from(polozka).where(sql`${polozka.konfigKluc} is not null`)
    expect(p?.pocet).toBeGreaterThan(60)
    const [v] = await db().select({ v: verziaRozpoctu.vypocetMiestnosti }).from(verziaRozpoctu).limit(1)
    expect(Object.keys(v?.v ?? {}).sort()).toEqual(['plochaDveri', 'plochaOkna', 'sirkaDveri', 'vyskaDveri', 'vyskaMiestnosti'])
  })
})
