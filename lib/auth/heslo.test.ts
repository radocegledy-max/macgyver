import { describe, expect, it } from 'vitest'
import { vygenerujDocasneHeslo } from './heslo.ts'
import { MIN_DLZKA_HESLA } from './konfiguracia.ts'

describe('dočasné heslo', () => {
  it('má 4 skupiny po 4 znakoch bez zameniteľných znakov a je vždy iné', () => {
    const hesla = new Set(Array.from({ length: 200 }, () => vygenerujDocasneHeslo()))
    expect(hesla.size).toBe(200)
    for (const heslo of hesla) {
      expect(heslo).toMatch(/^[a-km-zA-HJ-NP-Z2-9]{4}(-[a-km-zA-HJ-NP-Z2-9]{4}){3}$/)
      expect(heslo.length).toBeGreaterThanOrEqual(MIN_DLZKA_HESLA)
    }
  })
})
