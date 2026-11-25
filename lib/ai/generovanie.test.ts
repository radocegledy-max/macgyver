import { describe, expect, it } from 'vitest'

import { porovnajRozpocty } from '@/lib/data/porovnanie'
import { upravModul, upravVymeru } from '@/lib/testy/data'
import { vzorovaZakazka } from '@/lib/testy/operacie'

import { overPdf, validujPonuku, zhrnutieZmienBezAi } from './generovanie'

const riadok = (z: Partial<{ predmet: string; mj: string; mnozstvo: string; cenaMj: string; spolu: string; kodProduktu: string }> = {}) => ({
  predmet: 'Batéria umývadlová',
  mj: 'ks',
  mnozstvo: '2',
  cenaMj: '85,50',
  spolu: '171',
  kodProduktu: 'BAT-1',
  ...z,
})

describe('import ponuky dodávateľa – validácia (bez AI)', () => {
  it('platné riadky, MJ, čísla s čiarkou; súčet z ponuky sedí', () => {
    const v = validujPonuku({ dodavatel: 'Siko', datumPonuky: '2026-11-01', mena: 'EUR', cenySDph: false, sucet: '201', polozky: [riadok(), riadok({ predmet: 'Sifón', mj: 'kus', mnozstvo: '1', cenaMj: '30', spolu: '30' })] })
    expect(v.problemy).toEqual([])
    expect(v.polozky.map((p) => [p.predmet, p.mj, p.mnozstvo, p.nakupMj, p.problemy])).toEqual([
      ['Batéria umývadlová', 'ks', '2', '85.5', []],
      ['Sifón', 'ks', '1', '30', []],
    ])
    expect(v.sucetPoloziek).toBe('201')
  })

  it('množstvo × cena ≠ suma riadku, chýbajúca cena, nečíslo → riadok sa neimportuje; nesedí súčet', () => {
    const v = validujPonuku({
      dodavatel: '',
      datumPonuky: '',
      mena: 'EUR',
      cenySDph: false,
      sucet: '500',
      polozky: [riadok({ spolu: '180' }), riadok({ cenaMj: '' }), riadok({ mnozstvo: 'dva' }), riadok({ predmet: ' ' })],
    })
    expect(v.polozky.map((p) => p.problemy.length > 0)).toEqual([true, true, true, true])
    expect(v.polozky[0]!.problemy[0]).toContain('sa nezhoduje so sumou riadku')
    expect(v.polozky[1]!.problemy).toContain('Chýba cena za MJ.')
    expect(v.polozky[2]!.problemy).toContain('Množstvo nie je číslo.')
    expect(v.sucetPoloziek).toBe('0')
  })

  it('ceny s DPH alebo iná mena → problém ponuky a nič na import', () => {
    const v = validujPonuku({ dodavatel: 'X', datumPonuky: '', mena: 'CZK', cenySDph: true, sucet: '', polozky: [riadok()] })
    expect(v.problemy).toHaveLength(2)
    expect(v.polozky[0]!.problemy).toContain('Ponuka sa nedá importovať (pozri problémy ponuky).')
  })

  it('PDF: hlavička a veľkosť', () => {
    expect(overPdf(new TextEncoder().encode('%PDF-1.7 …'))).toBeNull()
    expect(overPdf(new TextEncoder().encode('<html>'))).toBe('Súbor nie je PDF.')
    expect(overPdf(new Uint8Array(10 * 1024 * 1024 + 1))).toBe('PDF je príliš veľké (najviac 10 MB).')
  })
})

describe('zhrnutie zmien bez AI (nad porovnajRozpocty)', () => {
  it('súčty zákazky, zmenené moduly a výmery', () => {
    const a = vzorovaZakazka()
    const b = upravVymeru(upravModul(a, 'stavba-praca', () => ({ prirazka: '0.25' })), 'steny', '80')
    const text = zhrnutieZmienBezAi(porovnajRozpocty(a, b))
    expect(text.split('\n')[0]).toMatch(/^- Spolu bez DPH: 66 131,21 € → .* \(\+.*\), s DPH .*\.$/)
    expect(text).toContain('- Stavba – práca: predaj 8 893,58 € → ')
    expect(text).toContain('- Zmenené výmery: Plocha stien, Maľba biela.')
    expect(zhrnutieZmienBezAi(porovnajRozpocty(a, a))).toBe('- Verzie sa nelíšia.')
    // obe verzie bez DPH (firma nie je platiteľ – kolo k10): jedna suma Spolu, bez „s DPH“
    const bezDph = zhrnutieZmienBezAi(porovnajRozpocty(a, b, { stara: false, nova: false }))
    expect(bezDph.split('\n')[0]).toMatch(/^- Spolu: 66\s131,21\s€ → .* \(\+.*\)\.$/)
    expect(bezDph).not.toContain('DPH')
  })
})
