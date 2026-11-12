import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { MODULY } from '@/lib/moduly'

import { doplnZastupne, mockZoSuboru, vyberScenar, type ScenarMocku } from './mock'
import { NAZVY_NASTROJOV } from './nastroje'
import { POKYNY } from './prompty'

const SUBOR = (JSON.parse(readFileSync('e2e/ai-mock.json', 'utf8')) as { scenare: ScenarMocku[] }).scenare
const kodScenara = (s: ScenarMocku | undefined) =>
  [s?.obsahuje ?? []].flat().map((t) => /^\(kód pre nástroje: ([a-z0-9-]+)\)$/.exec(t)?.[1]).find((x) => x !== undefined) ?? null

describe('mock API pre E2E', () => {
  it('zástupné id položky a sekcie sa doplnia z rozhovoru', () => {
    const rozhovor = '{"id":"s-1","nazov":"Práce obkladačské"} {"id":"p-9","sekciaId":"s-1","predmet":"Osadenie interiérových dverí"} {"id":"p-3","predmet":"Montáž (kovania)"}'
    expect(
      doplnZastupne({ a: '{{id:Osadenie interiérových dverí}}', b: ['{{sekcia:Práce obkladačské}}'], c: '{{id:Montáž (kovania)}}', d: '{{id:Nie je}}', e: 1 }, rozhovor),
    ).toEqual({ a: 'p-9', b: ['s-1'], c: 'p-3', d: '{{id:Nie je}}', e: 1 })
  })

  it('rovnaký predmet viac položiek (moduly 2 – 18): „#n“ je n-tá iná položka; opakovanie tej istej sa nepočíta', () => {
    const z = (id: string, sekcia: string) => `{"id":"${id}","sekciaId":"${sekcia}","predmet":"ZÁRUBŇA OBLÔŽKOVÁ"}`
    const rozhovor = `${z('z-1', 's-2')} ${z('z-2', 's-3')} {"id":"s-2","nazov":"Interiérové dvere"} {"id":"s-3","nazov":"Interiérové dvere"} ${z('z-1', 's-2')} ${z('z-3', 's-4')}`
    expect(
      doplnZastupne(
        ['{{id:ZÁRUBŇA OBLÔŽKOVÁ}}', '{{id:ZÁRUBŇA OBLÔŽKOVÁ#2}}', '{{id:ZÁRUBŇA OBLÔŽKOVÁ#3}}', '{{id:ZÁRUBŇA OBLÔŽKOVÁ#4}}', '{{sekcia:Interiérové dvere#2}}'],
        rozhovor,
      ),
    ).toEqual(['z-1', 'z-2', 'z-3', '{{id:ZÁRUBŇA OBLÔŽKOVÁ#4}}', 's-3'])
  })

  it('e2e/ai-mock.json: platné scenáre so známymi nástrojmi', () => {
    const subor = JSON.parse(readFileSync('e2e/ai-mock.json', 'utf8')) as { scenare: ScenarMocku[] }
    expect(subor.scenare.map((s) => s.ucel)).toEqual(expect.arrayContaining(['sprievodca', 'navrh_ceny', 'poradca']))
    for (const s of subor.scenare) for (const k of s.kroky) for (const n of k.nastroje ?? []) expect(NAZVY_NASTROJOV).toContain(n.nazov)
    expect(mockZoSuboru('e2e/ai-mock.json').druh).toBe('mock')
  })

  it('„obsahuje“ ako zoznam: musia sedieť všetky texty (konfigurátor aj príkaz)', () => {
    const scenare: ScenarMocku[] = [
      { ucel: 'poradca', obsahuje: ['(kód pre nástroje: dvere)', '<prikaz>pridaj kľučku'], kroky: [{ text: 'dvere' }] },
      { ucel: 'poradca', obsahuje: '', kroky: [{ text: 'všeobecný' }] },
    ]
    expect(vyberScenar(scenare, 'poradca', 'Úloha … (kód pre nástroje: dvere) … <prikaz>pridaj kľučku</prikaz>')?.kroky[0]?.text).toBe('dvere')
    expect(vyberScenar(scenare, 'poradca', 'Úloha … (kód pre nástroje: podlaha) … <prikaz>pridaj kľučku</prikaz>')?.kroky[0]?.text).toBe('všeobecný')
    expect(vyberScenar(scenare, 'navrh_ceny', 'čokoľvek')).toBeUndefined()
  })

  it('e2e/ai-mock.json: scenár napísaný pre konfigurátor sa chytí iba v ňom; v ostatných moduloch neutrálny scenár účelu', () => {
    const prva = (ucel: 'navrh_ceny' | 'suvislosti' | 'poradca', kod: string, prikaz = '') => `${POKYNY[ucel](kod)}\n\n…${prikaz ? `<prikaz>${prikaz}</prikaz>` : ''}`
    for (const { kod } of MODULY) {
      for (const ucel of ['navrh_ceny', 'suvislosti', 'poradca'] as const) {
        const s = vyberScenar(SUBOR, ucel, prva(ucel, kod, 'urob niečo'))
        expect(s, `${ucel} v ${kod}`).toBeDefined()
        // buď scenár presne tohto konfigurátora, alebo neutrálny (bez podmienky)
        if (s?.obsahuje !== undefined) expect(kodScenara(s), `${ucel} v ${kod}`).toBe(kod)
      }
      // príkazy z E2E Stavby a Svietidiel sa v inom module nechytia
      for (const [prikaz, domov] of [['pridaj hydroizoláciu do sprchového kúta', 'stavba-praca'], ['pridaj montáž LED pásu', 'svietidla']] as const) {
        const s = vyberScenar(SUBOR, 'poradca', prva('poradca', kod, prikaz))
        expect(s?.kroky.some((k) => (k.nastroje?.length ?? 0) > 0), `${prikaz} v ${kod}`).toBe(kod === domov)
      }
    }
    // neutrálne scenáre: bez nástrojov (nič nenavrhnú) a bez textov Stavby
    for (const s of SUBOR.filter((x) => x.ucel !== 'sprievodca' && x.obsahuje === undefined)) {
      expect(s.kroky.every((k) => k.nastroje === undefined && !/stavb|9 000|penetr|hydroiz/i.test(k.text ?? '')), JSON.stringify(s)).toBe(true)
    }
  })
})
