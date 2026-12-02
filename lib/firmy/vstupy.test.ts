import { describe, expect, it } from 'vitest'
import { chybajuceUdajeFirmy, firmyVoVybere, nazovFirmy, udajeFirmySchema, ukazatVyberFirmy } from './vstupy'

const NB = '\u00a0'
const PRAZDNA = { nazov: '', adresa: '', ico: '', dic: '', icDph: '' }

function chyba(vstup: unknown): string {
  const v = udajeFirmySchema.safeParse(vstup)
  if (v.success) throw new Error('očakávaná chyba')
  return v.error.issues[0]?.message ?? ''
}

describe('údaje firmy', () => {
  it('prázdne polia sú platné (v PDF ostane zástupný text)', () => {
    expect(udajeFirmySchema.parse({ ...PRAZDNA, nazov: ' ' })).toEqual(PRAZDNA)
  })

  it('normalizuje medzery, riadky adresy a kód krajiny; iba 10 číslic IČ DPH = Slovensko', () => {
    expect(
      udajeFirmySchema.parse({
        nazov: '  MacGuyver s. r. o. ',
        adresa: ' Hlavná 1 \r\n\n  811 01 Bratislava ',
        ico: '12 345 678',
        dic: `20${NB}2012 3456`,
        icDph: 'sk 2020123456',
      }),
    ).toEqual({ nazov: 'MacGuyver s. r. o.', adresa: 'Hlavná 1\n811 01 Bratislava', ico: '12345678', dic: '2020123456', icDph: 'SK2020123456' })
    expect(udajeFirmySchema.parse({ ...PRAZDNA, icDph: '2020123456' }).icDph).toBe('SK2020123456')
  })

  it('zrozumiteľné hlášky pri neplatnom IČO, DIČ, IČ DPH a dlhom názve; cudzie pole neprejde', () => {
    expect(chyba({ ...PRAZDNA, ico: '12a45678' })).toBe('IČO má 6 až 8 číslic, napríklad 12345678.')
    expect(chyba({ ...PRAZDNA, dic: '123' })).toBe('DIČ má 10 číslic, napríklad 2012345678.')
    expect(chyba({ ...PRAZDNA, icDph: 'X1' })).toBe('IČ DPH zadajte s kódom krajiny, napríklad SK2012345678.')
    expect(chyba({ ...PRAZDNA, nazov: 'x'.repeat(201) })).toBe('Názov firmy je príliš dlhý (najviac 200 znakov).')
    expect(udajeFirmySchema.safeParse({ ...PRAZDNA, iny: 'x' }).success).toBe(false)
  })

  it('výsledok VIES ide s údajmi (null = bez overenia, vynechaný = nemení sa)', () => {
    const vies = { stav: 'platne', icDph: 'SK2020123456', kedy: '2026-11-24T10:00:00.000Z', nazov: 'FIRMA', adresa: 'Hlavná 1' }
    expect(udajeFirmySchema.parse({ ...PRAZDNA, icDph: 'SK2020123456', vies }).vies).toEqual(vies)
    expect(udajeFirmySchema.parse({ ...PRAZDNA, vies: null }).vies).toBeNull()
    expect('vies' in udajeFirmySchema.parse(PRAZDNA)).toBe(false)
    expect(udajeFirmySchema.safeParse({ ...PRAZDNA, vies: { ...vies, stav: 'nedostupne' } }).success).toBe(false)
  })

  it('chýbajúce údaje = zástupné texty, ktoré ostanú v PDF', () => {
    expect(chybajuceUdajeFirmy({ udaje: PRAZDNA, logo: null })).toEqual(['[LOGO FIRMY]', '[NÁZOV FIRMY]', '[ADRESA FIRMY]', '[IČO]', '[DIČ]', '[IČ DPH]'])
    expect(
      chybajuceUdajeFirmy({ udaje: { nazov: 'Firma', adresa: 'Adresa', ico: '12345678', dic: '', icDph: 'SK1' }, logo: { typ: 'image/png', base64: 'AA==', bajtov: 1 } }),
    ).toEqual(['[DIČ]'])
    // neplatiteľ DPH (kolo k10) IČ DPH mať nemusí
    expect(chybajuceUdajeFirmy({ udaje: { ...PRAZDNA, nazov: 'N' }, logo: null, platitelDph: false })).toEqual(['[LOGO FIRMY]', '[ADRESA FIRMY]', '[IČO]', '[DIČ]'])
  })

  it('platiteľ DPH a predpona čísla (kolo k10): predpona veľkými bez diakritiky, 0 – 6 znakov A – Z a 0 – 9', () => {
    expect(udajeFirmySchema.parse({ ...PRAZDNA, platitelDph: false, predponaCisla: ' mač1 ' })).toEqual({ ...PRAZDNA, platitelDph: false, predponaCisla: 'MAC1' })
    expect(udajeFirmySchema.parse({ ...PRAZDNA, predponaCisla: '' }).predponaCisla).toBe('')
    expect('predponaCisla' in udajeFirmySchema.parse(PRAZDNA)).toBe(false)
    expect(chyba({ ...PRAZDNA, predponaCisla: 'ABCDEFG' })).toBe('Predpona môže mať najviac 6 znakov.')
    expect(chyba({ ...PRAZDNA, predponaCisla: 'A B' })).toBe('Predpona môže mať iba písmená A – Z a číslice, bez medzier a pomlčiek.')
    expect(chyba({ ...PRAZDNA, predponaCisla: 'x'.repeat(41) })).toBe('Predpona môže mať najviac 6 znakov.')
    expect(udajeFirmySchema.safeParse({ ...PRAZDNA, platitelDph: 'nie' }).success).toBe(false)
  })
})

describe('výber firmy', () => {
  const a = { id: 'a', nazov: 'A', aktivna: true, predvolena: true, platitelDph: true }
  const b = { id: 'b', nazov: 'B', aktivna: true, predvolena: false, platitelDph: false }
  const c = { id: 'c', nazov: 'C', aktivna: false, predvolena: false, platitelDph: true }

  it('názov na obrazovke: prázdny = „Firma bez názvu“', () => {
    expect(nazovFirmy({ nazov: '  ' })).toBe('Firma bez názvu')
    expect(nazovFirmy({ udaje: { nazov: ' ABC ' } })).toBe('ABC')
  })

  it('výber dodávateľa ponuky je viditeľný vždy pri aspoň jednej voliteľnej firme; neaktívna firma zákazky sa dá prepnúť', () => {
    expect(ukazatVyberFirmy([])).toBe(false)
    expect(ukazatVyberFirmy([c])).toBe(false)
    expect(ukazatVyberFirmy([a])).toBe(true)
    expect(ukazatVyberFirmy([a, c])).toBe(true)
    expect(ukazatVyberFirmy([a, b])).toBe(true)
    expect(ukazatVyberFirmy([a, c], 'c')).toBe(true)
    expect(firmyVoVybere([a, b, c]).map((f) => f.id)).toEqual(['a', 'b'])
    expect(firmyVoVybere([a, b, c], 'c').map((f) => f.id)).toEqual(['a', 'b', 'c'])
  })
})
