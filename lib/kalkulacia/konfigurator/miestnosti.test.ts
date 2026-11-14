import { describe, expect, it } from 'vitest'
import type { Miestnost } from '../typy'
import { hodnotaVeliciny, najcastejsiaVyska, r2, suctyMiestnosti, velicinyMiestnosti, VYCHODZI_VYPOCET_MIESTNOSTI as V, vyskaMiestnosti } from './miestnosti'
import { d } from '../desatinne'

const m = (x: Partial<Miestnost> = {}): Miestnost => ({
  kod: 'm1',
  nazov: 'Obývačka',
  poradie: 1,
  dlzka: '5.2',
  sirka: '4.2',
  vyska: null,
  dvere: 2,
  okna: 1,
  znacky: ['izba'],
  ...x,
})

describe('veličiny miestnosti', () => {
  it('podlaha, strop, obvod, steny a obvod bez dverí (Obývačka z ukážky)', () => {
    expect(velicinyMiestnosti(m(), V)).toEqual({
      kod: 'm1',
      nazov: 'Obývačka',
      chybaRozmer: false,
      vyska: '2.6',
      podlaha: '21.84',
      strop: '21.84',
      obvod: '18.8',
      steny: '43.88',
      obvodBezDveri: '17.2',
      dvere: 2,
      okna: 1,
      znacky: ['izba'],
    })
  })

  it('chýbajúci rozmer prispeje nulou, vlastná výška, nula dverí a okien', () => {
    expect(velicinyMiestnosti(m({ sirka: null }), V)).toMatchObject({ chybaRozmer: true, podlaha: '0', steny: '0', obvod: '0' })
    expect(velicinyMiestnosti(m({ dlzka: null }), V).chybaRozmer).toBe(true)
    const vlastna = velicinyMiestnosti(m({ vyska: '3', dvere: 0, okna: 0 }), V)
    expect(vlastna).toMatchObject({ vyska: '3', steny: '56.4', obvodBezDveri: '18.8' })
    expect(vyskaMiestnosti({ vyska: null }, V)).toBe('2.6')
    expect(vyskaMiestnosti({ vyska: '2.75' }, V)).toBe('2.75')
  })

  it('steny a obvod bez dverí nikdy pod nulou', () => {
    const v = velicinyMiestnosti(m({ dlzka: '0.5', sirka: '0.5', dvere: 9, okna: 9 }), V)
    expect(v).toMatchObject({ steny: '0', obvodBezDveri: '0', podlaha: '0.25' })
  })

  it('zaokrúhlenie na 2 desatinné miesta ROUND_HALF_UP po miestnosti (hrana 0,005)', () => {
    // 1,005 × 1 = 1,005 → 1,01; obvod 2 × 2,005 = 4,01
    expect(velicinyMiestnosti(m({ dlzka: '1.005', sirka: '1', dvere: 0, okna: 0 }), V)).toMatchObject({ podlaha: '1.01', obvod: '4.01' })
    expect(r2(d('0.125')).toString()).toBe('0.13')
    expect(r2(d('0.124')).toString()).toBe('0.12')
  })

  it('obklad stien: výška obkladu, po strop, dvere 0,8 × min(h, 2,0); jedna stena', () => {
    const k = velicinyMiestnosti(m({ nazov: 'Kúpeľňa', dlzka: '2.4', sirka: '1.8', dvere: 1, okna: 0 }), V)
    expect(hodnotaVeliciny(k, 'obkladStien', V).toString()).toBe('20.24')
    expect(hodnotaVeliciny(k, 'obkladStien', V, { vyskaObkladu: null }).toString()).toBe('20.24')
    expect(hodnotaVeliciny(k, 'obkladStien', V, { vyskaObkladu: '1.2' }).toString()).toBe('9.12')
    expect(hodnotaVeliciny(k, 'obkladStien', V, { vyskaObkladu: '2.1' }).toString()).toBe('16.04')
    const o = velicinyMiestnosti(m(), V)
    expect(hodnotaVeliciny(o, 'jednaStena', V, { dlzkaSteny: '5.2' }).toString()).toBe('13.52')
    expect(hodnotaVeliciny(o, 'jednaStena', V, { dlzkaSteny: '100' }).toString()).toBe('43.88')
    expect(hodnotaVeliciny(o, 'jednaStena', V).toString()).toBe('0')
    for (const v of ['podlaha', 'strop', 'obvod', 'steny', 'obvodBezDveri'] as const) expect(hodnotaVeliciny(o, v, V).toString()).toBe(o[v])
    const bez = velicinyMiestnosti(m({ dlzka: null }), V)
    expect(hodnotaVeliciny(bez, 'obkladStien', V).toString()).toBe('0')
    expect(hodnotaVeliciny(bez, 'jednaStena', V, { dlzkaSteny: '4' }).toString()).toBe('0')
  })

  it('najčastejšia výška (pri zhode prvá), bez miestností predvolená', () => {
    expect(najcastejsiaVyska([], V)).toBe('2.6')
    expect(najcastejsiaVyska([m({ vyska: '3' }), m({ vyska: '2.8' }), m({ vyska: '2.8' })], V)).toBe('2.8')
    expect(najcastejsiaVyska([m({ vyska: '3' }), m(), m({ vyska: '2.60' })], V)).toBe('2.6')
    expect(najcastejsiaVyska([m({ vyska: '3' }), m()], V)).toBe('3')
  })

  it('súčty miestností (krok 2)', () => {
    expect(suctyMiestnosti([m(), m({ kod: 'm2', dlzka: '2', sirka: '1', dvere: 1, okna: 0 })], V)).toEqual({
      podlaha: '23.84',
      steny: '57.88',
      strop: '23.84',
      obvod: '24.8',
      okna: 1,
      dvere: 3,
    })
  })
})
