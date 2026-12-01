import { describe, expect, it } from 'vitest'
import { adresaDatabazy, nazovDatabazy, overTestovaciuDatabazu, vyzadujeSsl } from './klient.ts'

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

  it('TLS sa zapne automaticky pre vzdialenú DB (Supabase), nie pre localhost', () => {
    expect(vyzadujeSsl(OSTRA)).toBe(false)
    expect(vyzadujeSsl('postgres://u:h@localhost:5432/db')).toBe(false)
    expect(vyzadujeSsl('postgresql://postgres.ref:heslo@aws-0-eu-central-1.pooler.supabase.com:5432/postgres')).toBe(true)
    expect(vyzadujeSsl('postgresql://postgres.ref:heslo@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?sslmode=disable')).toBe(false)
    expect(vyzadujeSsl('postgres://u:h@127.0.0.1:5432/db?sslmode=require')).toBe(true)
  })
})
