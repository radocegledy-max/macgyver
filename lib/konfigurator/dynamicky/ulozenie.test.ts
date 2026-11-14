import { describe, expect, it } from 'vitest'
import { vstupUlozeniaDoSpravySchema } from './ulozenie'

const spolocne = { modul: 'stavba-praca', verziaId: '00000000-0000-4000-8000-000000000001' }

describe('vstup „Uložiť do Správy“', () => {
  it('cena, voľba a vlastná práca prejdú; neplatné kľúče, prázdny názov a neznámy druh nie', () => {
    const ok = (x: unknown) => vstupUlozeniaDoSpravySchema.safeParse(x).success
    expect(ok({ ...spolocne, druh: 'cena', kluc: 'dlazba.format.x-90', predajMj: '50', nakupMj: '41.6667' })).toBe(true)
    expect(ok({ ...spolocne, druh: 'cena', kluc: 'dlazba/spar', predajMj: '4', nakupMj: null })).toBe(true)
    expect(ok({ ...spolocne, druh: 'cena', kluc: 'zly kluc', predajMj: '4', nakupMj: null })).toBe(false)
    const volba = { ...spolocne, druh: 'volba', dlazdica: 'dlazba', parameter: 'format', volba: 'x-1', nazov: '90 × 90', rozmer: { a: '90', b: '90' }, percento: null, vyska: null, predajMj: null, nakupMj: null }
    expect(ok(volba)).toBe(true)
    expect(ok({ ...volba, nazov: '  ' })).toBe(false)
    const praca = { ...spolocne, druh: 'dlazdica', vlastnaDlazdica: 'x-2', krok: 'zaver', nazov: 'Tapetovanie', mj: 'm²', zdroj: { velicina: 'steny' }, katalog: null, predajMj: '12', nakupMj: '10' }
    expect(ok(praca)).toBe(true)
    expect(ok({ ...praca, mj: '' })).toBe(false)
    expect(ok({ ...praca, druh: 'iny' })).toBe(false)
  })
})
