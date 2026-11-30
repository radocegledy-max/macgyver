/**
 * AI a dynamický konfigurátor nad testovacou DB (docs/KONFIGURATOR-DYNAMICKY.md §5.4): kópia vzoru s voľbami
 * Kompletnej rekonštrukcie v module 01 (generované riadky) a 51 pôvodnými položkami. Návrhy cien generované riadky
 * vynechajú; AI návrh, ktorý by generovaný riadok zmenil, neprejde ani pri prijatí (strážca) a hláška je zrozumiteľná;
 * čakajúce návrhy ho neponúknu.
 */
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { prihlas, zalozTestovacieho, type TestovaciPouzivatel } from '@/lib/auth/testy/pomocky'
import { COOKIE_AKTIVNEJ, hodnotaVolby } from '@/lib/data/jadro/aktivna'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajDefinicie } from '@/lib/data/jadro/definicie'
import { naplnSpravu } from '@/lib/data/jadro/naplnenie-spravy'
import { nacitajVerziu, type NacitanaVerzia } from '@/lib/data/jadro/riadky'
import { SUBOR_VZORU, seedVzorovejZakazky } from '@/lib/data/jadro/seed'
import { ulozDavkuDb } from '@/lib/data/jadro/ukladanie'
import { zalozZakazkuZoVzoruDb } from '@/lib/data/jadro/zakazky'
import { cookiesAplikacie, prihlasenyAko } from '@/lib/data/testy/poziadavka'
import { ulozDavku } from '@/lib/data/ukladanie'
import { db, zatvorDb } from '@/lib/db/klient'
import { aiNavrh, nastavenia, polozka } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { konfigZRychlehoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { CHYBA_GENEROVANEHO } from '@/lib/konfigurator/dynamicky/overenie'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { dotknuteEntity, rozdielDavky, type Operacia } from '@/lib/operacie'
import { vytvorObchod } from '@/lib/store'
import { citajSubor } from '@/lib/testy/data'

import { cakajuceNavrhy, navrhyCien } from './akcie'
import { kontextModulu } from './kontext'
import { nastavTransport } from './klient'
import { ulozNavrh } from './navrhy'
import type { VysledokNavrhovCien } from './typy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let eva: TestovaciPouzivatel & { cookie: string }
let verziaId: string

async function stav(): Promise<NacitanaVerzia> {
  return (await nacitajVerziu(db(), verziaId)) as NacitanaVerzia
}

const stavba = (s: NacitanaVerzia) => s.rozpocet.moduly.find((m) => m.kod === 'stavba-praca')!
const generovany = (s: NacitanaVerzia, predmet: string) => stavba(s).polozky.find((p) => p.konfigKluc !== null && p.predmet.startsWith(predmet))!

beforeAll(async () => {
  await vycistiDatabazu()
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  await db().update(nastavenia).set({ aiZapnute: true }).where(eq(nastavenia.id, 1))
  const u = await zalozTestovacieho('rozpoctar')
  eva = { ...u, cookie: (await prihlas(u.email, u.heslo)).cookie }
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  await naplnSpravu(db())
  const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Byt s konfigurátorom' }, eva.id))
  verziaId = z.verziaId
  cookiesAplikacie().set(COOKIE_AKTIVNEJ, hodnotaVolby({ zakazkaId: z.zakazkaId, verziaId: null }))
  prihlasenyAko(eva.cookie)
  nastavTransport(undefined)

  // prvý klik: Kompletná rekonštrukcia (zosúladenie s cenami cenníka, strážca, audit – ako z rozhrania)
  const s = await stav()
  const definiciaId = (await aktivneDefinicieDb(db(), ['stavba-praca']))['stavba-praca']!
  const definicie = await nacitajDefinicie(db(), [definiciaId])
  const definicia = definicie[definiciaId]!
  const { ceny } = await cenyKatalogovDb(db(), katalogyDefinicie(definicia))
  const prazdny = { definiciaId, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
  const konfig = konfigZRychlehoStartu(definicia, definicia.rychleStarty[0]!, prazdny, s.rozpocet.miestnosti, s.rozpocet.vypocetMiestnosti, () => crypto.randomUUID())
  const ops = operacieKonfiguratora(s.rozpocet, definicie, { modul: 'stavba-praca', konfig }, () => crypto.randomUUID(), { ceny })
  const v = await ulozDavkuDb(
    db(),
    { id: crypto.randomUUID(), verziaRozpoctuId: verziaId, operacie: ops, ocakavaneVerzie: Object.fromEntries(dotknuteEntity(ops).map((k) => [k, s.verzieRiadkov[k] ?? null])), zdroj: 'rucne', spatZnova: null, navrhId: null },
    eva.id,
  )
  if (!v.ok) throw new Error(`Voľby sa neuložili: ${JSON.stringify(v)}`)
})

afterAll(async () => {
  nastavTransport(undefined)
  await zatvorDb()
})

describe('AI a generované riadky dynamického konfigurátora', () => {
  it('kontext modulu: 30 generovaných riadkov so zKonfiguratora, 51 pôvodných bez neho', async () => {
    const s = await stav()
    const k = kontextModulu(s.rozpocet, 'stavba-praca')!
    expect(k.polozky.filter((p) => p.zKonfiguratora === true)).toHaveLength(30)
    expect(k.polozky.filter((p) => p.zKonfiguratora === undefined)).toHaveLength(51)
  })

  it('návrhy cien vynechajú generované riadky bez ceny; pôvodné položky bez ceny ostávajú', async () => {
    const s = await stav()
    const gen = stavba(s).polozky.filter((p) => p.konfigKluc !== null && p.nakupMj === null)
    expect(gen.map((p) => p.predmet).sort()).toEqual(['Montáž kovania', 'Osadenie interiérových dverí'])
    const v = (await navrhyCien('stavba-praca')) as VysledokNavrhovCien
    expect(v.navrhy.map((n) => n.predmet)).toEqual(['Montáž rozvodov - vzduchotechnika', 'Osadenie interiérových dverí', 'Montáž kovania', 'Skrátenie/úprava dverí'])
    const idGen = new Set(gen.map((p) => p.id))
    expect(v.navrhy.some((n) => idGen.has(n.polozkaId))).toBe(false)
  })

  it('AI návrh polozka.uprav na generovaný riadok neprejde ani pri prijatí – strážca, zrozumiteľná hláška, nič sa nezapíše', async () => {
    const s = await stav()
    const kovanie = generovany(s, 'Montáž kovania')
    const operacie: Operacia[] = [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: kovanie.id, zmeny: { nakupMj: '12' } }]
    const rozdiel = rozdielDavky(s.rozpocet, operacie)
    if (!rozdiel.ok) throw new Error(rozdiel.chyba.dovod)
    // návrh mimo nástrojov (napr. starší čakajúci) – nástroj by ho nevyrobil, strážca je posledná poistka
    const navrh = await ulozNavrh(db(), {
      verziaId,
      modulKod: 'stavba-praca',
      ktoId: eva.id,
      rozpocet: s.rozpocet,
      navrh: { typ: 'cena', nazov: 'Cena „Montáž kovania“', modul: 'stavba-praca', operacie, rozdiel: rozdiel.rozdiel, vysvetlenie: 'test', zdroje: [], povod: 'ai' },
    })
    // čakajúce návrhy ho neponúknu (strážca by ho odmietol)
    expect((await cakajuceNavrhy('stavba-praca')).map((n) => n.id)).not.toContain(navrh.id)

    // prijatie ako v rozhraní: obchod → uloženie dávky so zdrojom ai a id návrhu
    const obchod = vytvorObchod({ rozpocet: s.rozpocet, verziaRozpoctuId: s.verzia.id, verzie: s.verzieRiadkov }, { ulozit: ulozDavku })
    expect(obchod.pridajNavrh({ id: navrh.id, zdroj: 'ai', nazov: navrh.nazov, operacie: navrh.operacie })).toEqual({ ok: true })
    expect(obchod.prijmiNavrh(navrh.id)).toEqual({ ok: true })
    await obchod.cakajNaUlozenie()
    expect(obchod.stav().hlaska).toEqual({ druh: 'zamietnute', text: CHYBA_GENEROVANEHO, dovod: 'neplatne' })
    expect(CHYBA_GENEROVANEHO).toBe('Riadok vzniká z voľby konfigurátora – zmeňte voľbu.')
    // obchod sa vrátil na stav servera, v DB nič, návrh ďalej čaká (neprijatý)
    expect(obchod.stav().rozpocet.moduly.find((m) => m.kod === 'stavba-praca')!.polozky.find((p) => p.id === kovanie.id)!.nakupMj).toBeNull()
    const [p] = await db().select({ nakup: polozka.nakupMj }).from(polozka).where(eq(polozka.id, kovanie.id))
    expect(p?.nakup).toBeNull()
    const [n] = await db().select({ stav: aiNavrh.stav }).from(aiNavrh).where(eq(aiNavrh.id, navrh.id))
    expect(n?.stav).toBe('caka')

    // priamo cez ulozDavkuDb: tá istá hláška
    const priamo = await ulozDavkuDb(
      db(),
      { id: crypto.randomUUID(), verziaRozpoctuId: verziaId, operacie, ocakavaneVerzie: { [`polozka:${kovanie.id}`]: s.verzieRiadkov[`polozka:${kovanie.id}`] ?? null }, zdroj: 'ai', spatZnova: null, navrhId: navrh.id },
      eva.id,
    )
    expect(priamo).toEqual({ ok: false, dovod: 'neplatne', sprava: CHYBA_GENEROVANEHO })
  })
})
