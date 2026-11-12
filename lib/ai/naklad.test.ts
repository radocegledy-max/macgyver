import { describe, expect, it } from 'vitest'

import { cennikModelu, nakladVolania, tokenyDoLimitu, tokenyZUsage } from './naklad'
import { CENNIK_NEZNAMEHO, modelZProstredia, PREDVOLENY_MODEL } from './konfiguracia'

describe('náklad volania z cenníka (decimal.js)', () => {
  it('Sonnet 5.5: vstup, výstup, čítanie a zápis cache 5 min / 1 h', () => {
    const usage = {
      input_tokens: 1_000,
      output_tokens: 500,
      cache_read_input_tokens: 10_000,
      cache_creation_input_tokens: 3_000,
      cache_creation: { ephemeral_5m_input_tokens: 2_000, ephemeral_1h_input_tokens: 1_000 },
    }
    // 1000×2 + 500×10 + 10000×0.1 + 2000×2.5 + 1000×4 = 2000 + 5000 + 1000 + 5000 + 4000 = 17000 / 1e6
    expect(nakladVolania(usage, 'claude-sonnet-5-5')).toBe('0.017')
    expect(tokenyZUsage(usage)).toEqual({ vstup: 1000, vystup: 500, cacheCitanie: 10000, cacheZapis: 3000, cacheZapis1h: 1000 })
    expect(tokenyDoLimitu(tokenyZUsage(usage))).toBe(14_500)
  })

  it('Haiku 5.5 má vyššie ceny nad 100 000 tokenov promptu; neznámy model najdrahším cenníkom', () => {
    expect(cennikModelu('claude-haiku-5-5', 100_000).vstup).toBe('0.1')
    expect(cennikModelu('claude-haiku-5-5', 100_001).vstup).toBe('0.5')
    expect(cennikModelu('neznamy', 1)).toBe(CENNIK_NEZNAMEHO)
    expect(nakladVolania({ input_tokens: 1, output_tokens: 0 }, 'claude-haiku-5-5')).toBe('0.000001')
  })

  it('záložný model: každá iterácia svojím cenníkom; chýbajúce polia = 0', () => {
    const usage = {
      input_tokens: 0,
      output_tokens: 0,
      iterations: [
        { type: 'message', model: 'claude-sonnet-5-5', input_tokens: 1000, output_tokens: 0 },
        { type: 'fallback_message', model: 'claude-sonnet-5', input_tokens: 1000, output_tokens: 1000 },
      ],
    }
    expect(nakladVolania(usage, 'claude-sonnet-5-5')).toBe('0.014')
    expect(tokenyZUsage({ input_tokens: 5, output_tokens: 1, cache_read_input_tokens: null })).toMatchObject({ cacheCitanie: 0, cacheZapis: 0 })
  })

  it('model z prostredia, predvolene claude-sonnet-5-5', () => {
    expect(modelZProstredia({})).toBe(PREDVOLENY_MODEL)
    expect(modelZProstredia({ ANTHROPIC_MODEL: ' claude-opus-5-5 ' })).toBe('claude-opus-5-5')
  })
})
