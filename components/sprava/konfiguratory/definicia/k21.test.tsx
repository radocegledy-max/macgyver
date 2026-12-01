import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from '@/lib/data/jadro/definicie/stavba-praca'
import type { DataDefinicieSpravy } from '@/lib/data/sprava/definicie'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora } from '@/lib/kalkulacia/konfigurator/typy'
import { menaPreZnacky } from '@/lib/sprava/definicia/znacky'
import { definicia01, snimka01 } from '@/lib/testy/konfigurator'
import { PoskytovatelEditora, useMenoZnacky, type KontextEditora } from './kontext'
import { PanelDlazdice } from './PanelDlazdice'
import { PanelEditora } from './PanelEditora'
import { PoleZnaciek, RadaOkrem, RadaZnaciek, znackaZVstupu } from './prvky'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), useSearchParams: () => new URLSearchParams() }))

/**
 * Editor definície – kolo k21 (balík B1): značky ľudsky v čipoch a radách (C7), stará zelená veta panela pri novej
 * zmene zmizne (B7), ukážka názvu riadku z miestností, kam dlaždica ide (C8).
 */

const SABLONA = SABLONY_MIESTNOSTI_01.map((m, i) => ({ id: `s${i}`, kod: `${i + 1}`, nazov: m.nazov, poradie: i + 1, dlzka: m.dlzka, sirka: m.sirka, dvere: m.dvere, okna: m.okna, znacky: [...(ZNACKY_MIESTNOSTI[m.nazov] ?? [])], vNovejZakazke: false }))

function kontext(def: DefiniciaKonfiguratora = definicia01()): KontextEditora {
  const data: DataDefinicieSpravy = {
    modulKod: def.modulKod,
    definicia: def,
    definiciaId: '21212121-2121-4121-8121-212121212121',
    revizia: 1,
    zmenene: null,
    verziaRiadku: 1,
    pouziva: 0,
    polozky: {},
    ceny: snimka01(),
    jednotky: [{ znacka: 'm²', nazov: 'm²', aktivna: true }],
    sekcie: [],
    sablonaMiestnosti: SABLONA,
    vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
    prirazka: '0.2',
    zdroje: [],
    ine: [],
  }
  return { kod: def.modulKod, nazovModulu: 'Stavba – práca', data, definicia: def, polozky: {}, ceny: data.ceny, pridajPolozky: () => undefined, uloz: async () => ({ ok: true, varovania: [], zmeny: 0, novaRevizia: false, podoba: null }) }
}

const html = (x: React.ReactNode, k: KontextEditora = kontext()) => renderToStaticMarkup(<PoskytovatelEditora hodnota={k}>{x}</PoskytovatelEditora>)

function Meno({ z }: { z: string }) {
  return <>{useMenoZnacky()(z)}</>
}

describe('C7 – značky ľudsky v editore definície', () => {
  it('meno značky: slovo šablóny miestností, slovník, potom voľby definície; mimo editora iba slovník', () => {
    expect(html(<Meno z="kupelna" />)).toBe('kúpeľňa')
    expect(html(<Meno z="mokra" />)).toBe('mokrá miestnosť')
    expect(html(<Meno z="wc" />)).toBe('WC')
    // značka voľby Farba = Farebná
    expect(html(<Meno z="farebna" />)).toBe('farebná')
    expect(html(<Meno z="pod-strechou" />)).toBe('pod strechou')
    expect(renderToStaticMarkup(<Meno z="farebna" />)).toBe('farebna')
    expect(renderToStaticMarkup(<Meno z="mokra" />)).toBe('mokrá miestnosť')
    expect(menaPreZnacky(definicia01()).some((x) => x.nazov === 'Farebná')).toBe(true)
  })

  it('čipy, návrhy a vzor v poli ľudsky; uložená hodnota sa nemení', () => {
    const h = html(<PoleZnaciek popis="Aspoň jedna z týchto značiek" znacky={['mokra', 'farebna']} navrhy={['mokra', 'kupelna', 'izba']} onZmen={() => undefined} />)
    expect(h).toContain('mokrá miestnosť')
    expect(h).toContain('aria-label="Odobrať značku farebná"')
    expect(h).toContain('placeholder="napr. kúpeľňa"')
    expect(h).toContain('<option value="kúpeľňa">')
    expect(h).not.toMatch(/>mokra</)
    // napísané ľudsky aj technicky = tá istá značka
    const meno = (z: string) => ({ mokra: 'mokrá miestnosť', kupelna: 'kúpeľňa' })[z] ?? z
    expect(znackaZVstupu('mokrá miestnosť', ['mokra', 'kupelna'], meno)).toBe('mokra')
    expect(znackaZVstupu('Kúpeľňa', ['mokra', 'kupelna'], meno)).toBe('kupelna')
    expect(znackaZVstupu('pivnica', ['mokra'], meno)).toBe('pivnica')
    expect(znackaZVstupu('  ', ['mokra'], meno)).toBeNull()
  })

  it('rady s príkladmi ľudsky, iba značky, ktoré šablóna pozná', () => {
    expect(html(<RadaZnaciek navrhy={['izba', 'mokra', 'kuchyna']} priklady={['mokra', 'izba', 'kuchyna']} />)).toBe('Značky má miestnosť zo šablóny (Správa › Jednotky a miestnosti) – napríklad „mokrá miestnosť“, „izba“, „kuchyňa“.')
    expect(html(<RadaZnaciek navrhy={['chodba']} priklady={['mokra']} />)).toBe('Značky má miestnosť zo šablóny (Správa › Jednotky a miestnosti) – napríklad „chodba“.')
    expect(html(<RadaZnaciek navrhy={[]} priklady={['mokra']} />)).toBe('Značky má miestnosť zo šablóny (Správa › Jednotky a miestnosti).')
    expect(html(<RadaOkrem />)).toBe('Napríklad izby bez kúpeľne a kuchyne: „izba“ okrem „mokrá miestnosť“ a „kuchyňa“.')
  })
})

describe('B7 – stará zelená veta panela', () => {
  const panel = (zmenene: boolean, chyby: string[] = []) =>
    html(
      <PanelEditora nadpis="Maľba" tlacidlo="Uložiť dlaždicu" zmenene={zmenene} chyby={chyby} hlasenie={{ druh: 'ok', text: 'Dlaždica je uložená.' }} onUloz={() => undefined} onZavri={() => undefined} rz="panel-dlazdice">
        <p>obsah</p>
      </PanelEditora>,
    )
  it('po uložení je, pri novej zmene alebo chybe zmizne', () => {
    expect(panel(false)).toContain('Dlaždica je uložená.')
    expect(panel(true)).not.toContain('Dlaždica je uložená.')
    expect(panel(false, ['Voľbu „Farebná“ ešte používa rýchly štart X – najprv ju odtiaľ odoberte.'])).not.toContain('Dlaždica je uložená.')
  })
})

describe('C8 – ukážka názvu riadku v paneli dlaždice', () => {
  it('plávajúca podlaha nejde do kúpeľne ani WC, maľba = celý byt', () => {
    const plav = html(<PanelDlazdice ciel={{ druh: 'existujuca', id: 'plavajuca' }} onZavri={() => undefined} onUlozena={() => undefined} />)
    expect(plav).toMatch(/Riadok v rozpočte: <strong[^>]*>Pokládka plávajúcej podlahy – laminát – Obývačka, Spálňa a \d ďalšie<\/strong>/)
    expect(plav).not.toContain('Kúpeľňa, WC')
    const malba = html(<PanelDlazdice ciel={{ druh: 'existujuca', id: 'malba' }} onZavri={() => undefined} onUlozena={() => undefined} />)
    expect(malba).toContain('Maľovanie – biela, steny a stropy – celý byt')
  })
})
