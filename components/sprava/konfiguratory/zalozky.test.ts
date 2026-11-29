import { describe, expect, it } from 'vitest'
import { ukazatZostavy } from './SpravaKonfiguratorov'
import { adresaZalozky, bezZalozky, NAZOV_SEKCII_PONUKY, ZALOZKY_KONFIGURATORA, zalozkaZAdresy, zalozkyKonfiguratora } from './zalozky'

describe('záložky nastavenia konfigurátora (kolo k21 B4, B5)', () => {
  it('bez definície ako doteraz: Zostavy aj Kroky', () => {
    expect(zalozkyKonfiguratora(false)).toBe(ZALOZKY_KONFIGURATORA)
    expect(zalozkyKonfiguratora(false).map((z) => z.nazov)).toEqual(['Položky a ceny', 'Dlaždice a voľby', 'Zostavy', 'Kroky', 'Prirážka a zobrazenie', 'Texty ponuky'])
    expect(bezZalozky('zostavy', false)).toBe(false)
  })

  it('s dlaždicami: bez Zostáv, sekcie ako „Sekcie ponuky“ s tým istým kľúčom v adrese', () => {
    const z = zalozkyKonfiguratora(true)
    expect(z.map((x) => x.nazov)).toEqual(['Položky a ceny', 'Dlaždice a voľby', NAZOV_SEKCII_PONUKY, 'Prirážka a zobrazenie', 'Texty ponuky'])
    expect(z.find((x) => x.nazov === 'Sekcie ponuky')?.kluc).toBe('kroky')
    expect(bezZalozky('zostavy', true)).toBe(true)
    expect(bezZalozky('kroky', true)).toBe(false)
    expect(bezZalozky('polozky', true)).toBe(false)
  })

  it('adresa a záložka z adresy sa nemenia', () => {
    expect(zalozkaZAdresy('zostavy')).toBe('zostavy')
    expect(zalozkaZAdresy(['kroky', 'x'])).toBe('kroky')
    expect(zalozkaZAdresy('nieco')).toBe('polozky')
    expect(zalozkaZAdresy(undefined)).toBe('polozky')
    expect(adresaZalozky('/sprava/konfiguratory/okna', 'polozky')).toBe('/sprava/konfiguratory/okna')
    expect(adresaZalozky('/sprava/konfiguratory/okna', 'kroky')).toBe('/sprava/konfiguratory/okna?zalozka=kroky')
  })

  it('stĺpec Zostavy v zozname iba, keď ich používa aspoň jeden konfigurátor (bez definície)', () => {
    expect(ukazatZostavy([{ maDefiniciu: true }, { maDefiniciu: true }])).toBe(false)
    expect(ukazatZostavy([{ maDefiniciu: true }, { maDefiniciu: false }])).toBe(true)
    expect(ukazatZostavy([])).toBe(false)
  })
})
