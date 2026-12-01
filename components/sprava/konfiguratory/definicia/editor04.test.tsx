import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { DataDefinicieSpravy } from '@/lib/data/sprava/definicie'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, Dlazdica, Id, PravidloSucasti } from '@/lib/kalkulacia/konfigurator/typy'
import type { VstupUlozeniaDoSpravy } from '@/lib/konfigurator/dynamicky/ulozenie'
import { vsetkyDlazdice } from '@/lib/sprava/definicia/upravy'
import { definicia04, idKatalogu04, miestnostiSablony04, PRIRAZKA_04, snimka04 } from '@/lib/testy/elektroinstalacia'
import { definicia01 } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { definicia03, snimka03 } from '@/lib/testy/zdravotechnika'
import { PoskytovatelEditora, type KontextEditora } from './kontext'
import { ParametreDlazdice } from './ParametreDlazdice'
import { SucastiDlazdice } from './SucastiDlazdice'
import { vetaUlozenia } from './UlozitDoSpravy'
import { PravidloKusovDlazdic } from './Veci'
import { ZakladDlazdice } from './ZakladDlazdice'
import { ZvycajnePocty } from './ZvycajnePocty'

/**
 * Editor Správy nad definíciou 04 Elektroinštalácia (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6): každá dlaždica sa
 * vykreslí, matica zvyčajných počtov kroku s mriežkou s náhľadom, „Ako sa to volá“ pri veci v mriežke, pravidlo kusov
 * so značkou s deliteľom a „riadkami, ktoré vzniknú“, veta „Uložiť do Správy“ čísla pravidla a ceny s vlastnou
 * prirážkou – a 01 – 03 nové prvky nevidia.
 */

function data(def: DefiniciaKonfiguratora, ceny = snimka04()): DataDefinicieSpravy {
  return {
    modulKod: def.modulKod,
    definicia: def,
    definiciaId: '44444444-4444-4444-8444-444444444444',
    revizia: 1,
    zmenene: null,
    verziaRiadku: 1,
    pouziva: 0,
    polozky: {},
    ceny,
    jednotky: ['ks', 'set', 'm'].map((z) => ({ znacka: z, nazov: z, aktivna: true })),
    sekcie: [],
    sablonaMiestnosti: miestnostiSablony04().map((m) => ({ id: m.kod, kod: m.kod, nazov: m.nazov, poradie: m.poradie, dlzka: m.dlzka, sirka: m.sirka, dvere: m.dvere, okna: m.okna, znacky: m.znacky, vNovejZakazke: true })),
    vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
    prirazka: PRIRAZKA_04,
    zdroje: [],
    ine: [],
  }
}

function sEditorom(def: DefiniciaKonfiguratora, obsah: React.ReactNode, ceny = snimka04()): string {
  const d = data(def, ceny)
  const k: KontextEditora = { kod: def.modulKod, nazovModulu: 'X', data: d, definicia: def, polozky: {}, ceny: d.ceny, pridajPolozky: () => undefined, uloz: async () => ({ ok: true, varovania: [], zmeny: 0, novaRevizia: false, podoba: null }) }
  return renderToStaticMarkup(<PoskytovatelEditora hodnota={k}>{obsah}</PoskytovatelEditora>)
}

function html(def: DefiniciaKonfiguratora, dl: Dlazdica, krokId: Id, ceny = snimka04()): string {
  return sEditorom(
    def,
    <>
      <ZakladDlazdice dl={dl} zmen={() => undefined} def={def} krokId={krokId} onKrok={() => undefined} />
      <ParametreDlazdice dl={dl} zmen={() => undefined} sekcia="" />
      <SucastiDlazdice dl={dl} zmen={() => undefined} sekcia="" />
    </>,
    ceny,
  )
}

const nb = (t: string) => t.replace(/[  ]/g, ' ')
const def = definicia04()
const najdi = (id: string, d: DefiniciaKonfiguratora = def) => vsetkyDlazdice(d).find((m) => m.dlazdica.id === id)!

describe('editor definície 04 Elektroinštalácia', () => {
  for (const { dlazdica, krok } of vsetkyDlazdice(def)) {
    it(`${dlazdica.nazov}: Základ, Parametre a súčasti sa vykreslia`, () => {
      expect(html(def, dlazdica, krok.id)).toContain(dlazdica.nazov)
    })
  }

  it('Zásuvky (vec v mriežke): „Ako sa to volá“, odkaz na zvyčajné počty kroku, „4 m na kus“ v zozname súčastí', () => {
    const z = najdi('zasuvky')
    const h = nb(html(def, z.dlazdica, z.krok.id))
    expect(h).toContain('data-rz="tvary-veci"')
    expect(h).toContain('value="zásuvka"')
    expect(h).toContain('value="zásuviek"')
    expect(h).toContain('Zvyčajné počty (koľko zásuviek býva v kuchyni, kúpeľni …) sa nastavujú v kroku Miestnosti – „Upraviť krok“ › Zvyčajné počty.')
    expect(h).toContain('4 m na kus · iba keď Čo sa robí je Nový vývod · položka cenníka')
    expect(h).toContain('Z čoho sa skladá (8)')
  })

  it('Indukčná doska (vec mimo mriežky) „Ako sa to volá“ ani zvyčajné počty nemá', () => {
    const d = najdi('doska')
    const h = html(def, d.dlazdica, d.krok.id)
    expect(h).not.toContain('data-rz="tvary-veci"')
    expect(h).not.toContain('data-rz="zvycajne-veci"')
  })

  it('Nový rozvádzač a Pomocný materiál: ističe „1 na každé 4“, sadra „riadky so značkou krabica“, RCD „2 ks“', () => {
    const r = najdi('rozvadzac')
    const h = nb(html(def, r.dlazdica, r.krok.id))
    expect(h).toContain('1 na každé 4 · kusy so značkou zasuvka · položka cenníka')
    expect(h).toContain('1 na každých 6 · kusy so značkou svetlo · položka cenníka')
    expect(h).toContain('2 ks · položka cenníka')
    const p = najdi('pomocny')
    expect(nb(html(def, p.dlazdica, p.krok.id))).toContain('1 na každé 3 · riadky so značkou krabica · položka cenníka')
  })

  it('pravidlo kusov so značkou: „Rátať kusy vecí“ s deliteľom; sadra „Rátať riadky, ktoré vzniknú“ s rozpisom krabíc', () => {
    const pravidlo = (dlazdica: string, sucast: string) => {
      const dl = najdi(dlazdica).dlazdica
      const p = dl.sucasti.find((s) => s.id === sucast)!.mnozstvo as Extract<PravidloSucasti, { druh: 'kusyDlazdic' }>
      return nb(sEditorom(def, <PravidloKusovDlazdic p={p} dl={dl} def={def} onZmen={() => undefined} />))
    }
    const b16 = pravidlo('rozvadzac', 'b16')
    expect(b16).toMatch(/aria-pressed="true"[^>]*>Rátať kusy vecí/)
    expect(b16).toContain('Ráta sa každý kus: <strong class="font-bold text-ink">Zásuvky</strong>')
    expect(b16).toMatch(/data-rz="delitel"[^>]*value="4"|value="4"[^>]*data-rz="delitel"/)
    expect(b16).toContain('>zásuvky<')
    expect(b16).toContain('25 zásuviek pri 1 na 4 = 7')
    const sadra = pravidlo('pomocny', 'sadra')
    expect(sadra).toMatch(/aria-pressed="true"[^>]*>Rátať riadky, ktoré vzniknú/)
    expect(sadra).toContain('Rátajú sa riadky: <strong class="font-bold text-ink">Krabica (Zásuvky, Vypínače, Internet, TV zásuvka)</strong>')
    expect(sadra).toContain('>krabica<')
  })

  it('matica zvyčajných počtov kroku Miestnosti: typy so šablónou, bunky, „Iná miestnosť“, náhľad 25 / 12 / 16 / 3', () => {
    const k = def.kroky.find((x) => x.id === 'miestnosti')!
    const h = nb(sEditorom(def, <ZvycajnePocty krok={k} onZmen={() => undefined} />))
    for (const v of ['Zásuvky', 'Vypínače', 'Svetlá', 'Internet']) expect(h).toContain(`data-vec="${v}"`)
    expect(h).toMatch(/data-typ="kuchyna"[^]*?Kuchyňa[^]*?aria-label="Zásuvky – kuchyňa"[^>]*value="7"/)
    expect(h).toContain('aria-label="Zásuvky – iná miestnosť"')
    expect(h).toContain('Iná miestnosť')
    expect(h).toContain('Pre miestnosť platí prvý typ, ktorý má.')
    expect(h).toContain('V novej zákazke so 7 miestnosťami: 25 zásuviek, 12 vypínačov, 16 svetiel a 3 internetové zásuvky.')
    expect(h).toContain('+ Typ miestnosti')
    // názov je „zvyčajné počty“, nikdy „zvyklosti“
    expect(h.toLowerCase()).not.toContain('zvyklost')
  })
})

describe('03 a 01 / 02 nové prvky nevidia', () => {
  it('03: veci bez „Ako sa to volá“, zvyčajných počtov a značiek riadku; Rozvody s pravidlom kusov ako doteraz (+ deliteľ)', () => {
    const d03 = definicia03()
    for (const { dlazdica, krok } of vsetkyDlazdice(d03)) {
      const h = html(d03, dlazdica, krok.id, snimka03())
      expect(h, dlazdica.nazov).not.toContain('data-rz="tvary-veci"')
      expect(h, dlazdica.nazov).not.toContain('data-rz="zvycajne-veci"')
      expect(h, dlazdica.nazov).not.toContain('Značky riadku')
    }
    const rozvody = najdi('rozvody', d03).dlazdica
    const p = rozvody.sucasti.find((s) => s.mnozstvo.druh === 'kusyDlazdic')!.mnozstvo as Extract<PravidloSucasti, { druh: 'kusyDlazdic' }>
    const h = nb(sEditorom(d03, <PravidloKusovDlazdic p={p} dl={rozvody} def={d03} onZmen={() => undefined} />, snimka03()))
    expect(h).toMatch(/aria-pressed="true"[^>]*>Rátať kusy vecí/)
    expect(h).toContain('Značka dlaždíc, ktoré sa rátajú')
    expect(h).toContain('Ráta sa každý kus: <strong class="font-bold text-ink">WC závesné, Umývadlo, Sprchový kút, Vaňa, Práčka, Drez, Umývačka riadu</strong>')
    expect(h).toContain('Prázdne = jeden na každý kus.')
  })

  it('01 a 02: žiadna dlaždica nemá „Ako sa to volá“ veci, zvyčajné počty, značky riadku ani „Číslo sa dá zmeniť v zákazke“', () => {
    for (const d of [definicia01(), definicia02()]) {
      for (const { dlazdica, krok } of vsetkyDlazdice(d)) {
        const h = html(d, dlazdica, krok.id, {})
        for (const t of ['data-rz="tvary-veci"', 'data-rz="zvycajne-veci"', 'Značky riadku', 'Rátať riadky', 'Číslo sa dá zmeniť v zákazke']) expect(h, `${dlazdica.nazov}: ${t}`).not.toContain(t)
      }
    }
  })
})

describe('veta „Uložiť do Správy“', () => {
  const spolocne = { modul: 'elektroinstalacia', verziaId: '11111111-1111-4111-8111-111111111111' } as const
  const k = { definicia: def, ceny: snimka04() }

  it('číslo pravidla: „5 m na kus“, „1 na každých 5 zásuviek“, „3 ks“ (dlaždica áno / nie); bez zákazky bez jednotky', () => {
    const kabel: VstupUlozeniaDoSpravy = { ...spolocne, druh: 'pravidlo', dlazdica: 'zasuvky', sucast: 'kabel', krat: '5', delitel: null }
    expect(nb(vetaUlozenia(kabel, k))).toBe('5 m na kus sa uloží do Správy – nové zákazky to budú rátať takto.')
    expect(vetaUlozenia(kabel)).toBe('5 na kus sa uloží do Správy – nové zákazky to budú rátať takto.')
    const istice: VstupUlozeniaDoSpravy = { ...spolocne, druh: 'pravidlo', dlazdica: 'rozvadzac', sucast: 'b16', krat: null, delitel: '5' }
    expect(vetaUlozenia(istice, k)).toBe('1 na každých 5 zásuviek sa uloží do Správy – nové zákazky to budú rátať takto.')
    expect(vetaUlozenia({ ...istice, delitel: '3' }, k)).toBe('1 na každé 3 zásuvky sa uloží do Správy – nové zákazky to budú rátať takto.')
    expect(vetaUlozenia(istice)).toBe('1 na každých 5 sa uloží do Správy – nové zákazky to budú rátať takto.')
    expect(vetaUlozenia({ ...spolocne, druh: 'pravidlo', dlazdica: 'rozvadzac', sucast: 'rcd', krat: '3', delitel: null }, k)).toBe('3 ks sa uloží do Správy – nové zákazky to budú rátať takto.')
  })

  it('cena položky s vlastnou prirážkou: nákup ostane, zmení sa prirážka; bez nej nová cena ako doteraz', () => {
    const kryt = `k-${idKatalogu04('Kryt zásuvky s clonkami')}`
    const v: VstupUlozeniaDoSpravy = { ...spolocne, druh: 'cena', kluc: kryt, predajMj: '1.3', nakupMj: null }
    expect(nb(vetaUlozenia(v, k))).toBe('Predaj 1,30 € sa uloží do cenníka: nákup ostane 0,8777 € a vlastná prirážka položky bude 48,11 % (teraz 38 %) – ďalšie zákazky ju dostanú.')
    expect(nb(vetaUlozenia({ ...v, predajMj: '0.5' }, k))).toBe('Predaj 0,50 € je nižší ako nákup 0,8777 € – položka s vlastnou prirážkou by predávala so stratou.')
    expect(nb(vetaUlozenia({ ...v, nakupMj: '1' }, k))).toMatch(/nákup bude 1,00 € a vlastná prirážka položky bude 30 % \(teraz 38 %\)/)
    // krabičky (bez vlastnej prirážky), definícia bez predaja z cenníka a bez zákazky: nová cena
    const krabicky: VstupUlozeniaDoSpravy = { ...v, kluc: `k-${idKatalogu04('krabičky univerzálne')}` }
    expect(nb(vetaUlozenia(krabicky, k))).toBe('Cena 1,30 € za jednotku sa uloží do cenníka ako nová cena – ďalšie zákazky ju dostanú.')
    expect(nb(vetaUlozenia(v, { ...k, definicia: { ...def, predajZCennika: false } }))).toMatch(/^Cena 1,30 € za jednotku/)
    expect(nb(vetaUlozenia(v))).toMatch(/^Cena 1,30 € za jednotku/)
  })
})
