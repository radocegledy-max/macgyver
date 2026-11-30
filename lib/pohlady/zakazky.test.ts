import { beforeAll, describe, expect, it } from 'vitest'
import { porovnajRozpocty } from '@/lib/data/porovnanie'
import type { PrehladVerzie, PrehladZakazky } from '@/lib/data/typy'
import { vzorovaZakazkaZExcelu } from '@/lib/import'
import type { ProblemImportu } from '@/lib/import/typy'
import { NB } from '@/lib/kalkulacia/format'
import type { Rozpocet } from '@/lib/kalkulacia/typy'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { citajSubor } from '@/lib/testy/data'
import {
  cielOtvorenia,
  hodnotaPola,
  kartaZakazky,
  maFiremneUdaje,
  nazovPola,
  NAZVY_PROBLEMOV,
  bezInternych,
  pohladPorovnania,
  riadkyVerzii,
  rozdielEur,
  skratkaVerzie,
  stavIcDphKlienta,
  textOvereniaKlienta,
  textPoctuZakaziek,
  uzkyRiadokPorovnania,
  zoskupProblemy,
} from './zakazky'

const s = (t: string) => t.replaceAll('_', NB)

let vzor: Awaited<ReturnType<typeof vzorovaZakazkaZExcelu>>
beforeAll(async () => {
  vzor = await vzorovaZakazkaZExcelu(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))
})

function po(r: Rozpocet, operacie: Operacia[]): Rozpocet {
  const v = aplikujDavku(r, operacie)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

const ZAKAZKA: PrehladZakazky = {
  id: 'z1',
  cislo: '2026-001',
  nazov: 'VZOR – s klimatizáciami',
  stav: 'rozpracovane',
  klient: { meno: null, adresa: null, email: null, telefon: null, ico: null, dic: null, icDph: null, vies: null },
  firma: { id: 'f1', nazov: 'Firma s. r. o.' },
  verzia: { id: 'v1', cislo: 1, stav: 'rozpracovana', uzamknuta: false },
  pocetVerzii: 1,
  sumy: { naklad: '55472.01', bezDph: '66131.21', dph: '15210.18', sDph: '81341.39', platitelDph: true, zisk: '10659.20', pocetModulov: 18, pocetSUpozornenim: 4 },
  zmenene: { kedy: '2026-11-12T09:05:00Z', kto: 'Eva Nováková' },
  archivovana: null,
  verziaRiadku: 3,
  aiPovolene: true,
}

describe('karty zákaziek (Main:270–282, R34)', () => {
  it('počet zákaziek so skloňovaním', () => {
    expect([0, 1, 2, 4, 5, 21].map(textPoctuZakaziek)).toEqual(
      ['0_zákaziek', '1_zákazka', '2_zákazky', '4_zákazky', '5_zákaziek', '21_zákaziek'].map(s),
    )
  })

  it('karta vzoru: zástupné texty klienta, sumy, „14 z 18 bez upozornení“, aktívna', () => {
    const k = kartaZakazky(ZAKAZKA, 'z1')
    expect(k).toMatchObject({
      nazov: 'VZOR – s klimatizáciami',
      popis: 'verzia 1 · [KLIENT] · [ADRESA]',
      bezDph: '66131.21',
      sDph: '81341.39',
      zisk: '10659.20',
      odznak: '14 z 18 bez upozornení',
      ton: 'warn',
      aktivna: true,
      odoslana: false,
      zmenene: '12. 11. 2026 o 10:05 · Eva Nováková',
      archivovana: false,
    })
  })

  it('klient vyplnený, bez upozornení, bez verzie, archivovaná', () => {
    const k = kartaZakazky(
      {
        ...ZAKAZKA,
        klient: { ...ZAKAZKA.klient, meno: 'Ján Novák', adresa: 'Hlavná 1' },
        sumy: { ...(ZAKAZKA.sumy as NonNullable<PrehladZakazky['sumy']>), pocetSUpozornenim: 0 },
        verzia: { id: 'v2', cislo: 2, stav: 'odoslana', uzamknuta: true },
        archivovana: '2026-11-12T10:00:00Z',
      },
      'ina',
    )
    expect(k).toMatchObject({ popis: 'verzia 2 · Ján Novák · Hlavná 1', ton: 'profit', odznak: '18 z 18 bez upozornení', aktivna: false, odoslana: true, archivovana: true })
    const prazdna = kartaZakazky({ ...ZAKAZKA, verzia: null, sumy: null, zmenene: { kedy: 'zly', kto: null } }, null)
    expect(prazdna).toMatchObject({ popis: 'bez verzie · [KLIENT] · [ADRESA]', bezDph: null, odznak: '', zmenene: '' })
  })
})

describe('firma a firemný odberateľ (kolo k9)', () => {
  const vies = (stav: 'platne' | 'neplatne', icDph = 'SK2020000006') => ({ stav, icDph, kedy: '2026-11-24T10:00:00Z', nazov: 'ODBERATEĽ VZOR a. s.', adresa: 'Testovacia 5\n040 01 Košice' })

  it('karta nesie firmu zákazky; prázdny názov = „Firma bez názvu“', () => {
    expect(kartaZakazky(ZAKAZKA, null).firma).toEqual({ id: 'f1', nazov: 'Firma s. r. o.' })
    expect(kartaZakazky({ ...ZAKAZKA, firma: { id: 'f2', nazov: ' ' } }, null).firma).toEqual({ id: 'f2', nazov: 'Firma bez názvu' })
  })

  it('stav IČ DPH: chýba, neoverené, platné / neplatné iba pre to isté číslo', () => {
    expect(stavIcDphKlienta({ icDph: null, vies: null })).toBe('chyba')
    expect(stavIcDphKlienta({ icDph: ' ', vies: vies('platne') })).toBe('chyba')
    expect(stavIcDphKlienta({ icDph: 'SK2020000006', vies: null })).toBe('neoverene')
    expect(stavIcDphKlienta({ icDph: 'SK2020000006', vies: vies('platne') })).toBe('platne')
    expect(stavIcDphKlienta({ icDph: 'sk 2020000006', vies: vies('platne') })).toBe('platne')
    expect(stavIcDphKlienta({ icDph: 'SK2020000006', vies: vies('neplatne') })).toBe('neplatne')
    // výsledok pre iné číslo neplatí
    expect(stavIcDphKlienta({ icDph: 'SK2020000001', vies: vies('platne') })).toBe('neoverene')
  })

  it('firemné údaje a tichý riadok overenia v údajoch zákazky', () => {
    expect(maFiremneUdaje({ ico: null, dic: null, icDph: null })).toBe(false)
    expect(maFiremneUdaje({ ico: '', dic: ' ', icDph: null })).toBe(false)
    expect(maFiremneUdaje({ ico: null, dic: '2020000006', icDph: null })).toBe(true)
    expect(textOvereniaKlienta({ icDph: null, vies: null })).toBeNull()
    expect(textOvereniaKlienta({ icDph: 'SK2020000006', vies: null })).toEqual({ text: 'Neoverené vo VIES', ton: 'tichy' })
    expect(textOvereniaKlienta({ icDph: 'SK2020000006', vies: vies('platne') })).toEqual({ text: 'Platné vo VIES · overené 24. 11. 2026', ton: 'platne' })
    expect(textOvereniaKlienta({ icDph: 'SK2020000006', vies: vies('neplatne') })).toEqual({ text: 'Vo VIES nie je platné · overené 24. 11. 2026', ton: 'vystraha' })
    expect(textOvereniaKlienta({ icDph: 'SK2020000006', vies: { ...vies('platne'), kedy: 'zly' } })).toEqual({ text: 'Platné vo VIES', ton: 'platne' })
  })
})

describe('verzie rozpočtu', () => {
  const v = (cislo: number, uzamknuta: boolean): PrehladVerzie => ({
    id: `v${cislo}`,
    cislo,
    stav: uzamknuta ? 'odoslana' : 'rozpracovana',
    uzamknuta: uzamknuta ? { kedy: '2026-11-12T09:00:00Z', kto: 'Eva Nováková' } : null,
    vytvorene: { kedy: '2026-11-11T08:30:00Z', kto: null },
    zdrojovaVerziaId: null,
    cisloPonuky: null,
    sumy: { ...(ZAKAZKA.sumy as NonNullable<PrehladZakazky['sumy']>) },
  })

  it('najnovšia prvá, stav, kto a kedy odoslal, otvorená verzia', () => {
    expect(riadkyVerzii([v(2, false), v(1, true)], 'v1')).toEqual([
      { id: 'v2', cislo: 2, nazov: 'Verzia 2', stav: 'rozpracovaná', uzamknuta: false, kto: 'vytvorená 11. 11. 2026 o 09:30', bezDph: '66131.21', posledna: true, otvorena: false },
      { id: 'v1', cislo: 1, nazov: 'Verzia 1', stav: 'odoslaná', uzamknuta: true, kto: 'odoslaná 12. 11. 2026 o 10:00 · Eva Nováková', bezDph: '66131.21', posledna: false, otvorena: true },
    ])
    expect(riadkyVerzii([], null)).toEqual([])
  })
})

describe('problémy importu Excelu', () => {
  it('zoskupené podľa závažnosti a kódu, najčastejšie prvé, najviac 3 príklady', () => {
    const skupiny = zoskupProblemy(vzor.problemy)
    expect(skupiny.map((g) => g.zavaznost)).toEqual(['varovanie', 'info'].filter((z) => vzor.problemy.some((p) => p.zavaznost === z)))
    expect(skupiny.reduce((n, g) => n + g.pocet, 0)).toBe(vzor.problemy.length)
    for (const g of skupiny) {
      expect(g.druhy.reduce((n, x) => n + x.pocet, 0)).toBe(g.pocet)
      expect(g.druhy.map((x) => x.pocet)).toEqual([...g.druhy.map((x) => x.pocet)].sort((a, b) => b - a))
      for (const x of g.druhy) {
        expect(x.priklady.length).toBe(Math.min(3, x.pocet))
        expect(x.dalsie).toBe(x.pocet - x.priklady.length)
        expect(x.nazov).toBe(NAZVY_PROBLEMOV[x.kod])
      }
    }
    // riadkov na obrazovke je rádovo menej ako problémov
    expect(skupiny.flatMap((g) => g.druhy).length).toBeLessThan(vzor.problemy.length / 5)
  })

  it('miesto problému (hárok!bunka), celý zošit bez miesta, chyby ako prvé', () => {
    const p: ProblemImportu[] = [
      { harok: null, bunka: null, zavaznost: 'info', kod: 'nepouzityHarok', text: 'Hárok „X“ sa neimportuje.' },
      { harok: 'Stavba', bunka: 'F12', zavaznost: 'chyba', kod: 'chybaVBunke', text: '#REF!' },
      { harok: 'Okná', bunka: null, zavaznost: 'varovanie', kod: 'chybaHlavicka', text: 'Hlavička chýba.' },
    ]
    expect(zoskupProblemy(p, 1)).toEqual([
      { zavaznost: 'chyba', nazov: 'Chyby', pocet: 1, druhy: [{ kod: 'chybaVBunke', nazov: 'Chyba v bunke', pocet: 1, priklady: ['Stavba!F12 – #REF!'], dalsie: 0 }] },
      { zavaznost: 'varovanie', nazov: 'Upozornenia', pocet: 1, druhy: [{ kod: 'chybaHlavicka', nazov: 'Chýba hlavička tabuľky', pocet: 1, priklady: ['Okná – Hlavička chýba.'], dalsie: 0 }] },
      { zavaznost: 'info', nazov: 'Na vedomie', pocet: 1, druhy: [{ kod: 'nepouzityHarok', nazov: 'Hárok sa neimportuje', pocet: 1, priklady: ['Hárok „X“ sa neimportuje.'], dalsie: 0 }] },
    ])
  })
})

describe('porovnanie verzií', () => {
  it('zmena jednej ceny: zmenená položka po poliach, rozdiel modulu a zákazky', () => {
    const r = vzor.rozpocet
    const stavba = r.moduly.find((m) => m.kod === 'stavba-praca')
    const p = stavba?.polozky.find((x) => x.nakupMj !== null) as NonNullable<typeof stavba>['polozky'][number]
    const nova = po(r, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: p.id, zmeny: { nakupMj: '100' } }])
    const pohlad = pohladPorovnania(porovnajRozpocty(r, nova))
    expect(pohlad.bezZmien).toBe(false)
    expect(pohlad.zmenene).toHaveLength(1)
    // číslo konfigurátora na dve miesta ako v Ponuke (kolo k20 C4); nákup je interný údaj
    expect(pohlad.zmenene[0]).toMatchObject({ predmet: p.predmet, modul: '01 Stavba – práca' })
    expect(pohlad.zmenene[0]?.zmeny).toEqual([{ pole: 'Nákup / MJ', stara: hodnotaPola('nakupMj', p.nakupMj), nova: s('100,00_€'), interne: true }])
    expect(pohlad.moduly.map((m) => [m.cislo, m.polozky])).toEqual([[1, s('1_zmenená')]])
    expect(pohlad.moduly[0]?.rozdiel.startsWith('+')).toBe(true)
    expect(pohlad.sucty.map((x) => [x.popis, x.zmenene])).toEqual([
      ['Spolu bez DPH', true],
      ['DPH', true],
      ['Spolu s DPH', true],
      ['Zisk', true],
    ])
    expect(pohlad.pridane).toEqual([])
    expect(pohladPorovnania(porovnajRozpocty(r, r))).toMatchObject({ bezZmien: true, moduly: [], zmenene: [] })
    // obe verzie firmy, ktorá nie je platiteľ DPH (kolo k10): jedna suma Spolu; zmiešané: trojica (DPH 0 pri neplatiteľovi)
    const bezDph = pohladPorovnania(porovnajRozpocty(r, nova, { stara: false, nova: false }))
    expect(bezDph.sucty.map((x) => x.popis)).toEqual(['Spolu', 'Zisk'])
    expect(bezDph.sucty[0]?.nova).toBe(pohlad.sucty[0]?.nova)
    const zmiesane = pohladPorovnania(porovnajRozpocty(r, nova, { stara: true, nova: false }))
    expect(zmiesane.sucty.map((x) => x.popis)).toEqual(['Spolu bez DPH', 'DPH', 'Spolu s DPH', 'Zisk'])
    expect(zmiesane.sucty[1]?.nova).toBe('0.00')
  })

  it('bez interných údajov (vypnuté „Zobraziť náklad a zisk“): bez riadku Zisk a bez zmien nákupu a prirážok (kolo k20 C4)', () => {
    const r = vzor.rozpocet
    const stavba = r.moduly.find((m) => m.kod === 'stavba-praca') as Rozpocet['moduly'][number]
    const p = stavba.polozky.find((x) => x.nakupMj !== null) as Rozpocet['moduly'][number]['polozky'][number]
    const nova = po(r, [
      { typ: 'polozka.uprav', modul: 'stavba-praca', id: p.id, zmeny: { nakupMj: '100', mnozstvo: '7' } },
      { typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { prirazka: '0.3' } },
    ])
    const plne = pohladPorovnania(porovnajRozpocty(r, nova))
    expect(plne.moduly[0]?.zmeny.map((z) => z.pole)).toEqual(['Prirážka modulu'])
    const bez = bezInternych(plne)
    expect(bez.sucty.map((x) => x.popis)).toEqual(['Spolu bez DPH', 'DPH', 'Spolu s DPH'])
    expect(bez.moduly.map((m) => [m.cislo, m.zmeny, m.rozdiel])).toEqual([[1, [], plne.moduly[0]?.rozdiel]])
    const zmenena = bez.zmenene.find((x) => x.id === p.id)
    expect(zmenena?.zmeny.map((z) => z.pole)).toEqual(['Množstvo'])
    expect(zmenena?.predaj).toBe(plne.zmenene.find((x) => x.id === p.id)?.predaj)
    expect(JSON.stringify(bez)).not.toMatch(/Nákup|Prirážka|Zisk/)
    const bezDph = bezInternych(pohladPorovnania(porovnajRozpocty(r, nova, { stara: false, nova: false })))
    expect(bezDph.sucty.map((x) => x.popis)).toEqual(['Spolu'])
  })

  it('pridaná a odobratá položka, výmera, sekcia, DPH zákazky', () => {
    const r = vzor.rozpocet
    const stavba = r.moduly.find((m) => m.kod === 'stavba-praca') as Rozpocet['moduly'][number]
    const prva = stavba.polozky[0] as Rozpocet['moduly'][number]['polozky'][number]
    const nova = po(r, [
      { typ: 'polozka.odstran', modul: 'stavba-praca', id: prva.id },
      { typ: 'vymera.uprav', kod: 'steny', zmeny: { hodnota: '80' } },
      { typ: 'sekcia.uprav', modul: 'stavba-praca', id: prva.sekciaId, zmeny: { nazov: 'Búracie práce' } },
      { typ: 'rozpocet.uprav', zmeny: { prenesenieDanovejPovinnosti: true } },
    ])
    const p = pohladPorovnania(porovnajRozpocty(r, nova))
    expect(p.odobrate.map((x) => x.predmet)).toEqual([prva.predmet])
    expect(p.vymery).toEqual([{ nazov: 'Plocha stien', zmeny: [{ pole: 'Hodnota', stara: '72,8', nova: '80' }] }, expect.objectContaining({ nazov: 'Maľba biela' })])
    expect(p.sekcie[0]).toMatch(/^Sekcia „.*“ → „Búracie práce“ \(01 Stavba – práca\)$/)
    expect(p.zakazka).toEqual([{ pole: 'Prenesenie daňovej povinnosti', stara: 'nie', nova: 'áno' }])
    expect(p.prepocitane).toBeGreaterThan(0)
    const spat = pohladPorovnania(porovnajRozpocty(nova, r))
    expect(spat.pridane.map((x) => x.predmet)).toEqual([prva.predmet])
  })

  it('názvy a hodnoty polí', () => {
    expect(nazovPola('udaje.miestnost')).toBe('Údaje – miestnost')
    expect(nazovPola('neznáme')).toBe('neznáme')
    expect(hodnotaPola('vlastnaPrirazka', '0.25')).toBe(s('25,0_%'))
    expect(hodnotaPola('mnozstvo', '2.5')).toBe('2,5')
    expect(hodnotaPola('rezim', 'fixed')).toBe('pevná cena')
    expect(hodnotaPola('mj', 'm2')).toBe('m²')
    expect(hodnotaPola('modul', 'okna')).toBe('Okná')
    expect(hodnotaPola('poznamky', ['a', 'b'])).toBe(s('2_záznamy'))
    expect(hodnotaPola('termin', { rezim: 'dohoda' })).toBe('zmenené')
    expect(hodnotaPola('predmet', '')).toBe('—')
    expect(hodnotaPola('predmet', 'Text')).toBe('Text')
    expect([rozdielEur('12.5'), rozdielEur('-3'), rozdielEur('0')]).toEqual([s('+12,50_€'), s('-3,00_€'), s('0,00_€')])
  })
})

describe('kde pokračovať pri otvorení zákazky', () => {
  it('s ocenenými položkami Ponuka, prázdna (aj bez rozpočtu) krok 1', () => {
    expect(cielOtvorenia('526.48')).toBe('ponuka')
    expect(cielOtvorenia('0')).toBe('konfiguratory')
    expect(cielOtvorenia('0.00')).toBe('konfiguratory')
    expect(cielOtvorenia(null)).toBe('konfiguratory')
  })
})

describe('porovnanie verzií pri úzkej šírke (kolo k22 C7)', () => {
  it('všetky tri sumy s označením verzie: „v1 … → v2 … (rozdiel)“', () => {
    const skratky = { stara: skratkaVerzie(1), nova: skratkaVerzie(2) }
    expect(skratky).toEqual({ stara: 'v1', nova: 'v2' })
    const r = uzkyRiadokPorovnania(skratky, { stara: '57886.52', nova: '54655.37', rozdiel: rozdielEur('-3231.15') })
    expect(r).toEqual({ stara: s('v1 57_886,52_€'), nova: s('v2 54_655,37_€'), rozdiel: s('(-3_231,15_€)') })
    expect(uzkyRiadokPorovnania(skratky, { stara: '3580.92', nova: '3645.23', rozdiel: rozdielEur('64.31') }).rozdiel).toBe(s('(+64,31_€)'))
  })
})
