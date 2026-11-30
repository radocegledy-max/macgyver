/**
 * Kolo k23 b-C3 nad testovacou DB: „Načítať aktuálne ceny“ v konfigurátore s predajom z cenníka (05 – laminát s vlastnou
 * prirážkou 29,87 %). Nový nákup pohne vlastnú prirážku riadku o milióntiny (predaj je zaokrúhlený na 4 miesta) – riadok
 * sa uloží celý, História zmien však nezapíše „Vlastná prirážka 29,9 % → 29,9 %“; nákup a predaj áno.
 */
import { and, eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { zalozTestovacieho } from '@/lib/auth/testy/pomocky'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, katalogPolozka } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { predajPriVlastnejPrirazke } from '@/lib/kalkulacia/konfigurator/ceny'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { nacitanieCien } from '@/lib/konfigurator/dynamicky/ceny'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { dotknuteEntity, type Operacia } from '@/lib/operacie'
import { hodnotaPola } from '@/lib/pohlady/zakazky'
import { citajSubor } from '@/lib/testy/data'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajDefinicie } from './jadro/definicie'
import { naplnSpravu } from './jadro/naplnenie-spravy'
import { nacitajVerziu, type NacitanaVerzia } from './jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from './jadro/seed'
import { ulozDavkuDb } from './jadro/ukladanie'
import { zalozZakazkuZoVzoruDb } from './jadro/zakazky'

vi.mock('next/headers', async () => (await import('./testy/poziadavka')).nextHeaders)

let ktoId: string

beforeAll(async () => {
  await vycistiDatabazu()
  ktoId = (await zalozTestovacieho('rozpoctar')).id
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  await naplnSpravu(db())
})

afterAll(async () => {
  await zatvorDb()
})

async function uloz(s: NacitanaVerzia, operacie: Operacia[]): Promise<string> {
  const id = crypto.randomUUID()
  const v = await ulozDavkuDb(db(), { id, verziaRozpoctuId: s.verzia.id, operacie, ocakavaneVerzie: Object.fromEntries(dotknuteEntity(operacie).map((k) => [k, s.verzieRiadkov[k] ?? null])), zdroj: 'rucne', spatZnova: null, navrhId: null }, ktoId)
  if (!v.ok) throw new Error(`Dávka sa neuložila: ${v.dovod}`)
  return id
}

describe('b-C3 – História nezapíše pole bez viditeľnej zmeny', () => {
  it('nový nákup laminátu: AuditLog má nákup, vlastnú prirážku nie (29,9 % → 29,9 %); riadok v DB má novú hodnotu', async () => {
    const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'K23 b-C3' }, ktoId))
    const stav = async () => (await nacitajVerziu(db(), z.verziaId)) as NacitanaVerzia
    const id05 = (await aktivneDefinicieDb(db(), ['podlaha'])).podlaha as string
    const definicie = await nacitajDefinicie(db(), [id05])
    const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(definicie[id05]!))
    const s = await stav()
    const izby = s.rozpocet.miestnosti.slice(0, 2).map((m) => m.kod)
    const konfig: KonfigModulu = {
      definiciaId: id05,
      dlazdice: { podlaha: { zapnuta: true, vyskyty: [{ id: crypto.randomUUID(), parametre: { vyrobok: 'laminat', rezerva: 'r5' }, miestnosti: izby, vlastne: null, kusy: null, rozmer: null, sucasti: {} }] } },
      vlastneVolby: {},
      vlastneDlazdice: [],
      prepisyCien: {},
      ceny: {},
    }
    await uloz(s, operacieKonfiguratora(s.rozpocet, definicie, { modul: 'podlaha', konfig }, () => crypto.randomUUID(), { ceny }))
    const s2 = await stav()
    const podlaha = s2.rozpocet.moduly.find((m) => m.kod === 'podlaha')!
    const riadok = podlaha.polozky.find((p) => p.rezim === 'own' && p.konfigKluc?.endsWith(':hl'))!
    const katalog = riadok.katalogPolozkaId!
    const [{ vlastna }] = (await db().select({ vlastna: katalogPolozka.vlastnaPrirazka }).from(katalogPolozka).where(eq(katalogPolozka.id, katalog))) as [{ vlastna: string }]
    // cenník: nový nákup 18,50 € (predaj z vlastnej prirážky ako `cenyKatalogovDb`)
    const nove = { ...ceny, [katalog]: { ...ceny[katalog]!, nakupMj: '18.5', predaj: predajPriVlastnejPrirazke({ nakupMj: '18.5', cennikovaCena: null }, vlastna)! } }
    const n = nacitanieCien(s2.rozpocet, definicie, { podlaha: nove }, () => crypto.randomUUID())
    expect(n.pocet).toBeGreaterThan(0)
    const davka = await uloz(s2, n.operacie)
    const s3 = await stav()
    const po = s3.rozpocet.moduly.find((m) => m.kod === 'podlaha')!.polozky.find((p) => p.id === riadok.id)!
    // vlastná prirážka riadku sa naozaj pohla (milióntiny), na obrazovke je rovnaká
    expect(po.vlastnaPrirazka).not.toBe(riadok.vlastnaPrirazka)
    expect(hodnotaPola('vlastnaPrirazka', po.vlastnaPrirazka)).toBe(hodnotaPola('vlastnaPrirazka', riadok.vlastnaPrirazka))
    expect(po.nakupMj).toBe('18.5')
    const polia = (await db().select({ pole: auditLog.pole }).from(auditLog).where(and(eq(auditLog.davkaId, davka), eq(auditLog.entita, 'polozka'), eq(auditLog.entitaId, riadok.id)))).map((a) => a.pole)
    expect(polia).toContain('nakupMj')
    expect(polia).not.toContain('vlastnaPrirazka')
  })
})
