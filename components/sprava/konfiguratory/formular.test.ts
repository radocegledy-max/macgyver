import { describe, expect, it } from 'vitest'
import type { NastavenieKonfiguratora } from '@/lib/sprava/typy'
import {
  chybyTextov,
  novyKluc,
  podielVPoli,
  poliaPrirazky,
  poliaTextov,
  poradiePoPosune,
  poradieVSkupine,
  sucetPercent,
  textyZmenene,
  vstupTextov,
  zmenenePolia,
  zvysokDoSto,
  type PoliaTextov,
} from './formular'

const NASTAVENIE: NastavenieKonfiguratora = {
  kod: 'podlaha',
  nazov: 'Podlaha',
  cislo: 5,
  skupina: 'povrchy',
  poradie: 5,
  skryty: false,
  predvoleneZapnuty: true,
  predvolenaPrirazka: '0.2',
  efektivnaPrirazka: '0.2',
  minimalnaPrirazka: null,
  efektivnaMinimalnaPrirazka: null,
  popis: 'Laminát a vinyl',
  predvolenePoznamky: ['Podklad musí byť suchý.'],
  predvolenyTermin: { rezim: 'dohoda', od: null, do: null, text: 'cca 5 týždňov' },
  predvolenePlatby: [
    { podiel: '0.333333', udalost: 'záloha' },
    { podiel: '0.666667', udalost: 'po pokládke' },
  ],
  maDefiniciu: true,
  verziaRiadku: 3,
  zmenene: null,
}

describe('poradie dlaždice v skupine (krok 1)', () => {
  // skupina povrchy v poradí podlaha, okná, dvere (dvere majú vlastné poradie pred kamenárstvom), stavba osobitne
  const vsetky = [
    { kod: 'stavba-praca', skupina: 'stavba', poradie: 2, cislo: 1 },
    { kod: 'stavba-material', skupina: 'stavba', poradie: 1, cislo: 2 },
    { kod: 'podlaha', skupina: 'povrchy', poradie: 5, cislo: 5 },
    { kod: 'okna', skupina: 'povrchy', poradie: 7, cislo: 7 },
    { kod: 'dvere', skupina: 'povrchy', poradie: 8, cislo: 11 },
  ] as const

  it('poradie v skupine a počet', () => {
    expect(poradieVSkupine(vsetky, 'okna')).toEqual({ poradie: 2, pocet: 3 })
    expect(poradieVSkupine(vsetky, 'stavba-material')).toEqual({ poradie: 1, pocet: 2 })
    expect(poradieVSkupine(vsetky, 'nie')).toBeNull()
  })

  it('posun vymení susedov v skupine, poradie ostatných skupín sa zachová; na kraji skupiny null', () => {
    expect(poradiePoPosune(vsetky, 'okna', -1)).toEqual(['stavba-material', 'stavba-praca', 'okna', 'podlaha', 'dvere'])
    expect(poradiePoPosune(vsetky, 'okna', 1)).toEqual(['stavba-material', 'stavba-praca', 'podlaha', 'dvere', 'okna'])
    expect(poradiePoPosune(vsetky, 'podlaha', -1)).toBeNull()
    expect(poradiePoPosune(vsetky, 'dvere', 1)).toBeNull()
    expect(poradiePoPosune(vsetky, 'nie', 1)).toBeNull()
  })
})

describe('nastavenia konfigurátora – formuláre', () => {
  it('polia z nastavenia: percentá v poli, prázdne = spoločná; kľúče riadkov podľa poradia (hydratácia)', () => {
    // popis na dlaždici sa vo formulári už neupravuje (Koncept 3 ho nikde neukazuje)
    expect(poliaPrirazky(NASTAVENIE)).toEqual({ predvolenaPrirazka: '20', minimalnaPrirazka: '', predvoleneZapnuty: true, skryty: false })
    expect(poliaPrirazky({ ...NASTAVENIE, predvolenaPrirazka: null, minimalnaPrirazka: '0.125', skryty: true })).toEqual({
      predvolenaPrirazka: '',
      minimalnaPrirazka: '12,5',
      predvoleneZapnuty: true,
      skryty: true,
    })
    const f = poliaTextov(NASTAVENIE)
    expect(f).toEqual({
      poznamky: [{ kluc: 'p0', text: 'Podklad musí byť suchý.' }],
      termin: 'cca 5 týždňov',
      platby: [
        { kluc: 's0', podiel: '33,3333', udalost: 'záloha' },
        { kluc: 's1', podiel: '66,6667', udalost: 'po pokládke' },
      ],
    })
    expect(podielVPoli('0.5')).toBe('50')
    expect(novyKluc()).not.toBe(novyKluc())
  })

  it('zmenené polia: text bez okrajových medzier, čísla podľa hodnoty', () => {
    expect(zmenenePolia({ popis: 'a', skryty: false }, { popis: ' a ', skryty: true })).toEqual({ skryty: true })
    expect(zmenenePolia({ p: '20', m: '' }, { p: '20,0', m: '15' }, ['p', 'm'])).toEqual({ m: '15' })
    expect(zmenenePolia({ p: '20' }, { p: 'x' }, ['p'])).toEqual({ p: 'x' })
  })

  it('texty: vstup pre server (termín vždy dohodou), zmena oproti uloženému, súčet a zvyšok splátok', () => {
    const f = poliaTextov(NASTAVENIE)
    expect(vstupTextov(f)).toEqual({
      predvolenePoznamky: ['Podklad musí byť suchý.'],
      predvolenyTermin: { rezim: 'dohoda', od: null, do: null, text: 'cca 5 týždňov' },
      predvolenePlatby: [
        { podiel: '33,3333', udalost: 'záloha' },
        { podiel: '66,6667', udalost: 'po pokládke' },
      ],
    })
    expect(textyZmenene(f, NASTAVENIE)).toBe(false)
    expect(textyZmenene({ ...f, poznamky: [...f.poznamky, { kluc: 'n1', text: '  ' }] }, NASTAVENIE)).toBe(false)
    expect(textyZmenene({ ...f, termin: 'do 2 týždňov' }, NASTAVENIE)).toBe(true)
    expect(textyZmenene({ ...f, platby: f.platby.slice(0, 1) }, NASTAVENIE)).toBe(true)
    expect(textyZmenene({ ...f, platby: [{ ...f.platby[0]!, udalost: 'iná' }, f.platby[1]!] }, NASTAVENIE)).toBe(true)
    expect(textyZmenene({ ...f, platby: [{ ...f.platby[0]!, podiel: 'x' }, f.platby[1]!] }, NASTAVENIE)).toBe(true)
    expect(textyZmenene({ ...f, poznamky: [] }, NASTAVENIE)).toBe(true)
    expect(sucetPercent(f.platby)).toBe('100')
    expect(sucetPercent([])).toBeNull()
    expect(sucetPercent([{ podiel: '30' }, { podiel: 'x' }])).toBe('30')
    expect(zvysokDoSto([{ podiel: '30' }])).toBe('70')
    expect(zvysokDoSto([{ podiel: '60' }, { podiel: '50' }])).toBe('0')
    expect(zvysokDoSto([])).toBe('100')
  })

  it('hlášky pri poliach z tej istej schémy ako server', () => {
    const f: PoliaTextov = {
      poznamky: [{ kluc: 'a', text: 'x'.repeat(4001) }],
      termin: 'y'.repeat(501),
      platby: [
        { kluc: 'b', podiel: '0', udalost: 'z'.repeat(301) },
        { kluc: 'c', podiel: '40', udalost: '' },
      ],
    }
    const ch = chybyTextov(f)
    expect(Object.keys(ch).sort()).toEqual(['platby.0.podiel', 'platby.0.udalost', 'poznamky.0', 'termin'])
    expect(chybyTextov({ poznamky: [], termin: '', platby: [{ kluc: 'a', podiel: '40', udalost: '' }] })).toEqual({
      platby: 'Súčet splátok je 40 %, musí byť 100 % (alebo bez splátok).',
    })
    expect(chybyTextov(poliaTextov(NASTAVENIE))).toEqual({})
  })
})
