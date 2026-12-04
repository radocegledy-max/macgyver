import { describe, expect, it } from 'vitest'
import { PREDVOLENE_PROFESIE, vzorovyHarmonogramInterier } from '@/lib/harmonogram'
import { htmlHarmonogramu } from './harmonogram'

describe('HTML šablóna PDF harmonogramu (A4 na šírku po mesiacoch)', () => {
  it('vykreslí FEBRUÁR a MAREC 2027 ako dve strany A4 na šírku s farbami profesií a poznámkou o zameraní', () => {
    const html = htmlHarmonogramu({
      cisloZakazky: '2027-001',
      nazovZakazky: 'Rekonštrukcia interiéru detskej izby',
      klient: 'Byt č.23, 3NP',
      adresa: 'Košická 22, Bratislava',
      firmaNazov: 'Správcovia s.r.o.',
      harmonogram: vzorovyHarmonogramInterier('2027-02-22'),
      profesie: PREDVOLENE_PROFESIE,
    })

    expect(html).toContain('@page { size: A4 landscape;')
    expect(html).toContain('FEBRUÁR')
    expect(html).toContain('MAREC')
    expect(html).toContain('HARMONOGRAM')
    expect(html).toContain('PRÁC A DODÁVOK')
    expect(html).toContain('PREVZATIE STAVBY')
    expect(html).toContain('ODOVZDANIE DIELA')
    expect(html).toContain('ELEKTRIKÁRI')
    expect(html).toContain('STAVBÁRI')
    expect(html).toContain('TAPETÁRI')
    expect(html).toContain('STOLÁRI')
    expect(html).toContain('Strana 1 z 2')
    expect(html).toContain('Strana 2 z 2')
    expect(html).toContain('50. kalendárnom týždni 2026')
    expect(html).not.toContain('<script')
  })
})
