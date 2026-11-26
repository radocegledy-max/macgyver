/**
 * Generátor nad definíciou 04 Elektroinštalácia (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.6, §3.7 bod 2): zlatá sada
 * ukážky na cent – každý súčet na kus, rozvádzač, prívod, pomocný materiál, tri rýchle štarty (Kompletná 2 969,40 € /
 * 34 položiek so sumami sekcií a krokov, Iba výmena 451,69 € / 8, Kuchyňa 717,73 € / 21) nad miestnosťami šablóny
 * po seede. Ceny = snímka cenníka vzoru (prirážka modulu 10 %, 8 položiek s vlastnou cenou a 5 „príkladov“ × 1,38 ako
 * riadky `own`).
 */
import { describe, expect, it } from 'vitest'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definicia04, konfig04, miestnostiSablony04, prazdnyKonfig04, PRIRAZKA_04, vec04, vstup04, vypinac04 } from '@/lib/testy/elektroinstalacia'
import { vypocitajModul } from '../modul'
import type { Miestnost } from '../typy'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { modulZGenerovania, odhadVolieb } from './odhad'
import type { KonfigModulu, Vyskyt } from './typy'
import { pridajZoStartu } from './volby'
import { castiRiadkov } from './zlucenie'

const def = definicia04()
const odhad = (k: KonfigModulu, m: Miestnost[] = miestnostiSablony04()) => odhadVolieb({ ...vstup04(k, m, def), prirazka: PRIRAZKA_04, sadzbaDph: '0.23' })
const suma = (k: KonfigModulu, m?: Miestnost[]) => odhad(k, m).predaj.zaokruhlene
/** Jeden kus veci v miestnosti m1 s voľbami. */
const kus = (dlazdica: string, parametre: Vyskyt['parametre'] = {}, kod = 'm1') => konfig04({ [dlazdica]: [vec04('v1', { [kod]: 1 }, 0, { parametre })] })
const start = (id: string, m: Miestnost[] = miestnostiSablony04()) => pridajZoStartu(def, def.rychleStarty.find((s) => s.id === id)!, prazdnyKonfig04(), m, V, idVyskytov('s'))

describe('zlatá sada 04 – súčty na kus (§3.6)', () => {
  it('zásuvka 29,74 / 23,14 / 10,71', () => {
    expect(suma(kus('zasuvky'))).toBe('29.74')
    expect(suma(kus('zasuvky', { stena: 'sdk' }))).toBe('23.14')
    expect(suma(kus('zasuvky', { co: 'vymena' }))).toBe('10.71')
  })

  it('vypínač 26,60 / 27,98 / 27,22 / 28,93; výmena 10,92 / 12,30 / 11,54 / 13,25; sadrokartón o 6,60 menej', () => {
    expect(['c1', 'c5', 'c6', 'c66'].map((t) => suma(kus('vypinace', { typ: t })))).toEqual(['26.60', '27.98', '27.22', '28.93'])
    expect(['c1', 'c5', 'c6', 'c66'].map((t) => suma(kus('vypinace', { typ: t, co: 'vymena' })))).toEqual(['10.92', '12.30', '11.54', '13.25'])
    expect(suma(kus('vypinace', { stena: 'sdk' }))).toBe('20.00')
  })

  it('svetlo 22,83 / 19,20 / 4,68; internet 67,87 (sdk 61,27)', () => {
    expect(['strop', 'zaves', 'nast', 'pris', 'bez'].map((t) => suma(kus('svetla', { svietidlo: t })))).toEqual(['22.83', '22.83', '19.20', '19.20', '4.68'])
    expect(suma(kus('internet'))).toBe('67.87')
    expect(suma(kus('internet', { stena: 'sdk' }))).toBe('61.27')
  })

  it('spotrebiče: doska 77,11 · ventilátor 21,62 · LED 24,20 · TV 14,98 + krytka bez ceny', () => {
    expect(suma(kus('doska', {}, 'm2'))).toBe('77.11')
    expect(suma(kus('ventilator', {}, 'm5'))).toBe('21.62')
    expect(suma(kus('led', {}, 'm2'))).toBe('24.20')
    const tv = odhad(kus('tv'))
    expect([tv.predaj.zaokruhlene, tv.bezCeny, tv.pocetRiadkov]).toEqual(['14.98', 1, 5])
  })

  it('rozvádzač 25 / 16 = 443,08, 0 / 0 = 405,68, 7 / 3 = 416,90; prívod 310,75; pospojovanie 16,50; pomocný 40 krabíc 44,46, bez krabíc 29,37', () => {
    const rozv = (zas: number, sv: number) => konfig04({ zasuvky: [vec04('z', zas ? { m1: zas } : {}, 0, { parametre: { co: 'vymena' } })], svetla: [vec04('s', sv ? { m1: sv } : {}, 0, { parametre: { svietidlo: 'bez' } })], rozvadzac: [vypinac04('r')] })
    const sumaDlazdice = (k: KonfigModulu, id: string) => odhad(k).dlazdice[id]?.zaokruhlene
    expect(sumaDlazdice(rozv(25, 16), 'rozvadzac')).toBe('443.08')
    expect(sumaDlazdice(rozv(0, 0), 'rozvadzac')).toBe('405.68')
    expect(sumaDlazdice(rozv(7, 3), 'rozvadzac')).toBe('416.90')
    expect(suma(konfig04({ privod: [vypinac04('p')] }))).toBe('310.75')
    expect(suma(konfig04({ pospojovanie: [vypinac04('p')] }))).toBe('16.50')
    // 40 krabíc = 25 zásuviek + 12 vypínačov + 3 internet (nový vývod) → 14 sadier
    const krabice = konfig04({ zasuvky: [vec04('z', { m1: 25 })], vypinace: [vec04('v', { m1: 12 })], internet: [vec04('i', { m1: 3 })], pomocny: [vypinac04('p')] })
    expect(sumaDlazdice(krabice, 'pomocny')).toBe('44.46')
    expect(suma(konfig04({ pomocny: [vypinac04('p')] }))).toBe('29.37')
  })
})

describe('zlatá sada 04 – rýchle štarty nad miestnosťami šablóny (§3.6)', () => {
  it('Kompletná: 2 969,40 € / 34 položiek; sekcie a kroky; presne 2 969,4041', () => {
    const p = start('kompletna')
    expect(p.preskocene).toEqual([])
    const o = odhad(p.konfig)
    expect(o.generovanie.chyby).toEqual([])
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([34, 0, '2969.40'])
    // presne 2 969,4041 (ukážka v desaťtisícinách); prirážky na 10 miest odchýlia až o 2e-9
    expect(o.predaj.presne).toMatch(/^2969\.404100/)
    expect(Object.fromEntries(Object.entries(o.kroky).map(([k, s]) => [k, s.zaokruhlene]))).toEqual({
      miestnosti: '1631.56',
      rozvadzac: '462.88',
      sekanie: '764.50',
      zaver: '110.46',
    })
    expect(o.dlazdice).toMatchObject({ zasuvky: { zaokruhlene: '743.57' }, vypinace: { zaokruhlene: '319.18' }, svetla: { zaokruhlene: '365.20' }, internet: { zaokruhlene: '203.62' } })
    // sekcie zo zlúčených riadkov (engine nad riadkami zákazky)
    const m = vypocitajModul(modulZGenerovania(o.generovanie, PRIRAZKA_04), { vymery: null, sadzbaDph: '0' })
    const poSekciach = new Map<string, number>()
    for (const r of o.generovanie.riadky) poSekciach.set(r.sekcia, (poSekciach.get(r.sekcia) ?? 0) + Number(m.polozky[r.konfigKluc]!.predaj))
    expect(Object.fromEntries([...poSekciach].map(([s, x]) => [s, x.toFixed(2)]))).toEqual({
      'Elektroinštalačný materiál': '369.62',
      'Rozvádzač': '185.68',
      'Zásuvky a vypínače': '271.41',
      'Elektromontážne práce': '1852.29',
      'Montáž svietidiel a pripojenie iných spotrebičov': '290.40',
    })
    // 34 zlúčených riadkov – časti spolu = zlúčené riadky
    expect(castiRiadkov(o.generovanie).length).toBeGreaterThan(34)
  })

  it('Iba výmena: 451,69 € / 8 (rámček zlúčený zo zásuviek a vypínačov 37 ks)', () => {
    const o = odhad(start('vymena').konfig)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([8, 0, '451.69'])
    const ramcek = o.generovanie.riadky.find((r) => r.predmet === 'Rámček 1-násobný')
    expect(ramcek?.mnozstvo).toBe('37')
  })

  it('Kuchyňa: 717,73 € / 21', () => {
    const o = odhad(start('kuchyna').konfig)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([21, 0, '717.73'])
  })
})
