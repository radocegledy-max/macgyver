import { describe, expect, it } from 'vitest'
import { vygenerujNonce, zostavCsp } from './csp.ts'
import { doveryhodnePovody, povodJeDoveryhodny } from './povod.ts'

describe('CSP', () => {
  it('produkcia: skripty iba s nonce, žiadne cudzie domény, WebGL/blob/data povolené', () => {
    const csp = zostavCsp({ nonce: 'abc123', vyvoj: false, https: true })
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'")
    expect(csp).not.toContain('unsafe-eval')
    expect(csp).toContain("style-src 'self' 'nonce-abc123'")
    expect(csp).toContain("img-src 'self' blob: data:")
    expect(csp).toContain("worker-src 'self' blob:")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("frame-ancestors 'self'")
    expect(csp).toContain('upgrade-insecure-requests')
    expect(csp).not.toMatch(/https?:\/\//)
  })

  it('vývoj: unsafe-eval a websocket pre next dev, bez upgrade cez HTTP', () => {
    const csp = zostavCsp({ nonce: 'n', vyvoj: true, https: false })
    expect(csp).toContain("'unsafe-eval'")
    expect(csp).toContain('ws:')
    expect(csp).not.toContain('upgrade-insecure-requests')
  })

  it('nonce je náhodný base64 (128 bitov)', () => {
    const a = vygenerujNonce()
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/)
    expect(vygenerujNonce()).not.toBe(a)
  })
})

describe('kontrola pôvodu (CSRF)', () => {
  const povody = doveryhodnePovody({ APP_URL: 'https://rozpocet.example', BETTER_AUTH_URL: 'https://rozpocet.example/' })

  it('GET prejde vždy, POST iba z vlastného pôvodu', () => {
    expect(povodJeDoveryhodny('GET', new Headers({ origin: 'https://zly.example' }), povody)).toBe(true)
    expect(povodJeDoveryhodny('POST', new Headers({ origin: 'https://rozpocet.example' }), povody)).toBe(true)
    expect(povodJeDoveryhodny('POST', new Headers({ origin: 'https://zly.example' }), povody)).toBe(false)
    expect(povodJeDoveryhodny('POST', new Headers({ origin: 'null' }), povody)).toBe(false)
    expect(povodJeDoveryhodny('DELETE', new Headers({ origin: 'http://rozpocet.example' }), povody)).toBe(false)
  })

  it('bez Origin rozhoduje Sec-Fetch-Site; bez oboch (curl) prejde', () => {
    expect(povodJeDoveryhodny('POST', new Headers({ 'sec-fetch-site': 'cross-site' }), povody)).toBe(false)
    expect(povodJeDoveryhodny('POST', new Headers({ 'sec-fetch-site': 'same-origin' }), povody)).toBe(true)
    expect(povodJeDoveryhodny('POST', new Headers(), povody)).toBe(true)
  })

  it('vo vývoji je dôveryhodný aj vlastný pôvod požiadavky', () => {
    const vyvoj = doveryhodnePovody({ NODE_ENV: 'development', APP_URL: 'https://rozpocet.example' }, 'http://127.0.0.1:3322')
    expect(vyvoj.has('http://127.0.0.1:3322')).toBe(true)
    const produkcia = doveryhodnePovody({ NODE_ENV: 'production', APP_URL: 'https://rozpocet.example' }, 'http://127.0.0.1:3322')
    expect(produkcia.has('http://127.0.0.1:3322')).toBe(false)
  })
})
