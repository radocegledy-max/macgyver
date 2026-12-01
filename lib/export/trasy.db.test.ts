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
import { firma } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { importujExcel } from '@/lib/import'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { existujeFirma, nacitajPodkladyPonuky } from '@/lib/klient/server'
import { citajSubor } from '@/lib/testy/data'
import { novyRozpocet } from '@/lib/testy/tvorba'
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
  it('bez údajov firmy zástupné texty; s údajmi firmy zákazky firma a logo', async () => {
    const prazdne = await nacitajPodkladyPonuky()
    expect(prazdne?.hlavicka.firma).toEqual({ nazov: '[NÁZOV FIRMY]', adresa: '[ADRESA FIRMY]', ico: '[IČO]', dic: '[DIČ]', icDph: '[IČ DPH]', logo: null })
    // číslo ponuky rozpracovanej verzie je odvodené: číslo zákazky / verzia
    expect(prazdne?.hlavicka).toMatchObject({ klient: '[KLIENT]', adresa: '[ADRESA]', cisloPonuky: expect.stringMatching(/^\d{4}-\d{3,}\/1$/), zakazka: 'VZOR – s klimatizáciami', verzia: 1 })
    const udaje = {
      nazov: 'Testovacia firma s. r. o.',
      ico: '12345678',
      dic: '2020123456',
      icDph: 'SK2020123456',
      adresa: 'Hlavná 1, 811 01 Bratislava',
      logo: LOGO,
      logoTyp: 'image/png',
    }
    // predvolená firma (všetky zákazky ju majú po migrácii 0014)
    await db().update(firma).set(udaje).where(eq(firma.predvolena, true))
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
      expect(vypocitajZakazku(p?.rozpocet ?? novyRozpocet({ sadzbaDph: '0' })).dph.zaklad).toBe('66131.21')
    } finally {
      await db().update(firma).set({ nazov: '', ico: '', dic: '', icDph: '', adresa: '', logo: null, logoTyp: null }).where(eq(firma.predvolena, true))
    }
  })

  it('ukážka ponuky firmy (Správa): aktívna zákazka s údajmi a textami inej firmy ako rozpracovaná; bez voľby firma zákazky', async () => {
    const [ina] = await db()
      .insert(firma)
      .values({ nazov: 'Ukážková firma a. s.', ico: '87654321', ponukaUvod: 'Úvod ukážkovej', ponukaPlatnostDni: 45, poradie: 9, predponaCisla: 'UF' })
      .returning({ id: firma.id })
    try {
      const u = await nacitajPodkladyPonuky({ firmaId: ina!.id })
      expect(u?.hlavicka.firma).toMatchObject({ nazov: 'Ukážková firma a. s.', ico: '87654321', adresa: '[ADRESA FIRMY]' })
      expect(u?.hlavicka.platnostDni).toBe(45)
      expect(u?.texty?.uvod).toBe('Úvod ukážkovej')
      expect(u).toMatchObject({ zoSnimky: false, subor: { cisloPonuky: null } })
      expect((await nacitajPodkladyPonuky())?.hlavicka.firma.nazov).toBe('[NÁZOV FIRMY]')
      expect(await existujeFirma(ina!.id)).toBe(true)
      expect(await existujeFirma(crypto.randomUUID())).toBe(false)
    } finally {
      await db().delete(firma).where(eq(firma.id, ina!.id))
    }
  })
})


describe('GET /api/export/xlsx', () => {
  it('neprihlásený 401, Len na čítanie 403, Rozpočtár a Admin dostanú zošit, ktorý sa importuje späť na zlaté súčty', async () => {
    ako(null)
    expect((await xlsxGet(ziadost('/api/export/xlsx'))).status).toBe(401)
    ako('citatel')
    const zakazane = await xlsxGet(ziadost('/api/export/xlsx'))
    expect(zakazane.status).toBe(403)
    expect(await zakazane.json()).toEqual({ chyba: 'Interný export s nákupnými cenami a prirážkami môže stiahnuť iba správca alebo rozpočtár.' })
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

  it('?firma=<id> (ukážka v Správe): iba Admin, neznáma firma 404, s verziou 400', async () => {
    const [f] = await db().select({ id: firma.id }).from(firma).where(eq(firma.predvolena, true))
    for (const rola of ['citatel', 'rozpoctar'] as const) {
      ako(rola)
      expect((await pdfGet(ziadost(`/api/export/pdf?firma=${f!.id}`))).status).toBe(403)
    }
    ako('admin')
    const o = await pdfGet(ziadost(`/api/export/pdf?firma=${f!.id.toUpperCase()}`))
    expect(o.status).toBe(200)
    expect(Buffer.from(await o.arrayBuffer()).subarray(0, 5).toString()).toBe('%PDF-')
    expect((await pdfGet(ziadost(`/api/export/pdf?firma=${crypto.randomUUID()}`))).status).toBe(404)
    expect((await pdfGet(ziadost('/api/export/pdf?firma=zle'))).status).toBe(404)
    expect((await pdfGet(ziadost(`/api/export/pdf?firma=${f!.id}&verzia=${crypto.randomUUID()}`))).status).toBe(400)
  })
})
