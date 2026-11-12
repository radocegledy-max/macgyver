import { describe, expect, it } from 'vitest'

import { novaPolozka, novyModul } from '@/lib/testy/tvorba'

import { cislo, d } from './desatinne'
import { NB } from './format'
import { vypocitajModul } from './modul'

const KONTEXT = { vymery: null, sadzbaDph: '0.23' }

describe('modul', () => {
  it('súčty sekcií a modulu z nezaokrúhlených riadkov, poradie sekcií a položiek, podiely', () => {
    const modul = novyModul({
      sekcie: [
        { id: 's2', nazov: 'Druhá', poradie: 2 },
        { id: 's1', nazov: 'Prvá', poradie: 1 },
      ],
      polozky: [
        novaPolozka({ id: 'b', sekciaId: 's2', poradie: 1, mnozstvo: '1', nakupMj: '0.005' }),
        novaPolozka({ id: 'a2', sekciaId: 's1', poradie: 3, mnozstvo: '1', nakupMj: '0.005' }),
        novaPolozka({ id: 'a1', sekciaId: 's1', poradie: 2, mnozstvo: '1', nakupMj: '0.005' }),
        novaPolozka({ id: 'x', sekciaId: 'neexistuje', poradie: 1, mnozstvo: '1', nakupMj: '1' }),
      ],
    })
    const v = vypocitajModul(modul, KONTEXT)
    expect(v.poradiePoloziek).toEqual(['a1', 'a2', 'b', 'x'])
    expect(v.sekcie.map((s) => [s.sekciaId, s.polozky, s.naklad.zaokruhlene])).toEqual([
      ['s1', ['a1', 'a2'], '0.01'],
      ['s2', ['b'], '0.01'],
    ])
    // modul zo súčtu riadkov: 3 × 0,005 + 1 = 1,015 → 1,02 (zo zaokrúhlených sekcií by vyšlo 1,02 tiež, preto aj presná hodnota)
    expect(v.naklad).toEqual({ presne: '1.015', zaokruhlene: '1.02' })
    expect(v.predaj).toEqual({ presne: '1.218', zaokruhlene: '1.22' })
    expect(v.zisk).toEqual({ presne: '0.203', zaokruhlene: '0.20' })
    expect(v.prirazka).toBe('0.2')
    expect(v.pocetPoloziek).toBe(4)
    expect(v.sekcie[0]?.podiel).toBe(cislo(d('0.012').div('1.218')))
    expect(v.sekcie[1]).toMatchObject({ nazov: 'Druhá', poradie: 2, pocetPoloziek: 1, prirazka: '0.2' })
  })

  it('prázdny modul: nulové súčty, prirážka a marža null (R5), podiel sekcie null', () => {
    const v = vypocitajModul(novyModul(), KONTEXT)
    expect([v.naklad.zaokruhlene, v.predaj.zaokruhlene, v.prirazka, v.marza]).toEqual(['0.00', '0.00', null, null])
    expect(v.sekcie[0]).toMatchObject({ prirazka: null, marza: null, podiel: null, pocetPoloziek: 0 })
    expect(v.dph).toEqual({ zaklad: '0.00', dph: '0.00', sDph: '0.00', sDphPresne: '0', sadzba: '0.23' })
    expect(v.stav).toEqual({ druh: 'hotove', text: 'Hotové', pocetUpozorneni: 0 })
  })

  it('počty bez ceny, bez množstva, mimo súčtu v module aj sekciách', () => {
    const v = vypocitajModul(
      novyModul({
        polozky: [
          novaPolozka({ id: 'a', nakupMj: null }),
          novaPolozka({ id: 'b', mnozstvo: null }),
          novaPolozka({ id: 'c', zapocitana: false, sekciaId: 's2' }),
          novaPolozka({ id: 'd' }),
        ],
      }),
      KONTEXT,
    )
    expect([v.bezCeny, v.bezMnozstva, v.mimoSuctu]).toEqual([1, 1, 1])
    expect([v.sekcie[0]?.bezCeny, v.sekcie[0]?.bezMnozstva, v.sekcie[1]?.mimoSuctu]).toEqual([1, 1, 1])
    expect(v.predaj.zaokruhlene).toBe('24.00')
  })

  it('stav dlaždice: „chýbajú množstvá“ má prednosť, potom „N bez ceny“, inak počet upozornení; vypnutý', () => {
    const stav = (polozky: ReturnType<typeof novaPolozka>[], zmena = {}) =>
      vypocitajModul(novyModul({ polozky, ...zmena }), KONTEXT).stav
    expect(stav([novaPolozka({ nakupMj: null }), novaPolozka({ id: 'b', mnozstvo: null })])).toEqual({
      druh: 'upozornenie',
      text: 'chýbajú množstvá',
      pocetUpozorneni: 2,
    })
    expect(stav([novaPolozka({ nakupMj: null }), novaPolozka({ id: 'b', nakupMj: null })]).text).toBe(`2${NB}bez ceny`)
    expect(stav([novaPolozka({ zapocitana: false })]).text).toBe(`1${NB}upozornenie`)
    expect(stav([novaPolozka()], { platby: [{ podiel: '0.5', udalost: 'x' }] }).text).toBe(`1${NB}upozornenie`)
    // prázdny modul (nová zákazka): súčet splátok sa nehlási
    expect(stav([], { platby: [{ podiel: '0.5', udalost: 'x' }] })).toEqual({ druh: 'hotove', text: 'Hotové', pocetUpozorneni: 0 })
    expect(stav([novaPolozka({ nakupMj: null })], { zapnuty: false })).toEqual({ druh: 'vypnuty', text: 'Vypnutý', pocetUpozorneni: 1 })
  })

  it('DPH a splátky modulu (sadzba z kontextu), minimálna prirážka sa odovzdá kontrolám', () => {
    const modul = novyModul({
      prirazka: '0.05',
      polozky: [novaPolozka({ mnozstvo: '1', nakupMj: '100' })],
      platby: [
        { podiel: '0.5', udalost: 'po podpise ZoD' },
        { podiel: '0.5', udalost: 'po ukončení' },
      ],
    })
    const v = vypocitajModul(modul, { vymery: null, sadzbaDph: '0.2', minimalnaPrirazka: '0.1' })
    expect(v.dph).toEqual({ zaklad: '105.00', dph: '21.00', sDph: '126.00', sDphPresne: '126', sadzba: '0.2' })
    expect(v.splatky.splatky.map((s) => s.suma)).toEqual(['63.00', '63.00'])
    expect(v.upozornenia.map((u) => u.kod)).toEqual(['prirazkaModuluPodMinimom'])
    expect(vypocitajModul(modul, KONTEXT).upozornenia).toEqual([])
  })
})
