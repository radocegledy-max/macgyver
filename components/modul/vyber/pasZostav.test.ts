import { describe, expect, it } from 'vitest'
import { kartyVDvochRiadkoch, vetaPasu } from './pasZostav'

describe('pás zostáv', () => {
  it('dva riadky kariet podľa šírky zoznamu (karta 224 px, medzera 8 px), aspoň jedna v riadku', () => {
    expect(kartyVDvochRiadkoch(636)).toBe(4) // stredný stĺpec pri 1440 px: 2 v riadku
    expect(kartyVDvochRiadkoch(688)).toBe(6) // presne 3 × 224 + 2 × 8
    expect(kartyVDvochRiadkoch(687)).toBe(4)
    expect(kartyVDvochRiadkoch(1200)).toBe(10)
    expect(kartyVDvochRiadkoch(100)).toBe(2)
  })

  it('veta: prázdny konfigurátor, zostavy kroku prvé, iba jedna skupina', () => {
    expect(vetaPasu(true, 0, 6)).toBe('Hotové sady položiek. Začnite hotovou zostavou alebo vyberajte položky jednotlivo.')
    expect(vetaPasu(false, 1, 3)).toBe('Hotové sady položiek – najprv tie pre tento krok. Klikom uvidíte, čo obsahujú, a vyberiete, čo pridať.')
    expect(vetaPasu(false, 0, 3)).toBe('Hotové sady položiek – klikom uvidíte, čo obsahujú, a vyberiete, čo pridať.')
    expect(vetaPasu(false, 2, 0)).toBe('Hotové sady položiek – klikom uvidíte, čo obsahujú, a vyberiete, čo pridať.')
  })
})
