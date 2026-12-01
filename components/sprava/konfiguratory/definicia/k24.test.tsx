import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from '@/lib/data/jadro/definicie/stavba-praca'
import type { DataDefinicieSpravy } from '@/lib/data/sprava/definicie'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, Dlazdica, MiestoKusu, Prepojenie } from '@/lib/kalkulacia/konfigurator/typy'
import { CHYBA_KONFIGURATORA_NAVRHU, CHYBA_NAZVU_RIADKU, CHYBA_VELICINY, CHYBA_ZNACKY_MIESTA, chybaVeciNavrhu } from '@/lib/sprava/definicia/chyby'
import { prazdnePrepojenie, prepojenieNaVec, zmenKonfiguratorPrepojenia } from '@/lib/sprava/definicia/k17'
import { miestoDlazdice, novaSucast } from '@/lib/sprava/definicia/upravy'
import { novyClen } from '@/lib/sprava/definicia/veliciny'
import type { ZdrojDefinicieSpravy } from '@/lib/sprava/definicia/zdroje'
import { definiciaK17, snimkaK17 } from '@/lib/testy/jadro-k17'
import { definicia01, snimka01 } from '@/lib/testy/konfigurator'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { PoskytovatelEditora, type KontextEditora } from './kontext'
import { NavrhyDlazdice } from './NavrhyDlazdice'
import { PoleCisla } from './prvky'
import { SucastiDlazdice } from './SucastiDlazdice'
import { KamIdePrvyKus } from './Veci'
import { ZakladDlazdice, zname } from './ZakladDlazdice'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), useSearchParams: () => new URLSearchParams() }))

/**
 * Editor definície – kolo k24 (balík B3, R7): návrh z iného konfigurátora bez predvoľby (b-A1) a rada o „{volby}“ iba
 * pri parametri s voľbami (b-C3), značka miesta prvého kusu bez predvoľby a ľudsky (b-B2), nová veličina bez predvoľby
 * a veta pri dvoch rovnakých (b-C5), nula pri poli (b-C2), nápoveda názvu riadku (b-A2).
 */

const SABLONA = SABLONY_MIESTNOSTI_01.map((m, i) => ({ id: `s${i}`, kod: `${i + 1}`, nazov: m.nazov, poradie: i + 1, dlzka: m.dlzka, sirka: m.sirka, dvere: m.dvere, okna: m.okna, znacky: [...(ZNACKY_MIESTNOSTI[m.nazov] ?? [])], vNovejZakazke: false }))
const ZDROJ_03: ZdrojDefinicieSpravy = { kod: 'zdravotechnika', nazov: 'Zdravotechnika', definicia: definicia03() }

function kontext(def: DefiniciaKonfiguratora, ine: ZdrojDefinicieSpravy[] = []): KontextEditora {
  const data: DataDefinicieSpravy = {
    modulKod: def.modulKod,
    definicia: def,
    definiciaId: '22222222-2222-4222-8222-222222222222',
    revizia: 1,
    zmenene: null,
    verziaRiadku: 1,
    pouziva: 0,
    polozky: {},
    ceny: { ...snimka01(), ...snimkaK17() },
    jednotky: [{ znacka: 'm²', nazov: 'm²', aktivna: true }],
    sekcie: ['Práce búracie', 'Maľovanie'],
    sablonaMiestnosti: SABLONA,
    vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
    prirazka: '0.2',
    zdroje: [],
    ine,
  }
  return { kod: def.modulKod, nazovModulu: 'X', data, definicia: def, polozky: {}, ceny: data.ceny, pridajPolozky: () => undefined, uloz: async () => ({ ok: true, varovania: [], zmeny: 0, novaRevizia: false, podoba: null }) }
}
const html = (x: React.ReactNode, k: KontextEditora) => renderToStaticMarkup(<PoskytovatelEditora hodnota={k}>{x}</PoskytovatelEditora>)
const nb = (t: string) => t.replace(/[  ]/g, ' ')
const defK17 = definiciaK17()
const dl = (id: string, d: DefiniciaKonfiguratora = defK17): Dlazdica => miestoDlazdice(d, id)!.dlazdica

describe('b-A1 – návrh z iného konfigurátora bez predvoľby', () => {
  const u: Dlazdica = { ...dl('umyvadlo') }
  delete u.prepojenie
  const k = kontext(defK17, [ZDROJ_03])
  const s = (pr: Prepojenie) => nb(html(<NavrhyDlazdice dl={{ ...u, prepojenie: pr }} zmen={() => undefined} def={defK17} />, k))

  it('zaškrtnuté: „— vyberte konfigurátor —“ s chybou, vec ani veta ešte nie sú', () => {
    const h = s(prazdnePrepojenie(u))
    expect(h).toContain('<option value="" selected="">— vyberte konfigurátor —</option>')
    expect(h).toContain(CHYBA_KONFIGURATORA_NAVRHU)
    expect(h).not.toContain('data-rz="prepojenie-dlazdica"')
    expect(h).not.toContain('data-rz="veta-prepojenia"')
    expect(h).not.toContain('konfigurátor, ktorý už nie je')
  })

  it('konfigurátor vybraný: „— vyberte vec —“; po výbere veta zo zvoleného a nápoveda, že ide za výberom', () => {
    const kon = zmenKonfiguratorPrepojenia(prazdnePrepojenie(u), 'zdravotechnika', [ZDROJ_03])
    const h = s(kon)
    expect(h).toContain('<option value="" selected="">— vyberte vec —</option>')
    expect(h).toContain(chybaVeciNavrhu(true))
    expect(h).not.toContain('dlaždica, ktorá už nie je')
    const v = s(prepojenieNaVec(u, kon, ZDROJ_03, 'umyvadlo', [ZDROJ_03])!)
    expect(v).toMatch(/data-rz="veta-prepojenia"[^>]*value="V konfigurátore Zdravotechnika je umývadlo"/)
    expect(v).toContain('Kým ju neprepíšete, skladá sa z vybraného konfigurátora a veci.')
    expect(v).not.toContain(CHYBA_KONFIGURATORA_NAVRHU)
  })

  it('b-C3: rada o „{volby}“ iba pri návrhu s parametrom s voľbami', () => {
    const kon = zmenKonfiguratorPrepojenia(prazdnePrepojenie(u), 'zdravotechnika', [ZDROJ_03])
    const sVolbami = prepojenieNaVec(u, kon, ZDROJ_03, 'umyvadlo', [ZDROJ_03])!
    expect(sVolbami.parameter).toBe('typ')
    expect(s(sVolbami)).toContain('data-rz="tlacidlo-bez-volieb"')
    // vec bez voľby (parameter tu nie je): rada sa neukáže, hoci tlačidlo „{volby}“ nemá
    const bezVolby: Prepojenie = { modul: 'zdravotechnika', dlazdica: 'umyvadlo', volby: {}, inak: null, veta: 'V Zdravotechnike', tlacidlo: 'Pridať do tých istých miestností' }
    expect(s(bezVolby)).not.toContain('data-rz="tlacidlo-bez-volieb"')
  })
})

describe('b-B2 – miesto prvého kusu', () => {
  const k = kontext(definicia03())
  const r = (p: MiestoKusu[]) => nb(html(<KamIdePrvyKus predvolene={p} onZmen={() => undefined} znacky={['kupelna', 'mokra', 'wc']} sablona={SABLONA} inde="Inde" sOkrem />, k))
  it('značka bez predvoľby: „— vyberte —“ s chybou pri poli, nie „Toto miesto už v zozname je“', () => {
    const h = r([{ znacka: '' }, { znacka: '' }])
    expect(h).toContain('<option value="" selected="">— vyberte —</option>')
    expect(h).toContain(CHYBA_ZNACKY_MIESTA)
    expect(h).not.toContain('Toto miesto už v zozname je.')
  })
  it('nevybraná značka (prázdna) nie je medzi známymi značkami – vo výbere by bola druhá prázdna voľba', () => {
    const d03 = definicia03()
    const wc = dl('wc', d03)
    const m = wc.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'kusyVMiestnostiach' }>
    const s = { ...d03, kroky: d03.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((x) => (x.id === 'wc' ? { ...wc, mnozstvo: { ...m, predvolene: [...m.predvolene, { znacka: '' }] } } : x)) })) }
    expect(zname(s, SABLONA)).not.toContain('')
    expect(zname(s, SABLONA)).toContain('wc')
  })
  it('značky ľudsky s miestnosťami šablóny, rada „okrem“ ľudsky', () => {
    const h = r([{ znacka: 'mokra' }])
    expect(h).toMatch(/<option value="mokra" selected="">Mokrá miestnosť – [^<]*Kúpeľňa[^<]*<\/option>/)
    expect(h).not.toMatch(/>mokra · /)
    expect(h).not.toContain('izba okrem obyvacka')
    expect(h).not.toContain(CHYBA_ZNACKY_MIESTA)
  })
})

describe('b-C5 – nová veličina', () => {
  const def = definicia01()
  const malba = dl('malba', def)
  const m = malba.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'miestnosti' }>
  const r = (d: Dlazdica) => nb(html(<ZakladDlazdice dl={d} zmen={() => undefined} def={def} krokId={miestoDlazdice(def, 'malba')!.krok.id} onKrok={() => undefined} />, kontext(def)))
  it('bez predvoľby: „— vyberte, čo sa počíta —“ s chybou', () => {
    const h = r({ ...malba, mnozstvo: { ...m, cleny: [...m.cleny, novyClen(m.cleny)] } })
    expect(h).toContain('<option value="" selected="">— vyberte, čo sa počíta —</option>')
    expect(h).toContain(CHYBA_VELICINY)
  })
  it('dve rovnaké veličiny: veta pri neskoršej', () => {
    const prva = m.cleny[0]!
    const h = r({ ...malba, mnozstvo: { ...m, cleny: [...m.cleny, { ...prva, id: 'druha', podmienka: null }] } })
    expect(h).toContain(`je už v 1. veličine – keď platia obe, v zákazke sa ráta dvakrát.`)
  })
})

describe('b-C2 – nula pri poli', () => {
  it('kladné pole s 0: veta pri poli tou istou formou ako záporné číslo; bez „kladne“ nula prejde', () => {
    const k = kontext(definicia01())
    const h = nb(html(<PoleCisla popis="V balení (nepovinné)" hodnota="0" prazdne kladne jednotka="m²" onZmen={() => undefined} />, k))
    expect(h).toContain('V balení musí byť viac ako 0 m².')
    expect(h).toContain('aria-invalid="true"')
    expect(nb(html(<PoleCisla popis="Predvolené množstvo" hodnota="0" onZmen={() => undefined} />, k))).not.toContain('musí byť viac ako 0')
  })
})

describe('b-A2 – názov riadku súčasti', () => {
  it('nápoveda povie, aký riadok bude v ponuke; prázdny názov je označený', () => {
    const d03 = definicia03()
    const wc = dl('wc', d03)
    const s = novaSucast(wc, 'Montáž bidetu')
    const h = nb(html(<SucastiDlazdice dl={{ ...wc, sucasti: [s, { ...novaSucast(wc, 'x'), id: 'bez', nazov: '' }] }} zmen={() => undefined} sekcia="Montáž" otvorena={s.id} />, kontext(d03)))
    expect(h).toMatch(/V ponuke bude riadok „Montáž bidetu[^“]*“ – ide za týmto názvom/)
    expect(h).not.toContain('V ponuke je názov položky cenníka.')
    const prazdny = nb(html(<SucastiDlazdice dl={{ ...wc, sucasti: [{ ...s, nazov: '' }] }} zmen={() => undefined} sekcia="Montáž" otvorena={s.id} />, kontext(d03)))
    expect(prazdny).toContain(CHYBA_NAZVU_RIADKU)
  })
})
