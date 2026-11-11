import { describe, expect, it } from 'vitest'
import { vytvorVzorovuZakazku, importujExcel } from '@/lib/import'
import { citajSubor } from '@/lib/testy/data'
import { eur } from './format'
import { popisZakazky, udajeShelluZRozpoctu } from './shell'

const NB = '\u00a0'

describe('eur (dočasné formátovanie shellu)', () => {
  it('sk-SK, 2 desatinné miesta, U+00A0 v tisícoch aj pred €', () => {
    expect(eur('66131.21')).toBe(`66${NB}131,21${NB}€`)
    expect(eur('81341.39')).toBe(`81${NB}341,39${NB}€`)
    expect(eur('10659.20')).toBe(`10${NB}659,20${NB}€`)
    expect(eur(0)).toBe(`0,00${NB}€`)
    expect(eur(8893.583232)).toBe(`8${NB}893,58${NB}€`)
    expect(eur('-126')).toBe(`-126,00${NB}€`)
  })
})

describe('údaje shellu', () => {
  it('súčty vzorovej zákazky z enginu = zlaté hodnoty', async () => {
    const { rozpocet } = await importujExcel(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))
    const udaje = udajeShelluZRozpoctu('VZOR – s klimatizáciami', 1, vytvorVzorovuZakazku(rozpocet))
    expect(udaje).toEqual({
      zakazka: { nazov: 'VZOR – s klimatizáciami', verzia: 1 },
      sumy: { bezDph: '66131.21', sDph: '81341.39', zisk: '10659.20' },
    })
    expect(popisZakazky(udaje.zakazka)).toBe('VZOR – s klimatizáciami · verzia 1')
  })

  it('bez zákazky je popis prázdny', () => {
    expect(popisZakazky(null)).toBe('')
  })
})
