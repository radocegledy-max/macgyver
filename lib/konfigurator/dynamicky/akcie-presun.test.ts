/**
 * `presunDoVyskytu` (kolo k18 R1 – agent „zmeň … v kúpeľni na …“): presun miest výskytu do iného výskytu tej istej
 * dlaždice – vec (kusy po miestnostiach, zaniknuté miestnosti do „Inde“), výskyt z miestností, plochy práce; cieľ
 * existujúci alebo kópia s novou voľbou. Jedna zmena volieb, staré voľby sa nemenia.
 */
import { describe, expect, it } from 'vitest'

import type { KonfigModulu, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { idVyskytov, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { vec } from '@/lib/testy/zdravotechnika'
import { presunDoVyskytu } from './akcie'

const M = miestnostiVzoru()
const k = { miestnosti: M, noveId: idVyskytov('n') }
const konfig = (id: string, vyskyty: Vyskyt[]): KonfigModulu => ({ definiciaId: 'd', dlazdice: { [id]: { zapnuta: true, vyskyty } }, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} })
const miestnostny = (id: string, miestnosti: string[], parametre: Vyskyt['parametre'] = {}, x: Partial<Vyskyt> = {}): Vyskyt => ({ id, parametre, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x })

describe('presunDoVyskytu', () => {
  it('vec: kusy miestnosti do kópie s novou voľbou (súčasti a ostatné voľby sa skopírujú); zaniknutá miestnosť do „Inde“', () => {
    const c = konfig('u', [vec('a', { m5: 1, m6: 2, zaniknuta: 1 }, 0, { parametre: { typ: 'doska', bat: 'stoj' }, sucasti: { s1: { zapnuta: false } } })])
    const r = presunDoVyskytu({ ...k, noveId: idVyskytov('n') }, c, 'u', 'a', { kody: ['m6'] }, { parametre: { bat: 'podom' } })
    expect(r.vyskyt).toBe('n01')
    expect(r.konfig.dlazdice.u?.vyskyty).toEqual([
      { ...c.dlazdice.u?.vyskyty[0], rozmiestnenie: { miestnosti: { m5: '1' }, inde: '1' } },
      { id: 'n01', parametre: { typ: 'doska', bat: 'podom' }, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: { s1: { zapnuta: false } }, rozmiestnenie: { miestnosti: { m6: '2' }, inde: '0' } },
    ])
    // staré voľby ostali nezmenené
    expect(c.dlazdice.u?.vyskyty[0]?.rozmiestnenie?.miestnosti).toEqual({ m5: '1', m6: '2', zaniknuta: '1' })
  })

  it('vec do existujúceho výskytu: kusy sa pripočítajú', () => {
    const c = konfig('u', [vec('a', { m5: 1, m6: 2 }), vec('b', { m6: 1, m1: 1 }, 0, { parametre: { bat: 'podom' } })])
    const r = presunDoVyskytu(k, c, 'u', 'a', { kody: ['m6'] }, { vyskyt: 'b' })
    expect(r.vyskyt).toBe('b')
    expect(r.konfig.dlazdice.u?.vyskyty.map((v) => v.rozmiestnenie?.miestnosti)).toEqual([{ m5: '1' }, { m6: '3', m1: '1' }])
  })

  it('výskyt z miestností: kód do cieľa (cieľ s vlastným množstvom ho stratí); plochy práce', () => {
    const c = konfig('p', [miestnostny('a', ['m1', 'm3'], { vyrobok: 'laminat' }), miestnostny('b', ['m2'], { vyrobok: 'vinyl' }, { vlastne: '12' })])
    const r = presunDoVyskytu(k, c, 'p', 'a', { kody: ['m1'] }, { vyskyt: 'b' })
    expect(r.konfig.dlazdice.p?.vyskyty.map((v) => [v.miestnosti, v.vlastne])).toEqual([
      [['m3'], null],
      [['m2', 'm1'], null],
    ])
    const s = konfig('d', [miestnostny('a', [], { vyrobok: 'x' }, { plochy: ['p1', 'p2'] })])
    const t = presunDoVyskytu({ ...k, noveId: idVyskytov('n') }, s, 'd', 'a', { plochy: ['p2'] }, { parametre: { vyrobok: 'y' } })
    expect(t.konfig.dlazdice.d?.vyskyty.map((v) => [v.parametre.vyrobok, v.plochy])).toEqual([
      ['x', ['p1']],
      ['y', ['p2']],
    ])
    // posledná plocha preč – pole zanikne
    expect(presunDoVyskytu(k, t.konfig, 'd', 'a', { plochy: ['p1'] }, { vyskyt: 'n01' }).konfig.dlazdice.d?.vyskyty.map((v) => v.plochy)).toEqual([undefined, ['p1', 'p2']])
  })

  it('nič na presun, neznámy výskyt alebo cieľ = tie isté voľby', () => {
    const c = konfig('u', [vec('a', { m5: 1 }), vec('b', { m6: 1 })])
    expect(presunDoVyskytu(k, c, 'u', 'a', { kody: ['m1'] }, { vyskyt: 'b' })).toEqual({ konfig: c, vyskyt: null })
    expect(presunDoVyskytu(k, c, 'u', 'x', { kody: ['m5'] }, { vyskyt: 'b' })).toEqual({ konfig: c, vyskyt: null })
    expect(presunDoVyskytu(k, c, 'u', 'a', { kody: ['m5'] }, { vyskyt: 'x' })).toEqual({ konfig: c, vyskyt: null })
    expect(presunDoVyskytu(k, c, 'u', 'a', { kody: ['m5'] }, { vyskyt: 'a' })).toEqual({ konfig: c, vyskyt: null })
    expect(presunDoVyskytu(k, c, 'z', 'a', { kody: ['m5'] }, { vyskyt: 'b' })).toEqual({ konfig: c, vyskyt: null })
  })
})
