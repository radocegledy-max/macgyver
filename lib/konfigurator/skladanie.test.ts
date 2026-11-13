import { describe, expect, it } from 'vitest'

import type { SekciaKonfiguratora } from '@/lib/sprava/typy'
import {
  adresaSkladania,
  castiHlavicky,
  cisloKonfiguratora,
  indexKrokuSekcie,
  krokySkladania,
  krokZAdresy,
  maPlochuObrazka,
  navigaciaKroku,
  otazkaKroku,
  pohladZAdresy,
  POSLEDNY_KROK,
  textHlavicky,
  textInternych,
  textKrokuPrehladu,
  castiStavu,
  textStavu,
  zapnuteKonfiguratory,
  zZo,
} from './skladanie'

const NB = ' '
/** Text so zvyčajnými medzerami namiesto pevných (čitateľnejšie očakávania). */
const t = (s: string) => s.replaceAll(NB, ' ')

describe('pohľad a krok v adrese', () => {
  it('Skladanie je predvolené; „Pre klienta“ už nie je (je to Skladanie)', () => {
    expect(pohladZAdresy(undefined)).toBe('skladanie')
    expect(pohladZAdresy(null)).toBe('skladanie')
    expect(pohladZAdresy('tabulka')).toBe('tabulka')
    expect(pohladZAdresy(['tabulka', 'x'])).toBe('tabulka')
    expect(pohladZAdresy('klient')).toBe('skladanie')
    expect(pohladZAdresy('konfigurator')).toBe('skladanie')
  })

  it('krok od 1; bez neho, neplatný a mimo rozsahu = prvý; „posledny“ = posledný', () => {
    expect(krokZAdresy(undefined, 7)).toBe(0)
    expect(krokZAdresy('1', 7)).toBe(0)
    expect(krokZAdresy('3', 7)).toBe(2)
    expect(krokZAdresy('7', 7)).toBe(6)
    expect(krokZAdresy(['2', '5'], 7)).toBe(1)
    for (const zle of ['0', '8', '-1', '2.5', 'abc', '', ' 2', '02', '99999']) expect(krokZAdresy(zle, 7)).toBe(0)
    expect(krokZAdresy(POSLEDNY_KROK, 7)).toBe(6)
    expect(krokZAdresy(POSLEDNY_KROK, 1)).toBe(0)
    expect(krokZAdresy('2', 0)).toBe(0)
  })

  it('adresa: prvý krok bez parametra, ďalší ?krok=n, posledný iného konfigurátora, tabuľka bez kroku', () => {
    expect(adresaSkladania('dvere')).toBe('/modul/dvere')
    expect(adresaSkladania('dvere', { krok: 0 })).toBe('/modul/dvere')
    expect(adresaSkladania('dvere', { krok: 2 })).toBe('/modul/dvere?krok=3')
    expect(adresaSkladania('dvere', { krok: POSLEDNY_KROK })).toBe('/modul/dvere?krok=posledny')
    expect(adresaSkladania('dvere', { krok: 4, pohlad: 'tabulka' })).toBe('/modul/dvere?pohlad=tabulka')
  })
})

const sekciaCennika = (nazov: string, kluc = nazov.toLowerCase()): SekciaKonfiguratora => ({ kluc, nazov, sablonaId: null, nezaradene: false, polozky: [] })

describe('kroky skladania', () => {
  it('sekcie cenníka, potom sekcie zákazky mimo neho; prázdny konfigurátor má jeden krok s názvom konfigurátora', () => {
    const kroky = krokySkladania([sekciaCennika('WC'), sekciaCennika('Umývadlo')], [{ id: 's1', nazov: 'Vlastná', poradie: 1 }], 'Batérie')
    expect(kroky.map((k) => [k.nazov, k.sekciaId])).toEqual([
      ['WC', null],
      ['Umývadlo', null],
      ['Vlastná', 's1'],
    ])
    expect(indexKrokuSekcie(kroky, 's1')).toBe(2)
    expect(indexKrokuSekcie(kroky, 'iná')).toBe(-1)
    const prazdne = krokySkladania(null, [], 'Batérie')
    expect(prazdne).toEqual([{ id: 'modul', nazov: 'Batérie', sekciaId: null, klucCennika: null, cennik: [] }])
  })

  it('zapnuté konfigurátory v poradí modulov', () => {
    const moduly = [
      { kod: 'a', zapnuty: true },
      { kod: 'b', zapnuty: false },
      { kod: 'c', zapnuty: true },
      { kod: 'd', zapnuty: true },
    ]
    expect(zapnuteKonfiguratory(moduly, ['d', 'c', 'b', 'a'])).toEqual(['d', 'c', 'a'])
    // modul mimo poradia (nemá výsledok) ide za ostatné
    expect(zapnuteKonfiguratory(moduly, ['c', 'a'])).toEqual(['c', 'a', 'd'])
    expect(zapnuteKonfiguratory([], [])).toEqual([])
  })
})

describe('Späť a Ďalej', () => {
  const zapnute = ['stavba-praca', 'dvere', 'svietidla']

  it('v strede konfigurátora krok dozadu a dopredu', () => {
    expect(navigaciaKroku({ kod: 'dvere', index: 1, pocetKrokov: 3, zapnute })).toEqual({
      spat: { druh: 'krok', index: 0 },
      dalej: { druh: 'krok', index: 2 },
      textDalej: 'Ďalej',
    })
  })

  it('prvý krok → posledný krok predošlého konfigurátora; prvý konfigurátor → Výmery', () => {
    expect(navigaciaKroku({ kod: 'dvere', index: 0, pocetKrokov: 3, zapnute }).spat).toEqual({ druh: 'adresa', href: '/modul/stavba-praca?krok=posledny' })
    expect(navigaciaKroku({ kod: 'stavba-praca', index: 0, pocetKrokov: 3, zapnute }).spat).toEqual({ druh: 'adresa', href: '/vymery' })
  })

  it('posledný krok → „Ďalší konfigurátor“ (jeho prvý krok); posledný konfigurátor → „Na ponuku“', () => {
    expect(navigaciaKroku({ kod: 'dvere', index: 2, pocetKrokov: 3, zapnute })).toMatchObject({ dalej: { druh: 'adresa', href: '/modul/svietidla' }, textDalej: 'Ďalší konfigurátor' })
    expect(navigaciaKroku({ kod: 'svietidla', index: 0, pocetKrokov: 1, zapnute })).toEqual({
      spat: { druh: 'adresa', href: '/modul/dvere?krok=posledny' },
      dalej: { druh: 'adresa', href: '/ponuka' },
      textDalej: 'Na ponuku',
    })
  })

  it('jediný zapnutý konfigurátor s jedným krokom: Späť na Výmery, Ďalej na ponuku; nezapnutý ide ako posledný', () => {
    expect(navigaciaKroku({ kod: 'dvere', index: 0, pocetKrokov: 1, zapnute: ['dvere'] })).toEqual({
      spat: { druh: 'adresa', href: '/vymery' },
      dalej: { druh: 'adresa', href: '/ponuka' },
      textDalej: 'Na ponuku',
    })
    expect(navigaciaKroku({ kod: 'okna', index: 0, pocetKrokov: 2, zapnute })).toMatchObject({ spat: { href: '/vymery' }, dalej: { druh: 'krok', index: 1 } })
    expect(navigaciaKroku({ kod: 'okna', index: 1, pocetKrokov: 2, zapnute })).toMatchObject({ dalej: { href: '/ponuka' }, textDalej: 'Na ponuku' })
  })
})

describe('texty', () => {
  it('„z“ / „zo“ podľa číslovky v genitíve', () => {
    const zo = [4, 6, 7, 14, 16, 17, 40, 44, 60, 70, 77, 100, 140, 400, 600, 700]
    const z = [1, 2, 3, 5, 8, 9, 10, 11, 12, 13, 15, 18, 19, 20, 24, 27, 30, 50, 80, 90, 200, 300, 500, 800, 900]
    for (const n of zo) expect(zZo(n), String(n)).toBe('zo')
    for (const n of z) expect(zZo(n), String(n)).toBe('z')
  })

  it('tichý riadok nad nadpisom, otázka a stav v lište', () => {
    expect(textHlavicky({ cislo: 9, nazov: 'Batérie a sanita', index: 2, pocetKrokov: 7, poradieKonfiguratora: 2, pocetKonfiguratorov: 4 })).toBe(
      '09 Batérie a sanita · krok 3 zo 7 · konfigurátor 2 zo 4',
    )
    expect(textHlavicky({ cislo: 1, nazov: 'Stavba – práca', index: 0, pocetKrokov: 5, poradieKonfiguratora: 1, pocetKonfiguratorov: 2 })).toBe(
      '01 Stavba – práca · krok 1 z 5 · konfigurátor 1 z 2',
    )
    expect(textHlavicky({ cislo: 11, nazov: 'Dvere', index: 0, pocetKrokov: 1, poradieKonfiguratora: 0, pocetKonfiguratorov: 3 })).toBe('11 Dvere · krok 1 z 1')
    expect(castiHlavicky({ cislo: 4, nazov: 'Elektroinštalácia', index: 5, pocetKrokov: 6, poradieKonfiguratora: 3, pocetKonfiguratorov: 14 })).toEqual([
      '04 Elektroinštalácia',
      'krok 6 zo 6',
      'konfigurátor 3 zo 14',
    ])
    expect(otazkaKroku('WC')).toBe('WC – čo pôjde do ponuky?')
    expect(cisloKonfiguratora(18)).toBe('18')
    // v lište iba číslo konfigurátora (názov je v tichom riadku nad nadpisom) – stav sa nezalamuje
    expect(t(textStavu({ cislo: 9, predaj: '436.13', pocet: 5 }))).toBe('09 · 436,13 € · 5 položiek')
    expect(t(textStavu({ cislo: 1, predaj: '0', pocet: 0 }))).toBe('01 · 0,00 € · 0 položiek')
    expect(t(textStavu({ cislo: 1, predaj: '1234.5', pocet: 1 }))).toBe('01 · 1 234,50 € · 1 položka')
    expect(t(textStavu({ cislo: 1, predaj: '2', pocet: 3 }))).toBe('01 · 2,00 € · 3 položky')
    expect(castiStavu({ cislo: 9, predaj: '1', pocet: 1 }).cislo).toBe('09')
  })

  it('riadok kroku v prehľade', () => {
    expect(textKrokuPrehladu({ pocet: 0, predaj: '0', bezCeny: 0, bezMnozstva: 0 })).toEqual({ text: 'Nič nevybrané', upozornenie: false })
    expect(t(textKrokuPrehladu({ pocet: 3, predaj: '120', bezCeny: 0, bezMnozstva: 0 }).text)).toBe('3 položky · 120,00 €')
    expect(textKrokuPrehladu({ pocet: 2, predaj: '10', bezCeny: 1, bezMnozstva: 1 })).toMatchObject({ upozornenie: true })
    expect(t(textKrokuPrehladu({ pocet: 2, predaj: '10', bezCeny: 1, bezMnozstva: 1 }).text)).toBe('2 položky · 10,00 € · 1 bez ceny · 1 bez množstva')
    expect(t(textKrokuPrehladu({ pocet: 0, predaj: '0', bezCeny: 0, bezMnozstva: 2 }).text)).toBe('2 bez množstva')
  })

  it('interný riadok karty podľa režimu ceny', () => {
    expect(t(textInternych({ rezim: 'inherit', nakupMj: '27.683', prirazka: '0.2', rabat: null, dodavatel: 'IBV' }))).toBe('nákup 27,68 € · prirážka 20,0 % · IBV')
    expect(t(textInternych({ rezim: 'own', nakupMj: '10', prirazka: '0.35', rabat: null }))).toBe('nákup 10,00 € · prirážka 35,0 %')
    expect(t(textInternych({ rezim: 'list', nakupMj: '90', prirazka: null, rabat: '0.1', dodavatel: '  ' }))).toBe('nákup 90,00 € · rabat 10,0 %')
    expect(t(textInternych({ rezim: 'list', nakupMj: '90', prirazka: null, rabat: null }))).toBe('nákup 90,00 € · rabat 0,0 %')
    expect(t(textInternych({ rezim: 'fixed', nakupMj: '5', prirazka: null, rabat: null }))).toBe('nákup 5,00 € · pevná predajná cena')
    expect(textInternych({ rezim: 'bezCeny', nakupMj: null, prirazka: '0.2', rabat: null, dodavatel: null })).toBe('bez nákupnej ceny')
    expect(textInternych({ rezim: 'inherit', nakupMj: null, prirazka: null, rabat: null })).toBe('bez nákupnej ceny')
  })
})

describe('plocha obrázka na kartách', () => {
  it('aspoň jeden obrázok = plochu majú všetky; žiadny = nikto', () => {
    expect(maPlochuObrazka([null, { id: 'x' }, null])).toBe(true)
    expect(maPlochuObrazka([null, undefined])).toBe(false)
    expect(maPlochuObrazka([])).toBe(false)
  })
})
