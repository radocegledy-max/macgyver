import { describe, expect, it } from 'vitest'
import {
  adresaAplikacie,
  adresaPrihlasenia,
  adresaPrihlaseniaVNovejKarte,
  adresaZmenyHesla,
  bezpecnyNavrat,
  HESLO_NASTAVENE,
  parametrePrihlasenia,
  tokenRelacieZCookie,
} from './cesty.ts'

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

describe('kolo k24 a-A3 – koniec prihlásenia', () => {
  it('adresa prihlásenia s dôvodom „koniec“ (aj bez návratu)', () => {
    expect(adresaPrihlasenia('/modul/okna', { koniec: true })).toBe('/prihlasenie?spat=%2Fmodul%2Fokna&dovod=koniec')
    expect(adresaPrihlasenia('/', { koniec: true })).toBe('/prihlasenie?dovod=koniec')
    expect(adresaPrihlasenia('/zakazky', { koniec: false })).toBe('/prihlasenie?spat=%2Fzakazky')
  })

  it('prihlásenie v novej karte: dôvod, karta a e-mail iba v platnom tvare', () => {
    expect(adresaPrihlaseniaVNovejKarte('brat@firma.sk')).toBe('/prihlasenie?dovod=koniec&karta=nova&email=brat%40firma.sk')
    expect(adresaPrihlaseniaVNovejKarte(null)).toBe('/prihlasenie?dovod=koniec&karta=nova')
    expect(adresaPrihlaseniaVNovejKarte('nie je e-mail')).toBe('/prihlasenie?dovod=koniec&karta=nova')
  })

  it('parametre prihlásenia: čo pošle prehliadač, sa overí', () => {
    expect(parametrePrihlasenia({ spat: '/ponuka', dovod: 'koniec', karta: 'nova', email: ' eva@firma.sk ' })).toEqual({
      spat: '/ponuka',
      koniec: true,
      novaKarta: true,
      email: 'eva@firma.sk',
    })
    expect(parametrePrihlasenia({})).toEqual({ spat: '/', koniec: false, novaKarta: false, email: null })
    expect(parametrePrihlasenia({ spat: '//zle', dovod: 'iny', karta: ['nova'], email: `${'a'.repeat(250)}@b.sk` })).toEqual({
      spat: '/',
      koniec: false,
      novaKarta: false,
      email: null,
    })
  })

  it('vynútená zmena hesla nesie návrat a novú kartu', () => {
    expect(adresaZmenyHesla('/')).toBe('/zmena-hesla')
    expect(adresaZmenyHesla('/ponuka')).toBe('/zmena-hesla?spat=%2Fponuka')
    expect(adresaZmenyHesla('/', { novaKarta: true })).toBe('/zmena-hesla?karta=nova')
    expect(adresaZmenyHesla('/ponuka', { novaKarta: true })).toBe('/zmena-hesla?spat=%2Fponuka&karta=nova')
    expect(HESLO_NASTAVENE).toEqual({ kluc: 'heslo', hodnota: 'nastavene' })
  })

  it('token relácie z podpísanej cookie (zakódovanej aj nie); prázdna → null', () => {
    expect(tokenRelacieZCookie('abc123.podpis%2Bx%3D')).toBe('abc123')
    expect(tokenRelacieZCookie(encodeURIComponent('Tok3n.AbC+/x=='))).toBe('Tok3n')
    expect(tokenRelacieZCookie('bezpodpisu')).toBe('bezpodpisu')
    expect(tokenRelacieZCookie('%E0%A4%A.x')).toBe('%E0%A4%A')
    expect(tokenRelacieZCookie('.len-podpis')).toBeNull()
    expect(tokenRelacieZCookie('')).toBeNull()
    expect(tokenRelacieZCookie(null)).toBeNull()
  })
})

describe('kolo k24 a-B5 – adresa aplikácie pre nového používateľa', () => {
  it('z APP_URL (inak BETTER_AUTH_URL), ľudsky bez https:// a koncovej lomky', () => {
    expect(adresaAplikacie({ APP_URL: 'https://macguyver.napadovo.sk/' })).toEqual({ url: 'https://macguyver.napadovo.sk', text: 'macguyver.napadovo.sk' })
    expect(adresaAplikacie({ BETTER_AUTH_URL: 'http://127.0.0.1:3321' })).toEqual({ url: 'http://127.0.0.1:3321', text: 'http://127.0.0.1:3321' })
    expect(adresaAplikacie({ APP_URL: 'https://firma.sk/rozpocet/' })).toEqual({ url: 'https://firma.sk/rozpocet', text: 'firma.sk/rozpocet' })
    expect(adresaAplikacie({})).toBeNull()
    expect(adresaAplikacie({ APP_URL: 'nie je adresa' })).toBeNull()
  })
})
