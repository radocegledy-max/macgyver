import { describe, expect, it } from 'vitest'
import { cinKlavesu, sledovaniePisania, type KlavesHistorie } from './useKlavesyHistorie'

/** Ctrl Z / Ctrl Shift Z v poli bez rozpísanej zmeny patrí histórii zákazky (kolo k19 B4). */

const klaves = (k: Partial<KlavesHistorie> = {}): KlavesHistorie => ({
  key: 'z',
  ctrlKey: true,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  isComposing: false,
  defaultPrevented: false,
  ...k,
})
const MIMO = { textove: false, rozpisane: false, vDialogu: false }
const POLE = { textove: true, rozpisane: false, vDialogu: false }

describe('cinKlavesu', () => {
  it('Ctrl / Cmd + Z = Späť, so Shift = Znova (aj veľké Z pri Shift)', () => {
    expect(cinKlavesu(klaves(), MIMO)).toBe('spat')
    expect(cinKlavesu(klaves({ ctrlKey: false, metaKey: true }), MIMO)).toBe('spat')
    expect(cinKlavesu(klaves({ shiftKey: true, key: 'Z' }), MIMO)).toBe('znova')
  })

  it('iný kláves, Alt, písanie cez IME alebo spotrebovaný kláves – nič', () => {
    expect(cinKlavesu(klaves({ key: 'y' }), MIMO)).toBeNull()
    expect(cinKlavesu(klaves({ ctrlKey: false }), MIMO)).toBeNull()
    expect(cinKlavesu(klaves({ altKey: true }), MIMO)).toBeNull()
    expect(cinKlavesu(klaves({ isComposing: true }), MIMO)).toBeNull()
    expect(cinKlavesu(klaves({ defaultPrevented: true }), MIMO)).toBeNull()
  })

  it('pole bez rozpísanej zmeny patrí histórii, rozpísaná zmena a pole v dialógu prehliadaču', () => {
    expect(cinKlavesu(klaves(), POLE)).toBe('spat')
    expect(cinKlavesu(klaves({ shiftKey: true }), POLE)).toBe('znova')
    expect(cinKlavesu(klaves(), { ...POLE, rozpisane: true })).toBeNull()
    expect(cinKlavesu(klaves({ shiftKey: true }), { ...POLE, rozpisane: true })).toBeNull()
    expect(cinKlavesu(klaves(), { ...POLE, vDialogu: true })).toBeNull()
  })
})

describe('sledovaniePisania', () => {
  it('po focuse nič rozpísané; písanie rozpíše, Enter / nový focus potvrdí', () => {
    const s = sledovaniePisania()
    const pole = { value: '5,20' }
    s.potvrdene(pole)
    expect(s.rozpisane(pole)).toBe(false)
    s.predPisanim(pole)
    pole.value = '4'
    s.poPisani(pole)
    s.predPisanim(pole) // ďalší znak – text spred písania ostáva „5,20“
    pole.value = '4,5'
    s.poPisani(pole)
    expect(s.rozpisane(pole)).toBe(true)
    s.potvrdene(pole)
    expect(s.rozpisane(pole)).toBe(false)
  })

  it('aplikácia nahradila text uloženou hodnotou („4,5“ → „4,50“) – nič rozpísané', () => {
    const s = sledovaniePisania()
    const pole = { value: '5,20' }
    s.predPisanim(pole)
    pole.value = '4,5'
    s.poPisani(pole)
    pole.value = '4,50'
    expect(s.rozpisane(pole)).toBe(false)
  })

  it('Ctrl Z prehliadača vrátil text spred písania – nič rozpísané (ďalšie Ctrl Z ide do histórie)', () => {
    const s = sledovaniePisania()
    const pole = { value: '5,20' }
    s.predPisanim(pole)
    pole.value = '12'
    s.poPisani(pole)
    s.predPisanim(pole)
    pole.value = '5,20'
    s.poPisani(pole)
    expect(s.rozpisane(pole)).toBe(false)
  })

  it('písanie bez beforeinput: text spred písania nie je známy – rozpísané, kým je v poli napísaný text', () => {
    const s = sledovaniePisania()
    const pole = { value: '' }
    s.poPisani(pole)
    expect(s.rozpisane(pole)).toBe(true)
    pole.value = 'x'
    expect(s.rozpisane(pole)).toBe(false)
  })

  it('každé pole zvlášť', () => {
    const s = sledovaniePisania()
    const a = { value: '1' }
    const b = { value: '2' }
    s.predPisanim(a)
    a.value = '3'
    s.poPisani(a)
    expect([s.rozpisane(a), s.rozpisane(b)]).toEqual([true, false])
  })
})
