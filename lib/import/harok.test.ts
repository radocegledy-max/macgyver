import { describe, expect, it } from 'vitest'

import { NB, vypocitajModul } from '@/lib/kalkulacia'
import type { KonfiguraciaHarku } from '@/lib/import'
import { harokTestu } from '@/lib/testy/zosit'

import { rolyStlpcov, rozoberHarok } from './harok'

const KONFIG: KonfiguraciaHarku = {
  poradie: 1,
  kod: 'test',
  nazov: 'Test',
  harok: 'Test',
  skupina: 'stavba',
  stlpce: {
    A: 'cislo',
    B: 'predmet',
    C: 'mnozstvo',
    D: 'mj',
    E: 'vykresAleboPopis',
    F: 'nakupMj',
    G: 'nakupCelkom',
    H: 'predajMj',
    I: 'predajCelkom',
    J: 'dodavatel',
    K: 'poznamkaInterna',
  },
}

/** hárok, ktorý obsahuje všetky všeobecné pravidlá a nepravidelnosti naraz */
const HAROK = harokTestu('Test', {
  skryte: [13, 14],
  bunky: {
    A1: '1.',
    B1: 'Test',
    E2: 'Žlté polia = vyplniť',
    B3: 'Sekcia A',
    G3: { f: '=SUM(G7:G9)' },
    I3: { f: '=SUM(I7:I9)' },
    B4: 'predmet',
    C4: 'množstvo',
    J5: 'DOD',
    // sekcia A
    A7: 1,
    B7: 'Prvá  položka ',
    C7: 2,
    D7: 'ks',
    E7: '01_02, 01_03',
    F7: 10,
    G7: { f: '=F7*C7', v: 20 },
    H7: { f: '=F7*1.2', v: 12 },
    I7: { f: '=H7*C7', v: 24 },
    K7: 'interná',
    B8: 'Druhá',
    C8: '3,5',
    E8: 'NIKO biela',
    F8: 2,
    H8: { f: '=F8*1.5' },
    B9: 'Tretia',
    C9: { f: '=C7', v: 2 },
    D9: 'm2',
    F9: 1,
    H9: { f: '= F9 * 1.2 ' },
    J9: 'Iný',
    // sekcia B
    B10: 'Sekcia B',
    B11: 'predmet',
    C11: 'množstvo',
    B13: 'Štvrtá',
    C13: 'abc',
    D13: 'ks',
    F13: 1,
    H13: { f: '=F13*1.2' },
    B14: 'Piata',
    C14: 1,
    D14: 'ks',
    F14: { chyba: '#REF!' },
    H14: { f: '=F14*1.2' },
    C15: 1,
    D15: 'ks',
    F15: 2,
    H15: { f: '=F15*$Z$1', v: 3 },
    B16: 'Šiesta',
    C16: 1,
    D16: 'ks',
    F16: { f: '=1+1', v: 2 },
    B17: 'Siedma',
    C17: 1,
    D17: 'ks',
    F17: { f: '=Z1*2' },
    H17: { f: '=F17*1.2' },
    B18: 'Ôsma',
    C18: 1,
    D18: 'ks',
    F18: 3,
    G18: { f: '=F18*C19', v: 6 },
    H18: { f: '=F18*1.2', v: 3.6 },
    I18: { f: '=H18*C18', v: 3.6 },
    B19: 'Deviata',
    C19: 0,
    D19: 'ks',
    F19: 1,
    H19: { f: '=F19*1.2', v: 1.2 },
    I19: { f: '=H19*C20', v: 5 },
    B20: 'Desiata',
    C20: 2,
    D20: 'ks',
    F20: 5,
    G20: { f: '=F20*C20', v: 10 },
    H20: { f: '=F20*1.2', v: 6 },
    I20: { f: '=H20*C21', v: 24 },
    B21: 'Jedenásta',
    C21: { f: '=2*3', v: 6 },
    D21: 'ks',
    F21: 1,
    H21: { f: '=10+5', v: 15 },
    B22: 'Dvanásta',
    C22: 1,
    D22: 'ks',
    F22: 0,
    H22: { f: '=F22*1.2' },
    B23: 'Trinásta',
    C23: 1,
    D23: 'ks',
    F23: 1,
    H23: { f: '=F23*1.2' },
    B24: 'Štrnásta',
    C24: 1,
    D24: 'ks',
    H24: { f: '=F24*1.2' },
    B26: 'CELKOVÁ SUMA bez DPH',
    G26: { f: '=SUM(G3+G13:G22)+G7', v: 0 },
    I26: { f: '=SUM(I3+I13:I22)', v: 0 },
    F27: ' DPH',
    B28: 'CELKOVÁ SUMA s DPH',
    B30: 'POZNÁMKA:',
    B31: 'Poznámka 1',
    B32: `Poznámka${NB} 2`,
    B34: 'TERMÍN DODANIA:',
    B35: 'cca. 3 týždne',
    B36: 'druhý text termínu',
    B38: 'PLATOBNÉ PODMIENKY:',
    B39: '30% záloha',
    B40: '70,5 % po dokončení',
    B41: 'bez percent',
    B45: 'osamotený text',
  },
})

describe('rozbor hárku – všeobecné pravidlá', () => {
  const v = rozoberHarok(HAROK, KONFIG, '0.25')
  const m = v.modul
  const p = (riadok: number) => {
    const x = m.polozky.find((y) => y.id === `test-r${riadok}`)
    if (!x) throw new Error(`chýba r${riadok}`)
    return x
  }

  it('sekcie, položky, prirážka modulu z najčastejšieho vzorca', () => {
    expect(m.sekcie).toEqual([
      { id: 'test-s1', nazov: 'Sekcia A', poradie: 1 },
      { id: 'test-s2', nazov: 'Sekcia B', poradie: 2 },
    ])
    expect(m.polozky.map((x) => x.id)).toEqual([7, 8, 9, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24].map((r) => `test-r${r}`))
    expect(m.polozky.map((x) => x.poradie)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])
    expect(m.prirazka).toBe('0.2')
    expect(m.zapnuty).toBe(true)
    expect(v.zdroj['test-r20']).toEqual({ harok: 'Test', riadok: 20 })
  })

  it('polia položky: predmet, výkres, popis, dodávateľ zo sekcie, interná poznámka, číslo', () => {
    expect(p(7)).toMatchObject({
      sekciaId: 'test-s1',
      predmet: 'Prvá položka',
      mnozstvo: '2',
      mj: 'ks',
      vykres: '01_02, 01_03',
      dodavatel: 'DOD',
      internaPoznamka: 'interná',
      rezim: 'inherit',
      udaje: { cislo: '1' },
    })
    expect(p(8)).toMatchObject({ mnozstvo: '3.5', mj: '', rezim: 'own', vlastnaPrirazka: '0.5', udaje: { popis: 'NIKO biela' } })
    expect(p(9)).toMatchObject({ mnozstvo: '2', dodavatel: 'Iný', rezim: 'inherit', udaje: { mnozstvoVyraz: '=C7' } })
    expect(p(13)).toMatchObject({ sekciaId: 'test-s2', mnozstvo: null, dodavatel: '' })
    expect(p(14)).toMatchObject({ nakupMj: null, rezim: 'inherit' })
    expect(p(15)).toMatchObject({ predmet: '', rezim: 'fixed', pevnaCena: '3', udaje: { predajVyraz: '=F15*$Z$1' } })
    expect(p(16)).toMatchObject({ nakupMj: '2', rezim: 'inherit', udaje: { nakupVyraz: '=1+1' } })
    expect(p(17)).toMatchObject({ nakupMj: null })
    expect(p(21)).toMatchObject({ mnozstvo: '6', rezim: 'fixed', pevnaCena: '15', udaje: { mnozstvoVyraz: '=2*3', predajVyraz: '=10+5' } })
    expect(p(22)).toMatchObject({ nakupMj: '0', rezim: 'inherit' })
  })

  it('chybný vzorec „celkom“ s odkazom na iný riadok → pevná cena z uloženej hodnoty a interná poznámka (E2)', () => {
    expect(p(20)).toMatchObject({ rezim: 'fixed', pevnaCena: '12', vlastnaPrirazka: null })
    expect(p(20).internaPoznamka).toBe(
      `Chyba vzorca v Exceli: I20 =H20*C21 odkazuje na riadok 21. Excel predáva za 24,00${NB}€ namiesto 12,00${NB}€; ` +
        `pre zhodu so súčtom Excelu je položka importovaná s pevnou cenou 12,00${NB}€/MJ.`,
    )
  })

  it('mimo súčtu: nacenená položka mimo SUM → zapocitana false; bez ceny iba informácia', () => {
    expect(p(23).zapocitana).toBe(false)
    expect(p(24).zapocitana).toBe(true)
    expect(m.polozky.filter((x) => !x.zapocitana).map((x) => x.id)).toEqual(['test-r23'])
  })

  it('texty pod tabuľkou: poznámky, voľný text termínu, splátky, nezaradené texty', () => {
    expect(m.poznamky).toEqual(['Poznámka 1', 'Poznámka 2'])
    expect(m.termin).toEqual({ rezim: 'dohoda', od: null, do: null, text: 'cca. 3 týždne' })
    expect(m.platby).toEqual([
      { podiel: '0.3', udalost: 'záloha' },
      { podiel: '0.705', udalost: 'po dokončení' },
    ])
  })

  it('problémy so závažnosťou, bunkou a slovenským textom', () => {
    expect(v.problemy.map((x) => `${x.zavaznost} ${x.bunka} ${x.kod}`)).toEqual([
      'varovanie C8 cisloAkoText',
      'info D8 chybaMj',
      'varovanie C9 vzorecSOdkazom',
      'chyba C13 textVCiselnomPoli',
      'chyba F14 chybaVBunke',
      'varovanie B15 chybaPredmet',
      'varovanie H15 vzorecSOdkazom',
      'varovanie F17 nerozpoznanyVzorec',
      'varovanie G18 rozdielRiadku',
      'varovanie I19 rozdielRiadku',
      'varovanie I20 chybnyVzorecRiadka',
      'varovanie B23 mimoSuctu',
      'info B24 mimoSuctuBezCeny',
      'varovanie G26 dvojitySucet',
      'varovanie H16 chybaVzorecPredaja',
      'info null skryteRiadky',
      'varovanie B36 nezaradenyText',
      'varovanie B41 nezaradenyText',
      'varovanie B45 nezaradenyText',
      'varovanie G26 rozdielSuctu',
      'varovanie I26 rozdielSuctu',
    ])
    const text = (bunka: string, kod: string) => v.problemy.find((x) => x.bunka === bunka && x.kod === kod)?.text
    expect(text('C13', 'textVCiselnomPoli')).toBe('Text v číselnom poli (množstvo): „abc“ – hodnota sa neimportovala.')
    expect(text('C8', 'cisloAkoText')).toBe('množstvo: číslo zapísané ako text „3,5“ – importované ako 3.5.')
    expect(text('F14', 'chybaVBunke')).toBe('nákup za MJ: bunka obsahuje chybu Excelu #REF! – hodnota sa neimportovala.')
    expect(text('B23', 'mimoSuctu')).toBe(
      'Položka je v Exceli mimo súčtu (riadok 23 nie je v G26 =SUM(G3+G13:G22)+G7; riadok 23 nie je v I26 =SUM(I3+I13:I22)) – importovaná ako „mimo súčtu“.',
    )
    expect(text('G26', 'dvojitySucet')).toBe('Súčet G26 počíta riadky 7 dvakrát (priamo aj cez súčet sekcie); aplikácia ich počíta raz.')
    expect(v.problemy.find((x) => x.kod === 'skryteRiadky')?.text).toBe('Riadky 13–14 sú v Exceli skryté – položky sa importovali.')
    expect(v.problemy.every((x) => x.harok === 'Test')).toBe(true)
    expect(v.problemy.find((x) => x.bunka === 'C13')?.polozkaId).toBe('test-r13')
    expect(v.problemy.find((x) => x.kod === 'skryteRiadky')?.polozkaId).toBeUndefined()
    expect(v.problemy.find((x) => x.bunka === 'B15')?.polozkaId).toBe('test-r15')
  })

  it('engine nad importovaným modulom počíta bez chýb', () => {
    const r = vypocitajModul(m, { vymery: null, sadzbaDph: '0.23' })
    expect(r.mimoSuctu).toBe(1)
    expect([r.bezCeny, r.bezMnozstva]).toEqual([3, 1])
  })
})

describe('rozbor hárku – okrajové prípady', () => {
  it('bez súčtového riadka alebo bez hlavičky: prázdny vypnutý modul a chyba', () => {
    const bezSuctu = rozoberHarok(harokTestu('X', { bunky: { B4: 'predmet', C4: 'množstvo' } }), KONFIG, '0.25')
    expect(bezSuctu.modul).toMatchObject({ zapnuty: false, polozky: [], prirazka: '0.25' })
    expect(bezSuctu.problemy.map((x) => x.kod)).toEqual(['chybaSuctovyRiadok'])
    const bezHlavicky = rozoberHarok(harokTestu('X', { bunky: { B7: 'Položka', C7: 1, B9: 'Celková suma bez DPH' } }), KONFIG, '0.25')
    expect(bezHlavicky.modul.zapnuty).toBe(false)
    expect(bezHlavicky.problemy.map((x) => x.kod)).toEqual(['chybaHlavicka'])
  })

  it('implicitná sekcia, bloky ako predmet, prirážka z parametra pri remíze, konfigurovaná prirážka', () => {
    const h = harokTestu('X', {
      bunky: {
        B3: 'Blok A',
        C3: 'množstvo',
        B4: 'podnázov',
        C5: 1,
        D5: 'ks',
        F5: 10,
        H5: { f: '=F5*1.3' },
        B6: 'č',
        C6: 'množstvo',
        B8: 'Vlastná',
        C8: 1,
        D8: 'ks',
        F8: 10,
        H8: { f: '=F8' },
        B10: 'CELKOVÁ SUMA bez DPH',
        G10: { f: '=SUM(G5:G8)' },
        I10: { f: '=SUM(I5:I8)' },
      },
    })
    const v = rozoberHarok(h, KONFIG, '0.25')
    expect(v.modul.sekcie).toEqual([{ id: 'test-s1', nazov: 'Test', poradie: 1 }])
    expect(v.modul.polozky.map((x) => [x.predmet, x.rezim, x.vlastnaPrirazka, x.udaje.blok])).toEqual([
      ['Blok A – podnázov', 'own', '0.3', 'Blok A'],
      ['Vlastná', 'own', '0', undefined],
    ])
    expect(v.modul.prirazka).toBe('0.25')
    expect(v.problemy.find((x) => x.kod === 'prirazkaZParametra')?.text).toBe(
      `Hárok nemá jednotnú prirážku – modul dostal predvolenú prirážku 25,0${NB}%.`,
    )
    const s = rozoberHarok(h, { ...KONFIG, prirazka: '0.30' }, '0.25')
    expect(s.modul.prirazka).toBe('0.3')
    expect(s.modul.polozky.map((x) => x.rezim)).toEqual(['inherit', 'own'])
  })

  it('sekcie z blokov (Dvere), nepomenovaný blok, výkres alebo kód podľa hlavičky bloku, nula = bez ceny', () => {
    const h = harokTestu('X', {
      bunky: {
        B3: 'Dvere',
        C3: 'množstvo',
        K3: 'výkres',
        B5: 'Krídlo',
        C5: 1,
        D5: 'ks',
        K5: '10_01',
        F5: 0,
        H5: { f: '=F5*1.2' },
        B6: 'predmet',
        C6: 'množstvo',
        K6: 'kód produktu',
        B8: 'Batéria',
        C8: 1,
        D8: 'ks',
        K8: 523118,
        F8: 0,
        H8: { f: '=F8*1.1' },
        B10: 'CELKOVÁ SUMA bez DPH',
      },
    })
    const stlpce = { ...KONFIG.stlpce, E: 'popis' as const, K: 'vykresAleboKod' as const }
    const v = rozoberHarok(h, { ...KONFIG, stlpce, sekcieZBlokov: true, nulaJeBezCeny: true, prirazka: '0.2' }, '0.25')
    expect(v.modul.sekcie.map((s) => s.nazov)).toEqual(['Dvere', 'Test'])
    expect(v.modul.polozky.map((x) => [x.sekciaId, x.vykres, x.udaje.kodProduktu, x.nakupMj])).toEqual([
      ['test-s1', '10_01', undefined, null],
      ['test-s2', '', '523118', null],
    ])
    expect(v.problemy.map((x) => `${x.bunka} ${x.kod}`)).toEqual(['F5 nulovaCena', 'F8 nulovaCena', 'H8 prirazkaExcelu'])
    expect(v.problemy[2]?.text).toBe(
      `Položka bez ceny: Excel by predával s prirážkou 10,0${NB}% (modul 20,0${NB}%); po nacenení dostane prirážku modulu.`,
    )
  })

  it('Stavba_materiál: množstvo D + E, text v E = MJ; cenník − rabat; termín bez textu', () => {
    const h = harokTestu('X', {
      bunky: {
        B3: 'predmet',
        D3: 'množstvo',
        E3: 'MJ',
        B5: 'Lepidlo',
        D5: 2,
        E5: 'ks',
        F5: 1,
        H5: { f: '=F5*1.1' },
        B6: 'SDK',
        E6: 14.4,
        F6: 0,
        B7: 'Sedačka',
        D7: 1,
        E7: 'ks',
        F7: { f: '=H7-(H7*0.15)', v: 1820.7 },
        H7: 2142,
        B8: 'Prázdne',
        E8: 'ks',
        B10: 'CELKOVÁ SUMA bez DPH',
        B11: 'CELKOVÁ SUMA s DPH',
        B13: 'TERMÍN DODANIA:',
      },
    })
    const stlpce = { ...KONFIG.stlpce, C: 'cislo' as const, A: 'vykres' as const, D: 'mnozstvo' as const, E: 'mjAleboMnozstvo' as const }
    const v = rozoberHarok(h, { ...KONFIG, stlpce, nulaJeBezCeny: true }, '0.25')
    expect(v.modul.polozky.map((x) => [x.predmet, x.mnozstvo, x.mj, x.nakupMj, x.rezim, x.cennikovaCena, x.rabat])).toEqual([
      ['Lepidlo', '2', 'ks', '1', 'inherit', null, null],
      ['SDK', '14.4', '', null, 'inherit', null, null],
      ['Sedačka', '1', 'ks', '1820.7', 'list', '2142', '0.15'],
      ['Prázdne', null, 'ks', null, 'inherit', null, null],
    ])
    expect(v.problemy.map((x) => `${x.bunka} ${x.kod}`)).toEqual(['E6 chybaMj', 'F6 nulovaCena', 'B13 bezTerminu'])
  })

  it('chybný vzorec s uloženou hodnotou s plávajúcou čiarkou: pevná cena na 4 desatinné miesta (kolo k20 A1)', () => {
    // ROZPOCET_VZOR.xlsx, Elektroinštalácia I38: Excel uložil 30.800000000000004 – databáza drží cenu MJ na 4 miesta
    const h = harokTestu('X', {
      bunky: {
        B3: 'predmet',
        C3: 'množstvo',
        B5: 'Hrebeň',
        C5: 1,
        D5: 'ks',
        F5: 11,
        H5: { f: '=F5*1.4', v: 15.4 },
        I5: { f: '=H5*C6', v: 30.800000000000004 },
        B6: 'Tri kusy',
        C6: 3,
        D6: 'ks',
        F6: 10,
        H6: { f: '=F6*1.2', v: 12 },
        I6: { f: '=H6*C5', v: 30.800000000000004 },
        B8: 'CELKOVÁ SUMA bez DPH',
        I8: { f: '=SUM(I5:I6)', v: 61.60000000000001 },
      },
    })
    const v = rozoberHarok(h, KONFIG, '0.25')
    const [hreben, tri] = v.modul.polozky
    expect(hreben).toMatchObject({ rezim: 'fixed', pevnaCena: '30.8' })
    // 30,800000000000004 / 3 = 10,2666… → 10,2667 €/MJ (riadok 30,80 € ako v Exceli)
    expect(tri).toMatchObject({ rezim: 'fixed', pevnaCena: '10.2667' })
    expect(tri?.internaPoznamka).toContain(`importovaná s pevnou cenou 10,27${NB}€/MJ`)
    const vysledok = vypocitajModul(v.modul, { vymery: null, sadzbaDph: '0' })
    expect(vysledok.predaj.zaokruhlene).toBe('61.60')
    // riadok s pevnou cenou na 4 miesta sa s Excelom porovná na centy – žiadny „rozdiel 30,80 € / 30,80 €“
    expect(v.problemy.map((x) => `${x.bunka} ${x.kod}`)).toEqual(['I5 chybnyVzorecRiadka', 'I6 chybnyVzorecRiadka', 'null prirazkaZParametra'])
  })

  it('konfigurácia bez povinného stĺpca je chyba', () => {
    expect(() => rolyStlpcov({ ...KONFIG, stlpce: { B: 'predmet', C: 'mnozstvo' } })).toThrow(
      'Konfigurácia hárku „Test“: chýba stĺpec pre nakupMj, nakupCelkom, predajMj, predajCelkom.',
    )
  })
})
