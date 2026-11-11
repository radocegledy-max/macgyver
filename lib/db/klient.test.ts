import { describe, expect, it } from 'vitest'
import { adresaDatabazy, nazovDatabazy, overTestovaciuDatabazu } from './klient.ts'

const OSTRA = 'postgres://u:h@127.0.0.1:5432/macguyver'
const TESTOVACIA = 'postgres://u:h@127.0.0.1:5432/macguyver_test'

describe('výber databázy', () => {
  it('vývoj a testy idú vždy na testovaciu databázu, produkcia na ostrú', () => {
    const env = { DATABASE_URL: OSTRA, DATABASE_URL_TEST: TESTOVACIA }
    expect(adresaDatabazy({ ...env, NODE_ENV: 'development' })).toBe(TESTOVACIA)
    expect(adresaDatabazy({ ...env, NODE_ENV: 'test' })).toBe(TESTOVACIA)
    expect(adresaDatabazy({ ...env, NODE_ENV: 'production' })).toBe(OSTRA)
    expect(() => adresaDatabazy({ DATABASE_URL: OSTRA, NODE_ENV: 'test' })).toThrow(/DATABASE_URL_TEST/)
  })

  it('mazať smie iba databázu s názvom …_test', () => {
    expect(nazovDatabazy(TESTOVACIA)).toBe('macguyver_test')
    expect(() => overTestovaciuDatabazu(TESTOVACIA)).not.toThrow()
    expect(() => overTestovaciuDatabazu(OSTRA)).toThrow(/nie je testovacia/)
  })
})
