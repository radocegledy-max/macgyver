import { describe, expect, it } from 'vitest'

import { harokTestu } from '@/lib/testy/zosit'

import { jeKonstVzorec, odkazy, pokrytie, vyhodnotKonstVzorec } from './vzorce'

describe('vzorce Excelu', () => {
  it('vzorec z konštánt', () => {
    expect(jeKonstVzorec('=3.426+2.934')).toBe(true)
    expect(jeKonstVzorec('=65.83+2*4.81')).toBe(true)
    expect(jeKonstVzorec('=F7*1.2')).toBe(false)
    expect(jeKonstVzorec('12')).toBe(false)
    expect(jeKonstVzorec(null)).toBe(false)
    expect(vyhodnotKonstVzorec('=3.426+2.934')).toBe('6.36')
    expect(vyhodnotKonstVzorec('=21.2664+3.2664')).toBe('24.5328')
    expect(vyhodnotKonstVzorec('=1/0')).toBeNull()
  })

  it('odkazy: rozsahy, jednotlivé bunky, $, odkazy na iný hárok sa ignorujú', () => {
    expect(odkazy('=SUM(G3+G14)')).toEqual([
      { stlpec: 'G', riadok: 3 },
      { stlpec: 'G', riadok: 14 },
    ])
    expect(odkazy('=SUM($K$30:K32)+K35')).toEqual([
      { stlpec: 'K', riadok: 30 },
      { stlpec: 'K', riadok: 31 },
      { stlpec: 'K', riadok: 32 },
      { stlpec: 'K', riadok: 35 },
    ])
    expect(odkazy('=I97*Zhrnutie!$H$3')).toEqual([{ stlpec: 'I', riadok: 97 }])
    expect(odkazy("='Svietidlá '!L37+LOG10(2)")).toEqual([])
  })

  it('pokrytie súčtu rekurzívne cez súčty sekcií, s násobnosťou a obmedzenou hĺbkou', () => {
    const h = harokTestu('X', {
      bunky: {
        G3: { f: '=SUM(G5:G6)' },
        G10: { f: '=G3+G5+H6+G11' },
        G11: { f: '=G11' },
      },
    })
    expect([...pokrytie(h, 'G', 10, new Set([5, 6]))]).toEqual([
      [5, 2],
      [6, 1],
    ])
    expect(pokrytie(h, 'G', 99, new Set([5]))).toEqual(new Map())
  })
})
