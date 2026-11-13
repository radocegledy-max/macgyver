import { describe, expect, it } from 'vitest'
import { filtrujPaletu, inicialy, MAX_POLOZIEK_PALETY, polozkyUctu, posunAktivnu, zakladnePolozkyPalety, type PolozkaPalety } from './paleta'
import { polozkySpravyVPalete } from './pohlady/sprava'

const zaklad = zakladnePolozkyPalety()

describe('základ palety (Main:1513–1517 + Koncept 2)', () => {
  it('18 konfigurátorov a obrazovky v poradí hlavnej navigácie (Ponuka áno, Správa iba s oprávnením)', () => {
    expect(zaklad).toHaveLength(23)
    expect(zaklad.slice(0, 18).every((p) => p.druh === 'Konfigurátor')).toBe(true)
    expect(zaklad.slice(18).map((p) => [p.tag, p.nazov, p.druh])).toEqual([
      ['Σ', 'Zhrnutie', 'Obrazovka'],
      ['m²', 'Výmery zákazky', 'Obrazovka'],
      ['€', 'Ponuka pre klienta', 'Obrazovka'],
      ['≡', 'Prehľad zákaziek', 'Obrazovka'],
      ['+', 'Nová zákazka – prázdna, zo vzoru, z Excelu, so sprievodcom AI', 'Akcia'],
    ])
    const soSpravou = zakladnePolozkyPalety({ sprava: true })
    // 24 = najviac riadkov palety: prázdna paleta ukáže celý základ
    expect(soSpravou).toHaveLength(MAX_POLOZIEK_PALETY)
    expect(soSpravou.slice(21).map((p) => [p.tag, p.nazov, 'href' in p.ciel ? p.ciel.href : ''])).toEqual([
      ['≡', 'Prehľad zákaziek', '/zakazky'],
      ['§', 'Správa', '/sprava'],
      ['+', 'Nová zákazka – prázdna, zo vzoru, z Excelu, so sprievodcom AI', '/zakazky?nova=1'],
    ])
    expect(filtrujPaletu(soSpravou, '')).toHaveLength(MAX_POLOZIEK_PALETY)
  })

  it('konfigurátory a Zhrnutie sa otvárajú v prekrytí bez posunu dokumentu', () => {
    expect(zaklad[0]?.ciel).toEqual({ href: '/modul/stavba-praca', scroll: false })
    expect(zaklad[18]?.ciel).toEqual({ href: '/zhrnutie', scroll: false })
    expect(zaklad[19]?.ciel).toEqual({ href: '/vymery' })
  })
})

describe('filtrujPaletu', () => {
  it('prázdny dopyt = celý základ', () => {
    expect(filtrujPaletu(zaklad, '')).toHaveLength(23)
    expect(filtrujPaletu(zaklad, '   ')).toHaveLength(23)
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
      id: `polozka-${i}`,
      tag: '1',
      nazov: `Stierkovanie ${i}`,
      druh: 'Položka · Stavba – práca',
      skupina: 'stavba',
      odZnakov: 2,
      ciel: { href: '/modul/stavba-praca' },
    }))
    const vsetky = [...zaklad, ...polozky]
    expect(filtrujPaletu(vsetky, '').some((p) => p.id.startsWith('polozka-'))).toBe(false)
    expect(filtrujPaletu(vsetky, 's').some((p) => p.id.startsWith('polozka-'))).toBe(false)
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

describe('účet a správa v palete (R20, Koncept 2)', () => {
  const odhlasit = () => undefined

  it('iniciály mena na štítku Môj účet', () => {
    expect(inicialy('Eva Nováková')).toBe('EN')
    expect(inicialy('  Ján  Peter Malý ')).toBe('JM')
    expect(inicialy('admin')).toBe('AD')
    expect(inicialy('')).toBe('@')
  })

  it('účet: Môj účet a Odhlásiť sa – až pri hľadaní; obrazovky Správy podľa roly (lib/pohlady/sprava)', () => {
    const ucet = polozkyUctu({ meno: 'Eva Nováková', odhlasit })
    expect(ucet.map((p) => [p.tag, p.nazov, p.druh, 'href' in p.ciel ? p.ciel.href : 'akcia'])).toEqual([
      ['EN', 'Môj účet', 'Účet', '/ucet'],
      ['→', 'Odhlásiť sa', 'Účet', 'akcia'],
    ])
    const admin = [...zakladnePolozkyPalety({ sprava: true }), ...ucet, ...polozkySpravyVPalete('admin')]
    // prázdna paleta ostáva základ (24 riadkov)
    expect(filtrujPaletu(admin, '').map((p) => p.druh)).not.toContain('Správa')
    expect(filtrujPaletu(admin, 'pouzivat').map((p) => [p.nazov, 'href' in p.ciel ? p.ciel.href : ''])).toEqual([
      ['Používatelia', '/sprava/pouzivatelia'],
    ])
    expect(filtrujPaletu(admin, 'firma').map((p) => p.nazov)).toEqual(['Firma a ponuka'])
    expect(filtrujPaletu(admin, 'ucet').map((p) => p.nazov)).toEqual(['Môj účet'])
    expect(filtrujPaletu(admin, 'odhlas').map((p) => p.nazov)).toEqual(['Odhlásiť sa'])
    const rozpoctar = [...zaklad, ...ucet, ...polozkySpravyVPalete('rozpoctar')]
    expect(filtrujPaletu(rozpoctar, 'pouzivat')).toEqual([])
    expect(filtrujPaletu(rozpoctar, 'sprava')).toEqual([])
  })
})
