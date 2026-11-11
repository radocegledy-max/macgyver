import { describe, expect, it, vi } from 'vitest'
import { PRIORITA_ESC, registrujEsc, spracujEsc, vyberZaznam, type UdalostKlavesu } from './esc'

function udalost(key: string, zmena: Partial<UdalostKlavesu> = {}) {
  const u = { key, defaultPrevented: false, isComposing: false, preventDefault: vi.fn(), ...zmena }
  return u
}

describe('vyberZaznam', () => {
  it('najvyššia priorita, pri zhode neskôr zaregistrovaný', () => {
    expect(vyberZaznam([])).toBeUndefined()
    const z = [
      { priorita: 10, poradie: 1 },
      { priorita: 30, poradie: 2 },
      { priorita: 30, poradie: 3 },
      { priorita: 20, poradie: 4 },
    ]
    expect(vyberZaznam(z)).toBe(z[2])
  })
})

describe('spracujEsc – poradie zatvárania §5.9', () => {
  it('zavrie iba prvok s najvyššou prioritou a potom ďalší', () => {
    const poradie: string[] = []
    const zrusModul = registrujEsc(PRIORITA_ESC.modul, () => poradie.push('modul'))
    const zrusPaleta = registrujEsc(PRIORITA_ESC.paleta, () => poradie.push('paleta'))
    const zrusDetail = registrujEsc(PRIORITA_ESC.detail, () => poradie.push('detail'))

    const u = udalost('Escape')
    expect(spracujEsc(u)).toBe(true)
    expect(u.preventDefault).toHaveBeenCalled()
    zrusPaleta()
    spracujEsc(udalost('Escape'))
    zrusDetail()
    spracujEsc(udalost('Escape'))
    zrusModul()
    expect(spracujEsc(udalost('Escape'))).toBe(false)
    expect(poradie).toEqual(['paleta', 'detail', 'modul'])
  })

  it('ignoruje iné klávesy, spotrebovaný Esc (rozpracovaná bunka) a skladanie znakov', () => {
    const zavriet = vi.fn()
    const zrus = registrujEsc(PRIORITA_ESC.paleta, zavriet)
    expect(spracujEsc(udalost('Enter'))).toBe(false)
    expect(spracujEsc(udalost('Escape', { defaultPrevented: true }))).toBe(false)
    expect(spracujEsc(udalost('Escape', { isComposing: true }))).toBe(false)
    expect(zavriet).not.toHaveBeenCalled()
    zrus()
  })
})
