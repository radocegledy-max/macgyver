/**
 * Bez zmeny kódu s riadkami 04 Elektroinštalácia (kolo k15 B3, docs/KONFIGURATOR-ELEKTROINSTALACIA.md §8.2): zlúčené
 * riadky sú bežné položky – ponuka pre klienta (predmet = položka cenníka, predaj na 4 desatinné miesta, riadok
 * s vlastnou prirážkou), XLSX (vlastná prirážka vzorcom), upozornenie „príklad“ so skokom na zlúčený riadok, TV
 * krytka bez ceny, paleta Ctrl K, zvyklosti (generované riadky sa nerátajú) a kontrola súvislostí.
 */
import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'

import { vyhodnotSuvislosti } from '@/lib/ai/suvislosti'
import { vytvorXlsx } from '@/lib/export/xlsx'
import type { Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { zostavPonuku } from '@/lib/klient/zostav'
import { rychlyStart, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { cielPolozky } from '@/lib/konfigurator/skoky'
import { aplikujDavku } from '@/lib/operacie'
import { dlazdiceVPalete } from '@/lib/paleta'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { DEFINICIA_04_ID, definicia04, idKatalogu04, miestnostiSablony04, prazdnyKonfig04, rozpocet04, snimka04, vec04 } from '@/lib/testy/elektroinstalacia'
import { HLAVICKA_VZORU } from '@/lib/testy/ponuka'

import { rozborZvyklosti, type PonukaNaRozbor } from './zvyklosti'

const DEF = definicia04()
const DEFINICIE = { [DEFINICIA_04_ID]: DEF }
const KOD = 'elektroinstalacia'
const ka = (): KontextAkcie => ({ definicia: DEF, miestnosti: miestnostiSablony04(), vypocet: V, noveId: idVyskytov('k') })

/** Zákazka 04 so zosúladenými riadkami (zlúčené riadky, snímka cien s „príkladom“ a vlastnou prirážkou). */
function zakazka(konfig: KonfigModulu): Rozpocet {
  const r = rozpocet04(null)
  const a = aplikujDavku(r, operacieKonfiguratora(r, DEFINICIE, { modul: KOD, konfig }, idVyskytov('z'), { ceny: snimka04() }))
  if (!a.ok) throw new Error(a.chyba.sprava)
  return a.rozpocet
}

const kompletna = () => zakazka(rychlyStart(ka(), prazdnyKonfig04(), 'kompletna'))

describe('bez zmeny kódu: ponuka, XLSX a kontroly s riadkami 04', () => {
  it('ponuka pre klienta: 34 zlúčených riadkov po sekciách, predmet = položka cenníka, predaj na 4 desatinné miesta', () => {
    const r = kompletna()
    expect(vypocitajZakazku(r).moduly[KOD]?.predaj.zaokruhlene).toBe('2969.40')
    const p = zostavPonuku({ rozpocet: r, hlavicka: HLAVICKA_VZORU }, { modul: KOD })
    const polozky = p?.moduly.flatMap((m) => m.sekcie.flatMap((s) => s.polozky)) ?? []
    expect(polozky).toHaveLength(34)
    // krabice zo zásuviek, vypínačov a internetu = jeden riadok bez miestností v predmete
    const krabice = polozky.filter((x) => x.predmet === 'krabičky univerzálne')
    expect(krabice).toHaveLength(1)
    expect(d(krabice[0]!.mnozstvo!).toNumber()).toBe(40)
    // vlastná prirážka 38 %: predaj / MJ 1,2112 (nie nákup × 1,1 = 0,9655)
    const kryt = polozky.find((x) => x.predmet === 'Kryt zásuvky s clonkami')
    expect(kryt?.cenaMj).toBe('1.2112')
    expect(d(krabice[0]!.cenaMj!).toNumber()).toBe(0.33)
    expect(p?.moduly[0]?.sekcie.map((s) => s.nazov)).toEqual(expect.arrayContaining(['Elektroinštalačný materiál', 'Rozvádzač', 'Zásuvky a vypínače', 'Elektromontážne práce', 'Montáž svietidiel a pripojenie iných spotrebičov']))
  })

  it('XLSX: riadok s vlastnou prirážkou má vzorec nákup × (1 + vlastná prirážka) a výsledok 1,2112', async () => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(Buffer.from(await vytvorXlsx(kompletna())) as unknown as ArrayBuffer)
    const harok = wb.worksheets.find((h) => h.name.toLowerCase().includes('elektro'))
    expect(harok).toBeDefined()
    let vzorce: { formula: string; result?: unknown }[] = []
    harok!.eachRow((row) => {
      const texty = (row.values as unknown[]).filter((x) => typeof x === 'string')
      if (!texty.includes('Kryt zásuvky s clonkami')) return
      vzorce = (row.values as unknown[]).flatMap((x) => (x && typeof x === 'object' && 'formula' in x ? [x as { formula: string; result?: unknown }] : []))
    })
    const predaj = vzorce.find((v) => /\*1\.3799/.test(v.formula))
    expect(predaj).toBeDefined()
    expect(d(String(predaj!.result)).toDecimalPlaces(4).toString()).toBe('1.2112')
  })

  it('upozornenie „príklad“: 3 v Kompletnej, 5 s vypínačmi sériovými a schodiskovými; skok na zlúčený riadok; TV krytka bez ceny', () => {
    const nb = (x: string | undefined) => x?.replace(/[\u00a0\u202f]/g, ' ')
    expect(nb(vypocitajZakazku(kompletna()).moduly[KOD]!.upozornenia.find((x) => x.kod === 'cenaPriklad')?.sprava)).toBe('3 položky majú cenu „príklad“ – overte ich.')
    const zaklad = rychlyStart(ka(), prazdnyKonfig04(), 'kompletna')
    const vyp = zaklad.dlazdice.vypinace!.vyskyty[0]!
    const r = zakazka({
      ...zaklad,
      dlazdice: { ...zaklad.dlazdice, vypinace: { zapnuta: true, vyskyty: [vyp, vec04('c5', { m1: 1 }, 0, { parametre: { ...vyp.parametre, typ: 'c5' } }), vec04('c6', { m7: 1 }, 0, { parametre: { ...vyp.parametre, typ: 'c6' } })] } },
    })
    const u = vypocitajZakazku(r).moduly[KOD]!.upozornenia.find((x) => x.kod === 'cenaPriklad')
    expect(nb(u?.sprava)).toBe('5 položiek má cenu „príklad“ – overte ich.')
    const riadok = r.moduly[0]!.polozky.find((p) => p.id === u?.polozkaId)
    expect(riadok?.konfigKluc).toMatch(/^k-/)
    expect([idKatalogu04('Rámček 1-násobný'), idKatalogu04('Prístroj spínača č. 1 jednopólový'), idKatalogu04('Kryt spínača 1-tlačidlový')]).toContain(riadok?.katalogPolozkaId)
    const ciel = cielPolozky(r, KOD, riadok!.id, { definicie: DEFINICIE })
    expect(ciel).toMatchObject({ druh: 'vyskyt' })
    // TV zásuvka v obývačke: krytka bez ceny = jeden riadok bez ceny so skokom na pole ceny časti
    const k = ka()
    const tv = rychlyStart(k, prazdnyKonfig04(), 'kompletna')
    const s = zakazka({ ...tv, dlazdice: { ...tv.dlazdice, tv: { zapnuta: true, vyskyty: [vec04('t1', { m1: 1 })] } } })
    const v = vypocitajZakazku(s).moduly[KOD]!
    expect(v.bezCeny).toBe(1)
    const krytka = s.moduly[0]!.polozky.find((p) => p.predmet === 'TV krytka')!
    expect(cielPolozky(s, KOD, krytka.id, { definicie: DEFINICIE, pole: 'cena' })).toMatchObject({ druh: 'vyskyt', vyskyt: 't1' })
  })

  it('paleta Ctrl K: veci mriežky a dlaždice 04 sú bežné dlaždice', () => {
    const p = dlazdiceVPalete(kompletna(), { definicie: DEFINICIE, aktivne: { [KOD]: DEFINICIA_04_ID } })
    expect(p.map((x) => x.nazov)).toEqual(expect.arrayContaining(['Zásuvky', 'Vypínače', 'Svetlá', 'Internet', 'Nový rozvádzač', 'Indukčná varná doska (400 V)']))
    expect(p.find((x) => x.nazov === 'Zásuvky')).toMatchObject({ druh: 'Dlaždica · Elektroinštalácia', kluceHladania: 'Miestnosti', ciel: { href: '/modul/elektroinstalacia' } })
  })

  it('zvyklosti: generované (zlúčené) riadky 04 sa nerátajú', () => {
    const r = kompletna()
    const m = r.moduly[0]!
    const ponuky = (generovana: boolean): PonukaNaRozbor[] =>
      [1, 2, 3].map((i) => ({
        zakazkaId: `z${i}`,
        cislo: `2026-00${i}`,
        nazov: `Byt ${i}`,
        moduly: [{ kod: m.kod, zapnuty: true, prirazka: m.prirazka, poznamky: [], termin: m.termin, platby: [], polozky: m.polozky.map((p) => ({ katalogPolozkaId: p.katalogPolozkaId, predmet: p.predmet, mnozstvo: p.mnozstvo, vazba: null, vazbaPrerusena: false, generovana })) }],
      }))
    const cennik = new Map(m.polozky.flatMap((p) => (p.katalogPolozkaId ? [[p.katalogPolozkaId, { nazov: p.predmet, modulKod: m.kod }] as const] : [])))
    const k = { predvolene: {}, nazvyKonfiguratorov: { [KOD]: 'Elektroinštalácia' }, cennik, prikazy: [] }
    expect(m.polozky).toHaveLength(34)
    expect(rozborZvyklosti(ponuky(true), k)).toEqual([])
    expect(rozborZvyklosti(ponuky(false), k).map((n) => n.druh)).toContain('skript')
  })

  it('kontrola súvislostí: zásuvky a vypínače majú rámčeky a montáž (zlúčený predmet = názov položky)', () => {
    const s = vyhodnotSuvislosti(kompletna(), KOD)
    expect(s.find((x) => x.pravidlo === 'zasuvky-vypinace-ramcek-montaz')).toMatchObject({ stav: 'splnene', text: 'Zásuvky a vypínače majú rámčeky a montáž' })
    expect(s.every((x) => x.stav === 'splnene')).toBe(true)
  })
})
