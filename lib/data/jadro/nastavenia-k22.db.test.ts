/**
 * Rozpis nákladu AI podľa účelu nad testovacou DB (kolo k22, zvyšok k21 C11): to isté obdobie ako veta „AI tento mesiac
 * stála …“ (`statistikaAgentaDb`), súčet častí = celok, staršie mesiace sa nerátajú. Iba čítanie `ai_spotreba`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { rozpisNakladu } from '@/lib/ai/naklad'
import { statistikaAgentaDb } from '@/lib/data/agent/ulohy'
import { db, zatvorDb } from '@/lib/db/klient'
import { aiSpotreba } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { d } from '@/lib/kalkulacia/desatinne'
import { nakladMesiacaPodlaUcelovDb, prehladSpotrebyDb } from './nastavenia'

beforeAll(async () => {
  await vycistiDatabazu()
})
afterAll(async () => {
  await db().delete(aiSpotreba)
  await zatvorDb()
})

describe('náklad AI tohto mesiaca podľa účelu', () => {
  it('súčet podľa účelu = súčet mesiaca v štatistike agenta; starší mesiac nie; prehľad spotreby nesie rozpis', async () => {
    const pred40Dnami = new Date(Date.now() - 40 * 24 * 3600 * 1000)
    await db()
      .insert(aiSpotreba)
      .values([
        { model: 'm', ucel: 'sprievodca', nakladUsd: '0.123456', kedy: new Date() },
        { model: 'm', ucel: 'sprievodca', nakladUsd: '0.1', kedy: new Date() },
        { model: 'm', ucel: 'text_ponuky', nakladUsd: '0.02', kedy: new Date() },
        { model: 'm', ucel: 'email', nakladUsd: '0.01', kedy: new Date() },
        { model: 'm', ucel: 'agent', nakladUsd: '0.004321', kedy: new Date() },
        { model: 'm', ucel: 'evaluacia', nakladUsd: '0.5', kedy: new Date() },
        { model: 'm', ucel: 'sprievodca', nakladUsd: '9', kedy: pred40Dnami },
      ])
    const riadky = await nakladMesiacaPodlaUcelovDb(db())
    expect(new Map(riadky.map((r) => [r.ucel, r.nakladUsd]))).toEqual(
      new Map([
        ['sprievodca', '0.223456'],
        ['text_ponuky', '0.02'],
        ['email', '0.01'],
        ['agent', '0.004321'],
        ['evaluacia', '0.5'],
      ]),
    )
    const rozpis = rozpisNakladu(riadky)
    const statistika = await statistikaAgentaDb(db())
    expect(d(rozpis.spolu).eq(statistika.nakladUsd)).toBe(true)
    expect(rozpis.casti.map((c) => c.nazov)).toEqual(['sprievodca novej zákazky', 'texty ponuky', 'voľné príkazy agenta', 'iné'])
    expect(rozpis.casti.reduce((s, c) => s.plus(c.nakladUsd), d('0')).eq(d(rozpis.spolu).toDecimalPlaces(4))).toBe(true)
    const prehlad = await prehladSpotrebyDb(db())
    expect(prehlad.mesiac).toEqual(rozpis)
  })
})
