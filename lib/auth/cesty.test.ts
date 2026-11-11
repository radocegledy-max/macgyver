import { describe, expect, it } from 'vitest'
import { adresaPrihlasenia, bezpecnyNavrat } from './cesty.ts'

describe('bezpečný návrat po prihlásení', () => {
  it('pustí iba relatívnu cestu v aplikácii', () => {
    expect(bezpecnyNavrat('/modul/stavba-praca?x=1#a')).toBe('/modul/stavba-praca?x=1#a')
    expect(bezpecnyNavrat('/')).toBe('/')
    for (const zla of [
      null,
      undefined,
      '',
      'https://utocnik.example',
      '//utocnik.example/x',
      '/\\utocnik.example',
      'javascript:alert(1)',
      'modul',
      '/prihlasenie',
      '/a\nb',
      `/${'a'.repeat(3000)}`,
    ]) {
      expect(bezpecnyNavrat(zla)).toBe('/')
    }
  })

  it('adresa prihlásenia nesie návrat v parametri spat', () => {
    expect(adresaPrihlasenia('/zakazky')).toBe('/prihlasenie?spat=%2Fzakazky')
    expect(adresaPrihlasenia('/')).toBe('/prihlasenie')
    expect(adresaPrihlasenia('//zle')).toBe('/prihlasenie')
  })
})
