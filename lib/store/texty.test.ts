import { describe, expect, it } from 'vitest'

import { malyRozpocet } from '@/lib/testy/operacie'

import { formatujCas, nazovEntity, textKonfliktu } from './texty'
import type { PamatVyberu } from './vyber'
import { plytkoRovnake, vyber } from './vyber'

describe('texty obchodu', () => {
  it('čas v Europe/Bratislava (zimný aj letný), neplatný čas', () => {
    expect(formatujCas('2026-11-11T21:05:00Z')).toBe('11. 11. 2026 o 22:05')
    expect(formatujCas('2026-07-01T10:00:00Z')).toBe('1. 7. 2026 o 12:00')
    expect(formatujCas('2026-12-31T23:30:00Z')).toBe('1. 1. 2027 o 00:30')
    expect(formatujCas('včera')).toBe('')
  })

  it('názov entity v akuzatíve: položka, sekcia, výmera, modul, nastavenia zákazky; neznáma entita', () => {
    const r = malyRozpocet()
    const bezNazvu = { ...r, moduly: r.moduly.map((m) => ({ ...m, polozky: m.polozky.map((p) => ({ ...p, predmet: '' })) })) }
    expect([
      nazovEntity('polozka:p1', r),
      nazovEntity('polozka:p1', bezNazvu),
      nazovEntity('sekcia:s2', r),
      nazovEntity('vymera:a', r),
      nazovEntity('modul:m2', r),
      nazovEntity('rozpocet', r),
      nazovEntity('polozka:nie', r),
      nazovEntity('sekcia:nie', r),
      nazovEntity('vymera:nie', r),
      nazovEntity('modul:nie', r),
    ]).toEqual([
      'položku „P1“',
      'položku „bez názvu“',
      'sekciu „Druhá“',
      'výmeru „Výmera A“',
      'modul „Modul 2“',
      'nastavenia zákazky',
      'údaje',
      'údaje',
      'údaje',
      'údaje',
    ])
    // hľadá sa postupne v stave servera aj v stave klienta
    expect(nazovEntity('polozka:p1', { ...r, moduly: [] }, r)).toBe('položku „P1“')
  })

  it('hláška konfliktu s časom aj bez neho', () => {
    expect(textKonfliktu('nastavenia zákazky', 'Ján', '2026-11-11T08:00:00Z')).toBe(
      'Nastavenia zákazky medzitým zmenil používateľ Ján 11. 11. 2026 o 09:00. Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila.',
    )
    expect(textKonfliktu('modul „Okná“', 'Ján', '')).toBe(
      'Modul „Okná“ medzitým zmenil používateľ Ján. Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila.',
    )
  })
})

describe('výber so stabilnou referenciou', () => {
  it('rovnaká snímka a selektor → zapamätaná hodnota; rovnaká hodnota → predchádzajúci objekt', () => {
    type Stav = { a: number; b: number }
    const pamat: PamatVyberu<Stav, { a: number }> = { current: null }
    let volani = 0
    const sel = (s: Stav) => {
      volani++
      return { a: s.a }
    }
    const s1 = { a: 1, b: 1 }
    const v1 = vyber(pamat, s1, sel, plytkoRovnake)
    expect(vyber(pamat, s1, sel, plytkoRovnake)).toBe(v1)
    expect(volani).toBe(1)
    // nová snímka, rovnaká vybraná hodnota → ten istý objekt
    expect(vyber(pamat, { a: 1, b: 2 }, sel, plytkoRovnake)).toBe(v1)
    // nový inline selektor nad tou istou snímkou sa vyhodnotí
    expect(vyber(pamat, s1, (s) => ({ a: s.a }), plytkoRovnake)).toBe(v1)
    // iná hodnota → nový objekt
    const v2 = vyber(pamat, { a: 2, b: 2 }, sel, plytkoRovnake)
    expect(v2).toEqual({ a: 2 })
    expect(v2).not.toBe(v1)
    // Object.is pri odvodených objektoch vždy vráti nový objekt
    expect(vyber(pamat, { a: 2, b: 3 }, sel, Object.is)).not.toBe(v2)
  })

  it('plytká zhoda', () => {
    expect(plytkoRovnake(1, 1)).toBe(true)
    expect(plytkoRovnake({ a: 1, b: [1] }, { a: 1, b: [1] })).toBe(false)
    const pole = [1]
    expect(plytkoRovnake({ a: 1, b: pole }, { a: 1, b: pole })).toBe(true)
    expect(plytkoRovnake([1, 2], [1, 2])).toBe(true)
    expect(plytkoRovnake([1, 2], { 0: 1, 1: 2 })).toBe(false)
    expect(plytkoRovnake({ a: 1 }, { a: 1, b: 2 })).toBe(false)
    expect(plytkoRovnake({ a: 1, c: 2 }, { a: 1, b: 2 })).toBe(false)
    expect(plytkoRovnake<unknown>(null, {})).toBe(false)
    expect(plytkoRovnake<unknown>('a', 'b')).toBe(false)
  })
})
