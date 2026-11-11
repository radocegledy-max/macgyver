import { describe, expect, it } from 'vitest'
import { nacitajShell, popisZakazky } from './shell'

describe('nacitajShell', () => {
  it('vzorová zákazka z dizajnu so zlatými súčtami', async () => {
    const udaje = await nacitajShell()
    expect(udaje).toEqual({
      zakazka: { nazov: 'VZOR – s klimatizáciami', verzia: 1 },
      sumy: { bezDph: '66131.21', sDph: '81341.39', zisk: '10659.20' },
    })
    expect(popisZakazky(udaje.zakazka)).toBe('VZOR – s klimatizáciami · verzia 1')
  })

  it('každé volanie vráti vlastnú kópiu', async () => {
    const a = await nacitajShell()
    a.sumy.bezDph = '0'
    expect((await nacitajShell()).sumy.bezDph).toBe('66131.21')
  })
})
