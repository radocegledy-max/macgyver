import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Náhľad pre klienta je papier (kolo k23 b-C8): v tmavom režime blok `[data-theme="dark"] [data-papier]` v app/globals.css
 * vráti dokumentu svetlé tokeny – každý token, ktorý tma mení, a s tou istou hodnotou ako svetlý `@theme`.
 */
const css = readFileSync(new URL('../../app/globals.css', import.meta.url), 'utf8')

function blok(zaciatok: string): Map<string, string> {
  const i = css.indexOf(`${zaciatok} {`)
  if (i < 0) throw new Error(`Blok ${zaciatok} sa nenašiel.`)
  const telo = css.slice(i, css.indexOf('\n  }', i))
  return new Map([...telo.matchAll(/(--color-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1] ?? '', (m[2] ?? '').trim()]))
}

describe('papier v tmavom režime', () => {
  it('každý token tmy má na papieri svetlú hodnotu z @theme', () => {
    const svetle = blok('@theme static')
    const tma = blok('  [data-theme="dark"]')
    const papier = blok('[data-theme="dark"] [data-papier]')
    expect(tma.size).toBeGreaterThan(20)
    for (const k of tma.keys()) expect([k, papier.get(k)]).toEqual([k, svetle.get(k)])
    expect(papier.size).toBe(tma.size)
  })
})
