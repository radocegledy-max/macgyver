import { describe, expect, it } from 'vitest'
import { filtrujPaletu, inicialy, MAX_POLOZIEK_PALETY, polozkyUctu, posunAktivnu, zakladnePolozkyPalety, type PolozkaPalety } from './paleta'

const zaklad = zakladnePolozkyPalety()

describe('základ palety (Main:1513–1517)', () => {
  it('18 konfigurátorov a 4 obrazovky v poradí dizajnu', () => {
    expect(zaklad).toHaveLength(22)
    expect(zaklad.slice(0, 18).every((p) => p.druh === 'Konfigurátor')).toBe(true)
    expect(zaklad.slice(18).map((p) => [p.tag, p.nazov, p.druh])).toEqual([
      ['Σ', 'Zhrnutie', 'Obrazovka'],
      ['m²', 'Výmery zákazky', 'Obrazovka'],
      ['≡', 'Prehľad zákaziek', 'Obrazovka'],
      ['+', 'Nový rozpočet – sprievodca s AI plánom', 'Obrazovka'],
    ])
  })

  it('konfigurátory a Zhrnutie sa otvárajú v prekrytí bez posunu dokumentu', () => {
    expect(zaklad[0]?.ciel).toEqual({ href: '/modul/stavba-praca', scroll: false })
    expect(zaklad[18]?.ciel).toEqual({ href: '/zhrnutie', scroll: false })
    expect(zaklad[19]?.ciel).toEqual({ href: '/vymery' })
  })
})

describe('filtrujPaletu', () => {
  it('prázdny dopyt = celý základ', () => {
    expect(filtrujPaletu(zaklad, '')).toHaveLength(22)
    expect(filtrujPaletu(zaklad, '   ')).toHaveLength(22)
  })

  it('bez diakritiky aj s ňou: „okna“ → 7 Okná', () => {
    expect(filtrujPaletu(zaklad, 'okna').map((p) => `${p.tag} ${p.nazov}`)).toEqual(['7 Okná'])
    expect(filtrujPaletu(zaklad, 'OKNÁ').map((p) => p.tag)).toEqual(['7'])
  })

  it('hľadá aj v štítku: „1“ → 1, 10–18', () => {
    expect(filtrujPaletu(zaklad, '1').map((p) => p.tag)).toEqual(['1', '10', '11', '12', '13', '14', '15', '16', '17', '18'])
  })

  it('nič sa nenašlo', () => {
    expect(filtrujPaletu(zaklad, 'xyz')).toEqual([])
  })

  it('položky s odZnakov sa ukážu až od 2 znakov a najviac 24 riadkov', () => {
    const polozky: PolozkaPalety[] = Array.from({ length: 40 }, (_, i) => ({
      id: `p${i}`,
      tag: '1',
      nazov: `Stierkovanie ${i}`,
      druh: 'Položka · Stavba – práca',
      skupina: 'stavba',
      odZnakov: 2,
      ciel: { href: '/modul/stavba-praca' },
    }))
    const vsetky = [...zaklad, ...polozky]
    expect(filtrujPaletu(vsetky, '').some((p) => p.id.startsWith('p'))).toBe(false)
    expect(filtrujPaletu(vsetky, 's').some((p) => p.id.startsWith('p'))).toBe(false)
    const vysledok = filtrujPaletu(vsetky, 'st')
    expect(vysledok).toHaveLength(MAX_POLOZIEK_PALETY)
    expect(vysledok[0]?.nazov).toBe('Stavba – práca')
  })
})

describe('posunAktivnu', () => {
  it('cyklicky dole aj hore', () => {
    expect(posunAktivnu(0, 3, 1)).toBe(1)
    expect(posunAktivnu(2, 3, 1)).toBe(0)
    expect(posunAktivnu(0, 3, -1)).toBe(2)
    expect(posunAktivnu(0, 0, 1)).toBe(0)
  })
})

describe('účet a správa v palete (R20)', () => {
  const odhlasit = () => undefined

  it('iniciály mena na štítku Môj účet', () => {
    expect(inicialy('Eva Nováková')).toBe('EN')
    expect(inicialy('  Ján  Peter Malý ')).toBe('JM')
    expect(inicialy('admin')).toBe('AD')
    expect(inicialy('')).toBe('@')
  })

  it('Rozpočtár: Môj účet a Odhlásiť sa; Admin aj Nastavenia a Používatelia – až pri hľadaní', () => {
    const rozpoctar = polozkyUctu({ meno: 'Eva Nováková', admin: false, odhlasit })
    expect(rozpoctar.map((p) => [p.tag, p.nazov, p.druh])).toEqual([
      ['EN', 'Môj účet', 'Účet'],
      ['→', 'Odhlásiť sa', 'Účet'],
    ])
    const admin = polozkyUctu({ meno: 'Admin', admin: true, odhlasit })
    expect(admin.map((p) => [p.nazov, 'href' in p.ciel ? p.ciel.href : 'akcia'])).toEqual([
      ['Môj účet', '/ucet'],
      ['Nastavenia', '/nastavenia'],
      ['Používatelia', '/nastavenia/pouzivatelia'],
      ['Odhlásiť sa', 'akcia'],
    ])
    const vsetky = [...zaklad, ...admin]
    // prázdna paleta ostáva podľa dizajnu (22 položiek)
    expect(filtrujPaletu(vsetky, '')).toHaveLength(22)
    expect(filtrujPaletu(vsetky, 'nastav').map((p) => p.nazov)).toEqual(['Nastavenia'])
    expect(filtrujPaletu(vsetky, 'ucet').map((p) => p.nazov)).toEqual(['Môj účet'])
    expect(filtrujPaletu(vsetky, 'odhlas').map((p) => p.nazov)).toEqual(['Odhlásiť sa'])
    expect(filtrujPaletu([...zaklad, ...rozpoctar], 'pouzivat')).toEqual([])
  })
})
