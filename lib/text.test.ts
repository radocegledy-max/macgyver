import { describe, expect, it } from 'vitest'
import { NBSP, norm, sklonuj } from './text'

describe('norm', () => {
  it('malé písmená bez diakritiky (Main:1402)', () => {
    expect(norm('Zaokrúhli')).toBe('zaokruhli')
    expect(norm('7 Okná')).toBe('7 okna')
    expect(norm('Čalúnenie, Ľ, Ď, Ň, Š, Ť, Ž, Ĺ, Ŕ, Ä, Ô')).toBe('calunenie, l, d, n, s, t, z, l, r, a, o')
  })

  it('symboly palety ostávajú', () => {
    expect(norm('m² Výmery zákazky')).toBe('m² vymery zakazky')
    expect(norm('Σ Zhrnutie')).toBe('σ zhrnutie')
  })
})

describe('sklonuj', () => {
  it('1 / 2–4 / ostatné s pevnou medzerou (Main:1024)', () => {
    const p = (n: number) => sklonuj(n, 'položka', 'položky', 'položiek')
    expect(p(1)).toBe(`1${NBSP}položka`)
    expect(p(2)).toBe(`2${NBSP}položky`)
    expect(p(4)).toBe(`4${NBSP}položky`)
    expect(p(5)).toBe(`5${NBSP}položiek`)
    expect(p(0)).toBe(`0${NBSP}položiek`)
    expect(p(11)).toBe(`11${NBSP}položiek`)
  })
})
