import { describe, expect, it } from 'vitest'
import { navrhyKlientov, popisKlienta, vetaPrevzatychKontaktov, zoznamKlientov, type KlientZakazky } from './klienti'
import { ARCHIVACIA_VZORU, jeVzorFirmy, STITOK_VZORU, VETA_VZORU, VZOR_ZAKAZKA_ID } from './vzor'

const PRAZDNY: KlientZakazky = { meno: '', adresa: '', email: '', telefon: '', ico: '', dic: '', icDph: '', vies: null }
const k = (z: Partial<KlientZakazky>): KlientZakazky => ({ ...PRAZDNY, ...z })
const VIES = { stav: 'platne' as const, icDph: 'SK2020123456', kedy: '2026-11-20T10:00:00.000Z', nazov: 'Hrubý s.r.o.', adresa: 'Senec' }

describe('kolo k24 a-B6 – klienti z predošlých zákaziek', () => {
  it('zoznam: bez mena preč, rovnaký klient (meno a adresa) raz z najnovšej zákazky, chýbajúci kontakt zo staršej', () => {
    const zoznam = zoznamKlientov([
      k({ meno: ' Ján Hrubý ', adresa: 'Hlavná 1, Senec', telefon: '0905 111 222' }),
      k({ meno: '', adresa: 'Bez mena 2' }),
      k({ meno: 'ján  hrubý', adresa: 'hlavná 1, senec', telefon: '0900 000 000', email: 'jan@hruby.sk', icDph: 'SK2020123456', vies: VIES }),
      k({ meno: 'Ján Hrubý', adresa: 'Chata 5, Brezno' }),
      k({ meno: 'Ján Hruby', adresa: 'Hlavná 1, Senec' }),
      k({ meno: 'Eva Malá', icDph: '', vies: VIES }),
    ])
    expect(zoznam).toEqual([
      k({ meno: 'Ján Hrubý', adresa: 'Hlavná 1, Senec', telefon: '0905 111 222', email: 'jan@hruby.sk', icDph: 'SK2020123456', vies: VIES }),
      k({ meno: 'Ján Hrubý', adresa: 'Chata 5, Brezno' }),
      // iný zápis mena (bez dĺžňa) je iný klient – nič sa nezlúči potichu
      k({ meno: 'Ján Hruby', adresa: 'Hlavná 1, Senec' }),
      // výsledok VIES bez IČ DPH nepatrí ničomu
      k({ meno: 'Eva Malá' }),
    ])
  })

  it('návrhy: od 2 znakov, bez diakritiky, začiatok slova navrchu, najviac 5, okrem klienta v poliach', () => {
    const klienti = zoznamKlientov([
      k({ meno: 'Peter Hrubý', adresa: 'A' }),
      k({ meno: 'Ján Hrubý', adresa: 'Hlavná 1' }),
      k({ meno: 'Ján Hrubý', adresa: 'Chata 5' }),
      k({ meno: 'Mária Bruby', adresa: 'B' }),
      k({ meno: 'Hrubá Anna', adresa: 'C' }),
      k({ meno: 'Hrubý & syn', adresa: 'D' }),
      k({ meno: 'Hrubec', adresa: 'E' }),
    ])
    expect(navrhyKlientov(klienti, 'h')).toEqual([])
    expect(navrhyKlientov(klienti, 'hrub').map((x) => x.meno)).toEqual(['Peter Hrubý', 'Ján Hrubý', 'Ján Hrubý', 'Hrubá Anna', 'Hrubý & syn'])
    expect(navrhyKlientov(klienti, 'RUBY').map((x) => `${x.meno} – ${x.adresa}`)).toEqual([
      'Peter Hrubý – A',
      'Ján Hrubý – Hlavná 1',
      'Ján Hrubý – Chata 5',
      'Mária Bruby – B',
      'Hrubý & syn – D',
    ])
    expect(navrhyKlientov(klienti, 'ján hr', { okrem: { meno: 'Ján Hrubý', adresa: 'Hlavná 1' } }).map((x) => x.adresa)).toEqual(['Chata 5'])
  })

  it('popis návrhu a veta o prevzatých kontaktoch', () => {
    expect(popisKlienta(k({ meno: 'Ján', adresa: 'Hlavná 1', telefon: '0905', email: 'j@x.sk' }))).toBe('Hlavná 1 · 0905')
    expect(popisKlienta(k({ meno: 'Ján', email: 'j@x.sk' }))).toBe('bez adresy · j@x.sk')
    expect(popisKlienta(k({ meno: 'Ján' }))).toBe('bez adresy')
    expect(vetaPrevzatychKontaktov(k({ meno: 'Ján', telefon: '0905', email: 'j@x.sk', ico: '12345678' }))).toBe('Z predošlej zákazky sa prevezme aj telefón, e-mail a IČO.')
    expect(vetaPrevzatychKontaktov(k({ meno: 'Ján', icDph: 'SK2020123456' }))).toBe('Z predošlej zákazky sa prevezme aj IČ DPH.')
    expect(vetaPrevzatychKontaktov(k({ meno: 'Ján', adresa: 'Hlavná 1' }))).toBeNull()
  })
})

describe('kolo k24 a-A2 – vzor firmy', () => {
  it('vzor spozná podľa pevného id; texty štítku, pásu a archivácie', () => {
    expect(jeVzorFirmy(VZOR_ZAKAZKA_ID)).toBe(true)
    expect(jeVzorFirmy('00000000-0000-4000-8000-000000000000')).toBe(false)
    expect(jeVzorFirmy(null)).toBe(false)
    expect(STITOK_VZORU).toBe('vzor firmy')
    expect(VETA_VZORU).toBe('Toto je vzor firmy – zmeny pôjdu do každej novej zákazky Zo vzoru.')
    expect(ARCHIVACIA_VZORU).toMatch(/iba správca/)
  })
})
