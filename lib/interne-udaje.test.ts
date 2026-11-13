import { describe, expect, it } from 'vitest'
import { citajInterneUdaje, KLUC_INTERNYCH_UDAJOV, nastavInterneUdaje } from './interne-udaje'

function ulozisko(): Storage {
  const data = new Map<string, string>()
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size
    },
  }
}

const zablokovane = {
  getItem: () => {
    throw new Error('SecurityError')
  },
  setItem: () => {
    throw new Error('SecurityError')
  },
}

describe('voľba interných údajov (localStorage)', () => {
  it('kľúč a hodnoty „1“ / „0“; bez záznamu vypnuté', () => {
    const u = ulozisko()
    expect(KLUC_INTERNYCH_UDAJOV).toBe('macguyver.interne-udaje')
    expect(citajInterneUdaje(u)).toBe(false)
    nastavInterneUdaje(true, u)
    expect(u.getItem(KLUC_INTERNYCH_UDAJOV)).toBe('1')
    expect(citajInterneUdaje(u)).toBe(true)
    nastavInterneUdaje(false, u)
    expect(u.getItem(KLUC_INTERNYCH_UDAJOV)).toBe('0')
    expect(citajInterneUdaje(u)).toBe(false)
  })

  it('zablokované úložisko alebo žiadne: voľba platí z náhradnej pamäte do obnovenia stránky', () => {
    nastavInterneUdaje(true, zablokovane)
    expect(citajInterneUdaje(zablokovane)).toBe(true)
    expect(citajInterneUdaje(null)).toBe(true)
    nastavInterneUdaje(false, null)
    expect(citajInterneUdaje(zablokovane)).toBe(false)
  })
})
