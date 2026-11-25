import Decimal from 'decimal.js'
import { describe, expect, it } from 'vitest'

import { efektivnaSadzba, vypocitajDph, vypocitajSplatky } from './dph'

describe('DPH (ANALYZA R4)', () => {
  it('Stavba: základ 8 893,58 €, s DPH 10 939,11 €, DPH = s DPH − základ = 2 045,53 €', () => {
    expect(vypocitajDph('8893.583232', '0.23')).toEqual({
      zaklad: '8893.58',
      dph: '2045.53',
      sDph: '10939.11',
      sDphPresne: '10939.10737536',
      sadzba: '0.23',
    })
  })

  it('prijme aj Decimal; sadzba 0 pri prenesení daňovej povinnosti', () => {
    expect(vypocitajDph(new Decimal('100.005'), '0').dph).toBe('0.00')
    expect(vypocitajDph(new Decimal('100.005'), '0').sDph).toBe('100.01')
    expect(efektivnaSadzba('0.23', true)).toBe('0')
    expect(efektivnaSadzba('0.230', false)).toBe('0.23')
    // neplatiteľ DPH (kolo k10): 0 bez ohľadu na sadzbu a prenesenie
    expect(efektivnaSadzba('0.23', false, false)).toBe('0')
    expect(efektivnaSadzba('0.23', true, false)).toBe('0')
    expect(efektivnaSadzba('0.23', false, true)).toBe('0.23')
  })
})

describe('splátky (ANALYZA R3)', () => {
  const STAVBA = '10939.10737536'

  it('50 % + 50 %: prvá z nezaokrúhlenej sumy s DPH, posledná zvyšok → 5 469,55 + 5 469,56 €', () => {
    const v = vypocitajSplatky(
      [
        { podiel: '0.5', udalost: 'po podpise ZoD' },
        { podiel: '0.5', udalost: 'po ukončení prác a podpise preberacieho protokolu' },
      ],
      STAVBA,
    )
    expect(v).toEqual({
      splatky: [
        { podiel: '0.5', udalost: 'po podpise ZoD', suma: '5469.55', zvysok: false },
        { podiel: '0.5', udalost: 'po ukončení prác a podpise preberacieho protokolu', suma: '5469.56', zvysok: true },
      ],
      sucetPodielov: '1',
      ok: true,
      chyba: null,
    })
  })

  it('súčet podielov ≠ 100 %: chyba v znení dizajnu a posledná splátka nie je zvyšok', () => {
    const v = vypocitajSplatky(
      [
        { podiel: '0.4', udalost: 'a' },
        { podiel: '0.5', udalost: 'b' },
      ],
      STAVBA,
    )
    expect(v.ok).toBe(false)
    expect(v.chyba).toBe('Súčet splátok je 90 %, musí byť 100 %.')
    expect(v.splatky.map((s) => [s.suma, s.zvysok])).toEqual([
      ['4375.64', false],
      ['5469.55', false],
    ])
    expect(vypocitajSplatky([{ podiel: '0.333', udalost: 'a' }, { podiel: '0.333', udalost: 'b' }], STAVBA).chyba).toBe(
      'Súčet splátok je 66,6 %, musí byť 100 %.',
    )
    expect(vypocitajSplatky([], STAVBA)).toEqual({ splatky: [], sucetPodielov: '0', ok: false, chyba: 'Súčet splátok je 0 %, musí byť 100 %.' })
  })

  it('tri splátky 50 / 45 / 5 % sedia na cent so sumou s DPH', () => {
    const v = vypocitajSplatky(
      [
        { podiel: '0.5', udalost: 'po podpise ZoD' },
        { podiel: '0.45', udalost: 'pred montážou' },
        { podiel: '0.05', udalost: 'po montáži' },
      ],
      '31815.24',
    )
    expect(v.splatky.map((s) => s.suma)).toEqual(['15907.62', '14316.86', '1590.76'])
    expect(v.splatky.reduce((a, s) => a.plus(s.suma), new Decimal(0)).toFixed(2)).toBe('31815.24')
  })
})
