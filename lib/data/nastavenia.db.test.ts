/**
 * Nastavenia (server actions nad testovacou DB): iba Admin, validácia, súbežná úprava (údaje firmy, logo a texty ponuky
 * sú od kola k9 pri firmách – lib/data/firmy.db.test.ts), minimálna prirážka → upozornenie enginu
 * (server aj obchod), limity a vypínač AI čítané z Nastavení, prehľad spotreby.
 */
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { nastavTransport } from '@/lib/ai/klient'
import { vytvorMock } from '@/lib/ai/mock'
import { dostupnostAi, skontrolujLimit } from '@/lib/ai/prevadzka'
import { HLASKY } from '@/lib/ai/hlasky'
import { prihlas, zalozTestovacieho, type TestovaciPouzivatel } from '@/lib/auth/testy/pomocky'
import { db, zatvorDb } from '@/lib/db/klient'
import { aiSpotreba, auditLog, nastavenia } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { zatvorPrehliadac } from '@/lib/export/pdf/prehliadac'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'
import { ulozPravidlaCien } from '@/lib/sprava/akcie'
import { vytvorObchod } from '@/lib/store'
import { citajSubor } from '@/lib/testy/data'
import { SUBOR_VZORU, seedVzorovejZakazky } from './jadro/seed'
import { udajeNastaveni, ulozNastaveniaAi } from './nastavenia'
import { nacitajAktivnyRozpocet } from './rozpocet'
import { ok } from './sprava/testy'
import { cookiesAplikacie, prihlasenyAko } from './testy/poziadavka'
import { zoznamZakaziek } from './zakazky'

vi.mock('next/headers', async () => (await import('./testy/poziadavka')).nextHeaders)
process.env.PLAYWRIGHT_BROWSERS_PATH ??= '/srv/macguyver/browsers'

const pouzivatelia = {} as Record<'admin' | 'rozpoctar' | 'citatel', TestovaciPouzivatel & { cookie: string }>
const ako = (rola: keyof typeof pouzivatelia) => prihlasenyAko(pouzivatelia[rola].cookie)

async function verzia(): Promise<number> {
  const [n] = await db().select({ v: nastavenia.verziaRiadku }).from(nastavenia).where(eq(nastavenia.id, 1))
  return n?.v ?? 0
}

async function predvolene() {
  await db()
    .update(nastavenia)
    .set({
      firmaNazov: '',
      firmaAdresa: '',
      firmaIco: '',
      firmaDic: '',
      firmaIcDph: '',
      firmaLogo: null,
      firmaLogoTyp: null,
      predvolenaSadzbaDph: '0.23',
      predvolenaPrirazka: '0.2',
      minimalnaPrirazka: null,
      aiZapnute: true,
      aiDennyLimitTokenov: 1_000_000,
      aiDennyLimitNakladovUsd: '5',
      zmenilId: null,
    })
    .where(eq(nastavenia.id, 1))
}

beforeAll(async () => {
  await vycistiDatabazu()
  // TRUNCATE … CASCADE vyprázdni aj nastavenia (zmenil_id → pouzivatel) – riadok vráti ako migrácia 0001
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  for (const rola of ['admin', 'rozpoctar', 'citatel'] as const) {
    const u = await zalozTestovacieho(rola)
    pouzivatelia[rola] = { ...u, cookie: (await prihlas(u.email, u.heslo)).cookie }
  }
})

beforeEach(async () => {
  cookiesAplikacie().clear()
  nastavTransport(undefined)
  await predvolene()
  ako('admin')
})

afterAll(async () => {
  await predvolene()
  nastavTransport(undefined)
  await zatvorPrehliadac()
  await zatvorDb()
})

describe('oprávnenie', () => {
  it('Rozpočtár a Len na čítanie dostanú „nemáte oprávnenie“ pri čítaní aj pri každom zápise; nič sa nezmení', async () => {
    const v = await verzia()
    for (const rola of ['rozpoctar', 'citatel'] as const) {
      ako(rola)
      const pristup = { ok: false, dovod: 'pristup', sprava: expect.stringContaining('iba administrátor') }
      expect(await udajeNastaveni()).toEqual(pristup)
      // údaje firmy, logo a texty ponuky sú od kola k9 pri firmách (lib/data/firmy.db.test.ts)
      // sadzba DPH a prirážky sa ukladajú v Správe → Ceny a prirážky (bývalé „Nastavenia rozpočtov“)
      expect(await ulozPravidlaCien({ sadzbaDph: '20', predvolenaPrirazka: '20', minimalnaPrirazka: '10' }, v)).toEqual(pristup)
      expect(await ulozNastaveniaAi({ zapnute: false, limitTokenov: '', limitNakladovUsd: '' }, v)).toEqual(pristup)
    }
    expect(await verzia()).toBe(v)
    expect(await db().select().from(auditLog).where(eq(auditLog.entita, 'nastavenia'))).toEqual([])
  })
})

describe('rozpočty a minimálna prirážka', () => {
  it('predvolená DPH a prirážka sa uložia ako podiel', async () => {
    const v = await ulozPravidlaCien({ sadzbaDph: '20', predvolenaPrirazka: '25,5', minimalnaPrirazka: '' }, await verzia())
    if (!v.ok) throw new Error(v.sprava)
    expect(v.pravidla).toMatchObject({ sadzbaDph: '0.2', predvolenaPrirazka: '0.255', minimalnaPrirazka: null })
    expect(ok(await udajeNastaveni()).nastavenia.rozpocty).toEqual({ sadzbaDph: '0.2', predvolenaPrirazka: '0.255', minimalnaPrirazka: null })
    expect(await ulozPravidlaCien({ sadzbaDph: '120', predvolenaPrirazka: '20', minimalnaPrirazka: '' }, await verzia())).toEqual({
      ok: false,
      dovod: 'neplatne',
      sprava: 'Sadzba DPH musí byť od 0 do 100 %.',
      pole: 'sadzbaDph',
    })
  })

  it('minimálna prirážka z Nastavení → upozornenie enginu na serveri, v obchode na klientovi aj v Prehľade zákaziek', async () => {
    ako('rozpoctar')
    const bez = await nacitajVypocitanuZakazku()
    expect(bez.aktivny.minimalnaPrirazka).toBeNull()
    expect(bez.vysledok.moduly['stavba-praca']?.upozornenia.map((u) => u.kod)).not.toContain('prirazkaModuluPodMinimom')
    const pocetBez = (await zoznamZakaziek())[0]?.sumy?.pocetSUpozornenim ?? 0

    ako('admin')
    const v = await ulozPravidlaCien({ sadzbaDph: '23', predvolenaPrirazka: '20', minimalnaPrirazka: '25' }, await verzia())
    expect(v.ok).toBe(true)

    ako('rozpoctar')
    const aktivny = await nacitajAktivnyRozpocet()
    expect(aktivny.minimalnaPrirazka).toBe('0.25')
    // server (rozcestník a konfigurátory počítajú z nacitajVypocitanuZakazku)
    const stavba = (await nacitajVypocitanuZakazku()).vysledok.moduly['stavba-praca']
    expect(stavba?.upozornenia).toContainEqual(
      expect.objectContaining({ kod: 'prirazkaModuluPodMinimom', sprava: 'Prirážka modulu je 20,0 %, minimum je 25,0 %.' }),
    )
    // obchod na klientovi dostane tú istú hodnotu (layout → ObchodRozpoctu → vytvorObchod)
    const obchod = vytvorObchod(
      { rozpocet: aktivny.rozpocet, verziaRozpoctuId: aktivny.verzia.id, verzie: aktivny.verzieRiadkov },
      { ulozit: async () => ({ ok: true, verzie: {} }), minimalnaPrirazka: aktivny.minimalnaPrirazka },
    )
    expect(obchod.vysledokModulu('stavba-praca')?.upozornenia.map((u) => u.kod)).toContain('prirazkaModuluPodMinimom')
    // Zdravotechnika (10 %) bez iných upozornení: z „Hotové“ je „1 upozornenie“
    expect(obchod.vysledokModulu('zdravotechnika')?.stav).toMatchObject({ druh: 'upozornenie', text: '1 upozornenie' })
    // Prehľad zákaziek ráta moduly s upozornením tiež s minimom
    expect((await zoznamZakaziek())[0]?.sumy?.pocetSUpozornenim).toBeGreaterThan(pocetBez)
  })
})

describe('AI', () => {
  it('vypínač a limity sa uložia a AI vrstva ich číta z Nastavení', async () => {
    nastavTransport(vytvorMock([]))
    const admin = pouzivatelia.admin
    expect(await dostupnostAi(db(), admin.id, null)).toBeNull()

    const v = await ulozNastaveniaAi({ zapnute: false, limitTokenov: '1 000', limitNakladovUsd: '0,5' }, await verzia())
    if (!v.ok) throw new Error(v.sprava)
    expect(v.nastavenia.ai).toEqual({ zapnute: false, limitTokenov: 1000, limitNakladovUsd: '0.5' })
    expect(v.ai).toMatchObject({ stav: 'vypnute', sprava: HLASKY.vypnuteAplikacia, pripojenie: 'mock' })
    expect(await dostupnostAi(db(), admin.id, null)).toEqual({ stav: 'vypnute', sprava: HLASKY.vypnuteAplikacia })

    // zapnutá AI s limitom 1 000 tokenov: spotreba 1 200 → limit
    await ulozNastaveniaAi({ zapnute: true, limitTokenov: '1000', limitNakladovUsd: '' }, await verzia())
    await db().insert(aiSpotreba).values({ pouzivatelId: admin.id, model: 'claude-sonnet-5-5', ucel: 'poradca', tokenyVstup: 1000, tokenyVystup: 200, nakladUsd: '0.004' })
    expect(await skontrolujLimit(db(), admin.id)).toEqual({ stav: 'limit', sprava: HLASKY.limitTokenov })
    // bez limitu tokenov, limit nákladov 0,003 USD
    await ulozNastaveniaAi({ zapnute: true, limitTokenov: '', limitNakladovUsd: '0.003' }, await verzia())
    expect(await skontrolujLimit(db(), admin.id)).toEqual({ stav: 'limit', sprava: HLASKY.limitNakladov })
    await ulozNastaveniaAi({ zapnute: true, limitTokenov: '', limitNakladovUsd: '' }, await verzia())
    expect(await skontrolujLimit(db(), admin.id)).toBeNull()

    const audit = await db().select().from(auditLog).where(eq(auditLog.operacia, 'nastavenia.ai'))
    expect(audit.find((a) => a.pole === 'aiZapnute')).toMatchObject({ staraHodnota: true, novaHodnota: false })
    await db().delete(aiSpotreba)
  })

  it('bez kľúča: stav „kľúč nie je nastavený“ a pokojná veta (hodnota kľúča sa nikdy nevracia)', async () => {
    nastavTransport(null)
    const u = await udajeNastaveni()
    if (!u.ok) throw new Error(u.sprava)
    expect(u.ai).toEqual({ stav: 'nedostupne', sprava: HLASKY.bezKluca, pripojenie: 'ziadny', model: 'Claude Sonnet 5.5' })
    expect(JSON.stringify(u)).not.toMatch(/sk-ant|ANTHROPIC_API_KEY/)
  })

  it('prehľad spotreby: dnes a 30 dní po používateľoch, staršie záznamy nie', async () => {
    const { admin, rozpoctar } = pouzivatelia
    const pred = (dni: number) => new Date(Date.now() - dni * 24 * 3600 * 1000)
    await db()
      .insert(aiSpotreba)
      .values([
        { pouzivatelId: rozpoctar.id, model: 'm', ucel: 'poradca', tokenyVstup: 100, tokenyVystup: 50, nakladUsd: '0.001', kedy: new Date() },
        { pouzivatelId: rozpoctar.id, model: 'm', ucel: 'poradca', tokenyVstup: 1000, tokenyVystup: 0, tokenyCacheCitanie: 500, nakladUsd: '0.0105', kedy: pred(3) },
        { pouzivatelId: admin.id, model: 'm', ucel: 'sprievodca', tokenyVstup: 10, tokenyVystup: 10, nakladUsd: '0.0001', kedy: pred(10) },
        { pouzivatelId: admin.id, model: 'm', ucel: 'sprievodca', tokenyVstup: 99999, nakladUsd: '9', kedy: pred(45) },
      ])
    const u = await udajeNastaveni()
    if (!u.ok) throw new Error(u.sprava)
    expect(u.spotreba.pouzivatelia.map((p) => [p.meno, p.dnes, p.za30Dni])).toEqual([
      ['Test rozpoctar', { tokeny: 150, nakladUsd: '0.001', volania: 1 }, { tokeny: 1650, nakladUsd: '0.0115', volania: 2 }],
      ['Test admin', { tokeny: 0, nakladUsd: '0', volania: 0 }, { tokeny: 20, nakladUsd: '0.0001', volania: 1 }],
    ])
    expect(u.spotreba.spolu).toEqual({ dnes: { tokeny: 150, nakladUsd: '0.001', volania: 1 }, za30Dni: { tokeny: 1670, nakladUsd: '0.0116', volania: 3 } })
    await db().delete(aiSpotreba)
  })
})
