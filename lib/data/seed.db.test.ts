import { and, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, dodavatel, katalogCena, katalogPolozka, polozka, vykres, zakazka } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { vypocitajZakazku, type Rozpocet } from '@/lib/kalkulacia'
import { citajSubor, zlateSucty } from '@/lib/testy/data'
import { nacitajVerziu } from './jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky, type VysledokSeedu } from './jadro/seed'
import { NAZOV_VZORU, poslednaVerzia, VZOR_ZAKAZKA_ID, zalozZakazkuSRozpoctom } from './jadro/zakazky'

const excel = citajSubor(SUBOR_VZORU)
let prvy: VysledokSeedu

async function pocty() {
  const [r] = (
    await db().execute<Record<string, number>>(sql`select
      (select count(*)::int from zakazka) zakazky, (select count(*)::int from verzia_rozpoctu) verzie,
      (select count(*)::int from modul) moduly, (select count(*)::int from polozka) polozky,
      (select count(*)::int from vymera) vymery, (select count(*)::int from katalog_polozka) katalog,
      (select count(*)::int from katalog_cena) ceny, (select count(*)::int from dodavatel) dodavatelia,
      (select count(*)::int from vykres) vykresy, (select count(*)::int from audit_log) audit`)
  ).rows
  return r
}

beforeAll(async () => {
  await vycistiDatabazu()
  prvy = await seedVzorovejZakazky(db(), excel)
})

afterAll(async () => {
  await zatvorDb()
})

describe('seed vzorovej zákazky', () => {
  it('založí zákazku „VZOR – s klimatizáciami“, verziu 1, 18 modulov, 365 položiek a 9 výmer', async () => {
    expect(prvy).toMatchObject({ stav: 'zalozena', zakazkaId: VZOR_ZAKAZKA_ID, moduly: 18, polozky: 365, vymery: 9 })
    const [z] = await db().select().from(zakazka).where(eq(zakazka.id, VZOR_ZAKAZKA_ID))
    expect(z?.nazov).toBe(NAZOV_VZORU)
    const v = await poslednaVerzia(db(), VZOR_ZAKAZKA_ID)
    expect(v?.cislo).toBe(1)
    expect(v?.uzamknutaKedy).toBeNull()
  })

  it('súčty zákazky načítanej z DB = zlaté hodnoty (každý modul na cent)', async () => {
    const v = await poslednaVerzia(db(), VZOR_ZAKAZKA_ID)
    const nacitana = await nacitajVerziu(db(), v?.id as string)
    const vysledok = vypocitajZakazku(nacitana?.rozpocet as NonNullable<typeof nacitana>['rozpocet'])
    const zlate = zlateSucty()
    expect(vysledok.predaj.zaokruhlene).toBe('66131.21')
    expect(vysledok.dph.dph).toBe('15210.18')
    expect(vysledok.dph.sDph).toBe('81341.39')
    expect(vysledok.zisk.zaokruhlene).toBe('10659.20')
    expect(vysledok.dph).toMatchObject({ zaklad: zlate.zakazka.bezDph, dph: zlate.zakazka.dph, sDph: zlate.zakazka.sDph })
    for (const m of zlate.moduly) {
      const r = vysledok.moduly[m.kod]
      expect({ kod: m.kod, naklad: r?.naklad.zaokruhlene, predaj: r?.predaj.zaokruhlene, zisk: r?.zisk.zaokruhlene, pocet: r?.pocetPoloziek }).toEqual({
        kod: m.kod,
        naklad: m.naklad,
        predaj: m.predaj,
        zisk: m.zisk,
        pocet: m.pocetPoloziek,
      })
    }
    // väzby Stavby a odvodené výmery
    const stavba = nacitana?.rozpocet.moduly.find((m) => m.kod === 'stavba-praca')
    expect(stavba?.polozky.filter((p) => p.vazba !== null)).toHaveLength(17)
    expect(nacitana?.rozpocet.vymery.find((x) => x.kod === 'malba_biela')?.vyraz).toBe('steny + stropy - malba_zelena')
    expect(vysledok.vymery.hodnoty.malba_biela).toBe('95.6')
    // verzie riadkov: všetky entity s verziou 1
    expect(Object.values(nacitana?.verzieRiadkov ?? {}).every((x) => x === 1)).toBe(true)
    expect(Object.keys(nacitana?.verzieRiadkov ?? {})).toHaveLength(1 + 18 + 9 + 365 + (nacitana?.riadky.sekcie.length ?? 0))
  })

  it('katalóg s cenami a pôvodom, dodávatelia, výkresy bez súboru, AuditLog „import“', async () => {
    if (prvy.stav !== 'zalozena') throw new Error('seed')
    expect(prvy.katalog.nove).toBeGreaterThan(300)
    expect(prvy.dodavatelia).toBeGreaterThan(0)
    expect(prvy.vykresy).toBeGreaterThan(0)
    const vykresy = await db().select().from(vykres).where(eq(vykres.zakazkaId, VZOR_ZAKAZKA_ID))
    expect(vykresy.every((x) => x.suborCesta === null)).toBe(true)
    expect(vykresy.map((x) => x.kod)).toContain('02_01')
    // položka r25 Stavby: katalóg (predmet, MJ, kód modulu, dodávateľ) a cena so zdrojom
    const [p] = await db()
      .select({ katalog: polozka.katalogPolozkaId, predmet: polozka.predmet, id: polozka.id })
      .from(polozka)
      .where(eq(polozka.predmet, 'Penetrovanie stien murárske práce'))
    expect(p?.katalog).toBeTruthy()
    const [k] = await db().select().from(katalogPolozka).where(eq(katalogPolozka.id, p?.katalog as string))
    expect(k).toMatchObject({ nazov: 'Penetrovanie stien murárske práce', modulKod: 'stavba-praca', mj: 'm2' })
    // dodávateľ Majer je pri riadku 9 Stavby (Demontáž vchodových dverí)
    const [r9] = await db()
      .select({ id: auditLog.entitaId })
      .from(auditLog)
      .where(and(eq(auditLog.entita, 'polozka'), sql`${auditLog.novaHodnota} -> 'povod' = '{"harok": "Stavba", "riadok": 9}'::jsonb`))
    const [p9] = await db().select().from(polozka).where(eq(polozka.id, r9?.id as string))
    expect(p9?.dodavatel).toBe('Majer')
    const [k9] = await db().select().from(katalogPolozka).where(eq(katalogPolozka.id, p9?.katalogPolozkaId as string))
    const [d] = await db().select().from(dodavatel).where(eq(dodavatel.id, k9?.dodavatelId as string))
    expect(d?.nazov).toBe('Majer')
    const ceny = await db().select().from(katalogCena).where(eq(katalogCena.katalogPolozkaId, k?.id as string))
    expect(ceny).toHaveLength(1)
    expect(ceny[0]).toMatchObject({ zdroj: 'import', zdrojZakazkaId: VZOR_ZAKAZKA_ID })
    expect(ceny[0]?.zdrojPopis).toBe('ROZPOCET_VZOR_opraveny.xlsx, hárok Stavba, riadok 25')
    expect(Number(ceny[0]?.predajMj)).toBeGreaterThan(Number(ceny[0]?.nakupMj))
    // audit založenia položky s pôvodom v Exceli
    const [a] = await db()
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entita, 'polozka'), eq(auditLog.entitaId, p?.id as string)))
    expect(a).toMatchObject({ zdroj: 'import', operacia: 'seed', pole: null, ktoId: null, zakazkaId: VZOR_ZAKAZKA_ID })
    expect(a?.novaHodnota).toMatchObject({ predmet: 'Penetrovanie stien murárske práce', modul: 'stavba-praca', povod: { harok: 'Stavba', riadok: 25 } })
    const importy = await db().select({ n: sql<number>`count(*)::int` }).from(auditLog).where(eq(auditLog.zdroj, 'import'))
    expect(importy[0]?.n).toBeGreaterThan(365)
  })

  it('opakovaný seed nič nezmení a nezduplikuje', async () => {
    const pred = await pocty()
    const druhy = await seedVzorovejZakazky(db(), excel)
    expect(druhy).toEqual({ stav: 'existuje', zakazkaId: VZOR_ZAKAZKA_ID })
    expect(await pocty()).toEqual(pred)
  })

  it('po zmazaní vzorovej zákazky ju seed založí znova a katalóg ani dodávateľov neduplikuje', async () => {
    const pred = await pocty()
    await db().delete(zakazka).where(eq(zakazka.id, VZOR_ZAKAZKA_ID))
    const znova = await seedVzorovejZakazky(db(), excel)
    expect(znova).toMatchObject({ stav: 'zalozena', katalog: { nove: 0, ceny: 0 }, dodavatelia: 0 })
    if (znova.stav === 'zalozena' && prvy.stav === 'zalozena') expect(znova.katalog.existujuce).toBe(prvy.katalog.nove)
    const po = await pocty()
    expect({ ...po, audit: 0 }).toEqual({ ...pred, audit: 0 })
  })

  it('súbežné seedy založia vzor iba raz', async () => {
    await db().delete(zakazka).where(eq(zakazka.id, VZOR_ZAKAZKA_ID))
    const vysledky = await Promise.all([seedVzorovejZakazky(db(), excel), seedVzorovejZakazky(db(), excel)])
    expect(vysledky.map((v) => v.stav).sort()).toEqual(['existuje', 'zalozena'])
    expect((await pocty())?.zakazky).toBe(1)
  })
})

describe('presnosť čísel cez databázu', () => {
  it('0.2143587421, 6.4930 a 33.155 sa vrátia bez straty; null ostane null, 0 ostane 0', async () => {
    const id = crypto.randomUUID()
    const rozpocet: Rozpocet = {
      sadzbaDph: '0.23',
      prenesenieDanovejPovinnosti: false,
      vymery: [{ kod: 'steny', nazov: 'Plocha stien', mj: 'm2', poradie: 1.5, hodnota: '33.155', vyraz: null }],
      miestnosti: [],
      vypocetMiestnosti: { plochaDveri: '1.6', plochaOkna: '1.8', sirkaDveri: '0.8', vyskaDveri: '2', vyskaMiestnosti: '2.6' },
      moduly: [
        {
          kod: 'stavba-praca',
          poradie: 1,
          nazov: 'Stavba – práca',
          skupina: 'stavba' as const,
          zapnuty: true,
          prirazka: '0.2143587421',
          sekcie: [{ id: 's', nazov: 'Sekcia', poradie: 1 }],
          polozky: [
            { id: 'a', sekciaId: 's', poradie: 1, predmet: 'A', mj: 'm2', vykres: '', dodavatel: '', poznamka: '', internaPoznamka: '', mnozstvo: '33.155', vazba: 'steny', vazbaPrerusena: false, nakupMj: '6.4930', rezim: 'inherit' as const, vlastnaPrirazka: null, pevnaCena: null, cennikovaCena: null, rabat: null, zapocitana: true, udaje: { miestnost: '1.01' }, katalogPolozkaId: null, konfigKluc: null },
            { id: 'b', sekciaId: 's', poradie: 1.25, predmet: 'B', mj: 'ks', vykres: 'V-1', dodavatel: '', poznamka: '', internaPoznamka: '', mnozstvo: '0', vazba: null, vazbaPrerusena: false, nakupMj: null, rezim: 'own' as const, vlastnaPrirazka: '0.38', pevnaCena: null, cennikovaCena: null, rabat: null, zapocitana: false, udaje: {}, katalogPolozkaId: null, konfigKluc: null },
          ],
          poznamky: [],
          termin: { rezim: 'dohoda' as const, od: null, do: null, text: 'cca. 5 týždňov' },
          platby: [{ podiel: '0.5', udalost: 'po podpise ZoD' }, { podiel: '0.5', udalost: 'po ukončení' }],
          konfig: null,
        },
      ],
    }
    const z = await db().transaction((tx) =>
      zalozZakazkuSRozpoctom(tx, { id, udaje: { nazov: 'Presnosť' }, rozpocet, ktoId: null, zdroj: 'rucne', operacia: 'test' }),
    )
    const n = await nacitajVerziu(db(), z.verziaId)
    const m = n?.rozpocet.moduly[0]
    expect(m?.prirazka).toBe('0.2143587421')
    expect(m?.termin.text).toBe('cca. 5 týždňov')
    expect(m?.polozky.map((p) => [p.predmet, p.poradie, p.nakupMj, p.mnozstvo, p.zapocitana, p.udaje])).toEqual([
      ['A', 1, '6.493', '33.155', true, { miestnost: '1.01' }],
      ['B', 1.25, null, '0', false, {}],
    ])
    expect(n?.rozpocet.vymery[0]).toMatchObject({ hodnota: '33.155', poradie: 1.5 })
    // v DB sú čísla s pevnou presnosťou stĺpca
    const surove = await db().execute<{ nakup_mj: string | null; mnozstvo: string | null }>(
      sql`select nakup_mj, mnozstvo from polozka p join modul m on m.id = p.modul_id where m.verzia_id = ${z.verziaId} order by p.poradie`,
    )
    expect(surove.rows).toEqual([
      { nakup_mj: '6.4930', mnozstvo: '33.155' },
      { nakup_mj: null, mnozstvo: '0.000' },
    ])
  })
})
