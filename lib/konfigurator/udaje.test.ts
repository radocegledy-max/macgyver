import { describe, expect, it } from 'vitest'

import { KONFIGURACIA_HARKOV } from '@/lib/import/konfiguracia'

import { POLIA_UDAJOV, poliaModulu, popisPola, udajePolozky, upravitelnePolia } from './udaje'

describe('poliaModulu', () => {
  it('vracia polia hárku v poradí jeho stĺpcov', () => {
    expect(poliaModulu('podlaha')).toEqual(['miestnost', 'vyrobca', 'popis', 'rozmer', 'kodProduktu'])
    expect(poliaModulu('kamenarstvo')).toEqual(['miestnost', 'popis', 'rozmer'])
    expect(poliaModulu('vstavany-nabytok')).toEqual(['miestnost', 'popis', 'kodProduktu'])
    expect(poliaModulu('rezijne-naklady')).toEqual(['profesia'])
  })

  it('hárky typu Stavba majú iba popis, Stavba – materiál a Klimatizácie nič', () => {
    expect(poliaModulu('stavba-praca')).toEqual(['popis'])
    expect(poliaModulu('zdravotechnika')).toEqual(['popis'])
    expect(poliaModulu('stavba-material')).toEqual([])
    expect(poliaModulu('klimatizacie')).toEqual([])
  })

  it('neznámy modul nemá žiadne polia', () => {
    expect(poliaModulu('neexistuje')).toEqual([])
  })

  it('každé pole patrí aspoň jednému modulu', () => {
    const pouzite = new Set(KONFIGURACIA_HARKOV.flatMap((k) => poliaModulu(k.kod)))
    for (const pole of POLIA_UDAJOV) expect(pouzite.has(pole), pole).toBe(true)
  })
})

describe('popisPola', () => {
  it('popis je „Materiál / popis“ iba tam, kde ho tak volá hárok', () => {
    expect(popisPola('podlaha', 'popis')).toBe('Materiál / popis')
    expect(popisPola('okna', 'popis')).toBe('Popis')
    expect(popisPola('svietidla', 'popis')).toBe('Popis')
    expect(popisPola('stavba-praca', 'popis')).toBe('Popis')
    expect(popisPola('neexistuje', 'popis')).toBe('Popis')
  })

  it('ostatné polia majú rovnaký popis v každom module', () => {
    expect(popisPola('podlaha', 'rozmer')).toBe('Rozmer (mm)')
    expect(popisPola('rezijne-naklady', 'profesia')).toBe('Profesia')
  })
})

describe('udajePolozky', () => {
  it('vyplnené polia v poradí hárku, hodnoty orezané, prázdne vynechané', () => {
    expect(
      udajePolozky('podlaha', { kodProduktu: ' AB-12 ', miestnost: '1.02', vyrobca: '   ', rozmer: '600x1200' }),
    ).toEqual([
      { pole: 'miestnost', popis: 'Miestnosť', hodnota: '1.02' },
      { pole: 'rozmer', popis: 'Rozmer (mm)', hodnota: '600x1200' },
      { pole: 'kodProduktu', popis: 'Kód produktu', hodnota: 'AB-12' },
    ])
  })

  it('interné kľúče sa nezobrazia', () => {
    expect(udajePolozky('podlaha', { cislo: '3', blok: 'Kúpeľňa', nakupVyraz: '=1+1', predajVyraz: '=2', mnozstvoVyraz: '=3' })).toEqual([])
  })

  it('pole mimo hárku modulu ide za polia modulu', () => {
    expect(udajePolozky('rezijne-naklady', { vyrobca: 'Hansgrohe', profesia: 'stavbyvedúci' }).map((u) => u.pole)).toEqual(['profesia', 'vyrobca'])
  })

  it('viacriadkový popis ostáva viacriadkový', () => {
    expect(udajePolozky('okna', { popis: 'rám biely\nsklo trojité\n' })[0]?.hodnota).toBe('rám biely\nsklo trojité')
  })
})

describe('upravitelnePolia', () => {
  it('polia modulu a vyplnené polia mimo neho', () => {
    expect(upravitelnePolia('rezijne-naklady', {})).toEqual(['profesia'])
    expect(upravitelnePolia('rezijne-naklady', { vyrobca: 'Hansgrohe', typ: ' ', cislo: '1' })).toEqual(['profesia', 'vyrobca'])
    expect(upravitelnePolia('klimatizacie', {})).toEqual([])
  })
})
