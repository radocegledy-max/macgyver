import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sql } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { afterAll, describe, expect, it } from 'vitest'
import { adresaDatabazy, db, zatvorDb } from './klient.ts'
import { obnovTestovaciuDatabazu, PRIECINOK_MIGRACII } from './migracie.ts'

/**
 * Migrácia 0015 (kolo k10) nad schémou po 0014 s dátami: predvolená firma a ďalšie firmy (aj s rovnakým začiatkom
 * názvu a bez názvu), zákazky oboch firiem, odoslaná verzia s uloženým číslom ponuky aj bez neho; potom 0015 a trigger
 * čísel pri založení a pri zmene firmy.
 */

/** Kópia priečinka migrácií bez migrácií od `od` (journal tiež). */
function migracieDo(od: string): string {
  const priecinok = mkdtempSync(join(tmpdir(), 'migracie-k10-'))
  cpSync(PRIECINOK_MIGRACII, priecinok, { recursive: true })
  const journal = JSON.parse(readFileSync(join(priecinok, 'meta/_journal.json'), 'utf8')) as { entries: { tag: string }[] }
  const index = journal.entries.findIndex((e) => e.tag.startsWith(od))
  for (const e of journal.entries.slice(index)) rmSync(join(priecinok, `${e.tag}.sql`))
  journal.entries = journal.entries.slice(0, index)
  writeFileSync(join(priecinok, 'meta/_journal.json'), JSON.stringify(journal))
  return priecinok
}

const chyba = async (prikaz: ReturnType<typeof sql>) => {
  try {
    await db().execute(prikaz)
  } catch (e) {
    const x = e as { code?: string; cause?: { code?: string } }
    return x.cause?.code ?? x.code
  }
  return undefined
}

const rok = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bratislava', year: 'numeric' }).format(new Date())

afterAll(async () => {
  // ďalšie súbory testov čakajú čistú, celú schému
  const adresa = adresaDatabazy()
  await zatvorDb()
  await obnovTestovaciuDatabazu(adresa)
  await zatvorDb()
})

describe('migrácia 0015 – platiteľ DPH a číslovanie firiem', () => {
  it('existujúce čísla ostanú, ďalšie firmy dostanú návrh predpony, trigger čísluje po radoch firmy', async () => {
    const adresa = adresaDatabazy()
    await zatvorDb()
    await obnovTestovaciuDatabazu(adresa)
    await db().execute(sql`drop schema if exists drizzle cascade`)
    await db().execute(sql`drop schema if exists public cascade`)
    await db().execute(sql`create schema public authorization pg_database_owner`)
    const stare = migracieDo('0015')
    try {
      await migrate(db(), { migrationsFolder: stare })
    } finally {
      rmSync(stare, { recursive: true, force: true })
    }

    // stará schéma (po 0014): predvolená firma z migrácie a tri ďalšie, štyri zákazky, dve odoslané verzie
    await db().execute(sql`update firma set nazov = 'MacGuyver s. r. o.' where predvolena`)
    const f = await db().execute<{ id: string; verzia_riadku: number }>(sql`insert into firma (nazov, poradie) values
      ('Druhá firma s. r. o.', 1), ('Ďalšia Fírma', 2), ('', 3) returning id, verzia_riadku`)
    const [druha, dalsia, bezNazvu] = f.rows as [{ id: string; verzia_riadku: number }, { id: string; verzia_riadku: number }, { id: string; verzia_riadku: number }]
    const z = await db().execute<{ id: string; cislo: string; verzia_riadku: number }>(
      sql`insert into zakazka (nazov) values ('Byt A'), ('Byt B'), ('Byt C') returning id, cislo, verzia_riadku`,
    )
    const [a, b] = z.rows as [{ id: string; cislo: string; verzia_riadku: number }, { id: string; cislo: string; verzia_riadku: number }]
    const d = await db().execute<{ id: string; cislo: string }>(sql`insert into zakazka (nazov, firma_id) values ('Byt D', ${druha.id}) returning id, cislo`)
    const zakD = d.rows[0]!
    expect(zakD.cislo).toBe(`${rok}-004`)
    const v = await db().execute<{ id: string }>(sql`insert into verzia_rozpoctu (zakazka_id, cislo) values (${a.id}, 1), (${b.id}, 1) returning id`)
    const [bezCisla, sCislom] = v.rows as [{ id: string }, { id: string }]
    await db().execute(sql`update verzia_rozpoctu set stav = 'odoslana', uzamknuta_kedy = now() where id = ${bezCisla.id}`)
    await db().execute(sql`update verzia_rozpoctu set stav = 'odoslana', uzamknuta_kedy = now(), cislo_ponuky = ${`${b.cislo}/1`} where id = ${sCislom.id}`)
    const predVerzie = await db().execute<{ id: string; vr: number; zmenene: Date }>(sql`select id, verzia_riadku as vr, zmenene from verzia_rozpoctu order by id`)
    const predZakazky = await db().execute<{ id: string; cislo: string; vr: number }>(sql`select id, cislo, verzia_riadku as vr from zakazka order by id`)

    await zatvorDb()
    await import('./migracie.ts').then((m) => m.migrujAdresu(adresa))

    // firmy: všetky platitelia, predvolená bez predpony, ostatné návrh z názvu (obsadený + číslica, bez názvu „F“)
    const firmy = await db().execute<{ id: string; predpona_cisla: string; platitel_dph: boolean; verzia_riadku: number }>(
      sql`select id, predpona_cisla, platitel_dph, verzia_riadku from firma order by poradie`,
    )
    expect(firmy.rows.map((r) => [r.predpona_cisla, r.platitel_dph])).toEqual([
      ['', true],
      ['DF', true],
      ['DF2', true],
      ['F', true],
    ])
    // verzia riadku firiem sa nezmenila (trigger bol pri doplnení vypnutý)
    expect(firmy.rows.slice(1).map((r) => r.verzia_riadku)).toEqual([druha.verzia_riadku, dalsia.verzia_riadku, bezNazvu.verzia_riadku])
    const audit = await db().execute<{ entita_id: string; pole: string; nova: unknown; zdroj: string }>(
      sql`select entita_id, pole, nova_hodnota as nova, zdroj from audit_log where operacia = 'firma.migracia' and pole = 'predponaCisla' order by nova_hodnota::text`,
    )
    expect(audit.rows.map((r) => [r.nova, r.zdroj])).toEqual([
      ['DF', 'system'],
      ['DF2', 'system'],
      ['F', 'system'],
    ])

    // zákazky: čísla aj verzie riadkov bez zmeny, rezervácie z existujúcich zákaziek
    const poZakazky = await db().execute<{ id: string; cislo: string; vr: number }>(sql`select id, cislo, verzia_riadku as vr from zakazka order by id`)
    expect(poZakazky.rows).toEqual(predZakazky.rows)
    const rez = await db().execute<{ zakazka_id: string; firma_id: string; cislo: string }>(sql`select zakazka_id, firma_id, cislo from zakazka_cislo_firmy order by cislo`)
    expect(rez.rows.map((r) => r.cislo)).toEqual([`${rok}-001`, `${rok}-002`, `${rok}-003`, `${rok}-004`])
    expect(rez.rows.find((r) => r.zakazka_id === zakD.id)?.firma_id).toBe(druha.id)
    const pocitadlo = await db().execute<{ predpona: string; rok: number; posledne: number }>(sql`select predpona, rok, posledne from cislovanie_zakazok`)
    expect(pocitadlo.rows).toEqual([{ predpona: '', rok: Number(rok), posledne: 4 }])

    // odoslané verzie: chýbajúce číslo ponuky doplnené tým, ktoré ukazovali; uložené bez zmeny; verzie riadkov bez zmeny
    const poVerzie = await db().execute<{ id: string; vr: number; zmenene: Date; cislo_ponuky: string | null }>(
      sql`select id, verzia_riadku as vr, zmenene, cislo_ponuky from verzia_rozpoctu order by id`,
    )
    expect(poVerzie.rows.map(({ id, vr, zmenene }) => ({ id, vr, zmenene }))).toEqual(predVerzie.rows)
    expect(poVerzie.rows.find((r) => r.id === bezCisla.id)?.cislo_ponuky).toBe(`${a.cislo}/1`)
    expect(poVerzie.rows.find((r) => r.id === sCislom.id)?.cislo_ponuky).toBe(`${b.cislo}/1`)
    // strážca odoslanej verzie znova platí
    expect(await chyba(sql`update verzia_rozpoctu set cislo_ponuky = 'x' where id = ${bezCisla.id}`)).toBe('RZ001')

    // nové zákazky: predvolená firma pokračuje v rade bez predpony, druhá firma začína svoj rad
    const nove = await db().execute<{ cislo: string }>(sql`insert into zakazka (nazov) values ('Byt E') returning cislo`)
    expect(nove.rows[0]!.cislo).toBe(`${rok}-005`)
    const noveDruhej = await db().execute<{ id: string; cislo: string }>(sql`insert into zakazka (nazov, firma_id) values ('Byt F', ${druha.id}), ('Byt G', ${druha.id}) returning id, cislo`)
    expect(noveDruhej.rows.map((r) => r.cislo)).toEqual([`DF-${rok}-001`, `DF-${rok}-002`])

    // zmena firmy: číslo z radu novej firmy, návrat = to isté číslo, opakované prepínanie nespotrebuje čísla
    const cisloA = async () => (await db().execute<{ cislo: string }>(sql`select cislo from zakazka where id = ${a.id}`)).rows[0]!.cislo
    await db().execute(sql`update zakazka set firma_id = ${druha.id} where id = ${a.id}`)
    expect(await cisloA()).toBe(`DF-${rok}-003`)
    const predvolenaId = firmy.rows[0]!.id
    await db().execute(sql`update zakazka set firma_id = ${predvolenaId} where id = ${a.id}`)
    expect(await cisloA()).toBe(a.cislo)
    await db().execute(sql`update zakazka set firma_id = ${druha.id} where id = ${a.id}`)
    expect(await cisloA()).toBe(`DF-${rok}-003`)
    await db().execute(sql`update zakazka set firma_id = ${druha.id}, nazov = 'Byt A2' where id = ${a.id}`)
    expect(await cisloA()).toBe(`DF-${rok}-003`)
    const df = await db().execute<{ posledne: number }>(sql`select posledne from cislovanie_zakazok where predpona = 'DF'`)
    expect(df.rows[0]!.posledne).toBe(3)
    // zmena predpony firmy platí iba pre nové čísla; rad starej predpony ostane, čísla sa neopakujú
    await db().execute(sql`update firma set predpona_cisla = 'XY' where id = ${druha.id}`)
    expect(await cisloA()).toBe(`DF-${rok}-003`)
    const poZmene = await db().execute<{ cislo: string }>(sql`insert into zakazka (nazov, firma_id) values ('Byt H', ${druha.id}) returning cislo`)
    expect(poZmene.rows[0]!.cislo).toBe(`XY-${rok}-001`)
    // zmena firmy zákazky bez rezervácie u firmy s neskôr zmenenou predponou: číslo z nového radu
    await db().execute(sql`update zakazka set firma_id = ${druha.id} where id = ${b.id}`)
    expect((await db().execute<{ cislo: string }>(sql`select cislo from zakazka where id = ${b.id}`)).rows[0]!.cislo).toBe(`XY-${rok}-002`)
    // odoslaná verzia zákazky si uložené číslo ponuky nechá
    expect((await db().execute<{ c: string }>(sql`select cislo_ponuky as c from verzia_rozpoctu where id = ${sCislom.id}`)).rows[0]!.c).toBe(`${b.cislo}/1`)

    // stráže: tvar predpony a čísla, jedinečná predpona (aj prázdna), jedinečné číslo
    expect(await chyba(sql`insert into firma (nazov, predpona_cisla) values ('Malé', 'ab')`)).toBe('23514')
    expect(await chyba(sql`insert into firma (nazov, predpona_cisla) values ('Dlhé', 'ABCDEFG')`)).toBe('23514')
    expect(await chyba(sql`insert into firma (nazov, predpona_cisla) values ('Rovnaká', 'XY')`)).toBe('23505')
    expect(await chyba(sql`insert into firma (nazov) values ('Bez predpony')`)).toBe('23505')
    expect(await chyba(sql`insert into zakazka (nazov, cislo) values ('Zlé', 'ab-2026-001')`)).toBe('23514')
    expect(await chyba(sql`insert into zakazka (nazov, cislo) values ('Obsadené', ${`DF-${rok}-001`})`)).toBe('23505')
  })
})
