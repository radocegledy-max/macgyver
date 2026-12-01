import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { CenyAPrirazky as Data, NastavenieKonfiguratora } from '@/lib/sprava/typy'
import { SpravaKonfiguratorov, popisKonfiguratora } from '../konfiguratory/SpravaKonfiguratorov'
import { CenyAPrirazky } from './CenyAPrirazky'
import { MarzaPola } from './MarzaPola'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), usePathname: () => '/sprava/ceny', useSearchParams: () => new URLSearchParams() }))
vi.mock('@/lib/sprava/akcie', () => ({ ulozPravidlaCien: vi.fn(), upravDodavatela: vi.fn(), upravNastavenieKonfiguratora: vi.fn() }))

/**
 * Správa → Ceny a prirážky a Konfigurátory – kolo k25 (balík B4): R1 voľba „Cenníkové ceny dodávateľov zadávam: bez
 * DPH / s DPH“ (predvolené bez DPH) a R2 marža z predaja pri každej prirážke (pole naživo, riadok tabuľky, zoznam
 * konfigurátorov).
 */

const nb = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ')

const KONFIGURATOR: NastavenieKonfiguratora = {
  kod: 'podlaha',
  nazov: 'Podlaha',
  cislo: 5,
  skupina: 'povrchy',
  poradie: 5,
  skryty: false,
  predvoleneZapnuty: false,
  predvolenaPrirazka: null,
  efektivnaPrirazka: '0.2',
  minimalnaPrirazka: '0.25',
  efektivnaMinimalnaPrirazka: '0.25',
  popis: '',
  predvolenePoznamky: [],
  predvolenyTermin: { rezim: 'dohoda', od: null, do: null, text: '' },
  predvolenePlatby: [],
  maDefiniciu: true,
  verziaRiadku: 1,
  zmenene: null,
}

function data(zadanieCienSDph: boolean): Data {
  return {
    pravidla: {
      sadzbaDph: '0.23',
      predvolenaPrirazka: '0.2',
      minimalnaPrirazka: null,
      staraCenaMesiacov: null,
      zadanieCienSDph,
      verziaRiadku: 1,
      zmenene: { kedy: '2026-12-01T10:00:00.000Z', kto: null },
    },
    konfiguratory: [KONFIGURATOR],
    dodavatelia: [],
    datumyCien: [],
    bezCeny: 0,
    dnes: '2026-12-01',
  }
}

describe('R1 – Cenníkové ceny dodávateľov zadávam', () => {
  it('predvolené bez DPH (dnešné správanie): zvolený čip „bez DPH“, veta s deliteľom sadzby', () => {
    const h = nb(renderToStaticMarkup(<CenyAPrirazky data={data(false)} />))
    expect(h).toContain('data-rz="zadanie-cien"')
    expect(h).toContain('Cenníkové ceny dodávateľov zadávam</legend>')
    expect(h).toMatch(/data-rz="zadanie-bez-dph" data-zvolena="true"/)
    expect(h).not.toMatch(/data-rz="zadanie-s-dph" data-zvolena="true"/)
    expect(h).toContain('cenu s DPH aplikácia prepočíta (÷ 1,23) a uloží bez DPH')
  })
  it('nastavené s DPH: zvolený čip „s DPH“', () => {
    const h = renderToStaticMarkup(<CenyAPrirazky data={data(true)} />)
    expect(h).toMatch(/data-rz="zadanie-s-dph" data-zvolena="true"/)
    expect(h).not.toMatch(/data-rz="zadanie-bez-dph" data-zvolena="true"/)
  })
})

describe('R2 – marža pri prirážke', () => {
  it('pole predvolenej prirážky: marža z predaja naživo v nápovede; prázdne minimum bez marže', () => {
    const h = nb(renderToStaticMarkup(<CenyAPrirazky data={data(false)} />))
    expect(h).toMatch(/data-rz="marza-pola">marža z predaja 16,67 %<\/span>Dostane ju každý konfigurátor/)
    expect(h).not.toMatch(/marža z predaja[^<]*<\/span>Pod ňou zákazka upozorní/)
  })
  it('tabuľka konfigurátorov: marža pod prirážkou (prázdne = spoločná 20 %) aj pod minimom 25 %', () => {
    const h = nb(renderToStaticMarkup(<CenyAPrirazky data={data(false)} />))
    const riadok = h.slice(h.indexOf('data-konfigurator="podlaha"'))
    expect(riadok).toContain('data-rz="marza-v-riadku">marža 16,67 %</span>')
    expect(riadok).toContain('data-rz="marza-v-riadku">marža 20 %</span>')
    // marža opisuje pole (čítačka ju prečíta s poľom)
    expect(riadok).toMatch(/aria-label="Predvolená prirážka – Podlaha"[^>]*aria-describedby="[^"]+-m"/)
  })
  it('MarzaPola: z čísla, ktoré sa píše; prázdne = zástupná hodnota; neplatné nič', () => {
    expect(nb(renderToStaticMarkup(<MarzaPola text="25" />))).toBe('<span class="block font-bold text-ink num" data-rz="marza-pola">marža z predaja 20 %</span>')
    expect(nb(renderToStaticMarkup(<MarzaPola text="" zastupna="0.1" />))).toContain('marža z predaja 9,09 %')
    expect(renderToStaticMarkup(<MarzaPola text="veľa" zastupna="0.1" />)).toBe('')
    expect(renderToStaticMarkup(<MarzaPola text="" />)).toBe('')
  })
  it('zoznam konfigurátorov: marža pod prirážkou a v riadku pod názvom (mobil)', () => {
    const h = nb(renderToStaticMarkup(<SpravaKonfiguratorov moduly={[KONFIGURATOR]} polozky={{ podlaha: 12 }} zostavy={{}} />))
    expect(h).toContain('data-rz="marza-konfiguratora">marža 16,67 %</span>')
    expect(h).toContain('12 položiek · prirážka 20,0 % · marža 16,67 %')
    expect(nb(popisKonfiguratora(3, null, '25,0 %', 'marža 20 %'))).toBe('3 položky · prirážka 25,0 % · marža 20 %')
    expect(nb(popisKonfiguratora(3, null, undefined, 'marža 20 %'))).toBe('3 položky')
    expect(nb(popisKonfiguratora(3, 1, '25,0 %'))).toBe('3 položky · 1 zostava · prirážka 25,0 %')
  })
})
