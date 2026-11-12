/**
 * Trasy exportu a server action náhľadu nad testovacou databázou: prihlásenie (401), rola (interný XLSX iba Admin
 * a Rozpočtár), údaje firmy z Nastavení v hlavičke, súbory a ich názvy. PDF beží v skutočnom Chromiu.
 */
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as pdfGet } from '@/app/api/export/pdf/route'
import { GET as xlsxGet } from '@/app/api/export/xlsx/route'
import { prihlas, zalozTestovacieho, type TestovaciPouzivatel } from '@/lib/auth/testy/pomocky'
import { SUBOR_VZORU, seedVzorovejZakazky } from '@/lib/data/jadro/seed'
import { cookiesAplikacie, prihlasenyAko } from '@/lib/data/testy/poziadavka'
import { db, zatvorDb } from '@/lib/db/klient'
import { nastavenia } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { importujExcel } from '@/lib/import'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { nahladModuluPreKlienta } from '@/lib/klient/akcie'
import { nacitajPodkladyPonuky } from '@/lib/klient/server'
import { citajSubor } from '@/lib/testy/data'
import { klucePonuky } from '@/lib/testy/strazca'
import { zatvorPrehliadac } from './pdf'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)
process.env.PLAYWRIGHT_BROWSERS_PATH ??= '/srv/macguyver/browsers'

const pouzivatelia = {} as Record<'admin' | 'rozpoctar' | 'citatel', TestovaciPouzivatel & { cookie: string }>
const ako = (rola: keyof typeof pouzivatelia | null) => prihlasenyAko(rola ? pouzivatelia[rola].cookie : null)
const ziadost = (cesta: string) => new Request(`http://127.0.0.1${cesta}`)
const LOGO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')

beforeAll(async () => {
  await vycistiDatabazu()
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  for (const rola of ['admin', 'rozpoctar', 'citatel'] as const) {
    const u = await zalozTestovacieho(rola)
    pouzivatelia[rola] = { ...u, cookie: (await prihlas(u.email, u.heslo)).cookie }
  }
})

afterAll(async () => {
  await zatvorPrehliadac()
  await zatvorDb()
})

beforeEach(() => {
  cookiesAplikacie().clear()
  ako('rozpoctar')
})

describe('podklady ponuky z databázy', () => {
  it('bez údajov firmy zástupné texty; s údajmi z Nastavení firma a logo', async () => {
    const prazdne = await nacitajPodkladyPonuky()
    expect(prazdne?.hlavicka.firma).toEqual({ nazov: '[NÁZOV FIRMY]', adresa: '[ADRESA FIRMY]', ico: '[IČO]', dic: '[DIČ]', icDph: '[IČ DPH]', logo: null })
    // číslo ponuky rozpracovanej verzie je odvodené: číslo zákazky / verzia
    expect(prazdne?.hlavicka).toMatchObject({ klient: '[KLIENT]', adresa: '[ADRESA]', cisloPonuky: expect.stringMatching(/^\d{4}-\d{3,}\/1$/), zakazka: 'VZOR – s klimatizáciami', verzia: 1 })
    const firma = {
      firmaNazov: 'Testovacia firma s. r. o.',
      firmaIco: '12345678',
      firmaDic: '2020123456',
      firmaIcDph: 'SK2020123456',
      firmaAdresa: 'Hlavná 1, 811 01 Bratislava',
      firmaLogo: LOGO,
      firmaLogoTyp: 'image/png',
    }
    // riadok nastavení vkladá migrácia 0001; iné testy ho môžu zmazať
    await db().insert(nastavenia).values({ id: 1, ...firma }).onConflictDoUpdate({ target: nastavenia.id, set: firma })
    try {
      const p = await nacitajPodkladyPonuky()
      expect(p?.hlavicka.firma).toEqual({
        nazov: 'Testovacia firma s. r. o.',
        adresa: 'Hlavná 1, 811 01 Bratislava',
        ico: '12345678',
        dic: '2020123456',
        icDph: 'SK2020123456',
        logo: { typ: 'image/png', base64: LOGO.toString('base64') },
      })
      expect(vypocitajZakazku(p?.rozpocet ?? { sadzbaDph: '0', prenesenieDanovejPovinnosti: false, vymery: [], moduly: [] }).dph.zaklad).toBe('66131.21')
    } finally {
      await db().update(nastavenia).set({ firmaNazov: '', firmaIco: '', firmaDic: '', firmaIcDph: '', firmaAdresa: '', firmaLogo: null, firmaLogoTyp: null }).where(eq(nastavenia.id, 1))
    }
  })
})

describe('server action náhľadu pre klienta', () => {
  it('prihlásený (aj Len na čítanie) dostane objekt bez nákupných polí; neprihlásený a neznámy modul nie', async () => {
    for (const rola of ['rozpoctar', 'citatel'] as const) {
      ako(rola)
      const o = await nahladModuluPreKlienta('stavba-praca')
      expect(o.ok).toBe(true)
      if (!o.ok) continue
      expect(o.modul.sumy).toEqual({ zaklad: '8893.58', sadzbaDph: '0.23', dph: '2045.53', sDph: '10939.11' })
      expect([...klucePonuky(o.modul)].filter((k) => /nakup|naklad|prirazk|marz|zisk|rezim|cennik|rabat|dodavatel|interna/i.test(k))).toEqual([])
      expect(JSON.stringify(o)).not.toContain('Majer')
    }
    expect(await nahladModuluPreKlienta('neexistuje')).toMatchObject({ ok: false, dovod: 'neexistuje' })
    expect(await nahladModuluPreKlienta('../x')).toMatchObject({ ok: false, dovod: 'neexistuje' })
    ako(null)
    expect(await nahladModuluPreKlienta('stavba-praca')).toMatchObject({ ok: false, dovod: 'pristup' })
  })
})

describe('GET /api/export/xlsx', () => {
  it('neprihlásený 401, Len na čítanie 403, Rozpočtár a Admin dostanú zošit, ktorý sa importuje späť na zlaté súčty', async () => {
    ako(null)
    expect((await xlsxGet(ziadost('/api/export/xlsx'))).status).toBe(401)
    ako('citatel')
    const zakazane = await xlsxGet(ziadost('/api/export/xlsx'))
    expect(zakazane.status).toBe(403)
    expect(await zakazane.json()).toEqual({ chyba: 'Interný export s nákupnými cenami a prirážkami môže stiahnuť iba Admin alebo Rozpočtár.' })
    for (const rola of ['rozpoctar', 'admin'] as const) {
      ako(rola)
      const o = await xlsxGet(ziadost('/api/export/xlsx'))
      expect(o.status).toBe(200)
      expect(o.headers.get('content-type')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      expect(o.headers.get('content-disposition')).toBe(
        `attachment; filename="Rozpocet-VZOR-s-klimatizaciami-v1.xlsx"; filename*=UTF-8''Rozpocet-VZOR-s-klimatizaciami-v1.xlsx`,
      )
      const v = vypocitajZakazku((await importujExcel(new Uint8Array(await o.arrayBuffer()))).rozpocet)
      expect([v.dph.zaklad, v.dph.dph, v.dph.sDph]).toEqual(['66131.21', '15210.18', '81341.39'])
    }
    const modul = await xlsxGet(ziadost('/api/export/xlsx?modul=stavba-praca'))
    expect(modul.headers.get('content-disposition')).toContain('filename="Rozpocet-VZOR-s-klimatizaciami-v1-stavba-praca.xlsx"')
    expect((await xlsxGet(ziadost('/api/export/xlsx?modul=neexistuje'))).status).toBe(404)
    expect((await xlsxGet(ziadost('/api/export/xlsx?modul=%2E%2E'))).status).toBe(400)
  })
})

describe('GET /api/export/pdf', { timeout: 120_000 }, () => {
  it('neprihlásený 401; Len na čítanie dostane PDF celej ponuky aj jedného modulu', async () => {
    ako(null)
    expect((await pdfGet(ziadost('/api/export/pdf'))).status).toBe(401)
    ako('citatel')
    const o = await pdfGet(ziadost('/api/export/pdf'))
    expect(o.status).toBe(200)
    expect(o.headers.get('content-type')).toBe('application/pdf')
    expect(o.headers.get('cache-control')).toBe('private, no-store')
    expect(o.headers.get('content-disposition')).toContain('filename="Ponuka-VZOR-s-klimatizaciami-v1.pdf"')
    expect(Buffer.from(await o.arrayBuffer()).subarray(0, 5).toString()).toBe('%PDF-')
    const m = await pdfGet(ziadost('/api/export/pdf?modul=stavba-praca'))
    expect(m.status).toBe(200)
    expect(m.headers.get('content-disposition')).toContain('filename="Ponuka-VZOR-s-klimatizaciami-v1-stavba-praca.pdf"')
    expect((await pdfGet(ziadost('/api/export/pdf?modul=neexistuje'))).status).toBe(404)
  })
})
