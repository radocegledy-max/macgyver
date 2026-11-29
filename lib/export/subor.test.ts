import { describe, expect, it } from 'vitest'
import { castNazvu, nazovSuboruPdf, nazovSuboruXlsx, prilohaSuboru } from './subor'

describe('názvy stiahnutých súborov', () => {
  it('názov zákazky a verzia – rozpracovaná aj vydaná verzia rovnako (kolo k22 C11); bez diakritiky; modul na konci', () => {
    expect(nazovSuboruPdf({ cisloPonuky: null, zakazka: 'VZOR – s klimatizáciami', verzia: 1 })).toBe('Ponuka-VZOR-s-klimatizaciami-v1.pdf')
    expect(nazovSuboruPdf({ cisloPonuky: 'CP/2026/007', zakazka: 'Byt', verzia: 3, modul: 'stavba-praca' })).toBe('Ponuka-Byt-v3-stavba-praca.pdf')
    expect(nazovSuboruXlsx({ cisloPonuky: ' ', zakazka: 'Rodinný dom Žilina', verzia: 2 })).toBe('Rozpocet-Rodinny-dom-Zilina-v2.xlsx')
    // tá istá verzia pred odoslaním (bez čísla ponuky) a po ňom / vo Vydaných ponukách (s číslom) – jedno meno, PDF aj XLSX
    const pred = { cisloPonuky: null, zakazka: 'Byt Kováčová 3+1', verzia: 1 }
    const vydana = { ...pred, cisloPonuky: '2026-005/1' }
    expect(nazovSuboruPdf(vydana)).toBe('Ponuka-Byt-Kovacova-3-1-v1.pdf')
    expect(nazovSuboruPdf(vydana)).toBe(nazovSuboruPdf(pred))
    expect(nazovSuboruXlsx(vydana)).toBe('Rozpocet-Byt-Kovacova-3-1-v1.xlsx')
    expect(nazovSuboruXlsx({ zakazka: 'Byt Kováčová 3+1', verzia: 1 })).toBe(nazovSuboruXlsx(vydana))
    expect(castNazvu('***')).toBe('ponuka')
    expect(castNazvu('a'.repeat(70) + ' b')).toHaveLength(60)
  })

  it('Content-Disposition: ASCII aj UTF-8 názov, bez úvodzoviek a riadiacich znakov', () => {
    expect(prilohaSuboru('Ponuka-v1.pdf')).toBe(`attachment; filename="Ponuka-v1.pdf"; filename*=UTF-8''Ponuka-v1.pdf`)
    expect(prilohaSuboru('Ponuka "č" 1.pdf')).toBe(`attachment; filename="Ponuka ___ 1.pdf"; filename*=UTF-8''Ponuka%20%22%C4%8D%22%201.pdf`)
  })
})
