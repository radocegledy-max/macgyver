import { beforeAll, describe, expect, it } from 'vitest'
import { vzorovaZakazkaZExcelu } from '@/lib/import'
import { citajSubor } from '@/lib/testy/data'
import { eur, NB, pct } from '@/lib/kalkulacia/format'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { Rozpocet } from '@/lib/kalkulacia/typy'
import { modulPodlaKodu, ZHRNUTIE } from '@/lib/moduly'
import {
  oznacenieVerzie,
  popisZakazky,
  dlhyTextStavu,
  pohladHlavickyModulu,
  pohladHlavickyZhrnutia,
  pohladRozcestnika,
  popisDlazdice,
  popisPasu,
  poctyFiltrov,
  posunKruhu,
  prejdeFiltrom,
  zastupnyTextModulu,
  zobrazitZhrnutie,
  zostavaDoriesit,
  type FilterRozcestnika,
  type PohladRozcestnika,
} from './rozcestnik'

const s = (t: string) => t.replaceAll('_', NB)
const ZAKAZKA = { nazov: 'VZOR – s klimatizáciami', verzia: 1 }

let rozpocet: Rozpocet
let pohlad: PohladRozcestnika
beforeAll(async () => {
  rozpocet = (await vzorovaZakazkaZExcelu(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))).rozpocet
  pohlad = pohladRozcestnika({ zakazka: ZAKAZKA, vysledok: vypocitajZakazku(rozpocet) })
})

const viditelne = (filter: FilterRozcestnika, dopyt: string) =>
  pohlad.dlazdice.filter((d) => prejdeFiltrom(d, filter, dopyt)).map((d) => d.cislo)

describe('pohľad rozcestníka zo vzorovej zákazky', () => {
  it('hero: zákazka, sumy a štítky z enginu (zlaté hodnoty)', () => {
    expect(pohlad.zakazka).toBe('VZOR – s klimatizáciami · verzia 1')
    expect(pohlad.sadzbaDph).toBe('23 %')
    expect(eur(pohlad.sumy.bezDph)).toBe(s('66_131,21_€'))
    expect(eur(pohlad.sumy.sDph)).toBe(s('81_341,39_€'))
    expect(eur(pohlad.sumy.zisk)).toBe(s('10_659,20_€'))
    expect(pct(pohlad.sumy.prirazka)).toBe(s('19,2_%'))
    expect(pct(pohlad.sumy.marza)).toBe(s('16,1_%'))
  })

  it('skupiny: sumy a podiely ako v dizajne (§3.1) a popis pásu', () => {
    expect(pohlad.skupiny.map((g) => [g.kluc, eur(g.predaj), pct(g.podiel)])).toEqual([
      ['stavba', s('16_912,81_€'), s('25,6_%')],
      ['povrchy', s('11_370,57_€'), s('17,2_%')],
      ['interier', s('36_027,83_€'), s('54,5_%')],
      ['rezia', s('1_820,00_€'), s('2,8_%')],
    ])
    expect(popisPasu(pohlad.skupiny)).toBe(
      s('Stavebné práce a inštalácie 25,6_%, Povrchy, okná a dvere 17,2_%, Interiér a vybavenie 54,5_%, Réžia a súhrn 2,8_%'),
    )
  })

  it('dlaždice v poradí skupín, ikony a trasy z jedného miesta', () => {
    expect(pohlad.dlazdice.map((d) => d.cislo)).toEqual([1, 2, 3, 4, 17, 5, 6, 7, 8, 9, 11, 10, 12, 13, 14, 15, 16, 18])
    const prva = pohlad.dlazdice[0]
    expect(prva).toMatchObject({ kod: 'stavba-praca', href: '/modul/stavba-praca', ikona: '/assets/ikony/ikona-01.webp' })
    expect(eur(prva?.predaj ?? null)).toBe(s('8_893,58_€'))
    expect(pct(prva?.podiel ?? null)).toBe(s('13,4_%'))
    expect(pohlad.zhrnutie).toEqual({ href: '/zhrnutie', ikona: '/assets/ikony/ikona-19.webp' })
  })

  it('stavy podľa enginu (R8: viac modulov s upozornením než artboard)', () => {
    const stavy = Object.fromEntries(pohlad.dlazdice.map((d) => [d.cislo, d.stavText]))
    expect(stavy).toMatchObject({
      1: s('4_bez ceny'),
      2: s('46_bez ceny'),
      3: 'Hotové',
      4: s('1_bez ceny'),
      9: s('2_bez ceny'),
      10: s('2_bez ceny'),
      13: s('6_bez ceny'),
      17: 'chýbajú množstvá',
      18: 'Hotové',
    })
    expect(zostavaDoriesit(pohlad.dlazdice).map((d) => [d.cislo, d.stavDlhy])).toEqual([
      [1, s('4_položky bez ceny')],
      [2, s('46_položiek bez ceny')],
      [4, s('1_položka bez ceny')],
      [9, s('2_položky bez ceny')],
      [10, s('2_položky bez ceny')],
      [13, s('6_položiek bez ceny')],
      [17, 'chýbajú množstvá'],
    ])
    expect([pohlad.bezUpozorneni, pohlad.zapnutych]).toEqual([11, 18])
    expect(posunKruhu(11, 18)).toBeCloseTo(188.5 * (7 / 18), 6)
    expect(posunKruhu(0, 0)).toBe(188.5)
  })

  it('aria-label dlaždice (Main:1492)', () => {
    expect(popisDlazdice(pohlad.dlazdice[0]!)).toBe(s('1 Stavba – práca, predaj 8_893,58_€ bez DPH, 4_bez ceny, podiel 13,4_%'))
  })
})

describe('filtre a hľadanie (§5.7)', () => {
  it('počty: Všetky 18, Rozpracované = S upozornením 7, Hotové 11', () => {
    expect(poctyFiltrov(pohlad.dlazdice)).toEqual({ all: 18, wip: 7, warn: 7, done: 11 })
  })

  it('filter Hotové bez modulov s upozornením a bez Zhrnutia', () => {
    expect(viditelne('done', '')).toEqual([3, 5, 6, 7, 8, 11, 12, 14, 15, 16, 18])
    expect(viditelne('wip', '')).toEqual(viditelne('warn', ''))
    expect(zobrazitZhrnutie('done', '')).toBe(false)
    expect(zobrazitZhrnutie('all', '')).toBe(true)
  })

  it('hľadanie bez diakritiky: „okna“ → 7 Okná, „1“ → 1 a 10–18, „xyz“ → nič', () => {
    expect(viditelne('all', 'okna')).toEqual([7])
    expect(viditelne('all', '  OKNÁ ')).toEqual([7])
    expect(viditelne('all', '1').sort((a, b) => a - b)).toEqual([1, 10, 11, 12, 13, 14, 15, 16, 17, 18])
    expect(zobrazitZhrnutie('all', '1')).toBe(false)
    expect(viditelne('all', 'xyz')).toEqual([])
    expect(zobrazitZhrnutie('all', 'xyz')).toBe(false)
    expect(zobrazitZhrnutie('all', 'súhrn')).toBe(true)
    expect(viditelne('warn', 'stavba')).toEqual([1, 2])
  })

  it('vypnutý modul (R31): nie je hotový ani s upozornením, počíta sa iba vo Všetkých', () => {
    const upraveny = structuredClone(rozpocet)
    const okna = upraveny.moduly.find((m) => m.kod === 'okna')
    if (!okna) throw new Error('chýba modul okna')
    okna.zapnuty = false
    const p = pohladRozcestnika({ zakazka: ZAKAZKA, vysledok: vypocitajZakazku(upraveny) })
    const d = p.dlazdice.find((x) => x.kod === 'okna')
    expect(d).toMatchObject({ stav: 'vypnuty', stavText: 'Vypnutý', podiel: null })
    expect(poctyFiltrov(p.dlazdice)).toEqual({ all: 18, wip: 7, warn: 7, done: 10 })
    expect(p.dlazdice.filter((x) => prejdeFiltrom(x, 'all', 'okna')).map((x) => x.cislo)).toEqual([7])
    expect(p.dlazdice.filter((x) => prejdeFiltrom(x, 'done', 'okna'))).toEqual([])
    expect([p.bezUpozorneni, p.zapnutych]).toEqual([10, 17])
  })
})

describe('hlavička konfigurátora', () => {
  it('Stavba – práca: nadtitul, stav a súčty modulu z enginu', () => {
    const v = vypocitajZakazku(rozpocet)
    const h = pohladHlavickyModulu(modulPodlaKodu('stavba-praca')!, v)
    expect(h.nadtitul).toBe('Konfigurátor 01 · Stavebné práce a inštalácie')
    expect(h.ikona).toBe('/assets/ikony/ikona-01.webp')
    expect(h.stav).toEqual({ druh: 'upozornenie', text: s('4_položky bez ceny'), bezCeny: 4 })
    expect(h.sadzbaDph).toBe('23 %')
    const t = h.sucty!
    expect([eur(t.predaj), eur(t.naklad), eur(t.zisk), eur(t.sDph), pct(t.prirazka), pct(t.marza)]).toEqual([
      s('8_893,58_€'),
      s('7_411,32_€'),
      s('1_482,26_€'),
      s('10_939,11_€'),
      s('20,0_%'),
      s('16,7_%'),
    ])
  })

  it('Klimatizácie: nulový náklad → prirážka a marža „—“, stav „chýbajú množstvá“', () => {
    const h = pohladHlavickyModulu(modulPodlaKodu('klimatizacie')!, vypocitajZakazku(rozpocet))
    expect(h.stav?.text).toBe('chýbajú množstvá')
    expect([pct(h.sucty!.prirazka), pct(h.sucty!.marza)]).toEqual(['—', '—'])
  })

  it('Hotový modul a Zhrnutie (modul 19)', () => {
    const v = vypocitajZakazku(rozpocet)
    expect(pohladHlavickyModulu(modulPodlaKodu('okna')!, v).stav).toEqual({ druh: 'hotove', text: 'Hotové', bezCeny: 0 })
    const z = pohladHlavickyZhrnutia({ zakazka: ZAKAZKA, vysledok: v })
    expect(z).toMatchObject({ cislo: ZHRNUTIE.cislo, nazov: 'Zhrnutie', skupina: 'rezia', stav: null, sucty: null })
    expect(z.nadtitul).toBe('Súhrn zákazky · VZOR – s klimatizáciami · verzia 1')
    expect(dlhyTextStavu(v.moduly['okna']!)).toBe('Hotové')
  })

  it('zástupný text modulov 2–18 (Main:1727)', () => {
    expect(zastupnyTextModulu(2, 'Stavba – materiál')).toBe(
      '[KONFIGURÁTOR 02 · STAVBA – MATERIÁL – obsah vznikne podľa vzoru „1 · Stavba – práca“]',
    )
    expect(zastupnyTextModulu(15, 'Čalúnenie')).toBe('[KONFIGURÁTOR 15 · ČALÚNENIE – obsah vznikne podľa vzoru „1 · Stavba – práca“]')
  })
})

describe('označenie verzie iba na čítanie', () => {
  it('odoslaná, staršia verzia, upraviteľná bez označenia; popis zákazky', () => {
    expect(oznacenieVerzie({ uzamknuta: true, posledna: true })).toBe('odoslaná')
    expect(oznacenieVerzie({ uzamknuta: true, posledna: false })).toBe('odoslaná')
    expect(oznacenieVerzie({ uzamknuta: false, posledna: false })).toBe('staršia verzia')
    expect(oznacenieVerzie({ uzamknuta: false, posledna: true })).toBeNull()
    expect(popisZakazky({ ...ZAKAZKA, oznacenie: 'staršia verzia' })).toBe('VZOR – s klimatizáciami · verzia 1 · staršia verzia')
    expect(popisZakazky(ZAKAZKA)).toBe('VZOR – s klimatizáciami · verzia 1')
  })
})
