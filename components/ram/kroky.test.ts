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
  prvyZapnutyKonfigurator,
  stavKroku,
  textVybranych,
  textDalsichKonfiguratorov,
  textKrokuVymery,
} from './kroky'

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

  it('stav kroku: pred aktuálnym hotový, aktuálny, za ním ďalší', () => {
    expect([1, 2, 3, 4].map((c) => stavKroku(c as 1 | 2 | 3 | 4, 3))).toEqual(['hotovy', 'hotovy', 'aktualny', 'dalsi'])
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
    expect(kontextTrasy('/')).toBe('Konfigurátory · krok 1 zo 4')
    expect(kontextTrasy('/vymery')).toBe('Výmery · krok 2 zo 4')
    expect(kontextTrasy('/ponuka')).toBe('Ponuka · krok 4 zo 4')
    expect(kontextTrasy('/modul/dvere', { konfigurator: { poradie: 1, pocet: 3 } })).toBe('Skladanie · konfigurátor 1 z 3')
    expect(kontextTrasy('/modul/dvere', { konfigurator: { poradie: 2, pocet: 4 } })).toBe('Skladanie · konfigurátor 2 zo 4')
    expect(kontextTrasy('/modul/dvere', { konfigurator: { poradie: 0, pocet: 4 } })).toBe('Skladanie')
    expect(kontextTrasy('/modul/dvere')).toBe('Skladanie')
    expect(kontextTrasy('/sprava/cennik', { skupinaSpravy: 'Cenník' })).toBe('Správa · Cenník')
    expect(kontextTrasy('/sprava')).toBe('Správa')
    expect(kontextTrasy('/ucet')).toBe('Účet')
    expect(kontextTrasy('/zakazky/abc')).toBe('Zákazky · údaje zákazky')
    expect(kontextTrasy('/zakazky')).toBe('')
    expect(kontextTrasy('/novy')).toBe('')
  })

  it('kontext Skladania na mobile: iba poradie konfigurátora (kolo k19 C4)', () => {
    expect(kratkyKontextSkladania({ poradie: 1, pocet: 10 })).toBe('1 z 10')
    expect(kratkyKontextSkladania({ poradie: 2, pocet: 4 })).toBe('2 zo 4')
    expect(kratkyKontextSkladania({ poradie: 0, pocet: 4 })).toBeNull()
    expect(kratkyKontextSkladania(null)).toBeNull()
  })
})
