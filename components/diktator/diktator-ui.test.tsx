import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import {
  normalizujNastaveniaDiktatora,
  vypocitajHarmonogramDiktatora,
  type FirmaDiktatora,
  type OsobaDiktatora,
  type ProjektDiktatora,
} from '@/lib/diktator'
import { GanttDiktatora } from './GanttDiktatora'
import { ObrazovkaDiktatora } from './ObrazovkaDiktatora'
import { PlynulyKalendarDiktatora } from './PlynulyKalendarDiktatora'
import { PrehladOsobAUlohDiktatora } from './PrehladOsobAUlohDiktatora'

vi.mock('@/lib/diktator/akcie', () => ({
  ulozProjektDiktatora: vi.fn(),
  prepniStavKrokuDiktatora: vi.fn(),
  zmazProjektDiktatora: vi.fn(),
  pripravProjektZoZakazky: vi.fn(),
}))

const FIRMY: FirmaDiktatora[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    nazov: 'Správcovia s.r.o.',
    predponaCisla: 'SPR',
    aktivna: true,
    predvolena: true,
  },
]

const OSOBY: OsobaDiktatora[] = [
  { id: 'u1', meno: 'Rado Ceglédy', email: 'rado@cegledy.sk', funkcia: 'Správca' },
  { id: 'u2', meno: 'Tibor Garaj', email: 'tibor@mimesis.sk', funkcia: 'Výroba' },
]

describe('UI Diktátora (Obrazovka, Gantt, Plynulý kalendár, Osoby a úlohy)', () => {
  it('ObrazovkaDiktatora vykreslí Verdikt Diktátora, Gantt s číslom projektu a zodpovednou osobou aj Plynulý kalendár', () => {
    const nastavenia = normalizujNastaveniaDiktatora(null, FIRMY)
    const html = renderToStaticMarkup(
      <ObrazovkaDiktatora
        pociatocneNastavenia={nastavenia}
        pociatocneProjekty={[]}
        firmy={FIRMY}
        osoby={OSOBY}
        zakazky={[]}
        aktualnyPouzivatel={{ id: 'u1', meno: 'Rado Ceglédy' }}
        upravy
        vidiSpravu
      />,
    )

    expect(html).toContain('Diktátor')
    expect(html).toContain('Najneskorší štart projektu')
    expect(html).toContain('Celkový harmonogram (Gantt)')
    expect(html).toContain('Plynulý Kalendár')
    expect(html).toContain('Rado Ceglédy')
    expect(html).toContain('SPR-')
  })

  it('GanttDiktatora, PlynulyKalendarDiktatora a PrehladOsobAUlohDiktatora zobrazujú číslo projektu a osobu priamo na úsekoch', () => {
    const firmaId = FIRMY[0]?.id ?? '11111111-1111-4111-8111-111111111111'
    const projekt: ProjektDiktatora = {
      id: 'p1',
      firmaId,
      cislo: 'SPR-2026-007',
      nazov: 'Rekonštrukcia bytu',
      terminIso: '2026-10-16',
      startIso: '2026-09-25',
      poznamka: '',
      archivovany: false,
      smerOverride: 'backward',
      rezimDniOverride: 'workdays',
      kroky: [
        {
          id: 'k1',
          nazov: 'Búracie práce',
          popis: '',
          trvanieDni: 1,
          posunDni: 0,
          rezimNadvaznosti: 'start',
          predchodcoviaIds: [],
          farbaId: 'blue',
          osobaId: 'u1',
          doKalendara: true,
          doUloh: true,
          stav: 'otvorena',
          poznamkaStavu: '',
        },
        {
          id: 'k2',
          nazov: 'Realizácia elektro a SDK',
          popis: 'Kľúčová etapa',
          trvanieDni: 12,
          posunDni: 0,
          rezimNadvaznosti: 'after',
          predchodcoviaIds: ['k1'],
          farbaId: 'emerald',
          osobaId: 'u2',
          doKalendara: true,
          doUloh: true,
          stav: 'otvorena',
          poznamkaStavu: '',
        },
      ],
      vytvorilId: 'u1',
      vytvorilMeno: 'Rado Ceglédy',
      vytvorene: '2026-09-01T10:00:00Z',
      zmenene: '2026-09-01T10:00:00Z',
    }
    const vypocet = vypocitajHarmonogramDiktatora({
      projekt,
      osoby: OSOBY,
      dnesIso: '2026-09-15',
    })

    const ganttHtml = renderToStaticMarkup(
      <GanttDiktatora projekt={projekt} vypocet={vypocet} />,
    )
    expect(ganttHtml).toContain('SPR-2026-007')
    expect(ganttHtml).toContain('Rado Ceglédy')
    expect(ganttHtml).toContain('Tibor Garaj')
    expect(ganttHtml).toContain('Realizácia elektro a SDK')

    const kalHtml = renderToStaticMarkup(
      <PlynulyKalendarDiktatora
        projekt={projekt}
        vypocet={vypocet}
        dnesIso="2026-09-15"
      />,
    )
    expect(kalHtml).toContain('SPR-2026-007')
    expect(kalHtml).toContain('Tibor Garaj')
    expect(kalHtml).toContain('TERMÍN')
    expect(kalHtml).toContain('1. Október 2026')

    const osobyHtml = renderToStaticMarkup(
      <PrehladOsobAUlohDiktatora
        projekt={projekt}
        vypocet={vypocet}
        ulozeneVDb
        zobrazOsoby
        zobrazUlohy
        upravy
        onPrepniStavKroku={() => {}}
      />,
    )
    expect(osobyHtml).toContain('Rado Ceglédy')
    expect(osobyHtml).toContain('Tibor Garaj')
    expect(osobyHtml).toContain('Zoznam zodpovedných osôb')
    expect(osobyHtml).toContain('Zoznam úloh projektu')
  })
})
