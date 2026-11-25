import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { adresaDatabazy, db, zatvorDb } from './klient.ts'
import { migrujAdresu, obnovTestovaciuDatabazu } from './migracie.ts'
import { modul, nastavenia, polozka, pouzivatel, sekcia, verziaRozpoctu, vymera, zakazka, zakazkaKlient } from './schema/index.ts'
import { vycistiDatabazu } from './testy/pomocky.ts'

/** Kód chyby PostgreSQL z výnimky Drizzle / node-postgres. */
async function kodChyby(akcia: Promise<unknown>): Promise<string | undefined> {
  try {
    await akcia
  } catch (chyba) {
    const e = chyba as { code?: string; cause?: { code?: string } }
    return e.cause?.code ?? e.code
  }
  return undefined
}

async function zalozVerziu(cislo = 1) {
  const [z] = await db().insert(zakazka).values({ nazov: 'Byt Ružinov' }).returning()
  const [v] = await db()
    .insert(verziaRozpoctu)
    .values({ zakazkaId: z!.id, cislo })
    .returning()
  const [m] = await db()
    .insert(modul)
    .values({ verziaId: v!.id, kod: 'stavba-praca', poradie: 1, nazov: 'Stavba – práca', skupina: 'stavba' })
    .returning()
  const [s] = await db().insert(sekcia).values({ modulId: m!.id, nazov: 'Búracie práce', poradie: 1 }).returning()
  return { zakazka: z!, verzia: v!, modul: m!, sekcia: s! }
}

afterAll(async () => {
  await zatvorDb()
})

describe('migrácie', () => {
  it('na čistej databáze vytvoria všetky tabuľky, triggery a riadok nastavení; druhý beh nič nezmení', async () => {
    const adresa = adresaDatabazy()
    await zatvorDb()
    await obnovTestovaciuDatabazu(adresa)

    const tabulky = await db().execute<{ tablename: string }>(
      sql`select tablename from pg_tables where schemaname = 'public' order by tablename`,
    )
    expect(tabulky.rows.map((r) => r.tablename)).toEqual([
      'agent_navrh',
      'agent_pravidlo',
      'agent_skript',
      'agent_uloha',
      'ai_navrh',
      'ai_spotreba',
      'audit_log',
      'cislovanie_zakazok',
      'dodavatel',
      'dvojfaktor',
      'firma',
      'katalog_cena',
      'katalog_polozka',
      'konfigurator_definicia',
      'logo_ponuky',
      'merna_jednotka',
      'miestnost',
      'modul',
      'nastavenia',
      'nastavenie_modulu',
      'obmedzenie_pokusov',
      'obrazok_cennika',
      'overenie',
      'polozka',
      'pouzivatel',
      'relacia',
      'sablona_miestnosti',
      'sablona_sekcie',
      'sekcia',
      'ucet_prihlasenia',
      'ulozena_davka',
      'verzia_rozpoctu',
      'vykres',
      'vymera',
      'zakazka',
      'zakazka_cislo_firmy',
      'zakazka_klient',
      'zostava',
      'zostava_polozka',
    ])
    const triggery = await db().execute<{ pocet: number }>(
      sql`select count(*)::int as pocet from information_schema.triggers where trigger_schema = 'public'`,
    )
    expect(triggery.rows[0]?.pocet).toBeGreaterThanOrEqual(23)
    const [n] = await db().select().from(nastavenia)
    expect(n).toMatchObject({ id: 1, predvolenaSadzbaDph: '0.2300', predvolenaPrirazka: '0.2000000000', aiZapnute: true })

    const pred = await db().execute<{ pocet: number }>(sql`select count(*)::int as pocet from drizzle.__drizzle_migrations`)
    await migrujAdresu(adresa)
    const po = await db().execute<{ pocet: number }>(sql`select count(*)::int as pocet from drizzle.__drizzle_migrations`)
    expect(po.rows[0]?.pocet).toBe(pred.rows[0]?.pocet)
  })
})

describe('obmedzenia schémy', () => {
  beforeEach(async () => {
    await vycistiDatabazu()
  })

  it('kód modulu je jedinečný vo verzii, ale nie naprieč verziami', async () => {
    const { verzia, zakazka: z } = await zalozVerziu()
    const duplicita = db()
      .insert(modul)
      .values({ verziaId: verzia.id, kod: 'stavba-praca', poradie: 2, nazov: 'Iný', skupina: 'stavba' })
    expect(await kodChyby(duplicita)).toBe('23505')

    const [v2] = await db().insert(verziaRozpoctu).values({ zakazkaId: z.id, cislo: 2 }).returning()
    await db()
      .insert(modul)
      .values({ verziaId: v2!.id, kod: 'stavba-praca', poradie: 1, nazov: 'Stavba – práca', skupina: 'stavba' })
  })

  it('kód výmery je jedinečný vo verzii a číslo verzie v zákazke', async () => {
    const { verzia, zakazka: z } = await zalozVerziu()
    await db().insert(vymera).values({ verziaId: verzia.id, kod: 'steny', nazov: 'Plocha stien', mj: 'm²', hodnota: '120.5' })
    expect(
      await kodChyby(db().insert(vymera).values({ verziaId: verzia.id, kod: 'steny', nazov: 'Znova', mj: 'm²' })),
    ).toBe('23505')
    expect(await kodChyby(db().insert(verziaRozpoctu).values({ zakazkaId: z.id, cislo: 1 }))).toBe('23505')
  })

  it('null (bez ceny, bez množstva) sa nezamieňa s nulou', async () => {
    const { modul: m, sekcia: s } = await zalozVerziu()
    const [bez] = await db()
      .insert(polozka)
      .values({ modulId: m.id, sekciaId: s.id, poradie: 1, predmet: 'Bez ceny' })
      .returning()
    const [nula] = await db()
      .insert(polozka)
      .values({ modulId: m.id, sekciaId: s.id, poradie: 2, predmet: 'Nula', mnozstvo: '0', nakupMj: '0' })
      .returning()
    const [citanaBez] = await db().select().from(polozka).where(eq(polozka.id, bez!.id))
    const [citanaNula] = await db().select().from(polozka).where(eq(polozka.id, nula!.id))
    expect(citanaBez).toMatchObject({ mnozstvo: null, nakupMj: null, pevnaCena: null, vlastnaPrirazka: null, rabat: null })
    expect(citanaNula).toMatchObject({ mnozstvo: '0.000', nakupMj: '0.0000' })
    expect(citanaBez?.rezim).toBe('inherit')
    expect(citanaBez?.zapocitana).toBe(true)
    expect(citanaBez?.udaje).toEqual({})
  })

  it('numeric uloží a vráti 0.2143587421 a 6.4930 bez straty presnosti', async () => {
    const { modul: m, sekcia: s } = await zalozVerziu()
    await db().update(modul).set({ prirazka: '0.2143587421' }).where(eq(modul.id, m.id))
    const [p] = await db()
      .insert(polozka)
      .values({
        modulId: m.id,
        sekciaId: s.id,
        poradie: 1,
        predmet: 'Penetrácia',
        mnozstvo: '6.36',
        nakupMj: '6.4930',
        vlastnaPrirazka: '0.2143587421',
        pevnaCena: '30.8',
        rabat: '0.35',
      })
      .returning()
    const [m2] = await db().select().from(modul).where(eq(modul.id, m.id))
    const [p2] = await db().select().from(polozka).where(eq(polozka.id, p!.id))
    expect(m2?.prirazka).toBe('0.2143587421')
    expect(p2?.nakupMj).toBe('6.4930')
    expect(p2?.vlastnaPrirazka).toBe('0.2143587421')
    expect(p2?.mnozstvo).toBe('6.360')
    expect(p2?.pevnaCena).toBe('30.8000')
    expect(p2?.rabat).toBe('0.3500000000')
    expect(typeof p2?.nakupMj).toBe('string')
  })

  it('jsonb modulu (poznámky, termín, platby) a údaje položky ostanú bez zmeny', async () => {
    const { modul: m } = await zalozVerziu()
    const termin = { rezim: 'datumy' as const, od: '2026-12-01', do: '2027-01-15', text: 'cca. 5 týždňov' }
    const platby = [
      { podiel: '0.5', udalost: 'pred začatím prác' },
      { podiel: '0.5', udalost: 'po odovzdaní' },
    ]
    await db().update(modul).set({ poznamky: ['Cena nie je konečná.'], termin, platby }).where(eq(modul.id, m.id))
    const [m2] = await db().select().from(modul).where(eq(modul.id, m.id))
    expect(m2).toMatchObject({ poznamky: ['Cena nie je konečná.'], termin, platby })
  })

  it('položka nesmie patriť do sekcie iného modulu', async () => {
    const { verzia, modul: m } = await zalozVerziu()
    const [iny] = await db()
      .insert(modul)
      .values({ verziaId: verzia.id, kod: 'stavba-material', poradie: 2, nazov: 'Stavba – materiál', skupina: 'stavba' })
      .returning()
    const [cudziaSekcia] = await db().insert(sekcia).values({ modulId: iny!.id, poradie: 1 }).returning()
    const akcia = db().insert(polozka).values({ modulId: m.id, sekciaId: cudziaSekcia!.id, poradie: 1 })
    expect(await kodChyby(akcia)).toBe('23503')
  })

  it('rola používateľa a sadzba DPH majú povolené hodnoty', async () => {
    const akcia = db().insert(pouzivatel).values({ id: 'x1', name: 'X', email: 'x@test.sk', role: 'spravca' })
    expect(await kodChyby(akcia)).toBe('23514')
    const [z] = await db().insert(zakazka).values({ nazov: 'Z' }).returning()
    expect(await kodChyby(db().insert(verziaRozpoctu).values({ zakazkaId: z!.id, cislo: 1, sadzbaDph: '1.5' }))).toBe(
      '23514',
    )
  })

  it('zmazanie zákazky zmaže verzie, moduly aj položky; klient je samostatná tabuľka', async () => {
    const { zakazka: z, modul: m, sekcia: s } = await zalozVerziu()
    await db().insert(zakazkaKlient).values({ zakazkaId: z.id, meno: 'Ján Novák', adresa: 'Hlavná 1, Bratislava' })
    await db().insert(polozka).values({ modulId: m.id, sekciaId: s.id, poradie: 1 })
    await db().delete(zakazka).where(eq(zakazka.id, z.id))
    expect(await db().select().from(polozka)).toEqual([])
    expect(await db().select().from(zakazkaKlient)).toEqual([])
  })
})

describe('súbežná úprava a uzamknutie verzie (triggery)', () => {
  beforeEach(async () => {
    await vycistiDatabazu()
  })

  it('verzia_riadku a zmenene sa menia pri každej zmene', async () => {
    const { modul: m, sekcia: s } = await zalozVerziu()
    const [p] = await db().insert(polozka).values({ modulId: m.id, sekciaId: s.id, poradie: 1 }).returning()
    expect(p?.verziaRiadku).toBe(1)
    const [p2] = await db().update(polozka).set({ predmet: 'Búranie' }).where(eq(polozka.id, p!.id)).returning()
    const [p3] = await db().update(polozka).set({ predmet: 'Búranie priečok' }).where(eq(polozka.id, p!.id)).returning()
    expect(p2?.verziaRiadku).toBe(2)
    expect(p3?.verziaRiadku).toBe(3)
    // optimistic locking: podmienka na starú verziu riadku nič nezmení
    const zmenene = await db()
      .update(polozka)
      .set({ predmet: 'Konflikt' })
      .where(sql`${polozka.id} = ${p!.id} and ${polozka.verziaRiadku} = 2`)
      .returning()
    expect(zmenene).toEqual([])
  })

  it('uzamknutá verzia sa nedá meniť (RZ001), stav po odoslaní áno; zákazku zmazať ide', async () => {
    const { zakazka: z, verzia, modul: m, sekcia: s } = await zalozVerziu()
    const [p] = await db().insert(polozka).values({ modulId: m.id, sekciaId: s.id, poradie: 1, nakupMj: '10' }).returning()
    await db()
      .update(verziaRozpoctu)
      .set({ stav: 'odoslana', uzamknutaKedy: new Date(), cisloPonuky: 'CP-2026-001' })
      .where(eq(verziaRozpoctu.id, verzia.id))

    expect(await kodChyby(db().update(polozka).set({ nakupMj: '11' }).where(eq(polozka.id, p!.id)))).toBe('RZ001')
    expect(await kodChyby(db().delete(polozka).where(eq(polozka.id, p!.id)))).toBe('RZ001')
    expect(await kodChyby(db().insert(polozka).values({ modulId: m.id, sekciaId: s.id, poradie: 2 }))).toBe('RZ001')
    expect(await kodChyby(db().update(modul).set({ prirazka: '0.3' }).where(eq(modul.id, m.id)))).toBe('RZ001')
    expect(await kodChyby(db().update(sekcia).set({ nazov: 'X' }).where(eq(sekcia.id, s.id)))).toBe('RZ001')
    expect(
      await kodChyby(db().insert(vymera).values({ verziaId: verzia.id, kod: 'steny', nazov: 'Plocha stien' })),
    ).toBe('RZ001')
    expect(
      await kodChyby(db().update(verziaRozpoctu).set({ sadzbaDph: '0.2' }).where(eq(verziaRozpoctu.id, verzia.id))),
    ).toBe('RZ001')
    expect(
      await kodChyby(
        db().update(verziaRozpoctu).set({ stav: 'rozpracovana', uzamknutaKedy: null }).where(eq(verziaRozpoctu.id, verzia.id)),
      ),
    ).toBe('RZ001')
    expect(await kodChyby(db().delete(verziaRozpoctu).where(eq(verziaRozpoctu.id, verzia.id)))).toBe('RZ001')

    // povolené: zmena stavu odoslanej verzie a interná poznámka
    await db().update(verziaRozpoctu).set({ stav: 'schvalena', poznamka: 'Klient súhlasí.' }).where(eq(verziaRozpoctu.id, verzia.id))
    // rozpracovaná verzia nemôže mať uzamknutie (kontrola stavu)
    expect(
      await kodChyby(db().insert(verziaRozpoctu).values({ zakazkaId: z.id, cislo: 2, uzamknutaKedy: new Date() })),
    ).toBe('23514')

    // zmazanie celej zákazky (kaskáda) uzamknutie nezastaví
    await db().delete(zakazka).where(eq(zakazka.id, z.id))
    expect(await db().select().from(verziaRozpoctu)).toEqual([])
  })
})
