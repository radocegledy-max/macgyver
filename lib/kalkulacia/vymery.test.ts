import { describe, expect, it } from 'vitest'

import { NB } from './format'
import type { Vymera } from './typy'
import { rozoberVyraz, tokenizujVyraz, vyhodnotVymery, vyhodnotVyraz, zavisiOd, zavislostiVyrazu } from './vymery'

const vym = (kod: string, poradie: number, hodnota: string | null, vyraz: string | null = null): Vymera => ({
  kod,
  nazov: kod.toUpperCase(),
  mj: 'm2',
  poradie,
  hodnota,
  vyraz,
})

const VZOR: Vymera[] = [
  vym('steny', 1, '72.8'),
  vym('stropy', 2, '36'),
  vym('podlaha_laminat', 3, '30.24'),
  vym('dlazba', 4, '6.4'),
  vym('podlahy_spolu', 5, null, 'podlaha_laminat + dlazba'),
  vym('malba_zelena', 8, '13.2'),
  vym('malba_biela', 9, null, 'steny + stropy − malba_zelena'),
]

/** chyba rozboru výrazu (alebo test zlyhá) */
function chybaRozboru(text: string) {
  const r = rozoberVyraz(text)
  if (r.ok) throw new Error(`výraz „${text}“ sa rozobral bez chyby`)
  return r.chyba
}

function hodnota(text: string, hodnoty: Record<string, string | null> = {}) {
  const r = vyhodnotVyraz(text, hodnoty)
  if (!r.ok) throw new Error(r.chyba.sprava)
  return r.hodnota
}

describe('tokenizácia a závislosti', () => {
  it('rozloží výraz na tokeny s pozíciami (Unicode − a ×, čiarka aj bodka, pevná medzera)', () => {
    const { tokeny, chyba } = tokenizujVyraz(`(steny + stropy)${NB}− 2,5 × malba_zelena / 1.5`)
    expect(chyba).toBeNull()
    expect(tokeny).toEqual([
      { typ: 'zatvorka', znak: '(', od: 0, do: 1 },
      { typ: 'vymera', kod: 'steny', od: 1, do: 6 },
      { typ: 'operator', znak: '+', text: '+', od: 7, do: 8 },
      { typ: 'vymera', kod: 'stropy', od: 9, do: 15 },
      { typ: 'zatvorka', znak: ')', od: 15, do: 16 },
      { typ: 'operator', znak: '-', text: '−', od: 17, do: 18 },
      { typ: 'cislo', text: '2,5', hodnota: '2.5', od: 19, do: 22 },
      { typ: 'operator', znak: '*', text: '×', od: 23, do: 24 },
      { typ: 'vymera', kod: 'malba_zelena', od: 25, do: 37 },
      { typ: 'operator', znak: '/', text: '/', od: 38, do: 39 },
      { typ: 'cislo', text: '1.5', hodnota: '1.5', od: 40, do: 43 },
    ])
  })

  it('závislosti v poradí výskytu bez opakovania, aj keď je ďalej chyba', () => {
    expect(zavislostiVyrazu('steny + stropy - steny * 2')).toEqual(['steny', 'stropy'])
    expect(zavislostiVyrazu('steny + # + stropy')).toEqual(['steny'])
    expect(zavislostiVyrazu('2 * 3')).toEqual([])
  })
})

describe('syntaktické chyby – slovenská hláška a pozícia', () => {
  it.each([
    ['', 'prazdny', 'Výraz je prázdny.', null, 0],
    ['   ', 'prazdny', 'Výraz je prázdny.', null, 0],
    ['steny + #', 'syntax', 'Neočakávaný znak „#“.', 8, 1],
    ['1,2,3', 'syntax', 'Neplatné číslo „1,2,3“.', 0, 5],
    ['steny * 5.', 'syntax', 'Neplatné číslo „5.“.', 8, 2],
    ['Steny + 1', 'syntax', 'Neplatný kód výmery „Steny“ – kód smie obsahovať iba malé písmená bez diakritiky, číslice a podčiarkovník.', 0, 5],
    ['plocha_š', 'syntax', 'Neplatný kód výmery „plocha_š“ – kód smie obsahovať iba malé písmená bez diakritiky, číslice a podčiarkovník.', 0, 8],
    ['steny +', 'syntax', 'Za „+“ chýba číslo alebo výmera.', 6, 1],
    ['2 * (', 'syntax', 'Za „(“ chýba číslo alebo výmera.', 4, 1],
    ['* 2', 'syntax', 'Pred operátorom „*“ chýba číslo alebo výmera.', 0, 1],
    ['2 × / 3', 'syntax', 'Pred operátorom „/“ chýba číslo alebo výmera.', 4, 1],
    ['()', 'syntax', 'Zátvorky sú prázdne.', 1, 1],
    [')', 'syntax', 'Pred pravou zátvorkou „)“ chýba číslo alebo výmera.', 0, 1],
    ['(2 + )', 'syntax', 'Pred pravou zátvorkou „)“ chýba číslo alebo výmera.', 5, 1],
    ['(2 + 3', 'syntax', 'Chýba pravá zátvorka „)“.', 0, 1],
    ['(2 + 3 4', 'syntax', 'Chýba pravá zátvorka „)“.', 0, 1],
    ['2 + 3)', 'syntax', 'Nadbytočná pravá zátvorka „)“.', 5, 1],
    ['2 3', 'syntax', 'Medzi „2“ a „3“ chýba operátor.', 2, 1],
    ['steny (2)', 'syntax', 'Medzi „steny“ a „(“ chýba operátor.', 6, 1],
    ['(2) stropy', 'syntax', 'Medzi „)“ a „stropy“ chýba operátor.', 4, 6],
  ])('„%s“', (text, kod, sprava, pozicia, dlzka) => {
    expect(chybaRozboru(text)).toEqual({ kod, sprava, pozicia, dlzka })
  })
})

describe('vyhodnotenie výrazu', () => {
  it('priorita, asociativita, zátvorky, unárne mínus, čiarka aj bodka', () => {
    expect(hodnota('1 + 2 * 3')).toBe('7')
    expect(hodnota('(1 + 2) * 3')).toBe('9')
    expect(hodnota('10 - 2 - 3')).toBe('5')
    expect(hodnota('8 / 2 / 2')).toBe('2')
    expect(hodnota('10 / 4')).toBe('2.5')
    expect(hodnota('-2 * -3')).toBe('6')
    expect(hodnota('--2')).toBe('2')
    expect(hodnota('2,5 + 0.5')).toBe('3')
    expect(hodnota('1 - 1')).toBe('0')
    expect(hodnota('steny + stropy - malba_zelena', { steny: '72.8', stropy: '36', malba_zelena: '13.2' })).toBe('95.6')
    expect(hodnota('-steny', { steny: '72.8' })).toBe('-72.8')
    expect(hodnota('1 / 3')).toBe('0.' + '3'.repeat(60))
  })

  it('chyby vyhodnotenia: neznáma výmera, bez hodnoty, delenie nulou, aj vnútri operácií', () => {
    const chyba = (text: string, hodnoty: Record<string, string | null> = {}) => {
      const r = vyhodnotVyraz(text, hodnoty)
      return r.ok ? null : r.chyba
    }
    expect(chyba('steny + 1')).toEqual({ kod: 'neznamaVymera', sprava: 'Neznáma výmera „steny“.', pozicia: 0, dlzka: 5, vymera: 'steny' })
    expect(chyba('1 + steny', { steny: null })).toEqual({
      kod: 'bezHodnoty',
      sprava: 'Výmera „steny“ nemá zadanú hodnotu.',
      pozicia: 4,
      dlzka: 5,
      vymera: 'steny',
    })
    expect(chyba('steny / (stropy - 36)', { steny: '72.8', stropy: '36' })).toEqual({
      kod: 'delenieNulou',
      sprava: 'Delenie nulou.',
      pozicia: 6,
      dlzka: 1,
    })
    expect(chyba('-xyz')?.kod).toBe('neznamaVymera')
    expect(chyba('2 * (1 + 2')?.kod).toBe('syntax')
    // „constructor“ nie je výmera, hoci je to vlastnosť objektu
    expect(chyba('constructor')?.kod).toBe('neznamaVymera')
  })
})

describe('výmery zákazky', () => {
  it('vzor: zadané a odvodené výmery (Podlahy spolu 36,64; Maľba biela 95,6) a závislosti', () => {
    const v = vyhodnotVymery(VZOR)
    expect(v.chyby).toEqual([])
    expect(v.hodnoty).toEqual({
      steny: '72.8',
      stropy: '36',
      podlaha_laminat: '30.24',
      dlazba: '6.4',
      podlahy_spolu: '36.64',
      malba_zelena: '13.2',
      malba_biela: '95.6',
    })
    expect(v.vymery.malba_biela).toEqual({
      kod: 'malba_biela',
      odvodena: true,
      hodnota: '95.6',
      zavislosti: ['steny', 'stropy', 'malba_zelena'],
      chyba: null,
    })
    expect(v.vymery.steny).toEqual({ kod: 'steny', odvodena: false, hodnota: '72.8', zavislosti: [], chyba: null })
  })

  it('odvodená z odvodenej, bez ohľadu na poradie; zadaná bez hodnoty', () => {
    const v = vyhodnotVymery([vym('a', 1, null, 'b * 2'), vym('b', 2, null, 'c + 1'), vym('c', 3, '1.5'), vym('d', 4, null)])
    expect(v.hodnoty).toEqual({ a: '5', b: '2.5', c: '1.5', d: null })
    expect(v.chyby).toEqual([])
  })

  it('chyby: neznáma výmera, bez hodnoty, syntax, prázdny výraz, chyba závislosti, delenie nulou', () => {
    const v = vyhodnotVymery([
      vym('a', 1, null, 'xyz + 1'),
      vym('b', 2, null),
      vym('c', 3, null, 'b * 2'),
      vym('d', 4, null, '2 +'),
      vym('e', 5, null, ''),
      vym('f', 6, null, 'd + 1'),
      vym('g', 7, '0'),
      vym('h', 8, null, '1 / g'),
    ])
    expect(v.hodnoty).toEqual({ a: null, b: null, c: null, d: null, e: null, f: null, g: '0', h: null })
    expect(v.chyby.map((x) => [x.kod, x.chyba.kod, x.chyba.sprava])).toEqual([
      ['a', 'neznamaVymera', 'Neznáma výmera „xyz“.'],
      ['c', 'bezHodnoty', 'Výmera „B“ nemá zadanú hodnotu.'],
      ['d', 'syntax', 'Za „+“ chýba číslo alebo výmera.'],
      ['e', 'prazdny', 'Výraz je prázdny.'],
      ['f', 'chybaZavislosti', 'Výmera „D“ sa nedá vyhodnotiť.'],
      ['h', 'delenieNulou', 'Delenie nulou.'],
    ])
    expect(v.vymery.f?.chyba).toMatchObject({ pozicia: 0, dlzka: 1, vymera: 'd' })
  })

  it('cyklus: všetky výmery cyklu majú chybu s cestou, závislá mimo cyklu „nedá sa vyhodnotiť“', () => {
    const v = vyhodnotVymery([vym('a', 1, null, 'b + 1'), vym('b', 2, null, '2 * a'), vym('c', 3, null, 'a'), vym('s', 4, null, 's + 1')])
    expect(v.vymery.a?.chyba).toEqual({
      kod: 'cyklus',
      sprava: 'Cyklická závislosť: A → B → A.',
      pozicia: 0,
      dlzka: 1,
      vymera: 'b',
      cesta: ['a', 'b', 'a'],
    })
    expect(v.vymery.b?.chyba).toEqual({
      kod: 'cyklus',
      sprava: 'Cyklická závislosť: A → B → A.',
      pozicia: 4,
      dlzka: 1,
      vymera: 'a',
      cesta: ['a', 'b', 'a'],
    })
    expect(v.vymery.c?.chyba?.kod).toBe('chybaZavislosti')
    expect(v.vymery.s?.chyba).toMatchObject({ kod: 'cyklus', sprava: 'Cyklická závislosť: S → S.', cesta: ['s', 's'] })
    expect(v.hodnoty).toEqual({ a: null, b: null, c: null, s: null })
  })

  it('zavisiOd: priamo, cez odvodenú výmeru, neznámy kód aj cyklus', () => {
    const v = vyhodnotVymery([...VZOR, vym('x', 10, null, 'malba_biela * 2'), vym('p', 11, null, 'q'), vym('q', 12, null, 'p')])
    expect(zavisiOd(v, 'malba_biela', 'steny')).toBe(true)
    expect(zavisiOd(v, 'x', 'stropy')).toBe(true)
    expect(zavisiOd(v, 'x', 'dlazba')).toBe(false)
    expect(zavisiOd(v, 'podlahy_spolu', 'dlazba')).toBe(true)
    expect(zavisiOd(v, 'steny', 'steny')).toBe(true)
    expect(zavisiOd(v, 'neznama', 'steny')).toBe(false)
    expect(zavisiOd(v, 'p', 'steny')).toBe(false)
  })
})
