import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Miestnost } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI, type SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator'
import { EditorMiestnosti, SuhrnMiestnosti } from './EditorMiestnosti'

/** Zdieľaný editor miestností (§6.4): tabuľka, čipy šablóny, iba na čítanie, zbalený stav – štruktúra a prístupnosť. */

const V = VYCHODZI_VYPOCET_MIESTNOSTI
const nic = () => {}

const mi = (kod: string, nazov: string, dlzka: string | null, sirka: string | null, dvere = 1, okna = 0): Miestnost => ({
  kod,
  nazov,
  poradie: Number(kod.slice(1)),
  dlzka,
  sirka,
  vyska: null,
  dvere,
  okna,
  znacky: [],
})
const MI = [mi('m1', 'Obývačka', '5.2', '4.2', 2, 1), mi('m2', 'Kúpeľňa', '2.4', '1.8'), mi('m3', 'Šatník', null, null)]
const SABLONA: SablonaMiestnosti[] = [
  { id: 'a', kod: 'kupelna', nazov: 'Kúpeľňa', poradie: 1, dlzka: '2.4', sirka: '1.8', dvere: 1, okna: 0, znacky: ['mokra'], vNovejZakazke: false },
  { id: 'b', kod: '1.01', nazov: '', poradie: 2, dlzka: null, sirka: null, dvere: 1, okna: 0, znacky: [], vNovejZakazke: false },
]

const html = (props: Partial<Parameters<typeof EditorMiestnosti>[0]> = {}) =>
  renderToStaticMarkup(<EditorMiestnosti miestnosti={MI} vypocet={V} sablona={SABLONA} upravy onZmena={nic} {...props} />)

describe('EditorMiestnosti', () => {
  it('rozbalený: riadky Názov · Dĺžka · Šírka · Výška · Dvere · Okná · ✕, výpočet pod riadkom, vzorec s konštantami', () => {
    const h = html()
    expect(h.match(/data-miestnost="/g)).toHaveLength(3)
    expect(h).toContain('aria-label="Miestnosti zákazky"')
    // hlavička stĺpcov je iba vizuálna; polia majú vlastný prístupný názov s miestnosťou
    expect(h).toMatch(/aria-hidden="true"[^>]*><span>Názov<\/span><span>Dĺžka<\/span><span>Šírka<\/span><span>Výška<\/span><span>Dvere<\/span><span>Okná<\/span>/)
    expect(h).toContain('Dĺžka<span class="sr-only"> – Obývačka</span>')
    expect(h).toContain('value="5,20"')
    expect(h).toContain('value="2,60"')
    expect(h).toContain('aria-label="Odobrať Obývačka"')
    expect(h).toContain('podlaha <strong>21,84')
    expect(h).toContain('Chýba dĺžka alebo šírka')
    expect(h).toContain('dvere × 1,6')
    // pridanie je za jedným klikom (čipy zatiaľ skryté)
    expect(h).toContain('data-rz="pridat-miestnost"')
    expect(h).toContain('aria-expanded="false"')
    expect(h).not.toContain('data-rz="cipy-miestnosti"')
    // ciele 44 px: polia aj ✕
    expect(h).toContain('min-h-11')
    expect(h).toContain('size-11')
  })

  it('prázdny zoznam: jedna veta a čipy šablóny hneď (iba s názvom) + „Vlastný názov“', () => {
    const h = html({ miestnosti: [] })
    expect(h).toContain('Zatiaľ žiadne miestnosti.')
    expect(h).toContain('data-rz="cipy-miestnosti"')
    expect(h).toContain('>Kúpeľňa</button>')
    expect(h).not.toContain('data-sablona="1.01"')
    expect(h).toContain('Vlastný názov')
    expect(h).not.toContain('data-rz="vzorec-miestnosti"')
  })

  it('iba na čítanie: polia readonly, bez ✕ a pridávania', () => {
    const h = html({ upravy: false })
    expect(h).toContain('readOnly=""')
    expect(h).not.toContain('Odobrať')
    expect(h).not.toContain('Pridať miestnosť')
    expect(renderToStaticMarkup(<EditorMiestnosti miestnosti={[]} vypocet={V} sablona={SABLONA} upravy={false} onZmena={nic} />)).toContain('Zákazka nemá zadané miestnosti.')
  })

  it('zbalený: súhrn ako ukážka a štítky miestností; bez súhrnu, keď ho má volajúci v hlavičke', () => {
    const h = html({ zbalene: true })
    expect(h).toContain('data-zbalene=""')
    expect(h).toMatch(/3 miestnosti · <strong>26,2 m²<\/strong> podlahy · <strong>\d+ m²<\/strong> stien/)
    expect(h).toContain('Kúpeľňa <strong class="font-bold text-ink">4,3 m²</strong>')
    expect(h).toContain('bez rozmeru')
    expect(h).not.toContain('<input')
    expect(html({ zbalene: true, suhrn: false })).not.toContain('data-rz="suhrn-miestnosti"')
    expect(renderToStaticMarkup(<EditorMiestnosti miestnosti={[]} vypocet={V} sablona={[]} upravy onZmena={nic} zbalene />)).toContain('Zákazka zatiaľ nemá miestnosti.')
  })

  it('SuhrnMiestnosti pre hlavičku; bez miestností nič', () => {
    expect(renderToStaticMarkup(<SuhrnMiestnosti miestnosti={MI} vypocet={V} />)).toContain('podlahy')
    expect(renderToStaticMarkup(<SuhrnMiestnosti miestnosti={[]} vypocet={V} />)).toBe('')
  })

  it('nezvyčajne veľký rozmer: tichá veta s Opraviť; iba na čítanie bez Opraviť; bežný rozmer bez vety (kolo k23 a-B7)', () => {
    const wc = mi('m2', 'WC', '148', '0.9')
    const h = renderToStaticMarkup(<EditorMiestnosti miestnosti={[wc]} vypocet={V} sablona={SABLONA} upravy onZmena={nic} />)
    expect(h).toContain('data-rz="nezvycajny-rozmer" data-rozmer="dlzka"')
    expect(h).toContain('Dĺžka 148\u00A0m – nemysleli ste 1,48\u00A0m?')
    expect(h).toContain('aria-label="Opraviť na 1,48 m (Dĺžka – WC)"')
    expect(renderToStaticMarkup(<EditorMiestnosti miestnosti={[wc]} vypocet={V} sablona={SABLONA} upravy={false} onZmena={nic} />)).not.toContain('Opraviť')
    expect(html()).not.toContain('nezvycajny-rozmer')
  })
})

describe('EditorMiestnosti – druh vlastnej miestnosti (kolo k24 a-B3)', () => {
  const SABLONY: SablonaMiestnosti[] = [
    { id: 'a', kod: 'kupelna', nazov: 'Kúpeľňa', poradie: 1, dlzka: '2.4', sirka: '1.8', dvere: 1, okna: 0, znacky: ['mokra', 'kupelna'], vNovejZakazke: false },
    { id: 'b', kod: 'spalna', nazov: 'Spálňa', poradie: 2, dlzka: '4', sirka: '3.4', dvere: 1, okna: 1, znacky: ['izba'], vNovejZakazke: false },
    { id: 'c', kod: 'detska', nazov: 'Detská izba', poradie: 3, dlzka: '3.6', sirka: '3', dvere: 1, okna: 1, znacky: ['izba'], vNovejZakazke: false },
  ]
  const kupelna = { ...mi('m1', 'Kúpeľňa', '2.4', '1.8'), znacky: ['mokra', 'kupelna'] }
  const satnik = mi('m2', 'Šatník', '2', '1.6')

  it('vlastná miestnosť má tichú voľbu „Ako s ňou majú počítať štarty?“ s druhmi zo šablón a „nijako“, nič zvolené', () => {
    const h = renderToStaticMarkup(<EditorMiestnosti miestnosti={[kupelna, satnik]} vypocet={V} sablona={SABLONY} upravy onZmena={nic} />)
    expect(h.match(/data-rz="druh-miestnosti"/g)).toHaveLength(1)
    expect(h).toMatch(/data-miestnost="m2"[\s\S]*Ako s ňou majú počítať štarty\?/)
    // čipy druhov: Kúpeľňa (jediná šablóna so sadou), Izba (Spálňa aj Detská izba)
    expect(h).toContain('value="kupelna,mokra"/><span>Kúpeľňa</span>')
    expect(h).toContain('value="izba"/><span>Izba</span>')
    expect(h).toContain('nijako')
    // nič predoznačené
    expect(h).not.toMatch(/data-rz="druh[^"]*" data-zvolena/)
  })

  it('zvolený druh je zvolený; miestnosť zo šablóny, iba na čítanie a bez šablón so značkami voľbu nemajú', () => {
    const h = renderToStaticMarkup(<EditorMiestnosti miestnosti={[{ ...satnik, znacky: ['izba'] }]} vypocet={V} sablona={SABLONY} upravy onZmena={nic} />)
    expect(h).toMatch(/data-rz="druh" data-zvolena="true"/)
    expect(renderToStaticMarkup(<EditorMiestnosti miestnosti={[kupelna]} vypocet={V} sablona={SABLONY} upravy onZmena={nic} />)).not.toContain('druh-miestnosti')
    expect(renderToStaticMarkup(<EditorMiestnosti miestnosti={[satnik]} vypocet={V} sablona={SABLONY} upravy={false} onZmena={nic} />)).not.toContain('druh-miestnosti')
    expect(renderToStaticMarkup(<EditorMiestnosti miestnosti={[satnik]} vypocet={V} sablona={[]} upravy onZmena={nic} />)).not.toContain('druh-miestnosti')
  })
})
