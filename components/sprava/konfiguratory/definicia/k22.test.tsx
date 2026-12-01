import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from '@/lib/data/jadro/definicie/stavba-praca'
import type { DataDefinicieSpravy } from '@/lib/data/sprava/definicie'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny } from '@/lib/kalkulacia/konfigurator/typy'
import { CHYBA_DLAZDICE_ODPOCTU, CHYBA_NAZVU_DLAZDICE, CHYBA_NAZVU_KROKU, CHYBA_SEKCIE_KROKU } from '@/lib/sprava/definicia/chyby'
import { miestoDlazdice, novyOdpocet, novyParameter, zmenDlazdicuOdpoctu } from '@/lib/sprava/definicia/upravy'
import { definicia01, snimka01 } from '@/lib/testy/konfigurator'
import { definicia04, miestnostiSablony04 } from '@/lib/testy/elektroinstalacia'
import { PoskytovatelEditora, type KontextEditora } from './kontext'
import { PanelDlazdice } from './PanelDlazdice'
import { PanelKroku } from './PanelKroku'
import { ParametreDlazdice } from './ParametreDlazdice'
import { OdpoctyDlazdice } from './SucastiDlazdice'
import { ZvycajnePocty } from './ZvycajnePocty'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), useSearchParams: () => new URLSearchParams() }))

/**
 * Editor definície – kolo k22 (balík B2): A4 pomocná veta záložky Názov a hlavička panelu, B4 / C5 odpočet bez
 * dlaždice a popis za dlaždicou, C5 nový krok bez sekcie a nový parameter s cenou bez predvolenej voľby, C8 Zvyčajné
 * počty ľudsky (kód sa neukazuje).
 */

const SABLONA = SABLONY_MIESTNOSTI_01.map((m, i) => ({ id: `s${i}`, kod: `${i + 1}`, nazov: m.nazov, poradie: i + 1, dlzka: m.dlzka, sirka: m.sirka, dvere: m.dvere, okna: m.okna, znacky: [...(ZNACKY_MIESTNOSTI[m.nazov] ?? [])], vNovejZakazke: false }))

function kontext(def: DefiniciaKonfiguratora = definicia01(), sablona: DataDefinicieSpravy['sablonaMiestnosti'] = SABLONA): KontextEditora {
  const data: DataDefinicieSpravy = {
    modulKod: def.modulKod,
    definicia: def,
    definiciaId: '22222222-2222-4222-8222-222222222222',
    revizia: 1,
    zmenene: null,
    verziaRiadku: 1,
    pouziva: 0,
    polozky: {},
    ceny: snimka01(),
    jednotky: [{ znacka: 'm²', nazov: 'm²', aktivna: true }],
    sekcie: ['Práce búracie', 'Práce murárske', 'Maľovanie'],
    sablonaMiestnosti: sablona,
    vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
    prirazka: '0.2',
    zdroje: [],
    ine: [],
  }
  return { kod: def.modulKod, nazovModulu: 'Stavba – práca', data, definicia: def, polozky: {}, ceny: data.ceny, pridajPolozky: () => undefined, uloz: async () => ({ ok: true, varovania: [], zmeny: 0, novaRevizia: false, podoba: null }) }
}

const html = (x: React.ReactNode, k: KontextEditora = kontext()) => renderToStaticMarkup(<PoskytovatelEditora hodnota={k}>{x}</PoskytovatelEditora>)
const nb = (t: string) => t.replace(/[  ]/g, ' ')
const def = definicia01()
const dl = (id: string) => miestoDlazdice(def, id)?.dlazdica as Dlazdica

describe('A4 – nová dlaždica a záložka Názov', () => {
  it('nová dlaždica: hlavička „Riadok v rozpočte“ bez predvoleného textu (pred pomenovaním), Názov povinný (k24 b-C1)', () => {
    const krok = def.kroky[0]!.id
    const h = html(<PanelDlazdice ciel={{ druh: 'nova', krokId: krok, kde: 'dlazdice' }} onZavri={() => undefined} onUlozena={() => undefined} />)
    expect(h).toMatch(/Riadok v rozpočte: <strong[^>]*>—<\/strong>/)
    expect(h).not.toContain('Nová práca')
    expect(h).toContain(CHYBA_NAZVU_DLAZDICE)
  })

  it('záložka Názov: veta podľa toho, či text ide za názvom dlaždice; stará veta o položke cenníka nie je', () => {
    const malba = html(<PanelDlazdice ciel={{ druh: 'existujuca', id: 'malba', cast: 'nazov' }} onZavri={() => undefined} onUlozena={() => undefined} />)
    expect(malba).toContain('data-rz="blok-nazvu-riadku"')
    expect(malba).not.toContain('Názov sa začína ako položka cenníka')
    expect(malba).toContain('Agent podľa názvu riadku hľadá súvislosti')
  })
})

describe('C5 – nový krok bez sekcie', () => {
  it('pole Sekcia v rozpočte bez výberu, ľudská chyba pri poli aj v pätke, Pridať krok nepustí', () => {
    const h = nb(html(<PanelKroku ciel={{ druh: 'novy' }} onZavri={() => undefined} />))
    expect(h).toMatch(/data-rz="sekcia-kroku"[^>]*>/)
    expect(h).toContain('<option value="" selected="">— vyberte sekciu —</option>')
    expect(h).toContain(CHYBA_SEKCIE_KROKU)
    // nič predvyplnené zo zoznamu sekcií
    expect(h).not.toMatch(/<option value="Práce búracie" selected/)
    expect(h).toMatch(/aria-disabled="true"[^>]*>Pridať krok</)
    // k24 b-C1: bez predvoleného „Nový krok“ – názov povinný, otázka prázdna, kým ho Admin nenapíše
    expect(h).not.toContain('Nový krok?')
    expect(h).toMatch(/data-rz="nazov-kroku"[^>]*value=""/)
    expect(h).toMatch(/data-rz="otazka-kroku"[^>]*value=""/)
    expect(h).toContain(CHYBA_NAZVU_KROKU)
  })
  it('existujúci krok svoju sekciu ukazuje ako doteraz, bez prázdnej voľby', () => {
    const k = def.kroky[0]!
    const h = html(<PanelKroku ciel={{ druh: 'existujuci', id: k.id }} onZavri={() => undefined} />)
    expect(h).not.toContain('— vyberte sekciu —')
    expect(h).not.toContain(CHYBA_SEKCIE_KROKU)
    expect(h).toContain(`<option value="${k.sekcia}" selected="">`)
  })
})

describe('C5 – nový parameter s cenou bez predvolenej voľby', () => {
  it('Predvolená voľba „žiadna – vyberie rozpočtár“ a veta, čo to znamená; 01 bez polí k17', () => {
    const malba = dl('malba')
    const p = novyParameter(malba, 'cena', 'Odtieň') as ParameterCeny
    const s = { ...malba, parametre: [p] }
    const h = nb(html(<ParametreDlazdice dl={s} zmen={() => undefined} sekcia="Maľovanie" />))
    expect(h).toContain('data-rz="predvolena-volba"')
    expect(h).toContain('<option value="" selected="">žiadna – vyberie rozpočtár</option>')
    expect(h).toContain('Nič nie je vybrané – kým rozpočtár nevyberie, riadok s cenou podľa tejto voľby je bez ceny.')
    expect(h).not.toContain('data-rz="predvolena-k17"')
  })
  it('parameter s cenou bez predvolenej zo seedu: „prvá voľba v zozname“ (tak sa v zákazke správa)', () => {
    const zoSeedu = def.kroky
      .flatMap((k) => k.dlazdice)
      .flatMap((d) => d.parametre.map((p) => ({ d, p })))
      .find((x): x is { d: Dlazdica; p: ParameterCeny } => x.p.typ === 'cena' && x.p.predvolena === null && x.p.bezPredvolenej !== true)
    expect(zoSeedu).toBeDefined()
    const h = nb(html(<ParametreDlazdice dl={{ ...zoSeedu!.d, parametre: [zoSeedu!.p] }} zmen={() => undefined} sekcia="Maľovanie" />))
    expect(h).toContain('<option value="-" selected="">prvá voľba v zozname</option>')
  })
})

describe('B4 / C5 – odpočet', () => {
  it('nový odpočet: bez dlaždice, ľudská chyba pri poli, bez častí plochy a popisu', () => {
    const malba = dl('malba')
    const s = { ...malba, odpocty: [novyOdpocet(malba)] }
    const h = nb(html(<OdpoctyDlazdice dl={s} zmen={() => undefined} def={def} />))
    expect(h).toContain('<option value="" selected="">— vyberte dlaždicu —</option>')
    expect(h).toContain(CHYBA_DLAZDICE_ODPOCTU)
    expect(h).not.toContain('Ktoré časti jej plochy')
    expect(h).toContain('1. − odpočet')
    expect(h).toMatch(/data-rz="popis-odpoctu"[^>]*value=""/)
  })
  it('po výbere dlaždice popis za ňou, prázdna voľba zmizne', () => {
    const malba = dl('malba')
    const o = zmenDlazdicuOdpoctu(novyOdpocet(malba), dl('dlazba'), undefined)
    const h = nb(html(<OdpoctyDlazdice dl={{ ...malba, odpocty: [o] }} zmen={() => undefined} def={def} />))
    expect(h).not.toContain('— vyberte dlaždicu —')
    expect(h).toContain('1. − dlažba')
    expect(h).toContain('Ktoré časti jej plochy')
    expect(h).not.toContain(CHYBA_DLAZDICE_ODPOCTU)
  })
})

describe('C8 – Zvyčajné počty ľudsky', () => {
  it('tučne ľudský názov typu, kód sa neukazuje; rada a popisy polí ľudsky', () => {
    const d04 = definicia04()
    const sablona04 = miestnostiSablony04().map((m) => ({ id: m.kod, kod: m.kod, nazov: m.nazov, poradie: m.poradie, dlzka: m.dlzka, sirka: m.sirka, dvere: m.dvere, okna: m.okna, znacky: m.znacky, vNovejZakazke: true }))
    const k = d04.kroky.find((x) => x.id === 'miestnosti')!
    const h = nb(html(<ZvycajnePocty krok={k} onZmen={() => undefined} />, kontext(d04, sablona04)))
    for (const kod of ['wc', 'kupelna', 'mokra', 'kuchyna', 'obyvacka', 'izba', 'chodba']) expect(h, kod).not.toMatch(new RegExp(`>${kod}<`))
    expect(h).toMatch(/data-typ="kupelna"[^]*?<span class="block font-bold text-ink[^"]*">Kúpeľňa<\/span>/)
    expect(h).toMatch(/data-typ="mokra"[^]*?>Mokrá miestnosť<\/span><span[^>]*>Kúpeľňa, WC<\/span>/)
    expect(h).toContain('aria-label="Zásuvky – obývačka"')
    expect(h).toContain('aria-label="Typ miestnosti mokrá miestnosť – poradie a odobratie"')
    expect(h).toContain('Typ je značka miestnosti zo šablóny (Správa › Jednotky a miestnosti) – napríklad „kuchyňa“, „kúpeľňa“, „izba“.')
    expect(h).not.toContain('napríklad kuchyna, kupelna, izba')
  })
})
