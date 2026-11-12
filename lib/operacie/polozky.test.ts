/**
 * Úpravy položky z detailu riadku: údaje (R54), väzba na výmeru (R53), odstránenie a presun (R58) – vstup → operácie
 * a ich aplikovanie vrátane Späť (inverzné operácie vrátia rozpočet presne do pôvodného stavu).
 */
import { describe, expect, it } from 'vitest'

import type { Modul, Polozka, Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { malyRozpocet, zmraz } from '@/lib/testy/operacie'
import { novaPolozka, novyModul, novyRozpocet } from '@/lib/testy/tvorba'

import { aplikujDavku } from './aplikuj'
import { nastavVazbuPolozky, odstranPolozku, presunPolozku, upravUdajPolozky } from './polozky'
import { rozdielDavky } from './rozdiel'
import type { Operacia } from './typy'

const R = malyRozpocet()

function po(r: Rozpocet, ops: Operacia[]): { r: Rozpocet; spat: Operacia[] } {
  const v = aplikujDavku(r, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return { r: v.rozpocet, spat: v.inverzne }
}

/** Dávka a jej Späť: po Späť je rozpočet zhodný s pôvodným (aj poradie položiek v poli). */
function aSpat(r: Rozpocet, ops: Operacia[]): Rozpocet {
  const x = po(r, ops)
  expect(po(x.r, x.spat).r).toEqual(r)
  return x.r
}

const modul = (r: Rozpocet, kod = 'm1') => r.moduly.find((m) => m.kod === kod) as Modul
const polozka = (r: Rozpocet, id: string, kod = 'm1') => modul(r, kod).polozky.find((p) => p.id === id) as Polozka
const uprav = (id: string, zmeny: object, kod = 'm1'): Operacia[] => [{ typ: 'polozka.uprav', modul: kod, id, zmeny } as Operacia]

describe('upravUdajPolozky (R54)', () => {
  const S_UDAJMI = zmraz(
    novyRozpocet({
      moduly: [
        novyModul({
          kod: 'podlaha',
          polozky: [novaPolozka({ id: 'p1', udaje: { cislo: '3', blok: 'Kúpeľňa', nakupVyraz: '=1+1', vyrobca: 'EGGER', miestnost: '1.02' } })],
        }),
      ],
    }),
  )

  it('nový údaj: celý objekt udaje, interné kľúče ostanú; text sa oreže na okrajoch', () => {
    const ops = upravUdajPolozky(S_UDAJMI, 'podlaha', 'p1', 'rozmer', '  600×1200 ')
    expect(ops).toEqual(
      uprav('p1', { udaje: { cislo: '3', blok: 'Kúpeľňa', nakupVyraz: '=1+1', vyrobca: 'EGGER', miestnost: '1.02', rozmer: '600×1200' } }, 'podlaha'),
    )
    expect(polozka(aSpat(S_UDAJMI, ops), 'p1', 'podlaha').udaje.rozmer).toBe('600×1200')
  })

  it('zmena hodnoty a prázdna hodnota kľúč odstráni', () => {
    const zmena = upravUdajPolozky(S_UDAJMI, 'podlaha', 'p1', 'vyrobca', 'Hansgrohe')
    expect(polozka(aSpat(S_UDAJMI, zmena), 'p1', 'podlaha').udaje).toEqual({ cislo: '3', blok: 'Kúpeľňa', nakupVyraz: '=1+1', vyrobca: 'Hansgrohe', miestnost: '1.02' })
    const prazdne = upravUdajPolozky(S_UDAJMI, 'podlaha', 'p1', 'miestnost', '   ')
    expect(polozka(aSpat(S_UDAJMI, prazdne), 'p1', 'podlaha').udaje).toEqual({ cislo: '3', blok: 'Kúpeľňa', nakupVyraz: '=1+1', vyrobca: 'EGGER' })
  })

  it('viacriadkový popis ostane viacriadkový (CRLF → LF), dlhý text sa oreže na 4 000 znakov', () => {
    const ops = upravUdajPolozky(S_UDAJMI, 'podlaha', 'p1', 'popis', 'rám biely\r\nsklo trojité\n')
    expect(polozka(po(S_UDAJMI, ops).r, 'p1', 'podlaha').udaje.popis).toBe('rám biely\nsklo trojité')
    const dlhy = upravUdajPolozky(S_UDAJMI, 'podlaha', 'p1', 'popis', 'x'.repeat(5000))
    expect(polozka(po(S_UDAJMI, dlhy).r, 'p1', 'podlaha').udaje.popis).toHaveLength(4000)
  })

  it('bez zmeny, neznáma položka, prázdny alebo príliš dlhý kľúč → []', () => {
    expect(upravUdajPolozky(S_UDAJMI, 'podlaha', 'p1', 'vyrobca', ' EGGER ')).toEqual([])
    expect(upravUdajPolozky(S_UDAJMI, 'podlaha', 'p1', 'typ', '')).toEqual([])
    expect(upravUdajPolozky(S_UDAJMI, 'podlaha', 'neexistuje', 'typ', 'A')).toEqual([])
    expect(upravUdajPolozky(S_UDAJMI, 'neexistuje', 'p1', 'typ', 'A')).toEqual([])
    expect(upravUdajPolozky(S_UDAJMI, 'podlaha', 'p1', '', 'A')).toEqual([])
    expect(upravUdajPolozky(S_UDAJMI, 'podlaha', 'p1', 'k'.repeat(61), 'A')).toEqual([])
  })
})

describe('nastavVazbuPolozky (R53)', () => {
  it('naviazanie: množstvo = hodnota výmery, MJ položky sa nemení; Späť vráti vlastné množstvo', () => {
    const ops = nastavVazbuPolozky(R, 'm1', 'p1', 'a')
    expect(ops).toEqual(uprav('p1', { vazba: 'a' }))
    const x = aSpat(R, ops)
    expect(polozka(x, 'p1')).toMatchObject({ vazba: 'a', vazbaPrerusena: false, mj: 'ks', mnozstvo: '2' })
    expect(vypocitajZakazku(x).moduly.m1?.polozky.p1).toMatchObject({ mnozstvo: '10', naviazana: true })
  })

  it('položka bez MJ dostane MJ výmery v tej istej operácii (výmera bez MJ → m2)', () => {
    const bezMj = zmraz(po(R, uprav('p1', { mj: '  ' })).r)
    expect(nastavVazbuPolozky(bezMj, 'm1', 'p1', 'c')).toEqual(uprav('p1', { vazba: 'c', mj: 'm2' }))
    const bm = zmraz(po(bezMj, [{ typ: 'vymera.uprav', kod: 'b', zmeny: { mj: 'bm' } }]).r)
    expect(nastavVazbuPolozky(bm, 'm1', 'p1', 'b')).toEqual(uprav('p1', { vazba: 'b', mj: 'bm' }))
    const bezMjVymery = zmraz(po(bezMj, [{ typ: 'vymera.uprav', kod: 'b', zmeny: { mj: '' } }]).r)
    expect(nastavVazbuPolozky(bezMjVymery, 'm1', 'p1', 'b')).toEqual(uprav('p1', { vazba: 'b', mj: 'm2' }))
  })

  it('prerušená väzba alebo iná výmera: nová väzba platí (vazbaPrerusena false)', () => {
    const prerusena = zmraz(po(R, uprav('q1', { vazbaPrerusena: true, mnozstvo: '7' })).r)
    expect(nastavVazbuPolozky(prerusena, 'm1', 'q1', 'a')).toEqual(uprav('q1', { vazbaPrerusena: false }))
    expect(nastavVazbuPolozky(prerusena, 'm1', 'q1', 'c')).toEqual(uprav('q1', { vazba: 'c', vazbaPrerusena: false }))
    expect(nastavVazbuPolozky(R, 'm1', 'q1', 'c')).toEqual(uprav('q1', { vazba: 'c' }))
    expect(nastavVazbuPolozky(R, 'm1', 'q1', 'a')).toEqual([])
  })

  it('„Bez väzby“ pri aktívnej väzbe zapíše práve vypočítané množstvo (aj z odvodenej výmery)', () => {
    const naC = zmraz(po(R, nastavVazbuPolozky(R, 'm1', 'q1', 'c')).r)
    const ops = nastavVazbuPolozky(naC, 'm1', 'q1', null)
    expect(ops).toEqual(uprav('q1', { vazba: null, mnozstvo: '15' }))
    const x = aSpat(naC, ops)
    expect(vypocitajZakazku(x).moduly.m1?.polozky.q1).toMatchObject({ mnozstvo: '15', naviazana: false })
  })

  it('„Bez väzby“ zaokrúhli množstvo na 3 desatinné miesta; mimo rozsahu alebo bez hodnoty výmery → bez množstva', () => {
    const vyraz = (v: string) => zmraz(po(R, [{ typ: 'vymera.uprav', kod: 'c', zmeny: { vyraz: v } }, ...nastavVazbuPolozky(R, 'm1', 'q1', 'c')]).r)
    expect(nastavVazbuPolozky(vyraz('a / 3'), 'm1', 'q1', null)).toEqual(uprav('q1', { vazba: null, mnozstvo: '3.333' }))
    expect(nastavVazbuPolozky(vyraz('b - a'), 'm1', 'q1', null)).toEqual(uprav('q1', { vazba: null, mnozstvo: null }))
    const bezHodnoty = zmraz(po(R, [{ typ: 'vymera.uprav', kod: 'a', zmeny: { hodnota: null } }]).r)
    expect(nastavVazbuPolozky(bezHodnoty, 'm1', 'q1', null)).toEqual(uprav('q1', { vazba: null, mnozstvo: null }))
  })

  it('„Bez väzby“ pri prerušenej väzbe nechá vlastné množstvo; bez väzby → []', () => {
    const prerusena = zmraz(po(R, uprav('q1', { vazbaPrerusena: true, mnozstvo: '7' })).r)
    expect(nastavVazbuPolozky(prerusena, 'm1', 'q1', null)).toEqual(uprav('q1', { vazba: null, vazbaPrerusena: false }))
    expect(nastavVazbuPolozky(R, 'm1', 'p1', null)).toEqual([])
  })

  it('neexistujúca výmera, položka alebo modul → []', () => {
    expect(nastavVazbuPolozky(R, 'm1', 'p1', 'neexistuje')).toEqual([])
    expect(nastavVazbuPolozky(R, 'm1', 'neexistuje', 'a')).toEqual([])
    expect(nastavVazbuPolozky(R, 'neexistuje', 'p1', 'a')).toEqual([])
  })
})

describe('odstranPolozku a presunPolozku (R58)', () => {
  it('odstránenie: jedna operácia, Späť vráti položku na pôvodné miesto', () => {
    const ops = odstranPolozku(R, 'm1', 'p2')
    expect(ops).toEqual([{ typ: 'polozka.odstran', modul: 'm1', id: 'p2' }])
    const x = aSpat(R, ops)
    expect(modul(x).polozky.map((p) => p.id)).toEqual(['p1', 'p3', 'q1'])
    expect(odstranPolozku(R, 'm1', 'neexistuje')).toEqual([])
    expect(odstranPolozku(R, 'm2', 'p1')).toEqual([])
  })

  it('presun na koniec inej sekcie (aj prázdnej); Späť vráti sekciu aj poradie', () => {
    const ops = presunPolozku(R, 'm1', 'p1', 's2')
    expect(ops).toEqual([{ typ: 'polozka.presun', modul: 'm1', id: 'p1', sekciaId: 's2' }])
    const x = aSpat(R, ops)
    expect(polozka(x, 'p1').sekciaId).toBe('s2')
    expect(vypocitajZakazku(x).moduly.m1?.sekcie.map((s) => s.polozky)).toEqual([['p2', 'p3'], ['q1', 'p1'], []])
    const doPrazdnej = aSpat(R, presunPolozku(R, 'm1', 'p3', 's3'))
    expect(vypocitajZakazku(doPrazdnej).moduly.m1?.sekcie.map((s) => s.polozky)).toEqual([['p1', 'p2'], ['q1'], ['p3']])
  })

  it('tá istá sekcia, sekcia iného modulu, neznáma položka → []', () => {
    expect(presunPolozku(R, 'm1', 'p1', 's1')).toEqual([])
    expect(presunPolozku(R, 'm1', 'p1', 't1')).toEqual([])
    expect(presunPolozku(R, 'm1', 'neexistuje', 's2')).toEqual([])
  })

  it('návrh AI na odstránenú položku: rozdiel návrhu je chyba, nie výnimka; po Späť platí znova, po presune ostáva', () => {
    const navrh: Operacia[] = [{ typ: 'polozka.uprav', modul: 'm1', id: 'p2', zmeny: { nakupMj: '12' } }]
    const bez = po(R, odstranPolozku(R, 'm1', 'p2'))
    const v = rozdielDavky(bez.r, navrh)
    expect(v.ok).toBe(false)
    expect(v.ok ? null : v.chyba.kod).toBe('neexistuje')
    expect(rozdielDavky(po(bez.r, bez.spat).r, navrh).ok).toBe(true)
    expect(rozdielDavky(po(R, presunPolozku(R, 'm1', 'p2', 's3')).r, navrh).ok).toBe(true)
  })
})
