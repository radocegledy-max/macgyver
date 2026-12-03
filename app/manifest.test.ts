import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import manifest from './manifest'

describe('PWA manifest (app/manifest.ts)', () => {
  it('má platné PWA polia, farby Správcovia a existujúce PNG ikony (any + maskable)', () => {
    const m = manifest()
    expect(m.name).toBe('MacGyver – Konfigurátor stavieb')
    expect(m.short_name).toBe('MacGyver')
    expect(m.start_url).toBe('/')
    expect(m.display).toBe('standalone')
    expect(m.lang).toBe('sk')
    expect(m.background_color).toBe('#F6F6F9')
    expect(m.theme_color).toBe('#F8F8FA')

    const ikony = m.icons ?? []
    expect(ikony.some((i) => i.sizes === '192x192' && i.purpose === 'any')).toBe(true)
    expect(ikony.some((i) => i.sizes === '512x512' && i.purpose === 'any')).toBe(true)
    expect(ikony.some((i) => i.sizes === '192x192' && i.purpose === 'maskable')).toBe(true)
    expect(ikony.some((i) => i.sizes === '512x512' && i.purpose === 'maskable')).toBe(true)

    for (const ikona of ikony) {
      const cesta = resolve(process.cwd(), 'public', ikona.src.replace(/^\//, ''))
      expect(existsSync(cesta), `Chýba ikona ${ikona.src}`).toBe(true)
    }

    expect(existsSync(resolve(process.cwd(), 'public/sw.js'))).toBe(true)
    expect(existsSync(resolve(process.cwd(), 'app/apple-icon.png'))).toBe(true)
  })
})
