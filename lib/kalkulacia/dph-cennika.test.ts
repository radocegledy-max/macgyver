import Decimal from 'decimal.js'
import { describe, expect, it } from 'vitest'

import { PRAVIDLA_CISEL } from '@/lib/operacie/cisla'
import { cenaBezDph, cenaBezDphN, delitelDph, MIEST_CENY_CENNIKA } from './dph-cennika'

describe('cenníková cena s DPH → bez DPH (k25 R1)', () => {
  it('ceny zadávateľa pri 23 %: 4,10 → 3,3333, 14,19 → 11,5366, 7,20 → 5,8537', () => {
    expect(cenaBezDph('4.1', '0.23')).toBe('3.3333')
    expect(cenaBezDph('14.19', '0.23')).toBe('11.5366')
    expect(cenaBezDph('7.2', '0.23')).toBe('5.8537')
    expect(cenaBezDph('1.07', '0.23')).toBe('0.8699')
  })

  it('zaokrúhlenie na 4 desatinné miesta ROUND_HALF_UP (aj polovica nahor)', () => {
    // 12,30 ÷ 1,23 = 10 presne
    expect(cenaBezDph('12.3', '0.23')).toBe('10')
    // 0,00005 ÷ 1 = 0,00005 → 0,0001 (polovica nahor)
    expect(cenaBezDph('0.00005', '0')).toBe('0.0001')
    // 1 ÷ 1,2 = 0,83333… → 0,8333
    expect(cenaBezDph('1', '0.2')).toBe('0.8333')
    // 5 ÷ 1,2 = 4,16666… → 4,1667
    expect(cenaBezDph('5', '0.2')).toBe('4.1667')
  })

  it('cena 0 je 0, sadzba 0 nechá cenu (na 4 miesta)', () => {
    expect(cenaBezDph('0', '0.23')).toBe('0')
    expect(cenaBezDph('4.1', '0')).toBe('4.1')
    expect(cenaBezDph('4.123456', '0')).toBe('4.1235')
  })

  it('sadzba 20 % a vstup ako Decimal', () => {
    expect(cenaBezDph('120', '0.2')).toBe('100')
    expect(cenaBezDph(new Decimal('4.10'), new Decimal('0.23'))).toBe('3.3333')
  })

  it('deliteľ = 1 + sadzba', () => {
    expect(delitelDph('0.23')).toBe('1.23')
    expect(delitelDph('0')).toBe('1')
    expect(delitelDph(new Decimal('0.2'))).toBe('1.2')
  })

  it('voliteľná cena: null ostane null', () => {
    expect(cenaBezDphN(null, '0.23')).toBeNull()
    expect(cenaBezDphN('4.1', '0.23')).toBe('3.3333')
  })

  it('presnosť cenníka je tá istá ako presnosť ceny v operáciách a v DB', () => {
    expect(MIEST_CENY_CENNIKA).toBe(PRAVIDLA_CISEL.cena.miest)
  })
})
