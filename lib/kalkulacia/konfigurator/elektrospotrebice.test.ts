/**
 * Konfigurátor 14 Elektrospotrebiče (docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md §5.4): definícia (overenie bez chýb aj so
 * zdrojmi 03 a 04, zod round-trip), zlatá sada na cent nad miestnosťami šablóny – tri rýchle štarty, vzorová zákazka
 * (kontrola Excelu 2 798,58 € – 4 riadky `own` s prirážkou položky 0,24 / 0,18 / 0,2 / 0,1), kuchyňa so všetkým,
 * odporúčania zo 03 / 04 (odhady a podmienky nad ich štartmi) a hraničné prípady (bez miestností, zaniknutá kúpeľňa,
 * vypnutý riadok, vlastný model, položka bez ceny, dve chladničky).
 */
import { describe, expect, it } from 'vitest'
import { POLOZKY_14 } from '@/lib/data/jadro/definicie/elektrospotrebice'
import { definiciaSchema, katalogyDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { vecTestu as vec, konfigTestu, vyskytTestu } from '@/lib/testy/cennik-modulu'
import { CENNIK_14, definicia14, prazdnyKonfig14, PRIRAZKA_14 } from '@/lib/testy/elektrospotrebice'
import { definicia04, miestnostiSablony04, prazdnyKonfig04 } from '@/lib/testy/elektroinstalacia'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definicia03, prazdnyKonfig03 } from '@/lib/testy/zdravotechnika'
import type { Miestnost } from '../typy'
import { platiStav } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { KonfigModulu } from './typy'
import { konfigZRychlehoStartu, pridajZoStartu, startZOdporucania } from './volby'

const def = definicia14()
const m = () => miestnostiSablony04()
const odhad = (k: KonfigModulu, mm: Miestnost[] = m()) => odhadVolieb({ definicia: def, konfig: k, miestnosti: mm, vypocet: { ...V }, zdroje: {}, prirazka: PRIRAZKA_14, sadzbaDph: '0.23' })
const start = (id: string, k = prazdnyKonfig14(), mm: Miestnost[] = m()) => pridajZoStartu(def, def.rychleStarty.find((s) => s.id === id)!, k, mm, V, idVyskytov('s'))
const k14 = (dlazdice: Parameters<typeof konfigTestu>[1], x: Partial<KonfigModulu> = {}) => konfigTestu(prazdnyKonfig14(), dlazdice, x)
const predmety = (k: KonfigModulu, mm: Miestnost[] = m()) => odhad(k, mm).generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.rezim])
/** Vzorová zákazka: umývačka 45 cm a všetko ostatné (hárok „Elektrospotrebiče“). */
const VZOR = {
  umyvacka: [vec('u', { m2: 1 }, { model: 'v45' })],
  rura: [vec('r', { m2: 1 })],
  doska: [vec('d', { m2: 1 })],
  odsavac: [vec('o', { m2: 1 })],
  chladnicka: [vec('c', { m2: 1 })],
  pracka: [vec('p', { m5: 1 })],
  vynaska: [vyskytTestu('v')],
}

describe('definícia 14', () => {
  it('prejde overením bez chýb aj upozornení, aj so zdrojmi 03 a 04 (odporúčania umývačky, dosky a práčky)', () => {
    expect(overDefiniciu(def)).toEqual({ ok: true, definicia: def })
    expect(overDefiniciu(def, { zdroje: { zdravotechnika: definicia03(), elektroinstalacia: definicia04() } })).toEqual({ ok: true, definicia: def })
    const bez04 = overDefiniciu(def, { zdroje: { zdravotechnika: definicia03() } })
    expect(bez04.ok ? [] : bez04.chyby.map((c) => c.cesta)).toEqual(['kroky.0.odporucania.1.zKonfiguratora'])
  })

  it('zod round-trip; 10 položiek cenníka (7 firmy + 3 nové); kroky Kuchyňa, Kúpeľňa, Doprava', () => {
    expect(definiciaSchema.parse(JSON.parse(JSON.stringify(def)))).toEqual(def)
    expect(katalogyDefinicie(def)).toHaveLength(10)
    expect(def.kroky.map((k) => [k.id, k.dlazdice.map((x) => x.id), k.vlastnaPraca])).toEqual([
      ['kuchyna', ['umyvacka', 'rura', 'doska', 'odsavac', 'chladnicka', 'mikrovlnka'], true],
      ['kupelna', ['pracka', 'susicka'], true],
      ['doprava', ['vynaska'], false],
    ])
  })
})

describe('zlatá sada 14 (§5.4) nad miestnosťami šablóny', () => {
  it('A „Kuchyňa – všetky spotrebiče“ (umývačka 60 cm): 6 riadkov = 2 176,92 € (presne 2 176,9189) – štart s príkladom', () => {
    const a = start('kuchyna')
    expect(a.preskocene).toEqual([])
    const o = odhad(a.konfig)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene, o.predaj.presne]).toEqual([6, 0, '2176.92', '2176.9189'])
    expect(o.generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.mj, r.rezim, r.sekcia])).toEqual([
      ['Vstavaná umývačka riadu 60 cm – Kuchyňa', '1', 'ks', 'inherit', 'Elektrospotrebiče'],
      ['Zabudovateľná rúra – Electrolux EOF3H50BK – Kuchyňa', '1', 'ks', 'inherit', 'Elektrospotrebiče'],
      ['Indukčný varný panel – Electrolux LIR60433B – Kuchyňa', '1', 'ks', 'own', 'Elektrospotrebiče'],
      ['Odsávač pár – Electrolux LFG516X – Kuchyňa', '1', 'ks', 'own', 'Elektrospotrebiče'],
      ['Vstavaná chladnička s mrazničkou – Electrolux ENS6TE19S – Kuchyňa', '1', 'ks', 'inherit', 'Elektrospotrebiče'],
      ['Vynáška a doprava', '1', 'set', 'own', 'Elektrospotrebiče'],
    ])
    expect(Object.fromEntries(Object.entries(o.kroky).map(([k, s]) => [k, s.zaokruhlene]))).toEqual({ kuchyna: '2066.92', doprava: '110.00' })
  })

  it('B „Iba varná doska a rúra“ 627,40 € / 3 (presne 627,3975); C „Práčka do kúpeľne“ 811,16 € / 2 (presne 811,1625)', () => {
    const b = odhad(start('varenie').konfig)
    expect([b.pocetRiadkov, b.predaj.zaokruhlene, b.predaj.presne]).toEqual([3, '627.40', '627.3975'])
    const c = odhad(start('pracka').konfig)
    expect([c.pocetRiadkov, c.predaj.zaokruhlene, c.predaj.presne]).toEqual([2, '811.16', '811.1625'])
    expect(c.generovanie.riadky[0]?.predmet).toBe('Vstavaná práčka – Electrolux EW7W368SI – Kúpeľňa')
  })

  it('D vzorová zákazka = 2 798,58 € (presne 2 798,5762) = Excel hárok „Elektrospotrebiče“ na cent (prirážka položky 0,24 / 0,18 / 0,2 / 0,1)', () => {
    const o = odhad(k14(VZOR))
    expect([o.pocetRiadkov, o.predaj.zaokruhlene, o.predaj.presne]).toEqual([7, '2798.58', '2798.5762'])
    expect(o.generovanie.riadky.map((r) => [r.predmet.split(' – ')[0], r.rezim, r.vlastnaPrirazka ?? null])).toEqual([
      ['Vstavaná umývačka riadu 45', 'own', '0.24'],
      ['Zabudovateľná rúra', 'inherit', null],
      ['Indukčný varný panel', 'own', '0.2'],
      ['Odsávač pár', 'own', '0.18'],
      ['Vstavaná chladnička s mrazničkou', 'inherit', null],
      ['Vstavaná práčka', 'inherit', null],
      ['Vynáška a doprava', 'own', '0.1'],
    ])
    expect(['umyvacka45', 'odsavac', 'doska', 'vynaska', 'pracka'].map((x) => CENNIK_14.vlastnaPrirazka(POLOZKY_14[x as keyof typeof POLOZKY_14]))).toEqual(['0.24', '0.18', '0.2', '0.1', null])
  })

  it('E A + mikrovlnka + práčka + sušička = 3 765,58 € / 9; F tri odporúčania (umývačka 60, doska, práčka) bez vynášky = 1 482,42 €', () => {
    let k = start('kuchyna').konfig
    k = pridajZoStartu(def, { id: 'x', nazov: 'x', ikona: 'x', vyskyty: [{ dlazdica: 'mikrovlnka', miestnosti: null, parametre: {}, mnozstvo: null }, { dlazdica: 'pracka', miestnosti: null, parametre: {}, mnozstvo: null }, { dlazdica: 'susicka', miestnosti: null, parametre: {}, mnozstvo: null }] }, k, m(), V, idVyskytov('e')).konfig
    expect([odhad(k).pocetRiadkov, odhad(k).predaj.zaokruhlene]).toEqual([9, '3765.58'])
    let f = prazdnyKonfig14()
    for (const o of [def.kroky[0]!.odporucania[0]!, def.kroky[0]!.odporucania[1]!, def.kroky[1]!.odporucania[0]!]) f = pridajZoStartu(def, startZOdporucania(o), f, m(), V, idVyskytov(`f${o.dlazdica}`)).konfig
    expect([odhad(f).pocetRiadkov, odhad(f).predaj.zaokruhlene]).toEqual([3, '1482.42'])
  })
})

describe('odporúčania 14', () => {
  it('odhady: umývačka 525,00 · doska 256,26 · práčka 701,16 · vynáška 110,00 €', () => {
    const cena = (ki: number, oi: number) => odhad(pridajZoStartu(def, startZOdporucania(def.kroky[ki]!.odporucania[oi]!), prazdnyKonfig14(), m(), V, idVyskytov('o')).konfig).predaj.zaokruhlene
    expect([cena(0, 0), cena(0, 1), cena(1, 0), cena(2, 0)]).toEqual(['525.00', '256.26', '701.16', '110.00'])
  })

  it('kedy sa ukážu: zo 03 pri umývačke / práčke v štarte „Kompletná zdravotechnika“, zo 04 pri doske v štarte „Kuchyňa s indukčnou doskou“; vynáška pri spotrebiči bez nej', () => {
    const d03 = definicia03()
    const d04 = definicia04()
    const k03 = konfigZRychlehoStartu(d03, d03.rychleStarty[0]!, prazdnyKonfig03(), m(), V, idVyskytov('z'))
    const k04 = konfigZRychlehoStartu(d04, d04.rychleStarty.find((s) => s.id === 'kuchyna')!, prazdnyKonfig04(), m(), V, idVyskytov('e'))
    const [umyvacka, doska] = def.kroky[0]!.odporucania
    const pracka = def.kroky[1]!.odporucania[0]!
    expect([platiStav(d03, k03, umyvacka!.zKonfiguratora!.podmienka), platiStav(d03, k03, pracka.zKonfiguratora!.podmienka), platiStav(d04, k04, doska!.zKonfiguratora!.podmienka)]).toEqual([true, true, true])
    expect([platiStav(d03, prazdnyKonfig03(), umyvacka!.zKonfiguratora!.podmienka), platiStav(d04, prazdnyKonfig04(), doska!.zKonfiguratora!.podmienka)]).toEqual([false, false])
    // vec už pridaná → odporúčanie zmizne
    expect([platiStav(def, prazdnyKonfig14(), umyvacka!.podmienka), platiStav(def, start('kuchyna').konfig, umyvacka!.podmienka)]).toEqual([true, false])
    const vynaska = def.kroky[2]!.odporucania[0]!
    expect([platiStav(def, prazdnyKonfig14(), vynaska.podmienka), platiStav(def, k14({ pracka: [vec('p', { m5: 1 })] }), vynaska.podmienka), platiStav(def, start('pracka').konfig, vynaska.podmienka)]).toEqual([false, true, false])
  })
})

describe('hraničné prípady 14 (§5.4)', () => {
  it('bez miestností: štart nie je stíšený, spotrebiče pod „Inde“, vynáška bez miestnosti; zaniknutá kúpeľňa → „Inde“', () => {
    const a = start('kuchyna', prazdnyKonfig14(), [])
    expect(a.preskocene).toEqual([])
    expect(predmety(a.konfig, []).map((r) => r[0])).toEqual([
      'Vstavaná umývačka riadu 60 cm – Inde',
      'Zabudovateľná rúra – Electrolux EOF3H50BK – Inde',
      'Indukčný varný panel – Electrolux LIR60433B – Inde',
      'Odsávač pár – Electrolux LFG516X – Inde',
      'Vstavaná chladnička s mrazničkou – Electrolux ENS6TE19S – Inde',
      'Vynáška a doprava',
    ])
    const g = odhad(k14({ pracka: [vec('p', { m5: 1 })] }), m().filter((x) => x.kod !== 'm5')).generovanie
    expect([g.riadky[0]?.predmet, g.vyskyty.p?.inde]).toEqual(['Vstavaná práčka – Electrolux EW7W368SI – Inde', { kusy: '1', zOdobratych: '1' }])
  })

  it('vypnutý riadok (spotrebič klienta) – vec ostane bez riadku; dve chladničky = „Kuchyňa 2×“; položka bez ceny', () => {
    const vyp = odhad(k14({ chladnicka: [vec('c', { m2: 1 }, {}, 0, { sucasti: { spotrebic: { zapnuta: false } } })] }))
    expect([vyp.pocetRiadkov, vyp.generovanie.vyskyty.c?.mnozstvo]).toEqual([0, '1'])
    expect(predmety(k14({ chladnicka: [vec('c', { m2: 2 })] }))).toEqual([['Vstavaná chladnička s mrazničkou – Electrolux ENS6TE19S – Kuchyňa 2×', '2', 'inherit']])
    const bez = odhad(k14({ rura: [vec('r', { m2: 1 })] }, { ceny: { ...CENNIK_14.snimka(), [CENNIK_14.idPolozky(POLOZKY_14.rura)]: { nakupMj: null, cennikovaCena: null, rabat: null, platnostOd: null, priklad: false } } }))
    expect([bez.pocetRiadkov, bez.bezCeny]).toEqual([1, 1])
  })

  it('vlastný model „Bosch SMV4HCX48E“ 520 € pod kľúčom voľby `umyvacka.model.x-…`', () => {
    const X = 'x-22222222-3333-4444-8555-666666666666'
    const o = odhad(
      k14(
        { umyvacka: [vec('u', { m2: 1 }, { model: X })] },
        {
          vlastneVolby: { 'umyvacka.model': [{ id: X, nazov: 'Bosch SMV4HCX48E', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }] },
          prepisyCien: { [`umyvacka.model.${X}`]: { predajMj: '520', nakupMj: '416' } },
        },
      ),
    )
    expect([o.generovanie.riadky.map((r) => r.predmet), o.predaj.zaokruhlene]).toEqual([['Bosch SMV4HCX48E – Kuchyňa'], '520.00'])
    expect(o.generovanie.vyskyty.u?.sucasti[0]).toMatchObject({ klucCeny: `umyvacka.model.${X}`, zdrojCeny: 'vlastna' })
  })
})
