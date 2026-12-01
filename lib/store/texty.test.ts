import { describe, expect, it } from 'vitest'

import { malyRozpocet } from '@/lib/testy/operacie'

import { formatujCas, nazovEntity, stavPriListe, textKonfliktu, textNeulozenych, textObnovy, TEXTY, vetaUpravovali, vetaZamknutia } from './texty'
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
      'konfigurátor „Modul 2“',
      'nastavenia zákazky',
      'údaje',
      'údaje',
      'údaje',
      'údaje',
    ])
    // hľadá sa postupne v stave servera aj v stave klienta
    expect(nazovEntity('polozka:p1', { ...r, moduly: [] }, r)).toBe('položku „P1“')
    // miestnosť (kolo k23)
    const sMiestnostou = { ...r, miestnosti: [{ kod: 'm1', nazov: 'WC', poradie: 1, dlzka: '1', sirka: '1', vyska: null, dvere: 1, okna: 0, znacky: [] }] }
    expect([nazovEntity('miestnost:m1', sMiestnostou), nazovEntity('miestnost:m9', sMiestnostou)]).toEqual(['miestnosť „WC“', 'údaje'])
  })

  it('hláška konfliktu s časom aj bez neho', () => {
    expect(textKonfliktu('nastavenia zákazky', 'Ján', '2026-11-11T08:00:00Z')).toBe(
      'Nastavenia zákazky medzitým zmenil používateľ Ján 11. 11. 2026 o 09:00. Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila. Ak ju ešte chcete, spravte ju znova.',
    )
    expect(textKonfliktu('modul „Okná“', 'Ján', '')).toBe(
      'Modul „Okná“ medzitým zmenil používateľ Ján. Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila. Ak ju ešte chcete, spravte ju znova.',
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

describe('texty kola k23', () => {
  it('Vrátiť / Znova pri konflikte, obnova, neuložené', () => {
    expect(textKonfliktu('položku „A“', 'Ján', '', 'spat')).toBe('Vrátiť sa nedalo: položku „A“ medzitým zmenil používateľ Ján. Zobrazuje sa aktuálny stav.')
    expect(textKonfliktu('položku „A“', 'Ján', '2026-11-11T08:00:00Z', 'znova')).toBe(
      'Zopakovať sa nedalo: položku „A“ medzitým zmenil používateľ Ján 11. 11. 2026 o 09:00. Zobrazuje sa aktuálny stav.',
    )
    expect(textObnovy('konfigurátor „Okná“', null)).toBe('Konfigurátor „Okná“ medzitým zmenil iný používateľ. Zobrazuje sa aktuálny stav – vašu predošlú zmenu tam už Vrátiť nevráti.')
    expect([textNeulozenych(3, true), textNeulozenych(1, false)]).toEqual(['Neuložené (3) – bez pripojenia', 'Neuložené (1) – nepodarilo sa uložiť'])
  })

  it('kto pred chvíľou upravoval zákazku: nikto, jeden, dvaja, traja', () => {
    expect(vetaUpravovali([])).toBeNull()
    expect(vetaUpravovali([{ meno: 'Kópia Admin', kde: 'Elektroinštalácia' }])).toBe('Zákazku pred chvíľou upravoval aj používateľ Kópia Admin (Elektroinštalácia)')
    expect(vetaUpravovali([{ meno: 'Eva', kde: null }, { meno: 'Ján', kde: 'Výmery' }])).toBe('Zákazku pred chvíľou upravovali aj používatelia Eva a Ján (Výmery)')
    expect(vetaUpravovali([{ meno: 'A', kde: null }, { meno: 'B', kde: null }, { meno: 'C', kde: 'Ponuka' }])).toBe(
      'Zákazku pred chvíľou upravovali aj používatelia A, B a C (Ponuka)',
    )
  })

  it('uzamknutá verzia: novšia verzia alebo odoslanie, s menom aj bez', () => {
    expect(vetaZamknutia({ cislo: 3, odoslal: 'Kópia Admin', novsia: { cislo: 4, vytvoril: 'Kópia Admin' } })).toBe(
      'Verziu 4 medzitým vytvoril používateľ Kópia Admin – vaša posledná zmena sa neuložila.',
    )
    expect(vetaZamknutia({ cislo: 3, odoslal: null, novsia: { cislo: 4, vytvoril: null } })).toBe('Verziu 4 medzitým vytvoril iný používateľ – vaša posledná zmena sa neuložila.')
    expect(vetaZamknutia({ cislo: 3, odoslal: 'Eva', novsia: null })).toBe('Verziu 3 medzitým odoslal klientovi používateľ Eva – vaša posledná zmena sa neuložila.')
    expect(vetaZamknutia({ cislo: 3, odoslal: null, novsia: null })).toBe('Verziu 3 medzitým odoslal klientovi iný používateľ – vaša posledná zmena sa neuložila.')
  })
})

describe('stav ukladania pri lište (kolo k23 a-A2)', () => {
  const nic = { bezPripojenia: false, dlho: false, prave: false }
  it('chyba so Skúsiť znova, dlhé ukladanie, krátko Uložené, inak nič', () => {
    expect(stavPriListe({ stav: 'chyba', zmeny: 3 }, { ...nic, bezPripojenia: true })).toEqual({ text: 'Neuložené (3) – bez pripojenia', skusitZnova: true })
    expect(stavPriListe({ stav: 'uklada', zmeny: 1 }, nic)).toBeNull()
    expect(stavPriListe({ stav: 'uklada', zmeny: 1 }, { ...nic, dlho: true })).toEqual({ text: TEXTY.uklada, skusitZnova: false })
    expect(stavPriListe({ stav: 'ulozene', zmeny: 0 }, nic)).toBeNull()
    expect(stavPriListe({ stav: 'ulozene', zmeny: 0 }, { ...nic, prave: true })).toEqual({ text: 'Uložené', skusitZnova: false })
    expect(stavPriListe({ stav: 'konflikt', zmeny: 0 }, { bezPripojenia: true, dlho: true, prave: true })).toBeNull()
  })

  it('k24 a-A3: prihlásenie skončilo – veta s „Prihlásiť sa“ (bez „Skúsiť znova“), aj bez pripojenia', () => {
    const nic = { bezPripojenia: false, dlho: false, prave: false }
    const veta = { text: 'Prihlásenie skončilo – zmeny sa neuložili', skusitZnova: false, prihlasit: true }
    expect(stavPriListe({ stav: 'neprihlaseny', zmeny: 2 }, nic)).toEqual(veta)
    expect(stavPriListe({ stav: 'neprihlaseny', zmeny: 2 }, { bezPripojenia: true, dlho: true, prave: false })).toEqual(veta)
    expect(TEXTY.prihlasitSa).toBe('Prihlásiť sa')
  })
})
