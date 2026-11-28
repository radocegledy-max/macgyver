/**
 * Text pre AI pri nových tvaroch definície kola k17 (docs/KOLO-K17.md K2, U27): „okrem“ v mieste kusu, voľba podľa
 * plochy, karta veci a plochy práce – iba pri definícii, ktorá ich má (bloky 01 – 05 a nástroje overujú zlaté reťazce
 * v `kontext.test.ts`); predpona agenta s celými blokmi 01 – 05 a krátkym zoznamom ostatných konfigurátorov.
 */
import { describe, expect, it } from 'vitest'

import { definiciaK17 } from '@/lib/testy/jadro-k17'
import { definicia01 } from '@/lib/testy/konfigurator'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { textKonfiguratorovAgenta } from './agent'
import { plnyBlokAgenta, textDalsichKonfiguratorov, textKonfiguratorovPrac } from './kontext'

const K01 = { kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: definicia01() }
const K03 = { kod: 'zdravotechnika', nazov: 'Zdravotechnika', definicia: definicia03() }
const K09 = { kod: 'baterie-sanita-obklad-dlazba-radiatory', nazov: 'Batérie / sanita / obklad / dlažba / radiátory', definicia: definiciaK17() }

type Blok = { veci?: string; karty?: string; kartyVeci?: string; plochy?: string; podlaPlochy?: string; kroky: { krok: string; dlazdice: Record<string, unknown>[] }[] }
const json = (text: string): Blok[] => JSON.parse(text.replace(/^<konfiguratory_prac>|<\/konfiguratory_prac>$/g, ''))

describe('blok konfigurátora s novými tvarmi (kolo k17)', () => {
  const blok = json(textKonfiguratorovPrac([K09]))[0] as Blok
  const dl = (id: string) => blok.kroky.flatMap((k) => k.dlazdice).find((d) => d.id === id) as Record<string, unknown>

  it('miesto kusu s „okrem“, voľba podľa plochy, karta veci, plochy práce – vety pri module', () => {
    expect(dl('klima').kde).toBe('izba okrem mokra kuchyna>kazda>inde')
    expect((dl('klima').parametre as Record<string, unknown>[])[0]).toMatchObject({ id: 'vykon', podlaPlochy: [['25', 'k25'], ['35', 'k35'], [null, 'k50']] })
    expect(dl('svietidlo')).toMatchObject({ karta: 'typ' })
    expect(dl('dlazba')).toMatchObject({ mnozstvo: 'plochy práce iného konfigurátora', jedenVyskytNaVolbu: 'vyrobok', plochy: true })
    expect(blok.kartyVeci).toMatch(/^Vec s „karta“/)
    expect(blok.plochy).toMatch(/^Dlaždica s „plochy“/)
    expect(blok.podlaPlochy).toMatch(/^Parameter s „podlaPlochy“/)
    expect(blok.karty).toMatch(/^Dlaždica s „jedenVyskytNaVolbu“/)
  })

  it('01 a 03 nové vety ani polia nemajú', () => {
    const text = textKonfiguratorovPrac([K01, K03])
    for (const kluc of ['"kartyVeci"', '"plochy"', '"podlaPlochy"', '"karta"', ' okrem ']) expect(text).not.toContain(kluc)
  })
})

describe('predpona agenta (K2)', () => {
  it('celé bloky iba 01 – 05; 01 + 03 bajtovo ako doteraz; ostatné krátkym zoznamom dlaždíc bez volieb', () => {
    expect(plnyBlokAgenta('stavba-praca')).toBe(true)
    expect(plnyBlokAgenta('podlaha')).toBe(true)
    expect(plnyBlokAgenta('kamenarstvo')).toBe(false)
    expect(plnyBlokAgenta('rezijne-naklady')).toBe(false)
    expect(plnyBlokAgenta('neznamy')).toBe(true)
    expect(textKonfiguratorovAgenta([K01, K03])).toBe(textKonfiguratorovPrac([K01, K03]))
    const s09 = textKonfiguratorovAgenta([K01, K09, K03])
    expect(s09).toBe(`${textKonfiguratorovPrac([K01, K03])}\n${textDalsichKonfiguratorov([K09])}`)
    const kratky = textDalsichKonfiguratorov([K09])
    expect(kratky).toMatch(/^<dalsie_konfiguratory>Ďalšie zapnuté konfigurátory s dlaždicami/)
    expect(kratky).toContain('["klima","Klimatizácia"]')
    expect(kratky).not.toContain('parametre')
    // iba ďalšie: bez bloku 01 – 05
    expect(textKonfiguratorovAgenta([K09])).toBe(textDalsichKonfiguratorov([K09]))
    // krátky zoznam je oveľa kratší než celý blok
    expect(kratky.length * 4).toBeLessThan(textKonfiguratorovPrac([K09]).length)
  })
})
