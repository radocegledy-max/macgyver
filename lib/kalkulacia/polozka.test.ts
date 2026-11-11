import { describe, expect, it } from 'vitest'

import { novaPolozka } from '@/lib/testy/tvorba'

import { cislo, d } from './desatinne'
import { vypocitajPolozku } from './polozka'
import { vyhodnotVymery } from './vymery'

const KONTEXT = { prirazkaModulu: '0.2', vymery: null }
const VYMERY = vyhodnotVymery([
  { kod: 'steny', nazov: 'Plocha stien', mj: 'm2', poradie: 1, hodnota: '72.8', vyraz: null },
  { kod: 'prazdna', nazov: 'Prázdna', mj: 'm2', poradie: 2, hodnota: null, vyraz: null },
  { kod: 'zla', nazov: 'Zlá', mj: 'm2', poradie: 3, hodnota: null, vyraz: 'steny +' },
])

describe('položka – režimy ceny', () => {
  it('inherit = nákup × (1 + prirážka modulu), riadok bez zaokrúhlenia', () => {
    expect(vypocitajPolozku(novaPolozka({ mnozstvo: '72.8', nakupMj: '1.4973' }), KONTEXT)).toEqual({
      id: 'p1',
      mnozstvo: '72.8',
      naviazana: false,
      chybaVazby: null,
      nakupMj: '1.4973',
      predajMj: '1.79676',
      pouzitaPrirazka: '0.2',
      nakup: '109.00344',
      predaj: '130.804128',
      zisk: '21.800688',
      prirazka: '0.2',
      marza: cislo(d('1').div(6)),
      bezCeny: false,
      bezMnozstva: false,
      mimoSuctu: false,
      vSucte: true,
    })
  })

  it('own = nákup × (1 + vlastná prirážka); bez vlastnej prirážky je bez ceny', () => {
    const v = vypocitajPolozku(novaPolozka({ rezim: 'own', nakupMj: '0.8777', mnozstvo: '25', vlastnaPrirazka: '0.38' }), KONTEXT)
    expect([v.predajMj, v.predaj, v.pouzitaPrirazka, v.prirazka]).toEqual(['1.211226', '30.28065', '0.38', '0.38'])
    const bez = vypocitajPolozku(novaPolozka({ rezim: 'own', vlastnaPrirazka: null }), KONTEXT)
    expect([bez.bezCeny, bez.predajMj, bez.predaj, bez.zisk, bez.vSucte]).toEqual([true, null, null, null, false])
  })

  it('fixed = pevná predajná cena; bez pevnej ceny alebo bez nákupu je bez ceny', () => {
    const v = vypocitajPolozku(novaPolozka({ rezim: 'fixed', nakupMj: '62.5', mnozstvo: '1', pevnaCena: '75' }), KONTEXT)
    expect([v.predajMj, v.predaj, v.zisk, v.prirazka, v.pouzitaPrirazka]).toEqual(['75', '75', '12.5', '0.2', null])
    expect(vypocitajPolozku(novaPolozka({ rezim: 'fixed', pevnaCena: null }), KONTEXT).bezCeny).toBe(true)
    const bezNakupu = vypocitajPolozku(novaPolozka({ rezim: 'fixed', nakupMj: null, pevnaCena: '75' }), KONTEXT)
    expect([bezNakupu.bezCeny, bezNakupu.predajMj, bezNakupu.predaj, bezNakupu.vSucte]).toEqual([true, '75', '150', false])
  })

  it('list: predaj = cenníková cena, nákup = cenník × (1 − rabat); nákupná cena položky sa ignoruje', () => {
    const v = vypocitajPolozku(
      novaPolozka({ rezim: 'list', nakupMj: '1', mnozstvo: '1', cennikovaCena: '1045', rabat: '0.15' }),
      KONTEXT,
    )
    expect([v.nakupMj, v.predajMj, v.nakup, v.predaj, v.zisk]).toEqual(['888.25', '1045', '888.25', '1045', '156.75'])
    expect(vypocitajPolozku(novaPolozka({ rezim: 'list', cennikovaCena: '100', rabat: null }), KONTEXT).nakupMj).toBe('100')
    const bez = vypocitajPolozku(novaPolozka({ rezim: 'list', cennikovaCena: null, rabat: '0.1' }), KONTEXT)
    expect([bez.bezCeny, bez.nakupMj, bez.predajMj]).toEqual([true, null, null])
  })

  it('nulový nákup: prirážka null (R5), marža sa počíta; nulový predaj: marža null', () => {
    const v = vypocitajPolozku(novaPolozka({ rezim: 'fixed', nakupMj: '0', pevnaCena: '10' }), KONTEXT)
    expect([v.prirazka, v.marza, v.bezCeny]).toEqual([null, '1', false])
    const z = vypocitajPolozku(novaPolozka({ rezim: 'fixed', nakupMj: '5', pevnaCena: '0' }), KONTEXT)
    expect([z.prirazka, z.marza]).toEqual(['-1', null])
  })
})

describe('položka – množstvo, väzba a stavy', () => {
  it('bez ceny a bez množstva nevstupujú do súčtov', () => {
    const bezCeny = vypocitajPolozku(novaPolozka({ nakupMj: null }), KONTEXT)
    expect([bezCeny.bezCeny, bezCeny.nakup, bezCeny.predaj, bezCeny.vSucte]).toEqual([true, null, null, false])
    const bezMnozstva = vypocitajPolozku(novaPolozka({ mnozstvo: null }), KONTEXT)
    expect([bezMnozstva.bezMnozstva, bezMnozstva.bezCeny, bezMnozstva.predajMj, bezMnozstva.predaj, bezMnozstva.vSucte]).toEqual([
      true,
      false,
      '12',
      null,
      false,
    ])
  })

  it('mimo súčtu: riadok sa vypočíta, ale do súčtov nevstupuje', () => {
    const v = vypocitajPolozku(novaPolozka({ zapocitana: false }), KONTEXT)
    expect([v.mimoSuctu, v.predaj, v.vSucte]).toEqual([true, '24', false])
  })

  it('aktívna väzba berie hodnotu výmery, prerušená vlastné množstvo', () => {
    const naviazana = vypocitajPolozku(novaPolozka({ vazba: 'steny', mnozstvo: '1' }), { ...KONTEXT, vymery: VYMERY })
    expect([naviazana.naviazana, naviazana.mnozstvo, naviazana.nakup]).toEqual([true, '72.8', '728'])
    const prerusena = vypocitajPolozku(novaPolozka({ vazba: 'steny', vazbaPrerusena: true, mnozstvo: '1' }), {
      ...KONTEXT,
      vymery: VYMERY,
    })
    expect([prerusena.naviazana, prerusena.mnozstvo]).toEqual([false, '1'])
  })

  it('väzba na neexistujúcu výmeru, na výmeru s chybou a na výmeru bez hodnoty', () => {
    const neexistuje = vypocitajPolozku(novaPolozka({ vazba: 'xyz' }), { ...KONTEXT, vymery: VYMERY })
    expect([neexistuje.mnozstvo, neexistuje.bezMnozstva, neexistuje.chybaVazby]).toEqual([
      null,
      true,
      { kod: 'vazbaNeexistuje', vymera: 'xyz', sprava: 'Väzba na neexistujúcu výmeru „xyz“.' },
    ])
    expect(vypocitajPolozku(novaPolozka({ vazba: 'steny' }), KONTEXT).chybaVazby?.kod).toBe('vazbaNeexistuje')
    expect(vypocitajPolozku(novaPolozka({ vazba: 'zla' }), { ...KONTEXT, vymery: VYMERY }).chybaVazby).toEqual({
      kod: 'chybaVymery',
      vymera: 'zla',
      sprava: 'Výmera „zla“, na ktorú je množstvo naviazané, sa nedá vyhodnotiť: Za „+“ chýba číslo alebo výmera.',
    })
    const prazdna = vypocitajPolozku(novaPolozka({ vazba: 'prazdna' }), { ...KONTEXT, vymery: VYMERY })
    expect([prazdna.bezMnozstva, prazdna.chybaVazby]).toEqual([true, null])
  })

  it('neplatné číslo v dátach je chyba', () => {
    expect(() => vypocitajPolozku(novaPolozka({ nakupMj: 'abc' }), KONTEXT)).toThrow()
    expect(() => vypocitajPolozku(novaPolozka({ nakupMj: 'Infinity' }), KONTEXT)).toThrow('Neplatné číslo: „Infinity“')
  })
})
