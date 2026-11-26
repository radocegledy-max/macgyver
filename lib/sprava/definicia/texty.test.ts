import { describe, expect, it } from 'vitest'
import type { Dlazdica, PravidloSpotreby } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01 } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { jednotkaZakladu, textBalenia, textPodmienkyPrace, textPravidla, textSpotrebyNaJednotku, textZdroja, vetaInejMj, ZDROJE_MNOZSTVA } from './texty'
import { miestoDlazdice } from './upravy'
import type { ZdrojDefinicieSpravy } from './zdroje'

const def01 = definicia01()
const def02 = definicia02()
const zdroje: ZdrojDefinicieSpravy[] = [{ kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: def01 }]
const dl = (id: string) => miestoDlazdice(def02, id)!.dlazdica
const praca = (id: string) => miestoDlazdice(def01, id)!.dlazdica
const pravidlo = (d: Dlazdica, s: string) => d.sucasti.find((x) => x.id === s)!.mnozstvo as PravidloSpotreby

describe('materiál k práci – texty Správy', () => {
  it('zdroj množstva: „Materiál k práci“ medzi druhmi, popis s prácou a zdrojom', () => {
    expect(ZDROJE_MNOZSTVA.find((z) => z.druh === 'zPrace')?.nazov).toBe('Materiál k práci')
    expect(textZdroja(dl('matObklad').mnozstvo, def02, zdroje)).toBe('materiál k práci Obklad stien (Stavba – práca)')
    expect(textZdroja({ druh: 'zPrace', modul: 'stavba-praca', dlazdica: 'nieje', ak: null }, def02, zdroje)).toBe('materiál k práci, ktorá už nie je')
    expect(textZdroja(dl('matObklad').mnozstvo)).toBe('materiál k práci, ktorá už nie je')
  })

  it('pravidlo spotreby jednou vetou: „5,5 kg na m² · vrece 25 kg · s rezervou“', () => {
    const obklad = dl('matObklad')
    expect(textPravidla(pravidlo(obklad, 'lepidlo'), obklad, 'vrece')).toBe('4 kg na m² · vrece 25 kg · podľa variantu Lepidlo · s rezervou')
    expect(textPravidla(pravidlo(obklad, 'pen'), obklad, 'kanister')).toBe('0,15 l na m² · kanister 5 l · s rezervou')
    const priecky = dl('matPriecky')
    expect(textPravidla(pravidlo(priecky, 'cd'), priecky, 'ks')).toBe('1 ks na 0,6 m · + 1 na každú prácu · celé za každú prácu')
    expect(textPravidla(pravidlo(priecky, 'platne'), priecky, 'platňa')).toBe('1 m² na m² × 2 strany · platňa 2,4 m² · s rezervou')
    expect(textPravidla(pravidlo(priecky, 'lepidlo'), priecky, 'vrece')).toBe('0,25 kg na m² × podľa voľby práce (cm) · vrece 25 kg · s rezervou')
    expect(textPravidla(pravidlo(priecky, 'ytong100'), priecky, 'ks')).toBe('8,34 ks na m² · s rezervou')
    expect(textPravidla({ ...pravidlo(priecky, 'ytong100'), balenie: null, rezerva: false }, priecky, 'ks')).toBe('8,34 ks na m² · bez balenia')
    expect(textPravidla({ druh: 'hlavne' }, priecky)).toBe('rovnaké ako množstvo práce')
    expect(textPravidla({ druh: 'hlavne' }, praca('dlazba'))).toBe('rovnaké ako hlavné množstvo')
  })

  it('jednotka základu, „vystačí na“, balenie', () => {
    expect(jednotkaZakladu({ druh: 'mnozstvo' }, 'bm')).toBe('bm')
    expect(jednotkaZakladu({ druh: 'dlzka' }, 'm²')).toBe('m')
    expect(jednotkaZakladu({ druh: 'miestnosti', velicina: 'obvodBezDveri', vyber: null }, 'm²')).toBe('m')
    expect(jednotkaZakladu({ druh: 'miestnosti', velicina: 'steny', vyber: null }, 'ks')).toBe('m²')
    const farba = pravidlo(dl('matMalbaBiela'), 'farba')
    expect(textSpotrebyNaJednotku(farba, 'm²')).toBe('1 l na 10 m²')
    expect(textSpotrebyNaJednotku(farba, 'm²', '12.5')).toBe('1 l na 12,5 m²')
    expect(textBalenia('25', 'kg', 'vrece')).toBe('vrece 25 kg')
    expect(textBalenia('25', 'kg', null)).toBe('balenie 25 kg')
    expect(textBalenia('1', 'ks', 'ks')).toBeNull()
    expect(textBalenia(null, 'kg', 'kg')).toBe('bez balenia')
  })

  it('položka cenníka v inej MJ než riadok: jedna veta, rovnaká alebo prázdna MJ nič', () => {
    expect(vetaInejMj('kg', 'vrece')).toBe('Cena položky je za kg, riadok počíta vrecia – skontrolujte cenu.')
    expect(vetaInejMj('m2', 'platňa')).toBe('Cena položky je za m², riadok počíta platne – skontrolujte cenu.')
    expect(vetaInejMj('ks', 'kg')).toBe('Cena položky je za ks, riadok počíta kg – skontrolujte cenu.')
    expect([vetaInejMj('vrece', 'vrece'), vetaInejMj('', 'vrece'), vetaInejMj('kg', ' ')]).toEqual([null, null, null])
  })

  it('podmienka nad prácou vetou: voľby, súčasti, zápor, a / alebo', () => {
    const priecky = praca('novePriecky')
    expect(textPodmienkyPrace(priecky, null)).toBe('vždy')
    expect(textPodmienkyPrace(priecky, { vsetky: [{ parameter: 'mat', je: ['mur'] }, { parameter: 'hr', je: ['h10'] }] })).toBe('Materiál je Murovaná a Hrúbka je 10 cm')
    const stierka = praca('stierkovanie')
    expect(textPodmienkyPrace(stierka, { sucast: 'siet', zapnuta: true })).toBe('práca má zapnuté Sieťka')
    expect(textPodmienkyPrace(stierka, { nie: { sucast: 'siet', zapnuta: true } })).toBe('práca má vypnuté Sieťka')
    expect(textPodmienkyPrace(praca('malba'), { nie: { parameter: 'farba', znacka: 'farebna' } })).toBe('Farba nemá značku farebna')
    expect(textPodmienkyPrace(stierka, { niektora: [{ sucast: 'pen', zapnuta: true }, { vsetky: [{ sucast: 'siet', zapnuta: true }, { parameter: 'stropy', zapnuty: true }] }] })).toBe(
      'práca má zapnuté Penetrácia alebo (práca má zapnuté Sieťka a Stropy zaškrtnuté)',
    )
    expect(textPodmienkyPrace(stierka, { nie: { vsetky: [{ sucast: 'pen', zapnuta: true }] } })).toBe('neplatí (práca má zapnuté Penetrácia)')
    expect(textPodmienkyPrace(null, { sucast: 'x', zapnuta: true })).toBe('práca má zapnuté súčasť, ktorá už nie je')
    expect(textPodmienkyPrace(null, { parameter: 'x', je: ['a'] })).toBe('parameter je a')
  })
})
