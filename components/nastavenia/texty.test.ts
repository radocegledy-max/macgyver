import { describe, expect, it } from 'vitest'
import { TEXT_PRIPOJENIA } from './texty'

describe('stav kľúča AI', () => {
  it('nikdy neukáže hodnotu kľúča – iba stav', () => {
    expect(TEXT_PRIPOJENIA).toEqual({ claude: 'nastavený', mock: 'testovacie odpovede (bez Claude API)', ziadny: 'nenastavený' })
  })
})
