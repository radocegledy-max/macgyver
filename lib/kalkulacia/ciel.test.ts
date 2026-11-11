import { describe, expect, it } from 'vitest'

import { novaPolozka, novyModul } from '@/lib/testy/tvorba'

import { prirazkaPreCiel } from './ciel'
import { NB } from './format'

const modul = novyModul({
  prirazka: '0.2',
  polozky: [
    novaPolozka({ id: 'i', mnozstvo: '1', nakupMj: '100' }),
    novaPolozka({ id: 'f', poradie: 2, mnozstvo: '1', nakupMj: '40', rezim: 'fixed', pevnaCena: '50' }),
    // do výpočtu nevstupujú: bez ceny, bez množstva, mimo súčtu
    novaPolozka({ id: 'b', poradie: 3, nakupMj: null }),
    novaPolozka({ id: 'q', poradie: 4, mnozstvo: null }),
    novaPolozka({ id: 'm', poradie: 5, zapocitana: false }),
  ],
})
const KONTEXT = { vymery: null }

describe('prirážka pre cieľ', () => {
  it('cieľový predaj: (X − predaj položiek s vlastnou cenou) / náklad zdedených − 1', () => {
    expect(prirazkaPreCiel(modul, { typ: 'predaj', hodnota: '200' }, KONTEXT)).toEqual({
      ok: true,
      prirazka: '0.5',
      predaj: { presne: '200', zaokruhlene: '200.00' },
      zisk: { presne: '60', zaokruhlene: '60.00' },
      cielovyPredaj: '200',
      nakladZdedenych: '100',
      predajOstatnych: '50',
      pocetOstatnych: 1,
    })
  })

  it('cieľový zisk = predaj zisk + náklad modulu', () => {
    const v = prirazkaPreCiel(modul, { typ: 'zisk', hodnota: '100' }, KONTEXT)
    expect(v).toMatchObject({ ok: true, prirazka: '0.9', cielovyPredaj: '240', zisk: { zaokruhlene: '100.00' } })
  })

  it('prirážka na 10 desatinných miest, predaj presne na cent', () => {
    const m = novyModul({ polozky: [novaPolozka({ mnozstvo: '3', nakupMj: '1' })] })
    const v = prirazkaPreCiel(m, { typ: 'predaj', hodnota: '10' }, KONTEXT)
    expect(v).toMatchObject({ ok: true, prirazka: '2.3333333333', predaj: { zaokruhlene: '10.00' } })
  })

  it('chyba: žiadna nacenená zdedená položka', () => {
    const bezZdedenych = novyModul({ polozky: [novaPolozka({ rezim: 'fixed', pevnaCena: '5' }), novaPolozka({ id: 'x', nakupMj: null })] })
    expect(prirazkaPreCiel(bezZdedenych, { typ: 'predaj', hodnota: '100' }, KONTEXT)).toEqual({
      ok: false,
      chyba: {
        kod: 'ziadneZdedene',
        sprava: 'V module nie je žiadna nacenená položka so zdedenou prirážkou – cieľ sa nedá dosiahnuť zmenou prirážky.',
      },
    })
  })

  it('chyba: záporná prirážka', () => {
    expect(prirazkaPreCiel(modul, { typ: 'predaj', hodnota: '100' }, KONTEXT)).toEqual({
      ok: false,
      chyba: {
        kod: 'zapornaPrirazka',
        sprava: `Cieľ by vyžadoval zápornú prirážku (-50,00${NB}%). Pri nulovej prirážke je predaj modulu 150,00${NB}€.`,
      },
    })
    expect(prirazkaPreCiel(modul, { typ: 'predaj', hodnota: '150' }, KONTEXT)).toMatchObject({ ok: true, prirazka: '0' })
  })
})
