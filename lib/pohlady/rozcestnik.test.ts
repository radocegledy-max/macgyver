import { beforeAll, describe, expect, it } from 'vitest'
import { vzorovaZakazkaZExcelu } from '@/lib/import'
import { citajSubor } from '@/lib/testy/data'
import { eur, NB, pct } from '@/lib/kalkulacia/format'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { Rozpocet } from '@/lib/kalkulacia/typy'
import { MODULY, modulPodlaKodu, ZHRNUTIE } from '@/lib/moduly'
import { dlhyTextStavu, oznacenieVerzie, pohladHlavickyModulu, pohladHlavickyZhrnutia, popisPasu, popisZakazky, vlozSkupinu } from './rozcestnik'

const s = (t: string) => t.replaceAll('_', NB)
const ZAKAZKA = { cislo: '2026-001', nazov: 'VZOR – s klimatizáciami', verzia: 1 }

let rozpocet: Rozpocet
beforeAll(async () => {
  rozpocet = (await vzorovaZakazkaZExcelu(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))).rozpocet
})

/** Rozpočet vzoru s úpravou modulov (`kod` → zmena). */
function upraveny(zmeny: Record<string, (m: Rozpocet['moduly'][number]) => Rozpocet['moduly'][number]>): Rozpocet {
  return { ...rozpocet, moduly: rozpocet.moduly.map((m) => (zmeny[m.kod] ? zmeny[m.kod]!(m) : m)) }
}

describe('hlavička konfigurátora', () => {
  it('Stavba – práca: nadtitul, stav a súčty modulu z enginu', () => {
    const v = vypocitajZakazku(rozpocet)
    const h = pohladHlavickyModulu(modulPodlaKodu('stavba-praca')!, v)
    expect(h.nadtitul).toBe('Konfigurátor 01 · Stavebné práce a inštalácie')
    expect(h.ikona).toBe('/assets/ikony/ikona-01.webp')
    expect(h.stav).toEqual({ druh: 'upozornenie', text: s('4_položky bez ceny'), bezCeny: 4, bezMnozstva: 0, prazdny: false })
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
    expect(h.stav).toEqual({ druh: 'upozornenie', text: 'chýbajú množstvá', bezCeny: 6, bezMnozstva: 36, prazdny: false })
    expect([pct(h.sucty!.prirazka), pct(h.sucty!.marza)]).toEqual(['—', '—'])
  })

  it('hotový modul, prázdny modul (tichý „Nič nevybrané“, nie „Hotové“), vypnutý modul a Zhrnutie (modul 19)', () => {
    const v = vypocitajZakazku(rozpocet)
    expect(pohladHlavickyModulu(modulPodlaKodu('okna')!, v).stav).toEqual({ druh: 'hotove', text: 'Hotové', bezCeny: 0, bezMnozstva: 0, prazdny: false })
    const bezOkien = vypocitajZakazku(upraveny({ okna: (m) => ({ ...m, polozky: [] }), dvere: (m) => ({ ...m, polozky: [], zapnuty: false }) }))
    expect(pohladHlavickyModulu(modulPodlaKodu('okna')!, bezOkien).stav).toEqual({ druh: 'hotove', text: 'Nič nevybrané', bezCeny: 0, bezMnozstva: 0, prazdny: true })
    expect(pohladHlavickyModulu(modulPodlaKodu('dvere')!, bezOkien).stav).toMatchObject({ druh: 'vypnuty', text: 'Vypnutý', prazdny: false })
    const z = pohladHlavickyZhrnutia({ zakazka: ZAKAZKA, vysledok: v })
    expect(z).toMatchObject({ cislo: ZHRNUTIE.cislo, nazov: 'Zhrnutie', skupina: 'rezia', stav: null, sucty: null })
    expect(z.nadtitul).toBe('Súhrn zákazky · VZOR – s klimatizáciami · verzia 1')
    expect(dlhyTextStavu(v.moduly['okna']!)).toBe('Hotové')
  })

  it('popis pásu skupín v Zhrnutí', () => {
    expect(popisPasu([{ nazov: 'Stavebné práce a inštalácie', podiel: '0.2557' }, { nazov: 'Réžia a súhrn', podiel: null }])).toBe(
      s('Stavebné práce a inštalácie 25,6_%, Réžia a súhrn —'),
    )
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

describe('poradie dlaždíc skupiny v celkovom poradí (Správa → Konfigurátory)', () => {
  const moduly = MODULY.map((m) => ({ kod: m.kod, skupina: m.skupina }))
  const kody = (cisla: number[]) => cisla.map((c) => MODULY.find((m) => m.cislo === c)?.kod)
  const skupiny = (cisla: number[]) => cisla.map((c) => moduly.find((m) => m.kod === MODULY.find((x) => x.cislo === c)?.kod)!)

  it('skupina dostane svoje miesta v novom poradí, ostatné skupiny ostanú', () => {
    // Stavba: Klimatizácie (17) pred Elektroinštaláciu (4)
    expect(vlozSkupinu(moduly, 'stavba', skupiny([1, 2, 3, 17, 4])).map((m) => m.kod)).toEqual(kody([1, 2, 3, 17, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 4, 18]))
    // Povrchy: Dvere (11) pred Batérie (9) – Svietidlá (10, interiér) ostanú na svojom mieste
    expect(vlozSkupinu(moduly, 'povrchy', skupiny([5, 6, 7, 8, 11, 9])).map((m) => m.kod)).toEqual(kody([1, 2, 3, 4, 5, 6, 7, 8, 11, 10, 9, 12, 13, 14, 15, 16, 17, 18]))
  })

  it('tam a späť = pôvodné poradie; nesúhlasný zoznam nič nestratí', () => {
    const tam = vlozSkupinu(moduly, 'interier', skupiny([12, 10, 13, 14, 15, 16]))
    expect(vlozSkupinu(tam, 'interier', skupiny([10, 12, 13, 14, 15, 16]))).toEqual(moduly)
    expect(vlozSkupinu(moduly, 'rezia', [])).toEqual(moduly)
    expect(vlozSkupinu(moduly.slice(0, 17), 'rezia', skupiny([18])).map((m) => m.kod)).toEqual(moduly.map((m) => m.kod))
  })
})
