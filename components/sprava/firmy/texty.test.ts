import { describe, expect, it } from 'vitest'
import { chybajuceUdajeFirmy } from '@/lib/firmy/vstupy'
import {
  dovodNeodstranenia,
  nazvyChybajucich,
  popisFirmy,
  STITOK_STAVU,
  stavFirmy,
  textChybajucichUdajov,
  textFiriem,
  textPouzitia,
  textZakaziek,
  vetaNovejFirmy,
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
  it('veta dialógu: texty ponuky z predvolenej, iba ak nejaké má', () => {
    expect(vetaNovejFirmy(null)).toBe('Údaje, logo a texty ponuky doplníte v úprave firmy.')
    expect(vetaNovejFirmy({ udaje: { ...PRAZDNA, nazov: 'A' }, texty: { uvod: '', zaver: '', platnostDni: 30 } })).toBe('Údaje, logo a texty ponuky doplníte v úprave firmy.')
    expect(vetaNovejFirmy({ udaje: { ...PRAZDNA, nazov: 'MacGuyver s. r. o.' }, texty: { uvod: 'Dobrý deň', zaver: '', platnostDni: 30 } })).toBe(
      'Úvod, záver a platnosť ponuky prevezme z firmy „MacGuyver s. r. o.“. Údaje a logo doplníte v úprave firmy.',
    )
    expect(vetaNovejFirmy({ udaje: PRAZDNA, texty: { uvod: '', zaver: '', platnostDni: 14 } })).toMatch(/z firmy „Firma bez názvu“/)
  })
})
