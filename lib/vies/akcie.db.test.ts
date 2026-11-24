/**
 * „Overiť vo VIES“ (server action `overIcDph`) nad testovacou DB: Admin a Rozpočtár áno, Len na čítanie nie;
 * obmedzenie 10 overení za minútu na používateľa (`obmedzenie_pokusov`, kľúč `vies|<id>`), po minúte znova.
 * VIES sa nevolá – odpovede zo súboru `e2e/vies-mock.json` (VIES_MOCK_SUBOR).
 */
import { like } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { pripravSpravu, type PouzivateliaTestu, type Rola } from '@/lib/data/sprava/testy'
import { db, zatvorDb } from '@/lib/db/klient'
import { obmedzeniePokusov } from '@/lib/db/schema'
import { overIcDph } from './akcie'
import { limitOvereni, MAX_OVERENI, OKNO_S, zmestiSaOverenie } from './obmedzenie'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let pouzivatelia: PouzivateliaTestu
let ako: (rola: Rola) => void
const povodnyMock = process.env.VIES_MOCK_SUBOR

beforeAll(async () => {
  process.env.VIES_MOCK_SUBOR = 'e2e/vies-mock.json'
  ;({ pouzivatelia, ako } = await pripravSpravu())
})

beforeEach(async () => {
  await db().delete(obmedzeniePokusov).where(like(obmedzeniePokusov.key, 'vies|%'))
})

afterAll(async () => {
  if (povodnyMock === undefined) delete process.env.VIES_MOCK_SUBOR
  else process.env.VIES_MOCK_SUBOR = povodnyMock
  await zatvorDb()
})

describe('overIcDph', () => {
  it('Admin a Rozpočtár overia (platné, neplatné, nedostupné, zlý tvar); Len na čítanie nie', async () => {
    ako('rozpoctar')
    expect(await overIcDph('sk 2020 000 001')).toEqual({
      ok: true,
      vysledok: { stav: 'platne', icDph: 'SK2020000001', kedy: expect.any(String), nazov: 'VZOROVÁ STAVEBNÁ s. r. o.', adresa: 'Skúšobná 12\n811 01 Bratislava' },
    })
    expect(await overIcDph('SK2020000002')).toMatchObject({ ok: true, vysledok: { stav: 'neplatne', icDph: 'SK2020000002' } })
    expect(await overIcDph('SK2020000003')).toMatchObject({ ok: true, vysledok: { stav: 'nedostupne', sprava: 'VIES práve neodpovedá, skúste to o chvíľu.' } })
    expect(await overIcDph('SK2020000004')).toMatchObject({ ok: true, vysledok: { stav: 'nedostupne' } })
    expect(await overIcDph('SK12')).toMatchObject({ ok: true, vysledok: { stav: 'zly-tvar' } })
    expect(await overIcDph('x'.repeat(41))).toMatchObject({ ok: true, vysledok: { stav: 'zly-tvar' } })
    ako('admin')
    expect(await overIcDph('DE123456789')).toMatchObject({ ok: true, vysledok: { stav: 'platne', nazov: '', adresa: '' } })
    ako('citatel')
    expect(await overIcDph('SK2020000001')).toMatchObject({ ok: false, dovod: 'pristup' })
  })

  it('najviac 10 overení za minútu na používateľa; iný používateľ má vlastný limit; po minúte znova', async () => {
    ako('rozpoctar')
    for (let i = 0; i < MAX_OVERENI; i++) expect((await overIcDph('SK2020000002')).ok).toBe(true)
    expect(await overIcDph('SK2020000001')).toEqual({ ok: true, vysledok: { stav: 'limit', sprava: expect.stringContaining('o minútu') } })
    ako('admin')
    expect(await overIcDph('SK2020000001')).toMatchObject({ ok: true, vysledok: { stav: 'platne' } })
    // po uplynutí okna sa počíta odznova
    const id = pouzivatelia.rozpoctar.id
    const neskor = Date.now() + (OKNO_S + 1) * 1000
    expect(await zmestiSaOverenie(db(), id, neskor)).toBe(true)
    for (let i = 1; i < MAX_OVERENI; i++) expect(await zmestiSaOverenie(db(), id, neskor + i)).toBe(true)
    expect(await zmestiSaOverenie(db(), id, neskor + MAX_OVERENI)).toBe(false)
  })

  it('vyšší limit (VIES_MAX_OVERENI) platí iba s mockom – so skutočnou službou vždy 10', () => {
    expect(limitOvereni({})).toBe(10)
    expect(limitOvereni({ VIES_MAX_OVERENI: '500' })).toBe(10)
    expect(limitOvereni({ VIES_MAX_OVERENI: '500', VIES_MOCK_SUBOR: 'e2e/vies-mock.json' })).toBe(500)
    expect(limitOvereni({ VIES_MAX_OVERENI: 'x', VIES_MOCK_SUBOR: 'e2e/vies-mock.json' })).toBe(10)
  })
})
