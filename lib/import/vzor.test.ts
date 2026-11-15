import { beforeAll, describe, expect, it } from 'vitest'

import type { Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { citajSubor, polozka, rozpocetZMapovania, upravModul, upravPolozku, zlateSucty } from '@/lib/testy/data'
import { novyRozpocet } from '@/lib/testy/tvorba'
import { bezHarkov, zositTestu } from '@/lib/testy/zosit'

import { importujExcel, importujZosit } from './importer'
import type { Zosit } from './zosit'
import { nacitajZositExcel } from './zosit'
import { KOD_STAVBY, POZNAMKY_STAVBY, VAZBY_STAVBY, vytvorVzorovuZakazku, vzorovaZakazkaZExcelu } from './vzor'

const OPRAVENY = 'docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'

let zosit: Zosit
let importovany: Rozpocet

beforeAll(async () => {
  zosit = await nacitajZositExcel(citajSubor(OPRAVENY))
  importovany = importujZosit(zosit).rozpocet
})

describe('vzorová zákazka', () => {
  it('výmery s kódmi a názvami dizajnu, 17 väzieb Stavby, r25 naviazaná, všetko inherit (R1)', () => {
    const vzor = vytvorVzorovuZakazku(importovany)
    expect(vzor.vymery.map((v) => [v.kod, v.nazov, v.hodnota, v.vyraz])).toEqual([
      ['steny', 'Plocha stien', '72.8', null],
      ['stropy', 'Plocha stropov', '36', null],
      ['podlaha_laminat', 'Podlaha – laminát', '30.24', null],
      ['dlazba', 'Dlažba 60 × 60', '6.4', null],
      ['podlahy_spolu', 'Podlahy spolu', null, 'podlaha_laminat + dlazba'],
      ['obklad_120x60', 'Obklad 120 × 60', '14.3', null],
      ['mozaika', 'Mozaika 30 × 30', '2.5', null],
      ['malba_zelena', 'Maľba zelená', '13.2', null],
      ['malba_biela', 'Maľba biela', null, 'steny + stropy - malba_zelena'],
    ])
    const stavba = vzor.moduly.find((m) => m.kod === KOD_STAVBY)
    const naviazane = Object.fromEntries((stavba?.polozky ?? []).filter((p) => p.vazba).map((p) => [Number(p.id.split('-r')[1]), p.vazba]))
    expect(naviazane).toEqual(VAZBY_STAVBY)
    expect(stavba?.polozky.every((p) => p.rezim === 'inherit' && !p.vazbaPrerusena)).toBe(true)
    expect(polozka(vzor, KOD_STAVBY, 25)).toMatchObject({ vazba: 'steny', mnozstvo: '72.8' })
  })

  it('poznámky v znení dizajnu, interná poznámka r9, predmety v pôvodnom pravopise, termín a splátky', () => {
    const vzor = vytvorVzorovuZakazku(importovany)
    const stavba = vzor.moduly.find((m) => m.kod === KOD_STAVBY)
    expect(stavba?.poznamky).toEqual(POZNAMKY_STAVBY)
    expect(POZNAMKY_STAVBY).toEqual(['V cene nie je zahrnutý prípadný náter zárubne vchodových dverí.', 'Nivelácia do hrúbky 3 mm.'])
    expect(polozka(vzor, KOD_STAVBY, 9).internaPoznamka).toBe('bezpecnostne dvere')
    expect(polozka(vzor, KOD_STAVBY, 60).predmet).toBe('Osadenie ukončovacách líšt L rofil do dverného prechodu')
    expect(polozka(vzor, KOD_STAVBY, 29).predmet).toBe('Nivelizácia do hr. 3 mm')
    expect(stavba?.termin).toEqual({ rezim: 'dohoda', od: null, do: null, text: '' })
    expect(stavba?.platby).toEqual([
      { podiel: '0.5', udalost: 'po podpise ZoD' },
      { podiel: '0.5', udalost: 'po ukončení prác a podpise preberacieho protokolu' },
    ])
  })

  it('súčty vzoru = zlaté súčty a = vzor z mapovania (bez importéra); vstup sa nemení', () => {
    const kopia = structuredClone(importovany)
    const zImportu = vypocitajZakazku(vytvorVzorovuZakazku(importovany))
    const zMapovania = vypocitajZakazku(vytvorVzorovuZakazku(rozpocetZMapovania()))
    expect(importovany).toEqual(kopia)
    expect([zImportu.predaj.zaokruhlene, zImportu.dph.sDph, zImportu.zisk.zaokruhlene]).toEqual([
      zlateSucty().zakazka.bezDph,
      zlateSucty().zakazka.sDph,
      zlateSucty().zakazka.zisk,
    ])
    for (const kod of zImportu.poradieModulov) {
      expect(zImportu.moduly[kod]?.polozky, kod).toEqual(zMapovania.moduly[kod]?.polozky)
    }
  })

  it('chyby: chýba Stavba, chýba naviazaná položka, množstvo sa nezhoduje s výmerou', () => {
    expect(() => vytvorVzorovuZakazku({ ...importovany, moduly: [] })).toThrow('Vzorová zákazka: v rozpočte chýba modul stavba-praca.')
    const bezR10 = upravModul(importovany, KOD_STAVBY, (m) => ({ polozky: m.polozky.filter((p) => p.id !== 'stavba-praca-r10') }))
    expect(() => vytvorVzorovuZakazku(bezR10)).toThrow('Vzorová zákazka: v Stavbe chýbajú položky stavba-praca-r10.')
    expect(() => vytvorVzorovuZakazku(upravPolozku(importovany, KOD_STAVBY, 72, { mnozstvo: '95.5' }))).toThrow(
      'Vzorová zákazka: množstvo položky „Maľovanie jednofarebne steny a stropy, DULUX GN.01.89 biela“ (95.5) sa nezhoduje s výmerou malba_biela (95.6).',
    )
    expect(() => vytvorVzorovuZakazku(upravPolozku(importovany, KOD_STAVBY, 72, { mnozstvo: null }))).toThrow('(null)')
  })

  it('vzorovaZakazkaZExcelu: import aj vzor naraz', async () => {
    const v = await vzorovaZakazkaZExcelu(citajSubor(OPRAVENY))
    expect(v.rozpocet.vymery).toHaveLength(9)
    expect(v.problemy.filter((p) => p.zavaznost === 'chyba')).toEqual([])
  })
})

describe('importér – zošit inej štruktúry', () => {
  it('chýbajúci hárok: modul ostane prázdny a vypnutý, varovanie a prehľad', () => {
    const v = importujZosit(bezHarkov(zosit, ['Okná']))
    const okna = v.rozpocet.moduly.find((m) => m.kod === 'okna')
    expect(okna).toMatchObject({ zapnuty: false, polozky: [], prirazka: '0.2', poradie: 7 })
    expect(v.problemy.filter((p) => p.kod === 'chybaHarok')).toEqual([
      {
        harok: null,
        bunka: null,
        zavaznost: 'varovanie',
        kod: 'chybaHarok',
        text: 'Hárok „Okná“ v zošite chýba – modul Okná ostane prázdny a vypnutý.',
      },
    ])
    expect(v.prehlad.find((p) => p.kod === 'okna')).toEqual({ kod: 'okna', nazov: 'Okná', harok: null, pocetPoloziek: 0, pocetProblemov: 1 })
    // vypnutý modul sa do zákazky nezapočíta
    expect(vypocitajZakazku(v.rozpocet).predaj.zaokruhlene).toBe('64052.52')
  })

  it('bez Zhrnutia alebo s neplatnou sadzbou: predvolená sadzba z možností', () => {
    const bezZhrnutia = importujZosit(bezHarkov(zosit, ['Zhrnutie']), { predvolenaSadzbaDph: '0.2', predvolenaPrirazka: '0.3' })
    expect(bezZhrnutia.rozpocet.sadzbaDph).toBe('0.2')
    expect(bezZhrnutia.problemy.find((p) => p.kod === 'sadzbaDph')).toMatchObject({ harok: null, bunka: 'H3' })
    expect(bezZhrnutia.rozpocet.moduly.find((m) => m.kod === 'podlaha')?.prirazka).toBe('0.3')
    const zla = importujZosit(zositTestu({ Zhrnutie: { bunky: { H3: 23 } } }), { konfiguracia: [] })
    expect(zla.rozpocet).toEqual(novyRozpocet({ sadzbaDph: '0.23' }))
    expect(zla.problemy.map((p) => `${p.harok} ${p.kod}`)).toEqual(['Zhrnutie sadzbaDph'])
  })

  it('importujExcel prijme aj ArrayBuffer', async () => {
    const data = citajSubor(OPRAVENY)
    const v = await importujExcel(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer)
    expect(v.rozpocet.moduly).toHaveLength(18)
  })
})
