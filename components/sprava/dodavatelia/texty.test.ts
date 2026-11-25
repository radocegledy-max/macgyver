import { describe, expect, it } from 'vitest'
import {
  odkazNaCennik,
  poctyDodavatelov,
  spojenieDodavatela,
  textPoloziek,
  textPrazdnehoVyberu,
  textRabatu,
  textWebu,
  vyberDodavatelov,
  webAdresa,
  zhodaDodavatela,
} from './texty'

const NB = ' '

const dodavatel = (
  nazov: string,
  ine: Partial<{ ico: string; dic: string; icDph: string; kontakt: string; email: string; telefon: string; web: string; aktivny: boolean }> = {},
) => ({
  nazov,
  ico: '',
  dic: '',
  icDph: '',
  kontakt: '',
  email: '',
  telefon: '',
  web: '',
  aktivny: true,
  ...ine,
})

describe('riadok dodávateľa', () => {
  it('spojenie v stĺpci Kontakt: e-mail · telefón – iba to, čo dodávateľ má', () => {
    expect(spojenieDodavatela({ email: 'objednavky@siko.sk', telefon: '+421 900 111 222' })).toBe('objednavky@siko.sk · +421 900 111 222')
    expect(spojenieDodavatela({ email: ' ', telefon: '0900 123 456' })).toBe('0900 123 456')
    expect(spojenieDodavatela({ email: '', telefon: '' })).toBe('')
  })
  it('rabat a počet položiek v slovenskom tvare', () => {
    expect(textRabatu(null)).toBeNull()
    expect(textRabatu('0')).toBe(`0${NB}%`)
    expect(textRabatu('0.125')).toBe(`12,5${NB}%`)
    expect(textPoloziek(1)).toBe(`1${NB}položka`)
    expect(textPoloziek(3)).toBe(`3${NB}položky`)
    expect(textPoloziek(0)).toBe(`0${NB}položiek`)
  })
  it('odkaz do Položiek a cien s filtrom dodávateľa, web bez protokolu', () => {
    expect(odkazNaCennik('a b')).toBe('/sprava/cennik?dodavatel=a%20b')
    expect(webAdresa('  ')).toBeNull()
    expect(webAdresa('www.siko.sk')).toBe('https://www.siko.sk')
    expect(webAdresa('http://e2e.sk')).toBe('http://e2e.sk')
    expect(textWebu('https://www.siko.sk/')).toBe('www.siko.sk')
  })
})

describe('hľadanie a výber stavu', () => {
  const zoznam = [
    dodavatel('SIKO', { ico: '12345678', web: 'www.siko.sk' }),
    dodavatel('Kúpeľne Žilina', { kontakt: 'Ján Novák', aktivny: false }),
    dodavatel('Baumax', { email: 'objednavky@baumax.sk', dic: '2020777777', icDph: 'SK2020777777' }),
  ]
  it('hľadá bez diakritiky vo všetkých údajoch, všetky slová musia sedieť', () => {
    expect(zhodaDodavatela(zoznam[1] as (typeof zoznam)[number], 'kupelne zil')).toBe(true)
    expect(zhodaDodavatela(zoznam[1] as (typeof zoznam)[number], 'novak')).toBe(true)
    expect(zhodaDodavatela(zoznam[0] as (typeof zoznam)[number], '1234')).toBe(true)
    expect(zhodaDodavatela(zoznam[0] as (typeof zoznam)[number], 'siko novak')).toBe(false)
    expect(zhodaDodavatela(zoznam[0] as (typeof zoznam)[number], '   ')).toBe(true)
  })
  it('nájde aj DIČ a IČ DPH (s kódom krajiny, bez neho, s medzerami)', () => {
    const baumax = zoznam[2] as (typeof zoznam)[number]
    expect(zhodaDodavatela(baumax, 'sk2020777777')).toBe(true)
    expect(zhodaDodavatela(baumax, 'SK 2020 777 777')).toBe(true)
    expect(zhodaDodavatela(baumax, '2020777777')).toBe(true)
    expect(vyberDodavatelov(zoznam, 'vsetci', 'SK2020777777').map((d) => d.nazov)).toEqual(['Baumax'])
  })
  it('výber stavu a počty', () => {
    expect(poctyDodavatelov(zoznam)).toEqual({ vsetci: 3, aktivni: 2, neaktivni: 1 })
    expect(vyberDodavatelov(zoznam, 'neaktivni', '').map((d) => d.nazov)).toEqual(['Kúpeľne Žilina'])
    expect(vyberDodavatelov(zoznam, 'aktivni', 'baumax').map((d) => d.nazov)).toEqual(['Baumax'])
    expect(vyberDodavatelov(zoznam, 'vsetci', '')).toHaveLength(3)
  })
  it('veta pri prázdnom výbere', () => {
    expect(textPrazdnehoVyberu('vsetci', ' xyz ')).toBe('Hľadaniu „xyz“ nezodpovedá žiadny dodávateľ.')
    expect(textPrazdnehoVyberu('neaktivni', '')).toBe('Žiadny dodávateľ nie je neaktívny.')
    expect(textPrazdnehoVyberu('aktivni', '')).toBe('V tomto výbere nie je žiadny dodávateľ.')
  })
})
