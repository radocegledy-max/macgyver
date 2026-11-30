/**
 * Kolo k23, balík B4 – texty cenníka: import (b-B1 predaj zo súboru, b-C6 ukážkové riadky, b-C7 sloveso podľa čísla),
 * „Vrátiť“ a koho sa zmena týka (b-B4), hlavička konfigurátora pri zmiešaných prirážkach (b-C10).
 */
import { describe, expect, it } from 'vitest'
import type { PolozkaCennika } from '@/lib/sprava/typy'
import { nazovRozpracovanej, textBezZmeny, textVratenia, vetaPredajaZoSuboru, vetaRozpracovanych, vetaUkazok } from './formular'
import { textPredajaSkupiny } from './stav'

const NB = ' '
const t = (x: string | null) => x?.replace(/[  ]/g, ' ') ?? null

describe('import – náhľad', () => {
  it('b-C7: „Bez zmeny: 1 položka – ostane, ako je.“', () => {
    expect(t(textBezZmeny(1))).toBe('Bez zmeny: 1 položka – ostane, ako je.')
    expect(t(textBezZmeny(3))).toBe('Bez zmeny: 3 položky – ostanú, ako sú.')
    expect(t(textBezZmeny(424))).toBe('Bez zmeny: 424 položiek – ostanú, ako sú.')
  })

  it('b-C6: ukážkové riadky vzoru sa nepridajú', () => {
    expect(vetaUkazok(undefined)).toBeNull()
    expect(vetaUkazok([])).toBeNull()
    expect(vetaUkazok([{ nazov: 'Penetračný náter (ukážka)' }, { nazov: 'Zásuvka jednonásobná (ukážka)' }])).toBe(
      'Toto sú ukážkové riadky zo vzoru – nepridajú sa: Penetračný náter (ukážka), Zásuvka jednonásobná (ukážka).',
    )
  })

  it('b-B1: stĺpec Predaj / MJ sa neimportuje – veta s príkladmi', () => {
    expect(vetaPredajaZoSuboru(undefined)).toBeNull()
    expect(t(vetaPredajaZoSuboru([{ riadok: 3, nazov: 'Plastové okno 2-krídlové', vSubore: '650', bude: '638.4' }]))).toBe(
      'Predaj sa počíta z nákupu a prirážky – stĺpec Predaj / MJ sa neimportuje (Plastové okno 2-krídlové: v súbore 650,00 €, bude 638,40 €).',
    )
    const styri = ['A', 'B', 'C', 'D', 'E'].map((nazov, i) => ({ riadok: i, nazov, vSubore: '1', bude: i === 2 ? null : '2' }))
    expect(t(vetaPredajaZoSuboru(styri))).toBe(
      'Predaj sa počíta z nákupu a prirážky – stĺpec Predaj / MJ sa neimportuje (A: v súbore 1,00 €, bude 2,00 €; B: v súbore 1,00 €, bude 2,00 €; C: v súbore 1,00 €, bude bez ceny a 2 ďalšie riadky).',
    )
  })
})

describe('b-B4 – koho sa týka a Vrátiť', () => {
  const R = { id: 'r', nazov: 'P5b R', verzia: 1 }
  const O = { id: 'o', nazov: 'P5b O', verzia: 2 }

  it('rozpracované zákazky menom („P5b O v2“), najviac päť', () => {
    expect(nazovRozpracovanej(R)).toBe('P5b R')
    expect(nazovRozpracovanej(O)).toBe('P5b O v2')
    expect(vetaRozpracovanych([])).toBeNull()
    expect(vetaRozpracovanych(undefined)).toBeNull()
    expect(t(vetaRozpracovanych([R, O]))).toBe('Položky sú v 2 rozpracovaných zákazkách: P5b R, P5b O v2 – tie si doterajšie ceny nechajú, kým ich rozpočtár nenačíta.')
    expect(t(vetaRozpracovanych([O], true))).toBe('Položka je v 1 rozpracovanej zákazke: P5b O v2 – tá si doterajšiu cenu nechá, kým ju rozpočtár nenačíta.')
    expect(t(vetaRozpracovanych([R, O], true))).toBe('Položka je v 2 rozpracovaných zákazkách: P5b R, P5b O v2 – tie si doterajšiu cenu nechajú, kým ju rozpočtár nenačíta.')
    const vela = Array.from({ length: 7 }, (_, i) => ({ id: String(i), nazov: `Z${i}`, verzia: 1 }))
    expect(t(vetaRozpracovanych(vela))).toContain('Z0, Z1, Z2, Z3, Z4 a 2 ďalšie –')
  })

  it('výsledok vrátenia jednou vetou; nič na vrátenie; kto si novú cenu načítal', () => {
    const nic = { ceny: 0, polozky: 0, nove: 0, archivovane: 0, dodavatelia: 0, ostali: 0, nacitali: [] }
    expect(textVratenia(nic, 'import')).toBe('Nie je čo vrátiť – zmena už je vrátená.')
    expect(textVratenia({ ...nic, ceny: 3 }, 'import')).toBe('Import je vrátený – cenník je ako pred ním.')
    expect(textVratenia({ ...nic, ceny: 1 }, 'cena')).toBe('Nová cena je vrátená – platí doterajšia.')
    expect(textVratenia({ ...nic, polozky: 1 }, 'prirazka')).toBe('Prirážka je vrátená – platí doterajšia.')
    expect(textVratenia({ ...nic, ceny: 1, nacitali: [O] }, 'cena')).toBe('Nová cena je vrátená – platí doterajšia. P5b O v2 si novú cenu medzitým načítala a nechá si ju.')
    expect(textVratenia({ ...nic, ceny: 2, nacitali: [R, O] }, 'import')).toBe('Import je vrátený – cenník je ako pred ním. P5b R, P5b O v2 si novú cenu medzitým načítali a nechajú si ju.')
    expect(t(textVratenia({ ...nic, ceny: 2, archivovane: 1, ostali: 2 }, 'import'))).toBe(
      'Import je vrátený – cenník je ako pred ním. 1 nová položka je už v zákazke – ostala archivovaná. 2 zmeny ostali – položky ste medzitým upravili.',
    )
  })
})

describe('b-C10 – hlavička konfigurátora v zozname cenníka', () => {
  const p = (prirazka: string, vlastnaPrirazka?: string | null, rezim: PolozkaCennika['rezim'] = 'inherit') => ({ prirazka, vlastnaPrirazka, rezim })
  it('jedna prirážka = „predaj pri prirážke 20 %“, zmiešané = „predaj podľa položky“', () => {
    expect(textPredajaSkupiny([])).toBeNull()
    expect(textPredajaSkupiny([p('0.2'), p('0.2', null)])).toBe(`predaj pri prirážke 20${NB}%`)
    expect(textPredajaSkupiny([p('0.2'), p('0.2', '0.2987')])).toBe('predaj podľa položky')
    expect(textPredajaSkupiny([p('0'), p('0', '0.14')])).toBe('predaj podľa položky')
    // všetky s tou istou vlastnou prirážkou – tá platí
    expect(textPredajaSkupiny([p('0', '0.14')])).toBe(`predaj pri prirážke 14${NB}%`)
    // cenníková cena prirážku nemá a nerozhoduje
    expect(textPredajaSkupiny([p('0.2'), p('0.2', '0.5', 'list')])).toBe(`predaj pri prirážke 20${NB}%`)
    expect(textPredajaSkupiny([p('0.2', '0.5', 'list')])).toBe(`predaj pri prirážke 20${NB}%`)
  })
})
