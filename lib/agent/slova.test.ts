import { describe, expect, it } from 'vitest'
import { zhodyZakaziek } from './slova'

const ZAKAZKY = [
  { cislo: '2026-001', nazov: 'VZOR – s klimatizáciami' },
  { cislo: 'DD-2026-001', nazov: 'Byt Kováčová – kúpeľňa' },
  { cislo: '2026-012', nazov: 'Byt Nováková' },
  { cislo: 'DD-2026-012', nazov: 'Dom Horný' },
  { cislo: 'AB-2026-003', nazov: 'Chata' },
]
const cisla = (text: string) => zhodyZakaziek(ZAKAZKY, text).map((z) => z.cislo)

describe('zhodyZakaziek („otvor …“)', () => {
  it('celé číslo má prednosť pred koncom čísla – firma bez predpony a firma s predponou majú rovnaké poradové číslo', () => {
    expect(cisla('2026-001')).toEqual(['2026-001'])
    expect(cisla('DD-2026-001')).toEqual(['DD-2026-001'])
    expect(cisla('dd-2026-012')).toEqual(['DD-2026-012'])
    expect(cisla(' 2026-012 ')).toEqual(['2026-012'])
  })

  it('koniec čísla nájde zákazky všetkých firiem – agent sa spýta, ktorú', () => {
    expect(cisla('012')).toEqual(['2026-012', 'DD-2026-012'])
    expect(cisla('003')).toEqual(['AB-2026-003'])
  })

  it('časť názvu bez diakritiky, časť čísla, nič', () => {
    expect(cisla('byt')).toEqual(['DD-2026-001', '2026-012'])
    expect(cisla('novakova')).toEqual(['2026-012'])
    expect(cisla('AB-2026')).toEqual(['AB-2026-003'])
    expect(cisla('garáž')).toEqual([])
    expect(cisla('')).toEqual([])
    expect(cisla('  ')).toEqual([])
  })
})
