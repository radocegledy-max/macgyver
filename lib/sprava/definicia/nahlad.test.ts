import { describe, expect, it } from 'vitest'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { Dlazdica, SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01, miestnostiVzoru, snimka01 } from '@/lib/testy/konfigurator'
import { cenaDlazdice, miestnostiNahladu, nahladStartu } from './nahlad'
import { miestoDlazdice } from './upravy'

const def = definicia01()
const dl = (id: string) => miestoDlazdice(def, id)?.dlazdica as Dlazdica
const k = { ceny: snimka01(), prirazka: '0.2', texty: def.texty }

describe('cena na karte dlaždice (ako v zákazke)', () => {
  it('pevná cena, „od“ pri voľbách s rôznou cenou, bez ceny', () => {
    expect(cenaDlazdice(dl('omietka'), k).text).toBe('4,80\u00a0€ / m²')
    expect(cenaDlazdice(dl('parapety'), k)).toMatchObject({ text: '60,00\u00a0€ / ks', bezCeny: false })
    expect(cenaDlazdice(dl('dlazba'), k).text).toMatch(/^od \d+,\d{2}\u00a0€ \/ m²$/)
    expect(cenaDlazdice(dl('vzt'), k)).toMatchObject({ text: 'bez ceny', bezCeny: true })
  })

  it('príklad (cena zo seedu) = štítok', () => {
    const snimka = snimka01()
    const ceny = Object.fromEntries(Object.entries(snimka).map(([id, s]) => [id, { ...s, priklad: true }]))
    expect(cenaDlazdice(dl('omietka'), { ...k, ceny }).priklad).toBe(true)
  })
})

describe('rýchly štart na šablóne miestností', () => {
  it('miestnosti náhľadu: „v novej zákazke“, inak všetky s rozmermi', () => {
    const s = (nazov: string, x: Partial<SablonaMiestnosti> = {}): SablonaMiestnosti => ({ id: nazov, kod: nazov, nazov, poradie: 1, dlzka: '3', sirka: '2', dvere: 1, okna: 0, znacky: [], vNovejZakazke: false, ...x })
    expect(miestnostiNahladu([s('A'), s('B', { dlzka: null }), s('C')]).map((m) => m.kod)).toEqual(['A', 'C'])
    expect(miestnostiNahladu([s('A'), s('B', { vNovejZakazke: true })]).map((m) => [m.kod, m.poradie])).toEqual([['B', 1]])
  })

  it('Kompletná rekonštrukcia na 7 miestnostiach ukážky: 30 riadkov, 2 bez ceny, 11 478,86 €', () => {
    const n = nahladStartu(def, def.rychleStarty[0]!, { ceny: snimka01(), prirazka: '0.2', miestnosti: miestnostiVzoru(), vypocet: VYCHODZI_VYPOCET_MIESTNOSTI })
    expect(n).toMatchObject({ pocetRiadkov: 30, bezCeny: 2 })
    expect(n.predaj.zaokruhlene).toBe('11478.86')
  })
})
