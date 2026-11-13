import { describe, expect, it } from 'vitest'
import { dalsiaDlazdica, jeSipka } from './dlazdice'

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
