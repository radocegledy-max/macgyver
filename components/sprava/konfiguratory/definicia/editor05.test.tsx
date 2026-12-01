import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from '@/lib/data/jadro/definicie/stavba-praca'
import type { DataDefinicieSpravy } from '@/lib/data/sprava/definicie'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, Dlazdica, Id } from '@/lib/kalkulacia/konfigurator/typy'
import type { VstupUlozeniaDoSpravy } from '@/lib/konfigurator/dynamicky/ulozenie'
import { vsetkyDlazdice } from '@/lib/sprava/definicia/upravy'
import { definicia04 } from '@/lib/testy/elektroinstalacia'
import { definicia01 } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { definicia05, PRIRAZKA_05, snimka05 } from '@/lib/testy/podlaha'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { KartyVyrobkov, PanelKarty } from './KartyVyrobkov'
import { PoskytovatelEditora, type KontextEditora } from './kontext'
import { NavrhyDlazdice } from './NavrhyDlazdice'
import { ParametreDlazdice } from './ParametreDlazdice'
import { SucastiDlazdice } from './SucastiDlazdice'
import { vetaUlozenia } from './UlozitDoSpravy'
import { ZakladDlazdice } from './ZakladDlazdice'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }))

/**
 * Editor Správy nad definíciou 05 Podlaha (docs/KONFIGURATOR-PODLAHA.md §6): každá dlaždica sa vykreslí, karty výrobkov
 * s „+ Podlaha z cenníka“, „Ako sa ukážu výskyty“, rezerva na prerez s vlastným %, „Ráta sa do Podložka pod podlahu“,
 * odvodené množstvo líšt a prechodov, záložka Návrhy (Naraz s náhľadom nad šablónou, prepojenie s mapovaním, vety),
 * vety „Uložiť do Správy“ pre m² v balení, lišty a vlastnú podlahu – a 01 – 04 nové prvky nevidia.
 */

const SABLONA = SABLONY_MIESTNOSTI_01.map((m, i) => ({ id: `s${i}`, kod: `${i + 1}`, nazov: m.nazov, poradie: i + 1, dlzka: m.dlzka, sirka: m.sirka, dvere: m.dvere, okna: m.okna, znacky: [...(ZNACKY_MIESTNOSTI[m.nazov] ?? [])], vNovejZakazke: false }))

function data(def: DefiniciaKonfiguratora): DataDefinicieSpravy {
  return {
    modulKod: def.modulKod,
    definicia: def,
    definiciaId: '55555555-5555-4555-8555-555555555555',
    revizia: 1,
    zmenene: null,
    verziaRiadku: 1,
    pouziva: 0,
    polozky: {},
    ceny: snimka05(),
    jednotky: ['ks', 'm', 'm²', 'm2', 'bal'].map((z) => ({ znacka: z, nazov: z, aktivna: true })),
    sekcie: ['Materiál'],
    sablonaMiestnosti: SABLONA,
    vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
    prirazka: PRIRAZKA_05,
    zdroje: [],
    ine: [{ kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: definicia01() }],
  }
}

function sEditorom(def: DefiniciaKonfiguratora, obsah: React.ReactNode): string {
  const d = data(def)
  const k: KontextEditora = { kod: def.modulKod, nazovModulu: 'Podlaha', data: d, definicia: def, polozky: {}, ceny: d.ceny, pridajPolozky: () => undefined, uloz: async () => ({ ok: true, varovania: [], zmeny: 0, novaRevizia: false, podoba: null }) }
  return renderToStaticMarkup(<PoskytovatelEditora hodnota={k}>{obsah}</PoskytovatelEditora>)
}

function html(def: DefiniciaKonfiguratora, dl: Dlazdica, krokId: Id): string {
  return sEditorom(
    def,
    <>
      <ZakladDlazdice dl={dl} zmen={() => undefined} def={def} krokId={krokId} onKrok={() => undefined} />
      <ParametreDlazdice dl={dl} zmen={() => undefined} sekcia="" />
      <SucastiDlazdice dl={dl} zmen={() => undefined} sekcia="" />
    </>,
  )
}

const nb = (t: string) => t.replace(/[  ]/g, ' ')
const def = definicia05()
const najdi = (id: string, d: DefiniciaKonfiguratora = def) => vsetkyDlazdice(d).find((m) => m.dlazdica.id === id)!

describe('editor definície 05 Podlaha', () => {
  for (const { dlazdica, krok } of vsetkyDlazdice(def)) {
    it(`${dlazdica.nazov}: Základ, Parametre a súčasti sa vykreslia`, () => {
      expect(html(def, dlazdica, krok.id)).toContain(dlazdica.nazov)
    })
  }

  it('Podlaha: karty výrobkov podľa parametra, rezerva na prerez, „Ráta sa do Podložka pod podlahu“ pri voľbe a vlastnej voľbe', () => {
    const p = najdi('podlaha')
    const h = nb(html(def, p.dlazdica, p.krok.id))
    expect(h).toContain('data-rz="ako-sa-ukazu-vyskyty"')
    expect(h).toContain('Karty výrobkov')
    expect(h).toContain('value="Pridané podlahy"')
    expect(h).toContain('Ráta sa do Podložka pod podlahu')
    expect(h).toContain('Rezerva na prerez')
    expect(h).not.toContain('Text tlačidla za „Pridať“')
  })

  it('karty na stránke: cena ako v zákazke, príklad, „Ráta sa do“, „+ Podlaha z cenníka“ a „+ Iná podlaha“', () => {
    const p = najdi('podlaha')
    const h = nb(sEditorom(def, <KartyVyrobkov dl={p.dlazdica} onKarta={() => undefined} />))
    expect(h).toContain('Podlaha: karty na výber <span class="font-bold text-ink-2 num">(3)</span>')
    expect(h).toContain('21,71 € / m²')
    expect(h).toContain('príklad')
    expect(h).toContain('Ráta sa do: Podložka pod podlahu')
    expect(h).toContain('Neráta sa do podložky ani iného pravidla')
    expect(h).toContain('+ Podlaha z cenníka')
    expect(h).toContain('+ Iná podlaha')
  })

  it('„+ Podlaha z cenníka“ pri otvorení: bez „Neuložené zmeny“ a bez červenej vety (chyba až po pokuse pridať); s položkou z cenníka zmena je', () => {
    const prazdny = nb(sEditorom(def, <PanelKarty dlazdica="podlaha" volba={null} onZavri={() => undefined} />))
    expect(prazdny).toContain('Podlaha z cenníka')
    expect(prazdny).toContain('Náhľad sa ukáže, keď vyberiete položku cenníka.')
    expect(prazdny).not.toContain('Neuložené zmeny')
    expect(prazdny).not.toContain('data-rz="chyby-definicie"')
    expect(prazdny).not.toContain('Vyberte položku cenníka alebo založte novú.')
    // odkaz „Ponúknuť v konfigurátore“ (položka vybraná vopred) – karta ešte nie je uložená
    const katalog = Object.keys(snimka05())[0]!
    expect(nb(sEditorom(def, <PanelKarty dlazdica="podlaha" volba={null} polozka={katalog} onZavri={() => undefined} />))).toContain('Neuložené zmeny')
  })

  it('Soklové lišty a Prechodové lišty: odvodené množstvo (obvod bez dverí, počet miestností o 1 menej), riadok „+ 5 % · lišta má 2,4 m“', () => {
    const s = najdi('sokel')
    const hs = nb(html(def, s.dlazdica, s.krok.id))
    expect(hs).toContain('data-rz="odvodene"')
    expect(hs).toContain('Obvod miestností bez dverí')
    expect(hs).toContain('rovnaké ako hlavné množstvo + 5 % · lišta má 2,4 m · nesie dlaždicu · položka cenníka')
    const pr = najdi('prechod')
    const hp = nb(html(def, pr.dlazdica, pr.krok.id))
    expect(hp).toContain('O koľko menej')
    expect(hp).toContain('value="o jednu menej než miestností s novou podlahou"')
  })

  it('Podložka: plocha dlaždíc so značkou s textom a „iba pri voľbe“ v zozname', () => {
    const p = najdi('podlozka')
    expect(nb(html(def, p.dlazdica, p.krok.id))).toContain('jedno vystačí na 15 m² · plocha dlaždíc so značkou podlaha · iba keď Podlaha má značku podlozka · nesie dlaždicu · položka cenníka')
  })

  it('záložka Návrhy: Naraz s náhľadom nad šablónou, prepojenie s mapovaním a predpokladom, vety v bloku', () => {
    const p = najdi('podlaha')
    const h = nb(sEditorom(def, <NavrhyDlazdice dl={p.dlazdica} zmen={() => undefined} def={def} />))
    expect(h).toContain('Na 9 miestnostiach zo šablóny: <strong class="font-bold text-ink">Izby · 3: Obývačka, Spálňa, Detská izba</strong>')
    expect(h).toContain('Ako pokládka v Stavbe – práca · 5: Obývačka, Spálňa, Detská izba, Chodba, Komora')
    expect(h).toContain('Okrem miestností so značkou')
    expect(h).toContain('value="izby, izieb, izbach"')
    expect(h).toContain('data-tam="Laminát"')
    expect(h).toContain('Predpokladá, že v konfigurátore Stavba – práca je Plávajúca podlaha (Laminát)')
    expect(h).toContain('Navrhne sa: <strong class="font-bold text-ink">Laminát HOME Classic – Obývačka, Spálňa, Detská izba, Chodba, Komora</strong>')
    // „dlaždica“ v zhode a značka menom (k23 b-C5)
    expect(h).toContain('kým nie je pridaná dlaždica Podložka pod podlahu')
    expect(h).toContain('Značku Podložka majú karty so zaškrtnutím „Ráta sa do Podložka pod podlahu“.')
  })

  it('01 – 04: karty, rezerva na prerez, dĺžka kusu, „Riadok nesie dlaždicu“, „okrem“ ani nové odvodené polia sa neukážu', () => {
    for (const d of [definicia01(), definicia02(), definicia03(), definicia04()]) {
      for (const { dlazdica, krok } of vsetkyDlazdice(d)) {
        const h = html(d, dlazdica, krok.id)
        for (const rz of ['ako-sa-ukazu-vyskyty', 'odvodene', 'vlastna-rezerva', 'znacky-pravidiel', 'nesie-dlazdicu', 'rezerva-a-dlzka', 'okrem', 'plocha-dlazdic']) expect(h, `${d.modulKod} · ${dlazdica.nazov} · ${rz}`).not.toContain(`data-rz="${rz}"`)
        expect(h).not.toContain('Rezerva na prerez v %')
      }
    }
  })
})

describe('Uložiť do Správy zo zákazky 05 – veta dialógu', () => {
  const spolocne = { modul: 'podlaha', verziaId: '00000000-0000-4000-8000-000000000001' } as const
  const k = { definicia: def, ceny: snimka05() }

  it('m² v balení, dĺžka a rezerva líšt s jednotkou; vlastná podlaha ako nová karta s položkou', () => {
    const podlozka: VstupUlozeniaDoSpravy = { ...spolocne, druh: 'pravidlo', dlazdica: 'podlozka', sucast: 'podlozka', krat: null, delitel: '12' }
    expect(nb(vetaUlozenia(podlozka, k))).toBe('Podložka – jedno vystačí na 12 m²: uloží sa do Správy, nové zákazky to budú rátať takto.')
    const lista: VstupUlozeniaDoSpravy = { ...spolocne, druh: 'pravidlo', dlazdica: 'sokel', sucast: 'lista', krat: null, delitel: '2.5', rezerva: '8' }
    expect(nb(vetaUlozenia(lista, k))).toBe('Soklová lišta – rezerva 8 % a lišta má 2,5 m: uloží sa do Správy, nové zákazky to budú rátať takto.')
    expect(nb(vetaUlozenia({ ...lista, delitel: null }, k))).toBe('Soklová lišta – rezerva 8 %: uloží sa do Správy, nové zákazky to budú rátať takto.')
    const korok: VstupUlozeniaDoSpravy = { ...spolocne, druh: 'volba', dlazdica: 'podlaha', parameter: 'vyrobok', volba: 'x-1', nazov: 'Korok', rozmer: null, percento: null, vyska: null, predajMj: '35', nakupMj: null }
    expect(nb(vetaUlozenia(korok, k))).toBe('„Korok“ pribudne v Správe ako nová karta – nové zákazky ju ponúknu medzi kartami. Založí sa položka cenníka „Korok“ s predajom 35,00 € / m².')
    // bez zákazky ako 04
    expect(vetaUlozenia(korok)).toBe('Voľba „Korok“ pribudne v Správe – ďalšie zákazky ju ponúknu. S cenou 35,00 € za jednotku sa založí položka cenníka.')
  })
})
