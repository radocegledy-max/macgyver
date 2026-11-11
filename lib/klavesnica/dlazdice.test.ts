import { describe, expect, it } from 'vitest'
import { dalsiaDlazdica, dokonciCislice, jeSipka, spracujCislicu } from './dlazdice'

// mriežka 3 stĺpce × 2 riadky + jedna dlaždica v treťom riadku (ako 1024 px)
const r = (stlpec: number, riadok: number) => ({ left: stlpec * 300, top: riadok * 360, right: stlpec * 300 + 280, bottom: riadok * 360 + 316 })
const mriezka = [r(0, 0), r(1, 0), r(2, 0), r(0, 1), r(1, 1), r(2, 1), r(0, 2)]

describe('šípky medzi dlaždicami (Main:1201–1216)', () => {
  it('←/→ podľa poradia, na okrajoch nič', () => {
    expect(dalsiaDlazdica('ArrowRight', 2, mriezka)).toBe(3)
    expect(dalsiaDlazdica('ArrowLeft', 3, mriezka)).toBe(2)
    expect(dalsiaDlazdica('ArrowLeft', 0, mriezka)).toBeNull()
    expect(dalsiaDlazdica('ArrowRight', 6, mriezka)).toBeNull()
  })

  it('↑/↓ najbližšia dlaždica v smere (dy × 3 + |dx|)', () => {
    expect(dalsiaDlazdica('ArrowDown', 1, mriezka)).toBe(4)
    expect(dalsiaDlazdica('ArrowDown', 5, mriezka)).toBe(6)
    expect(dalsiaDlazdica('ArrowUp', 6, mriezka)).toBe(3)
    expect(dalsiaDlazdica('ArrowUp', 1, mriezka)).toBeNull()
    expect(dalsiaDlazdica('ArrowDown', 6, mriezka)).toBeNull()
  })

  it('rozpozná šípky', () => {
    expect(jeSipka('ArrowUp')).toBe(true)
    expect(jeSipka('Enter')).toBe(false)
  })
})

describe('číslice otvárajú moduly (Main:1194–1199)', () => {
  it('iná číslica než 1 otvorí hneď, 0 nič', () => {
    expect(spracujCislicu('', '7')).toEqual({ zasobnik: '', otvor: 7, cakaj: false })
    expect(spracujCislicu('', '0')).toEqual({ zasobnik: '', otvor: null, cakaj: false })
  })

  it('„1“ čaká na druhú číslicu: 13 → 13, 19 → nič, po čakaní 1', () => {
    const a = spracujCislicu('', '1')
    expect(a).toEqual({ zasobnik: '1', otvor: null, cakaj: true })
    expect(spracujCislicu(a.zasobnik, '3')).toEqual({ zasobnik: '', otvor: 13, cakaj: false })
    expect(spracujCislicu(a.zasobnik, '8').otvor).toBe(18)
    expect(spracujCislicu(a.zasobnik, '9').otvor).toBeNull()
    expect(spracujCislicu(a.zasobnik, '0').otvor).toBe(10)
    expect(dokonciCislice(a.zasobnik)).toBe(1)
    expect(dokonciCislice('')).toBeNull()
  })
})
