/**
 * Evidencia zákaziek nad testovacou databázou: detail zákazky (údaje, klient, verzie so súčtami, posledné zmeny
 * zoskupené po dávkach bez osobných údajov), ponuka konkrétnej verzie pre PDF vydanej ponuky (lib/pohlady/ponuka-verzie)
 * a server action náhľadu celej ponuky (lib/pohlady/nahlad-ponuky).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { prihlas, zalozTestovacieho, type TestovaciPouzivatel } from '@/lib/auth/testy/pomocky'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { nahladPonuky } from '@/lib/pohlady/nahlad-ponuky'
import { nacitajPodkladyVerzie, nacitajPonukuVerzie } from '@/lib/pohlady/ponuka-verzie'
import { citajSubor } from '@/lib/testy/data'
import { klucePonuky } from '@/lib/testy/strazca'
import { detailZakazky } from './evidencia'
import { SUBOR_VZORU, seedVzorovejZakazky } from './jadro/seed'
import { VZOR_ZAKAZKA_ID } from './jadro/zakazky'
import { cookiesAplikacie, prihlasenyAko, presmerovanie } from './testy/poziadavka'
import { odosliVerziu, vytvorNovuVerziu } from './verzie'
import { archivujZakazku, obnovZakazku, upravZakazku, zalozZakazku } from './zakazky'

vi.mock('next/headers', async () => (await import('./testy/poziadavka')).nextHeaders)

const pouzivatelia = {} as Record<'admin' | 'rozpoctar' | 'citatel', TestovaciPouzivatel & { cookie: string }>
const ako = (rola: keyof typeof pouzivatelia | null) => prihlasenyAko(rola ? pouzivatelia[rola].cookie : null)

beforeAll(async () => {
  await vycistiDatabazu()
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  for (const rola of ['admin', 'rozpoctar', 'citatel'] as const) {
    const u = await zalozTestovacieho(rola)
    pouzivatelia[rola] = { ...u, cookie: (await prihlas(u.email, u.heslo)).cookie }
  }
})

afterAll(async () => {
  await zatvorDb()
})

beforeEach(() => {
  cookiesAplikacie().clear()
  ako('rozpoctar')
})

describe('detail zákazky', () => {
  it('vzorová zákazka (aj pre Len na čítanie): údaje, klient so zástupnými hodnotami, verzia so zlatými súčtami, založenie ako jedna zmena', async () => {
    ako('citatel')
    const d = await detailZakazky(VZOR_ZAKAZKA_ID)
    expect(d?.zakazka).toMatchObject({
      id: VZOR_ZAKAZKA_ID,
      nazov: 'VZOR – s klimatizáciami',
      stav: 'rozpracovane',
      klient: { meno: null, adresa: null, email: null, telefon: null },
      verzia: { cislo: 1, stav: 'rozpracovana', uzamknuta: false },
      pocetVerzii: 1,
      sumy: { bezDph: '66131.21', sDph: '81341.39', zisk: '10659.20', platitelDph: true },
      archivovana: null,
    })
    expect(d?.verzie.map((v) => v.cislo)).toEqual([1])
    // seed zapíše stovky záznamov AuditLogu v jednej transakcii – v detaile je to jedna zmena
    expect(d?.zmeny).toHaveLength(1)
    expect(d?.zmeny[0]).toMatchObject({ zdroj: 'import', pole: null, nova: null })
    expect(d?.zmeny[0]?.pocet).toBeGreaterThan(100)
  })

  it('neplatné aj neexistujúce id → null; neprihlásený → prihlásenie', async () => {
    expect(await detailZakazky('nezmysel')).toBeNull()
    expect(await detailZakazky(crypto.randomUUID())).toBeNull()
    ako(null)
    expect(await presmerovanie(detailZakazky(VZOR_ZAKAZKA_ID))).toMatch(/^\/prihlasenie/)
  })

  it('zmeny stavu, klienta, odoslanie a nová verzia: najnovšia prvá, hodnota iba pri stave, žiadne osobné údaje', async () => {
    const z = await zalozZakazku({ nazov: 'Evidencia – detail', klient: { meno: 'Ján Novák', adresa: 'Hlavná 1' } })
    if (!z.ok) throw new Error(z.sprava)
    const id = z.zakazkaId
    let d = await detailZakazky(id)
    expect(d?.zakazka.klient).toEqual({ meno: 'Ján Novák', adresa: 'Hlavná 1', email: null, telefon: null, ico: null, dic: null, icDph: null, vies: null })
    expect(d?.zakazka.firma).toEqual({ id: expect.any(String), nazov: 'Firma bez názvu' })
    expect(d?.zakazka.zmenene.kto).toBe('Test rozpoctar')

    expect((await upravZakazku(id, { stav: 'schvalene' }, d?.zakazka.verziaRiadku)).ok).toBe(true)
    expect((await upravZakazku(id, { klient: { email: 'jan@example.sk', telefon: '+421 900 000 000' } })).ok).toBe(true)
    d = await detailZakazky(id)
    expect(d?.zakazka.stav).toBe('schvalene')
    expect(d?.zakazka.klient.email).toBe('jan@example.sk')
    // klient: jedna zmena (dve polia v jednej transakcii), bez hodnôt
    expect(d?.zmeny[0]).toMatchObject({ operacia: 'zakazka.uprav', entita: 'zakazka_klient', pocet: 2, pole: null, nova: null, kto: 'Test rozpoctar', zdroj: 'rucne' })
    expect(d?.zmeny[1]).toMatchObject({ operacia: 'zakazka.uprav', entita: 'zakazka', pole: 'stav', nova: 'schvalene', pocet: 1 })
    expect(JSON.stringify(d?.zmeny)).not.toMatch(/jan@example|Novák|\+421/)

    const verziaId = d?.zakazka.verzia?.id as string
    expect((await odosliVerziu(verziaId)).ok).toBe(true)
    expect((await vytvorNovuVerziu(id)).ok).toBe(true)
    d = await detailZakazky(id)
    expect(d?.verzie.map((v) => [v.cislo, v.uzamknuta !== null])).toEqual([
      [2, false],
      [1, true],
    ])
    expect(d?.verzie[1]?.uzamknuta?.kto).toBe('Test rozpoctar')
    expect(d?.zakazka.verzia).toMatchObject({ cislo: 2, uzamknuta: false })
    expect(d?.zakazka.pocetVerzii).toBe(2)
    expect(d?.zmeny.slice(0, 2).map((x) => x.operacia)).toEqual(['verzia.nova', 'verzia.odosli'])
    // limit zmien
    expect((await detailZakazky(id, { zmien: 2 }))?.zmeny).toHaveLength(2)
    expect((await detailZakazky(id, { zmien: 0 }))?.zmeny).toHaveLength(1)

    // archivovaná zákazka má detail (obnovenie)
    expect((await archivujZakazku(id)).ok).toBe(true)
    expect((await detailZakazky(id))?.zakazka.archivovana).toEqual(expect.any(String))
    expect((await detailZakazky(id))?.zmeny[0]).toMatchObject({ operacia: 'zakazka.archivuj' })
    expect((await obnovZakazku(id)).ok).toBe(true)
  })
})

describe('posledné zmeny – voľby konfigurátora a miestnosti (kolo k20 C6)', () => {
  it('hlavná operácia dávky (miestnosť > voľby konfigurátora), konfigurátor a názov v čase zmeny', async () => {
    const z = await zalozZakazku({ nazov: 'Evidencia – história k20' })
    if (!z.ok) throw new Error(z.sprava)
    const ktoId = pouzivatelia.rozpoctar.id
    const zaznam = (davkaId: string, kedy: Date, x: Partial<typeof auditLog.$inferInsert> & Pick<typeof auditLog.$inferInsert, 'entita' | 'entitaId' | 'operacia'>) => ({
      ktoId,
      zakazkaId: z.zakazkaId,
      verziaId: z.verziaId,
      zdroj: 'rucne' as const,
      davkaId,
      kedy,
      pole: null,
      ...x,
    })
    const [a, b, c] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]
    const pol = crypto.randomUUID()
    const t = (min: number) => new Date(Date.UTC(2026, 10, 29, 10, min))
    await db().insert(auditLog).values([
      // 10:11 dlaždica Háčiky v dvoch miestnostiach – riadok sa vtedy volal inak ako dnes
      zaznam(a, t(11), { entita: 'konfig', entitaId: 'kovovyroba/hacik', pole: 'dlazdica', operacia: 'konfig.nastav', novaHodnota: { vyskyty: [] } }),
      zaznam(a, t(11), { entita: 'polozka', entitaId: pol, pole: 'predmet', operacia: 'polozka.uprav', staraHodnota: 'HÁČIKY – Kúpeľňa 3×', novaHodnota: 'HÁČIKY – Kúpeľňa 3×, Chodba 3×' }),
      zaznam(a, t(11), { entita: 'polozka', entitaId: pol, pole: 'mnozstvo', operacia: 'polozka.uprav', staraHodnota: '3', novaHodnota: '6' }),
      // 10:18 pridaná miestnosť s prepočtom konfigurátora
      zaznam(b, t(18), { entita: 'miestnost', entitaId: 'kuchyna', operacia: 'miestnost.pridaj', novaHodnota: { kod: 'kuchyna', nazov: 'Kuchyňa' } }),
      zaznam(b, t(18), { entita: 'konfig', entitaId: 'kovovyroba/hacik', pole: 'dlazdica', operacia: 'konfig.nastav', novaHodnota: { vyskyty: [] } }),
      zaznam(b, t(18), { entita: 'polozka', entitaId: pol, pole: 'predmet', operacia: 'polozka.uprav', novaHodnota: 'HÁČIKY – Kuchyňa, Kúpeľňa 3×, Chodba 3×' }),
      // 10:20 odstránené dve miestnosti
      zaznam(c, t(20), { entita: 'miestnost', entitaId: 'kuchyna', operacia: 'miestnost.odstran', staraHodnota: { kod: 'kuchyna', nazov: 'Kuchyňa' } }),
      zaznam(c, t(20), { entita: 'miestnost', entitaId: 'komora', operacia: 'miestnost.odstran', staraHodnota: { kod: 'komora', nazov: 'Komora' } }),
    ])
    const d = await detailZakazky(z.zakazkaId)
    const zmeny = d?.zmeny.filter((x) => x.kedy.startsWith('2026-11-29T10:')) ?? []
    expect(zmeny.map((x) => [x.operacia, x.modul, x.predmet, x.entit])).toEqual([
      ['miestnost.odstran', null, 'Kuchyňa', 2],
      ['miestnost.pridaj', 'kovovyroba', 'Kuchyňa', 1],
      ['konfig.nastav', 'kovovyroba', 'HÁČIKY – Kúpeľňa 3×, Chodba 3×', 1],
    ])
  })
})

describe('ponuka konkrétnej verzie (PDF vydanej ponuky)', () => {
  it('hlavička z verzie a zákazky, dátum = deň odoslania, súčty z enginu; objekt bez nákupných kľúčov', async () => {
    const z = await zalozZakazku({ nazov: 'Evidencia – PDF verzie', klient: { meno: 'Eva Klientka', adresa: 'Dlhá 2' } }, 'vzor')
    if (!z.ok) throw new Error(z.sprava)
    expect((await odosliVerziu(z.verziaId)).ok).toBe(true)
    const p = await nacitajPodkladyVerzie(z.verziaId.toUpperCase())
    // číslo ponuky = číslo zákazky / verzia, pri odoslaní uložené (ide aj do názvu súboru)
    const cisloPonuky = p?.hlavicka.cisloPonuky ?? ''
    expect(cisloPonuky).toMatch(/^\d{4}-\d{3,}\/1$/)
    expect(p?.hlavicka).toMatchObject({ zakazka: 'Evidencia – PDF verzie', verzia: 1, klient: 'Eva Klientka', adresa: 'Dlhá 2' })
    expect(p?.hlavicka.datum).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(p?.subor).toEqual({ cisloPonuky, zakazka: 'Evidencia – PDF verzie', verzia: 1 })
    const n = await nacitajPonukuVerzie(z.verziaId)
    expect(n?.ponuka.zhrnutie?.sumy).toMatchObject({ zaklad: '66131.21', sDph: '81341.39' })
    expect([...klucePonuky(JSON.parse(JSON.stringify(n?.ponuka)))].filter((k) => /nakup|naklad|prirazk|zisk|dodavatel|interna/i.test(k))).toEqual([])
    // ďalšia verzia (po odoslaní kópia) nemení PDF odoslanej verzie
    expect((await vytvorNovuVerziu(z.zakazkaId)).ok).toBe(true)
    expect((await nacitajPonukuVerzie(z.verziaId))?.subor.verzia).toBe(1)
  })

  it('neplatná a neexistujúca verzia → null', async () => {
    expect(await nacitajPodkladyVerzie('nezmysel')).toBeNull()
    expect(await nacitajPonukuVerzie(crypto.randomUUID())).toBeNull()
  })
})

describe('náhľad celej ponuky (server action)', () => {
  it('aktívna zákazka → objekt pre klienta; neprihlásený → pristup', async () => {
    cookiesAplikacie().clear()
    const v = await nahladPonuky()
    expect(v.ok).toBe(true)
    if (v.ok) {
      expect(v.ponuka.zhrnutie?.moduly.length).toBeGreaterThan(0)
      expect([...klucePonuky(JSON.parse(JSON.stringify(v.ponuka)))].filter((k) => /nakup|prirazk|zisk|dodavatel/i.test(k))).toEqual([])
    }
    ako(null)
    expect(await nahladPonuky()).toMatchObject({ ok: false, dovod: 'pristup' })
  })
})
