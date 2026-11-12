import { describe, expect, it } from 'vitest'

import type { Modul, Polozka, Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { malyRozpocet, zmraz } from '@/lib/testy/operacie'
import { novaPolozka as polozkaTestu, novyModul, novyRozpocet } from '@/lib/testy/tvorba'

import { aplikujDavku, aplikujOperaciu, rovnake } from './aplikuj'
import { rozpocetSchema } from './schemy'
import { novaPolozka } from './bunka'
import type { NovaPolozka, Operacia, VysledokAplikovania } from './typy'

const R = malyRozpocet()

function ok(v: VysledokAplikovania) {
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v
}

function chyba(v: VysledokAplikovania) {
  if (v.ok) throw new Error('očakávaná chyba')
  return v.chyba
}

/** aplikuje dávku, overí inverziu (hlboká zhoda) a vráti nový stav */
function overInverziu(r: Rozpocet, ops: Operacia[]): Rozpocet {
  const v = ok(aplikujDavku(r, ops))
  expect(ok(aplikujDavku(v.rozpocet, v.inverzne)).rozpocet).toEqual(r)
  return v.rozpocet
}

const m1 = (r: Rozpocet) => r.moduly[0] as Modul
const polozkyM1 = (r: Rozpocet) => m1(r).polozky.map((p) => [p.id, p.sekciaId, p.poradie])
const pol = (r: Rozpocet, id: string) => r.moduly.flatMap((m) => m.polozky).find((p) => p.id === id) as Polozka
const bezUmiestnenia = (p: Polozka): NovaPolozka => {
  const x: Partial<Polozka> = { ...p }
  delete x.sekciaId
  delete x.poradie
  return x as NovaPolozka
}
const nova = (id: string, zmeny: Partial<NovaPolozka> = {}) => novaPolozka(id, { predmet: id.toUpperCase(), ...zmeny })

describe('rovnake', () => {
  it('hlboká zhoda hodnôt JSON', () => {
    expect(rovnake({ a: [1, { b: null }] }, { a: [1, { b: null }] })).toBe(true)
    expect(rovnake({ a: 1 }, { a: 1, b: 2 })).toBe(false)
    expect(rovnake({ a: 1, c: 2 }, { a: 1, b: 2 })).toBe(false)
    expect(rovnake([1], { 0: 1 })).toBe(false)
    expect(rovnake(null, {})).toBe(false)
    expect(rovnake('1', 1)).toBe(false)
  })
})

describe('polozka.uprav', () => {
  it('zmení polia, kanonické čísla, inverzia vráti pôvodné hodnoty', () => {
    const op: Operacia = { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: '12.50', predmet: 'Nový', nakupMj: '0.0' } }
    const v = ok(aplikujOperaciu(R, op))
    expect(pol(v.rozpocet, 'p1')).toMatchObject({ mnozstvo: '12.5', predmet: 'Nový', nakupMj: '0' })
    expect(v.inverzne).toEqual([{ typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: '2', predmet: 'P1', nakupMj: '10' } }])
    overInverziu(R, [op])
  })

  it('zdieľa nezmenené časti a nemení vstup (zmrazený)', () => {
    const v = ok(aplikujOperaciu(R, { typ: 'polozka.uprav', modul: 'm1', id: 'p2', zmeny: { nakupMj: '3' } }))
    expect(v.rozpocet).not.toBe(R)
    expect(v.rozpocet.vymery).toBe(R.vymery)
    expect(v.rozpocet.moduly[1]).toBe(R.moduly[1])
    expect(m1(v.rozpocet).sekcie).toBe(m1(R).sekcie)
    expect(m1(v.rozpocet).polozky[0]).toBe(m1(R).polozky[0])
    expect(m1(v.rozpocet).polozky[1]).not.toBe(m1(R).polozky[1])
    expect(pol(R, 'p2').nakupMj).toBeNull()
  })

  it('bez zmeny vráti ten istý objekt; pole s undefined sa ignoruje', () => {
    const v = ok(aplikujOperaciu(R, { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: '2.000', predmet: 'P1' } }))
    expect(v.rozpocet).toBe(R)
    const u = ok(aplikujOperaciu(R, { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: undefined } }))
    expect(u).toEqual({ ok: true, rozpocet: R, inverzne: [] })
  })

  it('údaje sa nahradia celé; väzba na existujúcu výmeru', () => {
    const r = overInverziu(R, [{ typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { udaje: { miestnost: '1.01' }, vazba: 'c' } }])
    expect(pol(r, 'p1')).toMatchObject({ udaje: { miestnost: '1.01' }, vazba: 'c' })
  })

  it('chyby: neexistujúci modul, položka, výmera väzby', () => {
    expect(chyba(aplikujOperaciu(R, { typ: 'polozka.uprav', modul: 'mx', id: 'p1', zmeny: { mj: 'ks' } }))).toEqual({
      index: 0,
      typ: 'polozka.uprav',
      kod: 'neexistuje',
      dovod: 'Modul „mx“ neexistuje.',
      sprava: 'Operácia 1 z 1 (polozka.uprav): Modul „mx“ neexistuje.',
    })
    expect(chyba(aplikujOperaciu(R, { typ: 'polozka.uprav', modul: 'm1', id: 'x1', zmeny: { mj: 'ks' } })).dovod).toBe(
      'Položka „x1“ v module „m1“ neexistuje.',
    )
    expect(chyba(aplikujOperaciu(R, { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { vazba: 'steny' } })).dovod).toBe(
      'Výmera „steny“, na ktorú sa má množstvo naviazať, neexistuje.',
    )
  })
})

describe('polozka.pridaj', () => {
  it('na koniec sekcie: poradie posledná + 1, v poli za poslednú položku sekcie', () => {
    const r = overInverziu(R, [{ typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's1', polozka: nova('n1', { mnozstvo: '1.50' }) }])
    expect(polozkyM1(r)).toEqual([
      ['p1', 's1', 1],
      ['p2', 's1', 2],
      ['p3', 's1', 3],
      ['n1', 's1', 4],
      ['q1', 's2', 4],
    ])
    expect(pol(r, 'n1')).toEqual({ ...nova('n1', { mnozstvo: '1.5' }), sekciaId: 's1', poradie: 4 })
  })

  it('na začiatok (za = null), do stredu (za = id) a do prázdnej sekcie', () => {
    const zaciatok = overInverziu(R, [{ typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's1', za: null, polozka: nova('n1') }])
    expect(polozkyM1(zaciatok)[0]).toEqual(['n1', 's1', 0])
    const stred = overInverziu(R, [{ typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's1', za: 'p1', polozka: nova('n1') }])
    expect(polozkyM1(stred).slice(0, 3)).toEqual([
      ['p1', 's1', 1],
      ['n1', 's1', 1.5],
      ['p2', 's1', 2],
    ])
    const prazdna = overInverziu(R, [{ typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's3', polozka: nova('n1') }])
    expect(polozkyM1(prazdna).at(-1)).toEqual(['n1', 's3', 1])
    // prázdna sekcia pred inými: vloží sa na začiatok poľa
    const r2 = ok(aplikujOperaciu(R, { typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 's0', nazov: 'Nultá' }, za: null })).rozpocet
    const r3 = overInverziu(r2, [{ typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's0', polozka: nova('n0') }])
    expect(polozkyM1(r3)[0]).toEqual(['n0', 's0', 1])
    // stabilné triedenie enginu zobrazí položku na správnom mieste
    expect(vypocitajZakazku(stred).moduly.m1?.poradiePoloziek).toEqual(['p1', 'n1', 'p2', 'p3', 'q1'])
  })

  it('explicitné poradie (inverzné operácie) musí ležať medzi susedmi', () => {
    const r = overInverziu(R, [{ typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's1', za: 'p1', poradie: 1, polozka: nova('n1') }])
    expect(polozkyM1(r)[1]).toEqual(['n1', 's1', 1])
    expect(chyba(aplikujOperaciu(R, { typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's1', za: 'p1', poradie: 7, polozka: nova('n1') }))).toMatchObject({
      kod: 'umiestnenie',
      dovod: 'Poradie 7 nezodpovedá umiestneniu v sekcii „Prvá“.',
    })
    expect(chyba(aplikujOperaciu(R, { typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's1', za: null, poradie: 2, polozka: nova('n1') })).kod).toBe(
      'umiestnenie',
    )
  })

  it('chyby: duplicitné id (aj v inom module), neexistujúca sekcia, „za“ mimo sekcie, väzba', () => {
    expect(chyba(aplikujOperaciu(R, { typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's1', polozka: nova('x1') }))).toMatchObject({
      kod: 'duplicita',
      dovod: 'Položka s id „x1“ už v zákazke existuje.',
    })
    expect(chyba(aplikujOperaciu(R, { typ: 'polozka.pridaj', modul: 'm1', sekciaId: 't1', polozka: nova('n1') })).dovod).toBe(
      'Sekcia „t1“ v module „m1“ neexistuje.',
    )
    expect(chyba(aplikujOperaciu(R, { typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's2', za: 'p1', polozka: nova('n1') })).dovod).toBe(
      'Položka „p1“, za ktorú sa má vkladať, v sekcii „Druhá“ nie je.',
    )
    expect(chyba(aplikujOperaciu(R, { typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's1', polozka: nova('n1', { vazba: 'zz' }) })).kod).toBe(
      'neexistuje',
    )
  })
})

describe('odkaz na cenník (katalogPolozkaId)', () => {
  const K = '0b0e8a52-2f3c-4c55-9d6a-1d2e3f405162'

  it('polozka.pridaj ho prenesie do stavu; Späť (odstránenie a znovu pridanie) ho zachová', () => {
    const r = overInverziu(R, [{ typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's1', polozka: nova('n1', { katalogPolozkaId: K }) }])
    expect(pol(r, 'n1').katalogPolozkaId).toBe(K)
    const bez = ok(aplikujOperaciu(r, { typ: 'polozka.odstran', modul: 'm1', id: 'n1' }))
    expect(bez.inverzne[0]).toMatchObject({ typ: 'polozka.pridaj', polozka: { id: 'n1', katalogPolozkaId: K } })
    expect(pol(ok(aplikujDavku(bez.rozpocet, bez.inverzne)).rozpocet, 'n1').katalogPolozkaId).toBe(K)
  })

  it('polozka.uprav ho nastaví aj zruší (Uložiť do cenníka, odpojenie); inverzia vráti pôvodný', () => {
    const op: Operacia = { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { katalogPolozkaId: K } }
    const v = ok(aplikujOperaciu(R, op))
    expect(pol(v.rozpocet, 'p1').katalogPolozkaId).toBe(K)
    expect(v.inverzne).toEqual([{ typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { katalogPolozkaId: null } }])
    overInverziu(R, [op, { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { katalogPolozkaId: null } }])
  })

  it('iba UUID malými písmenami alebo null', () => {
    for (const zly of ['abc', K.toUpperCase(), '']) {
      const c = chyba(aplikujOperaciu(R, { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { katalogPolozkaId: zly } }))
      expect(c.kod).toBe('neplatna')
      expect(c.dovod).toContain('Odkaz na cenník musí byť id položky cenníka')
    }
  })

  it('spätná zlučiteľnosť: nová položka bez poľa (návrh spred cenníka) prejde s null; úprava bez poľa odkaz nezmení', () => {
    const bezOdkazu = { ...nova('n2') } as Partial<NovaPolozka>
    delete bezOdkazu.katalogPolozkaId
    const stara = { typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's1', polozka: bezOdkazu } as unknown as Operacia
    const r = overInverziu(R, [stara])
    expect(pol(r, 'n2').katalogPolozkaId).toBeNull()
    expect(Object.keys(pol(r, 'n2'))).toContain('katalogPolozkaId')
    // celý rozpočet bez poľa (uložený stav spred cenníka) prejde schémou s null
    const bezPola = JSON.parse(JSON.stringify(R, (k, v) => (k === 'katalogPolozkaId' ? undefined : v))) as Rozpocet
    expect(rozpocetSchema.parse(bezPola).moduly[0]?.polozky[0]?.katalogPolozkaId).toBeNull()
    // úprava iného poľa prepojenej položky odkaz nevynuluje
    const prepojena = ok(aplikujOperaciu(R, { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { katalogPolozkaId: K } })).rozpocet
    const upravena = ok(aplikujOperaciu(prepojena, { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: '3' } })).rozpocet
    expect(pol(upravena, 'p1')).toMatchObject({ mnozstvo: '3', katalogPolozkaId: K })
  })
})

describe('polozka.odstran', () => {
  it('inverzia vráti položku s pôvodným poradím na pôvodné miesto (stred, začiatok, jediná v sekcii)', () => {
    for (const id of ['p2', 'p1', 'p3', 'q1', 'x1']) {
      const modul = id === 'x1' ? 'm2' : 'm1'
      const v = ok(aplikujOperaciu(R, { typ: 'polozka.odstran', modul, id }))
      expect(v.rozpocet.moduly.flatMap((m) => m.polozky).map((p) => p.id)).not.toContain(id)
      expect(ok(aplikujDavku(v.rozpocet, v.inverzne)).rozpocet).toEqual(R)
    }
    expect(ok(aplikujOperaciu(R, { typ: 'polozka.odstran', modul: 'm1', id: 'p1' })).inverzne).toEqual([
      { typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's1', za: null, poradie: 1, polozka: bezUmiestnenia(pol(R, 'p1')) },
    ])
  })

  it('neexistujúca položka', () => {
    expect(chyba(aplikujOperaciu(R, { typ: 'polozka.odstran', modul: 'm2', id: 'p1' })).kod).toBe('neexistuje')
  })
})

describe('polozka.presun', () => {
  it('v rámci sekcie, do inej sekcie, do prázdnej sekcie; inverzia presná', () => {
    const v1 = overInverziu(R, [{ typ: 'polozka.presun', modul: 'm1', id: 'p1', sekciaId: 's1', za: 'p3' }])
    expect(polozkyM1(v1).slice(0, 3)).toEqual([
      ['p2', 's1', 2],
      ['p3', 's1', 3],
      ['p1', 's1', 4],
    ])
    const v2 = overInverziu(R, [{ typ: 'polozka.presun', modul: 'm1', id: 'p3', sekciaId: 's2', za: null }])
    expect(polozkyM1(v2).slice(2)).toEqual([
      ['p3', 's2', 3],
      ['q1', 's2', 4],
    ])
    const v3 = overInverziu(R, [{ typ: 'polozka.presun', modul: 'm1', id: 'p2', sekciaId: 's3' }])
    expect(polozkyM1(v3).at(-1)).toEqual(['p2', 's3', 1])
  })

  it('na to isté miesto = bez zmeny; za seba samu a neexistujúca sekcia = chyba', () => {
    const v = ok(aplikujOperaciu(R, { typ: 'polozka.presun', modul: 'm1', id: 'p2', sekciaId: 's1', za: 'p1', poradie: 2 }))
    expect(v.rozpocet).toBe(R)
    expect(v.inverzne).toEqual([{ typ: 'polozka.presun', modul: 'm1', id: 'p2', sekciaId: 's1', za: 'p1', poradie: 2 }])
    expect(chyba(aplikujOperaciu(R, { typ: 'polozka.presun', modul: 'm1', id: 'p2', sekciaId: 's1', za: 'p2' })).dovod).toBe(
      'Položku nemožno vložiť za seba samu.',
    )
    expect(chyba(aplikujOperaciu(R, { typ: 'polozka.presun', modul: 'm1', id: 'p2', sekciaId: 'sx' })).kod).toBe('neexistuje')
    expect(chyba(aplikujOperaciu(R, { typ: 'polozka.presun', modul: 'm1', id: 'p2', sekciaId: 's2', za: 'p1' })).kod).toBe('umiestnenie')
  })
})

describe('sekcie', () => {
  it('pridanie na koniec, za sekciu, na začiatok; inverzia', () => {
    const r = overInverziu(R, [
      { typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 's9', nazov: 'Deviata' } },
      { typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 's15', nazov: 'Medzi' }, za: 's1' },
      { typ: 'sekcia.pridaj', modul: 'm2', sekcia: { id: 't0', nazov: 'Nultá' }, za: null },
    ])
    expect(m1(r).sekcie.map((s) => [s.id, s.poradie])).toEqual([
      ['s1', 1],
      ['s15', 1.5],
      ['s2', 2],
      ['s3', 3],
      ['s9', 4],
    ])
    expect(r.moduly[1]?.sekcie.map((s) => [s.id, s.poradie])).toEqual([
      ['t0', 0],
      ['t1', 1],
    ])
    // do modulu bez sekcií
    const prazdny = zmraz(novyRozpocet({ moduly: [novyModul({ sekcie: [] })] }))
    const p = overInverziu(prazdny, [{ typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 'a', nazov: 'A' } }])
    expect(p.moduly[0]?.sekcie).toEqual([{ id: 'a', nazov: 'A', poradie: 1 }])
  })

  it('premenovanie, bez zmeny, odstránenie prázdnej; chyby', () => {
    const r = overInverziu(R, [{ typ: 'sekcia.uprav', modul: 'm1', id: 's2', zmeny: { nazov: 'Iná' } }])
    expect(m1(r).sekcie[1]?.nazov).toBe('Iná')
    expect(ok(aplikujOperaciu(R, { typ: 'sekcia.uprav', modul: 'm1', id: 's2', zmeny: { nazov: 'Druhá' } })).rozpocet).toBe(R)
    const bez = overInverziu(R, [{ typ: 'sekcia.odstran', modul: 'm1', id: 's3' }])
    expect(m1(bez).sekcie.map((s) => s.id)).toEqual(['s1', 's2'])
    expect(chyba(aplikujOperaciu(R, { typ: 'sekcia.odstran', modul: 'm1', id: 's1' }))).toMatchObject({
      kod: 'pouzivana',
      dovod: 'Sekcia „Prvá“ nie je prázdna (3 položky) – najprv presuňte alebo odstráňte jej položky.',
    })
    expect(chyba(aplikujOperaciu(R, { typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 't1', nazov: 'X' } })).kod).toBe('duplicita')
    expect(chyba(aplikujOperaciu(R, { typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 'n', nazov: 'X' }, za: 't1' })).dovod).toBe(
      'Sekcia „t1“, za ktorú sa má vkladať, v module „Modul 1“ nie je.',
    )
    expect(chyba(aplikujOperaciu(R, { typ: 'sekcia.uprav', modul: 'm1', id: 't1', zmeny: { nazov: 'X' } })).kod).toBe('neexistuje')
  })

  it('celú sekciu s položkami odstráni dávka (položky, potom sekcia) a jedno Späť ju vráti', () => {
    const ops: Operacia[] = [
      { typ: 'polozka.odstran', modul: 'm1', id: 'q1' },
      { typ: 'sekcia.odstran', modul: 'm1', id: 's2' },
    ]
    const r = overInverziu(R, ops)
    expect(m1(r).sekcie.map((s) => s.id)).toEqual(['s1', 's3'])
  })
})

describe('výmery', () => {
  it('pridanie zadanej a odvodenej, na začiatok aj za výmeru; inverzia', () => {
    const r = overInverziu(R, [
      { typ: 'vymera.pridaj', vymera: { kod: 'd', nazov: 'D', mj: 'm2', hodnota: '2.50', vyraz: null } },
      { typ: 'vymera.pridaj', vymera: { kod: 'e', nazov: 'E', mj: 'm2', hodnota: null, vyraz: '(a + d) × 2' }, za: 'a' },
      { typ: 'vymera.pridaj', vymera: { kod: 'z', nazov: 'Z', mj: 'm2', hodnota: '1', vyraz: null }, za: null },
    ])
    expect(r.vymery.map((v) => [v.kod, v.poradie, v.hodnota])).toEqual([
      ['z', 0, '1'],
      ['a', 1, '10'],
      ['e', 1.5, null],
      ['b', 2, '5'],
      ['c', 3, null],
      ['d', 4, '2.5'],
    ])
    expect(vypocitajZakazku(r).vymery.hodnoty.e).toBe('25')
    // prvá výmera zákazky
    const bez = overInverziu(zmraz(novyRozpocet()), [{ typ: 'vymera.pridaj', vymera: { kod: 'a', nazov: 'A', mj: 'm2', hodnota: '1', vyraz: null } }])
    expect(bez.vymery).toEqual([{ kod: 'a', nazov: 'A', mj: 'm2', poradie: 1, hodnota: '1', vyraz: null }])
  })

  it('chybný výraz, neznáma výmera, cyklus a duplicitný kód sa odmietnu', () => {
    const pridaj = (kod: string, vyraz: string) => aplikujOperaciu(R, { typ: 'vymera.pridaj', vymera: { kod, nazov: kod.toUpperCase(), mj: 'm2', hodnota: null, vyraz } })
    expect(chyba(pridaj('d', 'a +'))).toMatchObject({ kod: 'vyraz', dovod: 'Výraz výmery „D“ je chybný: Za „+“ chýba číslo alebo výmera.' })
    expect(chyba(pridaj('d', ' '))).toMatchObject({ kod: 'vyraz', dovod: 'Výraz výmery „D“ je chybný: Výraz je prázdny.' })
    expect(chyba(pridaj('d', 'a + steny')).dovod).toBe('Výraz výmery „D“ je chybný: Neznáma výmera „steny“.')
    expect(chyba(pridaj('d', 'd + 1')).dovod).toBe('Výraz výmery „D“ je chybný: Cyklická závislosť: D → D.')
    expect(chyba(pridaj('a', 'b')).kod).toBe('duplicita')
    // cyklus cez úpravu existujúcej výmery
    expect(chyba(aplikujOperaciu(R, { typ: 'vymera.uprav', kod: 'a', zmeny: { vyraz: 'c - b' } })).dovod).toBe(
      'Výraz výmery „Výmera A“ je chybný: Cyklická závislosť: Výmera A → Výmera C → Výmera A.',
    )
    // delenie nulou a výmera bez hodnoty nie sú chyby výrazu (engine ich hlási ako upozornenie)
    expect(pridaj('d', 'a / (b - 5)').ok).toBe(true)
    expect(pridaj('d', 'c').ok).toBe(true)
    expect(chyba(aplikujOperaciu(R, { typ: 'vymera.pridaj', vymera: { kod: 'd', nazov: 'D', mj: 'm2', hodnota: null, vyraz: null }, za: 'x' })).kod).toBe(
      'umiestnenie',
    )
  })

  it('úprava hodnoty, výrazu a názvu; bez zmeny; neexistujúca', () => {
    const r = overInverziu(R, [
      { typ: 'vymera.uprav', kod: 'a', zmeny: { hodnota: '80.000' } },
      { typ: 'vymera.uprav', kod: 'c', zmeny: { vyraz: 'a - b', nazov: 'Rozdiel' } },
      { typ: 'vymera.uprav', kod: 'b', zmeny: { vyraz: '2', hodnota: null } },
    ])
    expect(r.vymery.map((v) => [v.kod, v.hodnota, v.vyraz])).toEqual([
      ['a', '80', null],
      ['b', null, '2'],
      ['c', null, 'a - b'],
    ])
    expect(ok(aplikujOperaciu(R, { typ: 'vymera.uprav', kod: 'a', zmeny: { hodnota: '10.0' } })).rozpocet).toBe(R)
    expect(ok(aplikujOperaciu(R, { typ: 'vymera.uprav', kod: 'a', zmeny: { hodnota: undefined } })).inverzne).toEqual([])
    expect(chyba(aplikujOperaciu(R, { typ: 'vymera.uprav', kod: 'x', zmeny: { hodnota: '1' } })).dovod).toBe('Výmera „x“ neexistuje.')
  })

  it('odstránenie: nepoužívaná sa odstráni, použitá vo väzbe (aj prerušenej) alebo vo výraze nie', () => {
    const bezC = overInverziu(R, [{ typ: 'vymera.odstran', kod: 'c' }])
    expect(bezC.vymery.map((v) => v.kod)).toEqual(['a', 'b'])
    expect(chyba(aplikujOperaciu(R, { typ: 'vymera.odstran', kod: 'a' }))).toMatchObject({
      kod: 'pouzivana',
      dovod: 'Výmeru „Výmera A“ používa 1 položka (napr. „Q1“) – najprv zrušte väzby.',
    })
    expect(chyba(aplikujOperaciu(R, { typ: 'vymera.odstran', kod: 'b' })).dovod).toBe('Výmeru „Výmera B“ používa výraz výmery „Výmera C“.')
    const prerusena = ok(aplikujOperaciu(R, { typ: 'polozka.uprav', modul: 'm1', id: 'q1', zmeny: { vazbaPrerusena: true } })).rozpocet
    expect(chyba(aplikujOperaciu(prerusena, { typ: 'vymera.odstran', kod: 'a' })).kod).toBe('pouzivana')
    // najprv väzba, potom výmera – v jednej dávke
    overInverziu(R, [
      { typ: 'polozka.uprav', modul: 'm1', id: 'q1', zmeny: { vazba: null } },
      { typ: 'vymera.odstran', kod: 'c' },
      { typ: 'vymera.odstran', kod: 'a' },
    ])
  })
})

describe('modul.uprav a rozpocet.uprav', () => {
  it('prirážka, zapnutie, poznámky, termín, platby (kanonické podiely); inverzia', () => {
    const r = overInverziu(R, [
      {
        typ: 'modul.uprav',
        modul: 'm1',
        zmeny: {
          prirazka: '0.2143586807',
          zapnuty: false,
          poznamky: ['Prvá poznámka.'],
          termin: { rezim: 'datumy', od: '2027-03-01', do: '2027-04-30', text: '' },
          platby: [
            { podiel: '0.50', udalost: 'po podpise ZoD' },
            { podiel: '0.5', udalost: 'po ukončení' },
          ],
        },
      },
    ])
    expect(m1(r)).toMatchObject({ prirazka: '0.2143586807', zapnuty: false, platby: [{ podiel: '0.5' }, { podiel: '0.5' }] })
    expect(r.moduly[1]).toBe(R.moduly[1])
    expect(ok(aplikujOperaciu(R, { typ: 'modul.uprav', modul: 'm1', zmeny: { prirazka: '0.20' } })).rozpocet).toBe(R)
    expect(ok(aplikujOperaciu(R, { typ: 'modul.uprav', modul: 'm1', zmeny: { zapnuty: undefined } })).inverzne).toEqual([])
    expect(chyba(aplikujOperaciu(R, { typ: 'modul.uprav', modul: 'm9', zmeny: { zapnuty: true } })).kod).toBe('neexistuje')
  })

  it('sadzba DPH a prenesenie daňovej povinnosti', () => {
    const r = overInverziu(R, [{ typ: 'rozpocet.uprav', zmeny: { sadzbaDph: '0.200', prenesenieDanovejPovinnosti: true } }])
    expect([r.sadzbaDph, r.prenesenieDanovejPovinnosti, r.moduly]).toEqual(['0.2', true, R.moduly])
    expect(ok(aplikujOperaciu(R, { typ: 'rozpocet.uprav', zmeny: { sadzbaDph: '0.23' } })).rozpocet).toBe(R)
    expect(ok(aplikujOperaciu(R, { typ: 'rozpocet.uprav', zmeny: { sadzbaDph: undefined } }))).toEqual({ ok: true, rozpocet: R, inverzne: [] })
  })
})

describe('dávka', () => {
  it('atomická: chyba v 3. operácii → nič sa neaplikuje, hláška s poradím', () => {
    const v = aplikujDavku(R, [
      { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mj: 'm2' } },
      { typ: 'polozka.odstran', modul: 'm1', id: 'p2' },
      { typ: 'polozka.uprav', modul: 'm1', id: 'p2', zmeny: { mj: 'm2' } },
    ])
    expect(chyba(v)).toEqual({
      index: 2,
      typ: 'polozka.uprav',
      kod: 'neexistuje',
      dovod: 'Položka „p2“ v module „m1“ neexistuje.',
      sprava: 'Operácia 3 z 3 (polozka.uprav): Položka „p2“ v module „m1“ neexistuje.',
    })
  })

  it('neplatná operácia: kód „neplatna“, typ ak je známy', () => {
    expect(chyba(aplikujDavku(R, [{ typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: '-1' } }]))).toMatchObject({
      typ: 'polozka.uprav',
      kod: 'neplatna',
    })
    const neznamy = chyba(aplikujDavku(R, [{ typ: 'polozka.zmaz' } as unknown as Operacia]))
    expect([neznamy.typ, neznamy.sprava.startsWith('Operácia 1 z 1 (neznámy typ): Pole „typ“')]).toEqual([null, true])
    expect(chyba(aplikujDavku(R, [null as unknown as Operacia])).typ).toBeNull()
  })

  it('viac zmien tej istej entity: inverzia v opačnom poradí; prázdna dávka', () => {
    const ops: Operacia[] = [
      { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: '3' } },
      { typ: 'polozka.presun', modul: 'm1', id: 'p1', sekciaId: 's2' },
      { typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mnozstvo: '4' } },
      { typ: 'modul.uprav', modul: 'm1', zmeny: { prirazka: '0.3' } },
    ]
    const v = ok(aplikujDavku(R, ops))
    expect(v.inverzne.map((o) => o.typ)).toEqual(['modul.uprav', 'polozka.uprav', 'polozka.presun', 'polozka.uprav'])
    overInverziu(R, ops)
    expect(aplikujDavku(R, [])).toEqual({ ok: true, rozpocet: R, inverzne: [] })
  })

  it('výnimka mimo chýb operácií sa nezamlčí (chybné dáta v stave)', () => {
    const zle = novyRozpocet({ vymery: [{ kod: 'a', nazov: 'A', mj: 'm2', poradie: 1, hodnota: 'x', vyraz: null }] })
    expect(() =>
      aplikujOperaciu(zle, { typ: 'vymera.pridaj', vymera: { kod: 'b', nazov: 'B', mj: 'm2', hodnota: null, vyraz: 'a' } }),
    ).toThrow('Invalid argument')
  })

  it('položka s neznámou sekciou (dáta) nevadí pri vkladaní do prázdnej sekcie', () => {
    const r = zmraz(
      novyRozpocet({
        moduly: [novyModul({ polozky: [polozkaTestu({ id: 'z', sekciaId: 'nikde', poradie: 1 })] })],
      }),
    )
    const v = overInverziu(r, [{ typ: 'polozka.pridaj', modul: 'm1', sekciaId: 's1', polozka: nova('n') }])
    expect(v.moduly[0]?.polozky.map((p) => p.id)).toEqual(['n', 'z'])
  })
})
