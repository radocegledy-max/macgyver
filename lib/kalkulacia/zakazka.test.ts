import { describe, expect, it } from 'vitest'

import { novaPolozka, novyModul, novyRozpocet } from '@/lib/testy/tvorba'

import { cislo, d } from './desatinne'
import type { KontextModulu } from './modul'
import { vypocitajModul } from './modul'
import type { Modul } from './typy'
import { vypocitajZakazku, zaokruhlenieSuctu } from './zakazka'

const rozpocet = novyRozpocet({
  vymery: [{ kod: 'steny', nazov: 'Plocha stien', mj: 'm2', poradie: 1, hodnota: '10', vyraz: null }],
  moduly: [
    novyModul({ kod: 'b', poradie: 2, skupina: 'povrchy', polozky: [novaPolozka({ id: 'b1', mnozstvo: '1', nakupMj: '300' })] }),
    novyModul({ kod: 'a', poradie: 1, skupina: 'stavba', polozky: [novaPolozka({ id: 'a1', vazba: 'steny', nakupMj: '10' })] }),
    novyModul({ kod: 'r', poradie: 3, skupina: 'rezia', prirazka: '1', polozky: [novaPolozka({ id: 'r1', mnozstvo: '1', nakupMj: '50' })] }),
    novyModul({ kod: 'v', poradie: 4, skupina: 'interier', zapnuty: false, polozky: [novaPolozka({ id: 'v1', nakupMj: null })] }),
  ],
})

describe('zákazka', () => {
  it('súčty iba zo zapnutých modulov, réžia zvlášť aj v celku, skupiny a podiely', () => {
    const z = vypocitajZakazku(rozpocet)
    expect(z.poradieModulov).toEqual(['a', 'b', 'r', 'v'])
    // a: 10 × 10 → 100 / 120; b: 300 / 360; r: 50 / 100; v vypnutý
    expect([z.naklad.zaokruhlene, z.predaj.zaokruhlene, z.zisk.zaokruhlene]).toEqual(['450.00', '580.00', '130.00'])
    expect(z.prirazka).toBe(cislo(d('130').div(450)))
    expect(z.marza).toBe(cislo(d('130').div(580)))
    expect(z.bezRezie).toMatchObject({ naklad: { zaokruhlene: '400.00' }, predaj: { zaokruhlene: '480.00' }, prirazka: '0.2' })
    expect(z.rezia).toMatchObject({ naklad: { zaokruhlene: '50.00' }, predaj: { zaokruhlene: '100.00' }, prirazka: '1', marza: '0.5' })
    expect(z.skupiny.interier).toMatchObject({ predaj: { zaokruhlene: '0.00' }, prirazka: null, marza: null, podiel: '0' })
    expect(z.skupiny.povrchy.predaj.zaokruhlene).toBe('360.00')
    expect(z.podielyModulov.v).toBeNull()
    expect(z.podielyModulov.r).toBe(z.rezia.podiel)
    expect(z.dph).toEqual({ zaklad: '580.00', dph: '133.40', sDph: '713.40', sDphPresne: '713.4', sadzba: '0.23' })
    expect(z.moduly.v?.stav.druh).toBe('vypnuty')
    expect(z.moduly.a?.polozky.a1?.mnozstvo).toBe('10')
    expect([z.pocetZapnutych, z.pocetModulovBezUpozornenia, z.pocetModulovSUpozornenim]).toEqual([3, 3, 0])
  })

  it('prenesenie daňovej povinnosti → DPH 0 % v zákazke aj v moduloch', () => {
    const z = vypocitajZakazku({ ...rozpocet, prenesenieDanovejPovinnosti: true })
    expect(z.sadzbaDph).toBe('0')
    expect(z.prenesenieDanovejPovinnosti).toBe(true)
    expect(z.platitelDph).toBe(true)
    expect(z.dph).toMatchObject({ dph: '0.00', sDph: '580.00' })
    expect(z.moduly.a?.dph.sDph).toBe('120.00')
  })

  it('platiteľ DPH je predvolený; neplatiteľ: sadzba 0, prenesenie sa neuplatní, Spolu = základ (kolo k10)', () => {
    expect(vypocitajZakazku(rozpocet).platitelDph).toBe(true)
    expect(vypocitajZakazku(rozpocet, { platitelDph: true })).toEqual(vypocitajZakazku(rozpocet))
    const z = vypocitajZakazku({ ...rozpocet, prenesenieDanovejPovinnosti: true }, { platitelDph: false })
    expect([z.platitelDph, z.sadzbaDph, z.prenesenieDanovejPovinnosti]).toEqual([false, '0', false])
    expect(z.dph).toEqual({ zaklad: '580.00', dph: '0.00', sDph: '580.00', sDphPresne: '580', sadzba: '0' })
    expect(z.moduly.b?.dph).toMatchObject({ zaklad: '360.00', dph: '0.00', sDph: '360.00' })
    // predaj, náklad a zisk sa nemenia
    expect([z.predaj, z.naklad, z.zisk]).toEqual([vypocitajZakazku(rozpocet).predaj, vypocitajZakazku(rozpocet).naklad, vypocitajZakazku(rozpocet).zisk])
  })

  it('minimálna prirážka sa prejaví v upozorneniach a v počte modulov s upozornením', () => {
    const z = vypocitajZakazku(rozpocet, { minimalnaPrirazka: '0.5' })
    expect([z.pocetModulovBezUpozornenia, z.pocetModulovSUpozornenim]).toEqual([1, 2])
    expect(z.moduly.a?.stav.text).toContain('upozornenie')
  })

  it('minimálna prirážka konfigurátora platí iba pre jeho modul, ostatné majú spoločnú', () => {
    const spolocna = vypocitajZakazku(rozpocet, { minimalnaPrirazka: '0.5' })
    const vlastna = vypocitajZakazku(rozpocet, { minimalnaPrirazka: { spolocna: '0.5', moduly: { a: '0' } } })
    expect(vlastna.moduly.a?.upozornenia).toEqual([])
    expect(spolocna.moduly.a?.upozornenia.map((u) => u.kod)).toContain('prirazkaModuluPodMinimom')
    expect(vlastna.moduly.b).toEqual(spolocna.moduly.b)
  })

  it('vlastný výpočet modulu (zapamätaný v obchode) dostane modul a kontext a výsledok je rovnaký', () => {
    const volania: [string, KontextModulu][] = []
    const vypocet = (m: Modul, k: KontextModulu) => {
      volania.push([m.kod, k])
      return vypocitajModul(m, k)
    }
    expect(vypocitajZakazku(rozpocet, { vypocitajModul: vypocet, minimalnaPrirazka: '0.1' })).toEqual(
      vypocitajZakazku(rozpocet, { minimalnaPrirazka: '0.1' }),
    )
    expect(volania.map(([kod]) => kod)).toEqual(['a', 'b', 'r', 'v'])
    expect(volania[0]?.[1]).toMatchObject({ sadzbaDph: '0.23', minimalnaPrirazka: '0.1', vymery: { hodnoty: { steny: '10' } } })
  })

  it('prázdna zákazka: nuly a prirážka / marža null', () => {
    const z = vypocitajZakazku(novyRozpocet())
    expect([z.predaj.zaokruhlene, z.prirazka, z.marza, z.bezRezie.podiel]).toEqual(['0.00', null, null, null])
  })
})

describe('zaokruhlenieSuctu', () => {
  it('rozdiel súčtu z enginu a súm na centy – nula je null, inak na centy aj záporný', () => {
    // moduly 0,005 + 0,005 → na centy 0,01 + 0,01 = 0,02, zákazka zaokrúhlený súčet 0,01
    expect(zaokruhlenieSuctu('0.01', ['0.01', '0.01'])).toBe('-0.01')
    expect(zaokruhlenieSuctu('66314.76', ['66314.70', '0.05'])).toBe('0.01')
    expect(zaokruhlenieSuctu('10.00', ['4.00', '6.00'])).toBeNull()
    expect(zaokruhlenieSuctu('0.00', [])).toBeNull()
  })
})
