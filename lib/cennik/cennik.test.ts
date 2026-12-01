import { describe, expect, it } from 'vitest'

import type { Vymera } from '@/lib/kalkulacia'
import { aplikujDavku, aplikujOperaciu, pridajPolozku } from '@/lib/operacie'
import { malyRozpocet } from '@/lib/testy/operacie'
import { novaPolozka as polozkaTestu } from '@/lib/testy/tvorba'

import {
  aktualnaCena,
  cenaZmenenaOPercento,
  cenyPolozky,
  chybajuceSekcie,
  dnesnyDatum,
  hladajVCenniku,
  hranicaStarejCeny,
  jednotkaNovejVymery,
  jeMjVymery,
  jeStaraCena,
  klucPredmetu,
  klucSekcie,
  operacieChybajucichSekcii,
  najdiVCenniku,
  parovanieModulu,
  polozkaZCennika,
  predajCennika,
  rezimCeny,
  rovnakaCena,
  rovnakaJednotkaVymery,
  rovnakaMj,
  sekciaZakazky,
  udajeCennika,
  vazbaZCennika,
  zhodaHladania,
  znackaMj,
  zoskupDoSekcii,
  type CenaCennika,
  type PolozkaCennikaZaklad,
} from './index'

const cena = (z: Partial<CenaCennika>): CenaCennika => ({
  id: 'c',
  platnostOd: '2026-01-01',
  nakupMj: '10',
  cennikovaCena: null,
  rabat: null,
  predajMj: null,
  zdroj: 'rucne',
  zdrojPopis: '',
  vytvorene: '2026-01-01T08:00:00.000Z',
  ...z,
})

const zaklad = (z: Partial<PolozkaCennikaZaklad> = {}): PolozkaCennikaZaklad => ({
  id: '0b0e8a52-2f3c-4c55-9d6a-1d2e3f405162',
  nazov: 'Stierkovanie stien',
  mj: 'm2',
  udaje: {},
  dodavatel: null,
  predvoleneMnozstvo: null,
  predvolenaVazba: null,
  cena: { nakupMj: '6.5', cennikovaCena: null, rabat: null },
  ...z,
})

const VYMERY: Vymera[] = [
  { kod: 'steny', nazov: 'Plocha stien', mj: 'm2', poradie: 1, hodnota: '72.8', vyraz: null },
  { kod: 'obvod', nazov: 'Obvod', mj: 'bm', poradie: 2, hodnota: '40', vyraz: null },
  { kod: 'bez_mj', nazov: 'Bez MJ', mj: '', poradie: 3, hodnota: '5', vyraz: null },
]

describe('aktuálna cena a režim', () => {
  it('posledná cena s platnosťou ≤ dátum; budúca sa nepoužije; rovnaký dátum → neskôr zapísaná, potom id', () => {
    const ceny = [
      cena({ id: 'a', platnostOd: '2026-01-01' }),
      cena({ id: 'b', platnostOd: '2026-03-01' }),
      cena({ id: 'c', platnostOd: '2026-03-01', vytvorene: '2026-03-02T00:00:00.000Z' }),
      cena({ id: 'd', platnostOd: '2026-12-01' }),
      cena({ id: 'e', platnostOd: '2026-03-01', vytvorene: '2026-03-02T00:00:00.000Z' }),
    ]
    expect(aktualnaCena(ceny, '2026-02-15')?.id).toBe('a')
    expect(aktualnaCena(ceny, '2026-03-01')?.id).toBe('e')
    expect(aktualnaCena(ceny, '2026-11-30')?.id).toBe('e')
    expect(aktualnaCena(ceny, '2026-12-01')?.id).toBe('d')
    expect(aktualnaCena(ceny, '2025-12-31')).toBeNull()
    expect(aktualnaCena([])).toBeNull()
    expect(aktualnaCena([cena({ id: 'x', platnostOd: '2000-01-01' })])?.id).toBe('x')
  })

  it('dnešný dátum v Europe/Bratislava (UTC 23:30 je už ďalší deň)', () => {
    expect(dnesnyDatum(new Date('2026-11-12T23:30:00Z'))).toBe('2026-11-13')
    expect(dnesnyDatum(new Date('2026-07-01T10:00:00Z'))).toBe('2026-07-01')
    expect(dnesnyDatum()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('cenníková cena → list s rabatom, inak nákup → inherit, inak bez ceny', () => {
    expect(rezimCeny({ nakupMj: '8', cennikovaCena: '12', rabat: '0.1' })).toBe('list')
    expect(rezimCeny({ nakupMj: '8', cennikovaCena: null, rabat: null })).toBe('inherit')
    expect(rezimCeny({ nakupMj: null, cennikovaCena: null, rabat: '0.1' })).toBe('bezCeny')
    expect(rezimCeny(null)).toBe('bezCeny')
    expect(cenyPolozky({ nakupMj: '8', cennikovaCena: '12', rabat: '0.1' })).toEqual({ rezim: 'list', nakupMj: '8', cennikovaCena: '12', rabat: '0.1' })
    expect(cenyPolozky({ nakupMj: null, cennikovaCena: '12', rabat: null })).toEqual({ rezim: 'list', nakupMj: null, cennikovaCena: '12', rabat: null })
    expect(cenyPolozky({ nakupMj: '8', cennikovaCena: null, rabat: '0.3' })).toEqual({ rezim: 'inherit', nakupMj: '8', cennikovaCena: null, rabat: null })
    expect(cenyPolozky(null)).toEqual({ rezim: 'inherit', nakupMj: null, cennikovaCena: null, rabat: null })
  })

  it('predaj / MJ pri prirážke modulu počíta engine: inherit = nákup × (1 + p), list = cenník, nákup = cenník × (1 − rabat)', () => {
    expect(predajCennika({ nakupMj: '10', cennikovaCena: null, rabat: null }, '0.25')).toEqual({ rezim: 'inherit', nakupMj: '10', predajMj: '12.5', prirazka: '0.25' })
    expect(predajCennika({ nakupMj: '1', cennikovaCena: '20', rabat: '0.15' }, '0.25')).toEqual({ rezim: 'list', nakupMj: '17', predajMj: '20', prirazka: null })
    expect(predajCennika(null, '0.2')).toEqual({ rezim: 'bezCeny', nakupMj: null, predajMj: null, prirazka: '0.2' })
  })

  it('cena z cenníka dodávateľa ako nákup (k25 R3, fáza C): cenník − rabat je nákup, predaj s prirážkou, režim ostáva list', () => {
    // ukážka zadávateľa: cenník 3,3333 € · rabat 10 % → naša 3,00 € · predaj 3,30 € (+ 10 %)
    expect(predajCennika({ nakupMj: null, cennikovaCena: '3.3333', rabat: '0.1' }, '0.1', true)).toEqual({ rezim: 'list', nakupMj: '3', predajMj: '3.3', prirazka: '0.1' })
    // bez cenníkovej ceny ako doteraz (nákup × prirážka), bez ceny bez predaja
    expect(predajCennika({ nakupMj: '10', cennikovaCena: null, rabat: null }, '0.25', true)).toEqual({ rezim: 'inherit', nakupMj: '10', predajMj: '12.5', prirazka: '0.25' })
    expect(predajCennika(null, '0.2', true)).toEqual({ rezim: 'bezCeny', nakupMj: null, predajMj: null, prirazka: '0.2' })
  })

  it('zmena ceny o percento: nákup aj cenník, 4 desatinné miesta, rabat ostane; bez ceny a mimo rozsahu → null', () => {
    expect(cenaZmenenaOPercento({ nakupMj: '10', cennikovaCena: '13.3333', rabat: '0.1' }, '5')).toEqual({ nakupMj: '10.5', cennikovaCena: '14', rabat: '0.1' })
    expect(cenaZmenenaOPercento({ nakupMj: '6.493', cennikovaCena: null, rabat: null }, '-3.5')).toEqual({ nakupMj: '6.2657', cennikovaCena: null, rabat: null })
    expect(cenaZmenenaOPercento({ nakupMj: null, cennikovaCena: null, rabat: '0.1' }, '5')).toBeNull()
    expect(cenaZmenenaOPercento(null, '5')).toBeNull()
    expect(cenaZmenenaOPercento({ nakupMj: '10', cennikovaCena: null, rabat: null }, '-100')).toBeNull()
    expect(cenaZmenenaOPercento({ nakupMj: '10', cennikovaCena: null, rabat: null }, '1000.01')).toBeNull()
  })

  it('rovnaká cena: „12.5“ = „12.50“, null iba s null, rabat null = 0', () => {
    expect(rovnakaCena({ nakupMj: '12.5', cennikovaCena: null, rabat: null }, { nakupMj: '12.50', cennikovaCena: null, rabat: '0' })).toBe(true)
    expect(rovnakaCena({ nakupMj: '12.5', cennikovaCena: null, rabat: null }, { nakupMj: null, cennikovaCena: null, rabat: null })).toBe(false)
    expect(rovnakaCena(null, { nakupMj: null, cennikovaCena: null, rabat: null })).toBe(true)
    expect(rovnakaCena({ nakupMj: '1', cennikovaCena: '2', rabat: '0.1' }, { nakupMj: '1', cennikovaCena: '2', rabat: '0.2' })).toBe(false)
  })
})

describe('stará cena', () => {
  it('hranica = rovnaký deň pred N mesiacmi (koniec mesiaca sa skráti), cez rok', () => {
    expect(hranicaStarejCeny(6, '2026-11-12')).toBe('2026-05-12')
    expect(hranicaStarejCeny(6, '2026-08-31')).toBe('2026-02-28')
    expect(hranicaStarejCeny(1, '2028-03-31')).toBe('2028-02-29')
    expect(hranicaStarejCeny(13, '2026-01-15')).toBe('2024-12-15')
    expect(hranicaStarejCeny(12)).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('stará = platí od dňa pred hranicou; presne N mesiacov ešte nie; bez ceny alebo bez prahu nie', () => {
    expect(jeStaraCena('2026-05-11', '2026-05-12')).toBe(true)
    expect(jeStaraCena('2026-05-12', '2026-05-12')).toBe(false)
    expect(jeStaraCena(null, '2026-05-12')).toBe(false)
    expect(jeStaraCena('2020-01-01', null)).toBe(false)
  })
})

describe('položka zákazky z cenníka', () => {
  it('predmet, MJ, údaje bez miestnosti, dodávateľ, nákup a inherit, odkaz na cenník, množstvo 1', () => {
    const p = polozkaZCennika(
      zaklad({ udaje: { vyrobca: ' Knauf ', miestnost: '1.01', cislo: '7', rozmer: '' }, dodavatel: { id: 'd', nazov: 'Baumit' } }),
      { id: 'n1' },
    )
    expect(p).toMatchObject({
      id: 'n1',
      predmet: 'Stierkovanie stien',
      mj: 'm2',
      dodavatel: 'Baumit',
      udaje: { vyrobca: 'Knauf' },
      rezim: 'inherit',
      nakupMj: '6.5',
      mnozstvo: '1',
      vazba: null,
      katalogPolozkaId: '0b0e8a52-2f3c-4c55-9d6a-1d2e3f405162',
    })
  })

  it('cenníková cena → list s rabatom; bez ceny → bez nákupu; predvolené množstvo', () => {
    expect(polozkaZCennika(zaklad({ cena: { nakupMj: null, cennikovaCena: '120', rabat: '0.12' }, predvoleneMnozstvo: '2.5' }), { id: 'n' })).toMatchObject({
      rezim: 'list',
      cennikovaCena: '120',
      rabat: '0.12',
      mnozstvo: '2.5',
    })
    expect(polozkaZCennika(zaklad({ cena: null }), { id: 'n' })).toMatchObject({ rezim: 'inherit', nakupMj: null })
  })

  it('predvolená väzba: zákazka má výmeru a MJ sedí → naviazané (bez vlastného množstva); inak bez väzby', () => {
    expect(polozkaZCennika(zaklad({ predvolenaVazba: 'steny' }), { id: 'n', vymery: VYMERY })).toMatchObject({ vazba: 'steny', mnozstvo: null, vazbaPrerusena: false })
    expect(polozkaZCennika(zaklad({ predvolenaVazba: 'steny', mj: 'm²' }), { id: 'n', vymery: VYMERY })).toMatchObject({ vazba: 'steny' })
    // MJ nesedí, výmera chýba, bez výmer
    expect(polozkaZCennika(zaklad({ predvolenaVazba: 'obvod' }), { id: 'n', vymery: VYMERY })).toMatchObject({ vazba: null, mnozstvo: '1' })
    expect(polozkaZCennika(zaklad({ predvolenaVazba: 'stropy' }), { id: 'n', vymery: VYMERY })).toMatchObject({ vazba: null })
    expect(polozkaZCennika(zaklad({ predvolenaVazba: 'steny' }), { id: 'n' })).toMatchObject({ vazba: null })
    // položka bez MJ dostane MJ výmery; výmera bez MJ = m2
    expect(polozkaZCennika(zaklad({ predvolenaVazba: 'obvod', mj: '' }), { id: 'n', vymery: VYMERY })).toMatchObject({ vazba: 'obvod', mj: 'bm' })
    expect(polozkaZCennika(zaklad({ predvolenaVazba: 'bez_mj', mj: '' }), { id: 'n', vymery: VYMERY })).toMatchObject({ vazba: 'bez_mj', mj: 'm2' })
    expect(vazbaZCennika({ mj: 'm2', predvolenaVazba: 'bez_mj' }, VYMERY)?.kod).toBe('bez_mj')
  })

  it('výsledok je platná operácia polozka.pridaj (prejde aplikujDavku aj s väzbou)', () => {
    const r = malyRozpocet()
    const nova = polozkaZCennika(zaklad({ predvolenaVazba: 'a', mj: 'm2' }), { id: 'n9', vymery: r.vymery })
    const v = aplikujOperaciu(r, pridajPolozku('m1', 's1', nova)[0]!)
    expect(v.ok).toBe(true)
    if (v.ok) expect(v.rozpocet.moduly[0]?.polozky.find((p) => p.id === 'n9')).toMatchObject({ vazba: 'a', katalogPolozkaId: zaklad().id })
  })

  it('údaje do cenníka, MJ: porovnanie, značka do číselníka, MJ z výmery', () => {
    expect(udajeCennika({ miestnost: '1.02', popis: ' riadok 1\r\nriadok 2 ', blok: 'X', kodProduktu: 'EAN 1', profesia: '  ' })).toEqual({
      popis: 'riadok 1\nriadok 2',
      kodProduktu: 'EAN 1',
    })
    expect(rovnakaMj('m²', 'm2')).toBe(true)
    expect(rovnakaMj(' ks. ', 'ks')).toBe(true)
    expect(rovnakaMj('bm', 'm')).toBe(false)
    expect([znackaMj(' m2 '), znackaMj('sety'), znackaMj('ks')]).toEqual(['m²', 'set', 'ks'])
    expect([jeMjVymery('m²'), jeMjVymery('bm'), jeMjVymery('m'), jeMjVymery('ks'), jeMjVymery('')]).toEqual([true, true, true, false, false])
    // „z výmery“: m a bm sú tá istá dĺžka, plocha s dĺžkou nie
    expect([rovnakaJednotkaVymery('bm', 'm'), rovnakaJednotkaVymery('m', 'bm'), rovnakaJednotkaVymery('m²', 'm2'), rovnakaJednotkaVymery('bm', 'm2'), rovnakaJednotkaVymery('ks', 'm')]).toEqual([
      true,
      true,
      true,
      false,
      false,
    ])
    expect([jednotkaNovejVymery('bm'), jednotkaNovejVymery(' m '), jednotkaNovejVymery('m²'), jednotkaNovejVymery('ks')]).toEqual(['bm', 'm', 'm2', 'm2'])
  })
})

describe('sekcie', () => {
  const sablona = [
    { id: 's2', nazov: 'Práce murárske', poradie: 2 },
    { id: 's1', nazov: 'Práce búracie', poradie: 1 },
    { id: 's3', nazov: 'práce búracie', poradie: 3 },
  ]
  const p = (nazov: string, sekcia: string, poradie = 0) => ({ nazov, sekcia, poradie })

  it('poradie šablóny (aj prázdne sekcie), potom sekcie mimo šablóny, nakoniec nezaradené; v sekcii poradie a názov', () => {
    const skupiny = zoskupDoSekcii(
      [p('B', ' PRÁCE BÚRACIE ', 2), p('A', 'Práce búracie', 2), p('Č', 'Iné', 0), p('X', ''), p('Ž', 'Dokončovacie'), p('C', 'Práce búracie', 1)],
      sablona,
    )
    expect(skupiny.map((s) => [s.nazov, s.sablonaId, s.nezaradene, s.polozky.map((x) => x.nazov)])).toEqual([
      ['Práce búracie', 's1', false, ['C', 'A', 'B']],
      ['Práce murárske', 's2', false, []],
      ['Dokončovacie', null, false, ['Ž']],
      ['Iné', null, false, ['Č']],
      ['', null, true, ['X']],
    ])
    expect(zoskupDoSekcii([p('A', 'Práce murárske')], sablona).map((s) => s.kluc)).toEqual(['práce búracie', 'práce murárske'])
  })

  it('sekcia zákazky podľa názvu (prvá v poradí), chýbajúce sekcie šablóny', () => {
    const sekcie = [
      { id: 'b', nazov: 'Interiérové dvere', poradie: 4 },
      { id: 'a', nazov: 'interiérové dvere ', poradie: 3 },
    ]
    expect(sekciaZakazky(sekcie, 'Interiérové DVERE')?.id).toBe('a')
    expect(sekciaZakazky(sekcie, 'Kovanie')).toBeNull()
    expect(sekciaZakazky(sekcie, '  ')).toBeNull()
    expect(chybajuceSekcie(sablona, [{ nazov: 'práce murárske' }])).toEqual(['Práce búracie'])
    expect(chybajuceSekcie([...sablona, { id: 'x', nazov: ' ', poradie: 9 }], [])).toEqual(['Práce búracie', 'Práce murárske'])
    expect(klucSekcie('  Práce  ')).toBe('práce')
  })

  it('operácie chýbajúcich sekcií šablóny: na koniec modulu, existujúce (aj inak napísané) a neznámy modul sa preskočia', () => {
    const r = malyRozpocet()
    let i = 0
    const ops = operacieChybajucichSekcii(r, { m1: ['Druhá', 'Nová A', 'nová a', 'Nová B'], m9: ['X'] }, () => `n${++i}`)
    expect(ops).toEqual([
      { typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 'n1', nazov: 'Nová A' } },
      { typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 'n2', nazov: 'Nová B' } },
    ])
    const v = aplikujDavku(r, ops)
    expect(v.ok && v.rozpocet.moduly[0]?.sekcie.map((s) => s.nazov)).toEqual(['Prvá', 'Druhá', 'Tretia', 'Nová A', 'Nová B'])
  })
})

describe('hľadanie', () => {
  const cennik: { nazov: string; kod: string | null; udaje: Record<string, string> }[] = [
    { nazov: 'Dlažba Marazzi 60 × 60', kod: null, udaje: { vyrobca: 'Marazzi' } },
    { nazov: 'Penetrácia hĺbková', kod: 'PEN-01', udaje: {} },
    { nazov: 'Batéria umývadlová', kod: null, udaje: { vyrobca: 'Grohe', kodProduktu: '23455000' } },
  ]
  it('názov, kód, výrobca a kód produktu bez diakritiky; všetky slová; prázdny dotaz = všetko', () => {
    expect(hladajVCenniku(cennik, 'dlazba').map((x) => x.nazov)).toEqual(['Dlažba Marazzi 60 × 60'])
    expect(hladajVCenniku(cennik, 'pen-01')).toHaveLength(1)
    expect(hladajVCenniku(cennik, 'GROHE 2345')).toHaveLength(1)
    expect(hladajVCenniku(cennik, 'grohe dlažba')).toHaveLength(0)
    expect(hladajVCenniku(cennik, '  ')).toHaveLength(3)
    expect(zhodaHladania(cennik[1]!, 'HĹBKOVÁ')).toBe(true)
    expect(zhodaHladania(cennik[1]!, '')).toBe(true)
    expect(zhodaHladania(cennik[1]!, 'grohe')).toBe(false)
  })

  it('aj materiál / popis a typ („chróm“ nájde chrómové batérie); ostatné kľúče údajov nie', () => {
    const sPopisom = [
      ...cennik,
      { nazov: 'Batéria umývadlová podom.', kod: null, udaje: { vyrobca: 'Tres', popis: 'chróm, s termostatom' } },
      { nazov: 'Sprchová hlavica', kod: null, udaje: { typ: 'Chróm lesk' } },
      { nazov: 'Radiátor', kod: null, udaje: { rozmer: 'chrom 600' } },
    ]
    expect(hladajVCenniku(sPopisom, 'chrom').map((x) => x.nazov)).toEqual(['Batéria umývadlová podom.', 'Sprchová hlavica'])
    expect(hladajVCenniku(sPopisom, 'tres termostat')).toHaveLength(1)
    expect(hladajVCenniku(sPopisom, 'chróm dlažba')).toHaveLength(0)
  })
})

describe('párovanie so zákazkou', () => {
  it('položky z cenníka (aj viackrát), mimo cenníka bez odkazu a s odkazom mimo zoznamu', () => {
    const polozky = [
      polozkaTestu({ id: 'p1', katalogPolozkaId: 'k1' }),
      polozkaTestu({ id: 'p2', katalogPolozkaId: null }),
      polozkaTestu({ id: 'p3', katalogPolozkaId: 'k1' }),
      polozkaTestu({ id: 'p4', katalogPolozkaId: 'archivovana' }),
    ]
    expect(parovanieModulu(polozky, new Set(['k1', 'k2']))).toEqual({
      podlaCennika: { k1: ['p1', 'p3'] },
      mimoCennika: [
        { polozkaId: 'p2', dovod: 'bezOdkazu' },
        { polozkaId: 'p4', dovod: 'mimoZoznamu' },
      ],
    })
  })

  it('návrh existujúcej položky cenníka: názov bez diakritiky a interpunkcie, rovnaká MJ', () => {
    const cennik = [
      { id: 'a', nazov: 'Pokládka dlažby 60 x 60 cm', mj: 'm2' },
      { id: 'b', nazov: 'Pokladka dlazby 60x60', mj: 'm2' },
      { id: 'c', nazov: 'Pokládka dlažby 60 x 60 cm', mj: 'ks' },
    ]
    expect(najdiVCenniku({ predmet: 'POKLÁDKA dlažby 60 x 60 cm.', mj: 'm²' }, cennik)?.id).toBe('a')
    expect(najdiVCenniku({ predmet: 'Pokládka dlažby 60 x 60 cm', mj: 'ks' }, cennik)?.id).toBe('c')
    expect(najdiVCenniku({ predmet: 'Iné', mj: 'm2' }, cennik)).toBeNull()
    expect(najdiVCenniku({ predmet: ' – ', mj: 'm2' }, cennik)).toBeNull()
    expect(klucPredmetu('Pokládka  dlažby', ' M2 ')).toBe(klucPredmetu('pokladka dlazby', 'm2'))
  })
})
