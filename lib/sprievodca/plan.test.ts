import { describe, expect, it } from 'vitest'

import type { PlanSprievodcu } from '@/lib/ai/typy'
import { MODULY } from '@/lib/moduly'

import { pohladPlanu, textVymery, zapnuteNaVolbu, zapnutePodlaPlanu, ZASTUPNE_PLANU } from './plan'

const NB = ' '

const VYP = new Set(['kovovyroba', 'calunenie', 'klimatizacie'])

function plan(zmeny: Partial<PlanSprievodcu> = {}): PlanSprievodcu {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    ai: true,
    stavAi: { stav: 'ok' },
    oznacenie: 'AI plán – odhad, overiť obhliadkou',
    // naschvál v opačnom poradí – zobrazenie ich zoradí podľa čísla
    moduly: [...MODULY].reverse().map((m) => ({ kod: m.kod, cislo: m.cislo, nazov: m.nazov, zapnuty: !VYP.has(m.kod), dovod: ` Dôvod ${m.cislo}. ` })),
    dovodVyberu: 'Kompletná rekonštrukcia bytu podľa vzorovej zákazky.',
    vymery: [
      { kod: 'steny', nazov: 'Plocha stien', mj: 'm2', hodnota: '141.4', vyraz: null, odhad: true, dovod: 'Steny ≈ plocha × výška × 0,8.' },
      { kod: 'stropy', nazov: 'Plocha stropov', mj: 'm2', hodnota: '68', vyraz: null, odhad: true, dovod: 'Stropy = podlahová plocha.' },
      { kod: 'podlahy_spolu', nazov: 'Podlahy spolu', mj: 'm2', hodnota: '68', vyraz: 'podlaha_laminat + dlazba', odhad: true, dovod: 'Odvodená.' },
      { kod: 'mozaika', nazov: 'Mozaika 30 × 30', mj: 'm2', hodnota: null, vyraz: null, odhad: true, dovod: '' },
    ],
    polozky: [{ modul: 'stavba-praca', pocet: 51, bezCeny: 4, priklady: ['Odstránenie starej omietky'] }],
    odhadSumy: {
      bezDph: '41234.56',
      sDph: '50718.51',
      rozptylPercent: '12.5',
      min: '36081.24',
      max: '47419.74',
      bezCeny: 12,
      metoda: 'Súčet úvodných položiek vypočítal engine pri odhadnutých výmerách.',
    },
    rozpocetKlienta: '45000',
    porovnanieSRozpoctom: 'nad',
    kroky: ['Obhliadka a zameranie výmer.', ' ', 'Odoslať ponuku.'],
    otazky: ['Mení sa dispozícia bytu?', 'Ostávajú pôvodné okná?'],
    upozornenia: [],
    ...zmeny,
  }
}

describe('zobrazenie plánu', () => {
  it('AI plán: konfigurátory s dôvodom podľa voľby, zadané výmery s odhadom, suma ± rozptyl, otázky a kroky', () => {
    const p = plan()
    const zapnute = zapnutePodlaPlanu(p)
    expect(zapnute.size).toBe(15)
    zapnute.delete('mobiliar')
    const v = pohladPlanu(p, zapnute)
    expect(v.ai).toBe(true)
    expect(v.bezAi).toBeNull()
    expect(v.moduly.map((m) => m.cislo)).toEqual(MODULY.map((m) => m.cislo))
    expect(v.moduly[0]).toEqual({ kod: 'stavba-praca', cislo: 1, nazov: 'Stavba – práca', skupina: 'stavba', zapnuty: true, dovod: 'Dôvod 1.' })
    expect(v.moduly.filter((m) => !m.zapnuty).map((m) => m.cislo)).toEqual([8, 15, 16, 17])
    expect(v.moduly.find((m) => m.kod === 'svietidla')?.skupina).toBe('interier')
    expect(v.dovodVyberu).toBe('Kompletná rekonštrukcia bytu podľa vzorovej zákazky.')
    // odvodené výmery sa nezobrazujú (ako v dizajne), chýbajúca hodnota = zástupný text
    expect(v.vymery).toEqual([
      { kod: 'steny', nazov: 'Plocha stien', hodnota: `141,40${NB}m²`, dovod: 'Steny ≈ plocha × výška × 0,8.' },
      { kod: 'stropy', nazov: 'Plocha stropov', hodnota: `68,00${NB}m²`, dovod: 'Stropy = podlahová plocha.' },
      { kod: 'mozaika', nazov: 'Mozaika 30 × 30', hodnota: `[ODHAD]${NB}m²`, dovod: '' },
    ])
    expect(v.odhad).toEqual({
      suma: `41${NB}234,56${NB}€`,
      rozptyl: '12,5',
      popis: `Bez DPH, s DPH 50${NB}718,51${NB}€. Súčet úvodných položiek vypočítal engine pri odhadnutých výmerách.`,
    })
    expect(v.rozpocetKlienta).toBe(`45${NB}000,00${NB}€`)
    expect(v.porovnanie).toEqual({ text: 'odhad s DPH je nad rozpočtom', ton: 'warn' })
    expect(v.kroky).toEqual(['Obhliadka a zameranie výmer.', 'Odoslať ponuku.'])
    expect(v.otazky).toEqual(['Mení sa dispozícia bytu?', 'Ostávajú pôvodné okná?'])
    expect(v.upozornenia).toEqual([])
  })

  it('plán bez AI: pokojná veta s označením a dôvodom', () => {
    const v = pohladPlanu(
      plan({
        ai: false,
        stavAi: { stav: 'nedostupne', sprava: 'AI asistent je práve nedostupný.' },
        oznacenie: 'Odhad bez AI – šablóna podľa rozsahu a štandardu',
        porovnanieSRozpoctom: 'v-rozpocte',
        upozornenia: [' PDF výkres sa nepodarilo prečítať. '],
      }),
      new Set(),
    )
    expect(v.bezAi).toBe('Odhad bez AI – šablóna podľa rozsahu a štandardu. AI asistent je práve nedostupný.')
    expect(v.porovnanie).toEqual({ text: 'odhad s DPH je v rozpočte', ton: 'profit' })
    expect(v.upozornenia).toEqual(['PDF výkres sa nepodarilo prečítať.'])
    expect(v.moduly.every((m) => !m.zapnuty)).toBe(true)
    expect(pohladPlanu(plan({ ai: false, stavAi: { stav: 'nepouzite' }, oznacenie: 'Odhad bez AI' }), new Set()).bezAi).toBe('Odhad bez AI.')
  })

  it('chýbajúce údaje ostanú ako zástupné texty dizajnu', () => {
    const v = pohladPlanu(
      plan({
        dovodVyberu: '  ',
        otazky: [],
        rozpocetKlienta: null,
        porovnanieSRozpoctom: null,
        odhadSumy: { bezDph: '', sDph: '', rozptylPercent: '', min: '', max: '', bezCeny: 0, metoda: '' },
      }),
      new Set(['stavba-praca']),
    )
    expect(v.dovodVyberu).toBe(ZASTUPNE_PLANU.dovodVyberu)
    expect(v.otazky).toEqual(['[OTÁZKA NA OBHLIADKU 1]', '[OTÁZKA NA OBHLIADKU 2]', '[OTÁZKA NA OBHLIADKU 3]'])
    expect(v.odhad).toEqual({ suma: `[ODHAD SUMY]${NB}€`, rozptyl: '[ROZPTYL]', popis: '' })
    expect(v.rozpocetKlienta).toBe('—')
    expect(v.porovnanie).toBeNull()
  })

  it('voľba pre pouziPlan v poradí čísel modulov; výmera ako v čipe Stavby', () => {
    expect(zapnuteNaVolbu(new Set(['mobiliar', 'stavba-praca', 'neexistuje', 'dvere']))).toEqual(['stavba-praca', 'dvere', 'mobiliar'])
    expect(textVymery('43.5')).toBe(`43,50${NB}m²`)
    expect(textVymery(null)).toBe(`[ODHAD]${NB}m²`)
  })
})
