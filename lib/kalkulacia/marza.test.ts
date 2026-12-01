import Decimal from 'decimal.js'
import { describe, expect, it } from 'vitest'

import { marzaZPrirazky, prirazkaZMarze } from './marza'

describe('marža z prirážky (k25 R2)', () => {
  it('prirážka 25 % = marža 20 %, 10 % = 9,09 %, 0 = 0', () => {
    expect(marzaZPrirazky('0.25')).toBe('0.2')
    expect(new Decimal(marzaZPrirazky('0.1')!).toDecimalPlaces(4).toFixed()).toBe('0.0909')
    expect(marzaZPrirazky('0')).toBe('0')
    expect(marzaZPrirazky(new Decimal('1'))).toBe('0.5')
  })

  it('prirážka −100 % nemá maržu', () => {
    expect(marzaZPrirazky('-1')).toBeNull()
  })

  it('opačný smer: marža 20 % = prirážka 25 %, marža 100 % a viac nemá prirážku', () => {
    expect(prirazkaZMarze('0.2')).toBe('0.25')
    expect(prirazkaZMarze('0')).toBe('0')
    expect(prirazkaZMarze('1')).toBeNull()
    expect(prirazkaZMarze('1.5')).toBeNull()
  })

  it('tam a späť dá to isté', () => {
    for (const p of ['0.05', '0.1', '0.2', '0.35', '1.5']) {
      expect(new Decimal(prirazkaZMarze(marzaZPrirazky(p)!)!).toDecimalPlaces(20).toFixed()).toBe(new Decimal(p).toFixed())
    }
  })
})
