import { beforeAll, describe, expect, it } from 'vitest'
import { vzorovaZakazkaZExcelu } from '@/lib/import'
import { citajSubor } from '@/lib/testy/data'
import { eur, NB, pct } from '@/lib/kalkulacia/format'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { Rozpocet } from '@/lib/kalkulacia/typy'
import { MODULY, modulPodlaKodu, predvolenyPopis, SKUPINY, ZHRNUTIE } from '@/lib/moduly'
import {
  oznacenieVerzie,
  popisZakazky,
  riadokZakazky,
  dlhyTextStavu,
  dlazdiceSkupiny,
  pohladHlavickyModulu,
  pohladHlavickyZhrnutia,
  pohladRozcestnika,
  popisPasu,
  prejdeHladanim,
  stavDlazdice,
  textPonukyNaDlazdici,
  trasaNastaveniaKonfiguratora,
  vlozSkupinu,
  zobrazitAkciu,
  type PohladRozcestnika,
} from './rozcestnik'

const s = (t: string) => t.replaceAll('_', NB)
const ZAKAZKA = { cislo: '2026-001', nazov: 'VZOR – s klimatizáciami', verzia: 1 }

let rozpocet: Rozpocet
let pohlad: PohladRozcestnika
beforeAll(async () => {
  rozpocet = (await vzorovaZakazkaZExcelu(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))).rozpocet
  pohlad = pohladRozcestnika({ zakazka: ZAKAZKA, vysledok: vypocitajZakazku(rozpocet) })
})

/** Rozpočet vzoru s úpravou modulov (`kod` → zmena). */
function upraveny(zmeny: Record<string, (m: Rozpocet['moduly'][number]) => Rozpocet['moduly'][number]>): Rozpocet {
  return { ...rozpocet, moduly: rozpocet.moduly.map((m) => (zmeny[m.kod] ? zmeny[m.kod]!(m) : m)) }
}

const viditelne = (dopyt: string) => pohlad.dlazdice.filter((d) => prejdeHladanim(d, dopyt)).map((d) => d.cislo)

describe('pohľad rozcestníka zo vzorovej zákazky – výber konfigurátora bez peňazí (Koncept 2 §7.1)', () => {
  it('riadok zákazky: číslo · názov · verzia', () => {
    expect(pohlad.zakazka).toBe('2026-001 · VZOR – s klimatizáciami · verzia 1')
    expect(riadokZakazky({ nazov: 'Byt', verzia: 2, oznacenie: 'odoslaná' })).toBe('Byt · verzia 2 · odoslaná')
  })

  it('pohľad nenesie žiadnu sumu ani podiel (žiadne „€“ ani „%“ v textoch, žiadne peňažné polia)', () => {
    const text = JSON.stringify(pohlad)
    expect(text).not.toMatch(/[€%]/)
    expect(Object.keys(pohlad).sort()).toEqual(['dlazdice', 'ponuka', 'skupiny', 'zakazka', 'zhrnutie'])
    expect(Object.keys(pohlad.skupiny[0]!).sort()).toEqual(['kluc', 'moduly', 'nazov'])
    for (const d of pohlad.dlazdice) expect(d).not.toHaveProperty('predaj')
  })

  it('skupiny s nadpisom a dlaždice v poradí skupín, ikony a trasy z jedného miesta', () => {
    expect(pohlad.skupiny.map((g) => [g.kluc, g.nazov])).toEqual(SKUPINY.map((g) => [g.kluc, g.nazov]))
    expect(pohlad.dlazdice.map((d) => d.cislo)).toEqual([1, 2, 3, 4, 17, 5, 6, 7, 8, 9, 11, 10, 12, 13, 14, 15, 16, 18])
    expect(pohlad.dlazdice[0]).toMatchObject({
      kod: 'stavba-praca',
      href: '/modul/stavba-praca',
      ikona: '/assets/ikony/ikona-01.webp',
      popis: 'Búracie, murárske, maliarske a obkladačské práce.',
      nastavenie: null,
      skryta: false,
    })
    expect(pohlad.zhrnutie).toEqual({ href: '/zhrnutie', ikona: '/assets/ikony/ikona-19.webp' })
    expect(pohlad.ponuka).toEqual({ href: '/ponuka', stav: s('18_konfigurátorov v ponuke'), prazdna: false })
  })

  it('tichý stav: počet položiek v ponuke so skloňovaním; položky mimo súčtu sa nerátajú', () => {
    const stavy = Object.fromEntries(pohlad.dlazdice.map((d) => [d.cislo, [d.stav, d.stavText]]))
    expect(stavy).toMatchObject({
      1: ['vybrane', s('51_položiek v ponuke')],
      6: ['vybrane', s('1_položka v ponuke')],
      7: ['vybrane', s('2_položky v ponuke')],
      // 37 položiek, z nich 6 mimo súčtu (klient ich neuvidí)
      9: ['vybrane', s('31_položiek v ponuke')],
      17: ['vybrane', s('36_položiek v ponuke')],
    })
    expect(pohlad.dlazdice.every((d) => d.stav === 'vybrane')).toBe(true)
  })

  it('prázdny konfigurátor „Nič nevybrané“, iba položky mimo súčtu, vypnutý konfigurátor (R31)', () => {
    const r = upraveny({
      okna: (m) => ({ ...m, polozky: [] }),
      kamenarstvo: (m) => ({ ...m, polozky: m.polozky.map((p) => ({ ...p, zapocitana: false })) }),
      dvere: (m) => ({ ...m, zapnuty: false }),
    })
    const v = vypocitajZakazku(r)
    expect(stavDlazdice(v.moduly.okna!)).toEqual({ stav: 'nic', text: 'Nič nevybrané' })
    expect(stavDlazdice(v.moduly.kamenarstvo!)).toEqual({ stav: 'nic', text: s('1_položka mimo súčtu') })
    expect(stavDlazdice(v.moduly.dvere!)).toEqual({ stav: 'vypnuty', text: 'Vypnutý' })
    // Ponuka pre klienta: iba zapnuté konfigurátory s položkou pre klienta
    expect(textPonukyNaDlazdici(v)).toBe(s('15_konfigurátorov v ponuke'))
    const prazdna = vypocitajZakazku({ ...rozpocet, moduly: rozpocet.moduly.map((m) => ({ ...m, polozky: [] })) })
    expect(textPonukyNaDlazdici(prazdna)).toBe('Zatiaľ nič v ponuke')
    expect(pohladRozcestnika({ zakazka: ZAKAZKA, vysledok: prazdna }).ponuka.prazdna).toBe(true)
    expect(pohladRozcestnika({ zakazka: ZAKAZKA, vysledok: prazdna }).dlazdice.every((d) => d.stavText === 'Nič nevybrané')).toBe(true)
    const tri = vypocitajZakazku(upraveny(Object.fromEntries(MODULY.slice(3).map((m) => [m.kod, (x: Rozpocet['moduly'][number]) => ({ ...x, zapnuty: false })]))))
    expect(textPonukyNaDlazdici(tri)).toBe(s('3_konfigurátory v ponuke'))
  })

  it('popis z nastavenia konfigurátora má prednosť; prázdny alebo chýbajúci = predvolený', () => {
    const zobrazenie = MODULY.map((m) => ({ kod: m.kod, poradie: m.cislo, skryty: false, popis: m.kod === 'okna' ? '  Okná na mieru.  ' : m.kod === 'dvere' ? '   ' : null }))
    const p = pohladRozcestnika({ zakazka: ZAKAZKA, vysledok: vypocitajZakazku(rozpocet), zobrazenie })
    expect(p.dlazdice.find((d) => d.kod === 'okna')?.popis).toBe('Okná na mieru.')
    expect(p.dlazdice.find((d) => d.kod === 'dvere')?.popis).toBe(predvolenyPopis('dvere'))
    expect(p.dlazdice.find((d) => d.kod === 'podlaha')?.popis).toBe(predvolenyPopis('podlaha'))
    // záznam zo Správy bez poľa popis (dnešný tvar) tiež funguje
    const bezPopisu = pohladRozcestnika({ zakazka: ZAKAZKA, vysledok: vypocitajZakazku(rozpocet), zobrazenie: [{ kod: 'okna', poradie: 7, skryty: false }] })
    expect(bezPopisu.dlazdice.find((d) => d.kod === 'okna')?.popis).toBe(predvolenyPopis('okna'))
  })

  it('skratka „Nastaviť“ iba s oprávnením: /sprava/konfiguratory/<kód>', () => {
    const p = pohladRozcestnika({ zakazka: ZAKAZKA, vysledok: vypocitajZakazku(rozpocet), nastavenia: true })
    expect(p.dlazdice.map((d) => d.nastavenie)).toEqual(p.dlazdice.map((d) => `/sprava/konfiguratory/${d.kod}`))
    expect(trasaNastaveniaKonfiguratora('okna')).toBe('/sprava/konfiguratory/okna')
    expect(pohlad.dlazdice.every((d) => d.nastavenie === null)).toBe(true)
  })
})

describe('hľadanie konfigurátora (§5.7)', () => {
  it('bez diakritiky v čísle, názve aj popise: „okna“ → 7, „1“ → 1 a 10–18, „sprch“ → 9, „xyz“ → nič', () => {
    expect(viditelne('okna')).toEqual([7])
    expect(viditelne('  OKNÁ ')).toEqual([7])
    expect(viditelne('1').sort((a, b) => a - b)).toEqual([1, 10, 11, 12, 13, 14, 15, 16, 17, 18])
    expect(viditelne('sprchy')).toEqual([9])
    expect(viditelne('kuchyn')).toEqual([12, 13])
    expect(viditelne('xyz')).toEqual([])
    expect(viditelne('')).toHaveLength(18)
  })

  it('dlaždice-akcie Zhrnutie a Ponuka pre klienta', () => {
    expect(zobrazitAkciu('zhrnutie', '')).toBe(true)
    expect(zobrazitAkciu('zhrnutie', 'súhrn')).toBe(true)
    expect(zobrazitAkciu('zhrnutie', '1')).toBe(false)
    expect(zobrazitAkciu('ponuka', 'Ponuka')).toBe(true)
    expect(zobrazitAkciu('ponuka', 'klient')).toBe(true)
    expect(zobrazitAkciu('ponuka', 'okna')).toBe(false)
  })
})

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

describe('poradie a skrytie dlaždíc zo Správy → Konfigurátory', () => {
  const vsetky = (pohlad: PohladRozcestnika) => pohlad.dlazdice.map((d) => d.cislo)

  it('bez nastavení aj s predvoleným poradím (poradie = číslo) je poradie dizajnu a nič nie je skryté', () => {
    const predvolene = MODULY.map((m) => ({ kod: m.kod, poradie: m.cislo, skryty: false }))
    const p = pohladRozcestnika({ zakazka: ZAKAZKA, vysledok: vypocitajZakazku(rozpocet), zobrazenie: predvolene })
    expect(vsetky(p)).toEqual([1, 2, 3, 4, 17, 5, 6, 7, 8, 9, 11, 10, 12, 13, 14, 15, 16, 18])
    expect(p.skupiny.map((s) => s.moduly)).toEqual(SKUPINY.map((s) => s.moduly))
    expect(p.dlazdice.every((d) => !d.skryta)).toBe(true)
    expect(vsetky(pohlad)).toEqual(vsetky(p))
  })

  it('poradie platí v rámci skupiny; skupiny a čísla sa nemenia', () => {
    const zobrazenie = MODULY.map((m) => ({ kod: m.kod, poradie: m.cislo, skryty: false }))
    // Klimatizácie (17) pred Elektroinštaláciu (4), Dvere (11) na začiatok globálne – ostanú v Povrchoch
    const z = zobrazenie.map((x) => (x.kod === 'klimatizacie' ? { ...x, poradie: 4 } : x.kod === 'elektroinstalacia' ? { ...x, poradie: 17 } : x.kod === 'dvere' ? { ...x, poradie: 0 } : x))
    const p = pohladRozcestnika({ zakazka: ZAKAZKA, vysledok: vypocitajZakazku(rozpocet), zobrazenie: z })
    expect(p.skupiny.map((s) => s.moduly)).toEqual([
      [1, 2, 3, 17, 4],
      [11, 5, 6, 7, 8, 9],
      [10, 12, 13, 14, 15, 16],
      [18],
    ])
    expect(vsetky(p)).toEqual([1, 2, 3, 17, 4, 11, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 18])
    expect(p.dlazdice.find((d) => d.cislo === 17)).toMatchObject({ kod: 'klimatizacie', href: '/modul/klimatizacie', ikona: '/assets/ikony/ikona-17.webp' })
  })

  it('skrytá dlaždica bez položiek zmizne, s položkami ostane označená (bez sumy, so stavom)', () => {
    // Mobiliár (16) bez položiek, Svietidlá (10) s položkami
    const vysledok = vypocitajZakazku(upraveny({ mobiliar: (m) => ({ ...m, polozky: [] }) }))
    expect(vysledok.moduly.mobiliar?.pocetPoloziek).toBe(0)
    expect(vysledok.moduly.svietidla?.pocetPoloziek).toBeGreaterThan(0)
    const zobrazenie = [
      { kod: 'mobiliar', poradie: 16, skryty: true },
      { kod: 'svietidla', poradie: 10, skryty: true },
    ]
    const p = pohladRozcestnika({ zakazka: ZAKAZKA, vysledok, zobrazenie })
    expect(vsetky(p)).not.toContain(16)
    expect(p.skupiny.find((s) => s.kluc === 'interier')?.moduly).toEqual([10, 12, 13, 14, 15])
    expect(p.dlazdice.find((d) => d.cislo === 10)).toMatchObject({ skryta: true, stav: 'vybrane', stavText: s('11_položiek v ponuke') })
    expect(p.dlazdice.filter((d) => d.skryta).map((d) => d.cislo)).toEqual([10])
    expect(p.dlazdice).toHaveLength(17)
  })

  it('dlazdiceSkupiny: zhoda poradia → poradie dizajnu; neznámy kód v nastaveniach nevadí', () => {
    const r = dlazdiceSkupiny([10, 12, 13], [{ kod: 'vstavany-nabytok', poradie: 10, skryty: false }, { kod: 'neexistuje', poradie: 1, skryty: true }], () => 0)
    expect(r.map((x) => x.modul.cislo)).toEqual([10, 13, 12])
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
