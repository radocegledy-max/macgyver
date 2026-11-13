/**
 * Upratovanie databázy (`db:uprac`) nad testovacou DB: zmaže iba dávky staršie než 30 dní, prijaté / zamietnuté
 * AI návrhy rozhodnuté pred viac než 180 dňami a obrázky cenníka, ktoré nemá žiadna položka; čakajúce návrhy, novšie
 * riadky, použité obrázky ani AuditLog nezmení. Skript beží aj ako samostatný proces (`node scripts/db/uprac.ts
 * --test`) a vypíše počty.
 */
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { SUBOR_VZORU, seedVzorovejZakazky } from '@/lib/data/jadro/seed'
import { citajSubor } from '@/lib/testy/data'
import { png } from '@/lib/testy/obrazky'

import { db, zatvorDb } from './klient'
import { aiNavrh, auditLog, katalogPolozka, obrazokCennika, ulozenaDavka, verziaRozpoctu } from './schema'
import { vycistiDatabazu } from './testy/pomocky'
import { DNI_DAVKY, DNI_NAVRHY, popisUpratovania, upracDatabazu } from './upratovanie'

const DEN = 24 * 60 * 60 * 1000
const TERAZ = new Date('2026-11-12T03:00:00Z')
const pred = (dni: number) => new Date(TERAZ.getTime() - dni * DEN)
let verziaId: string

async function davka(kedy: Date): Promise<string> {
  const id = crypto.randomUUID()
  await db().insert(ulozenaDavka).values({ id, verziaId, kedy, zdroj: 'rucne', pocetOperacii: 1, vysledok: { ok: true } })
  return id
}

/** Obrázok cenníka priamo v DB (id = SHA-256 dát ako v aplikácii); `polozka` = priradiť ho novej položke cenníka. */
async function obrazok(farba: number, polozka: boolean): Promise<string> {
  const data = png(1, 1, () => [farba, 0, 0, 255])
  const id = createHash('sha256').update(data).digest('hex')
  await db().insert(obrazokCennika).values({ id, typ: 'image/png', data, sirka: 1, vyska: 1, velkost: data.byteLength })
  if (polozka) await db().insert(katalogPolozka).values({ nazov: `Upratovanie ${farba}`, modulKod: 'dvere', obrazokId: id })
  return id
}

async function navrh(stav: 'caka' | 'prijaty' | 'zamietnuty', vytvorene: Date, rozhodnute: Date | null): Promise<string> {
  const [r] = await db()
    .insert(aiNavrh)
    .values({ verziaId, typ: 'cena', operacie: [], stav, vytvorene, rozhodnute })
    .returning({ id: aiNavrh.id })
  return r!.id
}

beforeAll(async () => {
  await vycistiDatabazu()
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  const [v] = await db().select({ id: verziaRozpoctu.id }).from(verziaRozpoctu).limit(1)
  verziaId = v!.id
})

afterAll(async () => {
  await zatvorDb()
})

describe('upratovanie databázy', () => {
  it(`dávky staršie než ${DNI_DAVKY} dní a vybavené AI návrhy staršie než ${DNI_NAVRHY} dní; nič iné`, async () => {
    const stare = [await davka(pred(DNI_DAVKY + 1)), await davka(pred(400))]
    const nove = [await davka(pred(DNI_DAVKY - 1)), await davka(pred(0))]
    const mazat = [await navrh('zamietnuty', pred(300), pred(DNI_NAVRHY + 1)), await navrh('prijaty', pred(200), pred(190))]
    const nechat = [
      await navrh('caka', pred(400), null), // čakajúci (aj plán sprievodcu) sa nemaže
      await navrh('zamietnuty', pred(200), pred(DNI_NAVRHY - 1)), // vytvorený dávno, rozhodnutý nedávno
      await navrh('prijaty', pred(10), pred(5)),
    ]
    // AuditLog s odkazom na prijatý návrh ostane, iba bez odkazu
    const [audit] = await db()
      .insert(auditLog)
      .values({ verziaId, entita: 'polozka', entitaId: crypto.randomUUID(), operacia: 'polozka.uprav', zdroj: 'ai', aiNavrhId: mazat[1]! })
      .returning({ id: auditLog.id })
    const auditPred = (await db().select({ n: sql<number>`count(*)::int` }).from(auditLog))[0]!.n
    // obrázky cenníka: nepoužitý sa zmaže, použitý ostane
    const nepouzity = await obrazok(10, false)
    const pouzity = await obrazok(20, true)

    const v = await upracDatabazu(db(), TERAZ)
    expect(v).toEqual({ davky: 2, navrhy: 2, obrazky: 1 })
    expect(popisUpratovania(v)).toBe(
      'zmazané dávky ukladania: 2 (staršie než 30 dní), AI návrhy: 2 (prijaté alebo zamietnuté pred viac než 180 dňami), obrázky cenníka: 1 (nepoužité)',
    )
    expect((await db().select({ id: obrazokCennika.id }).from(obrazokCennika)).map((r) => r.id)).toEqual([pouzity])
    expect(nepouzity).not.toBe(pouzity)
    expect(await db().select({ id: ulozenaDavka.id }).from(ulozenaDavka).where(inArray(ulozenaDavka.id, stare))).toEqual([])
    expect(await db().select({ id: ulozenaDavka.id }).from(ulozenaDavka).where(inArray(ulozenaDavka.id, nove))).toHaveLength(2)
    expect(await db().select({ id: aiNavrh.id }).from(aiNavrh).where(inArray(aiNavrh.id, mazat))).toEqual([])
    expect(await db().select({ id: aiNavrh.id }).from(aiNavrh).where(inArray(aiNavrh.id, nechat))).toHaveLength(3)
    expect((await db().select({ n: sql<number>`count(*)::int` }).from(auditLog))[0]!.n).toBe(auditPred)
    const [a] = await db().select({ zdroj: auditLog.zdroj, aiNavrhId: auditLog.aiNavrhId }).from(auditLog).where(eq(auditLog.id, audit!.id))
    expect(a).toEqual({ zdroj: 'ai', aiNavrhId: null })
    // opakované spustenie už nič nemaže
    expect(await upracDatabazu(db(), TERAZ)).toEqual({ davky: 0, navrhy: 0, obrazky: 0 })
  })

  it('skript db:uprac --test beží ako samostatný proces a vypíše počty', async () => {
    // skript počíta so skutočným časom: dávky predchádzajúceho testu (k pevnému TERAZ) by časom tiež boli „staré“
    await db().delete(ulozenaDavka)
    await davka(new Date(Date.now() - (DNI_DAVKY + 5) * DEN))
    const { stdout } = await promisify(execFile)(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', 'scripts/db/uprac.ts', '--test'], {
      env: { ...process.env, DATABASE_URL_TEST: process.env.DATABASE_URL_TEST },
      timeout: 60_000,
    })
    expect(stdout.trim()).toMatch(/^Upratovanie \(\w+_test\): zmazané dávky ukladania: 1 \(staršie než 30 dní\), AI návrhy: \d+ /)
  })

  it('skript s --test odmietne databázu, ktorá nie je testovacia', async () => {
    const chyba = await promisify(execFile)(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', 'scripts/db/uprac.ts', '--test'], {
      env: { ...process.env, DATABASE_URL_TEST: 'postgres://nikto@127.0.0.1:1/ostra' },
      timeout: 60_000,
    }).catch((e: { code?: number; stderr?: string }) => e)
    expect(chyba).toMatchObject({ code: 1 })
    expect((chyba as { stderr: string }).stderr).toContain('nie je testovacia')
  })
})
