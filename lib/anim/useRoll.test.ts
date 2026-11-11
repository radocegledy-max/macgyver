import { describe, expect, it } from 'vitest'
import { eur, pct } from '@/lib/kalkulacia/format'
import { cisloZMedzihodnoty, PRAH_ZMENY, zaciatokPretocenia } from './useRoll'

describe('zaciatokPretocenia (Main:1097)', () => {
  it('prvé vykreslenie sa neanimuje, okrem nábehu', () => {
    expect(zaciatokPretocenia(null, 66131.21, null)).toBeNull()
    expect(zaciatokPretocenia(null, 66131.21, null, 0)).toBe(0)
  })

  it('zmena o viac než prah sa pretáča zo starého cieľa', () => {
    expect(zaciatokPretocenia(100, 200, null)).toBe(100)
    expect(zaciatokPretocenia(100, 100 + PRAH_ZMENY / 2, null)).toBeNull()
    expect(zaciatokPretocenia(100, 100 + PRAH_ZMENY * 3, null)).toBe(100)
  })

  it('počas bežiacej animácie pokračuje z aktuálnej medzihodnoty', () => {
    expect(zaciatokPretocenia(200, 300, 150)).toBe(150)
  })

  it('neplatné číslo sa nepretáča', () => {
    expect(zaciatokPretocenia(100, Number.NaN, null)).toBeNull()
  })
})

describe('cisloZMedzihodnoty – medzihodnota formátovaná enginom', () => {
  const NB = '\u00A0'
  it('number → desatinný reťazec, ktorý prijme eur/pct enginu', () => {
    expect(cisloZMedzihodnoty(66131.21)).toBe('66131.21')
    expect(eur(cisloZMedzihodnoty(33065.604999))).toBe(`33${NB}065,60${NB}€`)
    expect(eur(cisloZMedzihodnoty(1e-7))).toBe(`0,00${NB}€`)
    expect(eur(cisloZMedzihodnoty(1e21))).toBe(`1${NB}000${NB}000${NB}000${NB}000${NB}000${NB}000${NB}000,00${NB}€`)
    expect(pct(cisloZMedzihodnoty(0.19215))).toBe(`19,2${NB}%`)
  })

  it('nula, záporná nula a neplatné číslo → „0“', () => {
    expect(cisloZMedzihodnoty(0)).toBe('0')
    expect(cisloZMedzihodnoty(-0)).toBe('0')
    expect(cisloZMedzihodnoty(Number.NaN)).toBe('0')
    expect(cisloZMedzihodnoty(Number.POSITIVE_INFINITY)).toBe('0')
  })
})
