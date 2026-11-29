/**
 * Agent nad testovacou databázou (server actions lib/agent/akcie.ts): skript zo zákazky, uloženie a spustenie skriptu
 * nad uloženým stavom aktívnej zákazky (jedna dávka), Nová zákazka so skriptom v jednej transakcii (inverzia vráti
 * prázdnu zákazku), úlohy a štatistika, hľadanie zákazky, Správa → Skripty (úprava, kópia, zmazanie s AuditLogom),
 * pravidlá „zvyčajne aj“ a oprávnenia Admin / Rozpočtár / Čitateľ.
 */
import { and, asc, eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { agentPravidlo, agentSkript, agentUloha, auditLog, katalogPolozka } from '@/lib/db/schema'
import {
  detailSkriptu,
  duplikujSkript,
  hladajZakazky,
  navrhSkriptuZoZakazky,
  oznacUlohu,
  pravidlaZvycajne,
  spustiSkriptAkcia,
  stavAgenta,
  ulozSkript,
  upravSkript,
  zalozZakazkuSoSkriptom,
  zapisUlohu,
  zmazSkript,
  zoznamSkriptov,
} from '@/lib/agent/akcie'
import type { KrokSkriptu } from '@/lib/agent/kroky'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { zalozZakazku } from '@/lib/data/zakazky'
import { ulozDavku } from '@/lib/data/ukladanie'
import { nacitajVerziu } from '@/lib/data/jadro/riadky'
import { aplikujDavku, dotknuteEntity } from '@/lib/operacie'
import { ok, pripravSpravu, type Rola } from '../sprava/testy'
import { statistikaAgentaDb } from './ulohy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let ako: (rola: Rola) => void
const MODUL = 'podlaha'

async function polozkyCennika(n: number) {
  const r = await db().select().from(katalogPolozka).where(and(eq(katalogPolozka.modulKod, MODUL), eq(katalogPolozka.aktivna, true))).orderBy(asc(katalogPolozka.nazov)).limit(n)
  if (r.length < n) throw new Error('Cenník podlahy má málo položiek.')
  return r
}

async function kroky(): Promise<KrokSkriptu[]> {
  const [a, b] = await polozkyCennika(2)
  return [
    { druh: 'konfiguratory', kody: [MODUL] },
    {
      druh: 'polozky',
      modul: MODUL,
      polozky: [
        { katalogPolozkaId: a!.id, nazov: a!.nazov, pravidlo: { druh: 'pevne', mnozstvo: '3' } },
        { katalogPolozkaId: b!.id, nazov: b!.nazov, pravidlo: { druh: 'cennik' } },
      ],
    },
    { druh: 'prirazka', modul: MODUL, prirazka: '0.3' },
  ]
}

beforeAll(async () => {
  ;({ ako } = await pripravSpravu())
})

beforeEach(() => ako('rozpoctar'))

afterAll(async () => {
  await zatvorDb()
})

describe('skript: uloženie, panel, spustenie', () => {
  it('Rozpočtár uloží skript, panel ho ponúkne; spustenie je jedna dávka nad uloženým stavom', async () => {
    const s = ok(await ulozSkript({ nazov: 'Podlaha komplet', frazy: ['nová podlaha'], kroky: await kroky() }, 'zakazka'))
    expect(s.skript.nazov).toBe('Podlaha komplet')
    const dvojnik = await ulozSkript({ nazov: 'podlaha KOMPLET', kroky: await kroky() }, 'zakazka')
    expect(dvojnik).toMatchObject({ ok: false, dovod: 'neplatne', pole: 'nazov' })

    const stav = ok(await stavAgenta()).stav
    expect(stav.spusta).toBe(true)
    expect(stav.skripty.map((x) => x.nazov)).toEqual(['Podlaha komplet'])
    expect(stav.skripty[0]!.moduly).toEqual([MODUL])
    expect(stav.navrhyZvyklosti).toBe(0)

    ok(await zalozZakazku({ nazov: 'Skúška agenta' }))
    const pred = await nacitajAktivnyRozpocetAkJe()
    expect(pred?.zakazka.nazov).toBe('Skúška agenta')
    const v = ok(await spustiSkriptAkcia(s.skript.id, { obrazovka: 'konfiguratory', text: 'podlaha komplet' }))
    expect(v.vety.hlavna).toMatch(/^Pridané 2 položky do konfigurátora Podlaha/)
    expect(v.vety.dalsie.join(' ')).toContain('Prirážka Podlaha')
    // klient dávku použije cez obchod – tu priamo uložením
    const a = aplikujDavku(pred!.rozpocet, v.operacie)
    expect(a.ok).toBe(true)
    const ulozenie = await ulozDavku({
      id: crypto.randomUUID(),
      verziaRozpoctuId: pred!.verzia.id,
      operacie: v.operacie,
      ocakavaneVerzie: Object.fromEntries(dotknuteEntity(v.operacie).map((k) => [k, pred!.verzieRiadkov[k] ?? null])),
      zdroj: 'rucne',
      spatZnova: null,
      navrhId: null,
    })
    expect(ulozenie.ok).toBe(true)
    const [u] = await db().select().from(agentUloha).where(eq(agentUloha.id, v.ulohaId))
    expect(u).toMatchObject({ druh: 'skript', vysledok: 'hotovo', skriptId: s.skript.id, zakazkaId: pred!.zakazka.id, text: 'podlaha komplet', kluc: 'podlaha komplet' })

    // druhé spustenie: položky už v zákazke sú → nič nové
    const v2 = ok(await spustiSkriptAkcia(s.skript.id, { obrazovka: 'konfiguratory' }))
    expect(v2.vety.preskocene).toHaveLength(2)
    expect(v2.operacie).toEqual([])
    expect(ok(await stavAgenta()).stav.skripty[0]!.pouzity).toBe(2)
  })

  it('Uložiť zákazku ako skript: kroky z aktívnej zákazky a voľný názov', async () => {
    const n = ok(await navrhSkriptuZoZakazky())
    expect(n.nazov).toBe('Skúška agenta')
    expect(n.navrh.kroky[0]).toEqual({ druh: 'konfiguratory', kody: expect.arrayContaining([MODUL]) })
    const polozky = n.navrh.kroky.find((k) => k.druh === 'polozky' && k.modul === MODUL)
    expect(polozky?.druh === 'polozky' && polozky.polozky).toHaveLength(2)
    expect(n.navrh.kroky).toContainEqual({ druh: 'prirazka', modul: MODUL, prirazka: '0.3' })
  })

  it('Nová zákazka so skriptom: jedna transakcia, zákazka aktívna, inverzia vráti prázdnu', async () => {
    const [s] = await skriptyAko('admin')
    ako('rozpoctar')
    const z = ok(await zalozZakazkuSoSkriptom({ nazov: 'Nová so skriptom' }, s!.id))
    expect(z.nazovSkriptu).toBe('Podlaha komplet')
    expect(z.inverzne.length).toBeGreaterThan(0)
    const aktivny = await nacitajAktivnyRozpocetAkJe()
    expect(aktivny?.zakazka.id).toBe(z.zakazkaId)
    const podlaha = aktivny!.rozpocet.moduly.find((m) => m.kod === MODUL)!
    expect(podlaha.zapnuty).toBe(true)
    expect(podlaha.polozky).toHaveLength(2)
    expect(podlaha.prirazka).toBe('0.3')
    const vratene = aplikujDavku(aktivny!.rozpocet, z.inverzne)
    expect(vratene.ok && vratene.rozpocet.moduly.find((m) => m.kod === MODUL)!.polozky).toEqual([])
    // neexistujúci skript → nič sa nezaloží
    const pocet = (await hladajZakazkyOk('Nová')).length
    expect(await zalozZakazkuSoSkriptom({ nazov: 'Nová zlá' }, crypto.randomUUID())).toMatchObject({ ok: false, dovod: 'neexistuje' })
    expect((await hladajZakazkyOk('Nová')).length).toBe(pocet)
    const verzia = await nacitajVerziu(db(), z.verziaId)
    expect(verzia?.rozpocet.moduly.find((m) => m.kod === MODUL)?.polozky).toHaveLength(2)
  })
})

async function skriptyAko(rola: Rola) {
  ako(rola)
  return ok(await zoznamSkriptov()).skripty
}

async function hladajZakazkyOk(text: string) {
  return ok(await hladajZakazky(text)).zakazky
}

describe('úlohy, hľadanie, štatistika', () => {
  it('úloha pravidla a AI, označenie a štatistika mesiaca', async () => {
    const p = ok(await zapisUlohu({ obrazovka: 'vymery', druh: 'pravidlo', vysledok: 'hotovo', text: 'obývačka 4x5', vZakazke: true }))
    const a = ok(await zapisUlohu({ obrazovka: 'skladanie', druh: 'ai', vysledok: 'navrh', text: 'pridaj lištu' }))
    ok(await oznacUlohu(a.ulohaId, 'prijaty', { kroky: [{ druh: 'konfiguratory', kody: [MODUL] }] }))
    const [r] = await db().select().from(agentUloha).where(eq(agentUloha.id, a.ulohaId))
    expect(r).toMatchObject({ vysledok: 'prijaty', obsah: { kroky: [{ druh: 'konfiguratory', kody: [MODUL] }] } })
    const [rp] = await db().select().from(agentUloha).where(eq(agentUloha.id, p.ulohaId))
    expect(rp?.zakazkaId).not.toBeNull()
    ok(await zapisUlohu({ obrazovka: 'zakazky', druh: 'pravidlo', vysledok: 'nic', text: 'nezmysel' }))
    const st = await statistikaAgentaDb(db())
    // 3 skripty (2 spustenia + nová zákazka), 1 pravidlo (nerozpoznané sa nerátajú), 1 AI
    expect(st).toMatchObject({ bezAi: 4, sAi: 1, skripty: 3, pravidla: 1 })
    expect(await zapisUlohu({ obrazovka: 'ZLÁ', druh: 'pravidlo', vysledok: 'hotovo' })).toMatchObject({ ok: false })
  })

  it('otvor: číslo alebo časť názvu (aj vzorová – je v zozname zákaziek)', async () => {
    const z = await hladajZakazkyOk('skuska agenta')
    expect(z.map((x) => x.nazov)).toEqual(['Skúška agenta'])
    const cislo = z[0]!.cislo
    expect((await hladajZakazkyOk(cislo)).map((x) => x.nazov)).toEqual(['Skúška agenta'])
    expect((await hladajZakazkyOk('VZOR')).map((x) => x.nazov)).toEqual(['VZOR – s klimatizáciami'])
    expect(await hladajZakazkyOk('')).toEqual([])
  })
})

describe('Správa → Skripty a oprávnenia', () => {
  it('Admin upraví, skopíruje a zmaže skript; zmeny sú v AuditLogu', async () => {
    ako('admin')
    const [s] = ok(await zoznamSkriptov()).skripty
    const u = ok(await upravSkript(s!.id, { popis: 'Laminát s lištami', frazy: ['podlaha', 'laminát'], aktivny: false }, s!.verziaRiadku))
    expect(u.skript).toMatchObject({ popis: 'Laminát s lištami', frazy: ['podlaha', 'laminát'], aktivny: false })
    expect(await upravSkript(s!.id, { popis: 'x' }, s!.verziaRiadku)).toMatchObject({ ok: false, dovod: 'konflikt' })
    const k = ok(await duplikujSkript(s!.id))
    expect(k.skript.nazov).toBe('Podlaha komplet (kópia)')
    // kópia bez spúšťacích fráz (rovnaká fráza by spúšťala dva skripty), popis a aktivita ostávajú
    expect(k.skript).toMatchObject({ frazy: [], popis: 'Laminát s lištami', aktivny: false })
    ok(await zmazSkript(k.skript.id))
    expect(await detailSkriptu(k.skript.id)).toMatchObject({ ok: false, dovod: 'neexistuje' })
    const audit = await db().select({ pole: auditLog.pole, operacia: auditLog.operacia }).from(auditLog).where(eq(auditLog.entita, 'agent_skript')).orderBy(asc(auditLog.id))
    expect(audit.map((x) => `${x.operacia}:${x.pole ?? '-'}`)).toEqual([
      'agent_skript.zakazka:-',
      'agent_skript.uprav:popis',
      'agent_skript.uprav:frazy',
      'agent_skript.uprav:aktivny',
      'agent_skript.kopia:-',
      'agent_skript.zmaz:-',
    ])
    // neaktívny skript panel neponúka ani nespustí
    ako('rozpoctar')
    expect(ok(await stavAgenta()).stav.skripty).toEqual([])
    expect(await spustiSkriptAkcia(s!.id, { obrazovka: 'konfiguratory' })).toMatchObject({ ok: false, dovod: 'neexistuje' })
    ako('admin')
    ok(await upravSkript(s!.id, { aktivny: true }))
  })

  it('Čitateľ skripty nevidí ani nespúšťa; Rozpočtár Správu skriptov nevidí', async () => {
    ako('citatel')
    const st = ok(await stavAgenta()).stav
    expect(st).toMatchObject({ spusta: false, skripty: [] })
    const [s] = await db().select().from(agentSkript)
    expect(await spustiSkriptAkcia(s!.id, { obrazovka: 'konfiguratory' })).toMatchObject({ ok: false, dovod: 'pristup' })
    expect(await ulozSkript({ nazov: 'X', kroky: await kroky() }, 'zakazka')).toMatchObject({ ok: false, dovod: 'pristup' })
    expect(ok(await zapisUlohu({ obrazovka: 'zakazky', druh: 'pravidlo', vysledok: 'hotovo', text: 'ponuka' })).ulohaId).toBeTruthy()
    ako('rozpoctar')
    expect(await zoznamSkriptov()).toMatchObject({ ok: false, dovod: 'pristup' })
    expect(await ulozSkript({ nazov: 'X', kroky: await kroky() }, 'rucne')).toMatchObject({ ok: false, dovod: 'pristup' })
  })

  it('pravidlá „zvyčajne aj“ konfigurátora – iba aktívne s aktívnou položkou B', async () => {
    const [a, b] = await polozkyCennika(2)
    await db().insert(agentPravidlo).values({ modulKod: MODUL, akKatalogPolozkaId: a!.id, pridatKatalogPolozkaId: b!.id, pravidlo: { druh: 'pevne', mnozstvo: '2' }, pocet: 4, z: 5 })
    await db().insert(agentPravidlo).values({ modulKod: MODUL, akKatalogPolozkaId: b!.id, pridatKatalogPolozkaId: a!.id, pravidlo: { druh: 'cennik' }, pocet: 3, z: 3, aktivne: false })
    const p = ok(await pravidlaZvycajne(MODUL)).pravidla
    expect(p).toEqual([expect.objectContaining({ akId: a!.id, pridatId: b!.id, pravidlo: { druh: 'pevne', mnozstvo: '2' }, pocet: 4, z: 5 })])
    expect(ok(await pravidlaZvycajne('neznamy')).pravidla).toEqual([])
  })
})
