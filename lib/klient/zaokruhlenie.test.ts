import { describe, expect, it } from 'vitest'
import { rozpocitajCenty } from './zaokruhlenie'

describe('rozpočítanie súm na centy (najväčšie zvyšky)', () => {
  it('ak súčet samostatne zaokrúhlených riadkov sedí, výsledok je ROUND_HALF_UP', () => {
    expect(rozpocitajCenty(['222', '120', '67.2', '349.44', '24', '36'], '818.64')).toEqual([
      '222.00',
      '120.00',
      '67.20',
      '349.44',
      '24.00',
      '36.00',
    ])
    expect(rozpocitajCenty(['69.888', '285.484224'], '355.37')).toEqual(['69.89', '285.48'])
  })

  it('chýbajúci cent dostane riadok s najväčším zvyškom, pri zhode skorší', () => {
    // 3 × 0,333… = 1,00 → samostatne 0,33 + 0,33 + 0,33 = 0,99
    expect(rozpocitajCenty(['0.3333', '0.3333', '0.3334'], '1.00')).toEqual(['0.33', '0.33', '0.34'])
    expect(rozpocitajCenty(['0.335', '0.335', '0.33'], '1.00')).toEqual(['0.34', '0.33', '0.33'])
    // nadbytočný cent: 0,005 + 0,005 = 0,01 (samostatne 0,01 + 0,01 = 0,02)
    expect(rozpocitajCenty(['0.005', '0.005'], '0.01')).toEqual(['0.01', '0.00'])
  })

  it('záporné hodnoty, prázdny zoznam a cieľ, ktorý so súčtom nesedí', () => {
    expect(rozpocitajCenty(['-1.005', '2.005'], '1.00')).toEqual(['-1.00', '2.00'])
    expect(rozpocitajCenty([], '0.00')).toEqual([])
    // cieľ mimo rozsahu (chyba v dátach) → samostatné zaokrúhlenie
    expect(rozpocitajCenty(['1.004', '1.004'], '5.00')).toEqual(['1.00', '1.00'])
    expect(rozpocitajCenty(['1.004'], '1.005')).toEqual(['1.00'])
  })
})
