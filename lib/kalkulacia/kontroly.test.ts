import { describe, expect, it } from 'vitest'

import { novaPolozka, novyModul } from '@/lib/testy/tvorba'

import { NB } from './format'
import { minimumModulu, rovnakeMinimum } from './kontroly'
import { vypocitajModul } from './modul'
import type { Modul } from './typy'
import { vyhodnotVymery } from './vymery'

const VYMERY = vyhodnotVymery([{ kod: 'zla', nazov: 'Zlá', mj: 'm2', poradie: 1, hodnota: null, vyraz: '1 /' }])

const upozornenia = (modul: Modul, minimalnaPrirazka: string | null = null) =>
  vypocitajModul(modul, { vymery: VYMERY, sadzbaDph: '0.23', minimalnaPrirazka }).upozornenia

describe('kontroly modulu', () => {
  it('bez ceny, bez množstva, mimo súčtu, väzby – v poradí položiek, s id a textom', () => {
    const u = upozornenia(
      novyModul({
        polozky: [
          novaPolozka({ id: 'a', predmet: 'Montáž kovania', nakupMj: null }),
          novaPolozka({ id: 'b', poradie: 2, predmet: '', mnozstvo: null }),
          novaPolozka({ id: 'c', poradie: 3, predmet: 'Vaňa', zapocitana: false }),
          novaPolozka({ id: 'd', poradie: 4, predmet: 'Steny', vazba: 'xyz' }),
          novaPolozka({ id: 'e', poradie: 5, predmet: 'Biela', vazba: 'zla' }),
        ],
      }),
    )
    expect(u).toEqual([
      { kod: 'bezCeny', zavaznost: 'varovanie', sprava: 'Položka „Montáž kovania“ nemá cenu.', polozkaId: 'a' },
      { kod: 'bezMnozstva', zavaznost: 'varovanie', sprava: 'Položka „bez názvu“ nemá množstvo.', polozkaId: 'b' },
      { kod: 'mimoSuctu', zavaznost: 'varovanie', sprava: 'Položka „Vaňa“ je mimo súčtu – do ponuky sa nezapočíta.', polozkaId: 'c' },
      { kod: 'vazbaNeexistuje', zavaznost: 'chyba', sprava: 'Väzba na neexistujúcu výmeru „xyz“.', polozkaId: 'd', vymera: 'xyz' },
      { kod: 'bezMnozstva', zavaznost: 'varovanie', sprava: 'Položka „Steny“ nemá množstvo.', polozkaId: 'd' },
      {
        kod: 'chybaVymery',
        zavaznost: 'chyba',
        sprava: 'Výmera „zla“, na ktorú je množstvo naviazané, sa nedá vyhodnotiť: Za „/“ chýba číslo alebo výmera.',
        polozkaId: 'e',
        vymera: 'zla',
      },
      { kod: 'bezMnozstva', zavaznost: 'varovanie', sprava: 'Položka „Biela“ nemá množstvo.', polozkaId: 'e' },
    ])
  })

  it('prirážka pod minimom: položky own / fixed / list zvlášť, zdedené raz za modul', () => {
    const modul = novyModul({
      prirazka: '0.05',
      polozky: [
        novaPolozka({ id: 'i1' }),
        novaPolozka({ id: 'i2', poradie: 2 }),
        novaPolozka({ id: 'o', poradie: 3, predmet: 'Own', rezim: 'own', vlastnaPrirazka: '0.08' }),
        novaPolozka({ id: 'f', poradie: 4, predmet: 'Fixed', rezim: 'fixed', pevnaCena: '10.5' }),
        novaPolozka({ id: 'l', poradie: 5, predmet: 'List', rezim: 'list', cennikovaCena: '100', rabat: '0.15' }),
        novaPolozka({ id: 'n', poradie: 6, predmet: 'Nula', rezim: 'fixed', nakupMj: '0', pevnaCena: '5' }),
        novaPolozka({ id: 'm', poradie: 7, predmet: 'Mimo', rezim: 'own', vlastnaPrirazka: '0', zapocitana: false }),
      ],
    })
    expect(upozornenia(modul, '0.1').filter((u) => u.kod !== 'mimoSuctu')).toEqual([
      {
        kod: 'prirazkaPolozkyPodMinimom',
        zavaznost: 'varovanie',
        sprava: `Prirážka položky „Own“ je 8,0${NB}%, minimum je 10,0${NB}%.`,
        polozkaId: 'o',
      },
      {
        kod: 'prirazkaPolozkyPodMinimom',
        zavaznost: 'varovanie',
        sprava: `Prirážka položky „Fixed“ je 5,0${NB}%, minimum je 10,0${NB}%.`,
        polozkaId: 'f',
      },
      { kod: 'prirazkaModuluPodMinimom', zavaznost: 'varovanie', sprava: `Prirážka modulu je 5,0${NB}%, minimum je 10,0${NB}%.` },
    ])
    expect(upozornenia(modul, null).filter((u) => u.kod !== 'mimoSuctu')).toEqual([])
  })

  it('prirážka modulu sa nekontroluje, keď z neho žiadna nacenená položka nededí (Podlaha, Čalúnenie)', () => {
    const modul = novyModul({ prirazka: '0', polozky: [novaPolozka({ rezim: 'own', vlastnaPrirazka: '0.3' })] })
    expect(upozornenia(modul, '0.1')).toEqual([])
  })

  it('súčet splátok ≠ 100 % v module s započítanou položkou', () => {
    const polozky = [novaPolozka({ id: 'a', mnozstvo: '1', nakupMj: '10' })]
    expect(upozornenia(novyModul({ polozky, platby: [{ podiel: '0.9', udalost: 'x' }] }))).toEqual([
      { kod: 'sucetSplatok', zavaznost: 'chyba', sprava: 'Súčet splátok je 90 %, musí byť 100 %.' },
    ])
    // aj položka bez ceny a množstva sa fakturuje (doplní sa) – súčet splátok sa hlási
    expect(upozornenia(novyModul({ polozky: [novaPolozka({ id: 'b' })], platby: [] })).map((u) => u.kod)).toContain('sucetSplatok')
  })

  it('prázdny modul a modul iba s položkami mimo súčtu súčet splátok nehlási (nová prázdna zákazka)', () => {
    expect(upozornenia(novyModul({ platby: [] }))).toEqual([])
    expect(upozornenia(novyModul({ platby: [{ podiel: '0.5', udalost: 'x' }] }))).toEqual([])
    const mimo = novyModul({ polozky: [novaPolozka({ id: 'm', mnozstvo: '1', nakupMj: '10', zapocitana: false })], platby: [] })
    expect(upozornenia(mimo).map((u) => u.kod)).toEqual(['mimoSuctu'])
  })
})

describe('minimálna prirážka konfigurátora', () => {
  it('vlastné minimum konfigurátora má prednosť pred spoločným; neuvedené = bez kontroly', () => {
    const m = { spolocna: '0.1', moduly: { podlaha: '0.25' } }
    expect(minimumModulu(m, 'podlaha')).toBe('0.25')
    expect(minimumModulu(m, 'dvere')).toBe('0.1')
    expect(minimumModulu({ spolocna: null, moduly: { podlaha: '0.25' } }, 'dvere')).toBeNull()
    expect(minimumModulu('0.15', 'dvere')).toBe('0.15')
    expect(minimumModulu(null, 'dvere')).toBeNull()
    expect(minimumModulu(undefined, 'dvere')).toBeNull()
  })

  it('rovnaké minimá podľa hodnoty (nový objekt so serverom nemení obchod), poradie konfigurátorov nerozhoduje', () => {
    expect(rovnakeMinimum({ spolocna: '0.1', moduly: { a: '0.2', b: '0.3' } }, { spolocna: '0.1', moduly: { b: '0.3', a: '0.2' } })).toBe(true)
    expect(rovnakeMinimum({ spolocna: '0.1', moduly: { a: '0.2' } }, { spolocna: '0.1', moduly: { a: '0.25' } })).toBe(false)
    expect(rovnakeMinimum('0.1', '0.1')).toBe(true)
    expect(rovnakeMinimum(null, undefined)).toBe(true)
    expect(rovnakeMinimum('0.1', { spolocna: '0.1', moduly: {} })).toBe(false)
  })
})

describe('ceny „príklad“ v generovaných riadkoch', () => {
  const snimka = (priklad: boolean) => ({ nakupMj: '10', cennikovaCena: null, rabat: null, platnostOd: '2026-11-25', priklad })
  const konfig = {
    definiciaId: '00000000-0000-4000-8000-000000000000',
    dlazdice: {},
    vlastneVolby: {},
    vlastneDlazdice: [],
    prepisyCien: {},
    ceny: { a: snimka(true), b: snimka(false) },
  }
  const generovana = (id: string, katalog: string | null, x: Parameters<typeof novaPolozka>[0] = {}) =>
    novaPolozka({ id, poradie: id.charCodeAt(0), predmet: `Riadok ${id}`, nakupMj: '10', katalogPolozkaId: katalog, konfigKluc: `v:${id}`, ...x })

  it('jedno varovanie za modul so skokom na prvý riadok; prepis, ručná položka, iná položka a mimo súčtu sa nerátajú', () => {
    const m = novyModul({
      konfig,
      polozky: [
        generovana('p', 'a', { zapocitana: false }),
        generovana('q', 'a'),
        generovana('r', 'a', { rezim: 'fixed', pevnaCena: '12' }),
        generovana('s', 'b'),
        generovana('t', null),
        novaPolozka({ id: 'u', poradie: 99, predmet: 'Ručná', nakupMj: '10', katalogPolozkaId: 'a' }),
        generovana('w', 'a'),
      ],
    })
    expect(upozornenia(m).filter((u) => u.kod === 'cenaPriklad')).toEqual([{ kod: 'cenaPriklad', zavaznost: 'varovanie', sprava: `2${NB}položky majú cenu „príklad“ – overte ich.`, polozkaId: 'q' }])
    const jedna = novyModul({ konfig, polozky: [generovana('q', 'a')] })
    expect(upozornenia(jedna)).toEqual([{ kod: 'cenaPriklad', zavaznost: 'varovanie', sprava: `1${NB}položka má cenu „príklad“ – overte ju.`, polozkaId: 'q' }])
    const pat = novyModul({ konfig, polozky: ['a1', 'a2', 'a3', 'a4', 'a5'].map((id) => generovana(id, 'a')) })
    expect(upozornenia(pat)[0]?.sprava).toBe(`5${NB}položiek má cenu „príklad“ – overte ich.`)
    // bez príkladov a modul bez volieb
    expect(upozornenia(novyModul({ konfig, polozky: [generovana('s', 'b')] }))).toEqual([])
    expect(upozornenia(novyModul({ polozky: [generovana('q', 'a')] }))).toEqual([])
  })
})
