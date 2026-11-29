import { describe, expect, it } from 'vitest'
import { TEXTY } from '@/lib/store/texty'
import { oznacenieVerzie, popisZakazky, STAV_VERZIE, textNovsejVerzie, vetaVerzieNaCitanie } from './verzia'

const ZAKAZKA = { nazov: 'VZOR – s klimatizáciami', verzia: 1 }

describe('označenie verzie iba na čítanie', () => {
  it('odoslaná, staršia verzia, upraviteľná bez označenia; popis zákazky', () => {
    expect(oznacenieVerzie({ uzamknuta: true, posledna: true })).toBe('odoslaná')
    expect(oznacenieVerzie({ uzamknuta: true, posledna: false })).toBe('odoslaná')
    expect(oznacenieVerzie({ uzamknuta: false, posledna: false })).toBe('staršia verzia')
    expect(oznacenieVerzie({ uzamknuta: false, posledna: true })).toBeNull()
    expect(popisZakazky({ ...ZAKAZKA, oznacenie: 'staršia verzia' })).toBe('VZOR – s klimatizáciami · verzia 1 · staršia verzia')
    expect(popisZakazky(ZAKAZKA)).toBe('VZOR – s klimatizáciami · verzia 1')
  })
})

describe('staršia verzia a najnovšia (kolo k22 A2)', () => {
  it('odkaz na najnovšiu verziu so stavom slovom', () => {
    expect(textNovsejVerzie({ cislo: 2, stav: STAV_VERZIE.rozpracovana })).toBe('Otvoriť verziu 2 (rozpracovaná)')
    expect(textNovsejVerzie({ cislo: 3, stav: STAV_VERZIE.odoslana })).toBe('Otvoriť verziu 3 (odoslaná)')
    expect(Object.values(STAV_VERZIE)).toEqual(['rozpracovaná', 'odoslaná', 'schválená', 'zamietnutá'])
  })

  it('veta pásu: s novšou verziou bez „v novej verzii“; Čitateľ bez nemožného činu (odoslaná aj staršia)', () => {
    expect(vetaVerzieNaCitanie('zamknute')).toBe(TEXTY.zamknute)
    expect(vetaVerzieNaCitanie('zamknute', { novsia: true })).toBe('Táto verzia rozpočtu je odoslaná a je iba na čítanie. Zmeny sa robia v najnovšej verzii.')
    expect(vetaVerzieNaCitanie('zamknute', { novsia: true })).not.toMatch(/novej verzii/)
    expect(vetaVerzieNaCitanie('zamknute', { lenCitanie: true })).toBe('Táto verzia je odoslaná. Máte prístup iba na čítanie.')
    expect(vetaVerzieNaCitanie('zamknute', { lenCitanie: true, novsia: true })).toBe(TEXTY.zamknuteCitanie)
    expect(vetaVerzieNaCitanie('stara', { novsia: true })).toBe(TEXTY.stara)
    expect(vetaVerzieNaCitanie('stara', { lenCitanie: true, novsia: true })).toBe('Prezeráte staršiu verziu rozpočtu. Máte prístup iba na čítanie.')
    for (const v of [vetaVerzieNaCitanie('zamknute', { lenCitanie: true }), vetaVerzieNaCitanie('stara', { lenCitanie: true })]) expect(v).not.toMatch(/Zmeny|vytvor/i)
  })
})
