import { describe, expect, it } from 'vitest'
import { kdeZmena, osobyZoZaznamov } from './pritomnost'

/** Kde a kto pred chvíľou zákazku upravoval – z riadkov histórie zmien (kolo k23 a-A3). */
describe('miesto zmeny a ľudia z histórie', () => {
  const modulRiadku = new Map([['p-1', 'okna']])
  const z = (entita: string, entitaId: string, pole: string | null = null) => ({ entita, entitaId, pole })

  it('konfigurátor (modul, voľby, položka, sekcia), Výmery, Ponuka, údaje zákazky; inak bez miesta', () => {
    expect(
      [
        z('modul', 'elektroinstalacia', 'prirazka'),
        z('konfig', 'svietidla/plafoniera', 'dlazdica'),
        z('konfig', 'svietidla', 'definiciaId'),
        z('polozka', 'p-1', 'mnozstvo'),
        z('sekcia', 'p-1', 'nazov'),
        z('polozka', 'zmazana', null),
        z('modul', 'neznamy', null),
        z('miestnost', 'm1', 'dlzka'),
        z('vymera', 'steny', 'hodnota'),
        z('verzia', 'v', 'sadzbaDph'),
        z('verzia', 'v', 'prenesenieDanovejPovinnosti'),
        z('verzia', 'v', null),
        z('zakazka', 'z', 'nazov'),
        z('dodavatel', 'd', null),
      ].map((x) => kdeZmena(x, modulRiadku)),
    ).toEqual(['Elektroinštalácia', 'Svietidlá', 'Svietidlá', 'Okná', 'Okná', null, null, 'Výmery', 'Výmery', 'Ponuka', 'Ponuka', null, 'údaje zákazky', null])
  })

  it('každý človek raz s miestom svojej poslednej zmeny (najnovší prvý), najviac traja', () => {
    const r = (ktoId: string, meno: string, entita: string, entitaId: string) => ({ ktoId, meno, entita, entitaId, pole: null })
    expect(
      osobyZoZaznamov(
        [r('a', 'Ana', 'vymera', 's'), r('b', 'Bea', 'modul', 'okna'), r('a', 'Ana', 'modul', 'okna'), r('c', 'Cyril', 'zakazka', 'z'), r('d', 'Dana', 'modul', 'okna')],
        modulRiadku,
      ),
    ).toEqual([
      { meno: 'Ana', kde: 'Výmery' },
      { meno: 'Bea', kde: 'Okná' },
      { meno: 'Cyril', kde: 'údaje zákazky' },
    ])
  })
})
