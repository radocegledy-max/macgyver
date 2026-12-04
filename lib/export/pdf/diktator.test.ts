import { describe, expect, it } from 'vitest'
import { htmlDiktatora } from './diktator'

describe('PDF šablóna Diktátora', () => {
  it('vygeneruje A4 na šírku HTML s Gantt pruhmi, číslom projektu, zodpovednou osobou aj plynulým kalendárom', () => {
    const html = htmlDiktatora({
      firmaNazov: 'Správcovia s.r.o.',
      osoby: [
        { id: 'u1', meno: 'Michal Knapek', email: 'michal@mimesis.sk', funkcia: 'Technik' },
        { id: 'u2', meno: 'Tibor Garaj', email: 'tibor@mimesis.sk', funkcia: 'Výroba' },
      ],
      projekt: {
        id: 'p-test',
        firmaId: '11111111-1111-4111-8111-111111111111',
        cislo: 'SPR-2026/009',
        nazov: 'Rekonštrukcia kuchyne',
        terminIso: '2026-12-22',
        startIso: '2026-12-01',
        smerOverride: 'backward',
        rezimDniOverride: 'workdays',
        poznamka: '',
        archivovany: false,
        kroky: [
          {
            id: 'k1',
            nazov: 'Zameranie a výkresy',
            popis: 'Overiť steny',
            trvanieDni: 3,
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
            nazov: 'Montáž',
            popis: '',
            trvanieDni: 4,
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
        vytvorilMeno: 'Michal Knapek',
        vytvorene: '2026-12-01T08:00:00Z',
        zmenene: '2026-12-01T08:00:00Z',
      },
    })

    expect(html).toContain('@page { size: A4 landscape;')
    expect(html).toContain('[SPR-2026/009] Rekonštrukcia kuchyne')
    expect(html).toContain('Michal Knapek')
    expect(html).toContain('Tibor Garaj')
    expect(html).toContain('PLYNULÝ KALENDÁR PROJEKTU')
  })
})
