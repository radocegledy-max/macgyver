import { describe, expect, it } from 'vitest'
import { clipPath, insetOtvorenia, insetZatvorenia, jeViditelna } from './prechod'

// prekrytie 1440 × 836 pod lištou (top 64), dlaždica 248 × 316 na (596, 420)
const prekrytie = { left: 0, top: 64, right: 1440, bottom: 900 }
const dlazdica = { left: 596, top: 420, right: 844, bottom: 736 }

describe('geometria prechodu (Main:1141, Main:1169)', () => {
  it('otvorenie: obdĺžnik dlaždice vzhľadom na prekrytie, rádius 24', () => {
    expect(insetOtvorenia(prekrytie, dlazdica)).toEqual({ t: 356, r: 596, b: 164, l: 596, rad: 24 })
    expect(clipPath(insetOtvorenia(prekrytie, dlazdica))).toBe('inset(356px 596px 164px 596px round 24px)')
  })

  it('dlaždica čiastočne pod lištou alebo mimo okna: záporné hodnoty sú 0', () => {
    expect(insetOtvorenia(prekrytie, { left: -10, top: 20, right: 300, bottom: 400 })).toEqual({ t: 0, r: 1140, b: 500, l: 0, rad: 24 })
  })

  it('zatvorenie: horný a dolný okraj orezaný na výšku prekrytia', () => {
    expect(insetZatvorenia(prekrytie, dlazdica)).toEqual({ t: 356, r: 596, b: 164, l: 596, rad: 24 })
    // dlaždica pod oknom: t sa oreže na výšku prekrytia (836), b na 0
    expect(insetZatvorenia(prekrytie, { left: 60, top: 1200, right: 308, bottom: 1516 })).toEqual({ t: 836, r: 1132, b: 0, l: 60, rad: 24 })
  })

  it('viditeľnosť dlaždice v okne', () => {
    const okno = { sirka: 1440, vyska: 900, hore: 64 }
    expect(jeViditelna(dlazdica, okno)).toBe(true)
    expect(jeViditelna({ left: 60, top: 1200, right: 308, bottom: 1516 }, okno)).toBe(false)
    // vykukuje iba 40 px zo 316 (< štvrtina)
    expect(jeViditelna({ left: 60, top: 860, right: 308, bottom: 1176 }, okno)).toBe(false)
    expect(jeViditelna({ left: 60, top: 780, right: 308, bottom: 1096 }, okno)).toBe(true)
    // schovaná pod lištou
    expect(jeViditelna({ left: 60, top: -200, right: 308, bottom: 80 }, okno)).toBe(false)
    expect(jeViditelna({ left: 0, top: 0, right: 0, bottom: 0 }, okno)).toBe(false)
  })
})
