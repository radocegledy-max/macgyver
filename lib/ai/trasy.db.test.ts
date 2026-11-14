/**
 * Route handlery AI (app/api/ai/**) nad testovacou DB: prihlásenie a právo sa overia **pred** streamom –
 * neprihlásený 401, rola Len na čítanie 403, odoslaná (uzamknutá) verzia 409, vždy JSON so slovenskou hláškou
 * (nie HTTP 200 s chybou v streame). Rozpočtár dostane stream NDJSON. API je vypnuté (bez transportu).
 */
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { POST as generujPost } from '@/app/api/ai/generuj/route'
import { POST as importPost } from '@/app/api/ai/import/route'
import { POST as navrhyCienPost } from '@/app/api/ai/navrhy-cien/route'
import { POST as prikazPost } from '@/app/api/ai/prikaz/route'
import { POST as sprievodcaPost } from '@/app/api/ai/sprievodca/route'
import { prihlas, zalozTestovacieho, type TestovaciPouzivatel } from '@/lib/auth/testy/pomocky'
import { COOKIE_AKTIVNEJ, hodnotaVolby } from '@/lib/data/jadro/aktivna'
import { SUBOR_VZORU, seedVzorovejZakazky } from '@/lib/data/jadro/seed'
import { zalozZakazkuZoVzoruDb } from '@/lib/data/jadro/zakazky'
import { cookiesAplikacie, prihlasenyAko } from '@/lib/data/testy/poziadavka'
import { db, zatvorDb } from '@/lib/db/klient'
import { nastavenia, verziaRozpoctu } from '@/lib/db/schema'
import { vycistiDatabazu } from '@/lib/db/testy/pomocky'
import { citajSubor } from '@/lib/testy/data'

import { HLASKY } from './hlasky'
import { MAX_PDF_BAJTOV } from './konfiguracia'
import { nastavTransport } from './klient'
import { citajStreamAi } from './stream-klient'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

const pouzivatelia = {} as Record<'rozpoctar' | 'citatel', TestovaciPouzivatel & { cookie: string }>
const ako = (rola: keyof typeof pouzivatelia | null) => prihlasenyAko(rola ? pouzivatelia[rola].cookie : null)

const json = (cesta: string, telo: unknown) =>
  new Request(`http://127.0.0.1/api/ai/${cesta}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(telo) })
const formular = (cesta: string, polia: Record<string, string | Blob>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(polia)) f.set(k, v)
  return new Request(`http://127.0.0.1/api/ai/${cesta}`, { method: 'POST', body: f })
}
const PDF = () => new Blob([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a])], { type: 'application/pdf' })

/** Všetky trasy AI, ktoré vytvárajú návrhy alebo stoja peniaze (vyžadujú právo upravovať). */
const TRASY: [string, () => Promise<Response>][] = [
  ['prikaz', () => prikazPost(json('prikaz', { modul: 'stavba-praca', text: 'zaokrúhli predaj na 9 000 €' }))],
  ['navrhy-cien', () => navrhyCienPost(json('navrhy-cien', { modul: 'stavba-praca', sAi: false }))],
  ['generuj', () => generujPost(json('generuj', { typ: 'text_ponuky' }))],
  ['import', () => importPost(formular('import', { pdf: new File([PDF()], 'ponuka.pdf'), modul: 'stavba-praca' }))],
  ['sprievodca', () => sprievodcaPost(formular('sprievodca', { plocha: '68', rozsah: 'kompletná rekonštrukcia' }))],
]

beforeAll(async () => {
  await vycistiDatabazu()
  await db().execute(sql`insert into nastavenia (id) values (1) on conflict (id) do nothing`)
  await db().update(nastavenia).set({ aiZapnute: true }).where(eq(nastavenia.id, 1))
  for (const rola of ['rozpoctar', 'citatel'] as const) {
    const u = await zalozTestovacieho(rola)
    pouzivatelia[rola] = { ...u, cookie: (await prihlas(u.email, u.heslo)).cookie }
  }
  await seedVzorovejZakazky(db(), citajSubor(SUBOR_VZORU))
  const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Trasy AI' }, pouzivatelia.rozpoctar.id))
  cookiesAplikacie().set(COOKIE_AKTIVNEJ, hodnotaVolby({ zakazkaId: z.zakazkaId, verziaId: null }))
})

beforeEach(() => {
  nastavTransport(undefined)
  ako('rozpoctar')
})

afterAll(async () => {
  await zatvorDb()
})

describe('AI trasy: oprávnenie pred streamom', () => {
  it.each(TRASY)('%s: rola Len na čítanie → 403 JSON so slovenskou hláškou, bez streamu', async (_nazov, poziadavka) => {
    ako('citatel')
    const r = await poziadavka()
    expect(r.status).toBe(403)
    expect(r.headers.get('content-type')).toMatch(/^application\/json/)
    expect(await r.json()).toEqual({ stav: 'chyba', sprava: HLASKY.pristup })
  })

  it.each(TRASY)('%s: neprihlásený → 401', async (_nazov, poziadavka) => {
    ako(null)
    const r = await poziadavka()
    expect(r.status).toBe(401)
    expect(await r.json()).toEqual({ stav: 'chyba', sprava: HLASKY.neprihlaseny })
  })

  it('klient: 403 pred streamom → jedna pokojná udalosť chyba s http', async () => {
    ako('citatel')
    const udalosti = []
    for await (const u of citajStreamAi(await prikazPost(json('prikaz', { modul: 'stavba-praca', text: 'x' })))) udalosti.push(u)
    expect(udalosti).toEqual([{ typ: 'chyba', sprava: HLASKY.pristup, http: 403 }])
  })

  it('rozpočtár: stream NDJSON s výsledkom (bez AI deterministicky)', async () => {
    const r = await prikazPost(json('prikaz', { modul: 'stavba-praca', text: 'zaokrúhli predaj na 9 000 €' }))
    expect(r.status).toBe(200)
    expect(r.headers.get('content-type')).toBe('application/x-ndjson; charset=utf-8')
    const udalosti = []
    for await (const u of citajStreamAi<{ stav: string }>(r)) udalosti.push(u)
    expect(udalosti.at(-1)).toMatchObject({ typ: 'vysledok', vysledok: { stav: 'navrh' } })
    const s = await sprievodcaPost(formular('sprievodca', { plocha: '68', rozsah: 'kompletná rekonštrukcia' }))
    expect(s.status).toBe(200)
  })

  it('odoslaná (uzamknutá) verzia → 409 pred streamom', async () => {
    const z = await db().transaction((tx) => zalozZakazkuZoVzoruDb(tx, { nazov: 'Trasy AI – odoslaná' }, pouzivatelia.rozpoctar.id))
    await db().update(verziaRozpoctu).set({ stav: 'odoslana', uzamknutaKedy: new Date() }).where(eq(verziaRozpoctu.id, z.verziaId))
    const povodna = cookiesAplikacie().get(COOKIE_AKTIVNEJ)!
    cookiesAplikacie().set(COOKIE_AKTIVNEJ, hodnotaVolby({ zakazkaId: z.zakazkaId, verziaId: null }))
    try {
      const r = await prikazPost(json('prikaz', { modul: 'stavba-praca', text: 'x' }))
      expect(r.status).toBe(409)
      expect(await r.json()).toEqual({ stav: 'chyba', sprava: HLASKY.zamknute })
    } finally {
      cookiesAplikacie().set(COOKIE_AKTIVNEJ, povodna)
    }
  })
})

describe('AI trasy: limit tela (PDF najviac 10 MB) pred čítaním súboru', () => {
  /** PDF s hlavičkou %PDF a výplňou do danej veľkosti. */
  const pdfVelkosti = (bajtov: number) => {
    const b = new Uint8Array(bajtov).fill(0x20)
    b.set([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a])
    return new File([b], 'ponuka.pdf', { type: 'application/pdf' })
  }
  /** požiadavka s hlavičkou Content-Length (ako od prehliadača), bez čítania tela */
  const sDlzkou = (cesta: string, dlzka: number) =>
    new Request(`http://127.0.0.1/api/ai/${cesta}`, { method: 'POST', headers: { 'content-length': String(dlzka), 'content-type': 'multipart/form-data; boundary=x' }, body: 'x' })

  it('import: priveľké telo podľa Content-Length → 413 so slovenskou hláškou (súbor sa nečíta)', async () => {
    const r = await importPost(sDlzkou('import', MAX_PDF_BAJTOV + 64 * 1024 + 1))
    expect(r.status).toBe(413)
    expect(await r.json()).toEqual({ stav: 'chyba', sprava: HLASKY.pdfVelke })
  })

  it('import: súbor o 1 bajt väčší než 10 MB → 413; presne 10 MB prejde ďalej (stream)', async () => {
    const velky = await importPost(formular('import', { pdf: pdfVelkosti(MAX_PDF_BAJTOV + 1), modul: 'stavba-praca' }))
    expect(velky.status).toBe(413)
    expect(await velky.json()).toEqual({ stav: 'chyba', sprava: HLASKY.pdfVelke })
    const akurat = await importPost(formular('import', { pdf: pdfVelkosti(MAX_PDF_BAJTOV), modul: 'stavba-praca' }))
    expect(akurat.status).toBe(200)
    expect(akurat.headers.get('content-type')).toMatch(/^application\/x-ndjson/)
    await akurat.body?.cancel()
  })

  it('sprievodca: priveľké telo aj priveľký výkres → 413', async () => {
    const r = await sprievodcaPost(sDlzkou('sprievodca', MAX_PDF_BAJTOV + 64 * 1024 + 1))
    expect(r.status).toBe(413)
    const s = await sprievodcaPost(formular('sprievodca', { plocha: '68', rozsah: 'kompletná rekonštrukcia', pdf: pdfVelkosti(MAX_PDF_BAJTOV + 1) }))
    expect(s.status).toBe(413)
    expect(await s.json()).toEqual({ stav: 'chyba', sprava: HLASKY.pdfVelke })
  })
})

