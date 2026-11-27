/**
 * Generátor nad definíciou 05 Podlaha (docs/KONFIGURATOR-PODLAHA.md §3.5, §3.6 body 2 – 5): zlatá sada na cent nad
 * `MIESTNOSTI_VZORU_01` (Obývačka 5,2 × 4,2, Chodba s 5 dverami) – rýchle štarty (izby, celý byt okrem kúpeľne a WC,
 * ako pokládka v 01), kombinácia dvoch podláh s doplnkami a jej stavy (balenie 12, lišta 2,5 m, lišty bez Chodby,
 * prechodové 5), rezervy (10 %, vlastná 8 %, 0 %), drevená Obývačka, odhady odporúčania a krokov. Ceny = snímka
 * cenníka firmy (4 položky s vlastnou prirážkou – riadky `own`, 2 „príklady“ pri 20 % – `inherit`).
 */
import { describe, expect, it } from 'vitest'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definicia05, doplnok05, idKatalogu05, ine01, konfig05, miestnosti05, podlaha05, prazdnyKonfig05, PRIRAZKA_05, sDoplnkami05, vstup05 } from '@/lib/testy/podlaha'
import { POLOZKY_05 } from '@/lib/data/jadro/definicie/podlaha'
import { normalizujKonfig } from '@/lib/operacie/konfig'
import type { Miestnost } from '../typy'
import { generujModul, maMiestnost, platiStav } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { KonfigModulu, StavDlazdice, Vyskyt } from './typy'
import { pridajZoStartu, startZOdporucania } from './volby'

const def = definicia05()
const IZBY = ['m1', 'm3', 'm4']
const odhad = (k: KonfigModulu, m: Miestnost[] = miestnosti05()) => odhadVolieb({ ...vstup05(k, m, def), prirazka: PRIRAZKA_05, sadzbaDph: '0.23' })
const start = (id: string, k: KonfigModulu = prazdnyKonfig05(), m: Miestnost[] = miestnosti05(), ine = ine01()) =>
  pridajZoStartu(def, def.rychleStarty.find((s) => s.id === id)!, k, m, V, idVyskytov('s'), undefined, ine)
/** Laminát v izbách + vinyl v Kuchyni a Chodbe a tri doplnky (kombinácia ukážky). */
const kombinacia = (x: { podlozka?: Partial<Vyskyt>; sokel?: Partial<Vyskyt>; prechod?: Partial<Vyskyt> } = {}) =>
  konfig05({
    podlaha: [podlaha05('p1', 'laminat', IZBY), podlaha05('p2', 'vinyl', ['m2', 'm7'])],
    podlozka: [doplnok05('d1', x.podlozka)],
    sokel: [doplnok05('d2', x.sokel)],
    prechod: [doplnok05('d3', x.prechod)],
  })

describe('zlatá sada 05 – rýchle štarty nad miestnosťami vzoru (§3.5)', () => {
  it('A Laminát do izieb: 48,55 m² · 4 bal · 20 ks · 2 ks = 1 474,05 € / 4 (presne 1 474,0452); kroky 1 053,92 · 420,12', () => {
    const p = start('izby')
    expect(p.preskocene).toEqual([])
    const o = odhad(p.konfig)
    expect(o.generovanie.chyby).toEqual([])
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([4, 0, '1474.05'])
    expect(o.predaj.presne).toMatch(/^1474\.0452/)
    expect(o.generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.mj, r.rezim, r.sekcia])).toEqual([
      ['Podlaha laminátová HOME Classic, klik sys. – Obývačka, Spálňa, Detská izba', '48.55', 'm²', 'own', 'Materiál'],
      ['Podložka Silenzio Duo', '4', 'bal', 'own', 'Materiál'],
      ['Soklová lišta', '20', 'ks', 'own', 'Materiál'],
      ['Lišta prechodová', '2', 'ks', 'own', 'Materiál'],
    ])
    expect(Object.fromEntries(Object.entries(o.kroky).map(([k, s]) => [k, s.zaokruhlene]))).toEqual({ podlaha: '1053.92', doplnky: '420.12' })
    // s DPH 23 % 1 813,08 €
    expect(o.modul.dph.sDph).toBe('1813.08')
  })

  it('B celý byt okrem kúpeľne a WC: 65,90 · 5 · 28 · 4 = 2 025,69 €; C ako pokládka v 01: 55,90 · 4 · 23 · 3 = 1 688,32 €', () => {
    const b = odhad(start('byt').konfig)
    expect([b.pocetRiadkov, b.predaj.zaokruhlene]).toEqual([4, '2025.69'])
    expect(b.generovanie.riadky.map((r) => r.mnozstvo)).toEqual(['65.9', '5', '28', '4'])
    const c = start('pokladka')
    expect(c.preskocene).toEqual([])
    const oc = odhad(c.konfig)
    expect([oc.pocetRiadkov, oc.predaj.zaokruhlene]).toEqual([4, '1688.32'])
    expect(oc.generovanie.riadky.map((r) => r.mnozstvo)).toEqual(['55.9', '4', '23', '3'])
    expect(c.konfig.dlazdice.podlaha?.vyskyty.map((v) => [v.parametre.vyrobok, v.miestnosti])).toEqual([['laminat', ['m1', 'm3', 'm4', 'm7']]])
  })

  it('odhady na tlačidlách: štarty 1 474 / 2 026 / 1 688 €, „Pridať všetky tri“ pri izbách 420,12 €, pri kombinácii 545,69 €', () => {
    expect(['izby', 'byt', 'pokladka'].map((s) => odhad(start(s).konfig).predaj.zaokruhlene)).toEqual(['1474.05', '2025.69', '1688.32'])
    const o = def.kroky[1]!.odporucania[0]!
    const doplnky = (k: KonfigModulu) => {
      const x = odhad(pridajZoStartu(def, startZOdporucania(o), k, miestnosti05(), V, idVyskytov('o')).konfig)
      return ['podlozka', 'sokel', 'prechod'].reduce((s, id) => s + Number(x.dlazdice[id]?.presne ?? '0'), 0).toFixed(2)
    }
    expect(doplnky(konfig05({ podlaha: [podlaha05('p1', 'laminat', IZBY)] }))).toBe('420.12')
    expect(doplnky(konfig05({ podlaha: [podlaha05('p1', 'laminat', IZBY), podlaha05('p2', 'vinyl', ['m2', 'm7'])] }))).toBe('545.69')
  })
})

describe('zlatá sada 05 – stavy ukážky (§3.5)', () => {
  it('laminát Obývačka (iba podlaha) 22,93 m² = 497,76 € / 1; izby s rezervou 10 % + tri doplnky 50,86 · 4 · 20 · 2 = 1 524,19 €', () => {
    const obyvacka = odhad(konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1'])] }))
    expect([obyvacka.pocetRiadkov, obyvacka.predaj.zaokruhlene, obyvacka.generovanie.riadky[0]?.mnozstvo]).toEqual([1, '497.76', '22.93'])
    const r10 = odhad(sDoplnkami05([podlaha05('p1', 'laminat', IZBY, { parametre: { vyrobok: 'laminat', rezerva: 'r10' } })]))
    expect([r10.predaj.zaokruhlene, r10.generovanie.riadky.map((r) => r.mnozstvo)]).toEqual(['1524.19', ['50.86', '4', '20', '2']])
  })

  it('vinyl Kuchyňa + Chodba + tri doplnky: 17,35 · (0) · 9 · 1 = 602,78 € / 3 – podložka sa nepridá ani po „Pridať všetky tri“', () => {
    const o = odhad(sDoplnkami05([podlaha05('p1', 'vinyl', ['m2', 'm7'])]))
    expect([o.pocetRiadkov, o.predaj.zaokruhlene]).toEqual([3, '602.78'])
    expect(o.generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.rezim])).toEqual([
      ['Podlaha vinylová SPC, klik sys. – Kuchyňa, Chodba', '17.35', 'inherit'],
      ['Soklová lišta', '9', 'own'],
      ['Lišta prechodová', '1', 'own'],
    ])
  })

  it('kombinácia laminát izby + vinyl Kuchyňa, Chodba + tri doplnky: 48,55 · 17,35 · 4 · 28 · 4 = 2 099,29 € / 5', () => {
    const o = odhad(kombinacia())
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([5, 0, '2099.29'])
    expect(o.generovanie.riadky.map((r) => r.mnozstvo)).toEqual(['48.55', '17.35', '4', '28', '4'])
  })

  it('kombinácia: „jedno vystačí na“ 12 → 5 bal (2 148,74 €), lišta 2,5 m → 27 ks (2 091,23 € – presne pol cent), lišty bez Chodby 25 ks (2 075,10 €), prechodové 5 (2 129,81 €)', () => {
    const balenie = odhad(kombinacia({ podlozka: { sucasti: { podlozka: { delitel: '12' } } } }))
    expect([balenie.generovanie.riadky[2]?.mnozstvo, balenie.predaj.zaokruhlene]).toEqual(['5', '2148.74'])
    const lista = odhad(kombinacia({ sokel: { sucasti: { lista: { delitel: '2.5' } } } }))
    expect([lista.generovanie.riadky[3]?.mnozstvo, lista.predaj.zaokruhlene]).toEqual(['27', '2091.23'])
    // presne 2 091,2250 (ceny na 4 miesta); engine s prirážkou na 10 miest dá o 3,3e-9 viac (§1 riziko 2)
    expect(lista.predaj.presne).toMatch(/^2091\.225000/)
    const bezChodby = odhad(kombinacia({ sokel: { vynechane: ['m7'] } }))
    expect([bezChodby.generovanie.riadky[3]?.mnozstvo, bezChodby.predaj.zaokruhlene]).toEqual(['25', '2075.10'])
    expect(bezChodby.generovanie.vyskyty.d2?.sucasti[0]?.zHlavneho).toEqual({ zaklad: '55.2', sRezervou: '57.96', rezerva: { hodnota: '5', povodne: '5', upravene: false }, delitel: { hodnota: '2.4', povodne: '2.4', upravene: false } })
    const prechod = odhad(kombinacia({ prechod: { vlastne: '5' } }))
    expect([prechod.generovanie.riadky[4]?.mnozstvo, prechod.predaj.zaokruhlene]).toEqual(['5', '2129.81'])
    expect(prechod.generovanie.vyskyty.d3).toMatchObject({ mnozstvo: '5', vlastne: true, navrh: '4' })
  })

  it('drevená Obývačka + podložka + sokel (prechod návrh 0): 22,93 · 2 · 8 = 1 291,56 € / 3; laminát izby s vlastnou rezervou 8 % 49,94 m² = 1 084,10 € / 1', () => {
    const o = odhad(sDoplnkami05([podlaha05('p1', 'drevena', ['m1'])]))
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.generovanie.riadky.map((r) => r.mnozstvo)]).toEqual([3, '1291.56', ['22.93', '2', '8']])
    expect(o.generovanie.vyskyty.d3).toMatchObject({ mnozstvo: '0', navrh: '0', riadky: [] })
    const osem = odhad(konfig05({ podlaha: [podlaha05('p1', 'laminat', IZBY, { parametre: { vyrobok: 'laminat', rezerva: '8' } })] }))
    expect([osem.pocetRiadkov, osem.predaj.zaokruhlene, osem.generovanie.riadky[0]?.mnozstvo]).toEqual([1, '1084.10', '49.94'])
    expect(osem.generovanie.vyskyty.p1?.rezerva).toEqual({ percento: '8', zaklad: '46.24' })
  })
})

describe('rezerva výskytu, vypnutý hlavný riadok, podložka s podmienkou (§3.6 body 3 – 4)', () => {
  it('rezerva: 46,24 × 1,05 = 48,552 → 48,55, rozpis po miestnostiach bez rezervy; 0 % = 46,24; vlastné množstvo bez rezervy', () => {
    const g = generujModul(vstup05(konfig05({ podlaha: [podlaha05('p1', 'laminat', IZBY)] })))
    expect(g.vyskyty.p1).toMatchObject({ mnozstvo: '48.55', rezerva: { percento: '5', zaklad: '46.24' } })
    expect(g.vyskyty.p1?.miestnosti.map((m) => m.hodnota)).toEqual(['21.84', '13.6', '10.8'])
    const nula = generujModul(vstup05(konfig05({ podlaha: [podlaha05('p1', 'laminat', IZBY, { parametre: { vyrobok: 'laminat', rezerva: '0' } })] })))
    expect(nula.vyskyty.p1).toMatchObject({ mnozstvo: '46.24', rezerva: { percento: '0', zaklad: '46.24' } })
    const vlastne = generujModul(vstup05(konfig05({ podlaha: [podlaha05('p1', 'laminat', [], { vlastne: '30' })] })))
    expect(vlastne.vyskyty.p1).toMatchObject({ mnozstvo: '30', vlastne: true })
    expect(vlastne.vyskyty.p1?.rezerva).toBeUndefined()
    // vlastné percento nad 100 alebo nečíslo = neznáma voľba – riadok sa nevyrobí
    const zle = generujModul(vstup05(konfig05({ podlaha: [podlaha05('p1', 'laminat', IZBY, { parametre: { vyrobok: 'laminat', rezerva: '101' } })] })))
    expect(zle.chyby.map((c) => c.kod)).toEqual(['neznamaVolba'])
  })

  it('vypnutý hlavný riadok: riadok podlahy zmizne, podložka (m² s rezervou) a lišty ostávajú – + 1 053,92 €', () => {
    const k = sDoplnkami05([podlaha05('p1', 'laminat', IZBY, { hlavnyVypnuty: true })])
    const o = odhad(k)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene]).toEqual([3, '420.12'])
    expect(o.generovanie.vyskyty.p1).toMatchObject({ mnozstvo: '48.55', hlavnyVypnuty: true, riadky: [] })
    // dlaždica bez hlavného riadku `hlavnyVypnuty` nemá
    const g = generujModul(vstup05(sDoplnkami05([podlaha05('p1', 'laminat', IZBY)], {})))
    expect(g.vyskyty.d1?.hlavnyVypnuty).toBeUndefined()
    const bez = generujModul(vstup05(konfig05({ podlaha: [podlaha05('p1', 'laminat', IZBY)], podlozka: [doplnok05('d1', { hlavnyVypnuty: true })] })))
    expect(bez.vyskyty.d1?.hlavnyVypnuty).toBeUndefined()
    expect(bez.riadky).toHaveLength(2)
  })

  it('podložka: vinyl sa neráta (rozpis s `rata: false`), vlastná podlaha so značkou áno; desatinný deliteľ 48,55 ÷ 12 → 5', () => {
    const korok = { id: 'x-korok', nazov: 'Korok', kratko: null, nazovVRiadku: null, neutralna: false, znacky: ['podlozka'], katalog: null, rozmer: null }
    const k = konfig05(
      { podlaha: [podlaha05('p1', 'laminat', ['m1']), podlaha05('p2', 'vinyl', ['m2']), podlaha05('p3', 'x-korok', ['m4'])], podlozka: [doplnok05('d1', { sucasti: { podlozka: { delitel: '12' } } })] },
      { vlastneVolby: { 'podlaha.vyrobok': [korok] }, prepisyCien: { 'podlaha.vyrobok.x-korok': { predajMj: '35', nakupMj: '29.1667' } } },
    )
    const g = generujModul(vstup05(k))
    const s = g.vyskyty.d1?.sucasti[0]
    expect(s?.zDlazdic).toEqual({
      pocet: '34.27',
      tvary: ['m²', 'm²', 'm²'],
      dlazdice: [{ id: 'podlaha', nazov: 'Podlaha', pocet: '34.27' }],
      delitel: { hodnota: '12', povodne: '15', upravene: true },
      vyskyty: [
        { vyskyt: 'p1', dlazdica: 'podlaha', pocet: '22.93', rata: true },
        { vyskyt: 'p2', dlazdica: 'podlaha', pocet: '10', rata: false },
        { vyskyt: 'p3', dlazdica: 'podlaha', pocet: '11.34', rata: true },
      ],
    })
    expect(s?.mnozstvo).toBe('3')
    // vlastná podlaha: názov z voľby, cena z prepisu pod kľúčom voľby
    expect(g.riadky.map((r) => [r.predmet, r.rezim, r.pevnaCena])).toEqual([
      ['Podlaha laminátová HOME Classic, klik sys. – Obývačka', 'own', null],
      ['Podlaha vinylová SPC, klik sys. – Kuchyňa', 'inherit', null],
      ['Korok – Detská izba', 'fixed', '35'],
      ['Podložka Silenzio Duo', 'own', null],
    ])
    // bez podlahy, ktorá podložku potrebuje: N = 0, riadok nevznikne
    const vinyl = generujModul(vstup05(konfig05({ podlaha: [podlaha05('p2', 'vinyl', ['m2'])], podlozka: [doplnok05('d1')] })))
    expect(vinyl.vyskyty.d1?.sucasti[0]).toMatchObject({ mnozstvo: '0', zDlazdic: { pocet: '0' } })
    expect(vinyl.riadky).toHaveLength(1)
  })

  it('vlastná podlaha bez ceny: názov z voľby, riadok bez ceny; bez cenového parametra s voľbou názov dlaždice', () => {
    const korok = { id: 'x-korok', nazov: 'Korok', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }
    const g = generujModul(vstup05(konfig05({ podlaha: [podlaha05('p3', 'x-korok', ['m4'])] }, { vlastneVolby: { 'podlaha.vyrobok': [korok] } })))
    expect(g.riadky.map((r) => [r.predmet, r.nakupMj, r.katalogPolozkaId])).toEqual([['Korok – Detská izba', null, null]])
    const bezVolieb = definicia05()
    const dl = bezVolieb.kroky[0]!.dlazdice[0]!
    dl.parametre = dl.parametre.filter((p) => p.typ !== 'cena')
    delete dl.kartyVolieb
    const g2 = generujModul(vstup05(konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1'])] }), miestnosti05(), bezVolieb))
    expect(g2.riadky[0]?.predmet).toBe('Podlaha – Obývačka')
  })

  it('údaje položky do riadku (`udajeDoRiadku`): výrobca, dekor, rozmer, kód zo snímky; bez voľby alebo bez údajov nič', () => {
    const g = generujModul(vstup05(start('izby').konfig))
    expect(g.riadky.map((r) => r.udaje)).toEqual([
      { popis: 'Dub Lausanne svetlý', rozmer: '1292x193x10', vyrobca: 'EGGER', kodProduktu: 'EHL085' },
      { vyrobca: 'EGGER', kodProduktu: '5341500B' },
      { popis: 'Dub white', rozmer: '60x17x2400', vyrobca: 'EGGER', kodProduktu: '6210501' },
      { vyrobca: 'EGGER', kodProduktu: 'EF3P00329' },
    ])
    const bezUdajov = { ...prazdnyKonfig05(), ceny: Object.fromEntries(Object.entries(prazdnyKonfig05().ceny).map(([id, s]) => [id, { ...s, udaje: {} }])) }
    const g2 = generujModul(vstup05({ ...bezUdajov, dlazdice: { podlaha: { zapnuta: true, vyskyty: [podlaha05('p1', 'laminat', ['m1'])] } } }))
    expect(g2.riadky[0]?.udaje).toBeUndefined()
    const vypnute = generujModul(vstup05(start('izby').konfig, miestnosti05(), definicia05({ udajeDoRiadku: false })))
    expect(vypnute.riadky.every((r) => r.udaje === undefined)).toBe(true)
  })
})

describe('odvodené množstvo: soklové a prechodové lišty (§3.6 bod 5)', () => {
  it('zjednotenie miestností podláh, vynechanie (čipy „Kde“), zaniknutý kód, presun medzi podlahami nemení lišty', () => {
    const g = generujModul(vstup05(kombinacia({ sokel: { vynechane: ['m7', 'm99'] } })))
    expect(g.vyskyty.d2?.miestnosti.map((m) => [m.nazov, m.hodnota])).toEqual([
      ['Obývačka', '17.2'],
      ['Kuchyňa', '11.6'],
      ['Spálňa', '14'],
      ['Detská izba', '12.4'],
    ])
    expect(g.vyskyty.d2?.vynechane?.map((m) => [m.kod, m.hodnota])).toEqual([['m7', '8.8']])
    // zaniknutá miestnosť sa ignoruje (kód ostáva vo voľbách)
    const bezChodby = generujModul(vstup05(kombinacia(), miestnosti05().filter((m) => m.kod !== 'm7')))
    expect(bezChodby.vyskyty.d2?.mnozstvo).toBe('55.2')
    expect(bezChodby.vyskyty.d3?.navrh).toBe('3')
    // Kuchyňa presunutá z vinylu do laminátu – zjednotenie rovnaké
    const presun = generujModul(vstup05(konfig05({ podlaha: [podlaha05('p1', 'laminat', [...IZBY, 'm2']), podlaha05('p2', 'vinyl', ['m7'])], sokel: [doplnok05('d2')] })))
    expect(presun.vyskyty.d2?.mnozstvo).toBe('64')
    // výskyt podlahy s vlastným množstvom do líšt nevstupuje
    const vlastne = generujModul(vstup05(konfig05({ podlaha: [podlaha05('p1', 'laminat', [], { vlastne: '20' })], sokel: [doplnok05('d2')] })))
    expect(vlastne.vyskyty.d2).toMatchObject({ mnozstvo: '0', miestnosti: [] })
  })

  it('počet miestností − 1: 0 / 1 / 5 miestností → 0 / 0 / 4; miestnosť bez rozmeru sa ráta; návrh aj pri vlastnom množstve', () => {
    const prechod = (kody: string[], m = miestnosti05(), x: Partial<Vyskyt> = {}) => generujModul(vstup05(konfig05({ podlaha: [podlaha05('p1', 'laminat', kody)], prechod: [doplnok05('d3', x)] }), m)).vyskyty.d3
    expect(prechod([])).toMatchObject({ mnozstvo: '0', navrh: '0', riadky: [] })
    expect(prechod(['m1'])).toMatchObject({ mnozstvo: '0', navrh: '0' })
    expect(prechod(['m1', 'm2', 'm3', 'm4', 'm7'])).toMatchObject({ mnozstvo: '4', navrh: '4' })
    const bezRozmeru = miestnosti05().map((m) => (m.kod === 'm3' ? { ...m, dlzka: null } : m))
    expect(prechod(IZBY, bezRozmeru)).toMatchObject({ mnozstvo: '2', navrh: '2' })
    expect(prechod(IZBY, bezRozmeru)?.miestnosti.find((m) => m.kod === 'm3')).toMatchObject({ hodnota: '1', chybaRozmer: true })
    expect(prechod(IZBY, miestnosti05(), { vlastne: '0' })).toMatchObject({ mnozstvo: '0', vlastne: true, navrh: '2', miestnosti: [] })
  })

  it('lišty: r2 pred zaokrúhlením nahor, rezerva a dĺžka zo zákazky (upravené), neupraviteľná súčasť ich nevezme; ručné množstvo sa pri čísle pravidla neuplatní', () => {
    const zo = (sucasti: Vyskyt['sucasti']) => generujModul(vstup05(kombinacia({ sokel: { sucasti } }))).vyskyty.d2?.sucasti[0]
    expect(zo({ lista: { rezerva: '10', delitel: '2.5' } })).toMatchObject({
      mnozstvo: '29',
      zHlavneho: { zaklad: '64', sRezervou: '70.4', rezerva: { hodnota: '10', povodne: '5', upravene: true }, delitel: { hodnota: '2.5', povodne: '2.4', upravene: true } },
    })
    expect(zo({ lista: { mnozstvo: '99' } })).toMatchObject({ mnozstvo: '28', rucne: false })
    const neupravitelna = definicia05()
    neupravitelna.kroky[1]!.dlazdice[1]!.sucasti[0]!.upravitelna = false
    const g = generujModul(vstup05(kombinacia({ sokel: { sucasti: { lista: { rezerva: '10' } } } }), miestnosti05(), neupravitelna))
    expect(g.vyskyty.d2?.sucasti[0]?.mnozstvo).toBe('28')
    // pravidlo `hlavne` iba s deliteľom (bez rezervy) a s `krat`
    const iba = definicia05()
    iba.kroky[1]!.dlazdice[1]!.sucasti[0]!.mnozstvo = { druh: 'hlavne', krat: '2', delitel: '2.4' }
    const g2 = generujModul(vstup05(kombinacia(), miestnosti05(), iba))
    expect(g2.vyskyty.d2?.sucasti[0]).toMatchObject({ mnozstvo: '54', zHlavneho: { zaklad: '128', sRezervou: '128', delitel: { hodnota: '2.4' } } })
    expect(g2.vyskyty.d2?.sucasti[0]?.zHlavneho?.rezerva).toBeUndefined()
  })
})

describe('podmienka „s miestnosťou“ a údaje pre odporúčanie (§2.3)', () => {
  it('odporúčanie kroku 2 iba pri podlahe s miestnosťou alebo vlastným množstvom; doplnky ho skryjú', () => {
    const o = def.kroky[1]!.odporucania[0]!
    const plati = (k: KonfigModulu) => platiStav(def, k, o.podmienka)
    expect(plati(prazdnyKonfig05())).toBe(false)
    expect(plati(konfig05({ podlaha: [podlaha05('p1', 'laminat', [])] }))).toBe(false)
    expect(plati(konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1'])] }))).toBe(true)
    expect(plati(konfig05({ podlaha: [podlaha05('p1', 'laminat', [], { vlastne: '5' })] }))).toBe(true)
    expect(plati(sDoplnkami05([podlaha05('p1', 'laminat', ['m1'])]))).toBe(false)
    // s `ak` aj `sMiestnostou`
    expect(platiStav(def, konfig05({ podlaha: [podlaha05('p1', 'vinyl', ['m1'])] }), { dlazdica: 'podlaha', ak: { parameter: 'vyrobok', znacka: 'podlozka' }, sMiestnostou: true })).toBe(false)
    expect(platiStav(def, konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1'])] }), { dlazdica: 'podlaha', ak: { parameter: 'vyrobok', znacka: 'podlozka' }, sMiestnostou: true })).toBe(true)
  })

  it('maMiestnost: kód, vlastné množstvo alebo kus v miestnosti', () => {
    expect(maMiestnost(podlaha05('a', 'laminat', []))).toBe(false)
    expect(maMiestnost(podlaha05('a', 'laminat', ['m1']))).toBe(true)
    expect(maMiestnost(podlaha05('a', 'laminat', [], { vlastne: '1' }))).toBe(true)
    expect(maMiestnost(podlaha05('a', 'laminat', [], { rozmiestnenie: { miestnosti: { m1: '1' }, inde: '0' } }))).toBe(true)
  })

  it('cena laminátu ako riadok own s prirážkou cenníka (21,7080 € / m²); nové položky inherit pri 20 % (28,80 a 49,20 €)', () => {
    const o = odhad(konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1']), podlaha05('p2', 'vinyl', ['m2']), podlaha05('p3', 'drevena', ['m3'])] }))
    const predaj = (kluc: string) => o.modul.polozky[kluc]?.predajMj
    expect(predaj('p1:hl')?.slice(0, 7)).toBe('21.7080')
    expect(predaj('p2:hl')).toBe('28.8')
    expect(predaj('p3:hl')).toBe('49.2')
    expect(o.generovanie.riadky.map((r) => r.katalogPolozkaId)).toEqual([idKatalogu05(POLOZKY_05.laminat), idKatalogu05('Podlaha vinylová SPC, klik sys.'), idKatalogu05('Podlaha drevená trojvrstvová')])
  })
})

describe('náhodné voľby 05 – determinizmus a kanonický tvar (§3.6 bod 8)', () => {
  it('40 náhodných volieb (karty, vynechané miestnosti, vypnutý riadok, vlastná rezerva, čísla pravidiel, vlastné množstvo): ten istý výstup dvakrát aj po kanonizácii, kladné množstvá, jedinečné kľúče', () => {
    let seed = 20261127
    const nahodne = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed / 2147483648
    }
    const kody = [...M().map((m) => m.kod), 'm9']
    function M() {
      return miestnosti05()
    }
    const korok = { id: 'x-kor', nazov: 'Korok', kratko: null, nazovVRiadku: null, neutralna: false, znacky: ['podlozka'], katalog: null, rozmer: null }
    for (let beh = 0; beh < 40; beh++) {
      const miestnosti = M().filter(() => nahodne() < 0.9)
      const podlahy: Vyskyt[] = ['laminat', 'vinyl', 'drevena', 'x-kor']
        .filter(() => nahodne() < 0.6)
        .map((volba, i) =>
          podlaha05(`p${beh}-${i}`, volba, kody.filter(() => nahodne() < 0.35), {
            parametre: { vyrobok: volba, rezerva: nahodne() < 0.2 ? String(Math.floor(nahodne() * 30)) : nahodne() < 0.5 ? 'r10' : 'r5' },
            ...(nahodne() < 0.15 ? { vlastne: (nahodne() * 40).toFixed(2) } : {}),
            ...(nahodne() < 0.2 ? { hlavnyVypnuty: true as const } : {}),
          }),
        )
      const dlazdice: Record<string, StavDlazdice> = { podlaha: { zapnuta: nahodne() < 0.9, vyskyty: podlahy } }
      if (nahodne() < 0.7) dlazdice.podlozka = { zapnuta: true, vyskyty: [doplnok05(`d1-${beh}`, nahodne() < 0.3 ? { sucasti: { podlozka: { delitel: (5 + nahodne() * 20).toFixed(1) } } } : {})] }
      if (nahodne() < 0.7) {
        dlazdice.sokel = {
          zapnuta: true,
          vyskyty: [doplnok05(`d2-${beh}`, { ...(nahodne() < 0.4 ? { vynechane: kody.filter(() => nahodne() < 0.3) } : {}), ...(nahodne() < 0.3 ? { sucasti: { lista: { rezerva: '10', delitel: '2.5' } } } : {}) })],
        }
      }
      if (nahodne() < 0.7) dlazdice.prechod = { zapnuta: true, vyskyty: [doplnok05(`d3-${beh}`, nahodne() < 0.3 ? { vlastne: String(Math.floor(nahodne() * 6)) } : {})] }
      const k = prazdnyKonfig05({ dlazdice, vlastneVolby: { 'podlaha.vyrobok': [korok] }, prepisyCien: nahodne() < 0.5 ? { 'podlaha.vyrobok.x-kor': { predajMj: '35', nakupMj: '29.1667' } } : {} })
      const g = generujModul(vstup05(k, miestnosti))
      expect(generujModul(vstup05(structuredClone(k), miestnosti))).toEqual(g)
      expect(generujModul(vstup05(normalizujKonfig(k), miestnosti))).toEqual(g)
      expect(g.chyby).toEqual([])
      expect(g.riadky.every((r) => Number(r.mnozstvo) > 0)).toBe(true)
      expect(new Set(g.riadky.map((r) => r.konfigKluc)).size).toBe(g.riadky.length)
      expect(odhad(k, miestnosti).predaj.zaokruhlene).toMatch(/^\d+\.\d{2}$/)
    }
  })
})
