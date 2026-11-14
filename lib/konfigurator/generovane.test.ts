import { describe, expect, it } from 'vitest'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { POVODNA, zakazkaSVolbami } from '@/lib/testy/integracie'
import { CHYBA_GENEROVANEHO } from './dynamicky/overenie'
import { cielPosunu, POKUSY_RIADKA, posunMriezky, preskocRiadky } from './mriezka'
import { bunkaUpravitelna, HLASKA_GENEROVANEHO, HODNOTA_BUNKY, jeGenerovany, stitkyRiadku, vzhladRiadku } from './riadok'

const { rozpocet, riadok } = zakazkaSVolbami()
const vysledok = vypocitajZakazku(rozpocet).moduly['stavba-praca']!
const povodna = rozpocet.moduly[0]!.polozky.find((p) => p.id === POVODNA)!
const nazovVymery = (k: string) => k
const texty = (p: typeof povodna, upravy = true) =>
  stitkyRiadku(p, vysledok.polozky[p.id]!, nazovVymery, upravy).map((s) => (s.tlacidlo ? `[${s.text}]` : s.text))

describe('generovaný riadok v tabuľkovom pohľade (rozhodnutie 8, §6.5)', () => {
  it('generovaný = má konfigKluc; pôvodná položka nie', () => {
    expect(jeGenerovany(riadok('dlazba'))).toBe(true)
    expect(jeGenerovany(povodna)).toBe(false)
  })

  it('písať sa dá iba výkres, poznámka pre klienta a interná poznámka; pôvodná položka všetko ako doteraz', () => {
    const p = riadok('dlazba')
    for (const kluc of ['vy', 'nt', 'pk']) expect(bunkaUpravitelna(p, `${kluc}:${p.id}`)).toBe(true)
    for (const kluc of ['q', 'c', 's', 'om', 'fp', 'lp', 'rb', 'do', 'pr', 'mj', 'ud-miestnost']) expect(bunkaUpravitelna(p, `${kluc}:${p.id}`)).toBe(false)
    expect(bunkaUpravitelna(p, 'vy')).toBe(true)
    for (const kluc of ['q', 'c', 's', 'do', 'nt']) expect(bunkaUpravitelna(povodna, `${kluc}:${povodna.id}`)).toBe(true)
  })

  it('štítok „z konfigurátora“ a jediné tlačidlo „Upraviť v konfigurátore“ (bez práva meniť „Zobraziť“); bez ceny so štítkom', () => {
    expect(texty(riadok('dlazba'))).toEqual(['z konfigurátora', '[Upraviť v konfigurátore]'])
    expect(texty(riadok('dlazba'), false)).toEqual(['z konfigurátora', '[Zobraziť v konfigurátore]'])
    expect(texty(riadok('intDvere'))).toEqual(['z konfigurátora', 'bez ceny', '[Upraviť v konfigurátore]'])
    // pôvodná položka bez ceny ostáva ako doteraz („Doplniť cenu“ v tabuľke)
    expect(texty(povodna)).toEqual(['bez ceny', '[Doplniť cenu]'])
    // prepis ceny v konfigurátore = pevná predajná cena
    const pevna = { ...riadok('dlazba'), rezim: 'fixed' as const, pevnaCena: '50' }
    expect(texty(pevna)).toEqual(['z konfigurátora', 'pevná predajná cena', '[Upraviť v konfigurátore]'])
  })

  it('vzhľad: generovaný riadok má bunky iba ako text (HODNOTA_BUNKY), bez ceny plochu upozornenia', () => {
    expect(vzhladRiadku(riadok('dlazba'), vysledok.polozky[riadok('dlazba').id]!, false)).toMatchObject({ generovany: true, riadok: '' })
    expect(vzhladRiadku(riadok('intDvere'), vysledok.polozky[riadok('intDvere').id]!, false)).toMatchObject({ generovany: true, riadok: 'bg-warn-soft' })
    expect(vzhladRiadku(povodna, vysledok.polozky[POVODNA]!, false).generovany).toBe(false)
    expect(HODNOTA_BUNKY).toContain('h-11')
    expect(HODNOTA_BUNKY).not.toContain('ramik')
  })

  it('tichá hláška je tá istá veta, akou strážca odmietne zmenu', () => {
    expect(HLASKA_GENEROVANEHO).toBe(CHYBA_GENEROVANEHO)
    expect(HLASKA_GENEROVANEHO).toBe('Riadok vzniká z voľby konfigurátora – zmeňte voľbu.')
  })
})

describe('klávesnica mriežky cez generované riadky', () => {
  // riadky 0 a 4 majú bunky, 1 – 3 sú generované
  const generovane = new Set([1, 2, 3])
  const preskocit = (r: number) => generovane.has(r)
  const existuje = (r: number, c: number) => (r === 0 || r === 4) && c >= 0 && c <= 2

  it('dole aj hore preskočí generované riadky na najbližší riadok s bunkou a povie koľko', () => {
    expect(preskocRiadky(1, 1, preskocit)).toEqual({ riadok: 4, preskocene: 3 })
    expect(preskocRiadky(3, -1, preskocit)).toEqual({ riadok: 0, preskocene: 3 })
    expect(preskocRiadky(4, 1, preskocit)).toEqual({ riadok: 4, preskocene: 0 })
    const dole = posunMriezky('Enter', { riadok: 0, stlpec: 2 }, { naZaciatku: true, naKonci: true, uprava: false })!
    const p = preskocRiadky(dole.riadok, 1, preskocit)
    expect(cielPosunu({ ...dole, riadok: p.riadok }, existuje)).toEqual({ riadok: 4, stlpec: 2 })
  })

  it('pod posledným ani nad prvým nič nie je – focus ostane (cielPosunu null), hláška áno', () => {
    const lenGenerovane = (r: number) => r >= 5 && r <= 7
    expect(preskocRiadky(5, 1, lenGenerovane)).toEqual({ riadok: 8, preskocene: 3 })
    expect(cielPosunu({ riadok: 8, stlpec: 0, smer: 0 }, existuje)).toBeNull()
    expect(preskocRiadky(-1, -1, preskocit)).toEqual({ riadok: -1, preskocene: 0 })
    // poistka proti nekonečnému cyklu
    expect(preskocRiadky(0, 1, () => true).preskocene).toBe(POKUSY_RIADKA)
  })
})
