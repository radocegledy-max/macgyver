import { describe, expect, it } from 'vitest'
import { vzorovyHarmonogramInterier } from '@/lib/harmonogram'
import {
  aplikujPredvolbuCislovania,
  formatujCisloProjektuDiktatora,
  predvoleneCislovanieFirmy,
  predvolenaSablonaFirmy,
  vypocitajHarmonogramDiktatora,
  vytvorKrokyZHarmonogramuZakazky,
  zostavPlynuleTyzdne,
  type OsobaDiktatora,
  type ProjektDiktatora,
} from './index'

const OSOBY: OsobaDiktatora[] = [
  { id: 'u1', meno: 'Michal Knapek', email: 'michal@mimesis.sk', funkcia: 'Technik' },
  { id: 'u2', meno: 'Zuzana Varechová', email: 'obchod@mimesis.sk', funkcia: 'MTZ' },
  { id: 'u3', meno: 'Tibor Garaj', email: 'tibor@mimesis.sk', funkcia: 'Výroba' },
]

function vzorProjekt(overrides?: Partial<ProjektDiktatora>): ProjektDiktatora {
  return {
    id: 'p-1',
    firmaId: '11111111-1111-4111-8111-111111111111',
    cislo: 'MN-2026/001',
    nazov: 'Kuchyňa na mieru',
    terminIso: '2026-12-18',
    startIso: '2026-12-01',
    poznamka: '',
    archivovany: false,
    kroky: [
      {
        id: 'k1',
        nazov: 'Zameranie',
        popis: '',
        trvanieDni: 4,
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
        nazov: 'Objednávka MTZ',
        popis: '',
        trvanieDni: 6,
        posunDni: 0,
        rezimNadvaznosti: 'parallel_start',
        predchodcoviaIds: ['k1'],
        farbaId: 'amber',
        osobaId: 'u2',
        doKalendara: true,
        doUloh: true,
        stav: 'otvorena',
        poznamkaStavu: '',
      },
      {
        id: 'k3',
        nazov: 'Výroba',
        popis: '',
        trvanieDni: 8,
        posunDni: 0,
        rezimNadvaznosti: 'after',
        predchodcoviaIds: ['k1', 'k2'],
        farbaId: 'violet',
        osobaId: 'u3',
        doKalendara: true,
        doUloh: true,
        stav: 'otvorena',
        poznamkaStavu: '',
      },
      {
        id: 'k4',
        nazov: 'Montáž',
        popis: '',
        trvanieDni: 3,
        posunDni: 0,
        rezimNadvaznosti: 'after',
        predchodcoviaIds: ['k3'],
        farbaId: 'emerald',
        osobaId: 'u3',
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
    ...overrides,
  }
}

describe('Diktátor — PDM/DAG plánovač, číslovanie a plynulý kalendár', () => {
  it('spätný výpočet od termínu ukončenia vypočíta paralelnú úsporu, kritickú cestu a rezervu', () => {
    const vyp = vypocitajHarmonogramDiktatora({
      projekt: vzorProjekt({ terminIso: '2026-12-18', smerOverride: 'backward', rezimDniOverride: 'workdays' }),
      osoby: OSOBY,
      dnesIso: '2026-11-16',
    })

    // k1 (4 d) a k2 (6 d) bežia paralelne → 6 d; potom k3 (8 d) + k4 (3 d) = 17 prac. dní celkom
    // Sekvenčný súčet = 4 + 6 + 8 + 3 = 21 d → úspora = 4 d
    expect(vyp.celkovoDni).toBe(17)
    expect(vyp.sucetSekvencnychDni).toBe(21)
    expect(vyp.usporaParalelneDni).toBe(4)
    expect(vyp.projektKoniecIso).toBe('2026-12-18')
    expect(vyp.jeOneskorenyStart).toBe(false)
    expect(vyp.upozornenieCyklu).toBeNull()

    // k1 má rezervu +2 d (kratší než paralelný k2), k2/k3/k4 sú na kritickej ceste
    const [k1, k2, k3, k4] = vyp.vypocitaneKroky
    expect(k1?.rezervaDni).toBe(2)
    expect(k1?.jeKriticky).toBe(false)
    expect(k2?.jeKriticky).toBe(true)
    expect(k3?.jeKriticky).toBe(true)
    expect(k4?.jeKriticky).toBe(true)
    expect(k1?.vyriesenaOsobaMeno).toBe('Michal Knapek')
  })

  it('preskakuje slovenské sviatky (Veľká noc / Sviatok práce) a označí oneskorený štart', () => {
    const vyp = vypocitajHarmonogramDiktatora({
      projekt: vzorProjekt({
        terminIso: '2026-05-06',
        smerOverride: 'backward',
        rezimDniOverride: 'workdays',
      }),
      osoby: OSOBY,
      dnesIso: '2026-05-04',
    })

    expect(vyp.sviatkyVRozsahu.some((s) => s.iso === '2026-05-01')).toBe(true)
    expect(vyp.jeOneskorenyStart).toBe(true)
    expect(vyp.rezervaPredStartomDni).toBeLessThan(0)
  })

  it('podporuje paralel_end (spoločný koniec), dopredný režim aj detekciu cyklu', () => {
    const p = vzorProjekt({
      startIso: '2026-12-07',
      smerOverride: 'forward',
      rezimDniOverride: 'calendar',
      kroky: [
        {
          id: 'a',
          nazov: 'Dlhá výroba',
          popis: '',
          trvanieDni: 10,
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
          id: 'b',
          nazov: 'Kontrola pred koncom',
          popis: '',
          trvanieDni: 2,
          posunDni: 0,
          rezimNadvaznosti: 'parallel_end',
          predchodcoviaIds: ['a'],
          farbaId: 'emerald',
          osobaId: 'u2',
          doKalendara: true,
          doUloh: true,
          stav: 'otvorena',
          poznamkaStavu: '',
        },
      ],
    })
    const vyp = vypocitajHarmonogramDiktatora({ projekt: p, osoby: OSOBY, dnesIso: '2026-12-01' })
    expect(vyp.vypocitaneKroky[0]?.koniecIso).toBe('2026-12-16')
    expect(vyp.vypocitaneKroky[1]?.startIso).toBe('2026-12-15')
    expect(vyp.vypocitaneKroky[1]?.koniecIso).toBe('2026-12-16')

    // Cyklus
    const cyklicky = vzorProjekt({
      kroky: [
        { ...p.kroky[0]!, rezimNadvaznosti: 'after', predchodcoviaIds: ['b'] },
        { ...p.kroky[1]!, rezimNadvaznosti: 'after', predchodcoviaIds: ['a'] },
      ],
    })
    const vypCyklus = vypocitajHarmonogramDiktatora({ projekt: cyklicky, osoby: OSOBY, dnesIso: '2026-12-01' })
    expect(vypCyklus.upozornenieCyklu).toContain('kruhová nadväznosť')
  })

  it('skladačka číslovania generuje všetky predvoľby, vlastnú masku aj ročné nulovanie', () => {
    const firma = { nazov: 'Správcovia s.r.o.', predponaCisla: 'SPR' }
    const zaklad = predvoleneCislovanieFirmy(firma, 2026)
    expect(formatujCisloProjektuDiktatora(zaklad)).toBe('SPR-2026/001')

    expect(formatujCisloProjektuDiktatora(aplikujPredvolbuCislovania(zaklad, 'year_seq', firma), 7, 2026)).toBe('2026/007')
    expect(formatujCisloProjektuDiktatora(aplikujPredvolbuCislovania(zaklad, 'seq_year', firma), 7, 2026)).toBe('7/2026')
    expect(formatujCisloProjektuDiktatora(aplikujPredvolbuCislovania(zaklad, 'short_compact', firma), 7, 2026)).toBe('26007')
    expect(formatujCisloProjektuDiktatora(aplikujPredvolbuCislovania(zaklad, 'prefix_short_seq', firma), 7, 2026)).toBe('SPR/26/007')
    expect(formatujCisloProjektuDiktatora(aplikujPredvolbuCislovania(zaklad, 'prefix_seq', firma), 7, 2026)).toBe('SPR-007')

    // Vlastná maska + sufix + ročné nulovanie
    const vlastna = {
      ...zaklad,
      prefix: 'MG',
      sufix: '-BA',
      dalsieCislo: 42,
      pouzitVlastnuMasku: true,
      maska: '{PISMENA}/{RR}-{CISLO}{SUFIX}',
    }
    expect(formatujCisloProjektuDiktatora(vlastna, undefined, 2026)).toBe('MG/26-042-BA')
    expect(formatujCisloProjektuDiktatora(vlastna, undefined, 2027)).toBe('MG/27-001-BA')
  })

  it('plynulý kalendár prechádza cez prelom decembra a januára bez prázdnych mesiacov', () => {
    const tyzdne = zostavPlynuleTyzdne({
      startIso: '2026-12-28',
      koniecIso: '2027-01-08',
      dnesIso: '2026-12-28',
    })
    expect(tyzdne).toHaveLength(2)
    // Prvý týždeň: Po 28.12.2026 až Ne 03.01.2027 (plynulý prelom roka v jednom riadku!)
    expect(tyzdne[0]?.[0]).toBe('2026-12-28')
    expect(tyzdne[0]?.[3]).toBe('2026-12-31')
    expect(tyzdne[0]?.[4]).toBe('2027-01-01')
    expect(tyzdne[0]?.[6]).toBe('2027-01-03')
  })

  it('prevedie Harmonogram prác zákazky (krok 5) do krokov Diktátora bez straty nadväzností', () => {
    const harm = vzorovyHarmonogramInterier('2027-02-22')
    const kroky = vytvorKrokyZHarmonogramuZakazky(harm, OSOBY[0])
    expect(kroky.length).toBe(harm.etapy.length)
    expect(kroky[0]?.rezimNadvaznosti).toBe('start')
    expect(kroky.some((k) => k.rezimNadvaznosti === 'after')).toBe(true)
    expect(kroky.some((k) => k.rezimNadvaznosti === 'parallel_start')).toBe(true)
    const sablona = predvolenaSablonaFirmy('11111111-1111-4111-8111-111111111111')
    expect(sablona.kroky.length).toBe(4)
  })
})
