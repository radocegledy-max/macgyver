/**
 * Bez zmeny kódu s riadkami 05 Podlaha (kolo k16 B3, docs/KONFIGURATOR-PODLAHA.md §8.3): generované riadky sú bežné
 * položky – ponuka pre klienta (predmet „<položka> – <miestnosti>“, predaj na 4 desatinné miesta pri vlastnej
 * prirážke, **údaje výrobku – výrobca, dekor, rozmer, kód – v riadku**), XLSX s údajmi a vzorcom vlastnej prirážky,
 * upozornenie „príklad“ (2 položky) so skokom na výskyt, paleta Ctrl K, zvyklosti (generované riadky sa nerátajú)
 * a existujúce pravidlo súvislostí laminát – podložka – lišta – pokládka.
 */
import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'

import { vyhodnotSuvislosti } from '@/lib/ai/suvislosti'
import { vytvorXlsx } from '@/lib/export/xlsx'
import type { Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { zostavPonuku } from '@/lib/klient/zostav'
import { rychlyStart, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { cielPolozky } from '@/lib/konfigurator/skoky'
import { aplikujDavku } from '@/lib/operacie'
import { dlazdiceVPalete } from '@/lib/paleta'
import { DEFINICIA_01_ID, definicia01, idVyskytov, prazdnyKonfig, rozpocet01, snimka01 } from '@/lib/testy/konfigurator'
import { DEFINICIA_05_ID, definicia05, doplnok05, konfig05, miestnosti05, podlaha05, POKLADKA_01, prazdnyKonfig05, rozpocet05, snimka05 } from '@/lib/testy/podlaha'
import { HLAVICKA_VZORU } from '@/lib/testy/ponuka'

import { rozborZvyklosti, type PonukaNaRozbor } from './zvyklosti'

const DEF = definicia05()
const DEFINICIE = { [DEFINICIA_05_ID]: DEF, [DEFINICIA_01_ID]: definicia01() }
const KOD = 'podlaha'
const ka = (): KontextAkcie => ({ definicia: DEF, miestnosti: miestnosti05(), vypocet: V, noveId: idVyskytov('k') })

function aplikuj(r: Rozpocet, ops: Parameters<typeof aplikujDavku>[1]): Rozpocet {
  const a = aplikujDavku(r, ops)
  if (!a.ok) throw new Error(a.chyba.sprava)
  return a.rozpocet
}

/** Zákazka 05 so zosúladenými riadkami (snímka cien s „príkladom“ a vlastnou prirážkou), voliteľne s pokládkou v 01. */
function zakazka(konfig: KonfigModulu, pokladka: string[] | null = null): Rozpocet {
  let r = rozpocet05(null)
  if (pokladka) {
    const k01 = prazdnyKonfig({ definiciaId: DEFINICIA_01_ID, dlazdice: { plavajuca: { zapnuta: true, vyskyty: [{ id: 'pl1', parametre: { typ: 'lam' }, miestnosti: pokladka, vlastne: null, kusy: null, rozmer: null, sucasti: {} }] } } })
    r = { ...r, moduly: [rozpocet01(null).moduly[0]!, ...r.moduly] }
    r = aplikuj(r, operacieKonfiguratora(r, DEFINICIE, { modul: 'stavba-praca', konfig: k01 }, idVyskytov('y'), { ceny: snimka01() }))
  }
  return aplikuj(r, operacieKonfiguratora(r, DEFINICIE, { modul: KOD, konfig }, idVyskytov('z'), { ceny: snimka05() }))
}

/** Laminát do izieb, vinyl v kuchyni, drevená v chodbe a tri doplnky (2 položky s cenou „príklad“). */
const tri = () =>
  zakazka(konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1', 'm3', 'm4']), podlaha05('p2', 'vinyl', ['m2']), podlaha05('p3', 'drevena', ['m7'])], podlozka: [doplnok05('d1')], sokel: [doplnok05('d2')], prechod: [doplnok05('d3')] }))

describe('bez zmeny kódu: ponuka, XLSX a kontroly s riadkami 05', () => {
  it('ponuka pre klienta: riadok podlahy s miestnosťami a údajmi výrobku (výrobca, dekor, rozmer, kód), predaj na 4 miesta', () => {
    const r = zakazka(rychlyStart(ka(), prazdnyKonfig05(), 'izby'))
    expect(vypocitajZakazku(r).moduly[KOD]?.predaj.zaokruhlene).toBe('1474.05')
    const p = zostavPonuku({ rozpocet: r, hlavicka: HLAVICKA_VZORU }, { modul: KOD })
    const polozky = p?.moduly.flatMap((m) => m.sekcie.flatMap((s) => s.polozky)) ?? []
    expect(p?.moduly[0]?.sekcie.map((s) => s.nazov)).toEqual(['Materiál'])
    expect(polozky.map((x) => x.predmet)).toEqual(['Podlaha laminátová HOME Classic, klik sys. – Obývačka, Spálňa, Detská izba', 'Podložka Silenzio Duo', 'Soklová lišta', 'Lišta prechodová'])
    const laminat = polozky[0]!
    // predaj / MJ zaokrúhlený na 4 miesta (engine 21,7080000003 – vlastná prirážka)
    expect(laminat.cenaMj).toBe('21.708')
    expect(laminat.udaje).toEqual([
      { pole: 'vyrobca', popis: 'Výrobca', hodnota: 'EGGER' },
      { pole: 'popis', popis: 'Materiál / popis', hodnota: 'Dub Lausanne svetlý' },
      { pole: 'rozmer', popis: 'Rozmer (mm)', hodnota: '1292x193x10' },
      { pole: 'kodProduktu', popis: 'Kód produktu', hodnota: 'EHL085' },
    ])
    expect(polozky[2]?.udaje.map((u) => u.hodnota)).toEqual(['EGGER', 'Dub white', '60x17x2400', '6210501'])
    // nákup ani prirážka sa ku klientovi nedostanú (objekt ich nemá)
    expect(JSON.stringify(p)).not.toMatch(/nakup|prirazka|16\.715/)
  })

  it('XLSX: hárok Podlaha – riadok laminátu s údajmi výrobku a vzorcom vlastnej prirážky (21,7080)', async () => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(Buffer.from(await vytvorXlsx(tri())) as unknown as ArrayBuffer)
    const harok = wb.worksheets.find((h) => h.name.toLowerCase().includes('podlaha'))
    expect(harok).toBeDefined()
    let riadok: unknown[] = []
    harok!.eachRow((row) => {
      const texty = (row.values as unknown[]).filter((x) => typeof x === 'string') as string[]
      if (texty.some((t) => t.startsWith('Podlaha laminátová HOME Classic'))) riadok = row.values as unknown[]
    })
    const texty = riadok.filter((x) => typeof x === 'string')
    expect(texty).toEqual(expect.arrayContaining(['Podlaha laminátová HOME Classic, klik sys. – Obývačka, Spálňa, Detská izba', 'EGGER', 'Dub Lausanne svetlý', '1292x193x10', 'EHL085']))
    const vzorce = riadok.flatMap((x) => (x && typeof x === 'object' && 'formula' in x ? [x as { formula: string; result?: unknown }] : []))
    expect(vzorce.some((v) => /\*1\.2987137302/.test(v.formula))).toBe(true)
  })

  it('upozornenie „príklad“: vinyl a drevená (2 položky) – skok na výskyt karty; riadky „inherit“ s prirážkou modulu', () => {
    const r = tri()
    const v = vypocitajZakazku(r).moduly[KOD]!
    const u = v.upozornenia.find((x) => x.kod === 'cenaPriklad')
    expect(u?.sprava.replace(/[  ]/g, ' ')).toBe('2 položky majú cenu „príklad“ – overte ich.')
    const riadok = r.moduly.find((m) => m.kod === KOD)!.polozky.find((p) => p.id === u?.polozkaId)
    expect(riadok?.predmet).toBe('Podlaha vinylová SPC, klik sys. – Kuchyňa')
    expect(cielPolozky(r, KOD, riadok!.id, { definicie: DEFINICIE })).toMatchObject({ druh: 'vyskyt', vyskyt: 'p2' })
    expect(v.bezCeny).toBe(0)
  })

  it('paleta Ctrl K: štyri dlaždice 05 sú bežné dlaždice', () => {
    const p = dlazdiceVPalete(tri(), { definicie: DEFINICIE, aktivne: { [KOD]: DEFINICIA_05_ID } })
    expect(p.map((x) => x.nazov)).toEqual(expect.arrayContaining(['Podlaha', 'Podložka pod podlahu', 'Soklové lišty', 'Prechodové lišty']))
    expect(p.find((x) => x.nazov === 'Podlaha')).toMatchObject({ druh: 'Dlaždica · Podlaha', ciel: { href: '/modul/podlaha' } })
  })

  it('zvyklosti: generované riadky 05 sa nerátajú', () => {
    const m = tri().moduly.find((x) => x.kod === KOD)!
    const ponuky = (generovana: boolean): PonukaNaRozbor[] =>
      [1, 2, 3].map((i) => ({
        zakazkaId: `z${i}`,
        cislo: `2026-00${i}`,
        nazov: `Byt ${i}`,
        moduly: [{ kod: m.kod, zapnuty: true, prirazka: m.prirazka, poznamky: [], termin: m.termin, platby: [], polozky: m.polozky.map((p) => ({ katalogPolozkaId: p.katalogPolozkaId, predmet: p.predmet, mnozstvo: p.mnozstvo, vazba: null, vazbaPrerusena: false, generovana })) }],
      }))
    const cennik = new Map(m.polozky.flatMap((p) => (p.katalogPolozkaId ? [[p.katalogPolozkaId, { nazov: p.predmet, modulKod: m.kod }] as const] : [])))
    const k = { predvolene: {}, nazvyKonfiguratorov: { [KOD]: 'Podlaha' }, cennik, prikazy: [] }
    expect(rozborZvyklosti(ponuky(true), k)).toEqual([])
    expect(rozborZvyklosti(ponuky(false), k).map((n) => n.druh)).toContain('skript')
  })

  it('súvislosti: laminát z karty spustí pravidlo laminát – podložka – lišta – pokládka; s pokládkou v 01 je splnené', () => {
    const izby = rychlyStart(ka(), prazdnyKonfig05(), 'izby')
    const bez = vyhodnotSuvislosti(zakazka(izby), KOD).find((x) => x.pravidlo === 'laminat-podlozka-lista-pokladka')
    expect(bez).toMatchObject({ stav: 'chyba', text: 'Laminátová podlaha nemá pokládku' })
    const s = vyhodnotSuvislosti(zakazka(izby, POKLADKA_01), KOD).find((x) => x.pravidlo === 'laminat-podlozka-lista-pokladka')
    expect(s).toMatchObject({ stav: 'splnene', text: 'Laminátová podlaha má podložku, soklovú lištu a pokládku' })
  })
})
