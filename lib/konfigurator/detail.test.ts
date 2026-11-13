import { describe, expect, it } from 'vitest'

import { NB, vyhodnotVymery } from '@/lib/kalkulacia'
import type { Vymera } from '@/lib/kalkulacia'

import { moznostiVazby, sekcieNaPresun, upozornenieMj } from './detail'
import { udajeRiadku } from './riadok'

const VYMERY: Vymera[] = [
  { kod: 'b', nazov: 'Plocha stropov', mj: 'm2', poradie: 2, hodnota: '36', vyraz: null },
  { kod: 'a', nazov: 'Plocha stien', mj: 'm2', poradie: 1, hodnota: '72.8', vyraz: null },
  { kod: 'c', nazov: 'Steny + 10 %', mj: '', poradie: 3, hodnota: null, vyraz: 'a * 1,1' },
  { kod: 'd', nazov: 'Lišty', mj: 'bm', poradie: 4, hodnota: null, vyraz: null },
  { kod: 'e', nazov: 'Chybná', mj: 'm2', poradie: 5, hodnota: null, vyraz: 'neexistuje + 1' },
]
const VYHODNOTENE = vyhodnotVymery(VYMERY)

describe('moznostiVazby (R53)', () => {
  it('zadané aj odvodené výmery v poradí, „Názov · hodnota jednotka“, bez hodnoty „—“', () => {
    expect(moznostiVazby(VYMERY, VYHODNOTENE, null)).toEqual([
      { kod: 'a', text: `Plocha stien · 72,80${NB}m²` },
      { kod: 'b', text: `Plocha stropov · 36,00${NB}m²` },
      { kod: 'c', text: `Steny + 10 % · 80,08${NB}m²` },
      { kod: 'd', text: `Lišty · —${NB}bm` },
      { kod: 'e', text: `Chybná · —${NB}m²` },
    ])
  })

  it('zákazka bez výmer nemá voľby; väzba na výmeru, ktorá v zákazke nie je, ostane ako voľba', () => {
    expect(moznostiVazby([], vyhodnotVymery([]), null)).toEqual([])
    expect(moznostiVazby([], vyhodnotVymery([]), 'steny')).toEqual([{ kod: 'steny', text: 'steny · —' }])
    expect(moznostiVazby(VYMERY, VYHODNOTENE, 'a')).toHaveLength(5)
  })
})

describe('upozornenieMj', () => {
  const p = (mj: string, vazba: string | null, vazbaPrerusena = false) => ({ mj, vazba, vazbaPrerusena })

  it('aktívna väzba s inou MJ', () => {
    expect(upozornenieMj(p('ks', 'a'), VYMERY)).toBe('MJ nesedí: položka „ks“, výmera „m²“.')
    expect(upozornenieMj(p('m2', 'd'), VYMERY)).toBe('MJ nesedí: položka „m²“, výmera „bm“.')
  })

  it('rovnaká MJ (aj „m²“ = „m2“, výmera bez MJ = m²), bez MJ, bez väzby, prerušená, neznáma výmera → null', () => {
    expect(upozornenieMj(p('m2', 'a'), VYMERY)).toBeNull()
    expect(upozornenieMj(p('m²', 'c'), VYMERY)).toBeNull()
    expect(upozornenieMj(p('BM.', 'd'), VYMERY)).toBeNull()
    // dĺžka: m = bm (výber „z výmery“ ich ponúka rovnako)
    expect(upozornenieMj(p('m', 'd'), VYMERY)).toBeNull()
    expect(upozornenieMj(p(' ', 'a'), VYMERY)).toBeNull()
    expect(upozornenieMj(p('ks', null), VYMERY)).toBeNull()
    expect(upozornenieMj(p('ks', 'a', true), VYMERY)).toBeNull()
    expect(upozornenieMj(p('ks', 'neexistuje'), VYMERY)).toBeNull()
  })
})

describe('sekcieNaPresun (R58)', () => {
  it('ostatné sekcie v poradí s číslom z hlavičky sekcie; jediná sekcia → []', () => {
    const sekcie = [
      { id: 's3', nazov: 'Interiérové dvere', poradie: 3 },
      { id: 's1', nazov: 'Vstupné dvere', poradie: 1 },
      { id: 's2', nazov: 'Interiérové dvere', poradie: 2 },
    ]
    expect(sekcieNaPresun(sekcie, 's2')).toEqual([
      { id: 's1', text: '01 Vstupné dvere' },
      { id: 's3', text: '03 Interiérové dvere' },
    ])
    expect(sekcieNaPresun([{ id: 's1', nazov: 'Jediná', poradie: 1 }], 's1')).toEqual([])
  })
})

describe('udajeRiadku (R54)', () => {
  it('krátke polia v poradí hárku, popis zvlášť', () => {
    const u = udajeRiadku('podlaha', { cislo: '1', popis: 'Dub Lausanne svetlý', kodProduktu: 'EHL085', miestnost: '1.03, 1.04', vyrobca: 'EGGER' })
    expect(u.kratke.map((x) => `${x.popis} ${x.hodnota}`)).toEqual(['Miestnosť 1.03, 1.04', 'Výrobca EGGER', 'Kód produktu EHL085'])
    expect(u.popis).toBe('Dub Lausanne svetlý')
  })

  it('bez údajov (aj iba interné kľúče) nič; iba popis', () => {
    expect(udajeRiadku('podlaha', { cislo: '1', blok: 'X' })).toEqual({ kratke: [], popis: null })
    expect(udajeRiadku('stavba-praca', { popis: 'Sadrová omietka' })).toEqual({ kratke: [], popis: 'Sadrová omietka' })
  })
})
