import { describe, expect, it } from 'vitest'

import { overVstupSprievodcu } from '@/lib/ai/sprievodca'

import {
  chybaNazvu,
  chybaPdf,
  kladneCislo,
  MOZNOSTI,
  naFormData,
  overFormular,
  pocet,
  POLIA,
  PRAZDNY_FORMULAR,
  predvolenyNazov,
  prvePoleSChybou,
  zvolenyNavrh,
  type FormularSprievodcu,
} from './formular'

const BYT: FormularSprievodcu = {
  ...PRAZDNY_FORMULAR,
  typ: 'byt',
  rozsah: 'kompletná rekonštrukcia',
  plocha: '68',
  vyska: '2,65',
  izby: '3',
  kupelne: '1',
  wc: '1',
  standard: 'stredný',
  rozpocet: '60 000',
  termin: '2027-03-01',
  poznamka: '  Mení sa dispozícia.  ',
}

describe('polia formulára podľa dizajnu', () => {
  it('poradie, štítky a jednotky (Main:1436)', () => {
    expect(POLIA.map((p) => [p.stitok, p.jednotka])).toEqual([
      ['Typ objektu', ''],
      ['Rozsah', ''],
      ['Plocha', 'm²'],
      ['Výška', 'm'],
      ['Izby', ''],
      ['Kúpeľne', ''],
      ['WC', ''],
      ['Štandard', ''],
      ['Rozpočet klienta', '€'],
      ['Termín', ''],
    ])
    expect(POLIA.filter((p) => p.moznosti).map((p) => [p.kluc, p.moznosti])).toEqual([
      ['typ', ['Byt', 'Rodinný dom', 'Nebytový priestor']],
      ['rozsah', ['Kompletná rekonštrukcia', 'Čiastočná rekonštrukcia', 'Kúpeľňa', 'Kuchyňa', 'Podlahy a maľovanie', 'Iba zariadenie']],
      ['standard', ['Základný', 'Stredný', 'Vyšší']],
    ])
    // každé pole okrem dátumu má ukážkový zástupný text
    expect(POLIA.filter((p) => p.typ !== 'date' && !p.zastupny)).toEqual([])
  })

  it('zvolený návrh bez ohľadu na veľkosť písmen; vlastný text = null', () => {
    expect(zvolenyNavrh(MOZNOSTI.rozsah, ' kompletná REKONŠTRUKCIA ')).toBe('Kompletná rekonštrukcia')
    expect(zvolenyNavrh(MOZNOSTI.typ, 'chata')).toBeNull()
    expect(zvolenyNavrh(MOZNOSTI.standard, '')).toBeNull()
  })
})

describe('čísla z textu', () => {
  it('kladné číslo: čiarka, bodka, medzery, jednotky', () => {
    expect(kladneCislo('68')).toBe('68')
    expect(kladneCislo('68,5')).toBe('68.5')
    expect(kladneCislo(' 68.50 ')).toBe('68.5')
    expect(kladneCislo('1 200')).toBe('1200')
    expect(kladneCislo('45 000 €')).toBe('45000')
    expect(kladneCislo('68 m²')).toBe('68')
    expect(kladneCislo('2,65 m')).toBe('2.65')
    for (const zle of ['', '0', '-5', 'abc', '6,5,1', '1e3']) expect(kladneCislo(zle), zle).toBeNull()
  })

  it('počet: prázdne = 0, celé číslo 0 – 50', () => {
    expect(pocet('')).toBe(0)
    expect(pocet(' 3 ')).toBe(3)
    expect(pocet('50')).toBe(50)
    for (const zle of ['51', '1,5', '-1', 'dva']) expect(pocet(zle), zle).toBeNull()
  })
})

describe('validácia a prevod na VstupSprievodcu', () => {
  it('3-izbový byt 68 m² → vstup pre AI (bez názvu zákazky), server ho prijme', () => {
    const v = overFormular(BYT)
    expect(v).toEqual({
      ok: true,
      vstup: {
        typ: 'byt',
        rozsah: 'kompletná rekonštrukcia',
        standard: 'stredný',
        plocha: '68',
        vyska: '2.65',
        izby: 3,
        kupelne: 1,
        wc: 1,
        rozpocet: '60000',
        termin: '2027-03-01',
        poznamka: 'Mení sa dispozícia.',
      },
    })
    if (!v.ok) throw new Error('vstup')
    // to isté, čo pošle formulár, prejde serverovou schémou bez zmeny
    const fd = naFormData(v.vstup, null)
    expect(overVstupSprievodcu(Object.fromEntries(fd.entries()))).toEqual({ ok: true, vstup: v.vstup })
  })

  it('voliteľné polia prázdne → null a nuly', () => {
    const v = overFormular({ ...PRAZDNY_FORMULAR, typ: 'byt', rozsah: 'iba zariadenie', plocha: '28', standard: 'základný' })
    expect(v).toMatchObject({ ok: true, vstup: { vyska: null, izby: 0, kupelne: 0, wc: 0, rozpocet: null, termin: null, poznamka: '' } })
    if (!v.ok) throw new Error('vstup')
    expect(overVstupSprievodcu(Object.fromEntries(naFormData(v.vstup, null).entries()))).toEqual({ ok: true, vstup: v.vstup })
  })

  it('prázdny formulár: hlášky po slovensky pri povinných poliach, focus na prvé', () => {
    const v = overFormular(PRAZDNY_FORMULAR)
    expect(v).toEqual({
      ok: false,
      chyby: {
        typ: 'Zadajte typ objektu, napríklad byt.',
        rozsah: 'Zadajte rozsah, napríklad kompletná rekonštrukcia.',
        standard: 'Zadajte štandard, napríklad stredný.',
        plocha: 'Zadajte plochu v m², napríklad 68.',
      },
    })
    if (v.ok) throw new Error('chyby')
    expect(prvePoleSChybou(v.chyby)).toBe('typ')
    expect(prvePoleSChybou({ wc: 'x', poznamka: 'y' })).toBe('wc')
    expect(prvePoleSChybou({ poznamka: 'y' })).toBe('poznamka')
    expect(prvePoleSChybou({})).toBeNull()
  })

  it('neplatné hodnoty: každé pole má vlastnú hlášku', () => {
    const v = overFormular({
      ...BYT,
      plocha: '-68',
      vyska: '12',
      izby: 'tri',
      kupelne: '1,5',
      wc: '99',
      rozpocet: 'veľa',
      termin: '2027-02-30',
      typ: 'x'.repeat(101),
      poznamka: 'p'.repeat(2001),
    })
    expect(v).toEqual({
      ok: false,
      chyby: {
        typ: 'Typ objektu smie mať najviac 100 znakov.',
        plocha: 'Plocha musí byť kladné číslo, napríklad 68 alebo 68,5.',
        vyska: 'Výška môže byť najviac 10 m.',
        izby: 'Počet izieb musí byť celé číslo od 0 do 50.',
        kupelne: 'Počet kúpeľní musí byť celé číslo od 0 do 50.',
        wc: 'Počet WC musí byť celé číslo od 0 do 50.',
        rozpocet: 'Rozpočet klienta musí byť kladná suma v eurách, napríklad 45\u00a0000.',
        termin: 'Termín musí byť platný dátum.',
        poznamka: 'Poznámka smie mať najviac 2\u00a0000 znakov.',
      },
    })
    expect(overFormular({ ...BYT, plocha: '5001', vyska: 'vysoko', rozpocet: '100000001' })).toEqual({
      ok: false,
      chyby: {
        plocha: 'Plocha môže byť najviac 5\u00a0000\u00a0m².',
        vyska: 'Výška musí byť kladné číslo v metroch, napríklad 2,65.',
        rozpocet: 'Rozpočet klienta je príliš veľký.',
      },
    })
  })
})

describe('PDF výkres a odoslanie', () => {
  it('PDF: iba PDF do 10 MB', () => {
    expect(chybaPdf(null)).toBeNull()
    expect(chybaPdf({ name: 'vykres.pdf', type: 'application/pdf', size: 1000 })).toBeNull()
    expect(chybaPdf({ name: 'VYKRES.PDF', type: '', size: 1000 })).toBeNull()
    expect(chybaPdf({ name: 'foto.jpg', type: 'image/jpeg', size: 1000 })).toBe('Súbor nie je PDF.')
    expect(chybaPdf({ name: 'velky.pdf', type: 'application/pdf', size: 10 * 1024 * 1024 + 1 })).toBe('PDF je príliš veľké (najviac 10 MB).')
    expect(chybaPdf({ name: 'vykres.pdf', type: 'application/pdf', size: 9 * 1024 * 1024 })).toBeNull()
  })

  it('formulár pre POST /api/ai/sprievodca s PDF', () => {
    const v = overFormular(BYT)
    if (!v.ok) throw new Error('vstup')
    const pdf = new Blob(['%PDF-1.4'], { type: 'application/pdf' })
    const fd = naFormData({ ...v.vstup, vyska: null, rozpocet: null, termin: null }, pdf)
    expect([...fd.keys()]).toEqual(['typ', 'rozsah', 'standard', 'plocha', 'vyska', 'izby', 'kupelne', 'wc', 'rozpocet', 'termin', 'poznamka', 'pdf'])
    expect(fd.get('vyska')).toBe('')
    expect(fd.get('izby')).toBe('3')
    expect(fd.get('pdf')).toBeInstanceOf(Blob)
  })
})

describe('názov zákazky', () => {
  it('predvolený názov ako na serveri', () => {
    expect(predvolenyNazov(BYT)).toBe('Byt 68 m² – kompletná rekonštrukcia')
    expect(predvolenyNazov({ typ: '', plocha: '45,5', rozsah: '' })).toBe('Byt 45,5 m² – rekonštrukcia')
    expect(predvolenyNazov({ typ: 'dom', plocha: '', rozsah: 'x' })).toBe('')
    // návrhy z tlačidiel: rozsah za pomlčkou malým písmenom, vlastný text bez zmeny
    expect(predvolenyNazov({ typ: 'Rodinný dom', plocha: '120', rozsah: 'Kúpeľňa' })).toBe('Rodinný dom 120 m² – kúpeľňa')
    expect(predvolenyNazov({ typ: 'Byt', plocha: '50', rozsah: 'WC a predsieň' })).toBe('Byt 50 m² – WC a predsieň')
  })

  it('názov je povinný (najviac 200 znakov)', () => {
    expect(chybaNazvu('Byt Hlavná')).toBeNull()
    expect(chybaNazvu('   ')).toBe('Zadajte názov zákazky.')
    expect(chybaNazvu('n'.repeat(201))).toBe('Názov zákazky smie mať najviac 200 znakov.')
  })
})
