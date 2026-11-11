import { describe, expect, it } from 'vitest'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { nacitajAktivnyRozpocet } from './rozpocet'

describe('nacitajAktivnyRozpocet (dočasne vzorová zákazka z Excelu)', () => {
  it('vráti vzorovú zákazku so zlatými súčtami', async () => {
    const a = await nacitajAktivnyRozpocet()
    const v = vypocitajZakazku(a.rozpocet)
    expect(a.rozpocet.moduly).toHaveLength(18)
    expect(v.predaj.zaokruhlene).toBe('66131.21')
    expect(v.dph.sDph).toBe('81341.39')
    expect(v.zisk.zaokruhlene).toBe('10659.20')
  })

  it('každé volanie vráti vlastnú kópiu', async () => {
    const [a, b] = await Promise.all([nacitajAktivnyRozpocet(), nacitajAktivnyRozpocet()])
    expect(a.rozpocet).not.toBe(b.rozpocet)
    expect(a.rozpocet).toEqual(b.rozpocet)
  })
})
