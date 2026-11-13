import { describe, expect, it } from 'vitest'

import { HLASKA_NEEXISTUJE, HLASKA_TVARU, overDatum, textPolaDatumu, TVAR_DATUMU } from './datum'

describe('pole dátumu – text D. M. RRRR ↔ hodnota RRRR-MM-DD', () => {
  it('tolerantný vstup: s medzerami aj bez, s nulami, ISO; okrajové medzery nevadia', () => {
    for (const t of ['1.3.2026', '1. 3. 2026', '01.03.2026', '2026-03-01', '  1. 3. 2026 ', '1.3. 2026', '1. 3.2026']) {
      expect(overDatum(t), t).toEqual({ ok: true, hodnota: '2026-03-01' })
    }
    expect(overDatum('31. 12. 2026')).toEqual({ ok: true, hodnota: '2026-12-31' })
    expect(overDatum('29. 2. 2028')).toEqual({ ok: true, hodnota: '2028-02-29' })
  })

  it('iný tvar → hláška o tvare; správny tvar, ale deň v kalendári nie je → „Taký dátum neexistuje.“', () => {
    for (const t of ['1. 3.', '1/3/2026', '03/01/2026', 'zajtra', '2026-3-1', '1. 3. 26']) {
      expect(overDatum(t), t).toEqual({ ok: false, chyba: HLASKA_TVARU })
    }
    for (const t of ['31. 2. 2026', '29. 2. 2027', '0. 1. 2026', '1. 13. 2026', '31.4.2027', '2027-02-30']) {
      expect(overDatum(t), t).toEqual({ ok: false, chyba: HLASKA_NEEXISTUJE })
    }
    expect(HLASKA_TVARU).toBe('Dátum zadajte v tvare D. M. RRRR, napríklad 1. 3. 2026.')
    expect(HLASKA_NEEXISTUJE).toBe('Taký dátum neexistuje.')
  })

  it('prázdne pole: povolené (hodnota „“) alebo povinné (hláška)', () => {
    expect(overDatum('')).toEqual({ ok: true, hodnota: '' })
    expect(overDatum('   ')).toEqual({ ok: true, hodnota: '' })
    expect(overDatum('', { povinne: true })).toEqual({ ok: false, chyba: HLASKA_TVARU })
  })

  it('min a max (RRRR-MM-DD) – hláška s hranicou v slovenskom tvare', () => {
    expect(overDatum('1. 3. 2026', { min: '2026-03-01', max: '2026-03-01' })).toEqual({ ok: true, hodnota: '2026-03-01' })
    expect(overDatum('28. 2. 2026', { min: '2026-03-01' })).toEqual({ ok: false, chyba: 'Dátum musí byť 1. 3. 2026 alebo neskôr.' })
    expect(overDatum('2. 3. 2026', { max: '2026-03-01' })).toEqual({ ok: false, chyba: 'Dátum musí byť 1. 3. 2026 alebo skôr.' })
    expect(overDatum('2. 3. 2026', { min: '', max: undefined })).toEqual({ ok: true, hodnota: '2026-03-02' })
  })

  it('text poľa pre hodnotu zvonka: ISO → D. M. RRRR, prázdna → „“, iný text ostane', () => {
    expect(textPolaDatumu('2026-03-01')).toBe('1. 3. 2026')
    expect(textPolaDatumu('2026-12-31')).toBe('31. 12. 2026')
    expect(textPolaDatumu('')).toBe('')
    expect(textPolaDatumu('31. 2. 2026')).toBe('31. 2. 2026')
    expect(TVAR_DATUMU).toBe('D. M. RRRR')
  })
})
