import { describe, expect, it } from 'vitest'

import { bezAiAgenta, HLASKY } from './hlasky'

describe('bezAiAgenta – veta bez AI v paneli Agent (agent aj Skladanie)', () => {
  it('„Kontroly a výpočty fungujú ďalej“ → skripty firmy, pravidlá bez AI aj výpočty (jedna veta, nie dve)', () => {
    expect(bezAiAgenta(HLASKY.vypnuteAplikacia)).toBe('AI je v Správe vypnutá. Skripty firmy, pravidlá bez AI aj výpočty fungujú ďalej.')
    expect(bezAiAgenta(HLASKY.vypnuteZakazka)).toBe('AI je pre túto zákazku vypnutá. Skripty firmy, pravidlá bez AI aj výpočty fungujú ďalej.')
    expect(bezAiAgenta(HLASKY.bezKluca)).toBe('AI nie je nastavená. Skripty firmy, pravidlá bez AI aj výpočty fungujú ďalej bez nej.')
    expect(bezAiAgenta(HLASKY.limitTokenov)).toBe('Dnešný limit AI je vyčerpaný. Skripty firmy, pravidlá bez AI aj výpočty fungujú ďalej, AI bude znova k dispozícii zajtra.')
    expect(bezAiAgenta(HLASKY.nedostupne)).toBe('AI je práve nedostupná. Skripty firmy, pravidlá bez AI aj výpočty fungujú ďalej, skúste to o chvíľu znova.')
  })

  it('veta bez „Kontroly a výpočty“ dostane doplnok; veta, ktorá to už hovorí, ostane (server agenta + panel)', () => {
    expect(bezAiAgenta('AI je práve vypnutá.')).toBe('AI je práve vypnutá. Skripty firmy a pravidlá bez AI fungujú ďalej.')
    const raz = bezAiAgenta(HLASKY.vypnuteAplikacia)
    expect(bezAiAgenta(raz)).toBe(raz)
    expect(bezAiAgenta(bezAiAgenta('AI je práve vypnutá.'))).toBe('AI je práve vypnutá. Skripty firmy a pravidlá bez AI fungujú ďalej.')
  })
})
