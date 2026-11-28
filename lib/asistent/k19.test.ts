/**
 * Kolo k19 – nález B7 (docs/KOLO-K19.md §4, K19/p/NALEZY.md): číslo na tlačidle Agent nerátá položky bez ceny ani bez
 * množstva (ukazuje ich spodná lišta), návrhy bez navrhnutej ceny sú jedna tichá veta a upozornenie sa v paneli
 * neopakuje, keď tú istú položku ukazuje návrh ceny. Server (`pocetNaTlacidle`, Kontrola pred odoslaním) sa nemení.
 */
import { describe, expect, it } from 'vitest'

import { vyhodnotSuvislosti } from '@/lib/ai/suvislosti'
import { NB, vypocitajZakazku } from '@/lib/kalkulacia'
import { doplnCenu, dotknuteEntity, rozdielDavky, type Operacia } from '@/lib/operacie'
import { vzorovaZakazka } from '@/lib/testy/operacie'
import {
  KODY_LISTY,
  pocetNaTlacidle,
  pocetNaTlacidleAgenta,
  polozkyIbaSKodmi,
  suhrnBezNavrhu,
  upozorneniaBezNavrhov,
  zoznamUpozorneni,
  type NavrhVObchode,
  type RiadokNavrhuCeny,
} from './pohlad'

const S = 'stavba-praca'
const VZOR = vzorovaZakazka()
const m = VZOR.moduly.find((x) => x.kod === S)!
const v = vypocitajZakazku(VZOR).moduly[S]!

function navrh(id: string, operacie: Operacia[]): NavrhVObchode {
  const d = rozdielDavky(VZOR, operacie)
  return { id, nazov: id, entity: dotknuteEntity(operacie), operacie, rozdiel: d.ok ? d.rozdiel : null, chyba: d.ok ? null : d.chyba.dovod }
}

const bezMedzier = (x: string) => x.replace(/[  ]/g, ' ')

describe('B7 – číslo na tlačidle Agent bez „bez ceny / bez množstva“', () => {
  const u = zoznamUpozorneni(m, v)
  const suvislosti = vyhodnotSuvislosti(VZOR, S, { vysledok: v, noveId: () => 'x' })
  /** 4 položky vzoru bez ceny (Montáž rozvodov – vzduchotechnika, Osadenie interiérových dverí, Montáž kovania, Skrátenie/úprava dverí) */
  const ids = u.flatMap((x) => (x.ciel.druh === 'polozka' ? [x.ciel.id] : []))

  it('vzor 01: 4 položky iba bez ceny sú v lište – na tlačidle ostane iba súvislosť (server ráta ďalej 5)', () => {
    const ibaZListy = polozkyIbaSKodmi(v, KODY_LISTY)
    expect([...ibaZListy].sort()).toEqual(ids.slice().sort())
    expect(pocetNaTlacidle({ upozornenia: u, suvislosti, navrhy: [] })).toBe(5)
    expect(pocetNaTlacidleAgenta({ upozornenia: u, suvislosti, navrhy: [], ibaZListy })).toBe(1)
    // návrh ceny položky z lišty sa nepočíta; iný návrh (výsledok príkazu) áno
    const cena = navrh('cena', doplnCenu(VZOR, S, ids[0] as string, '12'))
    const iny = navrh('iny', [{ typ: 'modul.uprav', modul: S, zmeny: { prirazka: '0.3' } }])
    expect([cena.chyba, iny.chyba, cena.operacie.length]).toEqual([null, null, 1])
    // server (bez filtra) by návrh ceny nerátal (položka je v upozorneniach), iný áno
    expect(pocetNaTlacidle({ upozornenia: u, suvislosti, navrhy: [cena, iny] })).toBe(6)
    expect(pocetNaTlacidleAgenta({ upozornenia: u, suvislosti, navrhy: [cena, iny], ibaZListy })).toBe(2)
  })

  it('položka s iným upozornením (cena mimo rozsahu, mimo súčtu) sa na tlačidle ráta ďalej', () => {
    const [a, b, c] = ids as [string, string, string]
    const ibaZListy = polozkyIbaSKodmi(v, KODY_LISTY, [{ polozkaId: a }])
    expect(ibaZListy.has(a)).toBe(false)
    expect(ibaZListy.has(b)).toBe(true)
    const vysledok = { upozornenia: [...v.upozornenia, { kod: 'mimoSuctu' as const, zavaznost: 'info' as const, polozkaId: b, sprava: '' }] }
    expect(polozkyIbaSKodmi(vysledok, KODY_LISTY).has(b)).toBe(false)
    expect(polozkyIbaSKodmi(vysledok, new Set(['bezCeny'] as const)).has(c)).toBe(true)
  })
})

describe('B7 – návrhy cien a upozornenia v paneli bez opakovania', () => {
  const riadok = (polozkaId: string, stav: RiadokNavrhuCeny['stav']): RiadokNavrhuCeny => ({ polozkaId, nazov: polozkaId, stav, navrhId: stav === 'navrh' ? `n-${polozkaId}` : null, cena: '—', preco: '', prijatelny: stav === 'navrh' })

  it('riadky bez navrhnutej ceny = jedna tichá veta podľa stavu', () => {
    expect(suhrnBezNavrhu([riadok('a', 'navrh'), riadok('b', 'bezZdroja'), riadok('c', 'bezZdroja'), riadok('d', 'bezZdroja')]).map((x) => [x.stav, bezMedzier(x.text)])).toEqual([['bezZdroja', '3 položky bez podkladu na cenu']])
    expect(suhrnBezNavrhu([riadok('a', 'hlada'), riadok('b', 'bezPrava'), riadok('c', 'bezPrava'), riadok('d', 'bezPrava'), riadok('e', 'bezPrava'), riadok('f', 'bezPrava')]).map((x) => bezMedzier(x.text))).toEqual([
      '1 položka – hľadá sa zdroj ceny…',
      '5 položiek bez návrhu ceny',
    ])
    expect(suhrnBezNavrhu([riadok('a', 'navrh')])).toEqual([])
    expect(suhrnBezNavrhu([riadok('a', 'bezZdroja')])[0]?.text).toBe(`1${NB}položka bez podkladu na cenu`)
  })

  it('upozornenie položky iba bez ceny s návrhom ceny sa neopakuje; bez navrhnutej ceny alebo s ďalším dôvodom ostáva', () => {
    const u = zoznamUpozorneni(m, v)
    const ids = u.flatMap((x) => (x.ciel.druh === 'polozka' ? [x.ciel.id] : []))
    const ibaBezCeny = polozkyIbaSKodmi(v, new Set(['bezCeny'] as const))
    const navrhy = [riadok(ids[0] as string, 'navrh'), riadok(ids[1] as string, 'bezZdroja'), riadok(ids[2] as string, 'hlada')]
    expect(upozorneniaBezNavrhov(u, navrhy, ibaBezCeny).map((x) => x.nazov)).toEqual(['Osadenie interiérových dverí', 'Montáž kovania', 'Skrátenie/úprava dverí'])
    expect(upozorneniaBezNavrhov(u, navrhy, new Set()).map((x) => x.nazov)).toHaveLength(4)
    expect(upozorneniaBezNavrhov(u, [], ibaBezCeny)).toEqual(u)
  })
})
