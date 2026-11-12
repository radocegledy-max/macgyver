/**
 * Ručná správa sekcií (R57): pridanie, premenovanie z poľa a odstránenie sekcie aj s položkami jednou dávkou, ktorú
 * inverzia (Späť) vráti presne do pôvodného stavu – nad malým rozpočtom aj nad každou sekciou vzorovej zákazky.
 */
import { describe, expect, it } from 'vitest'

import type { Modul, Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { malyRozpocet, vzorovaZakazka, zmraz } from '@/lib/testy/operacie'
import { novaPolozka, novyModul, novyRozpocet } from '@/lib/testy/tvorba'

import { aplikujDavku } from './aplikuj'
import { novaPolozka as novaPolozkaOp, pridajPolozku } from './bunka'
import {
  CHYBA_PRAZDNEHO_NAZVU,
  NAJDLHSI_NAZOV_SEKCIE,
  NAZOV_NOVEJ_SEKCIE,
  odstranSekciu,
  polozkySekcie,
  premenujSekciu,
  pridajSekciu,
  sekciaModulu,
} from './sekcie'
import type { Operacia } from './typy'

const R = malyRozpocet()
const m1 = (r: Rozpocet) => r.moduly.find((m) => m.kod === 'm1') as Modul

function vykonaj(r: Rozpocet, ops: Operacia[]) {
  const v = aplikujDavku(r, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v
}

/** Aplikuje dávku a overí, že inverzia (Späť) vráti presne pôvodný rozpočet. */
function sInverziou(r: Rozpocet, ops: Operacia[]): Rozpocet {
  const v = vykonaj(r, ops)
  expect(vykonaj(v.rozpocet, v.inverzne).rozpocet).toEqual(r)
  return v.rozpocet
}

describe('pridajSekciu', () => {
  it('„Nová sekcia“ na koniec modulu, id od volajúceho; Späť ju odstráni', () => {
    expect(pridajSekciu('m1', 'n1')).toEqual([{ typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 'n1', nazov: NAZOV_NOVEJ_SEKCIE } }])
    const r = sInverziou(R, pridajSekciu('m1', 'n1'))
    expect(m1(r).sekcie.at(-1)).toEqual({ id: 'n1', nazov: 'Nová sekcia', poradie: 4 })
    expect(vypocitajZakazku(r).moduly.m1?.sekcie.at(-1)).toMatchObject({ sekciaId: 'n1', nazov: 'Nová sekcia', pocetPoloziek: 0 })
    expect(pridajSekciu('m1', 'n2', 'Obklady')[0]).toMatchObject({ sekcia: { id: 'n2', nazov: 'Obklady' } })
  })

  it('prvá sekcia prázdneho modulu (zákazka založená bez AI) a hneď položka do nej', () => {
    const prazdny = zmraz(novyRozpocet({ moduly: [novyModul({ sekcie: [], polozky: [] })] }))
    const r = sInverziou(prazdny, pridajSekciu('m1', 'n1'))
    expect(m1(r).sekcie).toEqual([{ id: 'n1', nazov: 'Nová sekcia', poradie: 1 }])
    const sPolozkou = vykonaj(r, pridajPolozku('m1', 'n1', novaPolozkaOp('x', { predmet: 'Obklad', mj: 'm2', mnozstvo: '2', nakupMj: '10' })))
    expect(vypocitajZakazku(sPolozkou.rozpocet).moduly.m1?.predaj.zaokruhlene).toBe('24.00')
  })

  it('duplicitné id alebo neznámy modul odmietne aplikujDavku', () => {
    expect(aplikujDavku(R, pridajSekciu('m1', 's1'))).toMatchObject({ ok: false, chyba: { kod: 'duplicita' } })
    expect(aplikujDavku(R, pridajSekciu('m9', 'n1'))).toMatchObject({ ok: false, chyba: { kod: 'neexistuje' } })
  })
})

describe('premenujSekciu', () => {
  it('orezaný názov → sekcia.uprav; Späť vráti pôvodný', () => {
    const v = premenujSekciu(R, 'm1', 's1', '  Búracie práce ')
    expect(v).toEqual({ ok: true, operacie: [{ typ: 'sekcia.uprav', modul: 'm1', id: 's1', zmeny: { nazov: 'Búracie práce' } }] })
    const r = sInverziou(R, v.ok ? v.operacie : [])
    expect(sekciaModulu(r, 'm1', 's1')?.nazov).toBe('Búracie práce')
  })

  it('prázdny alebo iba medzery → chyba pri poli, nič sa neuloží', () => {
    expect(premenujSekciu(R, 'm1', 's1', '')).toEqual({ ok: false, chyba: CHYBA_PRAZDNEHO_NAZVU })
    expect(premenujSekciu(R, 'm1', 's1', ' \t ')).toEqual({ ok: false, chyba: 'Zadajte názov sekcie, napr. „Práce murárske“.' })
  })

  it('rovnaký názov, neznáma sekcia alebo modul → bez zmeny', () => {
    expect(premenujSekciu(R, 'm1', 's1', ' Prvá ')).toEqual({ ok: true, operacie: [] })
    expect(premenujSekciu(R, 'm1', 'zz', 'Iná')).toEqual({ ok: true, operacie: [] })
    expect(premenujSekciu(R, 'm9', 's1', 'Iná')).toEqual({ ok: true, operacie: [] })
  })

  it('dlhý text sa oreže na 200 znakov (ako iné textové polia) a prejde schémou', () => {
    const dlhy = `${'a'.repeat(NAJDLHSI_NAZOV_SEKCIE - 1)} koniec`
    const v = premenujSekciu(R, 'm1', 's1', dlhy)
    if (!v.ok) throw new Error('očakávaná zmena')
    const nazov = (v.operacie[0] as Extract<Operacia, { typ: 'sekcia.uprav' }>).zmeny.nazov
    expect(nazov).toBe('a'.repeat(NAJDLHSI_NAZOV_SEKCIE - 1))
    sInverziou(R, v.operacie)
  })
})

describe('polozkySekcie a sekciaModulu', () => {
  it('položky v poradí sekcie (pri rovnakom poradí podľa poľa), neznámy modul → []', () => {
    const r = zmraz(
      novyRozpocet({
        moduly: [
          novyModul({
            polozky: [
              novaPolozka({ id: 'c', poradie: 3 }),
              novaPolozka({ id: 'x', sekciaId: 's2', poradie: 1 }),
              novaPolozka({ id: 'a', poradie: 1 }),
              novaPolozka({ id: 'b1', poradie: 2 }),
              novaPolozka({ id: 'b2', poradie: 2 }),
            ],
          }),
        ],
      }),
    )
    expect(polozkySekcie(r, 'm1', 's1').map((p) => p.id)).toEqual(['a', 'b1', 'b2', 'c'])
    expect(polozkySekcie(r, 'm1', 's2').map((p) => p.id)).toEqual(['x'])
    expect(polozkySekcie(r, 'm9', 's1')).toEqual([])
    expect(sekciaModulu(r, 'm1', 's2')).toEqual({ id: 's2', nazov: 'Druhá', poradie: 2 })
    expect(sekciaModulu(r, 'm9', 's2')).toBeUndefined()
  })
})

describe('odstranSekciu', () => {
  it('prázdna sekcia → iba sekcia.odstran; Späť ju vráti na pôvodné miesto', () => {
    expect(odstranSekciu(R, 'm1', 's3')).toEqual([{ typ: 'sekcia.odstran', modul: 'm1', id: 's3' }])
    expect(m1(sInverziou(R, odstranSekciu(R, 'm1', 's3'))).sekcie.map((s) => s.id)).toEqual(['s1', 's2'])
  })

  it('neprázdna sekcia → položky v poradí sekcie a potom sekcia, jedna dávka; Späť vráti sekciu aj položky', () => {
    const ops = odstranSekciu(R, 'm1', 's1')
    expect(ops).toEqual([
      { typ: 'polozka.odstran', modul: 'm1', id: 'p1' },
      { typ: 'polozka.odstran', modul: 'm1', id: 'p2' },
      { typ: 'polozka.odstran', modul: 'm1', id: 'p3' },
      { typ: 'sekcia.odstran', modul: 'm1', id: 's1' },
    ])
    const r = sInverziou(R, ops)
    expect(m1(r).sekcie.map((s) => s.id)).toEqual(['s2', 's3'])
    expect(m1(r).polozky.map((p) => p.id)).toEqual(['q1'])
  })

  it('položka naviazaná na výmeru zmizne aj s väzbou; výmera ostane a väzba ju už nedrží', () => {
    const r = sInverziou(R, odstranSekciu(R, 'm1', 's2'))
    expect(r.vymery.map((v) => v.kod)).toEqual(['a', 'b', 'c'])
    expect(r.moduly.flatMap((m) => m.polozky).filter((p) => p.vazba !== null)).toEqual([])
    const odstranVymery: Operacia[] = [
      { typ: 'vymera.odstran', kod: 'c' },
      { typ: 'vymera.odstran', kod: 'a' },
    ]
    expect(aplikujDavku(R, odstranVymery)).toMatchObject({ ok: false, chyba: { kod: 'pouzivana' } })
    expect(aplikujDavku(r, odstranVymery).ok).toBe(true)
  })

  it('neznáma sekcia alebo modul → []', () => {
    expect(odstranSekciu(R, 'm1', 'zz')).toEqual([])
    expect(odstranSekciu(R, 'm9', 's1')).toEqual([])
  })

  it('každá sekcia každého modulu vzorovej zákazky: odstránenie a Späť vráti presne pôvodný rozpočet', () => {
    const vzor = vzorovaZakazka()
    let pocet = 0
    for (const m of vzor.moduly) {
      for (const s of m.sekcie) {
        const ops = odstranSekciu(vzor, m.kod, s.id)
        expect(ops).toHaveLength(m.polozky.filter((p) => p.sekciaId === s.id).length + 1)
        const v = vykonaj(vzor, ops)
        expect(sekciaModulu(v.rozpocet, m.kod, s.id)).toBeUndefined()
        expect(vykonaj(v.rozpocet, v.inverzne).rozpocet).toEqual(vzor)
        pocet++
      }
    }
    expect(pocet).toBeGreaterThan(18)
  })
})
