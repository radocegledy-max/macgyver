import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/data/ukladanie', () => ({ ulozDavku: async () => ({ ok: true, verzie: {} }) }))

const { ulozit } = await import('./transport')
const { ulozDavku } = await import('@/lib/data/ukladanie')

describe('transport ukladania', () => {
  it('obchod ukladá cez server action dátovej vrstvy', () => {
    expect(ulozit).toBe(ulozDavku)
  })
})
