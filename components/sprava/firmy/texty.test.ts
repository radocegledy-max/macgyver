import { describe, expect, it } from 'vitest'
import { chybajuceUdajeFirmy } from '@/lib/firmy/vstupy'
import {
  TEXT_VRATENIA_FIRMY,
  textUlozeniaFirmy,
  dovodNeodstranenia,
  nazvyChybajucich,
  popisFirmy,
  STITOK_STAVU,
  stavFirmy,
  textChybajucichUdajov,
  textFiriem,
  textPouzitia,
  textZakaziek,
  VETA_NOVEJ_FIRMY,
  vetaPlatitela,
  vymenuj,
} from './texty'

const NB = ' '
const t = (x: string | null) => (x === null ? null : x.replaceAll(NB, ' '))
const PRAZDNA = { nazov: '', adresa: '', ico: '', dic: '', icDph: '' }

describe('chýbajúce údaje firmy slovami', () => {
  it('zástupné texty PDF → názvy údajov v poradí formulára', () => {
    expect(nazvyChybajucich(chybajuceUdajeFirmy({ udaje: PRAZDNA, logo: null }))).toEqual(['logo', 'názov firmy', 'adresa', 'IČO', 'DIČ', 'IČ DPH'])
    expect(nazvyChybajucich(['[NEZNÁME]'])).toEqual(['[NEZNÁME]'])
  })
  it('vymenovanie s „a“ pred posledným', () => {
    expect(vymenuj([])).toBe('')
    expect(vymenuj(['logo'])).toBe('logo')
    expect(vymenuj(['logo', 'IČO'])).toBe('logo a IČO')
    expect(vymenuj(['logo', 'IČO', 'DIČ'])).toBe('logo, IČO a DIČ')
  })
  it('upozornenie iba keď niečo chýba', () => {
    const vsetko = { udaje: { nazov: 'Firma', adresa: 'Hlavná 1', ico: '12345678', dic: '2012345678', icDph: 'SK2012345678' }, logo: { typ: 'image/png', base64: '', bajtov: 1 } }
    expect(textChybajucichUdajov(chybajuceUdajeFirmy(vsetko))).toBeNull()
    expect(textChybajucichUdajov(chybajuceUdajeFirmy({ ...vsetko, logo: null, udaje: { ...vsetko.udaje, dic: ' ' } }))).toBe('logo a DIČ')
  })
})

describe('stav firmy', () => {
  const predvolena = { predvolena: true, aktivna: true, pocetZakaziek: 12 }
  const aktivna = { predvolena: false, aktivna: true, pocetZakaziek: 0 }
  const neaktivna = { predvolena: false, aktivna: false, pocetZakaziek: 1 }

  it('štítok a veta pod nadpisom úpravy', () => {
    expect([predvolena, aktivna, neaktivna].map((f) => STITOK_STAVU[stavFirmy(f)])).toEqual(['predvolená', 'aktívna', 'neaktívna'])
    expect(t(popisFirmy(predvolena))).toBe('Predvolená firma · 12 zákaziek')
    expect(t(popisFirmy(aktivna))).toBe('Aktívna firma · 0 zákaziek')
    expect(t(popisFirmy(neaktivna))).toBe('Neaktívna firma · 1 zákazka')
  })

  it('počty v slovenskom tvare', () => {
    expect(t(textZakaziek(3))).toBe('3 zákazky')
    expect(t(textFiriem(2))).toBe('2 firmy')
    expect(t(textFiriem(5))).toBe('5 firiem')
    expect(textPouzitia(0)).toBe('Zatiaľ ju nemá žiadna zákazka.')
    expect(t(textPouzitia(1))).toBe('Vystavuje ponuky v 1 zákazke.')
    expect(t(textPouzitia(7))).toBe('Vystavuje ponuky v 7 zákazkách.')
  })

  it('odstrániť sa dá iba nepoužitá firma, nie predvolená ani posledná – inak veta prečo', () => {
    expect(dovodNeodstranenia(aktivna, 2)).toBeNull()
    expect(dovodNeodstranenia(predvolena, 3)).toMatch(/^Predvolená firma sa nedá odstrániť/)
    expect(dovodNeodstranenia(aktivna, 1)).toBe('Aplikácia musí mať aspoň jednu firmu.')
    expect(t(dovodNeodstranenia(neaktivna, 3))).toBe('Firma vystavuje ponuky v 1 zákazke – nedá sa odstrániť. Ak ju už nepoužívate, deaktivujte ju.')
    expect(t(dovodNeodstranenia({ ...neaktivna, pocetZakaziek: 4 }, 3))).toMatch(/^Firma vystavuje ponuky v 4 zákazkách – /)
  })
})

describe('nová firma', () => {
  it('veta dialógu (nová firma začína prázdna) a veta pri prepínači Platiteľ DPH', () => {
    expect(VETA_NOVEJ_FIRMY).toBe('Údaje, logo a texty ponuky doplníte v úprave firmy.')
    expect(vetaPlatitela(true)).toBe('Ponuky majú súčty bez DPH, DPH a s DPH podľa sadzby zákazky.')
    expect(vetaPlatitela(false)).toBe('Ponuky tejto firmy sú bez DPH. V ponuke je veta „Dodávateľ nie je platiteľ DPH.“')
  })
})

describe('kolo k24 b-C8 – údaje firmy: koho sa týka', () => {
  const z = (nazov: string, verzia = 1) => ({ id: nazov, nazov, verzia })
  it('rozpracované zákazky menom a počtom v správnom tvare; bez nich doterajšia veta', () => {
    expect(textUlozeniaFirmy(undefined)).toBe('Údaje firmy sú uložené. Nové PDF ponuky ich už obsahuje.')
    expect(textUlozeniaFirmy([])).toBe('Údaje firmy sú uložené. Nové PDF ponuky ich už obsahuje.')
    expect(textUlozeniaFirmy([z('P6b R')]).replaceAll('\u00a0', ' ')).toBe('Údaje firmy sú uložené. Platí hneď pre 1 rozpracovanú zákazku: P6b R.')
    expect(textUlozeniaFirmy([z('P6b R'), z('Novák', 2), z('Kováč')]).replaceAll('\u00a0', ' ')).toBe('Údaje firmy sú uložené. Platí hneď pre 3 rozpracované zákazky: P6b R, Novák v2, Kováč.')
    expect(textUlozeniaFirmy(['A', 'B', 'C', 'D', 'E', 'F'].map((n) => z(n))).replaceAll('\u00a0', ' ')).toBe('Údaje firmy sú uložené. Platí hneď pre 6 rozpracovaných zákaziek: A, B, C, D, E a 1 ďalšia.')
    expect(TEXT_VRATENIA_FIRMY).toBe('Údaje firmy sú vrátené – platia doterajšie.')
  })
})

