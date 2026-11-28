/**
 * Spoločný pomocník naplnenia 06 – 18 nad testovacou databázou (vzorová zákazka, 01 – 05 naplnené) s testovacím
 * registrom (lib/testy/naplnenie.ts): nové položky (príklad, cena firmy), ceny iba bez záznamu ceny, vlastné prirážky
 * iba pri `predajZCennika`, MJ, značky šablón, revízia 1 a ukazovateľ, krížové odkazy dvojprechodom (08 ↔ 17 v tom
 * istom behu, na 01 sedí, na 03 nesedí), `vynechaj` riadku, chyby naplnenia (nič sa nezapíše), idempotencia.
 *
 * Vzor DB testu naplnenia modulu pre definičné balíky (MILNIK-1.md): `naplnSpravu(db(), { register: [] })` naplní
 * 01 – 05, `naplnSpravu(db(), { register: [NAPLNENIE_…] })` (alebo `naplnSpravu(db())` s celým registrom) modul.
 */
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { katalogCena, katalogPolozka, konfiguratorDefinicia, nastavenieModulu, sablonaMiestnosti } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import {
  NAPLNENIE_TEST_08,
  NAPLNENIE_TEST_15_BEZ_VYNECHANIA,
  NAPLNENIE_TEST_16_ZLE,
  NAZVY_TESTU,
  ODPORUCANIE_Z_03,
  REGISTER_TESTU,
} from '@/lib/testy/naplnenie'
import { citajSubor } from '@/lib/testy/data'
import { POPIS_PRIKLADU_CENY, aktivneDefinicieDb, nacitajDefinicie } from '../definicie'
import { naplnSpravu, popisNaplnenia } from '../naplnenie-spravy'
import { SUBOR_VZORU, seedVzorovejZakazky } from '../seed'
import type { VysledokModulu } from './typy'

/** Vzorová zákazka a naplnenie 01 – 05 (prázdny register). */
async function pripravVzor() {
  await vycistiDatabazu()
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  const v = await naplnSpravu(db(), { register: [] })
  expect(v.moduly).toEqual({})
}

const polozka = async (modul: string, nazov: string) => {
  const r = await db().select().from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, modul), eq(katalogPolozka.nazov, nazov)))
  expect(r, `${modul}: ${nazov}`).toHaveLength(1)
  return r[0]!
}
const ceny = (id: string) => db().select().from(katalogCena).where(eq(katalogCena.katalogPolozkaId, id))
const definiciaModulu = async (kod: string) => {
  const id = (await aktivneDefinicieDb(db(), [kod]))[kod]
  return id ? (await nacitajDefinicie(db(), [id]))[id] : undefined
}
const pocetAuditu = async () => (await db().execute<{ n: number }>(sql`select count(*)::int n from audit_log where operacia = 'sprava.naplnenie' and zdroj = 'system'`)).rows[0]!.n
/** Záznamy AuditLogu jedného modulu: položky, ceny, prirážky, MJ, značky, revízia a ukazovateľ. */
const zaznamyModulu = (m: VysledokModulu) => m.novePolozky + m.cenyPrikladu + m.cenyFirmy + m.vlastnePrirazky + m.doplneneMj + m.znackySablon + 2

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

afterAll(async () => {
  await zatvorDb()
})

describe('naplnenie modulov z registra (08 ↔ 17, 15)', () => {
  beforeAll(pripravVzor)

  it('založí položky, ceny, prirážky, MJ, značky a revíziu 1; krížové odkazy vidia moduly toho istého behu', async () => {
    const auditPred = await pocetAuditu()
    const sablonaPred = (await db().select().from(sablonaMiestnosti).where(eq(sablonaMiestnosti.nazov, 'Spálňa')))[0]!
    const v = await naplnSpravu(db(), { register: REGISTER_TESTU })

    // poradie podľa čísel modulov (register mal 17 pred 08)
    expect(Object.keys(v.moduly)).toEqual(['kovovyroba', 'calunenie', 'klimatizacie'])
    expect(v.moduly).toEqual({
      kovovyroba: {
        // zábradlie a kotva (HÁČIKY firma má) · príklad zábradliu · cena firmy kotve · prirážky HÁČIKY 0,15 a kotva 0,3
        novePolozky: 2,
        cenyPrikladu: 1,
        cenyFirmy: 1,
        vlastnePrirazky: 2,
        doplneneMj: 0,
        znackySablon: 1,
        chybajucePolozky: [
          { modul: 'stavba-praca', nazov: NAZVY_TESTU.chybajuca01 },
          { modul: 'kovovyroba', nazov: NAZVY_TESTU.chybajuca },
        ],
        vynechane: [`odporúčanie „${ODPORUCANIE_Z_03}“`],
      },
      calunenie: { novePolozky: 0, cenyPrikladu: 0, cenyFirmy: 0, vlastnePrirazky: 0, doplneneMj: 0, znackySablon: 0, chybajucePolozky: [], vynechane: ['materiál „Materiál k práci“ k práci konfigurátora 01'] },
      klimatizacie: {
        // jednotka (príklad, bez MJ → ks) · príklad montáži bez ceny · bez predajZCennika žiadna vlastná prirážka
        novePolozky: 1,
        cenyPrikladu: 2,
        cenyFirmy: 0,
        vlastnePrirazky: 0,
        doplneneMj: 1,
        znackySablon: 1,
        chybajucePolozky: [{ modul: 'klimatizacie', nazov: NAZVY_TESTU.chybajuca }],
        vynechane: ['prepojenie dlaždice „Konzola“ na konfigurátor 08 Kovovýroba'],
      },
    })
    expect(popisNaplnenia(v)).toEqual([
      'definícia konfigurátora 08 Kovovýroba: revízia 1 (nové položky cenníka: 2, ceny „príklad“: 1, ceny firmy: 1, vlastná prirážka položkám cenníka: 2, doplnené merné jednotky položkám cenníka: 0, šablóny miestností s novou značkou: 1)',
      `POZOR: konfigurátor 08 Kovovýroba: položka cenníka „${NAZVY_TESTU.chybajuca01}“ v module 01 nie je – voľba alebo riadok ostali bez nej (doplňte ju v cenníku)`,
      `POZOR: konfigurátor 08 Kovovýroba: položka cenníka „${NAZVY_TESTU.chybajuca}“ v module 08 nie je – voľba alebo riadok ostali bez nej (doplňte ju v cenníku)`,
      `POZOR: konfigurátor 08 Kovovýroba: vynechané (v konfigurátore, na ktorý odkazuje, nesedí) – odporúčanie „${ODPORUCANIE_Z_03}“`,
      'definícia konfigurátora 15 Čalúnenie: revízia 1 (nové položky cenníka: 0, ceny „príklad“: 0, vlastná prirážka položkám cenníka: 0, doplnené merné jednotky položkám cenníka: 0)',
      'POZOR: konfigurátor 15 Čalúnenie: vynechané (v konfigurátore, na ktorý odkazuje, nesedí) – materiál „Materiál k práci“ k práci konfigurátora 01',
      'definícia konfigurátora 17 Klimatizácie: revízia 1 (nové položky cenníka: 1, ceny „príklad“: 2, vlastná prirážka položkám cenníka: 0, doplnené merné jednotky položkám cenníka: 1, šablóny miestností s novou značkou: 1)',
      `POZOR: konfigurátor 17 Klimatizácie: položka cenníka „${NAZVY_TESTU.chybajuca}“ v module 17 nie je – voľba alebo riadok ostali bez nej (doplňte ju v cenníku)`,
      'POZOR: konfigurátor 17 Klimatizácie: vynechané (v konfigurátore, na ktorý odkazuje, nesedí) – prepojenie dlaždice „Konzola“ na konfigurátor 08 Kovovýroba',
    ])
    // každý zápis = jeden záznam AuditLogu (zdroj system)
    expect(await pocetAuditu()).toBe(auditPred + Object.values(v.moduly).reduce((s, m) => s + zaznamyModulu(m), 0))

    // nové položky: sekcia, poradie za položkami modulu, údaje iba novej; MJ doplnená z definície
    const haciky = await polozka('kovovyroba', NAZVY_TESTU.haciky)
    const zabradlie = await polozka('kovovyroba', NAZVY_TESTU.zabradlie)
    const kotva = await polozka('kovovyroba', NAZVY_TESTU.kotva)
    expect(zabradlie).toMatchObject({ mj: 'bm', sekcia: 'Kovovýroba', udaje: { popis: 'oceľ, prášková farba' }, aktivna: true, vlastnaPrirazka: null })
    expect(kotva).toMatchObject({ mj: 'ks', sekcia: 'Kovovýroba', udaje: {}, vlastnaPrirazka: '0.3000000000' })
    expect(zabradlie.poradie).toBeGreaterThan(haciky.poradie)
    expect(kotva.poradie).toBe(zabradlie.poradie + 1)
    const jednotka = await polozka('klimatizacie', NAZVY_TESTU.jednotka)
    expect(jednotka).toMatchObject({ mj: 'ks', vlastnaPrirazka: null })

    // ceny: príklad (rucne + popis), cena firmy (import), HÁČIKY s cenou firmy bez zmeny, montáž bez ceny dostala príklad
    expect(await ceny(zabradlie.id)).toMatchObject([{ nakupMj: '150.0000', predajMj: '165.0000', zdroj: 'rucne', zdrojPopis: POPIS_PRIKLADU_CENY }])
    expect(await ceny(kotva.id)).toMatchObject([{ nakupMj: '10.0000', predajMj: '13.0000', zdroj: 'import', zdrojPopis: 'ROZPOCET_VZOR_opraveny.xlsx, hárok Kovovýroba, riadok 99' }])
    expect(await ceny(haciky.id)).toMatchObject([{ nakupMj: '6.6000', predajMj: '7.5900', zdroj: 'import' }])
    expect(haciky.vlastnaPrirazka).toBe('0.1500000000')
    expect((await polozka('kovovyroba', 'Zrkadlo')).vlastnaPrirazka).toBeNull()
    expect(await ceny((await polozka('klimatizacie', NAZVY_TESTU.montaz)).id)).toMatchObject([{ nakupMj: '60.0000', predajMj: '66.0000', zdroj: 'rucne', zdrojPopis: POPIS_PRIKLADU_CENY }])

    // značky šablóne Spálňa: 08 pridal spalna, 17 už iba klima (iba pridať)
    expect((await db().select().from(sablonaMiestnosti).where(eq(sablonaMiestnosti.id, sablonaPred.id)))[0]!.znacky).toEqual([...sablonaPred.znacky, 'spalna', 'klima'])

    // revízia 1 a ukazovateľ; odkazy na položky iného modulu (01 a nová položka 17) a krížové odkazy
    const revizie = await db().select().from(konfiguratorDefinicia).where(inArray(konfiguratorDefinicia.modulKod, ['kovovyroba', 'klimatizacie', 'calunenie']))
    expect(revizie.map((r) => r.revizia)).toEqual([1, 1, 1])
    const d08 = (await definiciaModulu('kovovyroba'))!
    const d17 = (await definiciaModulu('klimatizacie'))!
    const d15 = (await definiciaModulu('calunenie'))!
    expect(d08.kroky[0]!.odporucania.map((o) => o.zKonfiguratora?.modul)).toEqual(['klimatizacie', 'stavba-praca'])
    expect(d08.kroky[0]!.dlazdice.find((x) => x.id === 'cudziaNova')!.cena).toEqual({ druh: 'katalog', katalog: jednotka.id })
    expect(d08.kroky[0]!.dlazdice.find((x) => x.id === 'cudzia')!.cena).toEqual({ druh: 'katalog', katalog: (await polozka('stavba-praca', NAZVY_TESTU.pokladka01)).id })
    expect(d08.kroky[0]!.dlazdice.find((x) => x.id === 'chyba')!.cena).toEqual({ druh: 'ziadna' })
    expect(katalogyDefinicie(d08)).toEqual(expect.arrayContaining([haciky.id, zabradlie.id, kotva.id]))
    expect(d17.kroky[0]!.odporucania.map((o) => o.zKonfiguratora?.modul)).toEqual(['kovovyroba'])
    expect(d17.kroky[0]!.dlazdice.map((x) => [x.id, x.prepojenie?.modul ?? null])).toEqual([
      ['jednotka', null],
      ['montaz', null],
      ['konzola', null],
      ['podlahovka', 'stavba-praca'],
    ])
    expect(d17.rychleStarty.map((r) => r.id)).toEqual(['jednotka'])
    expect(d15.kroky[0]!.dlazdice.map((x) => x.id)).toEqual(['doprava'])
  })

  it('druhé naplnenie nič nezmení (moduly s revíziou sa nepreplnia)', async () => {
    const pred = await snimka()
    const v = await naplnSpravu(db(), { register: REGISTER_TESTU })
    expect(v.moduly).toEqual({})
    expect(popisNaplnenia(v)).toEqual(['Nič nebolo treba doplniť.'])
    expect(await snimka()).toEqual(pred)
  })

  it('modul s revíziou sa nepreplní ani po zmene firmy (vymazaná cena príkladu, prirážka, MJ)', async () => {
    const zabradlie = await polozka('kovovyroba', NAZVY_TESTU.zabradlie)
    await db().delete(katalogCena).where(eq(katalogCena.katalogPolozkaId, zabradlie.id))
    await db().update(katalogPolozka).set({ vlastnaPrirazka: null, mj: '' }).where(eq(katalogPolozka.nazov, NAZVY_TESTU.haciky))
    const pred = await snimka()
    const v = await naplnSpravu(db(), { register: REGISTER_TESTU })
    expect(v.moduly).toEqual({})
    expect(await snimka()).toEqual(pred)
  })

  it('krížový odkaz, ktorý pomocník nepozná a riadok ho nevynechá, zastaví naplnenie – nič sa nezapíše', async () => {
    const id15 = (await aktivneDefinicieDb(db(), ['calunenie'])).calunenie!
    await db().update(nastavenieModulu).set({ definiciaId: null }).where(eq(nastavenieModulu.modulKod, 'calunenie'))
    await db().delete(konfiguratorDefinicia).where(eq(konfiguratorDefinicia.id, id15))
    const pred = await snimka()
    await expect(naplnSpravu(db(), { register: [NAPLNENIE_TEST_15_BEZ_VYNECHANIA] })).rejects.toThrow(
      'Definícia 15 Čalúnenie neprešla overením s ostatnými konfigurátormi: kroky.0.dlazdice.1.mnozstvo: Konfigurátor „stavba-praca“ nemá prácu „neexistujucaPraca“.',
    )
    expect(await snimka()).toEqual(pred)
  })

  it('definícia s chybou v dátach zastaví naplnenie s hláškou – nič sa nezapíše (ani položky iných modulov behu)', async () => {
    const pred = await snimka()
    await expect(naplnSpravu(db(), { register: [NAPLNENIE_TEST_16_ZLE, NAPLNENIE_TEST_15_BEZ_VYNECHANIA] })).rejects.toThrow('Definícia 16 Mobiliár neprešla overením: kroky: Dlaždica „stol“ je v definícii dvakrát.')
    expect(await snimka()).toEqual(pred)
    expect(await db().select().from(katalogPolozka).where(eq(katalogPolozka.nazov, 'Testovací stôl A2'))).toEqual([])
  })
})

describe('krížový odkaz na modul, ktorý definíciu nemá a v behu nie je', () => {
  beforeAll(pripravVzor)

  it('08 bez 17: odporúčanie zo 17 sa vynechá, nová položka 17 chýba', async () => {
    const v = await naplnSpravu(db(), { register: [NAPLNENIE_TEST_08] })
    expect(v.moduly.kovovyroba).toMatchObject({
      novePolozky: 2,
      chybajucePolozky: [
        { modul: 'stavba-praca', nazov: NAZVY_TESTU.chybajuca01 },
        { modul: 'kovovyroba', nazov: NAZVY_TESTU.chybajuca },
        { modul: 'klimatizacie', nazov: NAZVY_TESTU.jednotka },
      ],
      vynechane: ['odporúčanie „Test A2: ku klimatizácii sa hodia háčiky“', `odporúčanie „${ODPORUCANIE_Z_03}“`],
    })
    const d08 = (await definiciaModulu('kovovyroba'))!
    expect(d08.kroky[0]!.odporucania.map((o) => o.zKonfiguratora?.modul)).toEqual(['stavba-praca'])
    expect(await definiciaModulu('klimatizacie')).toBeUndefined()
  })
})
