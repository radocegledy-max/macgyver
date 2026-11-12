/**
 * Spätná zlučiteľnosť odkazu na cenník: AI návrh a plán sprievodcu uložené pred zavedením `katalogPolozkaId` (operácie
 * bez poľa) sa dajú prijať bez zmeny – položky dostanú `katalogPolozkaId: null`.
 */
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { nastavTransport } from '@/lib/ai/klient'
import { planSprievodcu, pouziPlanDb } from '@/lib/ai/sprievodca'
import { db, zatvorDb } from '@/lib/db/klient'
import { aiNavrh, polozka } from '@/lib/db/schema'
import { novaPolozka, type Davka, type Operacia } from '@/lib/operacie'
import { nacitajVerziu } from '../jadro/riadky'
import { zalozZakazkuZoVzoruDb } from '../jadro/zakazky'
import { ulozDavku } from '../ukladanie'
import { pripravSpravu, type PouzivateliaTestu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let pouzivatelia: PouzivateliaTestu
let ako: (rola: Rola) => void

/** Operácie v tvare spred zavedenia cenníka: bez `katalogPolozkaId` v nových položkách. */
function bezOdkazu(operacie: unknown): Operacia[] {
  return JSON.parse(JSON.stringify(operacie, (k, v) => (k === 'katalogPolozkaId' ? undefined : v))) as Operacia[]
}

beforeAll(async () => {
  nastavTransport(undefined)
  ;({ pouzivatelia, ako } = await pripravSpravu())
})

afterAll(async () => {
  await zatvorDb()
})

describe('uložené návrhy spred zavedenia odkazu na cenník', () => {
  it('AI návrh: prijatie (server action, zdroj ai, navrhId) prejde a položka má katalogPolozkaId null', async () => {
    ako('rozpoctar')
    const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Starý návrh' }, pouzivatelia.rozpoctar.id))
    const stav = (await nacitajVerziu(db(), z.verziaId))!
    const m = stav.rozpocet.moduly.find((x) => x.kod === 'stavba-praca')!
    const id = crypto.randomUUID()
    const operacie = bezOdkazu([{ typ: 'polozka.pridaj', modul: m.kod, sekciaId: m.sekcie[0]!.id, polozka: novaPolozka(id, { predmet: 'Zakrytie podláh', mj: 'm2', mnozstvo: '20' }) }])
    expect(JSON.stringify(operacie)).not.toContain('katalogPolozkaId')
    const [n] = await db()
      .insert(aiNavrh)
      .values({ verziaId: z.verziaId, typ: 'suvislost', nazov: 'Doplnenie', operacie, vytvorilId: pouzivatelia.rozpoctar.id })
      .returning({ id: aiNavrh.id })
    const davka: Davka = {
      id: crypto.randomUUID(),
      verziaRozpoctuId: z.verziaId,
      // klient pošle operácie návrhu tak, ako ich dostal zo servera (bez poľa)
      operacie: bezOdkazu(operacie),
      ocakavaneVerzie: { [`sekcia:${m.sekcie[0]!.id}`]: stav.verzieRiadkov[`sekcia:${m.sekcie[0]!.id}`] ?? null, [`polozka:${id}`]: null },
      zdroj: 'ai',
      spatZnova: null,
      navrhId: n!.id,
    }
    const v = await ulozDavku(davka)
    expect(v).toMatchObject({ ok: true })
    const [p] = await db().select({ k: polozka.katalogPolozkaId, predmet: polozka.predmet }).from(polozka).where(eq(polozka.id, id))
    expect(p).toEqual({ k: null, predmet: 'Zakrytie podláh' })
    const [prijaty] = await db().select({ stav: aiNavrh.stav }).from(aiNavrh).where(eq(aiNavrh.id, n!.id))
    expect(prijaty?.stav).toBe('prijaty')
  })

  it('plán sprievodcu: použitie plánu so starými operáciami prejde, položky sú bez odkazu na cenník', async () => {
    ako('rozpoctar')
    const v = await planSprievodcu(
      { db: db(), pouzivatelId: pouzivatelia.rozpoctar.id, zakazkaId: null, verziaId: null, rozpocet: null, citlive: {}, minimalnaPrirazka: null },
      { typ: 'byt', rozsah: 'kompletná rekonštrukcia', standard: 'stredný', plocha: '68', vyska: '2.65', izby: 3, kupelne: 1, wc: 1, rozpocet: '90000', termin: null, poznamka: '' },
    )
    if (v.stav !== 'plan') throw new Error(v.sprava)
    const [ulozeny] = await db().select({ operacie: aiNavrh.operacie }).from(aiNavrh).where(eq(aiNavrh.id, v.plan.id))
    expect(JSON.stringify(ulozeny!.operacie)).toContain('katalogPolozkaId')
    await db().update(aiNavrh).set({ operacie: bezOdkazu(ulozeny!.operacie) }).where(eq(aiNavrh.id, v.plan.id))
    const u = await pouziPlanDb(db(), pouzivatelia.rozpoctar.id, v.plan.id, { nazov: 'Starý plán' })
    if (!u.ok) throw new Error(u.sprava)
    const r = (await nacitajVerziu(db(), u.verziaId))!
    expect(r.riadky.polozky.length).toBeGreaterThan(50)
    expect(r.riadky.polozky.every((p) => p.katalogPolozkaId === null)).toBe(true)
  })
})
