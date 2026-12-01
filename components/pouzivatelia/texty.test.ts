import { describe, expect, it } from 'vitest'
import { BEZ_ROLY, chybyNovehoPouzivatela, textKopirovaniaPrihlasenia, VETA_ODOVZDANIA_HESLA, napovedaRoly, poleChybyServera, popisPouzivatela, POPIS_ROLY, spravaPoAkcii, stitkyPouzivatela, textPotvrdenia, textPrihlasenia } from './texty'

const P = { email: 'eva@firma.sk', rola: 'admin' as const, aktivny: true, musiZmenitHeslo: false, dvojfaktor: false, poslednePrihlasenie: null }

describe('riadok používateľa', () => {
  it('e-mail · rola, dvojstupňové overenie iba keď ho má', () => {
    expect(popisPouzivatela(P)).toBe('eva@firma.sk · Správca')
    expect(popisPouzivatela({ ...P, rola: 'citatel', dvojfaktor: true })).toBe('eva@firma.sk · Len na čítanie · dvojstupňové overenie')
  })
  it('posledné prihlásenie v slovenskom tvare; bez prihlásenia nič', () => {
    expect(textPrihlasenia(P)).toBeNull()
    expect(textPrihlasenia({ poslednePrihlasenie: '2026-11-12T20:05:00.000Z' })).toBe('Posledné prihlásenie 12. 11. 2026 o 21:05')
  })
  it('štítky stavu: deaktivovaný má prednosť pred zmenou hesla', () => {
    expect(stitkyPouzivatela(P)).toEqual([])
    expect(stitkyPouzivatela({ aktivny: true, musiZmenitHeslo: true })).toEqual(['čaká na zmenu hesla'])
    expect(stitkyPouzivatela({ aktivny: false, musiZmenitHeslo: true })).toEqual(['deaktivovaný'])
  })
})

describe('potvrdenia a hlášky', () => {
  it('otázka, vysvetlenie a tlačidlo každej akcie', () => {
    expect(textPotvrdenia('reset', 'Eva')).toMatchObject({ otazka: 'Resetovať heslo pre Eva?', tlacidlo: 'Resetovať heslo' })
    expect(textPotvrdenia('deaktivovat', 'Eva')).toMatchObject({ otazka: 'Deaktivovať Eva?', tlacidlo: 'Deaktivovať' })
    expect(textPotvrdenia('aktivovat', 'Eva')).toMatchObject({ otazka: 'Znova aktivovať Eva?', tlacidlo: 'Aktivovať' })
    expect(textPotvrdenia('reset', 'Eva').popis).toMatch(/^Vytvorí sa nové dočasné heslo/)
  })
  it('hláška po akcii', () => {
    expect(spravaPoAkcii('rola', 'Eva', 'rozpoctar')).toBe('Eva má rolu Rozpočtár.')
    expect(spravaPoAkcii('deaktivovat', 'Eva')).toBe('Eva je deaktivovaný – neprihlási sa.')
    expect(spravaPoAkcii('aktivovat', 'Eva')).toBe('Eva je znova aktívny.')
  })
  it('nápoveda zmeny roly: posledný admin, vlastný účet, inak čo rola smie', () => {
    expect(napovedaRoly({ ja: true, povodna: 'admin', vybrana: 'admin', poslednyAdmin: true })).toMatch(/^Jediný aktívny správca/)
    expect(napovedaRoly({ ja: true, povodna: 'admin', vybrana: 'citatel', poslednyAdmin: false })).toMatch(/^Prídete o prístup k Správe/)
    expect(napovedaRoly({ ja: false, povodna: 'rozpoctar', vybrana: 'rozpoctar', poslednyAdmin: false })).toBe(POPIS_ROLY.rozpoctar)
    expect(napovedaRoly({ ja: false, povodna: 'rozpoctar', vybrana: 'citatel', poslednyAdmin: false })).toBe(`${POPIS_ROLY.citatel} Zmena platí hneď, aj v otvorených oknách po ich obnovení.`)
  })
})

describe('dočasné heslo (k24 a-B5)', () => {
  it('Kopírovať prihlásenie: adresa, e-mail a heslo v troch riadkoch; bez adresy dva; jednoduchá veta', () => {
    const u = { email: 'brat@firma.sk', heslo: 'Ab12-Cd34-Ef56-Gh78' }
    expect(textKopirovaniaPrihlasenia(u, { url: 'https://macguyver.napadovo.sk' })).toBe('Adresa: https://macguyver.napadovo.sk\nE-mail: brat@firma.sk\nDočasné heslo: Ab12-Cd34-Ef56-Gh78')
    expect(textKopirovaniaPrihlasenia(u, null)).toBe('E-mail: brat@firma.sk\nDočasné heslo: Ab12-Cd34-Ef56-Gh78')
    expect(VETA_ODOVZDANIA_HESLA).toBe('Heslo povedzte osobne alebo telefonicky, nie v tom istom e-maile ako adresu.')
  })
})

describe('nový používateľ – hlášky pri poliach', () => {
  it('meno povinné, e-mail v platnom tvare', () => {
    expect(chybyNovehoPouzivatela({ meno: ' ', email: 'x' })).toEqual({ meno: 'Zadajte meno.', email: 'Zadajte platný e-mail.' })
    expect(chybyNovehoPouzivatela({ meno: 'Eva', email: ' eva@firma.sk ' })).toEqual({})
    expect(chybyNovehoPouzivatela({ meno: 'x'.repeat(201), email: `${'a'.repeat(250)}@b.sk` })).toEqual({ meno: 'Meno je príliš dlhé.', email: 'E-mail je príliš dlhý.' })
  })
  it('rola bez predvoľby (k24 a-C1): nevybraná = hláška pri poli, vybraná bez hlášky; nápoveda povie, prečo sa nezaloží', () => {
    expect(chybyNovehoPouzivatela({ meno: 'Eva', email: 'eva@firma.sk', rola: null })).toEqual({ rola: 'Vyberte rolu.' })
    expect(chybyNovehoPouzivatela({ meno: 'Eva', email: 'eva@firma.sk', rola: 'citatel' })).toEqual({})
    expect(BEZ_ROLY).toMatch(/bez roly sa používateľ nezaloží/)
  })
  it('hláška servera patrí k poľu, ak sa ho týka', () => {
    expect(poleChybyServera('Používateľ s týmto e-mailom už existuje.')).toBe('email')
    expect(poleChybyServera('Zadajte meno.')).toBe('meno')
    expect(poleChybyServera('Operácia sa nepodarila. Skúste to znova.')).toBeNull()
  })
})
