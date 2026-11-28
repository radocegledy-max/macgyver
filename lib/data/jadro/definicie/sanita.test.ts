/**
 * Definícia konfigurátora 09 (docs/KONFIGURATOR-SANITA.md §2.2, §4): prejde `overDefiniciu` bez zdrojov aj so zdrojmi
 * 01 – 05 (plochy práce a prepojenia na 01, prepojenia vecí na 03), zod round-trip bez straty, tvar podľa návrhu (kroky,
 * dlaždice, súčasti, ceny podľa voľby, balenia, čísla pravidiel, štarty, frázy), odkazy na cenník (chýbajúca položka =
 * riadok bez ceny, nie výnimka), sekcie z cenníka so zálohou, nové položky a príklady naplnenia.
 */
import { describe, expect, it } from 'vitest'
import { ikonaDlazdice } from '@/components/ui/Icon'
import { d } from '@/lib/kalkulacia/desatinne'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny, Sucast } from '@/lib/kalkulacia/konfigurator/typy'
import { definiciaSchema, katalogyDefinicie, mjDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { normalizujSlovo } from '@/lib/kalkulacia/konfigurator/zakazka'
import { definicia01 } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { definicia04 } from '@/lib/testy/elektroinstalacia'
import { definicia05 } from '@/lib/testy/podlaha'
import { definicia09, idKatalogu09, odkazy09 } from '@/lib/testy/sanita'
import { NAPLNENIE_SANITA } from '../naplnenie/sanita'
import { definiciaSanita, KOD_MODULU_09, NOVE_POLOZKY_09, POLOZKY_09 as P, PRIKLADY_09, SEKCIE_09 } from './sanita'

const ZDROJE = { 'stavba-praca': definicia01(), 'stavba-material': definicia02(), zdravotechnika: definicia03(), elektroinstalacia: definicia04(), podlaha: definicia05() }
const chyby = (x: unknown, zdroje: Record<string, DefiniciaKonfiguratora> | null = ZDROJE) => {
  const v = overDefiniciu(x, zdroje ? { zdroje } : {})
  return v.ok ? [] : v.chyby.map((c) => `${c.cesta}: ${c.sprava}`)
}
const def = definicia09()
const dlazdice = (x: DefiniciaKonfiguratora) => x.kroky.flatMap((k) => k.dlazdice)
const dl = (x: DefiniciaKonfiguratora, id: string) => dlazdice(x).find((y) => y.id === id) as Dlazdica
const sucasti = (x: Dlazdica) => x.sucasti.map((s) => s.id)
const katalog = (s: Sucast) => (s.cena.druh === 'katalog' ? s.cena.katalog : s.cena.druh === 'podlaParametra' ? s.cena.volby : null)

describe('definícia 09 – overenie', () => {
  it('prejde bez zdrojov aj so zdrojmi 01 – 05 (plochy práce a prepojenie na 01, prepojenia vecí na 03), bez upozornení', () => {
    expect(chyby(def, null)).toEqual([])
    expect(chyby(def)).toEqual([])
    const v = overDefiniciu(def, { zdroje: ZDROJE })
    expect(v.ok && v.upozornenia).toBe(undefined)
  })

  it('zod round-trip: definícia prejde schémou bez zmeny (žiadne pole sa nestratí ani nepribudne) a JSON ju nezmení', () => {
    const p = definiciaSchema.parse(structuredClone(def))
    expect(p).toEqual(def)
    expect(JSON.parse(JSON.stringify(def))).toEqual(def)
    const v = overDefiniciu(def, { zdroje: ZDROJE })
    expect(v.ok && v.definicia).toEqual(def)
  })

  it('so zdrojmi stráži krížové odkazy: 01 bez dlažby, 03 bez umývadla, 01 závislá – každé je chyba (seed by ich vynechal)', () => {
    const bez01 = structuredClone(ZDROJE['stavba-praca'])
    bez01.kroky = bez01.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.filter((x) => x.id !== 'dlazba') }))
    expect(chyby(def, { ...ZDROJE, 'stavba-praca': bez01 })).toEqual([
      'kroky.0.dlazdice.0.prepojenie: Konfigurátor „stavba-praca“ nemá dlaždicu „dlazba“ – prepojenie by nič nenavrhlo.',
      'kroky.0.dlazdice.0.mnozstvo: Konfigurátor „stavba-praca“ nemá prácu „dlazba“.',
    ])
    const bez03 = structuredClone(ZDROJE.zdravotechnika)
    bez03.kroky = bez03.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.filter((x) => x.id !== 'umyvadlo') }))
    expect(chyby(def, { ...ZDROJE, zdravotechnika: bez03 })).toEqual(['kroky.2.dlazdice.0.prepojenie: Konfigurátor „zdravotechnika“ nemá dlaždicu „umyvadlo“ – prepojenie by nič nenavrhlo.'])
    // zdroj plôch sám počíta z iného konfigurátora (hĺbka 1)
    expect(chyby(def, { ...ZDROJE, 'stavba-praca': definicia02() })).toContain('kroky.0.dlazdice.0.mnozstvo: Konfigurátor „stavba-praca“ sám počíta z iného konfigurátora – plochy z neho brať nemožno.')
  })

  it('pomocník naplnenia: riadok registra má kód 09 a jeho definícia nad odkazmi testu je tá istá ako definicia09()', () => {
    expect(NAPLNENIE_SANITA.kod).toBe(KOD_MODULU_09)
    expect(NAPLNENIE_SANITA.definicia(odkazy09())).toEqual(def)
    expect(def.modulKod).toBe('baterie-sanita-obklad-dlazba-radiatory')
  })
})

describe('definícia 09 – tvar podľa návrhu (§2.2)', () => {
  it('4 kroky, 15 dlaždíc, sekcie krokov; koreň: prepis podľa položky, predaj z cenníka, rozpočet po sekciách, údaje do riadku', () => {
    expect(def.kroky.map((k) => [k.id, k.nazov, k.sekcia, k.vlastnaPraca, k.dlazdice.map((x) => x.id)])).toEqual([
      ['obklad', 'Dlažba a obklad', 'Dlažba / Obklad', false, ['dlazba', 'obklad']],
      ['doplnky', 'Škáry a lišty', 'Dlažba / Obklad', true, ['skarovacia', 'silikon', 'listaL', 'jolly']],
      ['kupelna', 'Kúpeľňa a WC', 'Umývadlá / Batérie', true, ['umyvadlo', 'sprcha', 'vana', 'wc']],
      ['radiator', 'Radiátor a doplnky', 'Radiátor / Ventilátor', true, ['radiator', 'ventilator', 'vesiak', 'policka', 'revizne']],
    ])
    expect(def).toMatchObject({ prepisPodlaPolozky: true, predajZCennika: true, rozpocetPoSekciach: true, udajeDoRiadku: true })
    expect(def.zlucitRiadky).toBeUndefined()
    expect(def.texty).toEqual({ vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti', vlastnaPraca: 'Vlastná položka', inde: 'Inde' })
    expect(dlazdice(def).map((x) => [x.id, x.ikona, x.sekcia])).toEqual([
      ['dlazba', 'dlazba', 'Dlažba / Obklad'],
      ['obklad', 'obklad', 'Dlažba / Obklad'],
      ['skarovacia', 'skarovanie', 'Dlažba / Obklad'],
      ['silikon', 'silikon', 'Dlažba / Obklad'],
      ['listaL', 'lista', 'Dlažba / Obklad'],
      ['jolly', 'jolly', 'Dlažba / Obklad'],
      ['umyvadlo', 'umyvadlo', 'Umývadlá / Batérie'],
      ['sprcha', 'sprcha', 'Sprchový kút / Batéria'],
      ['vana', 'vana', 'Vaňa / Batéria'],
      ['wc', 'wc', 'WC'],
      ['radiator', 'rebrik', 'Radiátor / Ventilátor'],
      ['ventilator', 'ventilator', 'Radiátor / Ventilátor'],
      ['vesiak', 'vesiak', 'Doplnky'],
      ['policka', 'policka', 'Doplnky'],
      ['revizne', 'revizne', 'Radiátor / Ventilátor'],
    ])
  })

  it('ikony dlaždíc a štartov sú nakreslené (K17/ik/IKONY.md – žiadna nespadne na záložný kľúč)', () => {
    const ikony = [...dlazdice(def).map((x) => x.ikona), ...def.rychleStarty.map((s) => s.ikona)]
    expect(ikony.filter((i) => ikonaDlazdice(i) !== i)).toEqual([])
    expect(ikony).toContain('skarovanie')
    expect(ikony).toContain('revizne')
  })

  it('dlažba a obklad: karty nad plochami 01 s balením (1,08 · 1,44 · 1), rezerva 10 % predvolená, vlastný výrobok s balením, prepojenie na tú istú prácu', () => {
    const dlazba = dl(def, 'dlazba')
    const obklad = dl(def, 'obklad')
    expect([dlazba.mnozstvo, obklad.mnozstvo]).toEqual([
      { druh: 'plochyPrace', modul: 'stavba-praca', dlazdica: 'dlazba', ak: null },
      { druh: 'plochyPrace', modul: 'stavba-praca', dlazdica: 'obklad', ak: null },
    ])
    const karty = (x: Dlazdica) => (x.parametre[0] as ParameterCeny).volby.map((v) => [v.id, v.nazov, v.katalog, v.balenie])
    expect(karty(dlazba)).toEqual([['dlazba60', 'Dlažba 60 × 60', idKatalogu09(P.dlazba), '1.08']])
    expect(karty(obklad)).toEqual([
      ['obklad120', 'Obklad 60 × 120', idKatalogu09(P.obklad120), '1.44'],
      ['mozaika', 'Mozaika 30 × 30', idKatalogu09(P.mozaika), '1'],
    ])
    for (const x of [dlazba, obklad]) {
      expect(x).toMatchObject({ mj: 'm²', znacky: ['obklad'], nazovRiadku: [{ material: true }, { miestnosti: true }], kartyVolieb: { parameter: 'vyrobok' }, cena: { druh: 'ziadna' } })
      expect((x.parametre[0] as ParameterCeny).vlastna).toMatchObject({ druh: 'material' })
      expect(x.parametre[1]).toMatchObject({ typ: 'rezerva', predvolena: 'r10', vlastna: { text: 'vlastná' } })
      expect(x.parametre[1]!.typ === 'rezerva' && x.parametre[1]!.volby.map((v) => v.percento)).toEqual(['5', '10', '15'])
      expect(x.opakovanie).not.toBeNull()
    }
    expect([dlazba.prepojenie, obklad.prepojenie].map((p) => [p?.modul, p?.dlazdica, p?.podla, p?.parameter, p?.volby, p?.inak])).toEqual([
      ['stavba-praca', 'dlazba', 'format', 'vyrobok', {}, 'dlazba60'],
      ['stavba-praca', 'obklad', 'format', 'vyrobok', { moz: 'mozaika' }, 'obklad120'],
    ])
  })

  it('škáry a lišty: škárovacia 1 balenie na 15 m² dlaždíc so značkou obklad (upraviteľné), silikón z miestností dlažby aj obkladu, lišta z dverí dlažby, jolly 2 ks', () => {
    expect(dl(def, 'skarovacia').sucasti[0]).toMatchObject({
      hlavna: true,
      upravitelna: true,
      cena: { druh: 'katalog', katalog: idKatalogu09(P.skarovacia) },
      mnozstvo: { druh: 'kusyDlazdic', znacka: 'obklad', delitel: '15', textDelitela: 'jedno balenie vystačí na' },
    })
    expect(dl(def, 'skarovacia')).toMatchObject({ mnozstvo: { druh: 'vypinac' }, bezHlavnehoRiadku: true })
    expect(dl(def, 'silikon').mnozstvo).toMatchObject({ druh: 'odvodene', velicina: 'pocetMiestnosti', zDlazdice: 'dlazba', aj: ['obklad'] })
    expect(dl(def, 'listaL').mnozstvo).toMatchObject({ druh: 'odvodene', velicina: 'dvere', zDlazdice: 'dlazba' })
    expect(dl(def, 'jolly')).toMatchObject({ mnozstvo: { druh: 'kusy', predvolene: '2' }, cena: { druh: 'katalog', katalog: idKatalogu09(P.jolly) } })
    expect(def.kroky[1]!.odporucania).toEqual([
      expect.objectContaining({ dlazdica: 'skarovacia', tlacidlo: 'Pridať všetky tri', aj: [expect.objectContaining({ dlazdica: 'silikon' }), expect.objectContaining({ dlazdica: 'listaL' })] }),
    ])
  })

  it('veci: sady súčastí, hlavná súčasť s cenou podľa typu (voľby bez položky), batéria / odtok / WC kombi podmienkou, prahová lišta vypnutá', () => {
    const veci = ['umyvadlo', 'sprcha', 'vana', 'wc', 'radiator', 'ventilator', 'vesiak', 'policka', 'revizne'].map((id) => dl(def, id))
    for (const x of veci) {
      expect(x).toMatchObject({ mj: 'ks', bezHlavnehoRiadku: true, cena: { druh: 'ziadna' }, mnozstvo: { druh: 'kusyVMiestnostiach' } })
      expect(x.sucasti.filter((s) => s.hlavna)).toHaveLength(1)
      expect(x.sucasti[0]!.hlavna).toBe(true)
      for (const s of x.sucasti) expect([s.sekcia, s.nazovRiadku, s.mnozstvo]).toEqual([null, [{ material: true }, { miestnosti: true }], { druh: 'hlavne' }])
    }
    expect(veci.map((x) => [x.id, x.mnozstvo.druh === 'kusyVMiestnostiach' && x.mnozstvo.predvolene, x.opakovanie?.pridatText ?? null])).toEqual([
      ['umyvadlo', [{ znacka: 'kupelna' }, { znacka: 'wc' }], 'ďalšie umývadlo s iným nastavením'],
      ['sprcha', [{ znacka: 'kupelna' }], 'ďalší sprchový kút s iným nastavením'],
      ['vana', [{ znacka: 'kupelna' }], null],
      ['wc', [{ znacka: 'wc' }, { znacka: 'kupelna' }], 'ďalšie WC s iným nastavením'],
      ['radiator', [{ znacka: 'kupelna' }], null],
      ['ventilator', [{ znacka: 'kupelna' }], null],
      ['vesiak', [{ znacka: 'kupelna' }], null],
      ['policka', [{ znacka: 'kupelna' }], null],
      ['revizne', [{ znacka: 'kupelna' }], null],
    ])
    expect(veci.map((x) => [x.id, sucasti(x)])).toEqual([
      ['umyvadlo', ['umyvadlo', 'pileta', 'sifon', 'batStoj', 'batPodom', 'modul', 'kotva']],
      ['sprcha', ['zastena', 'prah', 'zlab', 'rost', 'vanicka', 'set', 'hlavica', 'batNast']],
      ['vana', ['vana', 'podstavec', 'sifon', 'paska', 'bateria']],
      ['wc', ['misa', 'modul', 'kotva', 'izolacia', 'tlacidlo', 'sedatko']],
      ['radiator', ['radiator', 'tyc', 'zaslepka']],
      ['ventilator', ['ventilator']],
      ['vesiak', ['vesiak']],
      ['policka', ['policka']],
      ['revizne', ['revizne']],
    ])
    // cena hlavnej súčasti podľa typu; voľby typu bez položky cenníka (cenu nesie mapa)
    expect(Object.fromEntries(veci.map((x) => [x.id, katalog(x.sucasti[0]!)]))).toEqual({
      umyvadlo: { doska: idKatalogu09(P.umyvadloDoska), zavesne: idKatalogu09(P.umyvadloZavesne), nabytkove: idKatalogu09(P.umyvadloNabytkove) },
      sprcha: { posuvne: idKatalogu09(P.dvere), walkin: idKatalogu09(P.walkin) },
      vana: { akryl: idKatalogu09(P.vana) },
      wc: { zavesne: idKatalogu09(P.zavesneWc), kombi: idKatalogu09(P.kombi) },
      radiator: { rebrik: idKatalogu09(P.radiator) },
      ventilator: idKatalogu09(P.ventilator),
      vesiak: idKatalogu09(P.vesiaky),
      policka: idKatalogu09(P.policka),
      revizne: idKatalogu09(P.revizne),
    })
    for (const x of veci) for (const p of x.parametre) if (p.typ === 'cena') expect(p.volby.every((v) => v.katalog === null)).toBe(true)
    // obnovené kotviace súpravy (nie zlúčená „Súprava kotviaca“) a podmienky súčastí
    const umyvadlo = dl(def, 'umyvadlo')
    expect(umyvadlo.sucasti.map((s) => [s.id, katalog(s) === idKatalogu09(P.kotvaUmyvadla) || undefined, s.podmienka ?? null]).filter((x) => x[2] !== null)).toEqual([
      ['batStoj', undefined, { parameter: 'bat', je: ['stoj'] }],
      ['batPodom', undefined, { parameter: 'bat', je: ['podom'] }],
      ['modul', undefined, { parameter: 'bat', je: ['podom'] }],
      ['kotva', true, { parameter: 'bat', je: ['podom'] }],
    ])
    expect(dl(def, 'wc').sucasti.find((s) => s.id === 'kotva')!.cena).toEqual({ druh: 'katalog', katalog: idKatalogu09(P.kotvaWc) })
    expect(dl(def, 'wc').sucasti.slice(1).every((s) => JSON.stringify(s.podmienka) === JSON.stringify({ nie: { parameter: 'typ', je: ['kombi'] } }))).toBe(true)
    expect(dl(def, 'sprcha').sucasti.find((s) => s.id === 'prah')).toMatchObject({ zapnuta: false, podmienka: { parameter: 'odtok', je: ['zlab'] } })
    expect(dl(def, 'radiator').sucasti.find((s) => s.id === 'tyc')!.podmienka).toEqual({ parameter: 'tyc', zapnuty: true })
    expect(umyvadlo.poznamky).toEqual([{ ak: { parameter: 'bat', je: ['podom'] }, text: 'K podomietkovej batérii patrí modul do steny a kotviaca súprava.' }])
  })

  it('prepojenia vecí: umývadlo podľa batérie (rovnaké id ako 03), ostatné bez voľby, WC závesné a radiátor s tyčou pevne, vešiak a polička z 01', () => {
    const pr = (id: string) => {
      const p = dl(def, id).prepojenie!
      return [p.modul, p.dlazdica, p.podla ?? null, p.parameter ?? null, p.volby, p.inak, p.parametre ?? null]
    }
    expect(['umyvadlo', 'sprcha', 'vana', 'wc', 'radiator', 'vesiak', 'policka'].map(pr)).toEqual([
      ['zdravotechnika', 'umyvadlo', 'bat', 'bat', { stoj: 'stoj', podom: 'podom', bez: 'bez' }, 'stoj', null],
      ['zdravotechnika', 'sprcha', null, null, {}, null, null],
      ['zdravotechnika', 'vana', null, null, {}, null, null],
      ['zdravotechnika', 'wc', null, null, {}, null, { typ: 'zavesne' }],
      ['zdravotechnika', 'rebrik', null, null, {}, null, { tyc: true }],
      ['stavba-praca', 'vesiak', null, null, {}, null, null],
      ['stavba-praca', 'policka', null, null, {}, null, null],
    ])
    expect(dl(def, 'ventilator').prepojenie).toBeUndefined()
    expect(dl(def, 'revizne').prepojenie).toBeUndefined()
  })

  it('rýchle štarty: sprcha / vaňa (dlažba a obklad podľa prepojenia, škáry a lišty iba s plochou, predmety), ako zdravotechnika (stíšená veta), frázy normalizované', () => {
    expect(def.rychleStarty.map((s) => [s.id, s.nazov, s.ikona, s.vyskyty.map((v) => `${v.dlazdica}${v.podlaPrepojenia ? '*' : ''}${v.ak ? '?' : ''}`), s.bezMiesta ?? null])).toEqual([
      ['sprcha', 'Kúpeľňa so sprchou', 'sprcha', ['dlazba*', 'obklad*', 'skarovacia?', 'silikon?', 'listaL?', 'umyvadlo', 'sprcha', 'wc', 'radiator', 'ventilator'], null],
      ['vana', 'Kúpeľňa s vaňou', 'vana', ['dlazba*', 'obklad*', 'skarovacia?', 'silikon?', 'listaL?', 'umyvadlo', 'vana', 'wc', 'radiator', 'ventilator'], null],
      ['zdravotechnika', 'Ako zdravotechnika', 'prepoj', ['umyvadlo*', 'sprcha*', 'vana*', 'wc*', 'radiator*'], 'V Zdravotechnike zatiaľ nie je nič, k čomu by patril predmet.'],
    ])
    const frazy = [
      ...def.rychleStarty.flatMap((s) => s.frazy ?? []),
      ...def.kroky.flatMap((k) => k.odporucania.flatMap((o) => o.frazy ?? [])),
      ...dlazdice(def).flatMap((x) => x.prepojenie?.frazy ?? []),
    ]
    expect(frazy).toEqual([
      'kupelna so sprchou',
      'kupelnu so sprchou',
      'kupelna s vanou',
      'kupelnu s vanou',
      'ako zdravotechnika',
      'podla zdravotechniky',
      'skary a listy',
      'skarovaciu hmotu a listy',
      'dlazba podla stavby',
      'dlazba a obklad podla stavby',
      'obklad podla stavby',
      'predmety podla zdravotechniky',
    ])
    for (const f of frazy) expect(normalizujSlovo(f)).toBe(f)
    expect(new Set(frazy).size).toBe(frazy.length)
  })
})

describe('definícia 09 – cenník a naplnenie (§4)', () => {
  it('odkazy iba na položky 09: 44 položiek (33 firmy bez zlúčených „Obklad“ a „Súprava kotviaca“ + 11 nových), MJ dlaždíc ks a m²', () => {
    const ids = katalogyDefinicie(def)
    const nazvy = Object.values(P)
    expect(ids).toEqual([...new Set(nazvy.map(idKatalogu09))].sort())
    expect(ids).not.toContain(idKatalogu09('Obklad'))
    expect(ids).not.toContain(idKatalogu09('Súprava kotviaca'))
    expect(ids).toHaveLength(44)
    expect(mjDefinicie(def)).toEqual(['ks', 'm²'])
  })

  it('chýbajúca položka v cenníku = voľba / riadok bez ceny (nie výnimka); definícia prejde overením', () => {
    const bez = definiciaSanita(odkazy09([P.dlazba, P.umyvadloZavesne, P.zlab, P.ventilator]))
    expect(chyby(bez)).toEqual([])
    expect((dl(bez, 'dlazba').parametre[0] as ParameterCeny).volby[0]!.katalog).toBeNull()
    expect(katalog(dl(bez, 'umyvadlo').sucasti[0]!)).toEqual({ doska: idKatalogu09(P.umyvadloDoska), nabytkove: idKatalogu09(P.umyvadloNabytkove) })
    expect(dl(bez, 'sprcha').sucasti.find((s) => s.id === 'zlab')!.cena).toEqual({ druh: 'ziadna' })
    expect(dl(bez, 'ventilator').sucasti[0]!.cena).toEqual({ druh: 'ziadna' })
  })

  it('sekcie: z cenníka (Admin položku presunul → dlaždica ide za ňou), bez sekcie záloha SEKCIE_09', () => {
    const k = odkazy09()
    const ina = definiciaSanita({ ...k, sekcia: (n) => (n === P.zavesneWc ? 'Záchody' : null) })
    expect(dl(ina, 'wc').sekcia).toBe('Záchody')
    expect(dlazdice(ina).filter((x) => x.id !== 'wc').map((x) => x.sekcia)).toEqual(dlazdice(def).filter((x) => x.id !== 'wc').map((x) => x.sekcia))
    expect(Object.values(SEKCIE_09)).toEqual(['Dlažba / Obklad', 'Umývadlá / Batérie', 'Sprchový kút / Batéria', 'Vaňa / Batéria', 'WC', 'Radiátor / Ventilátor', 'Doplnky'])
    expect(chyby(ina)).toEqual([])
  })

  it('nové položky: 4 obnovené s cenou firmy z Excelu (riadky 8, 9, 23, 52) a údajmi, 7 príkladov s predajom = nákup × 1,2; príklady jolly a revízne dvierka', () => {
    expect(NOVE_POLOZKY_09.map((p) => [p.nazov, p.mj, p.sekcia, p.cena.druh, p.cena.nakup, p.cena.predaj])).toEqual([
      ['Obklad 60 × 120 cm', 'm2', 'Dlažba / Obklad', 'firmy', '39.368', '45.5'],
      ['Mozaika 30 × 30 (5 × 15) cm', 'm2', 'Dlažba / Obklad', 'firmy', '116.95', '135'],
      ['Súprava kotviaca k umývadlu', 'set', 'Umývadlá / Batérie', 'firmy', '10.34', '13.792'],
      ['Súprava kotviaca k WC', 'set', 'WC', 'firmy', '25.75', '32.6'],
      ['Umývadlo závesné', 'ks', 'Umývadlá / Batérie', 'priklad', '75', '90'],
      ['Umývadlo nábytkové', 'ks', 'Umývadlá / Batérie', 'priklad', '90', '108'],
      ['Batéria umývadlová stojanková', 'ks', 'Umývadlá / Batérie', 'priklad', '65', '78'],
      ['Sprchová stena walk-in', 'ks', 'Sprchový kút / Batéria', 'priklad', '290', '348'],
      ['Sprchová vanička so sifónom', 'ks', 'Sprchový kút / Batéria', 'priklad', '130', '156'],
      ['Sprchová batéria nástenná so sprchovou súpravou', 'ks', 'Sprchový kút / Batéria', 'priklad', '95', '114'],
      ['WC kombi so sedátkom', 'ks', 'WC', 'priklad', '150', '180'],
    ])
    expect(NOVE_POLOZKY_09.filter((p) => p.cena.druh === 'firmy').map((p) => (p.cena.druh === 'firmy' ? p.cena.zdrojPopis : '').replace(/^.*riadok /, ''))).toEqual(['8', '9', '23', '52'])
    for (const p of [...NOVE_POLOZKY_09.filter((x) => x.cena.druh === 'priklad').map((x) => x.cena), ...Object.values(PRIKLADY_09)]) expect(d(p.nakup).times(1.2).eq(d(p.predaj))).toBe(true)
    expect(PRIKLADY_09).toEqual({ 'Ukončovacie profily jolly': { nakup: '9', predaj: '10.8' }, 'Revízne dvierka': { nakup: '30', predaj: '36' } })
    expect(NOVE_POLOZKY_09.find((p) => p.nazov === P.kotvaWc)?.udaje).toEqual({ vyrobca: 'WERIT', popis: 'do jadra', kodProduktu: '1733009010000' })
  })
})
