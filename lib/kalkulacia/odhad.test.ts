import { describe, expect, it } from 'vitest'

import { odhadZCasti, porovnanieSRozpoctom } from './odhad'

describe('odhad sumy z častí po konfigurátoroch', () => {
  it('stred = základ a suma s DPH súčtu nezaokrúhlených častí; spodok a vrch na centy', () => {
    // súčet 10 000,004 + 1 234,5 = 11 234,504 → 11 234,50 €; s DPH 23 % 13 818,43992 → 13 818,44 €
    const o = odhadZCasti(
      [
        { stred: '10000.004', spodok: '8000', vrch: '13000' },
        { stred: '1234.5', spodok: '1000', vrch: '1500' },
      ],
      '0.23',
      '15',
    )
    // rozpätie 9 000 – 14 500 je širšie ako ± 15 % – ostáva; rozptyl = (14 500 − 9 000) / 2 / 11 234,50 = 24,5 %
    expect(o).toEqual({ bezDph: '11234.50', sDph: '13818.44', rozptylPercent: '24.5', min: '9000', max: '14500' })
  })

  it('užšie rozpätie sa rozšíri na najmenší rozptyl okolo stredu (spodok aj vrch)', () => {
    const o = odhadZCasti([{ stred: '1000', spodok: '990', vrch: '1010' }], '0.2', '10')
    expect(o).toEqual({ bezDph: '1000.00', sDph: '1200.00', rozptylPercent: '10', min: '900', max: '1100' })
  })

  it('bez častí alebo so stredom 0: nulový odhad bez rozptylu', () => {
    expect(odhadZCasti([], '0.23', '15')).toEqual({ bezDph: '0.00', sDph: '0.00', rozptylPercent: '0', min: '0', max: '0' })
    expect(odhadZCasti([{ stred: '0', spodok: '0', vrch: '0' }], '0', '15')).toMatchObject({ bezDph: '0.00', rozptylPercent: '0' })
  })

  it('porovnanie s rozpočtom klienta: nad o viac ako 5 %, pod o viac ako 15 %, inak v rozpočte', () => {
    expect(porovnanieSRozpoctom('1000', null)).toBeNull()
    expect(porovnanieSRozpoctom('1050.01', '1000')).toBe('nad')
    expect(porovnanieSRozpoctom('1050', '1000')).toBe('v-rozpocte')
    expect(porovnanieSRozpoctom('850', '1000')).toBe('v-rozpocte')
    expect(porovnanieSRozpoctom('849.99', '1000')).toBe('pod')
  })
})
