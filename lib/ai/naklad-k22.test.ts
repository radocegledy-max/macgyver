import { describe, expect, it } from 'vitest'
import { d } from '@/lib/kalkulacia/desatinne'
import { usd } from '@/lib/kalkulacia/format'
import type { Ucel } from './konfiguracia'
import { NAZVY_UCELOV, nazovUcelu, rozpisNakladu, UCEL_INE } from './naklad'

/**
 * Rozpis nákladu AI podľa účelu (kolo k22, zvyšok k21 C11): každý účel, ktorý kód zapisuje, má ľudský názov, neznámy
 * je „iné“; ukázané časti dajú presne ukázaný celok.
 */

const nb = (t: string) => t.replace(/[  ]/g, ' ')

describe('názvy účelov', () => {
  it('všetky účely, ktoré kód zapisuje, majú ľudský názov; skúšobné a neznáme = „iné“', () => {
    const zapisovane: Ucel[] = ['poradca', 'agent', 'navrh_ceny', 'suvislosti', 'sprievodca', 'text_ponuky', 'poznamky', 'email', 'zhrnutie_zmien', 'import_ponuky']
    for (const u of zapisovane) expect(NAZVY_UCELOV[u], u).toBeTruthy()
    expect(nazovUcelu('sprievodca')).toBe('sprievodca novej zákazky')
    expect(nazovUcelu('text_ponuky')).toBe('texty ponuky')
    expect(nazovUcelu('email')).toBe('texty ponuky')
    expect(nazovUcelu('navrh_ceny')).toBe('návrhy cien')
    expect(nazovUcelu('agent')).toBe('voľné príkazy agenta')
    expect(nazovUcelu('poradca')).toBe('voľné príkazy agenta')
    for (const u of ['evaluacia', 'overenie', 'nieco_nove', '']) expect(nazovUcelu(u)).toBe(UCEL_INE)
    // žiadne tokeny ani modely v názvoch
    expect(Object.values(NAZVY_UCELOV).join(' ')).not.toMatch(/token|claude|model|cache/i)
  })
})

describe('rozpis podľa účelu', () => {
  it('účely s tým istým názvom spolu, od najdrahšieho, „iné“ na konci; celok = súčet', () => {
    const r = rozpisNakladu([
      { ucel: 'text_ponuky', nakladUsd: '0.03' },
      { ucel: 'email', nakladUsd: '0.02' },
      { ucel: 'sprievodca', nakladUsd: '0.2' },
      { ucel: 'evaluacia', nakladUsd: '0.5' },
      { ucel: 'agent', nakladUsd: '0.01' },
      { ucel: 'poradca', nakladUsd: '0.01' },
    ])
    expect(r.casti).toEqual([
      { nazov: 'sprievodca novej zákazky', nakladUsd: '0.2' },
      { nazov: 'texty ponuky', nakladUsd: '0.05' },
      { nazov: 'voľné príkazy agenta', nakladUsd: '0.02' },
      { nazov: 'iné', nakladUsd: '0.5' },
    ])
    expect(r.spolu).toBe('0.77')
    expect(r.casti.reduce((s, c) => s.plus(c.nakladUsd), d('0')).eq(r.spolu)).toBe(true)
  })

  it('ukázané časti (najviac 4 desatinné miesta) dajú presne ukázaný celok – zvyšky po najväčšom', () => {
    // 3 × 0,123456 = 0,370368 → celok 0,3704; časti 0,1235 + 0,1235 + 0,1234 (nie 3 × 0,1235 = 0,3705)
    const r = rozpisNakladu([
      { ucel: 'sprievodca', nakladUsd: '0.123456' },
      { ucel: 'navrh_ceny', nakladUsd: '0.123456' },
      { ucel: 'agent', nakladUsd: '0.123456' },
    ])
    expect(nb(usd(r.spolu))).toBe('0,3704 USD')
    const ukazane = r.casti.map((c) => d(c.nakladUsd))
    expect(ukazane.reduce((s, x) => s.plus(x), d('0')).toFixed()).toBe('0.3704')
    expect(r.casti.every((c) => d(c.nakladUsd).decimalPlaces() <= 4)).toBe(true)
    // náhodné hodnoty: súčet ukázaných častí = ukázaný celok
    let seed = 7
    const nahodne = () => {
      seed = (seed * 48271) % 2147483647
      return (seed % 1_000_000) / 1_000_000
    }
    for (let i = 0; i < 200; i++) {
      const riadky = ['sprievodca', 'text_ponuky', 'navrh_ceny', 'agent', 'suvislosti', 'x'].map((ucel) => ({ ucel, nakladUsd: d(String(nahodne())).toFixed(6) }))
      const x = rozpisNakladu(riadky)
      const sucet = x.casti.reduce((s, c) => s.plus(c.nakladUsd), d('0'))
      expect(sucet.eq(d(x.spolu).toDecimalPlaces(4)), JSON.stringify(riadky)).toBe(true)
      expect(nb(usd(sucet))).toBe(nb(usd(x.spolu)))
    }
  })

  it('časť, ktorá by ukázala nulu, sa vynechá; prázdne obdobie = nula bez častí', () => {
    const r = rozpisNakladu([
      { ucel: 'sprievodca', nakladUsd: '0.0123' },
      { ucel: 'navrh_ceny', nakladUsd: '0.00001' },
    ])
    expect(r.casti).toEqual([{ nazov: 'sprievodca novej zákazky', nakladUsd: '0.0123' }])
    expect(rozpisNakladu([])).toEqual({ spolu: '0', casti: [] })
  })
})
