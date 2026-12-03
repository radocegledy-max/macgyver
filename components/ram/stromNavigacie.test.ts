import { describe, expect, it } from 'vitest'
import { KLUCOVE_SLOVA_MENU, tokenyHladania, zhodaVHladani, zlozHladanie } from './stromNavigacie'

describe('stromNavigacie (Geppetto vyhľadávanie v bočnom menu a Správe)', () => {
  it('odstráni slovenskú diakritiku a zjednotí veľkosť písmen', () => {
    expect(zlozHladanie('  Číselník Firiem & Prirážky  ')).toBe('ciselnik firiem & prirazky')
  })

  it('vyžaduje zhodu všetkých hľadaných slov bez ohľadu na diakritiku', () => {
    const tokeny = tokenyHladania('dodavatel pdf')
    expect(zhodaVHladani(`Firmy a ponuka ${KLUCOVE_SLOVA_MENU.firma}`, tokeny)).toBe(true)
    expect(zhodaVHladani(`Položky a ceny ${KLUCOVE_SLOVA_MENU.cennik}`, tokeny)).toBe(false)
  })

  it('prázdny dopyt zhoduje každú položku', () => {
    expect(zhodaVHladani('Cenník', tokenyHladania('   '))).toBe(true)
  })
})
