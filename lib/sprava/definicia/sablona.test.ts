import { describe, expect, it } from 'vitest'
import type { Dlazdica, Sablona } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01 } from '@/lib/testy/konfigurator'
import { castZTokenu, nahladNazvu, nazovPolozkyVolby, popisTokenu, sablonaZTokenov, tokenyZoSablony, type Token } from './sablona'
import { miestoDlazdice } from './upravy'

const def = definicia01()
const dl = (id: string) => miestoDlazdice(def, id)?.dlazdica as Dlazdica

describe('šablóna názvu ↔ tokeny', () => {
  it('každá šablóna definície 01 prejde tam a späť bez zmeny', () => {
    for (const k of def.kroky) {
      for (const d of [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]) {
        for (const s of [d.nazovRiadku, ...d.sucasti.map((x) => x.nazovRiadku)]) {
          expect(sablonaZTokenov(tokenyZoSablony(s), d.nazov), d.id).toEqual(s)
        }
      }
    }
  })

  it('prázdny text vypadne, susedné texty sa zlúčia, bez častí ostane náhradný text', () => {
    const t: Token[] = [{ druh: 'text', text: 'Pokládka ' }, { druh: 'text', text: '' }, { druh: 'text', text: 'dlažby' }, { druh: 'miestnosti' }]
    expect(sablonaZTokenov(t, 'X')).toEqual(['Pokládka dlažby', { miestnosti: true }])
    expect(sablonaZTokenov([{ druh: 'text', text: '' }], 'Dlažba')).toEqual(['Dlažba'])
    expect(castZTokenu({ druh: 'rozmer' })).toEqual({ rozmer: true })
  })

  it('popis tokenu názvami (nie id)', () => {
    const d = dl('dlazba')
    const [, format, , klad] = tokenyZoSablony(d.nazovRiadku)
    expect(popisTokenu(format!, d)).toBe('Formát')
    expect(popisTokenu(klad!, d)).toBe('Kladenie (malými)')
    const m = dl('malba')
    const t = tokenyZoSablony(m.nazovRiadku).find((x) => x.druh === 'podmienka')!
    expect(popisTokenu(t, m)).toBe('„, 1 stena“ keď Farba má značku farebna a Rozsah je Jedna stena')
    expect(popisTokenu({ druh: 'text', text: 'Pokládka ' }, d)).toBe('„Pokládka “')
  })

  it('náhľad názvu na ukážkovom výskyte – ako v zákazke', () => {
    expect(nahladNazvu(dl('dlazba').nazovRiadku, dl('dlazba'), def.texty)).toBe('Pokládka dlažby 60 × 60 cm – Kúpeľňa, WC')
    expect(nahladNazvu(dl('dlazba').nazovRiadku, dl('dlazba'), def.texty, { klad: 'diag' })).toBe('Pokládka dlažby 60 × 60 cm, diagonálne – Kúpeľňa, WC')
    expect(nahladNazvu(dl('malba').nazovRiadku, dl('malba'), def.texty)).toBe('Maľovanie – biela, steny a stropy – Kúpeľňa, WC')
    // zdroj rozmer: „, 3,00 × 2,60 m“
    const priecky = dl('priecky')
    expect(nahladNazvu(priecky.nazovRiadku, priecky, def.texty)).toMatch(/× 2,60 m$/)
    const s: Sablona = ['Parapety']
    expect(nahladNazvu(s, dl('parapety'), def.texty)).toBe('Parapety')
  })
})

describe('názov novej položky cenníka pre voľbu', () => {
  it('názov riadku s voľbou bez miestností', () => {
    expect(nazovPolozkyVolby(dl('dlazba'), def.texty, 'format', 'f30x30')).toBe('Pokládka dlažby 30 × 30 cm')
    expect(nazovPolozkyVolby({ ...dl('dlazba'), nazovRiadku: [{ miestnosti: true }] }, def.texty, 'format', 'f30x30')).toBe('Dlažba 30 × 30')
  })
})
