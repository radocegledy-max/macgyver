import { describe, expect, it } from 'vitest'
import { chybajuceUdajeFirmy } from '@/lib/nastavenia/vstupy'
import { nazvyChybajucich, TEXT_PRIPOJENIA, textChybajucichUdajov, vymenuj } from './texty'

const PRAZDNA_FIRMA = { nazov: '', adresa: '', ico: '', dic: '', icDph: '' }

describe('chýbajúce údaje firmy slovami', () => {
  it('zástupné texty PDF → názvy údajov v poradí formulára', () => {
    expect(nazvyChybajucich(chybajuceUdajeFirmy({ firma: PRAZDNA_FIRMA, logo: null }))).toEqual(['logo', 'názov firmy', 'adresa', 'IČO', 'DIČ', 'IČ DPH'])
    expect(nazvyChybajucich(['[NEZNÁME]'])).toEqual(['[NEZNÁME]'])
  })
  it('vymenovanie s „a“ pred posledným', () => {
    expect(vymenuj([])).toBe('')
    expect(vymenuj(['logo'])).toBe('logo')
    expect(vymenuj(['logo', 'IČO'])).toBe('logo a IČO')
    expect(vymenuj(['logo', 'IČO', 'DIČ'])).toBe('logo, IČO a DIČ')
  })
  it('upozornenie iba keď niečo chýba', () => {
    const vsetko = { firma: { nazov: 'Firma', adresa: 'Hlavná 1', ico: '12345678', dic: '2012345678', icDph: 'SK2012345678' }, logo: { typ: 'image/png', base64: '', bajtov: 1 } }
    expect(textChybajucichUdajov(chybajuceUdajeFirmy(vsetko))).toBeNull()
    expect(textChybajucichUdajov(chybajuceUdajeFirmy({ ...vsetko, logo: null, firma: { ...vsetko.firma, dic: ' ' } }))).toBe('logo a DIČ')
  })
})

describe('stav kľúča AI', () => {
  it('nikdy neukáže hodnotu kľúča – iba stav', () => {
    expect(TEXT_PRIPOJENIA).toEqual({ claude: 'nastavený', mock: 'testovacie odpovede (bez Claude API)', ziadny: 'nenastavený' })
  })
})
