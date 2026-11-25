import { describe, expect, it } from 'vitest'
import { vytvorVzorovuZakazku, importujExcel } from '@/lib/import'
import { citajSubor } from '@/lib/testy/data'
import { popisZakazky, udajeShelluZRozpoctu } from './shell'

describe('údaje shellu', () => {
  it('súčty vzorovej zákazky z enginu = zlaté hodnoty', async () => {
    const { rozpocet } = await importujExcel(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))
    const udaje = udajeShelluZRozpoctu('VZOR – s klimatizáciami', 1, vytvorVzorovuZakazku(rozpocet))
    expect(udaje).toEqual({
      zakazka: { nazov: 'VZOR – s klimatizáciami', verzia: 1 },
      sumy: { bezDph: '66131.21', sDph: '81341.39', zisk: '10659.20', platitelDph: true },
    })
    expect(popisZakazky(udaje.zakazka)).toBe('VZOR – s klimatizáciami · verzia 1')
    // firma zákazky nie je platiteľ DPH (kolo k10): bez DPH = celá suma
    const neplatitel = udajeShelluZRozpoctu('VZOR', 1, vytvorVzorovuZakazku(rozpocet), null, false)
    expect(neplatitel.sumy).toEqual({ bezDph: '66131.21', sDph: '66131.21', zisk: '10659.20', platitelDph: false })
  })

  it('bez zákazky je popis prázdny', () => {
    expect(popisZakazky(null)).toBe('')
  })

  it('verzia iba na čítanie má v popise označenie (odoslaná, staršia verzia)', async () => {
    const { rozpocet } = await importujExcel(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))
    const udaje = udajeShelluZRozpoctu('Byt', 2, vytvorVzorovuZakazku(rozpocet), 'odoslaná')
    expect(udaje.zakazka).toEqual({ nazov: 'Byt', verzia: 2, oznacenie: 'odoslaná' })
    expect(popisZakazky(udaje.zakazka)).toBe('Byt · verzia 2 · odoslaná')
  })
})
