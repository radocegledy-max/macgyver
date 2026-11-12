import { describe, expect, it } from 'vitest'

import { aplikujDavku } from '@/lib/operacie'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { fixturaZPrototypu, vzorovaZakazka } from '@/lib/testy/operacie'

import { navrhCiela, rozoberPrikaz } from './prikaz'

describe('rozbor cieľových príkazov (bez AI)', () => {
  it.each([
    ['zaokrúhli predaj na 9 000 €', { druh: 'predaj', hodnota: '9000', zmena: 'na' }],
    ['ZAOKRÚHLI predaj na 9000', { druh: 'predaj', hodnota: '9000', zmena: 'na' }],
    ['zaokruhli predaj modulu na 9 000 €', { druh: 'predaj', hodnota: '9000', zmena: 'na' }],
    ['Zaokrúhli  predaj   na 9 000,00 EUR.', { druh: 'predaj', hodnota: '9000', zmena: 'na' }],
    ['predaj 9000', { druh: 'predaj', hodnota: '9000', zmena: 'na' }],
    ['zisk 1 700 €', { druh: 'zisk', hodnota: '1700', zmena: 'na' }],
    ['nastav zisk modulu na 1700,5', { druh: 'zisk', hodnota: '1700.5', zmena: 'na' }],
    ['zvýš prirážku na 25 %', { druh: 'prirazka', hodnota: '25', zmena: 'na' }],
    ['zvys prirazku o 2,5%', { druh: 'prirazka', hodnota: '2.5', zmena: 'plus' }],
    ['zníž prirážku modulu o 5 percent', { druh: 'prirazka', hodnota: '5', zmena: 'minus' }],
    ['zvýš predaj o 500 €', { druh: 'predaj', hodnota: '500', zmena: 'plus' }],
    ['zaokrúhli predaj na 9.000', { druh: 'predaj', hodnota: '9', zmena: 'na' }],
  ])('„%s“', (text, ocakavany) => {
    expect(rozoberPrikaz(text)).toEqual(ocakavany)
  })

  it.each(['pridaj hydroizoláciu do sprchového kúta', 'zaokrúhli predaj', 'koľko je zisk?', '', 'predaj na deväťtisíc'])('„%s“ nie je cieľový príkaz', (text) => {
    expect(rozoberPrikaz(text)).toBeNull()
  })
})

describe('návrh cieľa – engine (zlatý test)', () => {
  it('cieľ 9 000,00 € v Stavbe → prirážka 21,44 % a predaj presne 9 000,00 €', () => {
    const r = vzorovaZakazka()
    const v = navrhCiela(r, 'stavba-praca', rozoberPrikaz('zaokrúhli predaj na 9 000 €')!)
    if (!v.ok) throw new Error(v.sprava)
    expect(v.navrh.operacie).toHaveLength(1)
    const op = v.navrh.operacie[0]!
    expect(op).toMatchObject({ typ: 'modul.uprav', modul: 'stavba-praca' })
    const prirazka = (op as { zmeny: { prirazka: string } }).zmeny.prirazka
    expect((Number(prirazka) * 100).toFixed(2)).toBe('21.44')
    const po = aplikujDavku(r, v.navrh.operacie)
    if (!po.ok) throw new Error('aplikovanie')
    expect(vypocitajZakazku(po.rozpocet).moduly['stavba-praca']?.predaj.zaokruhlene).toBe('9000.00')
    expect(v.riadky).toEqual([
      { popis: 'prirážka', pred: '0.2', po: prirazka, format: 'percento' },
      { popis: 'predaj', pred: '8893.58', po: '9000.00', format: 'eur' },
    ])
    expect(v.navrh.rozdiel.moduly.find((m) => m.kod === 'stavba-praca')?.rozdiel.predaj).toBe('106.42')
    expect(v.navrh).toMatchObject({ typ: 'prikaz', povod: 'engine', modul: 'stavba-praca', zdroje: [{ typ: 'engine' }] })
    expect(v.odovodnenie).toBe(
      'Všetky nacenené položky dedia prirážku modulu. Prirážka zdedených položiek sa prepočíta tak, aby predaj modulu vyšiel presne na 9 000,00 €. Zdroj: výpočtový engine.',
    )
  })

  it('položky s vlastnou cenou sa nemenia (fixtúra prototypu: 2 položky)', () => {
    const v = navrhCiela(fixturaZPrototypu(), 'stavba-praca', { druh: 'predaj', hodnota: '9000', zmena: 'na' })
    if (!v.ok) throw new Error(v.sprava)
    expect(v.odovodnenie.startsWith('2 položky s vlastnou cenou sa nemenia.')).toBe(true)
  })

  it('cieľový zisk 1 700 € a prirážka 25 %', () => {
    const r = vzorovaZakazka()
    const zisk = navrhCiela(r, 'stavba-praca', rozoberPrikaz('zisk 1 700 €')!)
    if (!zisk.ok) throw new Error(zisk.sprava)
    const po = aplikujDavku(r, zisk.navrh.operacie)
    if (!po.ok) throw new Error('aplikovanie')
    expect(vypocitajZakazku(po.rozpocet).moduly['stavba-praca']?.zisk.zaokruhlene).toBe('1700.00')
    expect(zisk.riadky.map((x) => x.popis)).toEqual(['prirážka', 'predaj', 'zisk'])

    const p = navrhCiela(r, 'stavba-praca', rozoberPrikaz('zvýš prirážku na 25 %')!)
    if (!p.ok) throw new Error(p.sprava)
    expect(p.navrh.operacie).toEqual([{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { prirazka: '0.25' } }])
    const o = navrhCiela(r, 'stavba-praca', rozoberPrikaz('zvýš prirážku o 5 %')!)
    expect(o.ok && o.navrh.operacie).toEqual([{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { prirazka: '0.25' } }])
    const relativny = navrhCiela(r, 'stavba-praca', rozoberPrikaz('zvýš predaj o 106,42 €')!)
    expect(relativny.ok && relativny.riadky[1]).toEqual({ popis: 'predaj', pred: '8893.58', po: '9000.00', format: 'eur' })
  })

  it('chyby enginu: záporná prirážka, rovnaká hodnota, neznámy modul, záporný cieľ', () => {
    const r = vzorovaZakazka()
    expect(navrhCiela(r, 'stavba-praca', rozoberPrikaz('zaokrúhli predaj na 9.000')!)).toMatchObject({ ok: false, sprava: expect.stringContaining('zápornú prirážku') })
    expect(navrhCiela(r, 'stavba-praca', rozoberPrikaz('zaokrúhli predaj na 7 000 €')!)).toMatchObject({ ok: false })
    expect(navrhCiela(r, 'stavba-praca', rozoberPrikaz('prirážka 20')!)).toMatchObject({ ok: false, sprava: 'Modul už má túto hodnotu – nie je čo meniť.' })
    expect(navrhCiela(r, 'neexistuje', rozoberPrikaz('predaj 1')!)).toMatchObject({ ok: false })
    expect(navrhCiela(r, 'stavba-praca', rozoberPrikaz('zníž prirážku o 50 %')!)).toMatchObject({ ok: false, sprava: 'Prirážka nemôže byť záporná.' })
    expect(navrhCiela(r, 'stavba-praca', rozoberPrikaz('zníž zisk o 5000')!)).toMatchObject({ ok: false, sprava: 'Cieľový zisk nemôže byť záporný.' })
    expect(navrhCiela(r, 'klimatizacie', rozoberPrikaz('predaj 1000')!)).toMatchObject({ ok: false, sprava: expect.stringContaining('zdedenou prirážkou') })
  })
})
