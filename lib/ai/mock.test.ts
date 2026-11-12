import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { doplnZastupne, mockZoSuboru, type ScenarMocku } from './mock'
import { NAZVY_NASTROJOV } from './nastroje'

describe('mock API pre E2E', () => {
  it('zástupné id položky a sekcie sa doplnia z rozhovoru', () => {
    const rozhovor = '{"id":"s-1","nazov":"Práce obkladačské"} {"id":"p-9","sekciaId":"s-1","predmet":"Osadenie interiérových dverí"} {"id":"p-3","predmet":"Montáž (kovania)"}'
    expect(
      doplnZastupne({ a: '{{id:Osadenie interiérových dverí}}', b: ['{{sekcia:Práce obkladačské}}'], c: '{{id:Montáž (kovania)}}', d: '{{id:Nie je}}', e: 1 }, rozhovor),
    ).toEqual({ a: 'p-9', b: ['s-1'], c: 'p-3', d: '{{id:Nie je}}', e: 1 })
  })

  it('e2e/ai-mock.json: platné scenáre so známymi nástrojmi', () => {
    const subor = JSON.parse(readFileSync('e2e/ai-mock.json', 'utf8')) as { scenare: ScenarMocku[] }
    expect(subor.scenare.map((s) => s.ucel)).toEqual(expect.arrayContaining(['sprievodca', 'navrh_ceny', 'poradca']))
    for (const s of subor.scenare) for (const k of s.kroky) for (const n of k.nastroje ?? []) expect(NAZVY_NASTROJOV).toContain(n.nazov)
    expect(mockZoSuboru('e2e/ai-mock.json').druh).toBe('mock')
  })
})
