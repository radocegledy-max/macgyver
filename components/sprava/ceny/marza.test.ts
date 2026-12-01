import { describe, expect, it } from 'vitest'
import { marzaPola, marzaVRiadku, percenta, prirazkaZPola, textMarze, textPrirazkyAMarze } from './marza'

const NB = '\u00a0'
const nb = (t: string | null) => (t === null ? null : t.replace(/[\u00a0\u202f]/g, ' '))

describe('marža pri prirážke (k25 R2)', () => {
  it('percentá na 0 – 2 desatinné miesta', () => {
    expect(nb(percenta('0.2'))).toBe('20 %')
    expect(nb(percenta('0.0909090909'))).toBe('9,09 %')
    expect(nb(percenta('0.1666666667'))).toBe('16,67 %')
    expect(percenta('0.25')).toBe(`25${NB}%`)
  })

  it('marža z prirážky: 25 % → 20 %, 10 % → 9,09 %, 0 → 0 %, bez prirážky nič', () => {
    expect(nb(textMarze('0.25'))).toBe('marža 20 %')
    expect(nb(textMarze('0.1'))).toBe('marža 9,09 %')
    expect(nb(textMarze('0.2'))).toBe('marža 16,67 %')
    expect(nb(textMarze('0'))).toBe('marža 0 %')
    expect(textMarze(null)).toBeNull()
    // −100 % (predaj 0) maržu nemá
    expect(textMarze('-1')).toBeNull()
  })

  it('„prirážka 25 % · marža 20 %“', () => {
    expect(nb(textPrirazkyAMarze('0.25'))).toBe('prirážka 25 % · marža 20 %')
    expect(nb(textPrirazkyAMarze('0.125'))).toBe('prirážka 12,5 % · marža 11,11 %')
    expect(nb(textPrirazkyAMarze('-1'))).toBe('prirážka -100 %')
  })

  it('prirážka z poľa: „25“, „12,5“, „25 %“; prázdne, záporné, nezmysel a viac ako 1 000 % nič', () => {
    expect(prirazkaZPola('25')).toBe('0.25')
    expect(prirazkaZPola('12,5')).toBe('0.125')
    expect(prirazkaZPola('25 %')).toBe('0.25')
    expect(prirazkaZPola('')).toBeNull()
    expect(prirazkaZPola('-5')).toBeNull()
    expect(prirazkaZPola('veľa')).toBeNull()
    expect(prirazkaZPola('1001')).toBeNull()
  })

  it('naživo pri poli: z čísla, ktoré sa píše; prázdne = zástupná (spoločná) hodnota', () => {
    expect(nb(marzaPola('25'))).toBe('marža z predaja 20 %')
    expect(nb(marzaPola('', '0.2'))).toBe('marža z predaja 16,67 %')
    expect(marzaPola('')).toBeNull()
    expect(marzaPola('abc', '0.2')).toBeNull()
    expect(nb(marzaVRiadku('25'))).toBe('marža 20 %')
    expect(nb(marzaVRiadku(' ', '0.1'))).toBe('marža 9,09 %')
    expect(marzaVRiadku('', null)).toBeNull()
  })
})
