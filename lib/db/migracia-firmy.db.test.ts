import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sql } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { afterAll, describe, expect, it } from 'vitest'
import { adresaDatabazy, db, zatvorDb } from './klient.ts'
import { obnovTestovaciuDatabazu, PRIECINOK_MIGRACII } from './migracie.ts'

/**
 * Migrácia 0014 (kolo k9) nad starou schémou s dátami: databáza zmigrovaná po 0013, naplnená ako ostrá (údaje firmy,
 * logo a texty ponuky v Nastaveniach, zákazky s klientom, odoslaná verzia so snímkou), potom zvyšok migrácií.
 */

const LOGO = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')

/** Kópia priečinka migrácií bez migrácií od `od` (journal tiež). */
function migracieDo(od: string): string {
  const priecinok = mkdtempSync(join(tmpdir(), 'migracie-k9-'))
  cpSync(PRIECINOK_MIGRACII, priecinok, { recursive: true })
  const journal = JSON.parse(readFileSync(join(priecinok, 'meta/_journal.json'), 'utf8')) as { entries: { tag: string }[] }
  const index = journal.entries.findIndex((e) => e.tag.startsWith(od))
  for (const e of journal.entries.slice(index)) rmSync(join(priecinok, `${e.tag}.sql`))
  journal.entries = journal.entries.slice(0, index)
  writeFileSync(join(priecinok, 'meta/_journal.json'), JSON.stringify(journal))
  return priecinok
}

afterAll(async () => {
  // ďalšie súbory testov čakajú čistú, celú schému
  const adresa = adresaDatabazy()
  await zatvorDb()
  await obnovTestovaciuDatabazu(adresa)
  await zatvorDb()
})

describe('migrácia 0014 – firmy a VIES', () => {
  it('z Nastavení založí prvú predvolenú firmu, priradí ju zákazkám a odoslanú snímku nezmení', async () => {
    const adresa = adresaDatabazy()
    await zatvorDb()
    await obnovTestovaciuDatabazu(adresa)
    // späť na schému pred 0014
    await db().execute(sql`drop schema if exists drizzle cascade`)
    await db().execute(sql`drop schema if exists public cascade`)
    await db().execute(sql`create schema public authorization pg_database_owner`)
    const stare = migracieDo('0014')
    try {
      await migrate(db(), { migrationsFolder: stare })
    } finally {
      rmSync(stare, { recursive: true, force: true })
    }

    // stará schéma: firma v Nastaveniach, dve zákazky (jedna s odoslanou verziou a snímkou)
    await db().execute(sql`update nastavenia set firma_nazov = 'Stará firma s. r. o.', firma_ico = '11111111', firma_dic = '2020111111',
      firma_ic_dph = 'SK2020111111', firma_adresa = 'Stará 1, Bratislava', firma_logo = ${LOGO}, firma_logo_typ = 'image/png',
      ponuka_uvod = 'Úvod', ponuka_zaver = 'Záver', ponuka_platnost_dni = 14 where id = 1`)
    const z = await db().execute<{ id: string; verzia_riadku: number }>(
      sql`insert into zakazka (nazov) values ('Byt A'), ('Byt B') returning id, verzia_riadku`,
    )
    const [a, b] = z.rows as [{ id: string; verzia_riadku: number }, { id: string; verzia_riadku: number }]
    await db().execute(sql`insert into zakazka_klient (zakazka_id, meno) values (${a.id}, 'Ján'), (${b.id}, 'Eva')`)
    const snimka = { format: 1, firma: { nazov: 'Stará firma s. r. o.', adresa: 'Stará 1', ico: '1', dic: '2', icDph: '3' }, zakazka: 'Byt A', klient: 'Ján', adresa: '', platnostDni: 14, texty: { uvod: 'Ú', zaver: 'Z' } }
    const v = await db().execute<{ id: string }>(sql`insert into verzia_rozpoctu (zakazka_id, cislo) values (${a.id}, 1) returning id`)
    const verziaId = v.rows[0]!.id
    await db().execute(sql`update verzia_rozpoctu set stav = 'odoslana', uzamknuta_kedy = now(), snimka_ponuky = ${JSON.stringify(snimka)}::jsonb where id = ${verziaId}`)
    const predSnimka = await db().execute<{ s: unknown; vr: number }>(sql`select snimka_ponuky as s, verzia_riadku as vr from verzia_rozpoctu where id = ${verziaId}`)

    await zatvorDb()
    await import('./migracie.ts').then((m) => m.migrujAdresu(adresa))

    const firmy = await db().execute<Record<string, unknown>>(sql`select * from firma`)
    expect(firmy.rows).toHaveLength(1)
    const f = firmy.rows[0]!
    expect(f).toMatchObject({
      nazov: 'Stará firma s. r. o.',
      ico: '11111111',
      dic: '2020111111',
      ic_dph: 'SK2020111111',
      adresa: 'Stará 1, Bratislava',
      logo_typ: 'image/png',
      ponuka_uvod: 'Úvod',
      ponuka_zaver: 'Záver',
      ponuka_platnost_dni: 14,
      predvolena: true,
      aktivna: true,
      vies: null,
    })
    expect(Buffer.from(f.logo as Buffer).equals(LOGO)).toBe(true)
    // všetky zákazky majú prvú firmu, verzie riadkov sa nezmenili
    const zak = await db().execute<{ id: string; firma_id: string; verzia_riadku: number }>(sql`select id, firma_id, verzia_riadku from zakazka order by nazov`)
    expect(zak.rows.map((r) => [r.firma_id, r.verzia_riadku])).toEqual([
      [f.id, a.verzia_riadku],
      [f.id, b.verzia_riadku],
    ])
    // odoslaná verzia: snímka aj verzia riadku bez zmeny
    const poSnimka = await db().execute<{ s: unknown; vr: number }>(sql`select snimka_ponuky as s, verzia_riadku as vr from verzia_rozpoctu where id = ${verziaId}`)
    expect(poSnimka.rows[0]).toEqual(predSnimka.rows[0])
    // staré stĺpce Nastavení ostali (návrat na predošlé vydanie)
    const n = await db().execute<{ firma_nazov: string; ponuka_uvod: string }>(sql`select firma_nazov, ponuka_uvod from nastavenia where id = 1`)
    expect(n.rows[0]).toEqual({ firma_nazov: 'Stará firma s. r. o.', ponuka_uvod: 'Úvod' })
    // klient a dodávateľ: prázdne nové polia
    const k = await db().execute<Record<string, unknown>>(sql`select ico, dic, ic_dph, vies from zakazka_klient where zakazka_id = ${a.id}`)
    expect(k.rows[0]).toEqual({ ico: '', dic: '', ic_dph: '', vies: null })
    // História zmien: firma vznikla z Nastavení
    const audit = await db().execute<{ operacia: string; zdroj: string }>(sql`select operacia, zdroj from audit_log where entita = 'firma'`)
    expect(audit.rows).toEqual([{ operacia: 'firma.migracia', zdroj: 'system' }])
    // zákazka vložená bez firmy (predošlé vydanie, import) dostane predvolenú
    const nova = await db().execute<{ firma_id: string }>(sql`insert into zakazka (nazov) values ('Byt C') returning firma_id`)
    expect(nova.rows[0]!.firma_id).toBe(f.id)
    // použitá firma sa nedá zmazať, druhá predvolená nevznikne, predvolená musí byť aktívna
    const chyba = async (prikaz: ReturnType<typeof sql>) => {
      try {
        await db().execute(prikaz)
      } catch (e) {
        const x = e as { code?: string; cause?: { code?: string } }
        return x.cause?.code ?? x.code
      }
      return undefined
    }
    expect(await chyba(sql`delete from firma where id = ${f.id}`)).toBe('23503')
    // (s vlastnou predponou – prázdnu má prvá firma, migrácia 0015)
    expect(await chyba(sql`insert into firma (nazov, predvolena, predpona_cisla) values ('Druhá', true, 'DR')`)).toBe('23505')
    expect(await chyba(sql`update firma set aktivna = false where id = ${f.id}`)).toBe('23514')
  })

  it('prázdne Nastavenia (ostrá DB) → jedna prázdna predvolená firma', async () => {
    const adresa = adresaDatabazy()
    await zatvorDb()
    await obnovTestovaciuDatabazu(adresa)
    const firmy = await db().execute<Record<string, unknown>>(sql`select nazov, ico, logo, ponuka_platnost_dni, predvolena from firma`)
    expect(firmy.rows).toEqual([{ nazov: '', ico: '', logo: null, ponuka_platnost_dni: 30, predvolena: true }])
  })
})
