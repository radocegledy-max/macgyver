/**
 * Kolo k25, balík B4 – ceny s DPH v Správe nad testovacou DB (docs/KOLO-K25.md R1):
 * - nastavenie „Cenníkové ceny dodávateľov zadávam: bez DPH / s DPH“ (migrácia 0018, predvolené bez DPH) – uloženie,
 *   AuditLog a História zmien, predvolený režim pre formulár a import (`dphCennika`);
 * - cena položky zadaná s DPH sa uloží bez DPH (÷ (1 + sadzba z Nastavení), 4 desatinné miesta) – nová položka aj nová
 *   cena, nákup aj cenníková cena; audit má zadanú cenu; zmena sadzby staré ceny neprepočíta;
 * - import: voľba „Ceny v súbore sú s DPH“, stĺpec „S DPH“ má prednosť (aj chyba pri nezmysle), export z aplikácie
 *   sa neprepočíta, náhľad ukáže obe ceny pri prvých riadkoch, použitie s inou voľbou ako náhľad = konflikt.
 */
import { and, eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, katalogCena, katalogPolozka, nastavenia } from '@/lib/db/schema'
import { popisPola, hodnotaHistorie } from '@/components/sprava/historia/popisy'
import {
  cenyAPrirazky,
  detailPolozkyCennika,
  dphCennika,
  historiaZmien,
  nahladImportuCennika,
  novaCenaPolozky,
  pouziImportCennika,
  ulozPravidlaCien,
  zalozPolozkuCennika,
} from '@/lib/sprava/akcie'
import { ok, pripravSpravu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let ako: (rola: Rola) => void
const P = 'K25B4'

const verziaNastaveni = async () => (await db().select({ v: nastavenia.verziaRiadku }).from(nastavenia).where(eq(nastavenia.id, 1)))[0]!.v
const auditCeny = (id: string) =>
  db()
    .select({ nova: auditLog.novaHodnota })
    .from(auditLog)
    .where(and(eq(auditLog.entita, 'katalog_polozka'), eq(auditLog.entitaId, id), eq(auditLog.pole, 'cena')))
    .orderBy(auditLog.id)

async function cenaPolozky(id: string) {
  const [c] = await db().select().from(katalogCena).where(eq(katalogCena.katalogPolozkaId, id)).orderBy(katalogCena.vytvorene)
  return c
}

const csv = (hlavicka: string[], riadky: (string | number)[][]) => [hlavicka, ...riadky].map((r) => r.join(';')).join('\r\n')

function formular(data: string, sDph: boolean, nazov = 'cennik.csv'): FormData {
  const f = new FormData()
  f.set('subor', new File([data], nazov))
  if (sDph) f.set('sDph', '1')
  return f
}

async function nastavSadzbu(sadzbaDph: string) {
  ok(await ulozPravidlaCien({ sadzbaDph }, await verziaNastaveni()))
}

beforeAll(async () => {
  ;({ ako } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  ako('admin')
  await db().delete(katalogPolozka).where(like(katalogPolozka.nazov, `${P}%`))
  await zatvorDb()
})

describe('R1 – nastavenie „Cenníkové ceny dodávateľov zadávam“', () => {
  it('predvolené bez DPH; uloženie s DPH je v pravidlách, v AuditLogu aj v Histórii zmien; Rozpočtár ho číta, nemení', async () => {
    expect(ok(await cenyAPrirazky()).pravidla.zadanieCienSDph).toBe(false)
    expect(ok(await dphCennika()).dph).toEqual({ sadzba: '0.23', sDph: false })

    const v = await verziaNastaveni()
    const p = ok(await ulozPravidlaCien({ zadanieCienSDph: true }, v)).pravidla
    expect(p).toMatchObject({ zadanieCienSDph: true, sadzbaDph: '0.23', verziaRiadku: v + 1 })
    expect(ok(await dphCennika()).dph).toEqual({ sadzba: '0.23', sDph: true })

    const [zaznam] = await db()
      .select({ operacia: auditLog.operacia, stara: auditLog.staraHodnota, nova: auditLog.novaHodnota })
      .from(auditLog)
      .where(and(eq(auditLog.entita, 'nastavenia'), eq(auditLog.pole, 'zadanieCienSDph')))
      .orderBy(auditLog.id)
    expect(zaznam).toEqual({ operacia: 'nastavenia.ceny', stara: false, nova: true })
    const h = ok(await historiaZmien({ entita: 'nastavenia', naStranu: 20 })).polozky.find((z) => z.pole === 'zadanieCienSDph')
    expect(h).toBeDefined()
    expect(popisPola(h!.entita, h!.pole!)).toBe('Cenníkové ceny dodávateľov zadávam')
    expect([hodnotaHistorie(h!.entita, h!.pole, h!.stara), hodnotaHistorie(h!.entita, h!.pole, h!.nova)]).toEqual(['bez DPH', 's DPH'])

    // bez zmeny sa nič nezapíše; nezmysel je chyba
    expect(ok(await ulozPravidlaCien({ zadanieCienSDph: true }, p.verziaRiadku)).pravidla.verziaRiadku).toBe(p.verziaRiadku)
    expect(await ulozPravidlaCien({ zadanieCienSDph: 'áno' as unknown as boolean }, p.verziaRiadku)).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('bez DPH alebo s DPH') })

    ako('rozpoctar')
    expect(ok(await dphCennika()).dph.sDph).toBe(true)
    expect(await ulozPravidlaCien({ zadanieCienSDph: false }, p.verziaRiadku)).toMatchObject({ ok: false, dovod: 'pristup' })
    ako('admin')
    expect(ok(await ulozPravidlaCien({ zadanieCienSDph: false }, p.verziaRiadku)).pravidla.zadanieCienSDph).toBe(false)
  })
})

describe('R1 – cena položky zadaná s DPH', () => {
  it('nová položka 4,10 € s DPH → v cenníku 3,3333 €; audit má zadanú cenu a sadzbu', async () => {
    const p = ok(await zalozPolozkuCennika({ nazov: `${P} Baumit Estrich`, modulKod: 'stavba-material', mj: 'vrece', cena: { nakupMj: '4,10', sDph: true } })).polozka
    expect(p.cena).toMatchObject({ nakupMj: '3.3333', cennikovaCena: null })
    expect((await cenaPolozky(p.id))?.nakupMj).toBe('3.3333')
    const [audit] = await auditCeny(p.id)
    expect(audit?.nova).toMatchObject({ nakupMj: '3.3333', sDph: { sadzba: '0.23', nakupMj: '4.1', cennikovaCena: null } })
  })

  it('nová cena: cenníková s rabatom aj nákup; bez „s DPH“ ako doteraz; zmena sadzby staré ceny neprepočíta', async () => {
    const p = ok(await zalozPolozkuCennika({ nazov: `${P} Nivelák`, modulKod: 'stavba-material', mj: 'vrece' })).polozka
    const c = ok(await novaCenaPolozky(p.id, { cennikovaCena: '14,19', rabat: '10', sDph: true, platnostOd: '2026-01-15' })).polozka
    expect(c.cena).toMatchObject({ cennikovaCena: '11.5366', rabat: '0.1' })
    expect(c.nakupMj).toBe('10.38294')
    const bez = ok(await novaCenaPolozky(p.id, { nakupMj: '4,10' })).polozka
    expect(bez.cena?.nakupMj).toBe('4.1')
    expect((await auditCeny(p.id)).at(-1)?.nova).not.toHaveProperty('sDph')

    // sadzba 20 %: nová cena 12 € s DPH = 10 €, staré ceny ostanú, ako boli uložené
    await nastavSadzbu('20')
    try {
      const n = ok(await novaCenaPolozky(p.id, { nakupMj: '12', sDph: true })).polozka
      expect(n.cena?.nakupMj).toBe('10')
      const d = ok(await detailPolozkyCennika(p.id)).polozka
      expect(d.ceny.map((x) => x.cennikovaCena ?? x.nakupMj).sort()).toEqual(['10', '11.5366', '4.1'])
    } finally {
      await nastavSadzbu('23')
    }
  })

  it('sadzba 0 % nechá cenu; „s DPH“ musí byť áno / nie', async () => {
    const p = ok(await zalozPolozkuCennika({ nazov: `${P} Sieťka`, modulKod: 'stavba-material', mj: 'm2' })).polozka
    await nastavSadzbu('0')
    try {
      expect(ok(await novaCenaPolozky(p.id, { nakupMj: '1,07', sDph: true })).polozka.cena?.nakupMj).toBe('1.07')
    } finally {
      await nastavSadzbu('23')
    }
    expect(await novaCenaPolozky(p.id, { nakupMj: '1', sDph: 'áno' as unknown as boolean })).toMatchObject({ ok: false, dovod: 'neplatne' })
  })
})

describe('R1 – import s DPH', () => {
  const subor = csv(
    ['Názov', 'Konfigurátor', 'MJ', 'Cenníková cena', 'Nákup / MJ'],
    [
      [`${P} Import Estrich`, 'Stavba – materiál', 'vrece', '4,10', ''],
      [`${P} Import Nivelák`, 'Stavba – materiál', 'vrece', '14,19', ''],
      [`${P} Import Lepidlo`, 'Stavba – materiál', 'vrece', '', '7,20'],
      [`${P} Import Sieťka`, 'Stavba – materiál', 'm2', '', '1,07'],
    ],
  )

  it('voľba „Ceny v súbore sú s DPH“: náhľad ukáže obe ceny pri prvých 3 riadkoch, použitie uloží ceny bez DPH', async () => {
    const bez = ok(await nahladImportuCennika(formular(subor, false))).nahlad
    expect(bez.dph).toBeUndefined()
    expect(bez.nove.map((r) => r.cena?.cennikovaCena ?? r.cena?.nakupMj)).toEqual(['4.1', '14.19', '7.2', '1.07'])

    const n = ok(await nahladImportuCennika(formular(subor, true))).nahlad
    expect(n.dph).toEqual({
      sadzba: '0.23',
      pocet: 4,
      zExportu: false,
      priklady: [
        { riadok: 2, nazov: `${P} Import Estrich`, sDph: '4.1', bezDph: '3.3333' },
        { riadok: 3, nazov: `${P} Import Nivelák`, sDph: '14.19', bezDph: '11.5366' },
        { riadok: 4, nazov: `${P} Import Lepidlo`, sDph: '7.2', bezDph: '5.8537' },
      ],
    })
    expect(n.nove.map((r) => r.cena?.cennikovaCena ?? r.cena?.nakupMj)).toEqual(['3.3333', '11.5366', '5.8537', '0.8699'])
    expect(n.odtlacok).not.toBe(bez.odtlacok)

    // použitie s inou voľbou, ako mal náhľad = konflikt (cenník by dostal iné ceny)
    expect(await pouziImportCennika(formular(subor, false), n.odtlacok)).toMatchObject({ ok: false, dovod: 'konflikt' })
    expect(ok(await pouziImportCennika(formular(subor, true), n.odtlacok))).toMatchObject({ nove: 4, noveCeny: 4, chybne: 0 })
    const [estrich] = await db().select({ id: katalogPolozka.id }).from(katalogPolozka).where(eq(katalogPolozka.nazov, `${P} Import Estrich`))
    expect((await cenaPolozky(estrich!.id))?.cennikovaCena).toBe('3.3333')
    expect((await auditCeny(estrich!.id))[0]?.nova).toMatchObject({ cennikovaCena: '3.3333', sDph: { sadzba: '0.23', cennikovaCena: '4.1', nakupMj: null } })
    // ten istý súbor s DPH znova = bez zmeny (porovná sa cena bez DPH)
    expect(ok(await nahladImportuCennika(formular(subor, true))).nahlad.bezZmeny).toHaveLength(4)
  })

  it('stĺpec „S DPH“ má prednosť pred voľbou, prázdna bunka = voľba; nezmysel je chybný riadok', async () => {
    const s = csv(
      ['Názov', 'Konfigurátor', 'MJ', 'Nákup / MJ', 'S DPH'],
      [
        [`${P} Stĺpec áno`, 'Stavba – materiál', 'ks', '12,30', 'áno'],
        [`${P} Stĺpec nie`, 'Stavba – materiál', 'ks', '12,30', 'nie'],
        [`${P} Stĺpec prázdny`, 'Stavba – materiál', 'ks', '12,30', ''],
        [`${P} Stĺpec bez dph`, 'Stavba – materiál', 'ks', '12,30', 'bez DPH'],
        [`${P} Stĺpec nezmysel`, 'Stavba – materiál', 'ks', '12,30', '23 %'],
      ],
    )
    const vypnuta = ok(await nahladImportuCennika(formular(s, false))).nahlad
    expect(vypnuta.stlpce.rozpoznane).toContain('S DPH')
    expect(vypnuta.nove.map((r) => [r.nazov.slice(P.length + 1), r.cena?.nakupMj])).toEqual([
      ['Stĺpec áno', '10'],
      ['Stĺpec nie', '12.3'],
      ['Stĺpec prázdny', '12.3'],
      ['Stĺpec bez dph', '12.3'],
    ])
    expect(vypnuta.dph).toMatchObject({ pocet: 1, zExportu: false })
    expect(vypnuta.chybne).toEqual([{ riadok: 6, nazov: `${P} Stĺpec nezmysel`, dovod: 'S DPH „23 %“ – napíšte áno alebo nie (či sú ceny v riadku s DPH).' }])

    const zapnuta = ok(await nahladImportuCennika(formular(s, true))).nahlad
    expect(zapnuta.nove.map((r) => r.cena?.nakupMj)).toEqual(['10', '12.3', '10', '12.3'])
    expect(zapnuta.dph?.pocet).toBe(2)
  })

  it('export z aplikácie (stĺpec „Predaj / MJ“) sa pri voľbe s DPH neprepočíta – náhľad to povie', async () => {
    const s = csv(['Názov', 'Konfigurátor', 'MJ', 'Nákup / MJ', 'Predaj / MJ'], [[`${P} Z exportu`, 'Stavba – materiál', 'ks', '12,30', '13,53']])
    const n = ok(await nahladImportuCennika(formular(s, true))).nahlad
    expect(n.nove[0]?.cena?.nakupMj).toBe('12.3')
    expect(n.dph).toEqual({ sadzba: '0.23', pocet: 0, priklady: [], zExportu: true })
    // so stĺpcom „S DPH“ rozhoduje stĺpec aj v exporte
    const so = csv(['Názov', 'Konfigurátor', 'MJ', 'Nákup / MJ', 'Predaj / MJ', 'S DPH'], [[`${P} Z exportu`, 'Stavba – materiál', 'ks', '12,30', '13,53', 'áno']])
    expect(ok(await nahladImportuCennika(formular(so, true))).nahlad.nove[0]?.cena?.nakupMj).toBe('10')
  })
})
