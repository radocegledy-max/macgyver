import { describe, expect, it } from 'vitest'

import { malyRozpocet } from '@/lib/testy/operacie'

import { aplikujDavku } from './aplikuj'
import { novaPolozka } from './bunka'
import { dotknuteEntity, KLUC_ROZPOCTU, klucModulu, klucOperacie, klucPolozky, klucSekcie, klucVymery, rozlozKluc, zlucOperacie } from './entity'
import type { Operacia } from './typy'

const VSETKY: Operacia[] = [
  { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mj: 'ks' } },
  { typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's1', polozka: novaPolozka('n1') },
  { typ: 'polozka.odstran', modul: 'm1', id: 'p2' },
  { typ: 'polozka.presun', modul: 'm1', id: 'p3', sekciaId: 's2' },
  { typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 's9', nazov: 'X' } },
  { typ: 'sekcia.uprav', modul: 'm1', id: 's2', zmeny: { nazov: 'Y' } },
  { typ: 'sekcia.odstran', modul: 'm1', id: 's3' },
  { typ: 'vymera.pridaj', vymera: { kod: 'd', nazov: 'D', mj: 'm2', hodnota: '1', vyraz: null } },
  { typ: 'vymera.uprav', kod: 'a', zmeny: { hodnota: '2' } },
  { typ: 'vymera.odstran', kod: 'd' },
  { typ: 'modul.uprav', modul: 'm2', zmeny: { zapnuty: false } },
  { typ: 'rozpocet.uprav', zmeny: { sadzbaDph: '0.2' } },
  { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mj: 'm2' } },
]

describe('dotknuté entity', () => {
  it('kľúče všetkých typov operácií, bez opakovania, v poradí prvého výskytu', () => {
    expect(dotknuteEntity(VSETKY)).toEqual([
      'polozka:p1',
      'polozka:n1',
      'polozka:p2',
      'polozka:p3',
      'sekcia:s9',
      'sekcia:s2',
      'sekcia:s3',
      'vymera:d',
      'vymera:a',
      'modul:m2',
      'rozpocet',
    ])
    expect(aplikujDavku(malyRozpocet(), VSETKY).ok).toBe(true)
    expect(dotknuteEntity([])).toEqual([])
  })

  it('tvorba a rozklad kľúčov', () => {
    expect([klucPolozky('a'), klucSekcie('b'), klucVymery('c'), klucModulu('d'), KLUC_ROZPOCTU]).toEqual([
      'polozka:a',
      'sekcia:b',
      'vymera:c',
      'modul:d',
      'rozpocet',
    ])
    expect(rozlozKluc('polozka:stavba-praca-r25')).toEqual({ typ: 'polozka', id: 'stavba-praca-r25' })
    expect(rozlozKluc('rozpocet')).toEqual({ typ: 'rozpocet', id: '' })
    expect(klucOperacie(VSETKY[1] as Operacia)).toBe('polozka:n1')
  })
})

describe('zlučovanie operácií', () => {
  it('po sebe idúce úpravy tej istej entity sa zlúčia, neskoršia hodnota vyhráva', () => {
    const posuvnik: Operacia[] = ['0.21', '0.22', '0.235'].map((prirazka) => ({ typ: 'modul.uprav', modul: 'm1', zmeny: { prirazka } }))
    expect(zlucOperacie(posuvnik)).toEqual([{ typ: 'modul.uprav', modul: 'm1', zmeny: { prirazka: '0.235' } }])
    expect(
      zlucOperacie([
        { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: '1', mj: 'ks' } },
        { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: '2' } },
      ]),
    ).toEqual([{ typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: '2', mj: 'ks' } }])
  })

  it('rôzne entity, iné typy a nesusediace úpravy sa nezlúčia; výsledok má rovnaký účinok', () => {
    const zlucene = zlucOperacie(VSETKY)
    expect(zlucene).toEqual(VSETKY)
    const ops: Operacia[] = [
      { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: '1' } },
      { typ: 'polozka.uprav', modul: 'm1', id: 'p2', zmeny: { mnozstvo: '1' } },
      { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: '3' } },
      { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { nakupMj: '4' } },
      { typ: 'polozka.odstran', modul: 'm1', id: 'p2' },
      { typ: 'polozka.odstran', modul: 'm1', id: 'p3' },
    ]
    const z = zlucOperacie(ops)
    expect(z).toHaveLength(5)
    const r = malyRozpocet()
    const a = aplikujDavku(r, ops)
    const b = aplikujDavku(r, z)
    expect(a.ok && b.ok && a.rozpocet).toEqual(b.ok && b.rozpocet)
  })
})
