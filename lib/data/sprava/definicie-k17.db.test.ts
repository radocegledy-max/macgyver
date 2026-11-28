/**
 * Správa – polia kola k17 nad testovacou DB (docs/KOLO-K17.md U12, U19): zhoda počtov s iným konfigurátorom (položky
 * tam sa overia samostatne – v `katalogyDefinicie` nie sú: musia existovať a patriť tomu konfigurátoru; editor dostane ich
 * názvy) a súčty v MJ sa uložia aj samy osebe ako časť auditu. Zmeny idú na aktívnu definíciu 04 (veci na kusy).
 */
import { and, eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, katalogPolozka } from '@/lib/db/schema'
import type { DefiniciaKonfiguratora, ZhodaPoctov } from '@/lib/kalkulacia/konfigurator/typy'
import { nacitajDefiniciuSpravy, ulozDefiniciu } from '@/lib/sprava/akcie-definicie'
import { dlazdiceNaKusy, nastavSucetMnozstva, nastavZhody } from '@/lib/sprava/definicia/k17'
import { ok, pripravSpravu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

const KOD = 'elektroinstalacia'
let ako: (rola: Rola) => void

const nacitaj = async () => ok(await nacitajDefiniciuSpravy(KOD)).data
const polozkaModulu = async (kod: string) => (await db().select({ id: katalogPolozka.id, nazov: katalogPolozka.nazov }).from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, kod), eq(katalogPolozka.aktivna, true))).limit(1))[0]!

function zhoda(def: DefiniciaKonfiguratora, polozky: string[]): ZhodaPoctov {
  return { id: 'osadenie', nazov: 'Osadenie krabíc', dlazdice: [dlazdiceNaKusy(def)[0]!.id], modul: 'stavba-praca', polozky }
}

beforeAll(async () => {
  ;({ ako } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('zhoda počtov (U19)', () => {
  it('položka konfigurátora tam: uloží sa ako časť auditu, editor dostane jej názov', async () => {
    const d = await nacitaj()
    const p = await polozkaModulu('stavba-praca')
    const u = ok(await ulozDefiniciu(KOD, nastavZhody(d.definicia!, [zhoda(d.definicia!, [p.id])]), d.verziaRiadku!))
    expect(u.zmeny).toBe(1)
    const po = await nacitaj()
    expect(po.definicia!.zhodyPoctov).toEqual([zhoda(d.definicia!, [p.id])])
    expect(po.polozky[p.id]).toMatchObject({ nazov: p.nazov, modulKod: 'stavba-praca' })
    const audit = await db().select().from(auditLog).where(and(eq(auditLog.entita, 'konfigurator_definicia'), eq(auditLog.pole, 'zhodyPoctov')))
    expect(audit).toHaveLength(1)
    expect(audit[0]!.staraHodnota).toBeNull()
    // odobratie = časť preč
    expect(ok(await ulozDefiniciu(KOD, nastavZhody(po.definicia!, []), po.verziaRiadku!)).zmeny).toBe(1)
    expect((await nacitaj()).definicia!.zhodyPoctov).toBeUndefined()
  })

  it('položka iného konfigurátora alebo neexistujúca = veta', async () => {
    const d = await nacitaj()
    const ina = await polozkaModulu('podlaha')
    expect(await ulozDefiniciu(KOD, nastavZhody(d.definicia!, [zhoda(d.definicia!, [ina.id])]), d.verziaRiadku!)).toMatchObject({
      ok: false,
      dovod: 'neplatne',
      sprava: `Porovnanie „Osadenie krabíc“: položka „${ina.nazov}“ nie je v cenníku konfigurátora Stavba – práca – vyberte položku z neho.`,
    })
    expect(await ulozDefiniciu(KOD, nastavZhody(d.definicia!, [zhoda(d.definicia!, ['00000000-0000-4000-8000-00000000abcd'])]), d.verziaRiadku!)).toMatchObject({
      ok: false,
      sprava: 'Porovnanie „Osadenie krabíc“: niektorá položka cenníka už neexistuje – vyberte ju znova.',
    })
    // bez položiek neprejde (editor to povie skôr – „potrebuje aspoň jednu položku“)
    expect(await ulozDefiniciu(KOD, nastavZhody(d.definicia!, [zhoda(d.definicia!, [])]), d.verziaRiadku!)).toMatchObject({ ok: false, dovod: 'neplatne' })
  })
})

describe('súčty v MJ (U12)', () => {
  it('„Súčty aj v …“ sa uložia aj samy osebe – časť „volby“ auditu', async () => {
    const d = await nacitaj()
    expect(ok(await ulozDefiniciu(KOD, nastavSucetMnozstva(d.definicia!, 'ks'), d.verziaRiadku!)).zmeny).toBe(1)
    const po = await nacitaj()
    expect(po.definicia!.sucetMnozstva).toEqual({ mj: 'ks' })
    const audit = await db().select().from(auditLog).where(and(eq(auditLog.entita, 'konfigurator_definicia'), eq(auditLog.pole, 'volby')))
    const posledny = audit.sort((a, b) => b.kedy.getTime() - a.kedy.getTime())[0]!
    expect(posledny.novaHodnota).toMatchObject({ sucetMnozstva: { mj: 'ks' } })
    expect(posledny.staraHodnota).not.toHaveProperty('sucetMnozstva')
    expect(await ulozDefiniciu(KOD, nastavSucetMnozstva(po.definicia!, 'hod'), po.verziaRiadku!)).toMatchObject({ ok: false, dovod: 'neplatne' })
  })
})
