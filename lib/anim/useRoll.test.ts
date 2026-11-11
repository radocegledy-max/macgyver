import { describe, expect, it } from 'vitest'
import { PRAH_ZMENY, zaciatokPretocenia } from './useRoll'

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
