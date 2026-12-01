import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { DataDefinicieSpravy } from '@/lib/data/sprava/definicie'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, Dlazdica, Id } from '@/lib/kalkulacia/konfigurator/typy'
import { vsetkyDlazdice } from '@/lib/sprava/definicia/upravy'
import { definicia01, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { definicia03, PRIRAZKA_03, snimka03 } from '@/lib/testy/zdravotechnika'
import { PoskytovatelEditora, type KontextEditora } from './kontext'
import { ParametreDlazdice } from './ParametreDlazdice'
import { OdpoctyDlazdice, SucastiDlazdice } from './SucastiDlazdice'
import { ZakladDlazdice } from './ZakladDlazdice'

/**
 * Editor Správy nad definíciou 03 Zdravotechnika (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §6): každá dlaždica sa vykreslí
 * (Základ, Parametre, Z čoho sa skladá, Odpočty) a veci dostanú svoje polia; dlaždice 01 a 02 polia vecí nevidia.
 */

const ZDROJ_01 = { kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: definicia01() }
const ZDROJ_03 = { kod: 'zdravotechnika', nazov: 'Zdravotechnika', definicia: definicia03() }

function data(def: DefiniciaKonfiguratora, zdroje: DataDefinicieSpravy['zdroje']): DataDefinicieSpravy {
  return {
    modulKod: def.modulKod,
    definicia: def,
    definiciaId: '33333333-3333-4333-8333-333333333333',
    revizia: 1,
    zmenene: null,
    verziaRiadku: 1,
    pouziva: 0,
    polozky: {},
    ceny: snimka03(),
    jednotky: ['ks', 'set', 'km', 'm²'].map((z) => ({ znacka: z, nazov: z, aktivna: true })),
    sekcie: [],
    sablonaMiestnosti: miestnostiVzoru().map((m) => ({ id: m.kod, kod: m.kod, nazov: m.nazov, poradie: m.poradie, dlzka: m.dlzka, sirka: m.sirka, dvere: m.dvere, okna: m.okna, znacky: m.znacky, vNovejZakazke: false })),
    vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
    prirazka: PRIRAZKA_03,
    zdroje,
    ine: zdroje,
  }
}

function html(def: DefiniciaKonfiguratora, dl: Dlazdica, krokId: Id, zdroje: DataDefinicieSpravy['zdroje'] = []): string {
  const d = data(def, zdroje)
  const k: KontextEditora = { kod: def.modulKod, nazovModulu: 'X', data: d, definicia: def, polozky: {}, ceny: d.ceny, pridajPolozky: () => undefined, uloz: async () => ({ ok: true, varovania: [], zmeny: 0, novaRevizia: false, podoba: null }) }
  return renderToStaticMarkup(
    <PoskytovatelEditora hodnota={k}>
      <ZakladDlazdice dl={dl} zmen={() => undefined} def={def} krokId={krokId} onKrok={() => undefined} />
      <ParametreDlazdice dl={dl} zmen={() => undefined} sekcia="" />
      <SucastiDlazdice dl={dl} zmen={() => undefined} sekcia="" />
      <OdpoctyDlazdice dl={dl} zmen={() => undefined} def={def} />
    </PoskytovatelEditora>,
  )
}

/** Texty polí vecí – v 01 a 02 sa nesmú objaviť. */
const POLIA_VECI = ['Kam ide prvý kus', 'Bez hlavného riadku', 'Značky dlaždice', 'Riadky v rozpočte', 'Z čoho sa skladá', 'Iba pri voľbe', 'Text čipu Ešte sa hodí', 'Počet na kus']

describe('editor definície 03 Zdravotechnika', () => {
  const def = definicia03()
  for (const { dlazdica, krok } of vsetkyDlazdice(def)) {
    it(`${dlazdica.nazov}: Základ, Parametre, súčasti a Odpočty sa vykreslia`, () => {
      expect(html(def, dlazdica, krok.id, [ZDROJ_01])).toContain(dlazdica.nazov)
    })
  }

  it('WC závesné: „Kam ide prvý kus“ v poradí, náhľad na šablóne, bez hlavného riadku, značky, „Z čoho sa skladá (5)“', () => {
    const wc = vsetkyDlazdice(def).find((m) => m.dlazdica.id === 'wc')!
    const h = html(def, wc.dlazdica, wc.krok.id)
    expect(h).toContain('<option value="kusyVMiestnostiach" selected="">Kusy po miestnostiach</option>')
    expect(h).toContain('Kam ide prvý kus')
    // k24 b-B2: značky ľudsky (nazovZnacky), nie „wc · WC“
    expect(h).toContain('<option value="wc" selected="">WC</option>')
    expect(h).toContain('<option value="kupelna" selected="">Kúpeľňa</option>')
    expect(h).not.toContain('kupelna · Kúpeľňa')
    expect(h).toContain('Inak pôjde pod „Inde“ (bez miestnosti).')
    expect(h).toMatch(/V miestnostiach zo šablóny pôjde prvý kus do: <strong[^>]*>WC<\/strong> \(WC → kúpeľňa\)/)
    expect(h).toMatch(/<input type="checkbox" class="[^"]*" checked=""\/><span class="min-w-0"><span class="block text-sm font-bold text-ink">Bez hlavného riadku – cenu tvoria súčasti/)
    expect(h).not.toContain('Cena hlavného riadku')
    expect(h).not.toContain('Hlavný riadok medzi súčasťami')
    expect(h).toContain('Značky dlaždice')
    expect(h).toContain('>pripojenie<')
    expect(h).toContain('Z čoho sa skladá (5)')
    expect(h).toContain('1 na kus · položka cenníka')
  })

  it('Radiátor: návrh „Miestnosti s oknom“, prípojka v „Ešte sa hodí“', () => {
    const r = vsetkyDlazdice(def).find((m) => m.dlazdica.id === 'radiator')!
    const h = html(def, r.dlazdica, r.krok.id)
    expect(h).toContain('<option value="miestnostiSOknom" selected="">Miestnosti s oknom</option>')
    expect(h).toContain('Klik dá jeden kus do každej miestnosti s oknom.')
    expect(h).toContain('ešte sa hodí: Prerobenie prípojky')
  })
})

describe('editor 01 a 02 bez polí vecí', () => {
  for (const [nazov, def, zdroje] of [
    ['01', definicia01(), []],
    ['02', definicia02(), [ZDROJ_01, ZDROJ_03]],
  ] as const) {
    it(`${nazov}: žiadna dlaždica nemá „Kam ide prvý kus“, bez hlavného riadku, značky ani „Iba pri voľbe“`, () => {
      for (const { dlazdica, krok } of vsetkyDlazdice(def)) {
        const h = html(def, dlazdica, krok.id, [...zdroje])
        for (const t of POLIA_VECI) expect(h, `${dlazdica.nazov}: ${t}`).not.toContain(t)
      }
    })
  }

  it('02: výber práce pre materiál neponúka veci 03 bez hlavného riadku (iba dlaždice s hlavným riadkom)', () => {
    const def = definicia02()
    const m = vsetkyDlazdice(def).find((x) => x.dlazdica.mnozstvo.druh === 'zPrace')!
    const h = html(def, m.dlazdica, m.krok.id, [ZDROJ_01, ZDROJ_03])
    expect(h).not.toContain('value="zdravotechnika:wc"')
    expect(h).not.toContain('value="zdravotechnika:radiator"')
    expect(h).toContain('value="zdravotechnika:merace"')
  })
})
