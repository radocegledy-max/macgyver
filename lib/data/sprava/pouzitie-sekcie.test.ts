import { describe, expect, it } from 'vitest'
import type { DefiniciaKonfiguratora } from '@/lib/kalkulacia/konfigurator/typy'
import type { PouzitieSekcie } from '@/lib/sprava/typy'
import { adresaPouzitiaSekcie, oznamDeaktivacieSekcie, pouzitieSekcieVDefinicii, VETA_NEAKTIVNEJ_SEKCIE, vetaDeaktivacieSekcie, vetaPouzitiaSekcie } from './pouzitie-sekcie'

/**
 * Kolo k24 b-A3, b-A4 (R7): kto v aktívnej definícii posiela riadky do sekcie a vety o tom – rozhoduje tvar definície
 * (sekcia kroku, dlaždice, súčasti), nie kód modulu.
 */

type DlazdicaTestu = { id: string; nazov: string; sekcia: string | null; sucasti?: { nazov: string; sekcia: string | null }[] }

/** Definícia iba s tým, čo pouzitie číta (kroky, dlaždice, detaily, súčasti). */
function definicia(kroky: { id: string; nazov: string; sekcia: string; dlazdice: DlazdicaTestu[]; detaily?: DlazdicaTestu[] }[]): DefiniciaKonfiguratora {
  const dl = (d: DlazdicaTestu) => ({ id: d.id, nazov: d.nazov, sekcia: d.sekcia, sucasti: (d.sucasti ?? []).map((s, i) => ({ id: `${d.id}-s${i}`, ...s })) })
  return {
    kroky: kroky.map((k) => ({ id: k.id, nazov: k.nazov, sekcia: k.sekcia, dlazdice: k.dlazdice.map(dl), detaily: k.detaily ? { nazov: 'Detaily', dlazdice: k.detaily.map(dl) } : null })),
  } as unknown as DefiniciaKonfiguratora
}

const DEF = definicia([
  {
    id: 'k1',
    nazov: 'Búranie',
    sekcia: 'Práce búracie',
    dlazdice: [
      { id: 'd1', nazov: 'Kontajner na odpad', sekcia: 'Doprava a odvoz' },
      { id: 'd2', nazov: 'Búranie priečky', sekcia: null, sucasti: [{ nazov: 'Odvoz sutiny', sekcia: ' doprava A ODVOZ ' }] },
    ],
  },
  {
    id: 'k2',
    nazov: 'Doplnky',
    sekcia: 'Montáž doplnkov',
    dlazdice: [
      { id: 'd3', nazov: 'Vešiak na uteráky', sekcia: 'Montáž doplnkov' },
      { id: 'd4', nazov: 'Garniža', sekcia: 'Montáž doplnkov' },
    ],
    detaily: [{ id: 'd5', nazov: 'Držiak papiera', sekcia: 'Montáž doplnkov' }],
  },
])

describe('pouzitieSekcieVDefinicii', () => {
  it('krok, dlaždica aj súčasť so sekciou (veľkosť písmen a okraje sa nerátajú), aj dlaždica v detailoch kroku', () => {
    expect(pouzitieSekcieVDefinicii(DEF, 'Doprava a odvoz')).toEqual([
      { druh: 'dlazdica', nazov: 'Kontajner na odpad', krokId: 'k1', dlazdica: null },
      { druh: 'sucast', nazov: 'Odvoz sutiny', krokId: 'k1', dlazdica: 'Búranie priečky' },
    ])
    expect(pouzitieSekcieVDefinicii(DEF, 'montáž doplnkov').map((p) => [p.druh, p.nazov])).toEqual([
      ['krok', 'Doplnky'],
      ['dlazdica', 'Vešiak na uteráky'],
      ['dlazdica', 'Garniža'],
      ['dlazdica', 'Držiak papiera'],
    ])
  })

  it('sekcia, ktorú nič neposiela, a konfigurátor bez definície = prázdne', () => {
    expect(pouzitieSekcieVDefinicii(DEF, 'Iné náklady')).toEqual([])
    expect(pouzitieSekcieVDefinicii(null, 'Doprava a odvoz')).toEqual([])
    expect(pouzitieSekcieVDefinicii(undefined, 'Doprava a odvoz')).toEqual([])
  })
})

const P = (druh: PouzitieSekcie['druh'], nazov: string, dlazdica: string | null = null): PouzitieSekcie => ({ druh, nazov, krokId: 'k9', dlazdica })

describe('vety o sekcii', () => {
  it('b-A3: prečo sa nedá zmazať – podmet, sloveso a zámeno podľa toho, kto posiela riadky', () => {
    expect(vetaPouzitiaSekcie([])).toBeNull()
    expect(vetaPouzitiaSekcie([P('dlazdica', 'Kontajner na odpad')])).toBe('Dlaždica „Kontajner na odpad“ posiela riadky do tejto sekcie – zmeňte jej sekciu v Dlaždiciach a voľbách.')
    expect(vetaPouzitiaSekcie([P('krok', 'Na záver')])).toBe('Krok „Na záver“ posiela riadky do tejto sekcie – zmeňte mu sekciu v Dlaždiciach a voľbách.')
    expect(vetaPouzitiaSekcie([P('sucast', 'Odvoz sutiny', 'Búranie priečky')])).toBe('Súčasť „Odvoz sutiny“ (Búranie priečky) posiela riadky do tejto sekcie – zmeňte jej sekciu v Dlaždiciach a voľbách.')
    expect(vetaPouzitiaSekcie([P('krok', 'Doplnky'), P('dlazdica', 'Vešiak'), P('dlazdica', 'Garniža')])).toBe(
      'Krok „Doplnky“ a dlaždice „Vešiak“ a „Garniža“ posielajú riadky do tejto sekcie – zmeňte im sekciu v Dlaždiciach a voľbách.',
    )
    // tá istá dlaždica v dvoch krokoch = jedna
    expect(vetaPouzitiaSekcie([P('dlazdica', 'Vešiak'), P('dlazdica', 'Vešiak')])).toBe('Dlaždica „Vešiak“ posiela riadky do tejto sekcie – zmeňte jej sekciu v Dlaždiciach a voľbách.')
  })

  it('viac ako 3 mená jedného druhu – ďalšie počtom v správnom tvare', () => {
    const dlazdice = ['A', 'B', 'C', 'D'].map((n) => P('dlazdica', n))
    expect(vetaPouzitiaSekcie(dlazdice)).toMatch(/^Dlaždice „A“, „B“, „C“ a 1 ďalšia posielajú/)
    expect(vetaPouzitiaSekcie([...dlazdice, P('dlazdica', 'E')])).toMatch(/^Dlaždice „A“, „B“, „C“ a 2 ďalšie posielajú/)
    const kroky = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((n) => P('krok', n))
    expect(vetaPouzitiaSekcie(kroky.slice(0, 4))).toMatch(/^Kroky „A“, „B“, „C“ a 1 ďalší posielajú/)
    expect(vetaPouzitiaSekcie(kroky)).toMatch(/^Kroky „A“, „B“, „C“ a 5 ďalších posielajú/)
  })

  it('b-A4: text pri Deaktivovať povie pravdu – s posielateľmi koniec ponuky, bez nich doterajšia veta', () => {
    expect(vetaDeaktivacieSekcie([])).toBe(VETA_NEAKTIVNEJ_SEKCIE)
    expect(VETA_NEAKTIVNEJ_SEKCIE).toBe('Neaktívna sekcia sa nedáva do nových zákaziek. Položky cenníka v nej ostanú.')
    expect(vetaDeaktivacieSekcie([P('dlazdica', 'Vešiak na uteráky'), P('dlazdica', 'Garniža')])).toBe(
      'Dlaždice „Vešiak na uteráky“ a „Garniža“ do nej posielajú riadky – neaktívna bude v nových zákazkách s ich riadkami na konci ponuky, kým im sekciu nezmeníte. Položky cenníka v nej ostanú.',
    )
    expect(vetaDeaktivacieSekcie([P('krok', 'Na záver')])).toBe(
      'Krok „Na záver“ do nej posiela riadky – neaktívna bude v nových zákazkách s jeho riadkami na konci ponuky, kým mu sekciu nezmeníte. Položky cenníka v nej ostanú.',
    )
    expect(vetaDeaktivacieSekcie([P('dlazdica', 'Kontajner')])).toContain('s jej riadkami na konci ponuky, kým jej sekciu nezmeníte.')
  })

  it('oznam po deaktivácii a odkaz do Dlaždíc a volieb s krokom prvého posielateľa', () => {
    expect(oznamDeaktivacieSekcie('Montáž doplnkov', [])).toBe('Sekcia „Montáž doplnkov“ je deaktivovaná.')
    expect(oznamDeaktivacieSekcie('Montáž doplnkov', [P('dlazdica', 'Vešiak'), P('dlazdica', 'Garniža')])).toBe(
      'Sekcia „Montáž doplnkov“ je deaktivovaná. V nových zákazkách bude na konci ponuky s riadkami, ktoré do nej posielajú dlaždice „Vešiak“ a „Garniža“ – kým im sekciu nezmeníte.',
    )
    expect(adresaPouzitiaSekcie('stavba-praca', [{ ...P('dlazdica', 'Kontajner'), krokId: 'na-zaver' }])).toBe('/sprava/konfiguratory/stavba-praca?zalozka=dlazdice&krok=na-zaver')
    expect(adresaPouzitiaSekcie('okna', [])).toBe('/sprava/konfiguratory/okna?zalozka=dlazdice')
  })
})
