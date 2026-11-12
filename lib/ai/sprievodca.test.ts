import { describe, expect, it } from 'vitest'

import { vypocitajZakazku } from '@/lib/kalkulacia'
import { prazdnyRozpocet } from '@/lib/data/jadro/zakazky'
import { aplikujDavku } from '@/lib/operacie'
import { vzorovaZakazka } from '@/lib/testy/operacie'

import { druhRozsahu, odhadSumy, odhadVymer, operaciePodlaVolby, overVstupSprievodcu, sablonaModulov, spravaPrePlan, zakladPlanu } from './sprievodca'
import type { VstupSprievodcu } from './typy'

function vstup(z: Partial<VstupSprievodcu>): VstupSprievodcu {
  const v = overVstupSprievodcu({ plocha: '68', ...z })
  if (!v.ok) throw new Error(v.sprava)
  return v.vstup
}

const BYT = vstup({ typ: 'byt', rozsah: 'kompletná rekonštrukcia', standard: 'stredný', plocha: '68', vyska: '2.65', izby: 3, kupelne: 1, wc: 1 } as never)
const GARZONKA = vstup({ typ: 'byt – garzónka', rozsah: 'iba zariadenie', standard: 'stredný', plocha: '28', izby: 1, kupelne: 1, wc: 0 } as never)
const KUPELNA = vstup({ typ: 'kúpeľňa', rozsah: 'samostatná kúpeľňa', standard: 'stredný', plocha: '5', vyska: '2.6', izby: 0, kupelne: 1, wc: 0 } as never)

let id = 0
const noveId = () => `00000000-0000-4000-8000-${String(++id).padStart(12, '0')}`
const prazdny = () => prazdnyRozpocet({ sadzbaDph: '0.23', prirazka: '0.2' })

const zapnute = (v: VstupSprievodcu) => sablonaModulov(v).filter((m) => m.zapnuty).map((m) => m.kod)

describe('sprievodca – deterministický základ bez AI', () => {
  it('vstupy: čiarka aj bodka, prázdne voliteľné polia, chyby po slovensky', () => {
    expect(overVstupSprievodcu({ plocha: '68,5', vyska: '', rozpocet: '', termin: '' })).toMatchObject({
      ok: true,
      vstup: { plocha: '68.5', vyska: null, rozpocet: null, termin: null, izby: 0, typ: 'byt' },
    })
    expect(overVstupSprievodcu({ plocha: '0' })).toMatchObject({ ok: false, sprava: 'Plocha musí byť kladné číslo (najviac 5000).' })
    expect(overVstupSprievodcu({ plocha: '50', izby: '1,5' })).toMatchObject({ ok: false })
  })

  it('šablóna konfigurátorov podľa rozsahu a štandardu (3 evaluačné prípady)', () => {
    expect(druhRozsahu(BYT)).toBe('kompletna')
    expect(zapnute(BYT)).toEqual([
      'stavba-praca', 'stavba-material', 'zdravotechnika', 'elektroinstalacia', 'podlaha', 'kamenarstvo', 'okna',
      'baterie-sanita-obklad-dlazba-radiatory', 'svietidla', 'dvere', 'drez-bateria-a-vybavenie-kuchyne', 'vstavany-nabytok',
      'elektrospotrebice', 'mobiliar', 'rezijne-naklady',
    ])
    expect(druhRozsahu(GARZONKA)).toBe('zariadenie')
    expect(zapnute(GARZONKA)).toEqual(['svietidla', 'drez-bateria-a-vybavenie-kuchyne', 'vstavany-nabytok', 'elektrospotrebice', 'calunenie', 'mobiliar', 'rezijne-naklady'])
    expect(druhRozsahu(KUPELNA)).toBe('kupelna')
    expect(zapnute(KUPELNA)).toEqual([
      'stavba-praca', 'stavba-material', 'zdravotechnika', 'elektroinstalacia', 'baterie-sanita-obklad-dlazba-radiatory', 'svietidla', 'dvere', 'rezijne-naklady',
    ])
    expect(sablonaModulov(BYT)).toHaveLength(18)
    expect(sablonaModulov(BYT).every((m) => m.dovod.length > 0)).toBe(true)
  })

  it('odhad výmer z plochy a výšky (označený dôvodom)', () => {
    expect(Object.fromEntries(odhadVymer(BYT).map((v) => [v.kod, v.hodnota]))).toEqual({
      steny: '144.2',
      stropy: '68',
      podlaha_laminat: '58.5',
      dlazba: '9.5',
      obklad_120x60: '24',
      mozaika: '2.5',
      malba_zelena: '0',
    })
    expect(Object.fromEntries(odhadVymer(KUPELNA).map((v) => [v.kod, v.hodnota]))).toMatchObject({ dlazba: '5', podlaha_laminat: '0', stropy: '5' })
  })

  it('základ plánu zo vzoru: jedna dávka nad prázdnym rozpočtom, výmery s väzbami, vypnuté moduly bez položiek', () => {
    const z = zakladPlanu(BYT, prazdny(), vzorovaZakazka(), noveId)
    const v = vypocitajZakazku(z.rozpocet)
    expect(z.rozpocet.vymery.map((x) => x.kod)).toEqual(['steny', 'stropy', 'podlaha_laminat', 'dlazba', 'podlahy_spolu', 'obklad_120x60', 'mozaika', 'malba_zelena', 'malba_biela'])
    expect(v.vymery.hodnoty.podlahy_spolu).toBe('68')
    expect(v.vymery.hodnoty.malba_biela).toBe('212.2')
    // položky naviazané na výmery dostanú nové množstvá (Stavba: steny 144,2 m²)
    const penetracia = z.rozpocet.moduly.find((m) => m.kod === 'stavba-praca')!.polozky.find((p) => p.predmet.startsWith('Penetrovanie stien murárske'))!
    expect(v.moduly['stavba-praca']!.polozky[penetracia.id]!.mnozstvo).toBe('144.2')
    expect(z.rozpocet.moduly.find((m) => m.kod === 'klimatizacie')).toMatchObject({ zapnuty: false, polozky: [] })
    expect(z.rozpocet.moduly.find((m) => m.kod === 'stavba-praca')!.polozky).toHaveLength(51)
    // tá istá dávka sa dá aplikovať znova na prázdny rozpočet (pouziPlan)
    expect(aplikujDavku(prazdny(), z.operacie).ok).toBe(true)
  })

  it('Správa: modul vypnutý pre nové zákazky plán ponúkne vypnutý s dôvodom; nastavená prirážka má prednosť pred vzorom', () => {
    const sprava = spravaPrePlan({
      moduly: { svietidla: { zapnuty: false, prirazka: null }, 'stavba-praca': { zapnuty: true, prirazka: '0.33' } },
      sekcie: { 'stavba-praca': ['Práce búracie'] },
    })
    expect([...(sprava.vypnute ?? [])]).toEqual(['svietidla'])
    expect(sprava.prirazky).toEqual({ 'stavba-praca': '0.33' })
    const z = zakladPlanu(BYT, prazdny(), vzorovaZakazka(), noveId, sprava)
    expect(z.moduly.find((m) => m.kod === 'svietidla')).toMatchObject({ zapnuty: false, dovod: expect.stringContaining('V Správe') })
    expect(z.rozpocet.moduly.find((m) => m.kod === 'svietidla')).toMatchObject({ zapnuty: false, polozky: [] })
    expect(z.rozpocet.moduly.find((m) => m.kod === 'stavba-praca')?.prirazka).toBe('0.33')
    // modul, ktorý sprievodca aj tak vypína, ostane s vlastným dôvodom
    const k = zakladPlanu(BYT, prazdny(), vzorovaZakazka(), noveId, { vypnute: new Set(['klimatizacie']) })
    expect(k.moduly.find((m) => m.kod === 'klimatizacie')?.dovod).not.toContain('V Správe')
  })

  it('odhad sumy s rozptylom počíta engine; najmenší rozptyl podľa rozsahu', () => {
    const z = zakladPlanu(BYT, prazdny(), vzorovaZakazka(), noveId)
    const o = odhadSumy(z.rozpocet, 'kompletna')
    expect(o.bezDph).toBe(vypocitajZakazku(z.rozpocet).dph.zaklad)
    expect(Number(o.rozptylPercent)).toBeGreaterThanOrEqual(15)
    expect(Number(o.min)).toBeLessThan(Number(o.bezDph))
    expect(Number(o.max)).toBeGreaterThan(Number(o.bezDph))
    expect(o.bezCeny).toBeGreaterThan(0)
    const g = zakladPlanu(GARZONKA, prazdny(), vzorovaZakazka(), noveId)
    expect(odhadSumy(g.rozpocet, 'zariadenie').rozptylPercent).toBe('10')
    expect(odhadSumy(prazdny(), 'kompletna')).toMatchObject({ bezDph: '0.00', rozptylPercent: '0' })
  })

  it('voľba konfigurátorov pri použití plánu: vypnutý modul bez položiek, zapnutý bez „vypnúť“', () => {
    const z = zakladPlanu(GARZONKA, prazdny(), vzorovaZakazka(), noveId)
    const kody = ['svietidla', 'mobiliar', 'stavba-praca', 'rezijne-naklady']
    const ops = operaciePodlaVolby(z.operacie, z.moduly, kody)
    const r = aplikujDavku(prazdny(), ops)
    if (!r.ok) throw new Error(r.chyba.sprava)
    const stav = Object.fromEntries(r.rozpocet.moduly.map((m) => [m.kod, [m.zapnuty, m.polozky.length > 0]]))
    expect(stav['svietidla']).toEqual([true, true])
    expect(stav['vstavany-nabytok']).toEqual([false, false])
    expect(stav['stavba-praca']).toEqual([true, false])
    expect(operaciePodlaVolby(z.operacie, z.moduly, undefined)).toEqual(z.operacie)
  })
})
