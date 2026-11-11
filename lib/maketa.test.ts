import { describe, expect, it } from 'vitest'
import { cielovyAzimut, frustum, pilulkaStitku, polohaKamery, polohaStitku, SCENA } from './maketa'
import { SKUPINY } from './moduly'

describe('3D maketa (Main:1307–1389)', () => {
  it('azimut skupiny najkratšou cestou od aktuálneho (Main:1377)', () => {
    expect(cielovyAzimut(0, 0.35, 0)).toBeCloseTo(0)
    // povrchy 5,6 rad z 0,35: bližšie je 5,6 − 2π ≈ −0,683
    expect(cielovyAzimut(5.6, 0.35, 0)).toBeCloseTo(5.6 - 2 * Math.PI)
    // po niekoľkých otáčkach samootáčania
    expect(cielovyAzimut(0.85, 4 * Math.PI + 0.5, 0)).toBeCloseTo(4 * Math.PI + 0.85)
    // pootočenie zo scrollu sa odpočíta
    expect(cielovyAzimut(3.9, 3.9, 1.1)).toBeCloseTo(2.8)
    for (const s of SKUPINY) {
      for (const az of [-7, -1, 0, 2.5, 9, 31]) expect(Math.abs(cielovyAzimut(s.azimut, az, 0.4) - az)).toBeLessThanOrEqual(Math.PI + 1e-9)
    }
  })

  it('kamera: izometria vo vzdialenosti 9 nad bodom pohľadu', () => {
    const [x, y, z] = polohaKamery(0, 0.25)
    expect(x).toBeCloseTo(0)
    expect(y).toBeCloseTo(9 * Math.sin(SCENA.elevacia) + 0.25)
    expect(z).toBeCloseTo(9 * Math.cos(SCENA.elevacia))
    expect(Math.hypot(x, y - 0.25, z)).toBeCloseTo(9)
  })

  it('frustum podľa pomeru javiska 1168 / 880', () => {
    const f = frustum(680, 512.33)
    expect(f.top).toBe(1.06)
    expect(f.bottom).toBe(-1.06)
    expect(f.right).toBeCloseTo(1.06 * (680 / 512.33))
    expect(f.left).toBeCloseTo(-f.right)
  })

  it('štítok: poloha na strane skupiny a šírka pilulky', () => {
    const [x, y, z] = polohaStitku(0)
    expect([x, y]).toEqual([expect.closeTo(0), 0.52])
    expect(z).toBeCloseTo(0.45)
    expect(pilulkaStitku(500)).toEqual({ x: 98, sirka: 572 })
    expect(pilulkaStitku(900)).toEqual({ x: 34, sirka: 700 })
  })
})
