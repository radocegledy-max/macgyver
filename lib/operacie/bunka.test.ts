/**
 * Zápis bunky a akcie konfigurátora: dvojice vstup → výstup z docs/analyza/dizajn.md §5.3 a kontrolné výstupy z §5.2
 * nad vzorovou zákazkou (ANALYZA R1, R2) a nad fixtúrou prototypu.
 */
import { describe, expect, it } from 'vitest'

import type { Modul, Polozka, Rozpocet } from '@/lib/kalkulacia'
import { NB, pct2, vypocitajZakazku } from '@/lib/kalkulacia'
import { fixturaZPrototypu, malyRozpocet, vzorovaZakazka } from '@/lib/testy/operacie'

import { aplikujDavku } from './aplikuj'
import {
  cielovaPrirazka,
  doplnCenu,
  doplnCeny,
  novaPolozka,
  odstranPoznamku,
  odstranSplatku,
  pridajPolozku,
  pridajPoznamku,
  pridajSplatku,
  pridajSplatkuDoSuctu,
  upravModul,
  upravPolozku,
  upravPoznamku,
  upravRozpocet,
  upravSplatku,
  upravVymeru,
  vlozZoSchranky,
  vratVazbu,
  zapisBunku,
  zmenRezim,
  zmenTermin,
} from './bunka'
import { rozdielDavky } from './rozdiel'
import type { Operacia } from './typy'

const S = 'stavba-praca'
const r = (riadok: number) => `${S}-r${riadok}`
const VZOR = vzorovaZakazka()
const FIX = fixturaZPrototypu()

function po(rozpocet: Rozpocet, ops: Operacia[]): Rozpocet {
  const v = aplikujDavku(rozpocet, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

const stavba = (x: Rozpocet) => vypocitajZakazku(x).moduly[S] as NonNullable<ReturnType<typeof vypocitajZakazku>['moduly'][string]>
const polozka = (x: Rozpocet, id: string) => (x.moduly.find((m) => m.kod === S) as Modul).polozky.find((p) => p.id === id) as Polozka
const uprav = (id: string, zmeny: object): Operacia[] => [{ typ: 'polozka.uprav', modul: S, id, zmeny } as Operacia]
const bunka = (x: Rozpocet, k: string, t: string | null | undefined) => zapisBunku(x, S, k, t)

describe('zápis bunky (dizajn §5.3)', () => {
  it('q: množstvo – prázdne preruší väzbu, rovnaké s výmerou bez zmeny, iné číslo preruší väzbu', () => {
    expect(bunka(VZOR, `q:${r(10)}`, '')).toEqual(uprav(r(10), { mnozstvo: null, vazbaPrerusena: true }))
    expect(bunka(VZOR, `q:${r(28)}`, ' ')).toEqual(uprav(r(28), { mnozstvo: null }))
    expect(bunka(VZOR, `q:${r(10)}`, '72,80')).toEqual([])
    expect(bunka(VZOR, `q:${r(10)}`, '72,804')).toEqual([])
    expect(bunka(VZOR, `q:${r(10)}`, '73')).toEqual(uprav(r(10), { vazbaPrerusena: true, mnozstvo: '73' }))
    expect(bunka(VZOR, `q:${r(28)}`, '3')).toEqual(uprav(r(28), { mnozstvo: '3' }))
    expect(bunka(VZOR, `q:${r(28)}`, '2')).toEqual([])
    expect(bunka(VZOR, `q:${r(28)}`, '1,2345')).toEqual(uprav(r(28), { mnozstvo: '1.235' }))
    expect(bunka(FIX, `q:${r(25)}`, '80')).toEqual(uprav(r(25), { mnozstvo: '80' }))
    expect(bunka(VZOR, `q:${r(28)}`, null)).toEqual(bunka(VZOR, `q:${r(28)}`, ''))
    for (const t of ['abc', '-1', '1.234,5', '2 ks', '2000000000']) {
      expect(bunka(VZOR, `q:${r(28)}`, t), String(t)).toEqual([])
    }
    // výmera s chybou → množstvo naviazanej položky je null, zápis väzbu preruší
    const zla = po(VZOR, [{ typ: 'vymera.uprav', kod: 'steny', zmeny: { hodnota: null } }])
    // (vlastné množstvo položky je už 72,8 – zmení sa iba príznak)
    expect(bunka(zla, `q:${r(10)}`, '72,8')).toEqual(uprav(r(10), { vazbaPrerusena: true }))
    // prázdne pri už prerušenej väzbe bez množstva → bez zmeny
    const prazdna = po(FIX, uprav(r(25), { mnozstvo: null }))
    expect(bunka(prazdna, `q:${r(25)}`, '')).toEqual([])
  })

  it('c: nákup – v režime cenník ignorované, prázdne = bez ceny', () => {
    expect(bunka(VZOR, `c:${r(28)}`, '35')).toEqual(uprav(r(28), { nakupMj: '35' }))
    expect(bunka(VZOR, `c:${r(10)}`, '')).toEqual(uprav(r(10), { nakupMj: null }))
    expect(bunka(VZOR, `c:${r(10)}`, '4,00 €')).toEqual([])
    expect(bunka(VZOR, `c:${r(10)}`, '-4')).toEqual([])
    expect(bunka(VZOR, `c:${r(10)}`, 'x')).toEqual([])
    // 6,49301 sa zaokrúhli na 4 desatinné miesta = 6,4930 = bez zmeny
    expect(bunka(VZOR, `c:${r(29)}`, '6,49301')).toEqual([])
    const list = po(VZOR, zmenRezim(VZOR, S, r(10), 'list'))
    expect(bunka(list, `c:${r(10)}`, '99')).toEqual([])
  })

  it('s: predaj – zápis prepne na pevnú cenu, rovnaký predaj bez zmeny, prázdny vráti inherit', () => {
    expect(bunka(VZOR, `s:${r(29)}`, '7,7916')).toEqual([])
    expect(bunka(VZOR, `s:${r(29)}`, '7,79')).toEqual(uprav(r(29), { rezim: 'fixed', pevnaCena: '7.79' }))
    expect(bunka(VZOR, `s:${r(28)}`, '42')).toEqual(uprav(r(28), { rezim: 'fixed', pevnaCena: '42' }))
    expect(bunka(FIX, `s:${r(42)}`, '')).toEqual(uprav(r(42), { rezim: 'inherit', pevnaCena: null }))
    expect(bunka(FIX, `s:${r(94)}`, '')).toEqual(uprav(r(94), { rezim: 'inherit' }))
    expect(bunka(VZOR, `s:${r(10)}`, '')).toEqual([])
    expect(bunka(VZOR, `s:${r(10)}`, '-1')).toEqual([])
  })

  it('om: prirážka položky – rovnaká ako modul pri inherit bez zmeny, inak vlastná', () => {
    expect(bunka(VZOR, `om:${r(10)}`, '20')).toEqual([])
    expect(bunka(VZOR, `om:${r(10)}`, '25,5 %')).toEqual(uprav(r(10), { rezim: 'own', vlastnaPrirazka: '0.255' }))
    expect(bunka(FIX, `om:${r(94)}`, '20')).toEqual([])
    expect(bunka(FIX, `om:${r(94)}`, '30')).toEqual(uprav(r(94), { vlastnaPrirazka: '0.3' }))
    expect(bunka(FIX, `om:${r(42)}`, '20')).toEqual(uprav(r(42), { rezim: 'own', vlastnaPrirazka: '0.2' }))
    for (const t of ['', '-5', 'x']) expect(bunka(VZOR, `om:${r(10)}`, t)).toEqual([])
  })

  it('fp, lp, rb: pevná cena, cenníková cena, rabat v %', () => {
    expect(bunka(FIX, `fp:${r(42)}`, '80')).toEqual(uprav(r(42), { pevnaCena: '80' }))
    expect(bunka(FIX, `fp:${r(42)}`, '')).toEqual(uprav(r(42), { pevnaCena: null }))
    expect(bunka(FIX, `fp:${r(42)}`, 'x')).toEqual([])
    expect(bunka(VZOR, `lp:${r(10)}`, '12')).toEqual(uprav(r(10), { cennikovaCena: '12' }))
    expect(bunka(VZOR, `lp:${r(10)}`, '')).toEqual([])
    expect(bunka(VZOR, `rb:${r(10)}`, '12')).toEqual(uprav(r(10), { rabat: '0.12' }))
    for (const t of ['120', '-1', '']) expect(bunka(VZOR, `rb:${r(10)}`, t)).toEqual([])
  })

  it('vy, do, nt: texty orezané; nt je interná poznámka (r9 „bezpecnostne dvere“)', () => {
    expect(bunka(VZOR, `vy:${r(10)}`, '  09_09 ')).toEqual(uprav(r(10), { vykres: '09_09' }))
    expect(bunka(VZOR, `do:${r(10)}`, 'Majer')).toEqual(uprav(r(10), { dodavatel: 'Majer' }))
    expect(bunka(VZOR, `do:${r(9)}`, 'Majer ')).toEqual([])
    expect(bunka(VZOR, `nt:${r(9)}`, 'bezpecnostne dvere')).toEqual([])
    expect(bunka(VZOR, `nt:${r(9)}`, 'nové dvere')).toEqual(uprav(r(9), { internaPoznamka: 'nové dvere' }))
    expect(bunka(VZOR, `vy:${r(10)}`, 'x'.repeat(150))).toEqual(uprav(r(10), { vykres: 'x'.repeat(100) }))
  })

  it('v: výmera ≥ 0 (iba zadaná), mk: prirážka modulu, pl: podiel splátky, note: poznámka bez orezania', () => {
    expect(bunka(VZOR, 'v:steny', '80')).toEqual([{ typ: 'vymera.uprav', kod: 'steny', zmeny: { hodnota: '80' } }])
    expect(zapisBunku(VZOR, 'iny-modul', 'v:steny', '80,0004')).toEqual([{ typ: 'vymera.uprav', kod: 'steny', zmeny: { hodnota: '80' } }])
    for (const [k, t] of [['v:steny', '72,8'], ['v:malba_biela', '5'], ['v:xx', '1'], ['v:steny', '-1'], ['v:steny', '']]) {
      expect(bunka(VZOR, k as string, t as string), `${k} ${t}`).toEqual([])
    }
    expect(bunka(VZOR, 'mk:m', '25')).toEqual([{ typ: 'modul.uprav', modul: S, zmeny: { prirazka: '0.25' } }])
    expect(bunka(VZOR, 'mk:m', '21,43586807')).toEqual([{ typ: 'modul.uprav', modul: S, zmeny: { prirazka: '0.2143586807' } }])
    for (const t of ['20', '-1', 'abc']) expect(bunka(VZOR, 'mk:m', t)).toEqual([])
    const platby = (VZOR.moduly[0] as Modul).platby
    expect(bunka(VZOR, 'pl:0', '40')).toEqual([
      { typ: 'modul.uprav', modul: S, zmeny: { platby: [{ podiel: '0.4', udalost: 'po podpise ZoD' }, platby[1]] } },
    ])
    for (const k of ['pl:5', 'pl:x', 'pl:-1']) expect(bunka(VZOR, k, '40')).toEqual([])
    expect(bunka(VZOR, 'pl:0', '150')).toEqual([])
    expect(bunka(VZOR, 'pl:0', '50')).toEqual([])
    // pu: udalosť splátky (text, orezaný)
    expect(bunka(VZOR, 'pu:1', '  po odovzdaní diela ')).toEqual([
      { typ: 'modul.uprav', modul: S, zmeny: { platby: [platby[0], { podiel: platby[1]!.podiel, udalost: 'po odovzdaní diela' }] } },
    ])
    for (const k of ['pu:5', 'pu:x']) expect(bunka(VZOR, k, 'x')).toEqual([])
    expect(bunka(VZOR, 'pu:0', platby[0]!.udalost)).toEqual([])
    expect(bunka(VZOR, 'note:1', '  Nivelácia.  ')).toEqual([
      { typ: 'modul.uprav', modul: S, zmeny: { poznamky: [(VZOR.moduly[0] as Modul).poznamky[0], '  Nivelácia.  '] } },
    ])
    expect(bunka(VZOR, 'note:2', 'x')).toEqual([])
  })

  it('vypočítané polia, neznáme kľúče, modul a položka → bez zmeny', () => {
    for (const k of [`x1:${r(10)}`, `x2:${r(10)}`, `x3:${r(10)}`, `zz:${r(10)}`, 'bezdvojbodky', `q:${r(999)}`]) {
      expect(bunka(VZOR, k, '1'), k).toEqual([])
    }
    expect(zapisBunku(VZOR, 'neexistuje', 'mk:m', '25')).toEqual([])
  })

  it('každý výsledok zápisu prejde aplikujDavku (vzor aj fixtúra)', () => {
    const kluce = ['q', 'c', 's', 'om', 'fp', 'lp', 'rb', 'vy', 'do', 'nt']
    const texty = ['', '0', '12,5', '72,8', '1 000', '-3', 'abc', '99,99999', '100']
    let pocet = 0
    for (const x of [VZOR, FIX]) {
      for (const riadok of [9, 10, 25, 28, 29, 39, 42, 72, 94]) {
        for (const k of kluce) {
          for (const t of texty) {
            const ops = bunka(x, `${k}:${r(riadok)}`, t)
            pocet += ops.length
            expect(aplikujDavku(x, ops).ok, `${k}:${riadok} „${t}“`).toBe(true)
          }
        }
      }
    }
    expect(pocet).toBeGreaterThan(300)
  })
})

describe('kontrolné výstupy (dizajn §5.2)', () => {
  it('vzor: výmera steny = 80 zmení presne 5 položiek a bielu maľbu (102,80 m²)', () => {
    const ops = bunka(VZOR, 'v:steny', '80')
    const v = rozdielDavky(VZOR, ops)
    if (!v.ok) throw new Error(v.chyba.sprava)
    expect(v.rozdiel.polozky.map((p) => p.id)).toEqual([10, 25, 26, 27, 70, 72].map(r))
    expect(v.rozdiel.polozky.at(-1)?.po?.mnozstvo).toBe('102.8')
  })

  it('fixtúra prototypu: steny = 80 zmení 4 položky a bielu maľbu, predaj Stavby 9 127,13 €', () => {
    const ops = bunka(FIX, 'v:steny', '80')
    const v = rozdielDavky(FIX, ops)
    if (!v.ok) throw new Error(v.chyba.sprava)
    expect(v.rozdiel.polozky.map((p) => p.id)).toEqual([10, 26, 27, 70, 72].map(r))
    expect(stavba(po(FIX, ops)).predaj.zaokruhlene).toBe('9127.13')
  })

  it('prijatie ceny 35 € pre osadenie dverí (r39): 3 bez ceny a predaj + 126,00 € (9 019,58 €)', () => {
    const ops = doplnCenu(VZOR, S, r(39), '35')
    expect(ops).toEqual(uprav(r(39), { nakupMj: '35' }))
    const x = po(VZOR, ops)
    expect([stavba(VZOR).bezCeny, stavba(x).bezCeny]).toEqual([4, 3])
    expect([stavba(VZOR).predaj.zaokruhlene, stavba(x).predaj.zaokruhlene]).toEqual(['8893.58', '9019.58'])
    const v = rozdielDavky(VZOR, ops)
    if (!v.ok) throw new Error(v.chyba.sprava)
    expect(v.rozdiel.moduly[0]?.rozdiel.predaj).toBe('126.00')
    expect(v.rozdiel.polozky).toEqual([
      expect.objectContaining({ id: r(39), rozdiel: { nakup: '105', predaj: '126', zisk: '21' }, po: expect.objectContaining({ nakupMj: '35', predajMj: '42' }) }),
    ])
  })

  it('cieľ 9 000 € → jedna operácia, prirážka 21,44 %, predaj presne 9 000,00 €; fixtúra 21,48 %', () => {
    const c = cielovaPrirazka(VZOR, S, { typ: 'predaj', hodnota: '9000' })
    if (!c.ok) throw new Error(c.chyba)
    expect(c.operacie).toEqual([{ typ: 'modul.uprav', modul: S, zmeny: { prirazka: '0.2143586807' } }])
    expect(pct2(c.vysledok.prirazka)).toBe(`21,44${NB}%`)
    expect(stavba(po(VZOR, c.operacie)).predaj.zaokruhlene).toBe('9000.00')
    const f = cielovaPrirazka(FIX, S, { typ: 'predaj', hodnota: '9000' })
    expect(f.ok && pct2(f.vysledok.prirazka)).toBe(`21,48${NB}%`)
  })

  it('cieľ: chyby (záporná prirážka, neznámy modul), cieľový zisk', () => {
    expect(cielovaPrirazka(VZOR, S, { typ: 'predaj', hodnota: '7000' })).toEqual({
      ok: false,
      chyba: expect.stringMatching(/^Cieľ by vyžadoval zápornú prirážku/),
    })
    expect(cielovaPrirazka(VZOR, 'xx', { typ: 'predaj', hodnota: '9000' })).toEqual({ ok: false, chyba: 'Modul „xx“ neexistuje.' })
    const z = cielovaPrirazka(VZOR, S, { typ: 'zisk', hodnota: '1700' })
    expect(z.ok && stavba(po(VZOR, z.operacie)).zisk.zaokruhlene).toBe('1700.00')
  })
})

describe('režim ceny (setMode), väzba, ceny', () => {
  it('pevná = aktuálny predaj, cenník = aktuálny predaj a rabat z nákupu, späť na prirážku', () => {
    expect(zmenRezim(VZOR, S, r(29), 'fixed')).toEqual(uprav(r(29), { rezim: 'fixed', pevnaCena: '7.7916' }))
    const list = zmenRezim(VZOR, S, r(29), 'list')
    expect(list).toEqual(uprav(r(29), { rezim: 'list', cennikovaCena: '7.7916', rabat: '0.1666666667' }))
    const x = po(VZOR, list)
    const v = vypocitajZakazku(x).moduly[S]?.polozky[r(29)]
    // nákup ostane takmer rovnaký (rabat na 10 desatinných miest)
    expect(v?.nakupMj).toBe('6.49299999974028')
    expect(stavba(x).predaj.zaokruhlene).toBe('8893.58')
    expect(zmenRezim(x, S, r(29), 'list')).toEqual([])
    expect(zmenRezim(x, S, r(29), 'prirazka')).toEqual(uprav(r(29), { rezim: 'inherit' }))
    expect(zmenRezim(FIX, S, r(94), 'prirazka')).toEqual([])
    expect(zmenRezim(VZOR, S, r(10), 'prirazka')).toEqual([])
    expect(zmenRezim(FIX, S, r(42), 'fixed')).toEqual([])
    expect(zmenRezim(FIX, S, r(42), 'prirazka')).toEqual(uprav(r(42), { rezim: 'inherit' }))
  })

  it('bez ceny a s nulovým predajom: pevná null, cenník null s rabatom 0', () => {
    expect(zmenRezim(VZOR, S, r(28), 'fixed')).toEqual(uprav(r(28), { rezim: 'fixed' }))
    expect(zmenRezim(VZOR, S, r(28), 'list')).toEqual(uprav(r(28), { rezim: 'list', rabat: '0' }))
    const nula = po(VZOR, uprav(r(28), { nakupMj: '0' }))
    expect(zmenRezim(nula, S, r(28), 'list')).toEqual(uprav(r(28), { rezim: 'list', cennikovaCena: '0', rabat: '0' }))
    expect(zmenRezim(VZOR, S, r(999), 'fixed')).toEqual([])
  })

  it('vrátiť väzbu: iba prerušená väzba', () => {
    expect(vratVazbu(FIX, S, r(25))).toEqual(uprav(r(25), { vazbaPrerusena: false }))
    expect(vratVazbu(VZOR, S, r(25))).toEqual([])
    expect(vratVazbu(VZOR, S, r(28))).toEqual([])
    expect(vratVazbu(VZOR, S, r(999))).toEqual([])
  })

  it('doplniť cenu a prijať všetky: iba položky bez nákupu, jedna dávka', () => {
    expect(doplnCenu(VZOR, S, r(39), 'x')).toEqual([])
    expect(doplnCenu(VZOR, S, r(39), '35.12345')).toEqual(uprav(r(39), { nakupMj: '35.1235' }))
    const ops = doplnCeny(VZOR, S, { [r(39)]: '35', [r(40)]: '12', [r(10)]: '99', neexistuje: '1' })
    expect(ops.map((o) => (o as { id: string }).id)).toEqual([r(39), r(40)])
    expect(stavba(po(VZOR, ops)).bezCeny).toBe(2)
    expect(doplnCeny(VZOR, 'xx', { [r(39)]: '35' })).toEqual([])
  })
})

describe('pridanie položky (R23, addHydro)', () => {
  it('hydroizolácia bez množstva, MJ a ceny na koniec sekcie 05 → 5 bez ceny', () => {
    const ops = pridajPolozku(S, `${S}-s5`, novaPolozka('h1', { predmet: 'Hydroizolácia sprchového kúta' }))
    expect(ops).toEqual([{ typ: 'polozka.pridaj', modul: S, sekciaId: `${S}-s5`, polozka: novaPolozka('h1', { predmet: 'Hydroizolácia sprchového kúta' }) }])
    const x = po(VZOR, ops)
    const v = stavba(x)
    expect([v.bezCeny, v.predaj.zaokruhlene]).toEqual([5, '8893.58'])
    expect(v.sekcie[4]?.polozky.at(-1)).toBe('h1')
    const pole = (x.moduly[0] as Modul).polozky.map((p) => p.id)
    expect(pole[pole.indexOf(r(64)) + 1]).toBe('h1')
    expect(polozka(x, 'h1')).toMatchObject({ mnozstvo: null, mj: '', nakupMj: null, rezim: 'inherit', poradie: 41 })
  })

  it('za danú položku a na začiatok sekcie', () => {
    expect(pridajPolozku(S, `${S}-s5`, novaPolozka('h1'), r(56))[0]).toMatchObject({ za: r(56) })
    expect(pridajPolozku(S, `${S}-s5`, novaPolozka('h1'), null)[0]).toMatchObject({ za: null })
    expect(polozka(po(VZOR, pridajPolozku(S, `${S}-s5`, novaPolozka('h1'), r(56))), 'h1').poradie).toBe(32.5)
  })
})

describe('vloženie zo schránky (gridPaste)', () => {
  const kluce = [`q:${r(28)}`, `q:${r(39)}`, `q:${r(40)}`]

  it('text bez tabulátora a nového riadka → null (natívne vloženie)', () => {
    expect(vlozZoSchranky(VZOR, S, kluce, '12')).toBeNull()
    expect(vlozZoSchranky(VZOR, S, kluce, '12\n\n')).toBeNull()
  })

  it('prvý stĺpec každého riadka do nasledujúcich buniek, jedna dávka; prebytočné riadky a neplatné hodnoty sa preskočia', () => {
    expect(vlozZoSchranky(VZOR, S, kluce, '5\t x\r\n6\n7\n8\n')).toEqual([
      ...uprav(r(28), { mnozstvo: '5' }),
      ...uprav(r(39), { mnozstvo: '6' }),
      ...uprav(r(40), { mnozstvo: '7' }),
    ])
    expect(vlozZoSchranky(VZOR, S, kluce, 'abc\n3\n4')).toEqual([...uprav(r(40), { mnozstvo: '4' })])
    expect(vlozZoSchranky(VZOR, S, [`c:${r(39)}`, `c:${r(40)}`, `c:${r(41)}`], '35\t\n20\t\n15')).toHaveLength(3)
  })

  it('bunky toho istého zoznamu (splátky) sa skladajú: druhá zmena vidí prvú', () => {
    const ops = vlozZoSchranky(VZOR, S, ['pl:0', 'pl:1'], '30\n70') as Operacia[]
    const m = po(VZOR, ops).moduly[0] as Modul
    expect(m.platby.map((p) => p.podiel)).toEqual(['0.3', '0.7'])
  })
})

describe('termín, poznámky, splátky, nastavenia zákazky', () => {
  const M = malyRozpocet()

  it('termín: režim, dátumy („“ = null), text', () => {
    expect(zmenTermin(M, 'm1', { rezim: 'datumy' })).toEqual([
      { typ: 'modul.uprav', modul: 'm1', zmeny: { termin: { rezim: 'datumy', od: null, do: null, text: '' } } },
    ])
    const s = po(M, zmenTermin(M, 'm1', { rezim: 'datumy', od: '2027-03-01', do: '2027-04-30' }))
    expect((s.moduly[0] as Modul).termin).toEqual({ rezim: 'datumy', od: '2027-03-01', do: '2027-04-30', text: '' })
    expect(zmenTermin(s, 'm1', { od: '', do: '' })).toEqual([
      { typ: 'modul.uprav', modul: 'm1', zmeny: { termin: { rezim: 'datumy', od: null, do: null, text: '' } } },
    ])
    expect(zmenTermin(M, 'm1', { rezim: 'dohoda' })).toEqual([])
    expect(zmenTermin(M, 'm1', { text: 'cca. 5 týždňov' })).toHaveLength(1)
    expect(zmenTermin(M, 'xx', { rezim: 'datumy' })).toEqual([])
  })

  it('poznámky: pridať (koniec, index), upraviť, zmazať', () => {
    const p1 = po(M, pridajPoznamku(M, 'm1', 'Prvá'))
    const p2 = po(p1, pridajPoznamku(p1, 'm1', 'Nultá', 0))
    const p3 = po(p2, pridajPoznamku(p2, 'm1', undefined, 99))
    expect((p3.moduly[0] as Modul).poznamky).toEqual(['Nultá', 'Prvá', ''])
    expect((po(p3, upravPoznamku(p3, 'm1', 2, 'Druhá')).moduly[0] as Modul).poznamky).toEqual(['Nultá', 'Prvá', 'Druhá'])
    expect((po(p3, odstranPoznamku(p3, 'm1', 0)).moduly[0] as Modul).poznamky).toEqual(['Prvá', ''])
    expect(odstranPoznamku(p3, 'm1', 5)).toEqual([])
    expect(pridajPoznamku(M, 'xx')).toEqual([])
    expect(odstranPoznamku(M, 'xx', 0)).toEqual([])
  })

  it('splátky: podiel v %, udalosť, pridať, zmazať', () => {
    const a = po(M, pridajSplatku(M, 'm1'))
    expect((a.moduly[0] as Modul).platby).toEqual([
      { podiel: '1', udalost: 'po podpise ZoD' },
      { podiel: '0', udalost: '' },
    ])
    const b = po(a, upravSplatku(a, 'm1', 0, { podielPercenta: '60' }))
    const c = po(b, upravSplatku(b, 'm1', 1, { podielPercenta: '40,0 %', udalost: '  po ukončení prác ' }))
    expect((c.moduly[0] as Modul).platby).toEqual([
      { podiel: '0.6', udalost: 'po podpise ZoD' },
      { podiel: '0.4', udalost: 'po ukončení prác' },
    ])
    expect(vypocitajZakazku(c).moduly.m1?.splatky.ok).toBe(true)
    expect(upravSplatku(c, 'm1', 0, { podielPercenta: '150' })).toEqual([])
    expect(upravSplatku(c, 'm1', 0, { udalost: 'po podpise ZoD' })).toEqual([])
    expect(upravSplatku(c, 'm1', 7, { udalost: 'x' })).toEqual([])
    const d = po(c, pridajSplatku(c, 'm1', { podiel: '0.10', udalost: 'záloha' }, 0))
    expect((d.moduly[0] as Modul).platby[0]).toEqual({ podiel: '0.1', udalost: 'záloha' })
    expect((po(d, odstranSplatku(d, 'm1', 0)).moduly[0] as Modul).platby).toEqual((c.moduly[0] as Modul).platby)
    expect(odstranSplatku(d, 'm1', 9)).toEqual([])
    expect([pridajSplatku(M, 'xx'), upravSplatku(M, 'xx', 0, {}), odstranSplatku(M, 'xx', 0)]).toEqual([[], [], []])
    // „Pridať splátku“: zvyšok do 100 %, pri plnom súčte 0 %
    const e = po(c, upravSplatku(c, 'm1', 1, { podielPercenta: '15' }))
    expect((po(e, pridajSplatkuDoSuctu(e, 'm1')).moduly[0] as Modul).platby[2]).toEqual({ podiel: '0.25', udalost: '' })
    expect(vypocitajZakazku(po(e, pridajSplatkuDoSuctu(e, 'm1'))).moduly.m1?.splatky.ok).toBe(true)
    expect((po(c, pridajSplatkuDoSuctu(c, 'm1', 'doplatok')).moduly[0] as Modul).platby[2]).toEqual({ podiel: '0', udalost: 'doplatok' })
    expect(pridajSplatkuDoSuctu(M, 'xx')).toEqual([])
  })

  it('minimálne úpravy: iba zmenené polia, čísla porovnané hodnotou', () => {
    expect(upravPolozku(M, 'm1', 'p1', { mnozstvo: '2.0', mj: 'm2' })).toEqual([{ typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny: { mj: 'm2' } }])
    expect(upravPolozku(M, 'm1', 'p1', { udaje: {} })).toEqual([])
    expect(upravPolozku(M, 'm1', 'nie', { mj: 'm2' })).toEqual([])
    expect(upravModul(M, 'm1', { prirazka: '0.20' })).toEqual([])
    expect(upravModul(M, 'xx', { prirazka: '0.3' })).toEqual([])
    expect(upravVymeru(M, 'a', { hodnota: '10.000', nazov: 'Nová' })).toEqual([{ typ: 'vymera.uprav', kod: 'a', zmeny: { nazov: 'Nová' } }])
    expect(upravVymeru(M, 'x', { hodnota: '1' })).toEqual([])
    expect(upravVymeru(M, 'a', { hodnota: '10' })).toEqual([])
    expect(upravRozpocet(M, { sadzbaDph: '0.20' })).toEqual([{ typ: 'rozpocet.uprav', zmeny: { sadzbaDph: '0.20' } }])
    expect(upravRozpocet(M, { sadzbaDph: '0.230', prenesenieDanovejPovinnosti: false })).toEqual([])
  })
})
