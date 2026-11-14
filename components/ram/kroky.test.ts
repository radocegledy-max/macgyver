import { describe, expect, it } from 'vitest'
import { adresaKroku, jeTrasaZakazky, krokPodlaTrasy, KROKY, prvyZapnutyKonfigurator } from './kroky'

describe('kroky zákazky', () => {
  it('štyri kroky v poradí zadania', () => {
    expect(KROKY.map((k) => `${k.cislo} ${k.nazov}`)).toEqual(['1 Konfigurátory', '2 Výmery', '3 Skladanie', '4 Ponuka'])
  })

  it('aktívny krok podľa trasy', () => {
    expect(krokPodlaTrasy('/')).toBe(1)
    expect(krokPodlaTrasy('/vymery')).toBe(2)
    expect(krokPodlaTrasy('/modul/dvere')).toBe(3)
    expect(krokPodlaTrasy('/ponuka')).toBe(4)
    // /zhrnutie presmeruje na /ponuka ešte na serveri – pás ju nikdy neuvidí
    for (const mimo of ['/zakazky', '/zakazky/abc', '/sprava/cennik', '/ucet', '/novy', '/vymeryx', '/modul', '/zhrnutie']) {
      expect(krokPodlaTrasy(mimo), mimo).toBeNull()
      expect(jeTrasaZakazky(mimo), mimo).toBe(false)
    }
    expect(jeTrasaZakazky('/modul/okna')).toBe(true)
  })

  it('Skladanie vedie na prvý zapnutý konfigurátor v poradí, bez neho na krok 1', () => {
    const moduly = [
      { kod: 'okna', zapnuty: true },
      { kod: 'dvere', zapnuty: true },
      { kod: 'podlaha', zapnuty: false },
    ]
    expect(prvyZapnutyKonfigurator(moduly, ['podlaha', 'dvere', 'okna'])).toBe('dvere')
    expect(prvyZapnutyKonfigurator(moduly, [])).toBe('okna')
    expect(prvyZapnutyKonfigurator([{ kod: 'okna', zapnuty: false }], ['okna'])).toBeNull()
    expect(adresaKroku(3, 'dvere')).toBe('/modul/dvere')
    expect(adresaKroku(3, null)).toBe('/')
    expect([1, 2, 4].map((c) => adresaKroku(c as 1 | 2 | 4, 'dvere'))).toEqual(['/', '/vymery', '/ponuka'])
  })
})
