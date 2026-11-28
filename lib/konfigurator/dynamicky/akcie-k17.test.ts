/**
 * Akcie kola k17 (docs/KOLO-K17.md U1, U4, U5, U7, U10, U11) nad malou testovacou definíciou `lib/testy/jadro-k17.ts`.
 */
import { describe, expect, it } from 'vitest'
import { definiciaK17, konfigK17, vecK17 } from '@/lib/testy/jadro-k17'
import { odoberRiadok } from './akcie'

describe('U5 – hlavná súčasť pri veci', () => {
  it('✕ riadku hlavnej súčasti veci odoberie vec (posledný výskyt dlaždicu vypne); ✕ inej súčasti ju iba vypne', () => {
    const d = definiciaK17()
    const k = konfigK17({ umyvadlo: [vecK17('u1', { m5: 1 }), vecK17('u2', { m6: 1 })] })
    const jeden = odoberRiadok(k, 'u1:umyvadlo', undefined, d)
    expect(jeden.konfig.dlazdice.umyvadlo?.vyskyty.map((v) => v.id)).toEqual(['u2'])
    expect(jeden).toMatchObject({ dlazdica: 'umyvadlo', sucast: 'umyvadlo' })
    const posledny = odoberRiadok(jeden.konfig, 'u2:umyvadlo', undefined, d)
    expect(posledny.konfig.dlazdice.umyvadlo).toMatchObject({ zapnuta: false, vyskyty: [{ id: 'u2' }] })
    const bateria = odoberRiadok(k, 'u1:bateria', undefined, d)
    expect(bateria.konfig.dlazdice.umyvadlo?.vyskyty[0]?.sucasti).toEqual({ bateria: { zapnuta: false } })
    expect(bateria.konfig.dlazdice.umyvadlo?.vyskyty).toHaveLength(2)
  })
})
