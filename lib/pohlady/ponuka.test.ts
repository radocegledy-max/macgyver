import { beforeAll, describe, expect, it } from 'vitest'
import { vzorovaZakazkaZExcelu } from '@/lib/import'
import { vypocitajZakazku, type Rozpocet } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { NB } from '@/lib/kalkulacia/format'
import { aplikujDavku } from '@/lib/operacie'
import { citajSubor } from '@/lib/testy/data'
import { ADRESA_XLSX, adresaPdf, adresaPdfVerzie, obsahPonuky, popisModulovPonuky, textPoctuVPonuke, zmenaVPonuke } from './ponuka'

const t = (x: string) => x.replaceAll(NB, ' ')

let vzor: Rozpocet
beforeAll(async () => {
  vzor = (await vzorovaZakazkaZExcelu(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))).rozpocet
})

describe('adresy exportov', () => {
  it('PDF celej ponuky, konfigurátora a vydanej verzie; XLSX', () => {
    expect(adresaPdf()).toBe('/api/export/pdf')
    expect(adresaPdf('stavba-praca')).toBe('/api/export/pdf?modul=stavba-praca')
    expect(adresaPdfVerzie('5a0e1c2d-7f3b-4c1a-9e2d-000000000001')).toBe('/api/export/pdf?verzia=5a0e1c2d-7f3b-4c1a-9e2d-000000000001')
    expect(ADRESA_XLSX).toBe('/api/export/xlsx')
  })
})

describe('obsah ponuky vzorovej zákazky', () => {
  it('17 konfigurátorov + réžia zvlášť, sumy z enginu, zlaté súčty', () => {
    const o = obsahPonuky(vzor, vypocitajZakazku(vzor))
    expect(o.moduly.map((m) => m.cislo)).toEqual(Array.from({ length: 17 }, (_, i) => i + 1))
    expect(o.rezia.map((m) => [m.cislo, m.nazov])).toEqual([[18, 'Režijné náklady']])
    expect(o.moduly.every((m) => m.vPonuke)).toBe(true)
    expect(o.moduly.find((m) => m.kod === 'stavba-praca')).toMatchObject({ predaj: '8893.58', upozornenie: '4 bez ceny', prazdny: false })
    expect(o.sucty).toEqual({ bezDph: '66131.21', dph: '15210.18', sDph: '81341.39', textDph: 'DPH 23 %'.replace(' %', `${NB}%`) })
    expect(t(textPoctuVPonuke(o.vPonuke))).toBe(`Ponuka obsahuje ${o.vPonuke} konfigurátorov`)
  })

  it('upozornenia, ktoré brzdia ponuku: bez ceny / bez množstva s prvou takou položkou', () => {
    const v = vypocitajZakazku(vzor)
    const o = obsahPonuky(vzor, v)
    const stavba = o.brzdy.find((b) => b.kod === 'stavba-praca')
    expect(stavba && t(stavba.text)).toBe('4 položky bez ceny')
    expect(stavba).toMatchObject({ bezCeny: true, ine: false })
    expect(v.moduly['stavba-praca']?.polozky[stavba?.polozkaId as string]?.bezCeny).toBe(true)
    // jeden riadok na konfigurátor, aj keď má položky bez ceny aj bez množstva
    const klima = o.brzdy.find((b) => b.kod === 'klimatizacie')
    expect(klima && t(klima.text)).toBe('6 položiek bez ceny · 36 bez množstva')
    expect(o.brzdy.filter((b) => b.kod === 'klimatizacie')).toHaveLength(1)
    // skok na prvú položku bez ceny alebo bez množstva v poradí modulu (v Klimatizáciách nemajú množstvo všetky)
    const k = v.moduly.klimatizacie!
    expect(klima?.polozkaId).toBe(k.poradiePoloziek[0])
    expect(klima?.bezCeny).toBe(k.polozky[k.poradiePoloziek[0]!]?.bezCeny)
    // každý konfigurátor s upozornením (bez ceny, bez množstva aj iné) má práve jeden riadok – kontrola „čo treba
    // doriešiť“ sa presunula z rozcestníka sem (Koncept 2 §7.1)
    const kody = o.brzdy.map((b) => b.kod)
    expect(new Set(kody).size).toBe(kody.length)
    for (const kod of Object.keys(v.moduly)) {
      const r = v.moduly[kod]
      expect(kody.includes(kod), kod).toBe(Boolean(r && r.upozornenia.length > 0))
    }
  })

  it('iné upozornenia (súčet splátok, prirážka pod minimom): jedno = jeho text, viac = počet; skok na prvú položku', () => {
    // Okná bez upozornení → súčet splátok 90 % (upozornenie celého modulu)
    const okna = vzor.moduly.find((m) => m.kod === 'okna')!
    const splatky = okna.platby.map((p, i) => (i === 0 ? { ...p, podiel: d(p.podiel).minus('0.1').toString() } : p))
    const r = { ...vzor, moduly: vzor.moduly.map((m) => (m.kod === 'okna' ? { ...m, platby: splatky } : m)) }
    const o = obsahPonuky(r, vypocitajZakazku(r))
    const b = o.brzdy.find((x) => x.kod === 'okna')
    expect(b).toMatchObject({ polozkaId: null, bezCeny: false, ine: true })
    expect(b && t(b.text)).toMatch(/^Súčet splátok je 90 %/)
    // minimálna prirážka 50 % → viac upozornení v Oknách, skok na prvú dotknutú položku
    const v2 = vypocitajZakazku(vzor, { minimalnaPrirazka: '0.5' })
    const b2 = obsahPonuky(vzor, v2).brzdy.find((x) => x.kod === 'okna')
    expect(b2 && t(b2.text)).toMatch(/^\d+ upozorneni[ae]$/)
    expect(b2?.polozkaId).toBe(v2.moduly.okna?.upozornenia.find((u) => u.polozkaId)?.polozkaId)
  })

  it('vypnutý konfigurátor („v ponuke“ = modul.zapnuty): mimo súčtov aj mimo upozornení, predaj ostáva vidno', () => {
    const krok = aplikujDavku(vzor, zmenaVPonuke('stavba-praca', false))
    if (!krok.ok) throw new Error(krok.chyba.sprava)
    const v = vypocitajZakazku(krok.rozpocet)
    const o = obsahPonuky(krok.rozpocet, v)
    const stavba = o.moduly.find((m) => m.kod === 'stavba-praca')
    expect(stavba).toMatchObject({ vPonuke: false, predaj: '8893.58' })
    expect(o.brzdy.some((b) => b.kod === 'stavba-praca')).toBe(false)
    // súčet bez DPH počíta engine z nezaokrúhlených modulov (66 131,21 − 8 893,58 ≈ 57 237,62)
    expect(o.sucty.bezDph).toBe('57237.62')
    expect(zmenaVPonuke('dvere', true)).toEqual([{ typ: 'modul.uprav', modul: 'dvere', zmeny: { zapnuty: true } }])
  })

  it('popis súčtu modulov ako v PDF', () => {
    expect(t(popisModulovPonuky([1, 2, 17]))).toBe('Moduly 1 – 17 spolu bez DPH')
    expect(popisModulovPonuky([3])).toBe('Modul 3 spolu bez DPH')
    expect(textPoctuVPonuke(0)).toBe('Ponuka zatiaľ neobsahuje žiadny konfigurátor s položkami')
  })
})
