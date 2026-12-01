import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { CenaPolozkyCennika, PolozkaCennika } from '@/lib/sprava/typy'
import { NovaCena, PoliaCeny, PrirazkaPolozky, SuhrnCeny } from './CenaPolozky'
import { prazdnaCena } from './formular'
import { ImportCennika } from './ImportExport'
import { prirazkaSkupiny, textPredajaSkupiny } from './stav'
import { ZoznamCennika } from './ZoznamCennika'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), useSearchParams: () => new URLSearchParams() }))
vi.mock('@/lib/sprava/akcie', () => ({
  detailPolozkyCennika: vi.fn(),
  novaCenaPolozky: vi.fn(),
  upravPolozkuCennika: vi.fn(),
  vratZmenuCennika: vi.fn(),
  exportCennika: vi.fn(),
  nahladImportuCennika: vi.fn(),
  pouziImportCennika: vi.fn(),
  vzorImportuCennika: vi.fn(),
}))

/**
 * Cenník – kolo k25 (balík B4): R1 formulár ceny „bez DPH / s DPH“ (predvolené podľa Nastavení, veta s oboma cenami,
 * náhľad predaja z ceny bez DPH), voľba „Ceny v súbore sú s DPH“ v importe; R2 marža pri prirážke (súhrn ceny, náhľad
 * predaja, vlastná prirážka, hlavička konfigurátora v zozname).
 */

const nb = (t: string) => t.replace(/[  ]/g, ' ')
const DPH = { sadzba: '0.23', sDph: true }

const CENA: CenaPolozkyCennika = {
  id: 'c1',
  platnostOd: '2026-12-01',
  nakupMj: '10',
  cennikovaCena: null,
  rabat: null,
  predajMj: null,
  zdroj: 'rucne',
  zdrojPopis: '',
  vytvorene: '2026-12-01T10:00:00.000Z',
  dodavatel: null,
  zdrojZakazka: null,
  vytvoril: null,
}

function polozka(x: Partial<PolozkaCennika> = {}): PolozkaCennika {
  return {
    id: 'p1',
    kod: null,
    nazov: 'Baumit Estrich – poter',
    mj: 'vrece',
    popis: '',
    modulKod: 'stavba-material',
    sekcia: 'Suché zmesi',
    udaje: {},
    poradie: 1,
    predvoleneMnozstvo: null,
    predvolenaVazba: null,
    poznamka: '',
    dodavatel: null,
    obrazok: null,
    aktivna: true,
    cena: CENA,
    buducaCena: null,
    rezim: 'inherit',
    prirazka: '0.2',
    nakupMj: '10',
    predajMj: '12',
    pouzitaVZakazkach: 0,
    pouzitaVZostavach: 0,
    verziaRiadku: 1,
    zmenene: { kedy: '2026-12-01T10:00:00.000Z', kto: null },
    ...x,
  }
}

const polia = (f: ReturnType<typeof prazdnaCena>, dph: typeof DPH | null = DPH, vlastna: string | null = null) =>
  nb(renderToStaticMarkup(<PoliaCeny f={f} zmen={() => undefined} chyby={{}} mj="vrece" prirazka="0.2" vlastnaPrirazka={vlastna} dph={dph} />))

describe('R1 – formulár ceny s DPH', () => {
  it('prepínač „bez DPH / s DPH“ pri nákupe aj cenníkovej cene; pole hovorí „s DPH“', () => {
    const h = polia({ ...prazdnaCena('2026-12-01'), sDph: true })
    expect(h).toContain('role="group" aria-label="Nákup je"')
    expect(h).toMatch(/aria-pressed="true"[^>]*>s DPH<\/button>/)
    expect(h).toContain('Nákup s DPH / vrece')
    const c = polia({ ...prazdnaCena('2026-12-01', 'list'), sDph: false })
    expect(c).toContain('role="group" aria-label="Cenníková cena je"')
    expect(c).toMatch(/aria-pressed="true"[^>]*>bez DPH<\/button>/)
    expect(c).toContain('Cenníková cena / vrece')
  })

  it('bez nastavenia DPH (napr. Čitateľ) ako doteraz – žiadny prepínač', () => {
    const h = polia({ ...prazdnaCena('2026-12-01'), nakupMj: '4,10' }, null)
    expect(h).not.toContain('Nákup je')
    expect(h).not.toContain('data-rz="veta-dph"')
    expect(h).toContain('Nákup / vrece')
  })

  it('4,10 € s DPH: veta s oboma cenami a náhľad predaja z ceny bez DPH (3,3333 × 1,2) s maržou', () => {
    const h = polia({ ...prazdnaCena('2026-12-01'), nakupMj: '4,10', sDph: true })
    expect(h).toMatch(/data-rz="veta-dph"><span class="[^"]*">4,10 € s DPH = 3,33 € bez DPH<\/span> \(sadzba 23 % z Nastavení firmy, uloží sa 3,3333 €\)\. Ďalej sa ráta s cenou bez DPH\.<\/p>/)
    expect(h).toMatch(/Predaj bude <span[^>]*>4,0000 €<\/span> pri prirážke 20 % · marža 16,67 %\./)
    // bez DPH ten istý formulár bez vety
    expect(polia({ ...prazdnaCena('2026-12-01'), nakupMj: '4,10' })).not.toContain('data-rz="veta-dph"')
  })

  it('vlastná prirážka položky ostáva – marža z predaja ďalšou vetou', () => {
    const h = polia({ ...prazdnaCena('2026-12-01'), nakupMj: '1' }, DPH, '0.38')
    expect(h).toMatch(/– vlastná prirážka 38 % ostáva\. Marža z predaja 27,54 %\./)
  })

  it('nová cena existujúcej položky: „s DPH“ predvolené podľa Nastavení', () => {
    const s = nb(renderToStaticMarkup(<NovaCena p={polozka()} dnes="2026-12-01" fokus={false} onUlozena={() => undefined} dph={DPH} />))
    expect(s).toMatch(/aria-pressed="true"[^>]*>s DPH<\/button>/)
    const bez = nb(renderToStaticMarkup(<NovaCena p={polozka()} dnes="2026-12-01" fokus={false} onUlozena={() => undefined} dph={{ ...DPH, sDph: false }} />))
    expect(bez).toMatch(/aria-pressed="true"[^>]*>bez DPH<\/button>/)
  })

  it('import: voľba „Ceny v súbore sú s DPH“ predvolená podľa Nastavení; bez nastavenia žiadna', () => {
    const s = nb(renderToStaticMarkup(<ImportCennika dph={DPH} />))
    expect(s).toContain('data-rz="ceny-s-dph"')
    expect(s).toContain('Ceny v súbore sú s DPH')
    expect(s).toMatch(/<input type="checkbox" aria-label="Ceny v súbore sú s DPH"[^>]*checked=""/)
    expect(s).toContain('Nákup aj cenníková cena sa uložia bez DPH (÷ 1,23). Stĺpec „S DPH“ (áno / nie) v súbore má prednosť.')
    expect(nb(renderToStaticMarkup(<ImportCennika dph={{ ...DPH, sDph: false }} />))).not.toMatch(/<input type="checkbox"[^>]*checked=""/)
    expect(renderToStaticMarkup(<ImportCennika />)).not.toContain('data-rz="ceny-s-dph"')
  })
})

describe('R2 – marža pri prirážke v cenníku', () => {
  it('súhrn ceny: marža vedľa popisu predaja (popis ostáva celý), pri cenníkovej cene nie', () => {
    const h = nb(renderToStaticMarkup(<SuhrnCeny p={polozka()} />))
    expect(h).toContain('<span data-rz="popis-predaja">Predaj / MJ pri prirážke 20 %</span><span data-rz="marza-predaja"> · marža 16,67 %</span>')
    const vlastna = nb(renderToStaticMarkup(<SuhrnCeny p={polozka({ vlastnaPrirazka: '0.38' })} />))
    expect(vlastna).toContain('Predaj / MJ – vlastná prirážka 38 %</span><span data-rz="marza-predaja"> · marža 27,54 %</span>')
    const list = nb(renderToStaticMarkup(<SuhrnCeny p={polozka({ rezim: 'list', cena: { ...CENA, cennikovaCena: '12' } })} />))
    expect(list).toContain('Predaj / MJ = cenníková cena')
    expect(list).not.toContain('marza-predaja')
  })

  it('vlastná prirážka položky: náhľad predaja s maržou (konfigurátora aj vlastná)', () => {
    const h = nb(renderToStaticMarkup(<PrirazkaPolozky p={polozka({ vlastnaPrirazka: null })} onUlozena={() => undefined} />))
    expect(h).toMatch(/bude <span[^>]*>12,00 €<\/span> – prirážka konfigurátora 20 % · marža 16,67 %; jej zmena v Správe ho prepočíta\./)
    const v = nb(renderToStaticMarkup(<PrirazkaPolozky p={polozka({ vlastnaPrirazka: '0.25' })} onUlozena={() => undefined} />))
    expect(v).toMatch(/bude <span[^>]*>12,50 €<\/span> – vlastná prirážka 25 % · marža 20 %\./)
  })

  it('hlavička konfigurátora v zozname: marža pri jednej prirážke, pri zmiešaných nie', () => {
    const zoznam = (polozky: PolozkaCennika[]) =>
      nb(renderToStaticMarkup(<ZoznamCennika polozky={polozky} poctySkupin={{}} upravy vybrane={new Set()} onVyber={() => undefined} onVyberVsetky={() => undefined} onOtvor={() => undefined} />))
    expect(zoznam([polozka()])).toContain('data-rz="marza-skupiny">· marža 16,67 %</span>')
    expect(zoznam([polozka(), polozka({ id: 'p2', vlastnaPrirazka: '0.38' })])).not.toContain('marza-skupiny')
    expect(prirazkaSkupiny([])).toBeUndefined()
    expect(prirazkaSkupiny([polozka(), polozka({ id: 'p2', vlastnaPrirazka: '0.38' })])).toBeNull()
    expect(prirazkaSkupiny([polozka({ vlastnaPrirazka: '0.38' })])).toBe('0.38')
    // text hlavičky ostáva ako v k23
    expect(nb(textPredajaSkupiny([polozka()]) ?? '')).toBe('predaj pri prirážke 20 %')
  })
})

describe('R3 × cenník (fáza C) – konfigurátor s cenou z cenníka dodávateľa ako nákupom', () => {
  const zoZoznamu = { ...CENA, nakupMj: null, cennikovaCena: '3.3333', rabat: '0.1' }

  it('súhrn ceny: predaj pri prirážke s maržou (nie „= cenníková cena“), nákup po rabate a cenník s rabatom', () => {
    const h = nb(renderToStaticMarkup(<SuhrnCeny p={polozka({ rezim: 'list', cena: zoZoznamu, prirazka: '0.1', nakupMj: '3', predajMj: '3.3', cennikAkoNakup: true })} />))
    expect(h).toContain('<span data-rz="popis-predaja">Predaj / MJ pri prirážke 10 %</span><span data-rz="marza-predaja"> · marža 9,09 %</span>')
    expect(h).toContain('3,30 €')
    expect(h).not.toContain('= cenníková cena')
  })

  it('náhľad novej ceny: „Predaj bude 3,30 € – nákup je cenník po rabate 3,00 € a prirážka 10 % · marža 9,09 %“', () => {
    const f = { ...prazdnaCena('2026-12-01', 'list', '0.1', false), cennikovaCena: '3,3333' }
    const h = nb(renderToStaticMarkup(<PoliaCeny f={f} zmen={() => undefined} chyby={{}} mj="vrece" prirazka="0.1" dph={null} cennikAkoNakup />))
    expect(h).toMatch(/Predaj bude <span[^>]*>3,30 €<\/span> – nákup je cenník po rabate <span[^>]*>3,00 €<\/span> a prirážka 10 % · marža 9,09 %\./)
    // bez poľa ako doteraz
    const bez = nb(renderToStaticMarkup(<PoliaCeny f={f} zmen={() => undefined} chyby={{}} mj="vrece" prirazka="0.1" dph={null} />))
    expect(bez).toMatch(/Predaj <span[^>]*>3,3333 €<\/span> = cenníková cena/)
  })

  it('hlavička konfigurátora: cenníková cena s prirážkou rozhoduje o prirážke skupiny', () => {
    expect(prirazkaSkupiny([polozka({ rezim: 'list', prirazka: '0.1', cennikAkoNakup: true }), polozka({ id: 'p2', prirazka: '0.1' })])).toBe('0.1')
    expect(prirazkaSkupiny([polozka({ rezim: 'list', prirazka: '0.3' }), polozka({ id: 'p2', prirazka: '0.1' })])).toBe('0.1')
  })
})
