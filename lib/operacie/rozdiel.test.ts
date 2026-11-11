import { describe, expect, it } from 'vitest'

import type { Rozpocet, VysledokZakazky } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { malyRozpocet, vzorovaZakazka } from '@/lib/testy/operacie'

import { cielovaPrirazka, novaPolozka } from './bunka'
import { rozdielDavky } from './rozdiel'
import type { Operacia } from './typy'

const S = 'stavba-praca'
const VZOR = vzorovaZakazka()
const M = malyRozpocet()

function rozdiel(r: Rozpocet, ops: Operacia[], moznosti = {}) {
  const v = rozdielDavky(r, ops, moznosti)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v
}

describe('rozdiel dávky', () => {
  it('príkaz cieľ 9 000 €: prirážka 20 % → 21,44 %, predaj 8 893,58 € → 9 000,00 € (+106,42 €)', () => {
    const c = cielovaPrirazka(VZOR, S, { typ: 'predaj', hodnota: '9000' })
    if (!c.ok) throw new Error(c.chyba)
    const v = rozdiel(VZOR, c.operacie)
    expect(v.rozdiel.entity).toEqual([
      { kluc: `modul:${S}`, typ: 'modul', druh: 'zmenena', modul: S, nazov: 'Stavba – práca', polia: [{ pole: 'prirazka', stara: '0.2', nova: '0.2143586807' }] },
    ])
    expect(v.rozdiel.moduly).toEqual([
      {
        kod: S,
        nazov: 'Stavba – práca',
        pred: { naklad: '7411.32', predaj: '8893.58', zisk: '1482.26', prirazka: '0.2', marza: expect.any(String) },
        po: { naklad: '7411.32', predaj: '9000.00', zisk: '1588.68', prirazka: expect.any(String), marza: expect.any(String) },
        rozdiel: { naklad: '0.00', predaj: '106.42', zisk: '106.42' },
        prirazkaModulu: { pred: '0.2', po: '0.2143586807' },
        bezCeny: { pred: 4, po: 4 },
        zapnuty: { pred: true, po: true },
        sDph: { pred: '10939.11', po: '11070.00' },
      },
    ])
    expect(v.rozdiel.polozky).toHaveLength(47)
    expect(v.rozdiel.zakazka).toMatchObject({
      pred: { predaj: '66131.21' },
      // zákazka sa sčíta z nezaokrúhlených modulov (8 893,5832… → 8 999,99999…), preto +106,41 €
      po: { predaj: '66237.62' },
      rozdiel: { predaj: '106.41', naklad: '0.00', zisk: '106.42' },
      sDph: { pred: '81341.39', po: expect.any(String) },
      dph: { pred: '15210.18', po: expect.any(String) },
    })
    // stav sa nezmenil, výsledok nesie nový stav aj inverziu
    expect(v.rozpocet.moduly[0]?.prirazka).toBe('0.2143586807')
    expect(VZOR.moduly[0]?.prirazka).toBe('0.2')
    expect(v.inverzne).toEqual([{ typ: 'modul.uprav', modul: S, zmeny: { prirazka: '0.2' } }])
  })

  it('pridaná, odstránená a presunutá položka; sekcia; výmera; rozpočet', () => {
    const v = rozdiel(M, [
      { typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's3', polozka: novaPolozka('n1', { predmet: 'Nová', mnozstvo: '2', nakupMj: '5' }) },
      { typ: 'polozka.odstran', modul: 'm2', id: 'x1' },
      { typ: 'polozka.presun', modul: 'm1', id: 'p1', sekciaId: 's2' },
      { typ: 'sekcia.uprav', modul: 'm1', id: 's2', zmeny: { nazov: 'Iná' } },
      { typ: 'vymera.uprav', kod: 'a', zmeny: { hodnota: '12' } },
      { typ: 'rozpocet.uprav', zmeny: { prenesenieDanovejPovinnosti: true } },
      { typ: 'vymera.pridaj', vymera: { kod: 'd', nazov: 'Výmera D', mj: 'm2', hodnota: '1', vyraz: null } },
      { typ: 'vymera.odstran', kod: 'c' },
    ])
    expect(v.rozdiel.entity.map((e) => [e.kluc, e.druh, e.modul, e.nazov, e.polia.map((p) => p.pole)])).toEqual([
      ['polozka:n1', 'pridana', 'm1', 'Nová', []],
      ['polozka:x1', 'odstranena', 'm2', 'X1', []],
      ['polozka:p1', 'zmenena', 'm1', 'P1', ['sekciaId', 'poradie']],
      ['sekcia:s2', 'zmenena', 'm1', 'Iná', ['nazov']],
      ['vymera:a', 'zmenena', null, 'Výmera A', ['hodnota']],
      ['rozpocet', 'zmenena', null, 'Zákazka', ['prenesenieDanovejPovinnosti']],
      ['vymera:d', 'pridana', null, 'Výmera D', []],
      ['vymera:c', 'odstranena', null, 'Výmera C', []],
    ])
    expect(v.rozdiel.polozky.map((p) => [p.id, p.pred?.predaj ?? null, p.po?.predaj ?? null, p.rozdiel.predaj])).toEqual([
      ['q1', '120', '144', '24'],
      ['n1', null, '12', '12'],
      ['x1', '24', null, '-24'],
    ])
    expect(v.rozdiel.moduly.map((m) => [m.kod, m.rozdiel.predaj, m.sDph])).toEqual([
      // m1: 174 € → 210 € (+12 nová, +24 väzba na „a“); prenesenie daňovej povinnosti → s DPH = bez DPH
      ['m1', '36.00', { pred: '214.02', po: '210.00' }],
      ['m2', '-24.00', { pred: '29.52', po: '0.00' }],
    ])
    expect(v.rozdiel.zakazka.dph).toEqual({ pred: '45.54', po: '0.00' })
  })

  it('pridaná a v tej istej dávke odstránená položka sa nezobrazí; zmena bez vplyvu na súčty', () => {
    const v = rozdiel(M, [
      { typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's1', polozka: novaPolozka('n1') },
      { typ: 'polozka.odstran', modul: 'm1', id: 'n1' },
      { typ: 'modul.uprav', modul: 'm2', zmeny: { poznamky: ['Text.'] } },
    ])
    expect(v.rozdiel.entity.map((e) => e.kluc)).toEqual(['modul:m2'])
    expect(v.rozdiel.polozky).toEqual([])
    expect(v.rozdiel.moduly.map((m) => [m.kod, m.rozdiel])).toEqual([['m2', { naklad: '0.00', predaj: '0.00', zisk: '0.00' }]])
  })

  it('dávka bez zmeny: rovnaký výsledok pred aj po; zapamätaný výpočet sa použije', () => {
    let pocet = 0
    const pamat = new Map<Rozpocet, VysledokZakazky>()
    const vypocitaj = (r: Rozpocet) => {
      pocet++
      const v = pamat.get(r) ?? vypocitajZakazku(r)
      pamat.set(r, v)
      return v
    }
    const v = rozdiel(M, [{ typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: '2' } }], { vypocitaj })
    expect([v.rozpocet, v.rozdiel.entity, v.rozdiel.polozky, v.rozdiel.moduly, pocet]).toEqual([M, [], [], [], 1])
  })

  it('minimálna prirážka sa odovzdá enginu; chybná dávka vráti chybu', () => {
    const v = rozdiel(M, [{ typ: 'modul.uprav', modul: 'm1', zmeny: { prirazka: '0.05' } }], { minimalnaPrirazka: '0.1' })
    expect(v.rozdiel.moduly[0]?.po.prirazka).not.toBeNull()
    expect(rozdielDavky(M, [{ typ: 'polozka.odstran', modul: 'm1', id: 'zz' }])).toMatchObject({ ok: false, chyba: { kod: 'neexistuje' } })
  })
})
