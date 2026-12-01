/**
 * Dynamický konfigurátor nad testovacou DB: seed definície 01 a 02 (dvakrát), uloženie volieb a miestností, audit po
 * dlaždiciach, strážca, konflikt, kópia verzie, nemennosť revízie, miestnosti „v novej zákazke“.
 */
import { and, eq, notInArray, sql } from 'drizzle-orm'
import { beforeAll, describe, expect, it } from 'vitest'
import { zalozTestovacieho } from '@/lib/auth/testy/pomocky'
import { db } from '@/lib/db/klient'
import { auditLog, katalogCena, katalogPolozka, konfiguratorDefinicia, mernaJednotka, miestnost, modul, nastavenia, nastavenieModulu, polozka, sablonaMiestnosti, verziaRozpoctu } from '@/lib/db/schema'
import { bezDefinicie } from '@/lib/db/testy/bez-definicie'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import type { Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { odhadVolieb } from '@/lib/kalkulacia/konfigurator/odhad'
import { konfigZRychlehoStartu, pridajZoStartu } from '@/lib/kalkulacia/konfigurator/volby'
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
import { BEZ_DOPLNENIA, naplnSpravu } from './jadro/naplnenie-spravy'
import { REGISTER_NAPLNENI } from './jadro/naplnenie/register'
import { doplnMjPoloziek, mjPoloziekDefinicie, popisDefinicii, prazdnyVysledokDefinicii, type Zaznam } from './jadro/definicie-seed'
import { NOVE_POLOZKY_03 } from './jadro/definicie/zdravotechnika'
import { NOVE_POLOZKY_04 } from './jadro/definicie/elektroinstalacia'
import { snimkaVolieb } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { odoberRiadok, prepniHlavnyRiadok } from '@/lib/konfigurator/dynamicky/akcie'
import { cielPolozky } from '@/lib/konfigurator/skoky'
import { generujModul } from '@/lib/kalkulacia/konfigurator/generuj'
import type { Miestnost } from '@/lib/kalkulacia'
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
    const v1 = await naplnSpravu(db(), BEZ_DOPLNENIA)
    expect(v1.definicie).toMatchObject({ definicia: true, novePolozky: 16, chybajucePolozky: [], miestnostiVzoru: 7 })
    expect(v1.definicie.sablonyMiestnosti.nove).toBe(9)
    const aktivne = await aktivneDefinicieDb(db())
    definiciaId = aktivne['stavba-praca'] as string
    // 01, nad ňou 02 Stavba – materiál, 03 Zdravotechnika, 04 Elektroinštalácia a 05 Podlaha (k16) + konfigurátory 06 – 18
    // z registra naplnení (k17)
    expect(Object.keys(aktivne).sort()).toEqual(['elektroinstalacia', 'podlaha', 'stavba-material', 'stavba-praca', 'zdravotechnika', ...REGISTER_NAPLNENI.map((n) => n.kod)].sort())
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

  it('definícia 03 Zdravotechnika: revízia 1, 3 nové položky s cenou „príklad“, MJ prípojky, značka wc šablóne WC, sekcie z cenníka', async () => {
    const aktivne = await aktivneDefinicieDb(db())
    const id03 = aktivne.zdravotechnika as string
    const r03 = (await nacitajRevizie(db(), [id03])).get(id03)
    expect(r03).toMatchObject({ modulKod: 'zdravotechnika', revizia: 1 })
    const def03 = r03!.definicia
    const zdroje = await nacitajDefinicie(db(), [aktivne['stavba-praca'] as string, aktivne['stavba-material'] as string])
    expect(overDefiniciu(def03, { zdroje: { 'stavba-praca': zdroje[aktivne['stavba-praca'] as string]!, 'stavba-material': zdroje[aktivne['stavba-material'] as string]! } }).ok).toBe(true)
    expect(def03.prepisPodlaPolozky).toBe(true)
    expect(def03.kroky.map((k) => [k.id, k.dlazdice.map((x) => x.id), k.sekcia])).toEqual([
      ['rozvody', ['rozvody', 'merace'], 'Izolácie tepelné, zdravotechnika - vnútorná kanalizácia, zdravotechnika - vnútorný vodovod'],
      ['kupelna', ['wc', 'umyvadlo', 'sprcha', 'vana', 'pracka'], 'Zdravotechnika - zariaďovacie predmety'],
      ['kuchyna', ['drez', 'umyvacka'], 'Zdravotechnika - zariaďovacie predmety'],
      ['kurenie', ['radiator', 'rebrik'], 'Ústredné kúrenie - vykurovacie telesá'],
      ['zaver', ['pomocny', 'doprava'], 'Ústredné kúrenie - vykurovacie telesá'],
    ])
    // odporúčanie z 01 (stierkovanie a maľba sú v aktívnej 01) ostalo
    expect(def03.kroky[3]!.odporucania[0]!.zKonfiguratora).toEqual({ modul: 'stavba-praca', podmienka: { vsetky: [{ dlazdica: 'stierkovanie' }, { dlazdica: 'malba' }] } })
    const radiator = def03.kroky[3]!.dlazdice[0]!
    expect(radiator.sucasti.map((x) => [x.id, x.sekcia])).toEqual([
      ['dem', 'Ústredné kúrenie - vykurovacie telesá'],
      ['mont', 'Ústredné kúrenie - vykurovacie telesá'],
      ['teleso', 'Ústredné kúrenie - vykurovacie telesá'],
      ['tvMont', 'Ústredné kúrenie - armatúry'],
      ['tv', 'Ústredné kúrenie - armatúry'],
      ['spiat', 'Ústredné kúrenie - armatúry'],
      ['hlavMont', 'Ústredné kúrenie - armatúry'],
      ['hlav', 'Ústredné kúrenie - armatúry'],
      ['pripojka', 'Ústredné kúrenie - vykurovacie telesá'],
    ])
    // všetky odkazy na cenník sa našli (aj „Ventil termostatický … 1/2”“ s typografickou úvodzovkou)
    expect(katalogyDefinicie(def03)).toHaveLength(30)
    const polozky03 = await db()
      .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, mj: katalogPolozka.mj, sekcia: katalogPolozka.sekcia })
      .from(katalogPolozka)
      .where(eq(katalogPolozka.modulKod, 'zdravotechnika'))
    expect(polozky03).toHaveLength(27 + 3)
    for (const n of NOVE_POLOZKY_03) expect(polozky03.find((p) => p.nazov === n.nazov)).toMatchObject({ mj: 'ks', sekcia: n.sekcia })
    expect(polozky03.find((p) => p.nazov === 'Prerobenie prípojky k radiátoru')?.mj).toBe('ks')
    const ceny03 = await db()
      .select({ nazov: katalogPolozka.nazov, nakup: katalogCena.nakupMj, popis: katalogCena.zdrojPopis })
      .from(katalogCena)
      .innerJoin(katalogPolozka, eq(katalogPolozka.id, katalogCena.katalogPolozkaId))
      .where(eq(katalogPolozka.modulKod, 'zdravotechnika'))
    // ceny firmy (27) bez zmeny, príklad iba 3 novým: nákup na 4 desatinné miesta → predaj presne 145,00 · 95,00 · 38,50 €
    expect(ceny03).toHaveLength(30)
    expect(ceny03.filter((c) => c.popis === POPIS_PRIKLADU_CENY).map((c) => [c.nazov, c.nakup]).sort()).toEqual([
      ['Montáž batérie vaňovej', '35.0000'],
      ['Montáž vane', '86.3636'],
      ['Rozvod vody a odpadu k jednému pripojeniu', '131.8182'],
    ])
    expect(ceny03.find((c) => c.nazov === 'Teleso vykurovacie doskové typ 21 600x1600')).toMatchObject({ nakup: '159.9000', popis: expect.not.stringContaining('Príklad') })
    const [wc] = await db().select({ znacky: sablonaMiestnosti.znacky }).from(sablonaMiestnosti).where(eq(sablonaMiestnosti.nazov, 'WC'))
    expect(wc?.znacky).toEqual(['mokra', 'izba', 'wc'])
    // vzor: modul 03 bez volieb, súčty sa nemenia (prvý test)
    const vzor = await stavZakazky(VZOR_ZAKAZKA_ID)
    expect(vzor.rozpocet.moduly.find((m) => m.kod === 'zdravotechnika')?.konfig).toBeNull()
  })

  it('generátor 03 nad definíciou a cenníkom z DB: Kompletná zdravotechnika 3 008,17 € / 28 položiek nad miestnosťami vzoru', async () => {
    const vzor = await stavZakazky(VZOR_ZAKAZKA_ID)
    const id03 = (await aktivneDefinicieDb(db(), ['zdravotechnika'])).zdravotechnika as string
    const def03 = (await nacitajDefinicie(db(), [id03]))[id03]!
    const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(def03))
    const prazdne03 = { definiciaId: id03, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny }
    const k03 = pridajZoStartu(def03, def03.rychleStarty[0]!, prazdne03, vzor.rozpocet.miestnosti, vzor.rozpocet.vypocetMiestnosti, () => crypto.randomUUID()).konfig
    const prirazka = vzor.rozpocet.moduly.find((m) => m.kod === 'zdravotechnika')!.prirazka
    expect(prirazka).toBe('0.1')
    const o = odhadVolieb({ definicia: def03, konfig: k03, miestnosti: vzor.rozpocet.miestnosti, vypocet: vzor.rozpocet.vypocetMiestnosti, zdroje: {}, prirazka })
    expect(o.generovanie.chyby).toEqual([])
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([28, 0, '3008.17'])
    // príklady: Rozvod k pripojeniu 145,00 €, vaňa 95,00 + 38,50 €
    const rozvody = { ...k03, dlazdice: { rozvody: { zapnuta: true, vyskyty: [{ ...k03.dlazdice.rozvody!.vyskyty[0]!, parametre: { ako: 'pripojenia' } }] }, wc: k03.dlazdice.wc!, vana: { zapnuta: true, vyskyty: [{ ...k03.dlazdice.wc!.vyskyty[0]!, id: 'vana1' }] } } }
    const o2 = odhadVolieb({ definicia: def03, konfig: rozvody, miestnosti: vzor.rozpocet.miestnosti, vypocet: vzor.rozpocet.vypocetMiestnosti, zdroje: {}, prirazka })
    expect([o2.dlazdice.rozvody?.zaokruhlene, o2.dlazdice.vana?.zaokruhlene]).toEqual(['290.00', '133.50'])
    expect(Object.values(ceny).filter((c) => c.priklad)).toHaveLength(3)
  })

  it('definícia 04 Elektroinštalácia: revízia 1, 5 nových položiek s cenou „príklad“ (nákup a predaj × 1,38), značka chodba šablóne Chodba, sekcie a MJ z cenníka', async () => {
    const aktivne = await aktivneDefinicieDb(db())
    const id04 = aktivne.elektroinstalacia as string
    const r04 = (await nacitajRevizie(db(), [id04])).get(id04)
    expect(r04).toMatchObject({ modulKod: 'elektroinstalacia', revizia: 1 })
    const def04 = r04!.definicia
    expect(overDefiniciu(def04).ok).toBe(true)
    expect([def04.prepisPodlaPolozky, def04.zlucitRiadky, def04.predajZCennika]).toEqual([true, true, true])
    expect(def04.kroky.map((k) => [k.id, k.dlazdice.map((x) => x.id), k.sekcia, k.zobrazenie ?? null])).toEqual([
      ['miestnosti', ['zasuvky', 'vypinace', 'svetla', 'internet'], 'Elektromontážne práce', 'mriezka'],
      ['spotrebice', ['doska', 'ventilator', 'led', 'tv'], 'Montáž svietidiel a pripojenie iných spotrebičov', null],
      ['rozvadzac', ['rozvadzac', 'privod', 'skrinka', 'pospojovanie'], 'Rozvádzač', null],
      ['sekanie', ['drazkovanie', 'pokladka', 'prierazy', 'demontaz'], 'Elektromontážne práce', null],
      ['zaver', ['pomocny', 'cestovne', 'sut'], 'Elektroinštalačný materiál', null],
    ])
    // sekcie a MJ riadkov = sekcie a MJ položiek cenníka; drobný materiál rozvádzača výslovne „Rozvádzač“
    const rozvadzac = def04.kroky[2]!.dlazdice[0]!
    expect(rozvadzac.sucasti.map((x) => [x.id, x.sekcia, x.mj])).toEqual([
      ['vyroba', 'Elektromontážne práce', 'ks'],
      ['skrina', 'Rozvádzač', 'ks'],
      ['b16', 'Rozvádzač', 'ks'],
      ['b10', 'Rozvádzač', 'ks'],
      ['rcd', 'Rozvádzač', 'ks'],
      ['hreben', 'Rozvádzač', 'ks'],
      ['nzb', 'Rozvádzač', 'ks'],
      ['podr', 'Rozvádzač', 'set'],
    ])
    expect(def04.kroky[4]!.dlazdice[0]!.sucasti[0]).toMatchObject({ id: 'drobny', sekcia: 'Elektroinštalačný materiál', mj: 'set' })
    // 51 z 52 položiek cenníka (nepoužitá „Rámček“) + 5 nových
    expect(katalogyDefinicie(def04)).toHaveLength(51 + 5)
    const polozky04 = await db()
      .select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov, mj: katalogPolozka.mj, sekcia: katalogPolozka.sekcia })
      .from(katalogPolozka)
      .where(eq(katalogPolozka.modulKod, 'elektroinstalacia'))
    expect(polozky04).toHaveLength(52 + 5)
    for (const n of NOVE_POLOZKY_04) expect(polozky04.find((p) => p.nazov === n.nazov)).toMatchObject({ mj: 'ks', sekcia: 'Zásuvky a vypínače' })
    const ceny04 = await db()
      .select({ nazov: katalogPolozka.nazov, nakup: katalogCena.nakupMj, predaj: katalogCena.predajMj, popis: katalogCena.zdrojPopis })
      .from(katalogCena)
      .innerJoin(katalogPolozka, eq(katalogPolozka.id, katalogCena.katalogPolozkaId))
      .where(eq(katalogPolozka.modulKod, 'elektroinstalacia'))
    // ceny firmy (51, TV krytka bez ceny) bez zmeny, príklad iba 5 novým: nákup zo vzoru, predaj × 1,38 na 4 miesta
    expect(ceny04).toHaveLength(51 + 5)
    expect(ceny04.filter((c) => c.popis === POPIS_PRIKLADU_CENY).map((c) => [c.nazov, c.nakup, c.predaj]).sort()).toEqual([
      ['Kryt spínača 1-tlačidlový', '0.7006', '0.9668'],
      ['Prístroj spínača č. 1 jednopólový', '1.7777', '2.4532'],
      ['Prístroj spínača č. 5 sériový', '2.4473', '3.3773'],
      ['Prístroj spínača č. 6 striedavý', '1.9080', '2.6330'],
      ['Rámček 1-násobný', '1.5314', '2.1133'],
    ])
    expect(ceny04.find((c) => c.nazov === 'hrebeň prepojovací 1F')).toMatchObject({ nakup: '14.0000', predaj: '30.8000', popis: expect.not.stringContaining('Príklad') })
    // vlastná prirážka (stĺpec položky, migrácia 0017): 7 položiek sekcie Zásuvky a vypínače s 0,38 (predaj vzoru
    // = nákup × 1,38), hrebeň 1,2 (14,00 → 30,80 – chyba vzorového Excelu, seed ju neopravuje) a 5 nových s 0,38
    const prirazky = await db()
      .select({ nazov: katalogPolozka.nazov, p: katalogPolozka.vlastnaPrirazka })
      .from(katalogPolozka)
      .where(and(eq(katalogPolozka.modulKod, 'elektroinstalacia'), sql`${katalogPolozka.vlastnaPrirazka} is not null`))
    expect(prirazky.map((x) => [x.nazov, x.p]).sort()).toEqual(
      [
        ['Ethernetové pripojenie', '0.3800000000'],
        ['Kryt 2xRJ', '0.3800000000'],
        ['Kryt spínača', '0.3800000000'],
        ['Kryt spínača 1-tlačidlový', '0.3800000000'],
        ['Kryt zásuvky s clonkami', '0.3800000000'],
        ['Prístroj spínača', '0.3800000000'],
        ['Prístroj spínača č. 1 jednopólový', '0.3800000000'],
        ['Prístroj spínača č. 5 sériový', '0.3800000000'],
        ['Prístroj spínača č. 6 striedavý', '0.3800000000'],
        ['Prístroj zásuvky s clonkami', '0.3800000000'],
        ['Rámček', '0.3800000000'],
        ['Rámček 1-násobný', '0.3800000000'],
        ['hrebeň prepojovací 1F', '1.2000000000'],
      ].sort(),
    )
    // ostatné moduly vlastnú prirážku nemajú (01 – 03 sa nedotkne; 05 Podlaha ju dostane svojím seedom – k16, test nižšie;
    // konfigurátory 06 – 18 z registra naplnení svojím naplnením – k17)
    const sVlastnou = ['elektroinstalacia', 'podlaha', ...REGISTER_NAPLNENI.map((n) => n.kod)]
    const [ine] = await db()
      .select({ n: sql<number>`count(*)::int` })
      .from(katalogPolozka)
      .where(and(notInArray(katalogPolozka.modulKod, sVlastnou), sql`${katalogPolozka.vlastnaPrirazka} is not null`))
    expect(ine?.n).toBe(0)
    const [chodba] = await db().select({ znacky: sablonaMiestnosti.znacky }).from(sablonaMiestnosti).where(eq(sablonaMiestnosti.nazov, 'Chodba'))
    expect(chodba?.znacky).toEqual(['chodba'])
    // vzor: modul 04 bez volieb, miestnosti vzoru (Chodba) sa nemenia
    const vzor = await stavZakazky(VZOR_ZAKAZKA_ID)
    expect(vzor.rozpocet.moduly.find((m) => m.kod === 'elektroinstalacia')?.konfig).toBeNull()
    expect(vzor.rozpocet.miestnosti.find((m) => m.nazov === 'Chodba')?.znacky).toEqual([])
  })

  it('generátor 04 nad definíciou a cenníkom z DB: Kompletná 2 969,40 € / 34 nad miestnosťami šablóny, Iba výmena 451,69 / 8, Kuchyňa 717,73 / 21; snímka s predajom 12 položiek', async () => {
    const id04 = (await aktivneDefinicieDb(db(), ['elektroinstalacia'])).elektroinstalacia as string
    const def04 = (await nacitajDefinicie(db(), [id04]))[id04]!
    const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(def04))
    // vlastná cena (predaj ≠ nákup × 1,1): 6 použitých položiek sekcie Zásuvky a vypínače (7. – „Rámček“ – definícia
    // nepoužíva), hrebeň a 5 príkladov
    expect(Object.values(ceny).filter((c) => c.predaj !== undefined)).toHaveLength(12)
    expect(Object.values(ceny).filter((c) => c.priklad)).toHaveLength(5)
    // zmena predvolenej prirážky konfigurátora (10 % → 15 %): predaj položiek s vlastnou prirážkou sa nezmení, ostatné
    // predaj nedostanú (riadky `inherit` sa prepočítajú novou prirážkou)
    await db().update(nastavenieModulu).set({ predvolenaPrirazka: '0.15' }).where(eq(nastavenieModulu.modulKod, 'elektroinstalacia'))
    try {
      const { ceny: po } = await cenyKatalogovDb(db(), katalogyDefinicie(def04))
      expect(po).toEqual(ceny)
    } finally {
      await db().update(nastavenieModulu).set({ predvolenaPrirazka: '0.1' }).where(eq(nastavenieModulu.modulKod, 'elektroinstalacia'))
    }
    // nová zákazka zo šablóny: 7 miestností šablóny po seede (Chodba so značkou chodba)
    const sablona = await sablonaMiestnostiDb(db())
    const mena = ['Obývačka', 'Kuchyňa', 'Spálňa', 'Detská izba', 'Kúpeľňa', 'WC', 'Chodba']
    const miestnosti: Miestnost[] = mena.map((n, i) => {
      const s = sablona.find((x) => x.nazov === n)!
      return { kod: `m${i + 1}`, nazov: n, poradie: i + 1, dlzka: s.dlzka, sirka: s.sirka, vyska: null, dvere: s.dvere, okna: s.okna, znacky: [...s.znacky] }
    })
    const prazdne04: KonfigModulu = { definiciaId: id04, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny }
    const vzor = await stavZakazky(VZOR_ZAKAZKA_ID)
    const prirazka = vzor.rozpocet.moduly.find((m) => m.kod === 'elektroinstalacia')!.prirazka
    expect(prirazka).toBe('0.1')
    const start = (id: string, m: Miestnost[]) => pridajZoStartu(def04, def04.rychleStarty.find((s) => s.id === id)!, prazdne04, m, vzor.rozpocet.vypocetMiestnosti, () => crypto.randomUUID()).konfig
    const sucet = (id: string, m: Miestnost[]) => {
      const k = start(id, m)
      // snímka volieb (uloží sa do zákazky) si nechá predaj aj názov
      const o = odhadVolieb({ definicia: def04, konfig: { ...k, ceny: snimkaVolieb(def04, k, null) }, miestnosti: m, vypocet: vzor.rozpocet.vypocetMiestnosti, zdroje: {}, prirazka })
      expect(o.generovanie.chyby).toEqual([])
      return [o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]
    }
    expect(sucet('kompletna', miestnosti)).toEqual([34, 0, '2969.40'])
    expect(sucet('vymena', miestnosti)).toEqual([8, 0, '451.69'])
    expect(sucet('kuchyna', miestnosti)).toEqual([21, 0, '717.73'])
    // pri prirážke konfigurátora 15 % sa prepočítajú iba riadky bez vlastnej prirážky (kryt zásuvky ostáva 1,2112 €)
    const k15 = start('kompletna', miestnosti)
    const o15 = odhadVolieb({ definicia: def04, konfig: { ...k15, ceny: snimkaVolieb(def04, k15, null) }, miestnosti, vypocet: vzor.rozpocet.vypocetMiestnosti, zdroje: {}, prirazka: '0.15' })
    const riadok = (predmet: string) => o15.modul.polozky[o15.generovanie.riadky.find((r) => r.predmet === predmet)!.konfigKluc]!
    expect(riadok('Kryt zásuvky s clonkami').predajMj?.slice(0, 6)).toBe('1.2111')
    expect(riadok('krabičky univerzálne').predajMj).toBe('0.345')
    expect(o15.predaj.zaokruhlene).not.toBe('2969.40')
    // vzorová zákazka (Chodba bez chodba, WC so značkou wc): Chodba „inak“ – o 1 zásuvku a 2 svetlá menej, vypínač rovnako
    const kVzor = start('kompletna', vzor.rozpocet.miestnosti)
    expect(Object.fromEntries(['zasuvky', 'vypinace', 'svetla', 'internet'].map((id) => [id, kVzor.dlazdice[id]!.vyskyty[0]!.rozmiestnenie!.miestnosti.m7 ?? '0']))).toEqual({ zasuvky: '1', vypinace: '1', svetla: '1', internet: '0' })
  })

  it('definícia 05 Podlaha: revízia 1, vlastná prirážka 4 položkám firmy (spoločný pomocník s 04), 2 nové položky s cenou „príklad“ a údajmi, prepojenie na 01; ceny a údaje firmy bez zmeny', async () => {
    const aktivne = await aktivneDefinicieDb(db())
    const r05 = (await nacitajRevizie(db(), [aktivne.podlaha as string])).get(aktivne.podlaha as string)
    expect(r05).toMatchObject({ modulKod: 'podlaha', revizia: 1 })
    const def05 = r05!.definicia
    const def01 = (await nacitajDefinicie(db(), [aktivne['stavba-praca'] as string]))[aktivne['stavba-praca'] as string]!
    expect(overDefiniciu(def05, { zdroje: { 'stavba-praca': def01 } }).ok).toBe(true)
    expect([def05.prepisPodlaPolozky, def05.predajZCennika, def05.rozpocetPoSekciach, def05.udajeDoRiadku, def05.zlucitRiadky]).toEqual([true, true, true, true, undefined])
    expect(def05.kroky.map((k) => [k.id, k.dlazdice.map((x) => x.id), k.sekcia, k.vlastnaPraca])).toEqual([
      ['podlaha', ['podlaha'], 'Materiál', false],
      ['doplnky', ['podlozka', 'sokel', 'prechod'], 'Materiál', true],
    ])
    expect(def05.kroky[0]!.dlazdice[0]!.prepojenie).toMatchObject({ modul: 'stavba-praca', dlazdica: 'plavajuca', volby: { lam: 'laminat', vin: 'vinyl', drev: 'drevena' } })
    expect(def05.rychleStarty.map((x) => x.id)).toEqual(['izby', 'byt', 'pokladka'])
    // 4 položky firmy + 2 nové
    expect(katalogyDefinicie(def05)).toHaveLength(6)
    const polozky05 = await db()
      .select({ nazov: katalogPolozka.nazov, mj: katalogPolozka.mj, sekcia: katalogPolozka.sekcia, udaje: katalogPolozka.udaje, p: katalogPolozka.vlastnaPrirazka })
      .from(katalogPolozka)
      .where(eq(katalogPolozka.modulKod, 'podlaha'))
    expect(polozky05.map((x) => [x.nazov, x.mj, x.sekcia, x.p]).sort()).toEqual(
      [
        ['Lišta prechodová', 'ks', 'Materiál', '0.2650000000'],
        ['Podlaha drevená trojvrstvová', 'm2', 'Materiál', null],
        ['Podlaha laminátová HOME Classic, klik sys.', 'm2', 'Materiál', '0.2987137302'],
        ['Podlaha vinylová SPC, klik sys.', 'm2', 'Materiál', null],
        ['Podložka Silenzio Duo', 'bal', 'Materiál', '0.2660000000'],
        ['Soklová lišta', 'ks', 'Materiál', '0.3100000000'],
      ].sort(),
    )
    // údaje iba novým položkám (dekor, rozmer z ukážky); údaje firmy sa nemenia
    expect(Object.fromEntries(polozky05.map((x) => [x.nazov, x.udaje]))).toMatchObject({
      'Podlaha vinylová SPC, klik sys.': { popis: 'Dub prírodný', rozmer: '1220x180x5' },
      'Podlaha drevená trojvrstvová': { popis: 'Dub', rozmer: '2200x180x14' },
      'Podlaha laminátová HOME Classic, klik sys.': { vyrobca: 'EGGER', popis: 'Dub Lausanne svetlý', rozmer: '1292x193x10', kodProduktu: 'EHL085' },
      'Soklová lišta': { vyrobca: 'EGGER', popis: 'Dub white', rozmer: '60x17x2400', kodProduktu: '6210501' },
    })
    const ceny05 = await db()
      .select({ nazov: katalogPolozka.nazov, nakup: katalogCena.nakupMj, predaj: katalogCena.predajMj, popis: katalogCena.zdrojPopis })
      .from(katalogCena)
      .innerJoin(katalogPolozka, eq(katalogPolozka.id, katalogCena.katalogPolozkaId))
      .where(eq(katalogPolozka.modulKod, 'podlaha'))
    expect(ceny05).toHaveLength(4 + 2)
    expect(ceny05.filter((c) => c.popis === POPIS_PRIKLADU_CENY).map((c) => [c.nazov, c.nakup, c.predaj]).sort()).toEqual([
      ['Podlaha drevená trojvrstvová', '41.0000', '49.2000'],
      ['Podlaha vinylová SPC, klik sys.', '24.0000', '28.8000'],
    ])
    expect(ceny05.find((c) => c.nazov === 'Podlaha laminátová HOME Classic, klik sys.')).toMatchObject({ nakup: '16.7150', predaj: '21.7080', popis: expect.not.stringContaining('Príklad') })
    // vzor: modul 05 bez volieb, pôvodné položky bez zmeny. Testovací vzor (Excel) má v Podlahe 4 ručné položky (aj
    // Soklová lišta 7 ks) = 955,04 €; ostrá vzorová zákazka 3 (bez líšt) = 898,59 € (§10.1) – tie isté tri položky tu
    const vzor = await stavZakazky(VZOR_ZAKAZKA_ID)
    const m05 = vzor.rozpocet.moduly.find((m) => m.kod === 'podlaha')!
    expect([m05.konfig, m05.polozky.map((p) => [p.predmet, p.mnozstvo]), m05.prirazka]).toEqual([
      null,
      [
        ['Podlaha laminátová HOME Classic, klik sys.', '33.155'],
        ['Podložka Silenzio Duo', '3'],
        ['Soklová lišta', '7'],
        ['Lišta prechodová', '1'],
      ],
      '0.2',
    ])
    const v05 = vypocitajZakazku(vzor.rozpocet).moduly.podlaha!
    expect(v05.predaj.zaokruhlene).toBe('955.04')
    const bezLiest = vypocitajZakazku({ ...vzor.rozpocet, moduly: vzor.rozpocet.moduly.map((m) => (m.kod === 'podlaha' ? { ...m, polozky: m.polozky.filter((p) => p.predmet !== 'Soklová lišta') } : m)) })
    expect(bezLiest.moduly.podlaha?.predaj.zaokruhlene).toBe('898.59')
  })

  it('generátor 05 nad definíciou a cenníkom z DB: Laminát do izieb 1 474,05 € / 4, celý byt 2 025,69 €, ako pokládka (01 Kompletná) 1 688,32 € nad miestnosťami vzoru; snímka s predajom a údajmi', async () => {
    const aktivne = await aktivneDefinicieDb(db(), ['podlaha'])
    const def05 = (await nacitajDefinicie(db(), [aktivne.podlaha as string]))[aktivne.podlaha as string]!
    const { ceny, polozky } = await cenyKatalogovDb(db(), katalogyDefinicie(def05))
    expect(Object.values(ceny).filter((c) => c.predaj !== undefined)).toHaveLength(4)
    expect(Object.values(ceny).filter((c) => c.priklad)).toHaveLength(2)
    expect(Object.values(ceny).every((c) => c.udaje !== undefined)).toBe(true)
    const laminat = Object.entries(polozky).find(([, p]) => p.nazov === 'Podlaha laminátová HOME Classic, klik sys.')!
    expect(laminat[1]).toEqual({ nazov: 'Podlaha laminátová HOME Classic, klik sys.', mj: 'm2', aktivna: true, udaje: { vyrobca: 'EGGER', popis: 'Dub Lausanne svetlý', rozmer: '1292x193x10' } })
    expect(ceny[laminat[0]]).toMatchObject({ predaj: '21.708', udaje: { vyrobca: 'EGGER', popis: 'Dub Lausanne svetlý', rozmer: '1292x193x10', kodProduktu: 'EHL085' } })
    const vzor = await stavZakazky(VZOR_ZAKAZKA_ID)
    const prazdne05: KonfigModulu = { definiciaId: aktivne.podlaha as string, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny }
    const ine = { 'stavba-praca': { zapnuty: true, definicia, konfig: kompletna(vzor.rozpocet) } }
    const sucet = (id: string) => {
      const k = pridajZoStartu(def05, def05.rychleStarty.find((x) => x.id === id)!, prazdne05, vzor.rozpocet.miestnosti, vzor.rozpocet.vypocetMiestnosti, () => crypto.randomUUID(), undefined, ine).konfig
      // snímka volieb (uloží sa do zákazky) si nechá predaj, názov aj údaje
      const o = odhadVolieb({ definicia: def05, konfig: { ...k, ceny: snimkaVolieb(def05, k, null) }, miestnosti: vzor.rozpocet.miestnosti, vypocet: vzor.rozpocet.vypocetMiestnosti, zdroje: {}, prirazka: '0.2' })
      expect(o.generovanie.chyby).toEqual([])
      return { suma: [o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene], udaje: o.generovanie.riadky.map((r) => r.udaje?.vyrobca) }
    }
    expect(sucet('izby')).toEqual({ suma: [4, 0, '1474.05'], udaje: ['EGGER', 'EGGER', 'EGGER', 'EGGER'] })
    expect(sucet('byt').suma).toEqual([4, 0, '2025.69'])
    expect(sucet('pokladka').suma).toEqual([4, 0, '1688.32'])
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
    // doplnené MJ položiek cenníka 02 (MJ položky 03 doplnil seed 03 – overuje ho test 03)
    const [auditMj] = (
      await db().execute<{ n: number }>(
        sql`select count(*)::int n from audit_log a join katalog_polozka k on k.id::text = a.entita_id where a.entita = 'katalog_polozka' and a.pole = 'mj' and a.zdroj = 'system' and k.modul_kod = 'stavba-material'`,
      )
    ).rows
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
    const v2 = await naplnSpravu(db(), BEZ_DOPLNENIA)
    expect(v2.definicie).toEqual(prazdnyVysledokDefinicii())
    expect(v2.merneJednotky).toBe(0)
    expect(await pocty()).toEqual(pred)
  })

  it('03 sa naplní iba bez revízie: nové položky a ceny sa nezaložia znova, MJ ani značky firmy sa neprepíšu, šablóne WC sa iba pridá wc', async () => {
    const id03 = (await aktivneDefinicieDb(db(), ['zdravotechnika'])).zdravotechnika as string
    const pocetCien = async () => (await db().execute<{ n: number }>(sql`select count(*)::int n from katalog_cena`)).rows[0]?.n
    const pred = await pocetCien()
    // Admin by 03 vymazal (iba v teste), zmenil MJ položky a značky šablóny WC
    await db().update(nastavenieModulu).set({ definiciaId: null }).where(eq(nastavenieModulu.modulKod, 'zdravotechnika'))
    await db().delete(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, id03))
    await db().update(katalogPolozka).set({ mj: 'kpl' }).where(and(eq(katalogPolozka.modulKod, 'zdravotechnika'), eq(katalogPolozka.nazov, 'Prerobenie prípojky k radiátoru')))
    await db().update(sablonaMiestnosti).set({ znacky: ['mokra', 'moja'] }).where(eq(sablonaMiestnosti.nazov, 'WC'))
    try {
      const v = await naplnSpravu(db(), BEZ_DOPLNENIA)
      expect(v.definicie.zdravotechnika).toEqual({ definicia: true, novePolozky: 0, cenyPrikladu: 0, doplneneMj: 0, chybajucePolozky: [], znackaWc: true, vynechaneOdporucania: [] })
      expect(popisDefinicii(v.definicie)).toEqual([
        'definícia konfigurátora 03 Zdravotechnika: revízia 1 (nové položky cenníka: 0, ceny „príklad“ položkám bez ceny: 0, doplnené merné jednotky položkám cenníka: 0, šablóna miestnosti „WC“ dostala značku wc)',
      ])
      expect(await pocetCien()).toBe(pred)
      const [p] = await db().select({ mj: katalogPolozka.mj }).from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, 'zdravotechnika'), eq(katalogPolozka.nazov, 'Prerobenie prípojky k radiátoru')))
      expect(p?.mj).toBe('kpl')
      const [wc] = await db().select({ znacky: sablonaMiestnosti.znacky }).from(sablonaMiestnosti).where(eq(sablonaMiestnosti.nazov, 'WC'))
      expect(wc?.znacky).toEqual(['mokra', 'moja', 'wc'])
      // ďalšie naplnenie 03 už nerobí nič (revízia je)
      expect((await naplnSpravu(db(), BEZ_DOPLNENIA)).definicie.zdravotechnika.definicia).toBe(false)
    } finally {
      await db().update(katalogPolozka).set({ mj: 'ks' }).where(and(eq(katalogPolozka.modulKod, 'zdravotechnika'), eq(katalogPolozka.nazov, 'Prerobenie prípojky k radiátoru')))
      await db().update(sablonaMiestnosti).set({ znacky: ['mokra', 'izba', 'wc'] }).where(eq(sablonaMiestnosti.nazov, 'WC'))
    }
  })

  it('04 sa naplní iba bez revízie: nové položky a ceny sa nezaložia znova, MJ, názov ani značky firmy sa neprepíšu, Chodbe sa iba pridá chodba', async () => {
    const id04 = (await aktivneDefinicieDb(db(), ['elektroinstalacia'])).elektroinstalacia as string
    const pocetCien = async () => (await db().execute<{ n: number }>(sql`select count(*)::int n from katalog_cena`)).rows[0]?.n
    const pred = await pocetCien()
    const [ramcek] = await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, 'elektroinstalacia'), eq(katalogPolozka.nazov, 'Rámček 1-násobný')))
    // Admin by 04 vymazal (iba v teste), zmenil MJ položky a značky šablóny Chodba
    await db().update(nastavenieModulu).set({ definiciaId: null }).where(eq(nastavenieModulu.modulKod, 'elektroinstalacia'))
    await db().delete(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, id04))
    await db().update(katalogPolozka).set({ mj: 'kpl' }).where(and(eq(katalogPolozka.modulKod, 'elektroinstalacia'), eq(katalogPolozka.nazov, 'B16')))
    await db().update(sablonaMiestnosti).set({ znacky: ['moja'] }).where(eq(sablonaMiestnosti.nazov, 'Chodba'))
    // Admin zmenil vlastnú prirážku krytu zásuvky – iná hodnota sa nikdy neprepíše
    await db().update(katalogPolozka).set({ vlastnaPrirazka: '0.5' }).where(and(eq(katalogPolozka.modulKod, 'elektroinstalacia'), eq(katalogPolozka.nazov, 'Kryt zásuvky s clonkami')))
    try {
      const v = await naplnSpravu(db(), BEZ_DOPLNENIA)
      // vlastná prirážka položiek už je – nenastaví sa znova ani neprepíše
      expect(v.definicie.elektroinstalacia).toEqual({ definicia: true, novePolozky: 0, cenyPrikladu: 0, vlastnePrirazky: 0, doplneneMj: 0, chybajucePolozky: [], znackaChodba: true, vynechaneOdporucania: [] })
      expect(popisDefinicii(v.definicie)).toEqual([
        'definícia konfigurátora 04 Elektroinštalácia: revízia 1 (nové položky cenníka: 0, ceny „príklad“ položkám bez ceny: 0, vlastná prirážka položkám cenníka: 0, doplnené merné jednotky položkám cenníka: 0, šablóna miestnosti „Chodba“ dostala značku chodba)',
      ])
      expect(await pocetCien()).toBe(pred)
      const [b16] = await db().select({ mj: katalogPolozka.mj }).from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, 'elektroinstalacia'), eq(katalogPolozka.nazov, 'B16')))
      expect(b16?.mj).toBe('kpl')
      // nová revízia odkazuje na tú istú novú položku (nezaložila sa znova) a riadok má MJ firmy
      const nova = (await aktivneDefinicieDb(db(), ['elektroinstalacia'])).elektroinstalacia as string
      const def = (await nacitajDefinicie(db(), [nova]))[nova]!
      expect(katalogyDefinicie(def)).toContain(ramcek!.id)
      expect(def.kroky[2]!.dlazdice[0]!.sucasti.find((s) => s.id === 'b16')?.mj).toBe('kpl')
      const [chodba] = await db().select({ znacky: sablonaMiestnosti.znacky }).from(sablonaMiestnosti).where(eq(sablonaMiestnosti.nazov, 'Chodba'))
      expect(chodba?.znacky).toEqual(['moja', 'chodba'])
      const [kryt] = await db().select({ p: katalogPolozka.vlastnaPrirazka }).from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, 'elektroinstalacia'), eq(katalogPolozka.nazov, 'Kryt zásuvky s clonkami')))
      expect(kryt?.p).toBe('0.5000000000')
      // ďalšie naplnenie 04 už nerobí nič (revízia je) – ani pri vlastnej prirážke zrušenej Adminom
      await db().update(katalogPolozka).set({ vlastnaPrirazka: null }).where(and(eq(katalogPolozka.modulKod, 'elektroinstalacia'), eq(katalogPolozka.nazov, 'hrebeň prepojovací 1F')))
      expect((await naplnSpravu(db(), BEZ_DOPLNENIA)).definicie.elektroinstalacia.definicia).toBe(false)
      const [hreben] = await db().select({ p: katalogPolozka.vlastnaPrirazka }).from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, 'elektroinstalacia'), eq(katalogPolozka.nazov, 'hrebeň prepojovací 1F')))
      expect(hreben?.p).toBeNull()
    } finally {
      await db().update(katalogPolozka).set({ vlastnaPrirazka: '0.38' }).where(and(eq(katalogPolozka.modulKod, 'elektroinstalacia'), eq(katalogPolozka.nazov, 'Kryt zásuvky s clonkami')))
      await db().update(katalogPolozka).set({ vlastnaPrirazka: '1.2' }).where(and(eq(katalogPolozka.modulKod, 'elektroinstalacia'), eq(katalogPolozka.nazov, 'hrebeň prepojovací 1F')))
      await db().update(katalogPolozka).set({ mj: 'ks' }).where(and(eq(katalogPolozka.modulKod, 'elektroinstalacia'), eq(katalogPolozka.nazov, 'B16')))
      await db().update(sablonaMiestnosti).set({ znacky: ['chodba'] }).where(eq(sablonaMiestnosti.nazov, 'Chodba'))
    }
  })

  it('05 sa naplní iba bez revízie: nové položky a ceny sa nezaložia znova, prirážky, názvy, MJ ani údaje firmy sa neprepíšu; 04 s vytiahnutým pomocníkom rovnako', async () => {
    const id05 = (await aktivneDefinicieDb(db(), ['podlaha'])).podlaha as string
    const pocetCien = async () => (await db().execute<{ n: number }>(sql`select count(*)::int n from katalog_cena`)).rows[0]?.n
    const pred = await pocetCien()
    const podlaNazvu = (nazov: string) => and(eq(katalogPolozka.modulKod, 'podlaha'), eq(katalogPolozka.nazov, nazov))
    const [vinyl] = await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(podlaNazvu('Podlaha vinylová SPC, klik sys.'))
    // Admin by 05 vymazal (iba v teste), zmenil prirážku laminátu, MJ a údaje podložky
    await db().update(nastavenieModulu).set({ definiciaId: null }).where(eq(nastavenieModulu.modulKod, 'podlaha'))
    await db().delete(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, id05))
    await db().update(katalogPolozka).set({ vlastnaPrirazka: '0.3' }).where(podlaNazvu('Podlaha laminátová HOME Classic, klik sys.'))
    await db().update(katalogPolozka).set({ mj: 'rol', udaje: { vyrobca: 'Iný' } }).where(podlaNazvu('Podložka Silenzio Duo'))
    try {
      const v = await naplnSpravu(db(), BEZ_DOPLNENIA)
      expect(v.definicie.podlaha).toEqual({ definicia: true, novePolozky: 0, cenyPrikladu: 0, vlastnePrirazky: 0, doplneneMj: 0, chybajucePolozky: [], vynechanePrepojenie: false })
      expect(popisDefinicii(v.definicie)).toEqual([
        'definícia konfigurátora 05 Podlaha: revízia 1 (nové položky cenníka: 0, ceny „príklad“ položkám bez ceny: 0, vlastná prirážka položkám cenníka: 0, doplnené merné jednotky položkám cenníka: 0)',
      ])
      expect(await pocetCien()).toBe(pred)
      const nova = (await aktivneDefinicieDb(db(), ['podlaha'])).podlaha as string
      expect(katalogyDefinicie((await nacitajDefinicie(db(), [nova]))[nova]!)).toContain(vinyl!.id)
      const [lam] = await db().select({ p: katalogPolozka.vlastnaPrirazka }).from(katalogPolozka).where(podlaNazvu('Podlaha laminátová HOME Classic, klik sys.'))
      expect(lam?.p).toBe('0.3000000000')
      const [pod] = await db().select({ mj: katalogPolozka.mj, udaje: katalogPolozka.udaje }).from(katalogPolozka).where(podlaNazvu('Podložka Silenzio Duo'))
      expect(pod).toEqual({ mj: 'rol', udaje: { vyrobca: 'Iný' } })
      // ďalšie naplnenie 05 už nerobí nič (revízia je)
      expect((await naplnSpravu(db(), BEZ_DOPLNENIA)).definicie.podlaha.definicia).toBe(false)
    } finally {
      await db().update(katalogPolozka).set({ vlastnaPrirazka: '0.2987137302' }).where(podlaNazvu('Podlaha laminátová HOME Classic, klik sys.'))
      await db().update(katalogPolozka).set({ mj: 'bal', udaje: { vyrobca: 'EGGER', kodProduktu: '5341500B' } }).where(podlaNazvu('Podložka Silenzio Duo'))
    }
  })

  it('05 bez plávajúcej podlahy v aktívnej 01: prepojenie, návrh a štart „ako pokládka“ sa vynechajú s hlásením, definícia sa uloží', async () => {
    const aktivne = await aktivneDefinicieDb(db())
    const id05 = aktivne.podlaha as string
    const id01 = aktivne['stavba-praca'] as string
    const def01 = (await nacitajDefinicie(db(), [id01]))[id01]!
    // Admin v 01 premenoval parameter typu plávajúcej podlahy (nová revízia 01) – prepojenie 05 na `typ` nesedí
    const ina01 = structuredClone(def01)
    const plavajuca = ina01.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === 'plavajuca')!
    plavajuca.parametre = plavajuca.parametre.map((p) => (p.id === 'typ' ? { ...p, id: 'druh' } : p))
    plavajuca.nazovRiadku = plavajuca.nazovRiadku.map((c) => (typeof c === 'object' && 'parameter' in c && c.parameter === 'typ' ? { ...c, parameter: 'druh' } : c))
    expect(overDefiniciu(ina01).ok).toBe(true)
    const [r01] = await db().insert(konfiguratorDefinicia).values({ modulKod: 'stavba-praca', revizia: 99, format: 1, dokument: ina01 as unknown as Record<string, unknown> }).returning({ id: konfiguratorDefinicia.id })
    await db().update(nastavenieModulu).set({ definiciaId: r01!.id }).where(eq(nastavenieModulu.modulKod, 'stavba-praca'))
    await db().update(nastavenieModulu).set({ definiciaId: null }).where(eq(nastavenieModulu.modulKod, 'podlaha'))
    await db().delete(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, id05))
    try {
      const v = await naplnSpravu(db(), BEZ_DOPLNENIA)
      expect(v.definicie.podlaha).toMatchObject({ definicia: true, vynechanePrepojenie: true })
      expect(popisDefinicii(v.definicie)).toContain('POZOR: návrh podláh zo Stavby – práca sa v konfigurátore 05 vynechal – jeho plávajúca podlaha v aktívnej definícii nesedí')
      const nova = (await aktivneDefinicieDb(db(), ['podlaha'])).podlaha as string
      const def = (await nacitajDefinicie(db(), [nova]))[nova]!
      expect(def.kroky[0]!.dlazdice[0]!.prepojenie).toBeUndefined()
      expect(def.kroky[0]!.dlazdice[0]!.navrhyMiestnosti?.map((n) => n.id)).toEqual(['izby', 'byt'])
      expect(def.rychleStarty.map((x) => x.id)).toEqual(['izby', 'byt'])
    } finally {
      await db().update(nastavenieModulu).set({ definiciaId: id01 }).where(eq(nastavenieModulu.modulKod, 'stavba-praca'))
      await db().delete(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, r01!.id))
    }
  })

  it('03 bez stierkovania v aktívnej 01: odporúčanie z iného konfigurátora sa vynechá s hlásením, definícia sa uloží', async () => {
    const aktivne = await aktivneDefinicieDb(db())
    const id03 = aktivne.zdravotechnika as string
    const id01 = aktivne['stavba-praca'] as string
    await db().update(nastavenieModulu).set({ definiciaId: null }).where(sql`${nastavenieModulu.modulKod} in ('zdravotechnika', 'stavba-praca')`)
    await db().delete(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, id03))
    try {
      const v = await naplnSpravu(db(), BEZ_DOPLNENIA)
      expect(v.definicie.zdravotechnika).toMatchObject({ definicia: true, vynechaneOdporucania: ['V Stavbe – práca sa stierkuje a maľuje – radiátory sa pri tom zvyčajne zložia a vrátia späť.'] })
      expect(popisDefinicii(v.definicie)).toContain(
        'POZOR: odporúčanie „V Stavbe – práca sa stierkuje a maľuje – radiátory sa pri tom zvyčajne zložia a vrátia späť.“ sa v konfigurátore 03 vynechalo – v konfigurátore, na ktorý odkazuje, jeho podmienka nesedí',
      )
      const nove = (await aktivneDefinicieDb(db(), ['zdravotechnika'])).zdravotechnika as string
      const d = (await nacitajDefinicie(db(), [nove]))[nove]!
      expect(d.kroky[3]!.odporucania).toEqual([])
      expect(d.kroky[4]!.odporucania).toHaveLength(1)
      // pôvodná 03 späť (ostatné testy rátajú s odporúčaním)
      await db().update(nastavenieModulu).set({ definiciaId: null }).where(eq(nastavenieModulu.modulKod, 'zdravotechnika'))
      await db().delete(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, nove))
    } finally {
      await db().update(nastavenieModulu).set({ definiciaId: id01 }).where(eq(nastavenieModulu.modulKod, 'stavba-praca'))
    }
    expect((await naplnSpravu(db(), BEZ_DOPLNENIA)).definicie.zdravotechnika).toMatchObject({ definicia: true, vynechaneOdporucania: [] })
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
    // konfigurátor bez definície sa vynechá (k16: Podlaha ju má – druhý kód je posledný v poradí, `GENERICKY` z e2e/priprava;
    // od k17 má definíciu každý modul – test si ju zruší)
    const obnov = await bezDefinicie(db(), ['rezijne-naklady'])
    try {
      expect(await aktivneDefinicieDb(db(), ['stavba-praca', 'rezijne-naklady'])).toEqual({ 'stavba-praca': definiciaId })
    } finally {
      await obnov()
    }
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

describe('konfigurátor 04 v zákazke (zlúčené riadky, predaj z cenníka, strážca)', () => {
  it('Kompletná v novej zákazke zo šablóny: 34 zlúčených riadkov, riadky own s prirážkou cenníka, strážca prijme, zosúladenie 0, ✕ zlúčeného riadku jednou dávkou, skok na prvú časť', async () => {
    const mena = ['Obývačka', 'Kuchyňa', 'Spálňa', 'Detská izba', 'Kúpeľňa', 'WC', 'Chodba']
    await db().update(sablonaMiestnosti).set({ vNovejZakazke: true }).where(sql`${sablonaMiestnosti.nazov} in ('Obývačka', 'Kuchyňa', 'Spálňa', 'Detská izba', 'Kúpeľňa', 'WC', 'Chodba')`)
    try {
      const id04 = (await aktivneDefinicieDb(db(), ['elektroinstalacia'])).elektroinstalacia as string
      const def04 = (await nacitajDefinicie(db(), [id04]))[id04]!
      const definicie = { [id04]: def04 }
      const z = await db().transaction((tx) => zalozPrazdnuZakazkuDb(tx, { nazov: 'K15 elektro' }, eva))
      const s0 = await stavZakazky(z.zakazkaId)
      expect(s0.rozpocet.miestnosti.map((m) => m.nazov)).toEqual(mena)
      expect(s0.rozpocet.miestnosti.at(-1)?.znacky).toEqual(['chodba'])
      const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(def04))
      const prazdne04: KonfigModulu = { definiciaId: id04, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
      const k = pridajZoStartu(def04, def04.rychleStarty[0]!, prazdne04, s0.rozpocet.miestnosti, s0.rozpocet.vypocetMiestnosti, () => crypto.randomUUID()).konfig
      const ops = operacieKonfiguratora(s0.rozpocet, definicie, { modul: 'elektroinstalacia', konfig: k }, () => crypto.randomUUID(), { ceny })
      ok(await ulozDavkuDb(db(), davka(s0, ops), eva))
      const s1 = await stavZakazky(z.zakazkaId)
      const m04 = s1.rozpocet.moduly.find((m) => m.kod === 'elektroinstalacia')!
      const generovane = m04.polozky.filter((p) => p.konfigKluc !== null)
      expect(generovane).toHaveLength(34)
      expect(generovane.every((p) => /^k-[0-9a-f-]{36}:[a-z0-9-]+$/.test(p.konfigKluc as string))).toBe(true)
      expect(vypocitajZakazku(s1.rozpocet).moduly.elektroinstalacia?.predaj.zaokruhlene).toBe('2969.40')
      // riadky own: prirážka podľa cenníka na 10 miest (kryt zásuvky 1,2112 / 0,8777 − 1), hrebeň 120 %
      const kryt = generovane.find((p) => p.predmet === 'Kryt zásuvky s clonkami')
      expect(kryt).toMatchObject({ rezim: 'own', nakupMj: '0.8777', vlastnaPrirazka: '0.3799703771', mnozstvo: '25' })
      expect(generovane.find((p) => p.predmet === 'hrebeň prepojovací 1F')).toMatchObject({ rezim: 'own', vlastnaPrirazka: '1.2' })
      // snímka volieb nesie predaj a názov položiek 04
      expect(m04.konfig?.ceny[kryt!.katalogPolozkaId as string]).toMatchObject({ predaj: '1.2112', nazov: 'Kryt zásuvky s clonkami' })
      expect(zosuladModul(s1.rozpocet, definicie, 'elektroinstalacia', () => crypto.randomUUID())).toEqual([])
      // skok z Ponuky na zlúčený riadok krabíc = výskyt zásuviek (prvá časť)
      const krabice = generovane.find((p) => p.predmet === 'krabičky univerzálne')!
      expect(cielPolozky(s1.rozpocet, 'elektroinstalacia', krabice.id, { definicie })).toMatchObject({ druh: 'vyskyt', dlazdica: 'zasuvky', krok: 'miestnosti', sucast: 'krabica' })
      // ✕ krabíc: vypnú sa vo všetkých častiach (zásuvky, vypínače, internet) jednou zmenou volieb; sadra zanikne (0 krabíc)
      const g = generujModul({ definicia: def04, konfig: m04.konfig!, miestnosti: s1.rozpocet.miestnosti, vypocet: s1.rozpocet.vypocetMiestnosti, zdroje: {} })
      const zlozenie = g.riadky.find((r) => r.konfigKluc === krabice.konfigKluc)!.zlozenie!
      expect(zlozenie.map((c) => c.dlazdica)).toEqual(['zasuvky', 'vypinace', 'internet'])
      const bez = odoberRiadok(m04.konfig!, krabice.konfigKluc as string, zlozenie)
      expect(bez.casti?.map((c) => c.dlazdica)).toEqual(['zasuvky', 'vypinace', 'internet'])
      ok(await ulozDavkuDb(db(), davka(s1, operacieKonfiguratora(s1.rozpocet, definicie, { modul: 'elektroinstalacia', konfig: bez.konfig }, () => crypto.randomUUID(), { ceny })), eva))
      const s2 = await stavZakazky(z.zakazkaId)
      const predmety = s2.rozpocet.moduly.find((m) => m.kod === 'elektroinstalacia')!.polozky.map((p) => p.predmet)
      expect(predmety).not.toContain('krabičky univerzálne')
      expect(predmety).not.toContain('sádra inštalatérska')
      expect(predmety).toHaveLength(32)
    } finally {
      await db().update(sablonaMiestnosti).set({ vNovejZakazke: false })
    }
  })
})

describe('konfigurátor 05 v zákazke (údaje výrobku v riadku, strážca, hlavná súčasť, vypnutý riadok)', () => {
  it('Laminát do izieb vo vzore: 4 generované riadky vedľa pôvodných (bez zmeny), údaje položky v riadku, strážca prijme a odmietne zmenu údajov, zosúladenie 0; ✕ podložky odoberie výskyt; vypnutý riadok podlahy ponechá lišty', async () => {
    const id05 = (await aktivneDefinicieDb(db(), ['podlaha'])).podlaha as string
    const def05 = (await nacitajDefinicie(db(), [id05]))[id05]!
    const definicie = { [id05]: def05 }
    const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'K16 podlaha' }, eva))
    const s0 = await stavZakazky(z.zakazkaId)
    const povodne = s0.rozpocet.moduly.find((m) => m.kod === 'podlaha')!.polozky
    expect(povodne).toHaveLength(4)
    const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(def05))
    const prazdne05: KonfigModulu = { definiciaId: id05, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
    const k = pridajZoStartu(def05, def05.rychleStarty[0]!, prazdne05, s0.rozpocet.miestnosti, s0.rozpocet.vypocetMiestnosti, () => crypto.randomUUID()).konfig
    const uloz = async (s: NacitanaVerzia, konfig: KonfigModulu) => ok(await ulozDavkuDb(db(), davka(s, operacieKonfiguratora(s.rozpocet, definicie, { modul: 'podlaha', konfig }, () => crypto.randomUUID(), { ceny })), eva))
    await uloz(s0, k)
    const s1 = await stavZakazky(z.zakazkaId)
    const m05 = s1.rozpocet.moduly.find((m) => m.kod === 'podlaha')!
    const generovane = m05.polozky.filter((p) => p.konfigKluc !== null)
    expect(generovane.map((p) => [p.predmet, p.mnozstvo, p.rezim])).toEqual([
      ['Podlaha laminátová HOME Classic, klik sys. – Obývačka, Spálňa, Detská izba', '48.55', 'own'],
      ['Podložka Silenzio Duo', '4', 'own'],
      ['Soklová lišta', '20', 'own'],
      ['Lišta prechodová', '2', 'own'],
    ])
    // pôvodné položky ostávajú (vedľa generovaných v tej istej sekcii „Materiál“)
    expect(m05.polozky.filter((p) => p.konfigKluc === null)).toEqual(povodne)
    expect(new Set(m05.polozky.map((p) => p.sekciaId)).size).toBe(1)
    // údaje položky cenníka v riadku (výrobca, dekor, rozmer, kód) – ponuka ich ukáže ako pri ručnej položke
    expect(generovane[0]?.udaje).toEqual({ vyrobca: 'EGGER', popis: 'Dub Lausanne svetlý', rozmer: '1292x193x10', kodProduktu: 'EHL085' })
    expect(generovane[3]?.udaje).toEqual({ vyrobca: 'EGGER', kodProduktu: 'EF3P00329' })
    expect(m05.konfig?.ceny[generovane[0]!.katalogPolozkaId as string]).toMatchObject({ predaj: '21.708', nazov: 'Podlaha laminátová HOME Classic, klik sys.', udaje: { vyrobca: 'EGGER' } })
    // modul = 955,04 € pôvodných + 1 474,05 € generovaných
    expect(vypocitajZakazku(s1.rozpocet).moduly.podlaha?.predaj.presne).toMatch(/^2429\.08739/)
    expect(zosuladModul(s1.rozpocet, definicie, 'podlaha', () => crypto.randomUUID())).toEqual([])
    expect(await ulozDavkuDb(db(), davka(s1, [{ typ: 'polozka.uprav', modul: 'podlaha', id: generovane[0]!.id, zmeny: { udaje: { vyrobca: 'Iný' } } }]), eva)).toEqual({ ok: false, dovod: 'neplatne', sprava: CHYBA_GENEROVANEHO })
    // ✕ v rozpočte pri podložke (hlavná súčasť) odoberie jej výskyt – dlaždica sa vypne, riadok zmizne
    const bez = odoberRiadok(m05.konfig!, generovane[1]!.konfigKluc as string, undefined, def05)
    expect(bez.konfig.dlazdice.podlozka?.zapnuta).toBe(false)
    await uloz(s1, bez.konfig)
    const s2 = await stavZakazky(z.zakazkaId)
    expect(s2.rozpocet.moduly.find((m) => m.kod === 'podlaha')!.polozky.filter((p) => p.konfigKluc !== null).map((p) => p.predmet)).toEqual([
      'Podlaha laminátová HOME Classic, klik sys. – Obývačka, Spálňa, Detská izba',
      'Soklová lišta',
      'Lišta prechodová',
    ])
    // vypnutý riadok podlahy („podlahu kupuje klient“): lišty ostávajú
    const m2 = s2.rozpocet.moduly.find((m) => m.kod === 'podlaha')!
    const p1 = m2.konfig!.dlazdice.podlaha!.vyskyty[0]!.id
    await uloz(s2, prepniHlavnyRiadok(m2.konfig!, 'podlaha', p1))
    const s3 = await stavZakazky(z.zakazkaId)
    expect(s3.rozpocet.moduly.find((m) => m.kod === 'podlaha')!.polozky.filter((p) => p.konfigKluc !== null).map((p) => p.predmet)).toEqual(['Soklová lišta', 'Lišta prechodová'])
    expect(s3.rozpocet.moduly.find((m) => m.kod === 'podlaha')!.konfig!.dlazdice.podlaha!.vyskyty[0]!.hlavnyVypnuty).toBe(true)
  })
})
