import { describe, expect, it } from 'vitest'
import { COOKIE_TEMA, SKRIPT_TEMY, cookieTemy, jeTema, temaZCookie, vyriesTemu, type Tema } from './tema'

/** Spustí inline skript proti falošnému dokumentu a vráti nastavený data-theme. */
function spustiSkript({ cookie, systemTmavy, bezMatchMedia = false }: { cookie: string; systemTmavy: boolean; bezMatchMedia?: boolean }) {
  const atributy = new Map<string, string>()
  const document = {
    cookie,
    documentElement: { setAttribute: (meno: string, hodnota: string) => atributy.set(meno, hodnota) },
  }
  const window = bezMatchMedia
    ? {}
    : { matchMedia: (dotaz: string) => ({ matches: dotaz === '(prefers-color-scheme: dark)' && systemTmavy }) }
  new Function('document', 'window', SKRIPT_TEMY)(document, window)
  return atributy.get('data-theme')
}

describe('inline skript témy', () => {
  it.each<[string, boolean, Tema]>([
    ['', false, 'light'],
    ['', true, 'dark'],
    [`${COOKIE_TEMA}=dark`, false, 'dark'],
    [`${COOKIE_TEMA}=light`, true, 'light'],
    [`ine=1; ${COOKIE_TEMA}=dark; dalsie=2`, false, 'dark'],
    [`${COOKIE_TEMA}=modra`, true, 'dark'], // neplatná hodnota = podľa systému
    [`moja${COOKIE_TEMA}=dark`, false, 'light'], // iná cookie s podobným menom
  ])('cookie „%s“, systém tmavý %s → %s', (cookie, systemTmavy, ocakavana) => {
    expect(spustiSkript({ cookie, systemTmavy })).toBe(ocakavana)
  })

  it('bez matchMedia nastaví svetlú', () => {
    expect(spustiSkript({ cookie: '', systemTmavy: true, bezMatchMedia: true })).toBe('light')
  })

  it('pri chybe nezhodí stránku', () => {
    expect(() => new Function('document', 'window', SKRIPT_TEMY)(undefined, undefined)).not.toThrow()
  })
})

describe('pomocné funkcie témy', () => {
  it('jeTema a temaZCookie prijmú iba light / dark', () => {
    expect(jeTema('light')).toBe(true)
    expect(jeTema('dark')).toBe(true)
    expect(jeTema('system')).toBe(false)
    expect(temaZCookie('dark')).toBe('dark')
    expect(temaZCookie(undefined)).toBeNull()
    expect(temaZCookie('Dark')).toBeNull()
  })

  it('vyriesTemu: voľba má prednosť pred systémom', () => {
    expect(vyriesTemu('system', true)).toBe('dark')
    expect(vyriesTemu('system', false)).toBe('light')
    expect(vyriesTemu('light', true)).toBe('light')
    expect(vyriesTemu('dark', false)).toBe('dark')
  })

  it('cookieTemy uloží voľbu na rok a „system“ cookie zmaže', () => {
    expect(cookieTemy('dark', false)).toBe(`${COOKIE_TEMA}=dark; Max-Age=31536000; Path=/; SameSite=Lax`)
    expect(cookieTemy('light', true)).toBe(`${COOKIE_TEMA}=light; Max-Age=31536000; Path=/; SameSite=Lax; Secure`)
    expect(cookieTemy('system', true)).toBe(`${COOKIE_TEMA}=; Max-Age=0; Path=/; SameSite=Lax; Secure`)
  })
})
