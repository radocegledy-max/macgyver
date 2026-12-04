import { describe, expect, it } from 'vitest'
import {
  adresaKroku,
  inicialy,
  jeTrasaZakazky,
  kontextTrasy,
  kratkyKontextSkladania,
  krokPodlaTrasy,
  KROKY,
  pocetVyplnenychVymer,
  predponaKontextuSkladania,
  prvyZapnutyKonfigurator,
  stavKroku,
  susediaKonfiguratora,
  textVybranych,
  textDalsichKonfiguratorov,
  textKrokuVymery,
} from './kroky'

describe('kroky zákazky', () => {
  it('päť krokov v poradí zadania vrátane Harmonogramu', () => {
    expect(KROKY.map((k) => `${k.cislo} ${k.nazov}`)).toEqual(['1 Konfigurátory', '2 Výmery', '3 Skladanie', '4 Ponuka', '5 Harmonogram'])
  })

  it('aktívny krok podľa trasy', () => {
    expect(krokPodlaTrasy('/konfiguratory')).toBe(1)
    expect(krokPodlaTrasy('/vymery')).toBe(2)
    expect(krokPodlaTrasy('/modul/dvere')).toBe(3)
    expect(krokPodlaTrasy('/ponuka')).toBe(4)
    expect(krokPodlaTrasy('/harmonogram')).toBe(5)
    // / je Dashboard (mimo zákazky); /zhrnutie presmeruje na /ponuka ešte na serveri
    for (const mimo of ['/', '/zakazky', '/zakazky/abc', '/sprava/cennik', '/ucet', '/novy', '/vymeryx', '/modul', '/zhrnutie']) {
      expect(krokPodlaTrasy(mimo), mimo).toBeNull()
      expect(jeTrasaZakazky(mimo), mimo).toBe(false)
    }
    expect(jeTrasaZakazky('/modul/okna')).toBe(true)
    expect(jeTrasaZakazky('/harmonogram')).toBe(true)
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
    expect(adresaKroku(3, null)).toBe('/konfiguratory')
    expect([1, 2, 4, 5].map((c) => adresaKroku(c as 1 | 2 | 4 | 5, 'dvere'))).toEqual(['/konfiguratory', '/vymery', '/ponuka', '/harmonogram'])
  })

  it('stav kroku: pred aktuálnym hotový, aktuálny, za ním ďalší', () => {
    expect([1, 2, 3, 4, 5].map((c) => stavKroku(c as 1 | 2 | 3 | 4 | 5, 3))).toEqual(['hotovy', 'hotovy', 'aktualny', 'dalsi', 'dalsi'])
  })

  it('tiché údaje krokov v bočnom paneli: vybrané konfigurátory, miestnosti a vyplnené výmery so skloňovaním', () => {
    expect([0, 1, 2, 4, 5, 18].map(textVybranych)).toEqual(['', '1\u00A0vybraný', '2\u00A0vybrané', '4\u00A0vybrané', '5\u00A0vybraných', '18\u00A0vybraných'])
    // kolo k19 C3: rátajú sa miestnosti, ďalšie výmery iba navyše
    expect([0, 1, 3, 9].map((n) => textKrokuVymery(n, 0))).toEqual(['', '1\u00A0miestnosť', '3\u00A0miestnosti', '9\u00A0miestností'])
    expect([1, 3, 7].map((n) => textKrokuVymery(0, n))).toEqual(['1\u00A0výmera', '3\u00A0výmery', '7\u00A0výmer'])
    expect(textKrokuVymery(7, 7)).toBe('7\u00A0miestností · 7\u00A0výmer')
    // kolo k19 C5: konfigurátory pod viditeľnou časťou zoznamu
    expect([0, 1, 3, 11].map(textDalsichKonfiguratorov)).toEqual(['', 'a ďalší\u00A01', 'a ďalšie\u00A03', 'a ďalších\u00A011'])
    const vymery = [
      { kod: 'a', vyraz: null },
      { kod: 'b', vyraz: null },
      { kod: 'c', vyraz: null },
      { kod: 'd', vyraz: 'a + b' },
      { kod: 'e', vyraz: null },
    ]
    // zadané s hodnotou inou než 0 (odvodené sa nepočítajú, 0 = chýbajúci operand, null = nevyplnená)
    expect(pocetVyplnenychVymer(vymery, { a: '72.8', b: '0', c: null, d: '72.8' })).toBe(1)
  })

  it('iniciály používateľa do kruhu', () => {
    expect(inicialy('Peter V.')).toBe('PV')
    expect(inicialy('E2E Rozpočtár')).toBe('ER')
    expect(inicialy(' admin ')).toBe('A')
    expect(inicialy('Ján Novák Starší')).toBe('JN')
    expect(inicialy('')).toBe('')
  })

  it('tichý kontext obrazovky podľa trasy', () => {
    expect(kontextTrasy('/konfiguratory')).toBe('Konfigurátory · krok 1 z 5')
    expect(kontextTrasy('/vymery')).toBe('Výmery · krok 2 z 5')
    expect(kontextTrasy('/ponuka')).toBe('Ponuka · krok 4 z 5')
    expect(kontextTrasy('/harmonogram')).toBe('Harmonogram · krok 5 z 5')
    // kolo k22 C6: číslo konfigurátora ako bočný panel a poradie medzi zapnutými (radová číslovka)
    expect(kontextTrasy('/modul/dvere', { konfigurator: { poradie: 1, pocet: 3, cislo: 11, nazov: 'Dvere' } })).toBe('Skladanie · 11 Dvere · 1. z 3')
    expect(kontextTrasy('/modul/okna', { konfigurator: { poradie: 6, pocet: 17, cislo: 7, nazov: 'Okná' } })).toBe('Skladanie · 07 Okná · 6. zo 17')
    expect(kontextTrasy('/modul/dvere', { konfigurator: { poradie: 2, pocet: 4 } })).toBe('Skladanie · 2. zo 4')
    expect(kontextTrasy('/modul/dvere', { konfigurator: { poradie: 0, pocet: 4 } })).toBe('Skladanie')
    expect(kontextTrasy('/modul/dvere')).toBe('Skladanie')
    expect(kontextTrasy('/sprava/cennik', { skupinaSpravy: 'Cenník' })).toBe('Správa · Cenník')
    expect(kontextTrasy('/sprava')).toBe('Správa')
    expect(kontextTrasy('/ucet')).toBe('Účet')
    expect(kontextTrasy('/zakazky/abc')).toBe('Zákazky · údaje zákazky')
    expect(kontextTrasy('/')).toBe('')
    expect(kontextTrasy('/zakazky')).toBe('')
    expect(kontextTrasy('/novy')).toBe('')
  })

  it('kontext Skladania na mobile: iba poradie konfigurátora (kolo k19 C4), predpona s číslom a názvom (kolo k22 C6)', () => {
    expect(kratkyKontextSkladania({ poradie: 1, pocet: 10 })).toBe('1. z 10')
    expect(kratkyKontextSkladania({ poradie: 2, pocet: 4 })).toBe('2. zo 4')
    expect(kratkyKontextSkladania({ poradie: 0, pocet: 4 })).toBeNull()
    expect(kratkyKontextSkladania(null)).toBeNull()
    expect(predponaKontextuSkladania({ poradie: 6, pocet: 17, cislo: 7, nazov: 'Okná' })).toBe('Skladanie · 07 Okná')
    expect(predponaKontextuSkladania({ poradie: 6, pocet: 17, cislo: 7 })).toBe('Skladanie')
    expect(predponaKontextuSkladania(null)).toBe('Skladanie')
    // celý kontext = predpona (pod 768 px iba pre čítačku) · krátky tvar
    const k = { poradie: 6, pocet: 17, cislo: 7, nazov: 'Okná' }
    expect(kontextTrasy('/modul/okna', { konfigurator: k })).toBe(`${predponaKontextuSkladania(k)} · ${kratkyKontextSkladania(k)}`)
  })

  it('obrazovka vypnutého konfigurátora: predošlý a ďalší zapnutý v poradí modulov (kolo k22 C6)', () => {
    const poradie = ['a', 'b', 'c', 'd', 'e']
    const moduly = [
      { kod: 'a', zapnuty: true },
      { kod: 'b', zapnuty: false },
      { kod: 'c', zapnuty: false },
      { kod: 'd', zapnuty: true },
      { kod: 'e', zapnuty: true },
    ]
    expect(susediaKonfiguratora('c', moduly, poradie)).toEqual({ predosly: 'a', dalsi: 'd' })
    expect(susediaKonfiguratora('b', moduly, poradie)).toEqual({ predosly: 'a', dalsi: 'd' })
    expect(susediaKonfiguratora('a', moduly, poradie)).toEqual({ predosly: null, dalsi: 'd' })
    expect(susediaKonfiguratora('e', moduly, poradie)).toEqual({ predosly: 'd', dalsi: null })
    expect(susediaKonfiguratora('x', moduly, poradie)).toEqual({ predosly: null, dalsi: null })
  })
})
