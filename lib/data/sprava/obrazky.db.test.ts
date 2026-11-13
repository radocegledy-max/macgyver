/**
 * Obrázky položiek cenníka nad testovacou databázou: nahratie (Admin) so serverovou kontrolou typu podľa obsahu
 * (aj podvrhnutý HTML / SVG s príponou .png), veľkosti a rozmerov, sklad podľa obsahu (SHA-256, rovnaký obrázok raz),
 * AuditLog bez dát, súbežná úprava, odstránenie, kópia položky zdieľa obrázok, obrázok v zozname, detaile, cenníku
 * modulu a hľadaní, import cenníka obrázok nezmaže, upratovanie maže iba nepoužité, trasa výdaja (prihlásenie, rola,
 * hlavičky, 404, 304) a nemenný riadok.
 */
import { createHash } from 'node:crypto'
import ExcelJS from 'exceljs'
import { and, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/cennik/obrazok/[id]/route'
import { HLASKY_OBRAZKA, MAX_OBRAZOK_B } from '@/lib/cennik/obrazok'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, katalogPolozka, obrazokCennika } from '@/lib/db/schema'
import { upracDatabazu } from '@/lib/db/upratovanie'
import {
  cennikModulu,
  detailPolozkyCennika,
  duplikujPolozkuCennika,
  exportCennika,
  hladajVCenniku,
  nahladImportuCennika,
  nahrajObrazokPolozky,
  odstranObrazokPolozky,
  pouziImportCennika,
  upravPolozkuCennika,
  zmazPolozkuCennika,
  zoznamCennika,
} from '@/lib/sprava/akcie'
import { hlavickaJpeg, png } from '@/lib/testy/obrazky'
import { prihlasenyAko } from '../testy/poziadavka'
import { STLPCE_CENNIKA } from './import'
import { idObrazka } from './obrazky'
import { ok, pripravSpravu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let ako: (rola: Rola) => void

const PRISTUP = { ok: false, dovod: 'pristup', sprava: expect.any(String) }
const MODRY = png(6, 4)
const ZELENY = png(4, 6, () => [44, 203, 151, 255])

async function polozka(nazov: string): Promise<{ id: string; verzia: number }> {
  const [k] = await db().select({ id: katalogPolozka.id, verzia: katalogPolozka.verziaRiadku }).from(katalogPolozka).where(eq(katalogPolozka.nazov, nazov))
  if (!k) throw new Error(nazov)
  return k
}

function formular(id: string, data: Uint8Array, moznosti: { verzia?: number; nazov?: string; typ?: string } = {}): FormData {
  const f = new FormData()
  f.set('id', id)
  if (moznosti.verzia !== undefined) f.set('verzia', String(moznosti.verzia))
  // prípona aj typ z prehliadača sú zámerne zavádzajúce – server ich nečíta
  f.set('obrazok', new File([Buffer.from(data)], moznosti.nazov ?? 'obrazok.png', { type: moznosti.typ ?? 'image/png' }))
  return f
}

const ziadost = (id: string, hlavicky: Record<string, string> = {}) => new Request(`http://127.0.0.1/api/cennik/obrazok/${id}`, { headers: hlavicky })
const ctx = (id: string) => ({ params: Promise.resolve({ id }) })

beforeAll(async () => {
  ;({ ako } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('nahratie a odstránenie (Admin)', () => {
  it('PNG sa uloží podľa obsahu; detail, zoznam, cenník modulu a hľadanie majú obrázok; audit bez dát', async () => {
    const { id, verzia } = await polozka('ZÁRUBŇA OBLÔŽKOVÁ')
    const v = ok(await nahrajObrazokPolozky(formular(id, MODRY, { verzia })))
    const ocakavany = { id: createHash('sha256').update(MODRY).digest('hex'), typ: 'image/png', sirka: 6, vyska: 4, velkost: MODRY.byteLength }
    expect(v.polozka.obrazok).toEqual(ocakavany)
    expect(v.polozka.verziaRiadku).toBe(verzia + 1)
    expect(idObrazka(MODRY)).toBe(ocakavany.id)

    const [ulozeny] = await db().select().from(obrazokCennika).where(eq(obrazokCennika.id, ocakavany.id))
    expect(Buffer.from(ulozeny!.data).equals(MODRY)).toBe(true)

    const zoznam = ok(await zoznamCennika({ modul: 'dvere', hladat: 'zárubňa obložková' }))
    expect(zoznam.polozky[0]?.obrazok).toEqual(ocakavany)
    const modul = ok(await cennikModulu('dvere'))
    const vModule = modul.sekcie.flatMap((s) => s.polozky).find((p) => p.id === id)
    expect(vModule?.obrazok).toEqual({ id: ocakavany.id, sirka: 6, vyska: 4 })
    expect(modul.sekcie.flatMap((s) => s.polozky).filter((p) => p.id !== id).every((p) => p.obrazok === null)).toBe(true)
    expect(ok(await hladajVCenniku('zárubňa obložková')).polozky.find((p) => p.id === id)?.obrazok).toEqual({ id: ocakavany.id, sirka: 6, vyska: 4 })

    const audit = await db().select().from(auditLog).where(and(eq(auditLog.entitaId, id), eq(auditLog.operacia, 'cennik.obrazok')))
    expect(audit).toHaveLength(1)
    expect(audit[0]).toMatchObject({ entita: 'katalog_polozka', pole: 'obrazok', staraHodnota: null, novaHodnota: ocakavany, zdroj: 'rucne' })
    expect(JSON.stringify(audit[0])).not.toContain(MODRY.toString('base64'))
  })

  it('výmena a odstránenie; rovnaký obrázok druhej položke = ten istý riadok; súbežná zmena = konflikt', async () => {
    const zarubna = await polozka('ZÁRUBŇA OBLÔŽKOVÁ')
    const v = ok(await nahrajObrazokPolozky(formular(zarubna.id, ZELENY, { verzia: zarubna.verzia, nazov: 'fotka.JPG', typ: 'image/jpeg' })))
    expect(v.polozka.obrazok).toMatchObject({ id: idObrazka(ZELENY), typ: 'image/png', sirka: 4, vyska: 6 })
    // rovnaký súbor znova nič nezmení (ani verziu, ani audit)
    const znova = ok(await nahrajObrazokPolozky(formular(zarubna.id, ZELENY, { verzia: v.polozka.verziaRiadku })))
    expect(znova.polozka.verziaRiadku).toBe(v.polozka.verziaRiadku)

    const klucka = await polozka('Bezpečnostná kľučka')
    ok(await nahrajObrazokPolozky(formular(klucka.id, ZELENY, { verzia: klucka.verzia })))
    expect((await db().select({ n: sql<number>`count(*)::int` }).from(obrazokCennika).where(eq(obrazokCennika.id, idObrazka(ZELENY))))[0]!.n).toBe(1)

    // súbežne: niekto medzitým zmenil údaje položky
    ok(await upravPolozkuCennika(klucka.id, { popis: 'Iný popis' }))
    const konflikt = await nahrajObrazokPolozky(formular(klucka.id, MODRY, { verzia: klucka.verzia + 1 }))
    expect(konflikt).toMatchObject({ ok: false, dovod: 'konflikt', konflikt: 'subezna' })
    expect((await polozka('Bezpečnostná kľučka')).verzia).toBe(klucka.verzia + 2)

    const bez = ok(await odstranObrazokPolozky(klucka.id))
    expect(bez.polozka.obrazok).toBeNull()
    const [a] = await db().select().from(auditLog).where(and(eq(auditLog.entitaId, klucka.id), eq(auditLog.operacia, 'cennik.obrazok'), sql`${auditLog.novaHodnota} is null`))
    expect(a?.staraHodnota).toMatchObject({ id: idObrazka(ZELENY), typ: 'image/png' })
    // odstránenie obrázka, ktorý položka nemá, nič nezapíše
    expect(ok(await odstranObrazokPolozky(klucka.id)).polozka.verziaRiadku).toBe(bez.polozka.verziaRiadku)
  })

  it('server odmietne podvrhnutý HTML a SVG s príponou .png, prázdny, nad 1 MB, nad 4 000 px; neznámu položku a zlú verziu', async () => {
    const { id, verzia } = await polozka('Doprava')
    const html = new TextEncoder().encode('<!doctype html><html><body><script>alert(document.cookie)</script></body></html>')
    expect(await nahrajObrazokPolozky(formular(id, html, { verzia }))).toEqual({ ok: false, dovod: 'neplatne', sprava: HLASKY_OBRAZKA.typ, pole: 'obrazok' })
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="10" height="10"/></svg>')
    expect(await nahrajObrazokPolozky(formular(id, svg, { verzia, typ: 'image/svg+xml' }))).toMatchObject({ ok: false, sprava: HLASKY_OBRAZKA.svg })
    expect(await nahrajObrazokPolozky(formular(id, new Uint8Array(), { verzia }))).toMatchObject({ ok: false, sprava: HLASKY_OBRAZKA.prazdny })
    const velky = new Uint8Array(MAX_OBRAZOK_B + 1)
    velky.set(hlavickaJpeg(800, 600))
    expect(await nahrajObrazokPolozky(formular(id, velky, { verzia }))).toMatchObject({ ok: false, sprava: HLASKY_OBRAZKA.velky })
    expect(await nahrajObrazokPolozky(formular(id, hlavickaJpeg(4001, 100), { verzia }))).toMatchObject({ ok: false, sprava: HLASKY_OBRAZKA.rozmer })
    expect(await nahrajObrazokPolozky(formular(crypto.randomUUID(), MODRY))).toMatchObject({ ok: false, dovod: 'neexistuje' })
    expect(await nahrajObrazokPolozky(formular('nie-je-id', MODRY))).toMatchObject({ ok: false, dovod: 'neexistuje' })
    expect(await nahrajObrazokPolozky(formular(id, MODRY, { verzia: -1 }))).toMatchObject({ ok: false, dovod: 'neplatne' })
    const bezSuboru = new FormData()
    bezSuboru.set('id', id)
    bezSuboru.set('obrazok', 'text')
    expect(await nahrajObrazokPolozky(bezSuboru)).toMatchObject({ ok: false, sprava: HLASKY_OBRAZKA.prazdny })
    expect((await polozka('Doprava')).verzia).toBe(verzia)
    expect(await db().select().from(auditLog).where(and(eq(auditLog.entitaId, id), eq(auditLog.operacia, 'cennik.obrazok')))).toEqual([])
  })

  it('Rozpočtár obrázok v detaile vidí, ale nenahrá ani neodstráni; Čitateľ nedostane nič', async () => {
    const { id, verzia } = await polozka('ZÁRUBŇA OBLÔŽKOVÁ')
    ako('rozpoctar')
    expect(ok(await detailPolozkyCennika(id)).polozka.obrazok).toMatchObject({ id: idObrazka(ZELENY) })
    expect(await nahrajObrazokPolozky(formular(id, MODRY, { verzia }))).toEqual(PRISTUP)
    expect(await odstranObrazokPolozky(id, verzia)).toEqual(PRISTUP)
    ako('citatel')
    expect(await nahrajObrazokPolozky(formular(id, MODRY, { verzia }))).toEqual(PRISTUP)
    expect(await detailPolozkyCennika(id)).toEqual(PRISTUP)
    ako('admin')
    expect(ok(await detailPolozkyCennika(id)).polozka.obrazok).toMatchObject({ id: idObrazka(ZELENY) })
  })
})

describe('kópia, import a upratovanie', () => {
  it('kópia položky zdieľa obrázok (to isté id, žiadny nový riadok)', async () => {
    const { id } = await polozka('ZÁRUBŇA OBLÔŽKOVÁ')
    const pocet = async () => (await db().select({ n: sql<number>`count(*)::int` }).from(obrazokCennika))[0]!.n
    const pred = await pocet()
    const kopia = ok(await duplikujPolozkuCennika(id)).polozka
    expect(kopia.nazov).toBe('ZÁRUBŇA OBLÔŽKOVÁ (kópia)')
    expect(kopia.obrazok).toMatchObject({ id: idObrazka(ZELENY) })
    expect(await pocet()).toBe(pred)
    const audit = await db().select().from(auditLog).where(and(eq(auditLog.entitaId, kopia.id), eq(auditLog.pole, 'obrazok')))
    expect(audit).toMatchObject([{ operacia: 'cennik.duplikuj', staraHodnota: null, novaHodnota: { id: idObrazka(ZELENY) } }])
    ok(await zmazPolozkuCennika(kopia.id))
  })

  it('import existujúcej položky (zmenený údaj) obrázok nezmaže; export stĺpec obrázka nemá', async () => {
    const { id } = await polozka('ZÁRUBŇA OBLÔŽKOVÁ')
    const e = ok(await exportCennika('xlsx', { modul: 'dvere' }))
    const zosit = new ExcelJS.Workbook()
    await zosit.xlsx.load(Buffer.from(e.subor.base64, 'base64') as unknown as ArrayBuffer)
    const h = zosit.worksheets[0]!
    const hlavicka = (h.getRow(1).values as unknown[]).filter((x) => typeof x === 'string') as string[]
    expect(hlavicka.some((x) => /obr[aá]zok/i.test(x))).toBe(false)
    const stlpec = (nazov: string) => STLPCE_CENNIKA.findIndex((s) => s.hlavicka === nazov) + 1
    h.eachRow((r) => {
      if (r.getCell(stlpec('Názov')).value === 'ZÁRUBŇA OBLÔŽKOVÁ') r.getCell(stlpec('Výrobca')).value = 'Sapeli import'
    })
    const subor = new Uint8Array(await zosit.xlsx.writeBuffer())
    const f = () => {
      const x = new FormData()
      x.set('subor', new File([Buffer.from(subor)], 'cennik-dvere.xlsx'))
      return x
    }
    const n = ok(await nahladImportuCennika(f())).nahlad
    expect(n.zmenene.map((r) => r.nazov)).toEqual(['ZÁRUBŇA OBLÔŽKOVÁ'])
    ok(await pouziImportCennika(f(), n.odtlacok))
    const d = ok(await detailPolozkyCennika(id)).polozka
    expect(d.udaje.vyrobca).toBe('Sapeli import')
    expect(d.obrazok).toMatchObject({ id: idObrazka(ZELENY) })
  })

  it('upratovanie zmaže obrázok, ktorý nemá žiadna položka (aj po zmazaní položky); použitý zmazať nejde', async () => {
    const { id } = await polozka('ZÁRUBŇA OBLÔŽKOVÁ')
    // nepoužitý: modrý (po výmene ho nemá nikto) – a obrázok zmazanej položky
    const nova = ok(await duplikujPolozkuCennika((await polozka('Doprava')).id)).polozka
    const fialovy = png(2, 2, () => [155, 107, 255, 128])
    ok(await nahrajObrazokPolozky(formular(nova.id, fialovy)))
    ok(await zmazPolozkuCennika(nova.id))
    const ids = async () => (await db().select({ id: obrazokCennika.id }).from(obrazokCennika)).map((r) => r.id).sort()
    expect(await ids()).toEqual([idObrazka(MODRY), idObrazka(ZELENY), idObrazka(fialovy)].sort())

    expect(await upracDatabazu(db())).toMatchObject({ obrazky: 2 })
    expect(await ids()).toEqual([idObrazka(ZELENY)])
    expect(await upracDatabazu(db())).toMatchObject({ obrazky: 0 })
    // použitý obrázok: cudzí kľúč restrict
    await expect(db().delete(obrazokCennika).where(eq(obrazokCennika.id, idObrazka(ZELENY)))).rejects.toThrow()
    expect(ok(await detailPolozkyCennika(id)).polozka.obrazok).toMatchObject({ id: idObrazka(ZELENY) })
  })

  it('riadok obrázka sa nedá meniť (obsah pod id je navždy ten istý)', async () => {
    await expect(db().update(obrazokCennika).set({ typ: 'image/jpeg' }).where(eq(obrazokCennika.id, idObrazka(ZELENY)))).rejects.toThrow()
    await expect(
      db().insert(obrazokCennika).values({ id: 'x'.repeat(64), typ: 'image/png', data: MODRY, sirka: 1, vyska: 1, velkost: MODRY.byteLength }),
    ).rejects.toThrow()
    await expect(
      db().insert(obrazokCennika).values({ id: idObrazka(MODRY), typ: 'image/svg+xml', data: MODRY, sirka: 1, vyska: 1, velkost: MODRY.byteLength }),
    ).rejects.toThrow()
    await expect(db().insert(obrazokCennika).values({ id: idObrazka(MODRY), typ: 'image/png', data: MODRY, sirka: 1, vyska: 1, velkost: 1 })).rejects.toThrow()
  })
})

describe('trasa GET /api/cennik/obrazok/[id]', () => {
  it('Admin a Rozpočtár dostanú obrázok s typom, nosniff, inline a dlhou vyrovnávacou pamäťou; 304 s ETag', async () => {
    const id = idObrazka(ZELENY)
    for (const rola of ['admin', 'rozpoctar'] as const) {
      ako(rola)
      const r = await GET(ziadost(id), ctx(id))
      expect(r.status).toBe(200)
      expect(Object.fromEntries(r.headers)).toMatchObject({
        'content-type': 'image/png',
        'content-length': String(ZELENY.byteLength),
        'content-disposition': 'inline',
        'x-content-type-options': 'nosniff',
        'cache-control': 'private, max-age=31536000, immutable',
        etag: `"${id}"`,
        'content-security-policy': "default-src 'none'; sandbox",
      })
      expect(Buffer.from(await r.arrayBuffer()).equals(ZELENY)).toBe(true)
    }
    const r304 = await GET(ziadost(id, { 'if-none-match': `"${id}"` }), ctx(id))
    expect(r304.status).toBe(304)
    expect(await r304.text()).toBe('')
  })

  it('neprihlásený 401, Čitateľ 403, neznáme a neplatné id 404', async () => {
    const id = idObrazka(ZELENY)
    prihlasenyAko(null)
    const r401 = await GET(ziadost(id), ctx(id))
    expect(r401.status).toBe(401)
    expect(r401.headers.get('content-type')).toContain('application/json')
    ako('citatel')
    expect((await GET(ziadost(id), ctx(id))).status).toBe(403)
    ako('rozpoctar')
    expect((await GET(ziadost(idObrazka(MODRY)), ctx(idObrazka(MODRY)))).status).toBe(404)
    for (const zle of ['abc', id.toUpperCase(), `${id}.png`, '../../etc/passwd']) {
      expect((await GET(ziadost(encodeURIComponent(zle)), ctx(zle))).status).toBe(404)
    }
  })
})
