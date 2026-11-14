import { describe, expect, it } from 'vitest'
import { hodnotyVyskytu, platiPodmienkaVyskytu } from '@/lib/kalkulacia/konfigurator'
import type { Dlazdica, HodnotaParametra, PodmienkaStavu, PodmienkaVyskytu } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01 } from '@/lib/testy/konfigurator'
import { doCnf, jednoduchyStav, zCnf, zJednoduchehoStavu } from './podmienky'
import { miestoDlazdice, vsetkyDlazdice } from './upravy'

const def = definicia01()

/** Všetky kombinácie hodnôt parametrov s voľbami a prepínačov dlaždice. */
function kombinacie(dl: Dlazdica): Record<string, HodnotaParametra>[] {
  let out: Record<string, HodnotaParametra>[] = [{}]
  for (const p of dl.parametre) {
    const hodnoty: HodnotaParametra[] = 'volby' in p ? p.volby.map((v) => v.id) : p.typ === 'prepinac' ? [true, false] : []
    if (hodnoty.length === 0) continue
    out = out.flatMap((k) => hodnoty.map((h) => ({ ...k, [p.id]: h })))
  }
  return out
}

/** Podmienky výskytu v dlaždici (parametre, členy, šablóny, odpočty). */
function podmienky(dl: Dlazdica): PodmienkaVyskytu[] {
  const out: PodmienkaVyskytu[] = []
  for (const p of dl.parametre) if (p.podmienka) out.push(p.podmienka)
  if (dl.mnozstvo.druh === 'miestnosti') for (const c of dl.mnozstvo.cleny) if (c.podmienka) out.push(c.podmienka)
  for (const c of [...dl.nazovRiadku, ...dl.sucasti.flatMap((s) => s.nazovRiadku)]) if (typeof c === 'object' && 'ak' in c) out.push(c.ak)
  for (const o of dl.odpocty) if (o.ak) out.push(o.ak)
  return out
}

describe('podmienka výskytu ako „a zároveň“ z „alebo“', () => {
  it('každá podmienka definície 01 po prevode platí v tých istých kombináciách volieb', () => {
    let pocet = 0
    for (const { dlazdica } of vsetkyDlazdice(def)) {
      for (const p of podmienky(dlazdica)) {
        const nova = zCnf(doCnf(p))
        for (const k of kombinacie(dlazdica)) {
          const h = hodnotyVyskytu({ vlastneVolby: {} }, dlazdica, { parametre: k })
          expect(nova !== null && platiPodmienkaVyskytu(nova, h), `${dlazdica.id} ${JSON.stringify(k)}`).toBe(platiPodmienkaVyskytu(p, h))
        }
        pocet++
      }
    }
    expect(pocet).toBeGreaterThan(10)
  })

  it('zápor skupiny (jedna stena) sa rozloží na „alebo“ záporov; prepínač „nie“ je hodnota', () => {
    const malba = miestoDlazdice(def, 'malba')!.dlazdica
    const steny = malba.mnozstvo.druh === 'miestnosti' ? malba.mnozstvo.cleny[0]!.podmienka : null
    const c = doCnf(steny)
    expect(c).toHaveLength(2)
    expect(c[1]).toEqual([
      { atom: { parameter: 'farba', znacka: 'farebna' }, nie: true },
      { atom: { parameter: 'rozsah', je: ['stena'] }, nie: true },
    ])
    expect(doCnf({ nie: { parameter: 'stropy', zapnuty: true } })).toEqual([[{ atom: { parameter: 'stropy', zapnuty: false }, nie: false }]])
    expect(doCnf(null)).toEqual([])
    expect(zCnf([])).toBeNull()
    expect(zCnf([[], [{ atom: { parameter: 'a', je: ['x'] }, nie: false }]])).toEqual({ parameter: 'a', je: ['x'] })
    expect(zCnf([[{ atom: { parameter: 'a', je: ['x'] }, nie: false }, { atom: { parameter: 'b', znacka: 'z' }, nie: true }]])).toEqual({
      niektora: [{ parameter: 'a', je: ['x'] }, { nie: { parameter: 'b', znacka: 'z' } }],
    })
    expect(doCnf({ niektora: [{ nie: { niektora: [{ parameter: 'a', je: ['x'] }] } }] })).toEqual([[{ atom: { parameter: 'a', je: ['x'] }, nie: true }]])
  })
})

describe('podmienka stavu „ktorákoľvek z … a nie je …“', () => {
  it('odporúčania a detaily definície 01 sú v jednoduchom tvare a prejdú tam a späť', () => {
    const vsetky: PodmienkaStavu[] = def.kroky.flatMap((k) => [...k.odporucania.map((o) => o.podmienka), ...(k.detaily ? [k.detaily.podmienka] : [])])
    expect(vsetky.length).toBeGreaterThan(3)
    for (const p of vsetky) {
      const s = jednoduchyStav(p)
      expect(s, JSON.stringify(p)).not.toBeNull()
      expect(zJednoduchehoStavu(s!)).toEqual(p)
    }
  })

  it('zložitejší tvar = null; bez „je vybraná“ null', () => {
    expect(jednoduchyStav({ vsetky: [{ dlazdica: 'a' }, { dlazdica: 'b' }] })).toBeNull()
    expect(jednoduchyStav({ nie: { vsetky: [{ dlazdica: 'a' }] } })).toBeNull()
    expect(jednoduchyStav({ niektora: [{ dlazdica: 'a' }, { nie: { dlazdica: 'b' } }] })).toBeNull()
    expect(jednoduchyStav({ vsetky: [{ niektora: [{ dlazdica: 'a' }] }, { nie: { vsetky: [] } } as PodmienkaStavu] })).toBeNull()
    expect(zJednoduchehoStavu({ je: [], nieJe: [{ druh: 'dlazdica', id: 'a' }] })).toBeNull()
    expect(zJednoduchehoStavu({ je: [{ druh: 'krok', id: 'k' }], nieJe: [] })).toEqual({ krok: 'k' })
  })
})
