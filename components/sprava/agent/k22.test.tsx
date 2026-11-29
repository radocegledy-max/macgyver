import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { rozpisNakladu } from '@/lib/ai/naklad'
import { VETA_ZDROJA_ZVYKLOSTI } from '@/lib/agent/zvyklosti'
import type { StavZvyklosti } from '@/lib/data/agent/zvyklosti'
import { textNakladuAi, ZA_CO_AI } from './texty'
import { ZvyklostiAgenta } from './Zvyklosti'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), useSearchParams: () => new URLSearchParams() }))
vi.mock('@/lib/agent/akcie-zvyklosti', () => ({ prepocitajZvyklosti: vi.fn(), prijmiNavrh: vi.fn(), vratRozhodnutie: vi.fn(), zamietniNavrh: vi.fn(), nastavPravidlo: vi.fn() }))

/**
 * Správa → Agent – kolo k22 (balík B2): A5 Zvyklosti povedia, z čoho sa učia (pri prázdnom stave aj nad návrhmi),
 * k21 C11 náklad AI s rozpisom podľa účelu (celok = súčet častí).
 */

const nb = (t: string) => t.replace(/[  ]/g, ' ')

const STAV: StavZvyklosti = { navrhy: [], pravidla: [], pocetPonuk: 5, vetaMalaPonuk: null, prepocitane: null, polozky: {}, bezneVymery: [], veci: {} }

describe('A5 – Zvyklosti povedia, z čoho sa učia', () => {
  it('veta o zdroji: položky mimo dlaždíc, práca z dlaždíc sa nepočíta', () => {
    expect(VETA_ZDROJA_ZVYKLOSTI).toBe('Skripty a „zvyčajne aj“ sa učia iba z položiek pridaných mimo dlaždíc – zo starších zákaziek a zákaziek zo vzoru. Práca zložená dlaždicami sa nepočíta.')
  })

  it('prázdny stav: bez „návrhy pribudnú samé“, s vetou o zdroji', () => {
    const h = renderToStaticMarkup(<ZvyklostiAgenta stav={STAV} />)
    expect(h).toContain('Žiadny nový návrh')
    expect(h).toContain('Agent zatiaľ nenašiel nič nové, čo by sa v odoslaných ponukách opakovalo.')
    expect(h).not.toContain('pribudnú samé')
    expect(h).toContain('data-rz="zdroj-zvyklosti"')
    expect(h).toContain(VETA_ZDROJA_ZVYKLOSTI)
    // málo ponúk – veta o počte a pod ňou zdroj
    const malo = renderToStaticMarkup(<ZvyklostiAgenta stav={{ ...STAV, pocetPonuk: 1, vetaMalaPonuk: 'Agent sa učí z odoslaných ponúk. Zatiaľ je 1 – návrhy pribudnú od 3.' }} />)
    expect(malo).toContain('Zatiaľ málo odoslaných ponúk')
    expect(malo).toContain(VETA_ZDROJA_ZVYKLOSTI)
  })

  it('nad zoznamom návrhov tá istá veta', () => {
    const stav: StavZvyklosti = {
      ...STAV,
      navrhy: [
        {
          id: 'n1',
          druh: 'prirazka',
          modul: 'okna',
          veta: 'Prirážka Okná býva 25 %, predvolená je 20 %.',
          obsah: { druh: 'prirazka', modul: 'okna', prirazka: '0.25', predvolena: '0.2' },
          dokaz: { pocet: 3, z: 3, zakazky: [] },
        } as unknown as StavZvyklosti['navrhy'][number],
      ],
    }
    const h = renderToStaticMarkup(<ZvyklostiAgenta stav={stav} />)
    expect(h).toMatch(/data-rz="zdroj-zvyklosti"[^>]*>Skripty a „zvyčajne aj“[^<]*<\/p><ul[^>]*aria-label="Návrhy"/)
  })
})

describe('k21 C11 – náklad AI s rozpisom podľa účelu', () => {
  it('rozpis namiesto vety „platí sa pri …“, celok = súčet častí', () => {
    const r = rozpisNakladu([
      { ucel: 'sprievodca', nakladUsd: '0.2' },
      { ucel: 'text_ponuky', nakladUsd: '0.05' },
      { ucel: 'agent', nakladUsd: '0.02' },
    ])
    const t = nb(textNakladuAi('0.27', r))
    expect(t).toBe('AI tento mesiac stála 0,27 USD: sprievodca novej zákazky 0,20 USD, texty ponuky 0,05 USD a voľné príkazy agenta 0,02 USD.')
    expect(t).not.toContain(ZA_CO_AI)
    expect(t).not.toMatch(/token|cache/i)
  })

  it('jedna časť, nula, bez rozpisu ako doteraz', () => {
    expect(nb(textNakladuAi('0.0123', rozpisNakladu([{ ucel: 'navrh_ceny', nakladUsd: '0.0123' }])))).toBe('AI tento mesiac stála 0,0123 USD: návrhy cien 0,0123 USD.')
    expect(textNakladuAi('0', rozpisNakladu([]))).toBe('AI tento mesiac nestála nič.')
    // celok menší ako najmenšia ukázaná suma – bez častí
    expect(nb(textNakladuAi('0.00001', rozpisNakladu([{ ucel: 'agent', nakladUsd: '0.00001' }])))).toBe('AI tento mesiac stála 0,00 USD.')
    expect(nb(textNakladuAi('0.21'))).toBe(`AI tento mesiac stála 0,21 USD – ${ZA_CO_AI}.`)
  })
})
