import { describe, expect, it } from 'vitest'

import { KLASICKA, POVODNA, zakazkaSVolbami } from '@/lib/testy/integracie'

import { hlaskaGenerovaneho, kontrolaGenerovanych, menenyGenerovany } from './generovane'

describe('AI nemení generované riadky dynamického konfigurátora (§5.4)', () => {
  const z = zakazkaSVolbami()
  const dlazba = z.riadok('dlazba')
  const sekcia = dlazba.sekciaId

  it('úprava, odstránenie aj presun generovaného riadku → veta s číslom konfigurátora', () => {
    const veta = 'Riadok vzniká z voľby konfigurátora 01 – navrhnite zmenu voľby v konfigurátore.'
    expect(hlaskaGenerovaneho(1)).toBe(veta)
    expect(kontrolaGenerovanych(z.rozpocet, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: dlazba.id, zmeny: { nakupMj: '30' } }])).toBe(veta)
    expect(kontrolaGenerovanych(z.rozpocet, [{ typ: 'polozka.odstran', modul: 'stavba-praca', id: dlazba.id }])).toBe(veta)
    expect(kontrolaGenerovanych(z.rozpocet, [{ typ: 'polozka.presun', modul: 'stavba-praca', id: dlazba.id, sekciaId: sekcia, za: null }])).toBe(veta)
    expect(menenyGenerovany(z.rozpocet, [{ typ: 'polozka.odstran', modul: 'stavba-praca', id: dlazba.id }])?.polozka.id).toBe(dlazba.id)
  })

  it('ručné a klasické položky, nové položky, prirážka modulu ani neznáma položka nevadia', () => {
    expect(kontrolaGenerovanych(z.rozpocet, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: POVODNA, zmeny: { nakupMj: '3' } }])).toBeNull()
    expect(kontrolaGenerovanych(z.rozpocet, [{ typ: 'polozka.odstran', modul: 'podlaha', id: KLASICKA }])).toBeNull()
    expect(kontrolaGenerovanych(z.rozpocet, [{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { prirazka: '0.25' } }])).toBeNull()
    expect(kontrolaGenerovanych(z.rozpocet, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: 'nie', zmeny: { nakupMj: '3' } }])).toBeNull()
    expect(kontrolaGenerovanych(z.rozpocet, [{ typ: 'polozka.uprav', modul: 'nie', id: dlazba.id, zmeny: { nakupMj: '3' } }])).toBeNull()
    expect(kontrolaGenerovanych(z.rozpocet, [])).toBeNull()
  })
})
