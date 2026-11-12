import { describe, expect, it } from 'vitest'
import { castNazvu, nazovSuboruPdf, nazovSuboruXlsx, prilohaSuboru } from './subor'

describe('názvy stiahnutých súborov', () => {
  it('číslo ponuky má prednosť pred názvom zákazky; bez diakritiky; modul na konci', () => {
    expect(nazovSuboruPdf({ cisloPonuky: null, zakazka: 'VZOR – s klimatizáciami', verzia: 1 })).toBe('Ponuka-VZOR-s-klimatizaciami-v1.pdf')
    expect(nazovSuboruPdf({ cisloPonuky: 'CP/2026/007', zakazka: 'Byt', verzia: 3, modul: 'stavba-praca' })).toBe('Ponuka-CP-2026-007-v3-stavba-praca.pdf')
    expect(nazovSuboruXlsx({ cisloPonuky: ' ', zakazka: 'Rodinný dom Žilina', verzia: 2 })).toBe('Rozpocet-Rodinny-dom-Zilina-v2.xlsx')
    expect(castNazvu('***')).toBe('ponuka')
    expect(castNazvu('a'.repeat(70) + ' b')).toHaveLength(60)
  })

  it('Content-Disposition: ASCII aj UTF-8 názov, bez úvodzoviek a riadiacich znakov', () => {
    expect(prilohaSuboru('Ponuka-v1.pdf')).toBe(`attachment; filename="Ponuka-v1.pdf"; filename*=UTF-8''Ponuka-v1.pdf`)
    expect(prilohaSuboru('Ponuka "č" 1.pdf')).toBe(`attachment; filename="Ponuka ___ 1.pdf"; filename*=UTF-8''Ponuka%20%22%C4%8D%22%201.pdf`)
  })
})
