/**
 * Import a export cenníka nad testovacou databázou: export XLSX / CSV, úprava súboru, náhľad (nové / zmenené
 * s rozdielom / bez zmeny / chybné s dôvodom / noví dodávatelia), použitie v jednej transakcii (noví dodávatelia, ceny
 * so zdrojom import, AuditLog),
 * odtlačok náhľadu, CSV v UTF-8 aj Windows-1250, oprávnenia.
 */
import ExcelJS from 'exceljs'
import { and, eq, inArray, like } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, zatvorDb } from '@/lib/db/klient'
import { auditLog, dodavatel, katalogCena, katalogPolozka } from '@/lib/db/schema'
import { dnesnyDatum } from '@/lib/cennik'
import { fd } from '@/lib/kalkulacia/format'
import { exportCennika, nahladImportuCennika, pouziImportCennika, vzorImportuCennika, zalozDodavatela, zalozPolozkuCennika, zoznamCennika } from '@/lib/sprava/akcie'
import { citajCsv, citajXlsx, dekodujCsv, modulZTextu, parsujCsv, STLPCE_CENNIKA } from './import'
import { polozkyZNaplnenia } from '@/lib/db/testy/bez-definicie'
import { ok, pripravSpravu, type Rola } from './testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let ako: (rola: Rola) => void

function formular(data: Uint8Array | string, nazov: string): FormData {
  const f = new FormData()
  f.set('subor', new File([typeof data === 'string' ? data : Buffer.from(data)], nazov))
  return f
}

async function exportXlsx(): Promise<ExcelJS.Workbook> {
  const e = ok(await exportCennika('xlsx', { modul: 'dvere', archivovane: 'vsetky' }))
  const zosit = new ExcelJS.Workbook()
  await zosit.xlsx.load(Buffer.from(e.subor.base64, 'base64') as unknown as ArrayBuffer)
  return zosit
}

/**
 * Položky Dverí, ktoré pridalo naplnenie konfigurátora 11 (k17, pribúdajú s definičným balíkom): export ich má, test
 * importu pracuje s položkami vzoru (riadky súboru a počty ostávajú) – ich riadky zo zošita vynechá.
 */
async function noveZNaplnenia(): Promise<Set<string>> {
  const ids = [...(await polozkyZNaplnenia(db(), 'dvere'))]
  return new Set(ids.length === 0 ? [] : (await db().select({ nazov: katalogPolozka.nazov }).from(katalogPolozka).where(inArray(katalogPolozka.id, ids))).map((x) => x.nazov))
}

function bezRiadkov(h: ExcelJS.Worksheet, nazvy: ReadonlySet<string>): void {
  const stlpec = STLPCE_CENNIKA.findIndex((s) => s.hlavicka === 'Názov') + 1
  for (let i = h.rowCount; i >= 2; i--) if (nazvy.has(String(h.getRow(i).getCell(stlpec).value))) h.spliceRows(i, 1)
}

async function naBajty(zosit: ExcelJS.Workbook): Promise<Uint8Array> {
  return new Uint8Array(await zosit.xlsx.writeBuffer())
}

beforeAll(async () => {
  ;({ ako } = await pripravSpravu())
})

beforeEach(() => ako('admin'))

afterAll(async () => {
  await zatvorDb()
})

describe('čítanie súborov', () => {
  it('CSV: oddeľovač, úvodzovky, nový riadok v bunke, BOM a Windows-1250', () => {
    expect(parsujCsv('Názov;MJ\r\n"Dlažba ""Marazzi""; 60×60";m2\n"dva\nriadky";ks')).toEqual([
      ['Názov', 'MJ'],
      ['Dlažba "Marazzi"; 60×60', 'm2'],
      ['dva\nriadky', 'ks'],
    ])
    expect(parsujCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
    expect(dekodujCsv(new Uint8Array([0xef, 0xbb, 0xbf, ...Buffer.from('Názov', 'utf8')]))).toBe('Názov')
    // „Kód;Názov“ vo Windows-1250 (ó = 0xF3, á = 0xE1)
    expect(dekodujCsv(new Uint8Array([0x4b, 0xf3, 0x64, 0x3b, 0x4e, 0xe1, 0x7a, 0x6f, 0x76]))).toBe('Kód;Názov')
    // k24 b-C6: hláška vymenuje stĺpce, ktoré súbor má
    expect(() => citajCsv(new TextEncoder().encode('a;b\n1;2'))).toThrow('V súbore chýba stĺpec „Názov“. Prvý riadok má stĺpce „a“, „b“ – stĺpec s názvom položky premenujte na „Názov“')
    const t = citajCsv(new TextEncoder().encode('Cenník firmy\n\nNázov;MJ\nA;ks\n;\n'))
    expect(t).toMatchObject({ hlavicka: ['Názov', 'MJ'], riadokHlavicky: 3, riadky: [{ riadok: 4, bunky: ['A', 'ks'] }] })
    expect(modulZTextu('Stavba – práca')).toBe('stavba-praca')
    expect(modulZTextu('stavba-praca')).toBe('stavba-praca')
    expect(modulZTextu('Batérie / sanita / obklad / dlažba / radiátory')).toBe('baterie-sanita-obklad-dlazba-radiatory')
    expect(modulZTextu('nič')).toBeNull()
    // k24 b-B4: číslo (aj bez nuly) a „09 Názov“ ako vo filtri cenníka (aj začiatok názvu s „…“); iný názov pri čísle nie
    expect(['09', '9', ' 09 ', '9.', '09 Batérie / sanita / obklad / dlažba / radiátory', '09 batérie / sanita …', '09 Batérie...'].map(modulZTextu)).toEqual(Array(7).fill('baterie-sanita-obklad-dlazba-radiatory'))
    expect(modulZTextu('1')).toBe('stavba-praca')
    expect(modulZTextu('18 Režijné náklady')).toBe('rezijne-naklady')
    expect(['0', '19', '009', '100', '09 Podlaha', '9 x'].map(modulZTextu)).toEqual([null, null, 'baterie-sanita-obklad-dlazba-radiatory', null, null, null])
  })
})

describe('export', () => {
  it('XLSX má stĺpce importu + stĺpce iba na čítanie a všetky položky filtra; CSV v UTF-8 s BOM a „;“', async () => {
    const zosit = await exportXlsx()
    const harok = zosit.worksheets[0]!
    const hlavicka = (harok.getRow(1).values as unknown[]).slice(1)
    expect(hlavicka).toEqual([...STLPCE_CENNIKA.map((s) => s.hlavicka), 'Predaj / MJ', 'Prirážka modulu %', 'Použitá v zákazkách'])
    // všetky položky Dverí: vzor (11) + položky, ktoré pridalo naplnenie konfigurátora 11 (k17)
    const nove = (await noveZNaplnenia()).size
    expect(harok.actualRowCount).toBe(12 + nove)
    const t = await citajXlsx(await naBajty(zosit))
    expect(t.riadky).toHaveLength(11 + nove)
    expect(t.riadky[0]!.bunky[1]).toBe('Vstupné dvere bezpečnostné – plné bezfalcové, DPB 2')

    const csv = ok(await exportCennika('csv', { modul: 'dvere' }))
    expect(csv.subor).toMatchObject({ nazov: expect.stringMatching(/^cennik-\d{4}-\d{2}-\d{2}\.csv$/), typ: 'text/csv; charset=utf-8' })
    const text = Buffer.from(csv.subor.base64, 'base64').toString('utf8')
    expect(text.startsWith('﻿Kód;Názov;Konfigurátor;Sekcia')).toBe(true)
    expect(citajCsv(Buffer.from(csv.subor.base64, 'base64')).riadky).toHaveLength(11 + nove)
    expect(await exportCennika('pdf' as 'csv')).toMatchObject({ ok: false, dovod: 'neplatne' })
  })
})

describe('vzor importu', () => {
  it('hlavička podľa formátu importu, dva ukážkové riadky; ukážkové riadky import vynechá (k23 b-C6), prepísané kódy sa dajú hneď naimportovať bez chýb a upozornení – 2 položky s popisom', async () => {
    ako('rozpoctar')
    const vzor = ok(await vzorImportuCennika()).subor
    expect(vzor.nazov).toBe('cennik-vzor-importu.xlsx')
    const zosit = new ExcelJS.Workbook()
    await zosit.xlsx.load(Buffer.from(vzor.base64, 'base64') as unknown as ArrayBuffer)
    const h = zosit.worksheets[0]!
    // riadok 1 = veta pre používateľa (import ju preskočí), riadok 2 = hlavička bez stĺpcov iba pre export
    expect((h.getRow(2).values as unknown[]).slice(1)).toEqual(STLPCE_CENNIKA.map((s) => s.hlavicka))
    expect(h.rowCount).toBe(4)
    ako('admin')
    const bajty = new Uint8Array(Buffer.from(vzor.base64, 'base64'))
    // vzor bez úprav: ukážkové riadky sa nepridajú (k23 b-C6)
    const nVzoru = ok(await nahladImportuCennika(formular(bajty, vzor.nazov))).nahlad
    expect(nVzoru.ukazky?.map((u) => u.riadok)).toEqual([3, 4])
    expect(nVzoru.nove).toEqual([])
    // riadky prepísané vlastnými kódmi (ako admin vzor vyplní)
    const kod = STLPCE_CENNIKA.findIndex((s) => s.hlavicka === 'Kód') + 1
    h.getRow(3).getCell(kod).value = 'VZOR-001'
    h.getRow(4).getCell(kod).value = 'VZOR-002'
    const vyplneny = new Uint8Array(await zosit.xlsx.writeBuffer())
    const n = ok(await nahladImportuCennika(formular(vyplneny, vzor.nazov))).nahlad
    expect(n.chybne).toEqual([])
    expect(n.noviDodavatelia).toEqual([])
    expect(n.stlpce.ignorovane).toEqual([])
    expect(n.ukazky).toEqual([])
    expect(n.nove.map((r) => [r.kod, r.modulKod, r.upozornenia])).toEqual([
      ['VZOR-001', 'stavba-material', []],
      ['VZOR-002', 'elektroinstalacia', []],
    ])
    expect(n.nove[1]!.cena).toMatchObject({ nakupMj: null, cennikovaCena: '6.9', rabat: '0.15' })
    expect(ok(await pouziImportCennika(formular(vyplneny, vzor.nazov), n.odtlacok))).toMatchObject({ nove: 2, chybne: 0, noviDodavatelia: 0 })
    const [prva] = await db().select().from(katalogPolozka).where(eq(katalogPolozka.kod, 'VZOR-001'))
    expect(prva).toMatchObject({ mj: 'm²', predvolenaVazba: 'steny', popis: expect.stringContaining('Ukážkový riadok') })
    await db().delete(katalogPolozka).where(eq(katalogPolozka.kod, 'VZOR-001'))
    await db().delete(katalogPolozka).where(eq(katalogPolozka.kod, 'VZOR-002'))
    ako('citatel')
    expect((await vzorImportuCennika()).ok).toBe(false)
  })
})

describe('import', () => {
  it('export → úprava → náhľad → použitie: nové, zmenené s rozdielom, bez zmeny, chybné, noví dodávatelia; ceny so zdrojom import', async () => {
    await zalozDodavatela({ nazov: 'Drevo Import s.r.o.' })
    const zosit = await exportXlsx()
    const h = zosit.worksheets[0]!
    bezRiadkov(h, await noveZNaplnenia())
    const stlpec = (hlavicka: string) => STLPCE_CENNIKA.findIndex((s) => s.hlavicka === hlavicka) + 1
    const riadokPodla = (nazov: string) => {
      let najdeny = 0
      h.eachRow((r, i) => {
        if (r.getCell(stlpec('Názov')).value === nazov) najdeny = i
      })
      return h.getRow(najdeny)
    }
    // zmena ceny a sekcie, údaj, dodávateľ
    const zarubna = riadokPodla('ZÁRUBŇA OBLÔŽKOVÁ')
    zarubna.getCell(stlpec('Nákup / MJ')).value = 99.5
    // budúci dátum zo súboru platí, ako je (starší ako dnešná cena by platil od dnes – k23 b-A1)
    zarubna.getCell(stlpec('Platí od')).value = '1. 1. 2099'
    zarubna.getCell(stlpec('Výrobca')).value = 'Sapeli'
    zarubna.getCell(stlpec('Dodávateľ')).value = 'drevo import s.r.o.'
    // archivácia
    riadokPodla('Doprava').getCell(stlpec('Aktívna')).value = 'nie'
    // existujúca položka s dodávateľom, ktorý v Správe nie je
    riadokPodla('Bezpečnostná kľučka').getCell(stlpec('Dodávateľ')).value = 'Kľučky Nové'
    // nové, chybné a duplicitné riadky
    h.addRow(['NOVA-1', 'Posuvné dvere sklenené', 'Dvere', 'Interiérové dvere', 'ks', 420, null, null, '', '', 'Sevax'])
    h.addRow(['', 'Neznámy modul', 'Bazény', '', 'ks', 10])
    h.addRow(['NOVA-1', 'Duplicitný kód', 'Dvere', '', 'ks'])
    h.addRow(['', 'Zlá cena', 'Dvere', '', 'ks', 'desať'])
    h.addRow(['', 'Neznámy dodávateľ', 'Dvere', '', 'ks', 5, null, null, '', 'Nikto s.r.o.'])
    h.addRow(['', 'Nová v novej sekcii', 'dvere', 'Garážové brány', 'kpl', null, 1200, 12])
    h.addRow(['', 'Druhý od nového', 'Dvere', '', 'ks', 7, null, null, '', ' NIKTO  s.r.o. '])
    h.addRow(['', 'Dlhý dodávateľ', 'Dvere', '', 'ks', 1, null, null, '', 'X'.repeat(201)])
    h.getRow(1).getCell(40).value = 'Môj stĺpec'

    const subor = await naBajty(zosit)
    const n = ok(await nahladImportuCennika(formular(subor, 'cennik-dvere.xlsx'))).nahlad
    expect(n.nazovSuboru).toBe('cennik-dvere.xlsx')
    expect(n.stlpce.ignorovane).toEqual(['Môj stĺpec'])
    expect(n.nove.map((r) => [r.nazov, r.kod, r.modulKod, r.sekcia, r.cena])).toEqual([
      ['Posuvné dvere sklenené', 'NOVA-1', 'dvere', 'Interiérové dvere', { nakupMj: '420', cennikovaCena: null, rabat: null, platnostOd: expect.any(String) }],
      ['Neznámy dodávateľ', null, 'dvere', '', { nakupMj: '5', cennikovaCena: null, rabat: null, platnostOd: expect.any(String) }],
      ['Nová v novej sekcii', null, 'dvere', 'Garážové brány', { nakupMj: null, cennikovaCena: '1200', rabat: '0.12', platnostOd: expect.any(String) }],
      ['Druhý od nového', null, 'dvere', '', { nakupMj: '7', cennikovaCena: null, rabat: null, platnostOd: expect.any(String) }],
    ])
    // noví dodávatelia: názov v prvom tvare zo súboru, riadky bez ohľadu na veľkosť písmen a medzery
    expect(n.noviDodavatelia).toEqual([
      { nazov: 'Kľučky Nové', pocetRiadkov: 1 },
      { nazov: 'Nikto s.r.o.', pocetRiadkov: 2 },
    ])
    expect(n.nove[2]!.upozornenia).toEqual(['MJ „kpl“ nie je v číselníku merných jednotiek.', 'Sekcia „Garážové brány“ nie je v šablóne konfigurátora.'])
    expect(n.zmenene.map((r) => r.nazov).sort((a, b) => a.localeCompare(b, 'sk'))).toEqual(['Bezpečnostná kľučka', 'Doprava', 'ZÁRUBŇA OBLÔŽKOVÁ'])
    expect(n.zmenene.find((r) => r.nazov === 'Bezpečnostná kľučka')!.rozdiel).toEqual([{ pole: 'dodavatelId', popis: 'Dodávateľ', stara: expect.any(String), nova: 'Kľučky Nové (nový)' }])
    const zmenaZarubne = n.zmenene.find((r) => r.nazov === 'ZÁRUBŇA OBLÔŽKOVÁ')!
    expect(zmenaZarubne.rozdiel.map((x) => x.pole).sort()).toEqual(['cena', 'dodavatelId', 'udaje.vyrobca'])
    expect(zmenaZarubne.rozdiel.find((x) => x.pole === 'cena')).toMatchObject({ popis: 'Cena (od 1. 1. 2099)', nova: 'nákup 99,50 €' })
    expect(zmenaZarubne.rozdiel.find((x) => x.pole === 'udaje.vyrobca')).toMatchObject({ stara: 'Solodoor', nova: 'Sapeli' })
    expect(n.zmenene.find((r) => r.nazov === 'Doprava')!.rozdiel).toEqual([{ pole: 'aktivna', popis: 'Aktívna', stara: 'áno', nova: 'nie' }])
    expect(n.bezZmeny).toHaveLength(8)
    // nové riadky bez jednoznačnej chýbajúcej položky – premenovanie sa neponúkne (k21 B9)
    expect(n.premenovania).toEqual([])
    expect(n.chybne).toEqual([
      { riadok: 14, nazov: 'Neznámy modul', dovod: 'Konfigurátor „Bazény“ nepoznám – napíšte číslo 01 – 18 alebo názov, napríklad „09“.' },
      { riadok: 15, nazov: 'Duplicitný kód', dovod: 'Kód „NOVA-1“ je v súbore aj v riadku 13.' },
      { riadok: 16, nazov: 'Zlá cena', dovod: 'Nákup / MJ: „desať“ nie je cena – napíšte číslo, napríklad 12,50.' },
      { riadok: 20, nazov: 'Dlhý dodávateľ', dovod: 'Názov dodávateľa má viac ako 200 znakov.' },
    ])
    // náhľad nič nezapísal
    expect(ok(await zoznamCennika({ hladat: 'Posuvné dvere sklenené' })).spolu).toBe(0)
    expect(await db().select().from(dodavatel).where(eq(dodavatel.nazov, 'Nikto s.r.o.'))).toEqual([])

    // iný odtlačok (súbor alebo cenník sa zmenil) → konflikt
    expect(await pouziImportCennika(formular(subor, 'cennik-dvere.xlsx'), 'x')).toMatchObject({ ok: false, dovod: 'konflikt' })

    const v = ok(await pouziImportCennika(formular(subor, 'cennik-dvere.xlsx'), n.odtlacok))
    // dávka na „Vrátiť import“ a rozpracované zákazky (vzor sa nerata) – k23 b-B4
    expect(v).toEqual({ ok: true, nove: 4, zmenene: 3, premenovane: 0, bezZmeny: 8, chybne: 4, noveCeny: 5, noviDodavatelia: 2, davka: expect.any(String), zakazky: [] })
    // noví dodávatelia sú založení a položky aj ich ceny na nich odkazujú
    const [nikto] = await db().select().from(dodavatel).where(eq(dodavatel.nazov, 'Nikto s.r.o.'))
    const [klucky] = await db().select().from(dodavatel).where(eq(dodavatel.nazov, 'Kľučky Nové'))
    expect(nikto).toMatchObject({ aktivny: true, ico: '' })
    const odNiktoho = await db().select().from(katalogPolozka).where(eq(katalogPolozka.dodavatelId, nikto!.id))
    expect(odNiktoho.map((p) => p.nazov).sort()).toEqual(['Druhý od nového', 'Neznámy dodávateľ'])
    const cenyNiktoho = await db().select().from(katalogCena).where(eq(katalogCena.dodavatelId, nikto!.id))
    expect(cenyNiktoho).toHaveLength(2)
    const [klucka] = await db().select().from(katalogPolozka).where(and(eq(katalogPolozka.nazov, 'Bezpečnostná kľučka'), eq(katalogPolozka.modulKod, 'dvere')))
    expect(klucka?.dodavatelId).toBe(klucky!.id)
    const auditDodavatelov = await db().select().from(auditLog).where(and(eq(auditLog.entita, 'dodavatel'), eq(auditLog.operacia, 'cennik.import')))
    expect(auditDodavatelov.map((a) => [a.pole, a.zdroj])).toEqual([
      [null, 'import'],
      [null, 'import'],
    ])
    const [zarubnaDb] = await db().select().from(katalogPolozka).where(eq(katalogPolozka.nazov, 'ZÁRUBŇA OBLÔŽKOVÁ'))
    expect(zarubnaDb).toMatchObject({ udaje: expect.objectContaining({ vyrobca: 'Sapeli' }) })
    const ceny = await db().select().from(katalogCena).where(eq(katalogCena.katalogPolozkaId, zarubnaDb!.id))
    expect(ceny.find((c) => c.zdroj === 'import' && c.platnostOd === '2099-01-01')).toMatchObject({ nakupMj: '99.5000', zdrojPopis: 'import cennik-dvere.xlsx' })
    const [doprava] = await db().select().from(katalogPolozka).where(and(eq(katalogPolozka.nazov, 'Doprava'), eq(katalogPolozka.modulKod, 'dvere')))
    expect(doprava?.aktivna).toBe(false)
    const [nova] = await db().select().from(katalogPolozka).where(eq(katalogPolozka.kod, 'NOVA-1'))
    expect(nova).toMatchObject({ nazov: 'Posuvné dvere sklenené', sekcia: 'Interiérové dvere', udaje: { vyrobca: 'Sevax' }, aktivna: true })
    const audit = await db().select().from(auditLog).where(eq(auditLog.operacia, 'cennik.import'))
    expect(audit.every((a) => a.zdroj === 'import')).toBe(true)
    expect(audit.length).toBeGreaterThanOrEqual(2 + 3 + 3)

    // druhý náhľad toho istého súboru: zmeny sú už v cenníku
    const n2 = ok(await nahladImportuCennika(formular(subor, 'cennik-dvere.xlsx'))).nahlad
    expect(n2.nove).toEqual([])
    expect(n2.zmenene).toEqual([])
    expect(n2.noviDodavatelia).toEqual([])
    expect(n2.bezZmeny).toHaveLength(15)
  })

  it('premenovanie v Exceli (k21 B9): jednoznačný pár sa ponúkne, bez voľby nová položka, s voľbou premenovaná existujúca; „Platí od“ z exportu = dnes', async () => {
    const P = 'K21B9'
    const minule = '15. 1. 2026'
    const zaloz = async (nazov: string, sekcia: string, mj: string, nakupMj: string) =>
      ok(await zalozPolozkuCennika({ nazov: `${P} ${nazov}`, modulKod: 'dvere', sekcia: `${P} ${sekcia}`, mj, cena: { nakupMj, platnostOd: minule } })).polozka.id
    const zakryvanie = await zaloz('Zakrývanie', 'Ochrana', 'm²', '80')
    const lepenie = await zaloz('Lepenie', 'Lepenie', 'm²', '12')
    const vynaska = await zaloz('Vynáška', 'Ochrana', 'kpl', '220')
    try {
      const e = ok(await exportCennika('xlsx', { modul: 'dvere' }))
      const zosit = new ExcelJS.Workbook()
      await zosit.xlsx.load(Buffer.from(e.subor.base64, 'base64') as unknown as ArrayBuffer)
      const h = zosit.worksheets[0]!
      const stlpec = (hlavicka: string) => STLPCE_CENNIKA.findIndex((x) => x.hlavicka === hlavicka) + 1
      const riadok = (nazov: string) => {
        let i = 0
        h.eachRow((r, n) => {
          if (r.getCell(stlpec('Názov')).value === nazov) i = n
        })
        return h.getRow(i)
      }
      // export dal „Platí od“ doterajšej ceny
      expect(riadok(`${P} Vynáška`).getCell(stlpec('Platí od')).value).toBe('2026-01-15')
      // premenovanie dvoch položiek (každá vo svojej sekcii) a nová cena; „Platí od“ sa nemení
      const r1 = riadok(`${P} Zakrývanie`)
      r1.getCell(stlpec('Názov')).value = `${P} Zakrývanie a ochrana podláh`
      r1.getCell(stlpec('Nákup / MJ')).value = 90
      riadok(`${P} Lepenie`).getCell(stlpec('Názov')).value = `${P} Lepenie dlažby`
      riadok(`${P} Vynáška`).getCell(stlpec('Nákup / MJ')).value = 240
      const subor = new Uint8Array(await zosit.xlsx.writeBuffer())
      const f = () => formular(subor, 'cennik-dvere.xlsx')

      const n = ok(await nahladImportuCennika(f())).nahlad
      const dnes = fd(dnesnyDatum())
      expect(n.nove.map((r) => r.nazov).sort()).toEqual([`${P} Lepenie dlažby`, `${P} Zakrývanie a ochrana podláh`])
      expect(n.premenovania.map((r) => [r.staryNazov, r.nazov, r.katalogPolozkaId]).sort()).toEqual([
        [`${P} Lepenie`, `${P} Lepenie dlažby`, lepenie],
        [`${P} Zakrývanie`, `${P} Zakrývanie a ochrana podláh`, zakryvanie],
      ])
      const par = n.premenovania.find((r) => r.katalogPolozkaId === zakryvanie)!
      expect(par.rozdiel.map((x) => [x.pole, x.popis, x.stara, x.nova])).toEqual([
        ['nazov', 'Názov', `${P} Zakrývanie`, `${P} Zakrývanie a ochrana podláh`],
        ['cena', `Cena (od ${dnes})`, 'nákup 80,00 €', 'nákup 90,00 €'],
      ])
      // zmenená cena s „Platí od“ z exportu platí od dnes (nie 15. 1. 2026)
      expect(n.zmenene.find((r) => r.katalogPolozkaId === vynaska)?.rozdiel).toEqual([{ pole: 'cena', popis: `Cena (od ${dnes})`, stara: 'nákup 220,00 €', nova: 'nákup 240,00 €' }])

      // voľba mimo ponúknutých párov alebo neplatná = nový náhľad
      expect(await pouziImportCennika(f(), n.odtlacok, [9999])).toMatchObject({ ok: false, dovod: 'konflikt' })
      expect(await pouziImportCennika(f(), n.odtlacok, [-1])).toMatchObject({ ok: false, dovod: 'neplatne' })

      // premenuje sa iba zvolená (Zakrývanie); Lepenie ostane a pribudne nová položka ako doteraz
      const v = ok(await pouziImportCennika(f(), n.odtlacok, [par.riadok]))
      // ceny: premenovaná, zmenená a nová položka (tá s dátumom zo súboru ako doteraz)
      expect(v).toMatchObject({ nove: 1, premenovane: 1, zmenene: 1, noveCeny: 3 })
      const [premenovana] = await db().select().from(katalogPolozka).where(eq(katalogPolozka.id, zakryvanie))
      expect(premenovana).toMatchObject({ nazov: `${P} Zakrývanie a ochrana podláh`, aktivna: true })
      expect((await db().select().from(katalogPolozka).where(eq(katalogPolozka.nazov, `${P} Zakrývanie a ochrana podláh`))).map((x) => x.id)).toEqual([zakryvanie])
      expect((await db().select().from(katalogPolozka).where(like(katalogPolozka.nazov, `${P} Lepenie%`))).map((x) => x.nazov).sort()).toEqual([`${P} Lepenie`, `${P} Lepenie dlažby`])
      // história cien: dva dátumy (doterajšia cena a dnešná zo súboru), zdroj import
      const ceny = async (id: string) => (await db().select().from(katalogCena).where(eq(katalogCena.katalogPolozkaId, id))).map((c) => [c.platnostOd, c.nakupMj, c.zdroj]).sort()
      expect(await ceny(zakryvanie)).toEqual([['2026-01-15', '80.0000', 'rucne'], [dnesnyDatum(), '90.0000', 'import']].sort())
      expect(await ceny(vynaska)).toEqual([['2026-01-15', '220.0000', 'rucne'], [dnesnyDatum(), '240.0000', 'import']].sort())

      // súbor bez stĺpca Sekcia (napr. od dodávateľa) pár neponúkne – iba nová položka
      const csv = `Názov;Konfigurátor;MJ;Nákup / MJ\r\n${P} Lepenie obkladu;Dvere;m²;13\r\n`
      const n3 = ok(await nahladImportuCennika(formular(csv, 'c.csv'))).nahlad
      expect(n3.nove.map((r) => r.nazov)).toEqual([`${P} Lepenie obkladu`])
      expect(n3.premenovania).toEqual([])

      // iný (novší než dnešná cena) dátum v súbore platí ako doteraz; starší platí od dnes (k23 b-A1)
      const r2 = riadok(`${P} Vynáška`)
      r2.getCell(stlpec('Nákup / MJ')).value = 250
      r2.getCell(stlpec('Platí od')).value = '1. 2. 2099'
      const n2 = ok(await nahladImportuCennika(formular(new Uint8Array(await zosit.xlsx.writeBuffer()), 'c.xlsx'))).nahlad
      expect(n2.zmenene.find((r) => r.katalogPolozkaId === vynaska)?.rozdiel.find((x) => x.pole === 'cena')?.popis).toBe('Cena (od 1. 2. 2099)')
    } finally {
      await db().delete(katalogPolozka).where(like(katalogPolozka.nazov, `${P}%`))
    }
  })

  it('CSV vo Windows-1250 s „;“ a desatinnou čiarkou; párovanie podľa názvu a konfigurátora; chýbajúci názov', async () => {
    const text = 'Názov;Konfigurátor;Nákup / MJ;Rabat %\r\nPenetrácia hĺbková;Stavba – materiál;4,20;\r\n;Dvere;1;\r\nPenetrácia hĺbková;;;\r\n'
    const cp1250: Record<string, number> = { á: 0xe1, ĺ: 0xe5, '–': 0x96 }
    const bajty = new Uint8Array([...text].map((z) => cp1250[z] ?? z.charCodeAt(0)))
    const n = ok(await nahladImportuCennika(formular(bajty, 'cennik.csv'))).nahlad
    expect(n.zmenene.map((r) => [r.nazov, r.rozdiel.map((x) => x.nova)])).toEqual([['Penetrácia hĺbková', ['nákup 4,20 €']]])
    expect(n.chybne).toEqual([
      { riadok: 3, nazov: '', dovod: 'Chýba názov.' },
      { riadok: 4, nazov: 'Penetrácia hĺbková', dovod: 'Zadajte konfigurátor (bez kódu sa položka páruje podľa názvu a konfigurátora).' },
    ])
  })

  it('zlé súbory a oprávnenia: prípona, prázdny súbor, poškodený XLSX; Rozpočtár exportuje, ale neimportuje', async () => {
    expect(await nahladImportuCennika(formular('abc', 'cennik.pdf'))).toMatchObject({ ok: false, sprava: 'Súbor musí byť Excel (.xlsx) alebo CSV (.csv).' })
    expect(await nahladImportuCennika(new FormData())).toMatchObject({ ok: false, sprava: 'Vyberte súbor cenníka (.xlsx alebo .csv).' })
    expect(await nahladImportuCennika(formular('nie je zip', 'cennik.xlsx'))).toMatchObject({ ok: false, dovod: 'neplatne', sprava: expect.stringContaining('.xlsx') })
    ako('rozpoctar')
    expect((await exportCennika('csv')).ok).toBe(true)
    expect(await nahladImportuCennika(formular('Názov\nA', 'c.csv'))).toMatchObject({ ok: false, dovod: 'pristup' })
    ako('citatel')
    expect(await exportCennika('csv')).toMatchObject({ ok: false, dovod: 'pristup' })
  })
})
