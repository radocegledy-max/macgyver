import { beforeAll, describe, expect, it } from 'vitest'
import { vzorovaZakazkaZExcelu } from '@/lib/import'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { eur, NB, pct } from '@/lib/kalkulacia/format'
import type { Rozpocet } from '@/lib/kalkulacia/typy'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { citajSubor } from '@/lib/testy/data'
import {
  OBVOD_PRSTENCA,
  POZNAMKA_PRENESENIA,
  pohladZhrnutia,
  segmentyPrstenca,
  sirkaPruhu,
  textPoctuModulov,
  zmenaPrenesenia,
  zmenaSadzby,
  type PohladZhrnutia,
} from './zhrnutie'

const s = (t: string) => t.replaceAll('_', NB)

let rozpocet: Rozpocet
let pohlad: PohladZhrnutia
beforeAll(async () => {
  rozpocet = (await vzorovaZakazkaZExcelu(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))).rozpocet
  pohlad = pohladZhrnutia(vypocitajZakazku(rozpocet), rozpocet.sadzbaDph)
})

function po(r: Rozpocet, operacie: Operacia[]): Rozpocet {
  const v = aplikujDavku(r, operacie)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

describe('pohľad Zhrnutia zo vzorovej zákazky (zlaté hodnoty)', () => {
  it('štyri štatistiky: bez DPH, DPH 23 %, s DPH, zisk s prirážkou a maržou', () => {
    expect(pohlad.statistiky.map((x) => [x.popis, eur(x.hodnota), x.pod, x.zisk])).toEqual([
      ['Spolu bez DPH', s('66_131,21_€'), s('17_modulov + režijné náklady'), false],
      ['DPH 23 %', s('15_210,18_€'), '', false],
      ['Spolu s DPH', s('81_341,39_€'), '', false],
      ['Zisk', s('10_659,20_€'), s('prirážka 19,2_% · marža 16,1_%'), true],
    ])
    expect(pohlad.sadzbaDph).toBe('23 %')
    expect(pohlad.sadzbaVPoli).toBe('23')
    expect(pohlad.prenesenie).toBe(false)
  })

  it('súčty a moduly 1 – 17 spolu; réžia 1 820,00 € zvlášť', () => {
    expect(Object.values(pohlad.sucty).map(eur)).toEqual([s('66_131,21_€'), s('15_210,18_€'), s('81_341,39_€'), s('10_659,20_€')])
    expect(eur(pohlad.modulySpolu)).toBe(s('64_311,21_€'))
    expect(pohlad.rezia).toMatchObject({ cislo: 18, nazov: 'Režijné náklady', skupina: 'rezia', href: '/modul/rezijne-naklady' })
    expect(eur(pohlad.rezia?.predaj ?? null)).toBe(s('1_820,00_€'))
    expect(pct(pohlad.rezia?.prirazka ?? null)).toBe(s('100,0_%'))
  })

  it('tabuľka modulov 1 – 17 v poradí čísel s nákladom, predajom, ziskom, prirážkou a podielom (Main:1444)', () => {
    expect(pohlad.moduly.map((r) => r.cislo)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17])
    const [prvy] = pohlad.moduly
    expect(prvy && [eur(prvy.naklad), eur(prvy.predaj), eur(prvy.zisk), pct(prvy.prirazka), pct(prvy.podiel)]).toEqual([
      s('7_411,32_€'),
      s('8_893,58_€'),
      s('1_482,26_€'),
      s('20,0_%'),
      s('13,4_%'),
    ])
    expect(pohlad.moduly[2]?.popis).toBe(s('3 Zdravotechnika, predaj 2_522,74_€ bez DPH'))
    // Klimatizácie: nulový náklad → prirážka „—“, prázdny pruh
    const klima = pohlad.moduly[16]
    expect(klima && [eur(klima.predaj), pct(klima.prirazka), klima.sirka]).toEqual([s('0,00_€'), '—', '0.00%'])
  })

  it('pruhy podielov: najväčší modul 100 %, malý aspoň 1,5 % (Main:1447)', () => {
    expect(pohlad.moduly.find((r) => r.cislo === 13)?.sirka).toBe('100.00%')
    expect(pohlad.moduly.find((r) => r.cislo === 1)?.sirka).toBe('34.38%')
    expect(pohlad.moduly.find((r) => r.cislo === 6)?.sirka).toBe('1.50%')
    expect(sirkaPruhu('5', '0')).toBe('0.00%')
    expect(sirkaPruhu('0', '100')).toBe('0.00%')
  })

  it('mimo súčtu (E1) a vypnutý modul sú v tabuľke označené podľa dát', () => {
    expect(pohlad.moduly.find((r) => r.cislo === 9)?.poznamka).toBe(s('6_položiek mimo súčtu'))
    expect(pohlad.moduly.find((r) => r.cislo === 9)?.popis).toMatch(/bez DPH, 6\u00A0položiek mimo súčtu$/)
    expect(pohlad.moduly.find((r) => r.cislo === 3)?.poznamka).toBe('')
    const vypnuty = po(rozpocet, [{ typ: 'modul.uprav', modul: 'okna', zmeny: { zapnuty: false } }])
    const p = pohladZhrnutia(vypocitajZakazku(vypnuty), vypnuty.sadzbaDph)
    expect(p.moduly.find((r) => r.cislo === 7)).toMatchObject({ zapnuty: false, poznamka: 'Vypnutý', podiel: null, sirka: '0.00%' })
    expect(p.statistiky[0]?.pod).toBe(s('16_modulov + režijné náklady'))
  })

  it('prstenec: segmenty skupín s medzerou 1,6 a posunom (Main:1452), legenda so sumami', () => {
    expect(pohlad.skupiny.map((g) => [g.kluc, eur(g.predaj), pct(g.podiel)])).toEqual([
      ['stavba', s('16_912,81_€'), s('25,6_%')],
      ['povrchy', s('11_370,57_€'), s('17,2_%')],
      ['interier', s('36_027,83_€'), s('54,5_%')],
      ['rezia', s('1_820,00_€'), s('2,8_%')],
    ])
    const [prvy, druhy] = pohlad.skupiny
    expect(Number(prvy?.dlzka)).toBeCloseTo(Number(prvy?.podiel) * OBVOD_PRSTENCA - 1.6, 2)
    expect(prvy?.posun).toBe('0.000')
    expect(Number(druhy?.posun)).toBeCloseTo(-Number(prvy?.podiel) * OBVOD_PRSTENCA, 2)
    expect(segmentyPrstenca([null, '0'])).toEqual([
      { dlzka: '0.000', dash: `0.000 ${OBVOD_PRSTENCA.toFixed(3)}`, posun: '0.000' },
      { dlzka: '0.000', dash: `0.000 ${OBVOD_PRSTENCA.toFixed(3)}`, posun: '0.000' },
    ])
  })

  it('počet modulov so skloňovaním a bez réžie', () => {
    expect(textPoctuModulov(1, true)).toBe(s('1_modul + režijné náklady'))
    expect(textPoctuModulov(3, false)).toBe(s('3_moduly'))
  })
})

describe('DPH zákazky a prenesenie daňovej povinnosti (R21)', () => {
  it('prenesenie: DPH 0 %, suma s DPH = základ, poznámka s paragrafom', () => {
    const r = po(rozpocet, zmenaPrenesenia(rozpocet, true))
    const p = pohladZhrnutia(vypocitajZakazku(r), r.sadzbaDph)
    expect(p.prenesenie).toBe(true)
    expect(p.sadzbaDph).toBe('0 %')
    expect(p.sadzbaVPoli).toBe('23')
    expect(p.statistiky[1]).toMatchObject({ popis: 'DPH 0 %', pod: 'prenesenie daňovej povinnosti' })
    expect([eur(p.sucty.dph), eur(p.sucty.sDph)]).toEqual([s('0,00_€'), s('66_131,21_€')])
    expect(POZNAMKA_PRENESENIA).toContain(s('§_69 ods._12 písm._j) zákona č._222/2004 Z._z.'))
    expect(zmenaPrenesenia(r, true)).toEqual([])
  })

  it('zmena sadzby z poľa v % (čiarka, „%“), neplatná hodnota so slovenskou hláškou', () => {
    const z = zmenaSadzby(rozpocet, '20 %')
    expect(z).toEqual({ ok: true, operacie: [{ typ: 'rozpocet.uprav', zmeny: { sadzbaDph: '0.2' } }] })
    const r = po(rozpocet, z.ok ? z.operacie : [])
    const p = pohladZhrnutia(vypocitajZakazku(r), r.sadzbaDph)
    expect(p.sadzbaDph).toBe('20 %')
    expect(eur(p.sucty.sDph)).toBe(s('79_357,45_€'))
    expect(zmenaSadzby(rozpocet, '23')).toEqual({ ok: true, operacie: [] })
    expect(zmenaSadzby(rozpocet, '19,5')).toMatchObject({ ok: true, operacie: [{ zmeny: { sadzbaDph: '0.195' } }] })
    expect(zmenaSadzby(rozpocet, 'xx')).toEqual({ ok: false, chyba: 'Sadzba DPH musí byť číslo v percentách, napr. „23“.' })
    expect(zmenaSadzby(rozpocet, '')).toMatchObject({ ok: false })
    expect(zmenaSadzby(rozpocet, '-5')).toEqual({ ok: false, chyba: 'Sadzba DPH musí byť od 0 do 100 %.' })
    expect(zmenaSadzby(rozpocet, '120')).toEqual({ ok: false, chyba: 'Sadzba DPH musí byť od 0 do 100 %.' })
  })
})
