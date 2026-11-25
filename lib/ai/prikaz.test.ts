import { describe, expect, it } from 'vitest'

import { aplikujDavku } from '@/lib/operacie'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { polozka } from '@/lib/testy/data'
import { fixturaZPrototypu, vzorovaZakazka } from '@/lib/testy/operacie'

import { navrhCiela, poctyModulu, rozoberPrikaz } from './prikaz'

/** pevné medzery z formátu (plural, eur) → obyčajné, aby sa dali texty porovnať */
const bezNb = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ')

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
    expect(bezNb(v.odovodnenie).startsWith('2 položky s vlastnou cenou sa nemenia (1 s pevnou cenou a 1 s vlastnou prirážkou).')).toBe(true)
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

describe('cieľové príkazy v moduloch, kde väčšina položiek nededí prirážku modulu', () => {
  const SANITA = 'baterie-sanita-obklad-dlazba-radiatory'

  function prepocitaj(r: ReturnType<typeof vzorovaZakazka>, operacie: Parameters<typeof aplikujDavku>[1]) {
    const po = aplikujDavku(r, operacie)
    if (!po.ok) throw new Error('aplikovanie')
    return vypocitajZakazku(po.rozpocet)
  }

  it('počty režimov z enginu (vzorová zákazka)', () => {
    const r = vzorovaZakazka()
    const v = vypocitajZakazku(r)
    const pocty = (kod: string) => poctyModulu(r.moduly.find((m) => m.kod === kod)!, v.moduly[kod]!)
    expect(pocty(SANITA)).toMatchObject({ zdedene: 1, vlastne: { fixed: 28, own: 0, list: 0 }, vlastneVsetky: { fixed: 34 }, mimoSuctu: 6, zdedeneBezCeny: 2 })
    expect(pocty('dvere')).toMatchObject({ zdedene: 4, vlastne: { fixed: 5, own: 4, list: 1 } })
    expect(pocty('podlaha')).toMatchObject({ zdedene: 0, zdedeneVsetky: 0, vlastneVsetky: { fixed: 1, own: 3, list: 0 } })
    expect(pocty('klimatizacie')).toMatchObject({ zdedene: 0, zdedeneVsetky: 36, zdedeneBezMnozstva: 36, zdedeneBezCeny: 6 })
  })

  it('Batérie a sanita: 28 pevných cien sa nemení, 6 mimo súčtu sa nezapočítava, celý rozdiel ponesie jediná zdedená položka', () => {
    const r = vzorovaZakazka()
    const v = navrhCiela(r, SANITA, rozoberPrikaz('zaokrúhli predaj na 5 020 €')!)
    if (!v.ok) throw new Error(v.sprava)
    expect(bezNb(v.odovodnenie)).toBe(
      '28 položiek s pevnou cenou sa nemení. 6 položiek mimo súčtu sa nezapočítava. ' +
        'Prirážku modulu dedí iba 1 z 29 nacenených položiek – celý rozdiel sa premietne do jej ceny. ' +
        'Prirážka zdedených položiek sa prepočíta tak, aby predaj modulu vyšiel presne na 5 020,00 €. Zdroj: výpočtový engine.',
    )
    const po = prepocitaj(r, v.navrh.operacie)
    expect(po.moduly[SANITA]?.predaj.zaokruhlene).toBe('5020.00')
    // pevné ceny ostali (umývadlo)
    const umyvadlo = polozka(r, SANITA, 19).id
    expect(po.moduly[SANITA]?.polozky[umyvadlo]?.predajMj).toBe(vypocitajZakazku(r).moduly[SANITA]?.polozky[umyvadlo]?.predajMj)
    expect(v.riadky[0]).toMatchObject({ popis: 'prirážka', pred: '0.2' })
    expect(Number(v.riadky[0]!.po)).toBeGreaterThan(1.7)

    const p = navrhCiela(r, SANITA, rozoberPrikaz('zvýš prirážku na 30 %')!)
    if (!p.ok) throw new Error(p.sprava)
    expect(bezNb(p.odovodnenie)).toBe(
      '28 položiek s pevnou cenou sa nemení. 6 položiek mimo súčtu sa nezapočítava. Prirážku modulu dedí iba 1 z 29 nacenených položiek. ' +
        'Zmení sa iba prirážka položiek, ktoré ju dedia z modulu. Zdroj: výpočtový engine.',
    )
  })

  it('Batérie a sanita: nedosiahnuteľný cieľ – nad 10 000 % alebo záporná prirážka – s pravdivým dôvodom', () => {
    const r = vzorovaZakazka()
    const vysoko = navrhCiela(r, SANITA, rozoberPrikaz('predaj 30 000 €')!)
    expect(vysoko.ok).toBe(false)
    if (vysoko.ok) return
    expect(bezNb(vysoko.sprava)).toMatch(/^Cieľ by vyžadoval prirážku [\d ]+,\d\d % – najviac sa dá 10 000 %\. Prirážku modulu dedí iba 1 z 29 nacenených položiek – celý rozdiel sa premietne do jej ceny\. 28 položiek s pevnou cenou sa nemení\.$/)
    const nizko = navrhCiela(r, SANITA, rozoberPrikaz('predaj 4 000 €')!)
    expect(nizko.ok === false && bezNb(nizko.sprava)).toBe(
      'Cieľ by vyžadoval zápornú prirážku (-498,04 %). Pri nulovej prirážke je predaj modulu 4 750,25 €. 28 položiek s pevnou cenou sa nemení.',
    )
  })

  it('Podlaha a Čalúnenie (žiadna položka nededí): cieľ aj prirážka sa odmietnu – nič by sa nezmenilo', () => {
    const r = vzorovaZakazka()
    const c1 = navrhCiela(r, 'podlaha', rozoberPrikaz('predaj 1 000 €')!)
    expect(c1.ok === false && bezNb(c1.sprava)).toBe(
      'Cieľ sa nedá dosiahnuť zmenou prirážky modulu: žiadna položka ju nededí – 4 položky majú vlastnú cenu (1 s pevnou cenou a 3 s vlastnou prirážkou). Ceny upravte v detaile položiek.',
    )
    const p = navrhCiela(r, 'podlaha', rozoberPrikaz('zvýš prirážku na 30 %')!)
    expect(p.ok === false && bezNb(p.sprava)).toBe(
      'Zmena prirážky modulu predaj ani zisk nezmení: žiadna položka ju nededí – 4 položky majú vlastnú cenu (1 s pevnou cenou a 3 s vlastnou prirážkou). Ceny upravte v detaile položiek.',
    )
    const c = navrhCiela(r, 'calunenie', rozoberPrikaz('zisk 80 €')!)
    expect(c.ok === false && bezNb(c.sprava)).toBe('Cieľ sa nedá dosiahnuť zmenou prirážky modulu: žiadna položka ju nededí – 2 položky majú vlastnú prirážku. Ceny upravte v detaile položiek.')
  })

  it('Klimatizácie (bez množstiev): cieľ sa odmietne; prirážka sa dá nastaviť, predaj sa teraz nezmení', () => {
    const r = vzorovaZakazka()
    const c = navrhCiela(r, 'klimatizacie', rozoberPrikaz('predaj 1 000 €')!)
    expect(c.ok === false && bezNb(c.sprava)).toBe(
      'Cieľ sa nedá dosiahnuť zmenou prirážky modulu: žiadna položka so zdedenou prirážkou nie je v súčte (36 bez množstva, 6 bez ceny). Doplňte najprv ceny a množstvá.',
    )
    const p = navrhCiela(r, 'klimatizacie', rozoberPrikaz('prirážka 15 %')!)
    if (!p.ok) throw new Error(p.sprava)
    expect(p.riadky[1]).toEqual({ popis: 'predaj', pred: '0.00', po: '0.00', format: 'eur' })
    expect(bezNb(p.odovodnenie)).toBe(
      'Predaj sa teraz nezmení: žiadna položka so zdedenou prirážkou nie je v súčte (36 bez množstva, 6 bez ceny). Nová prirážka sa prejaví na položkách, ktoré ju dedia, keď budú mať cenu aj množstvo. Zdroj: výpočtový engine.',
    )
  })

  it('Dvere a Mobiliár (cenník − rabat, pevné ceny, vlastné prirážky): rozpis režimov; cieľ presne podľa enginu', () => {
    const r = vzorovaZakazka()
    const dvere = navrhCiela(r, 'dvere', rozoberPrikaz('predaj 2 877 €')!)
    if (!dvere.ok) throw new Error(dvere.sprava)
    expect(bezNb(dvere.odovodnenie)).toBe(
      '10 položiek s vlastnou cenou sa nemení (5 s pevnou cenou, 4 s vlastnou prirážkou a 1 s cenníkovou cenou). ' +
        'Prirážku modulu dedia iba 4 zo 14 nacenených položiek – celý rozdiel sa premietne do ich cien. ' +
        'Prirážka zdedených položiek sa prepočíta tak, aby predaj modulu vyšiel presne na 2 877,00 €. Zdroj: výpočtový engine.',
    )
    const poDvere = prepocitaj(r, dvere.navrh.operacie)
    expect(poDvere.moduly.dvere?.predaj.zaokruhlene).toBe('2877.00')
    const cennik = polozka(r, 'dvere', 12).id
    expect(poDvere.moduly.dvere?.polozky[cennik]?.predajMj).toBe('1045')

    const mobiliar = navrhCiela(r, 'mobiliar', rozoberPrikaz('zisk 971 €')!)
    if (!mobiliar.ok) throw new Error(mobiliar.sprava)
    expect(bezNb(mobiliar.odovodnenie).split('. ')[0]).toBe('4 položky s vlastnou cenou sa nemenia (2 s pevnou cenou, 1 s vlastnou prirážkou a 1 s cenníkovou cenou)')
    expect(prepocitaj(r, mobiliar.navrh.operacie).moduly.mobiliar?.zisk.zaokruhlene).toBe('971.00')
  })

  it('Vstavaný nábytok a Elektroinštalácia: jeden režim → konkrétne pomenovanie, väčšina dedí → bez upozornenia na sústredenie', () => {
    const r = vzorovaZakazka()
    const n = navrhCiela(r, 'vstavany-nabytok', rozoberPrikaz('zisk 4 312 €')!)
    if (!n.ok) throw new Error(n.sprava)
    expect(bezNb(n.odovodnenie)).toBe(
      '1 položka s vlastnou prirážkou sa nemení. Prirážka zdedených položiek sa prepočíta tak, aby zisk modulu vyšiel presne na 4 312,00 €. Zdroj: výpočtový engine.',
    )
    expect(prepocitaj(r, n.navrh.operacie).moduly['vstavany-nabytok']?.zisk.zaokruhlene).toBe('4312.00')
    const e = navrhCiela(r, 'elektroinstalacia', rozoberPrikaz('predaj 3 797 €')!)
    expect(e.ok && bezNb(e.odovodnenie).split('. ')[0]).toBe('15 položiek s vlastnou cenou sa nemení (1 s pevnou cenou a 14 s vlastnou prirážkou)')
  })
})

describe('prázdny konfigurátor', () => {
  it('cieľ predaja aj prirážky povie pokojnou vetou, že nie sú položky', async () => {
    const { malyRozpocet } = await import('@/lib/testy/operacie')
    const r = malyRozpocet()
    const prazdny = { ...r, moduly: r.moduly.map((m) => (m.kod === 'm2' ? { ...m, polozky: [] } : m)) }
    expect(navrhCiela(prazdny, 'm2', { druh: 'predaj', hodnota: '600', zmena: 'na' })).toEqual({ ok: false, sprava: 'Konfigurátor zatiaľ nemá položky – cieľ nastavíte, keď ich pridáte.' })
    expect(navrhCiela(prazdny, 'm2', { druh: 'prirazka', hodnota: '25', zmena: 'na' })).toMatchObject({ ok: false })
  })
})
