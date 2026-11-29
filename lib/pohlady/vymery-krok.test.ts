import { beforeAll, describe, expect, it } from 'vitest'
import { vzorovaZakazkaZExcelu } from '@/lib/import'
import { vazbaZCennika } from '@/lib/cennik/polozka'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import type { Rozpocet } from '@/lib/kalkulacia/typy'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { BEZ_KONFIGURATOROV } from '@/lib/konfigurator/ciel'
import { TRASY } from '@/lib/moduly'
import { citajSubor } from '@/lib/testy/data'
import type { BeznaVymera } from '@/lib/zostavy/typy'
import { bezneVymeryKroku, navratZAdresy, navrhBeznejVymery, navrhPremenovania, poliaVymer, textNavratu, vetaIbaNaCitanieVymer } from './vymery'

let vzor: Rozpocet
let prazdny: Rozpocet
beforeAll(async () => {
  vzor = (await vzorovaZakazkaZExcelu(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))).rozpocet
  prazdny = { ...vzor, vymery: [], moduly: vzor.moduly.map((m) => ({ ...m, polozky: [] })) }
})

/** Bežné výmery firmy ako z `bezneVymeryDb`: výmery vzoru v ich poradí (aj odvodené – kód, názov, MJ, výraz). */
const BEZNE: BeznaVymera[] = [
  { kod: 'steny', nazov: 'Plocha stien', mj: 'm2' },
  { kod: 'stropy', nazov: 'Plocha stropov', mj: 'm2' },
  { kod: 'podlaha_laminat', nazov: 'Podlaha – laminát', mj: 'm2' },
  { kod: 'dlazba', nazov: 'Dlažba 60 × 60', mj: 'm2' },
  { kod: 'podlahy_spolu', nazov: 'Podlahy spolu', mj: 'm2', vyraz: 'podlaha_laminat + dlazba' },
  { kod: 'obklad_120x60', nazov: 'Obklad 120 × 60', mj: 'm2' },
  { kod: 'mozaika', nazov: 'Mozaika 30 × 30', mj: 'm2' },
  { kod: 'malba_zelena', nazov: 'Maľba zelená', mj: 'm2' },
  { kod: 'malba_biela', nazov: 'Maľba biela', mj: 'm2', vyraz: 'steny + stropy - malba_zelena' },
]

/** bežné výmery, ktoré používateľ zadáva (odvodené vzniknú samy) */
const ZADANE = BEZNE.filter((b) => !b.vyraz)

function po(r: Rozpocet, operacie: Operacia[]): Rozpocet {
  const v = aplikujDavku(r, operacie)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

const polia = (r: Rozpocet, bezne: readonly BeznaVymera[] = BEZNE) => poliaVymer(r, vypocitajZakazku(r), bezne)
const vyplnBeznu = (r: Rozpocet, kod: string, text: string) => {
  const z = navrhBeznejVymery(r, BEZNE.find((b) => b.kod === kod)!, text, BEZNE)
  if (!z.ok) throw new Error(z.chyba)
  return po(r, z.operacie)
}

describe('jednoduché polia kroku 2 (Koncept 3 §4.3)', () => {
  it('vzorová zákazka: 7 zadaných výmer v poradí zákazky, odvodené nie (sú vo „Viac výmer“)', () => {
    expect(polia(vzor).map((p) => [p.nazov, p.mj, p.hodnota, p.bezna])).toEqual([
      ['Plocha stien', 'm²', '72,80', null],
      ['Plocha stropov', 'm²', '36,00', null],
      ['Podlaha – laminát', 'm²', '30,24', null],
      ['Dlažba 60 × 60', 'm²', '6,40', null],
      ['Obklad 120 × 60', 'm²', '14,30', null],
      ['Mozaika 30 × 30', 'm²', '2,50', null],
      ['Maľba zelená', 'm²', '13,20', null],
    ])
    // bez bežných výmer (Čitateľ, chyba načítania) rovnako
    expect(polia(vzor, [])).toHaveLength(7)
  })

  it('prázdna zákazka: polia zadaných bežných výmer bez hodnoty, s kódom bežnej výmery; odvodené pole nemajú', () => {
    const p = polia(prazdny)
    expect(p.map((x) => x.kod)).toEqual(ZADANE.map((b) => b.kod))
    expect(p.every((x) => x.hodnota === '' && x.bezna !== null && x.mj === 'm²')).toBe(true)
    expect(polia(prazdny, [])).toEqual([])
  })

  it('vyplnená bežná výmera vznikne s kódom na svojom mieste; odvodená vznikne s prvým operandom, chýbajúce operandy s nulou', () => {
    const poradie = (r: Rozpocet) => [...r.vymery].sort((a, b) => a.poradie - b.poradie).map((v) => [v.kod, v.hodnota, v.vyraz])
    // stropy sú operand Maľby bielej → steny a maľba zelená vzniknú s nulou, Maľba biela s výrazom vzoru (jedna dávka)
    let r = vyplnBeznu(prazdny, 'stropy', '36')
    expect(poradie(r)).toEqual([
      ['steny', '0', null],
      ['stropy', '36', null],
      ['malba_zelena', '0', null],
      ['malba_biela', null, 'steny + stropy - malba_zelena'],
    ])
    expect(vypocitajZakazku(r).vymery.hodnoty.malba_biela).toBe('36')
    // ďalšie vyplnenie operandu už iba zmení hodnotu
    r = vyplnBeznu(r, 'steny', '72,8')
    r = vyplnBeznu(r, 'malba_zelena', '13,2')
    expect(vypocitajZakazku(r).vymery.hodnoty.malba_biela).toBe('95.6')
    // dlažba → laminát s nulou a Podlahy spolu
    r = vyplnBeznu(r, 'dlazba', '6,4')
    expect(r.vymery.find((v) => v.kod === 'podlaha_laminat')).toMatchObject({ hodnota: '0', vyraz: null })
    expect(vypocitajZakazku(r).vymery.hodnoty.podlahy_spolu).toBe('6.4')
    r = vyplnBeznu(r, 'podlaha_laminat', '30,24')
    expect(vypocitajZakazku(r).vymery.hodnoty.podlahy_spolu).toBe('36.64')
    expect(poradie(r).map((x) => x[0])).toEqual(['steny', 'stropy', 'podlaha_laminat', 'dlazba', 'podlahy_spolu', 'malba_zelena', 'malba_biela'])
    // polia: zadané bežné výmery (aj s nulou), odvodené nie
    const p = polia(r)
    expect(p.map((x) => x.kod)).toEqual(ZADANE.map((b) => b.kod))
    expect(p.filter((x) => x.bezna === null).map((x) => [x.kod, x.hodnota])).toEqual([
      ['steny', '72,80'],
      ['stropy', '36,00'],
      ['podlaha_laminat', '30,24'],
      ['dlazba', '6,40'],
      ['malba_zelena', '13,20'],
    ])
    // jedno Vrátiť zmenu = jedna dávka: prvé vyplnenie sa vráti celé (aj nuly a odvodená)
    expect(navrhBeznejVymery(prazdny, BEZNE[1]!, '36', BEZNE)).toMatchObject({ ok: true, operacie: { length: 4 } })
  })

  it('operand mimo bežných výmer odvodenú nezaloží (výraz by nešiel vyhodnotiť)', () => {
    const bezne: BeznaVymera[] = [
      { kod: 'a', nazov: 'A', mj: 'm2' },
      { kod: 'ab', nazov: 'A + B', mj: 'm2', vyraz: 'a + b' },
    ]
    const z = navrhBeznejVymery(prazdny, bezne[0]!, '5', bezne)
    expect(z).toMatchObject({ ok: true, operacie: [{ typ: 'vymera.pridaj', vymera: { kod: 'a' } }] })
    if (z.ok) expect(z.operacie).toHaveLength(1)
  })

  it('zákazka s vlastnou výmerou mimo bežných dostane iba svoje zadané výmery', () => {
    const r = po(prazdny, [{ typ: 'vymera.pridaj', vymera: { kod: 'kuchyna', nazov: 'Plocha kuchyne', mj: 'm2', hodnota: '12', vyraz: null } }])
    expect(polia(r).map((x) => x.kod)).toEqual(['kuchyna'])
  })

  it('vyplnenie bežnej výmery: prázdny text nič, neplatný chyba, existujúca zadaná = zmena hodnoty, odvodená chyba', () => {
    const steny = BEZNE[0]!
    expect(navrhBeznejVymery(prazdny, steny, '  ', BEZNE)).toEqual({ ok: true, operacie: [] })
    expect(navrhBeznejVymery(prazdny, steny, 'abc', BEZNE)).toMatchObject({ ok: false, pole: 'hodnota' })
    expect(navrhBeznejVymery(prazdny, steny, '-2', BEZNE)).toMatchObject({ ok: false, pole: 'hodnota' })
    // steny = operand Maľby bielej: stropy a maľba zelená s nulou, Maľba biela s výrazom – v jednej dávke
    expect(navrhBeznejVymery(prazdny, steny, '12,5', BEZNE)).toEqual({
      ok: true,
      operacie: [
        { typ: 'vymera.pridaj', vymera: { kod: 'steny', nazov: 'Plocha stien', mj: 'm2', hodnota: '12.5', vyraz: null }, za: null },
        { typ: 'vymera.pridaj', vymera: { kod: 'stropy', nazov: 'Plocha stropov', mj: 'm2', hodnota: '0', vyraz: null }, za: 'steny' },
        { typ: 'vymera.pridaj', vymera: { kod: 'malba_zelena', nazov: 'Maľba zelená', mj: 'm2', hodnota: '0', vyraz: null }, za: 'stropy' },
        { typ: 'vymera.pridaj', vymera: { kod: 'malba_biela', nazov: 'Maľba biela', mj: 'm2', hodnota: null, vyraz: 'steny + stropy - malba_zelena' }, za: 'malba_zelena' },
      ],
    })
    expect(navrhBeznejVymery(vzor, steny, '80', BEZNE)).toEqual({ ok: true, operacie: [{ typ: 'vymera.uprav', kod: 'steny', zmeny: { hodnota: '80' } }] })
    expect(navrhBeznejVymery(vzor, BEZNE[8]!, '80', BEZNE)).toMatchObject({ ok: false, pole: 'hodnota' })
    // bežná výmera mimo zoznamu (zoznam sa medzitým zmenil) – na koniec
    const ina = { kod: 'obvod', nazov: 'Obvod', mj: 'bm' }
    expect(navrhBeznejVymery(prazdny, ina, '9,6', BEZNE)).toEqual({
      ok: true,
      operacie: [{ typ: 'vymera.pridaj', vymera: { kod: 'obvod', nazov: 'Obvod', mj: 'bm', hodnota: '9.6', vyraz: null } }],
    })
  })

  it('bežná výmera naviaže položku cenníka s predvolenou väzbou (kód sedí); bez nej položka väzbu nedostane', () => {
    const cennik = { mj: 'm2', predvolenaVazba: 'steny' }
    expect(vazbaZCennika(cennik, prazdny.vymery)).toBeNull()
    const r = vyplnBeznu(prazdny, 'steny', '50')
    expect(vazbaZCennika(cennik, r.vymery)?.kod).toBe('steny')
    expect(vypocitajZakazku(r).vymery.hodnoty.steny).toBe('50')
  })
})

/**
 * Bežné výmery s konfigurátormi, ktoré ich potrebujú – ako v ostrej databáze po kole k7: všetky väzby cenníka a zostáv
 * patria konfigurátoru 01 (dnes dynamický), laminát potrebuje aj zostava konfigurátora Podlaha.
 */
const BEZNE_M: BeznaVymera[] = BEZNE.map((b) => ({ ...b, moduly: b.kod === 'podlaha_laminat' ? ['podlaha', 'stavba-praca'] : ['stavba-praca'] }))
/** 01 Stavba – práca má aktívnu definíciu v Správe (dynamický konfigurátor) */
const DYNAMICKY_01 = { aktivne: { 'stavba-praca': 'definicia-01' } }
/** zákazka s práve týmito zapnutými konfigurátormi */
const zapnute = (r: Rozpocet, kody: readonly string[]): Rozpocet => ({ ...r, moduly: r.moduly.map((m) => ({ ...m, zapnuty: kody.includes(m.kod) })) })
const kodyKroku = (r: Rozpocet, bezne: readonly BeznaVymera[] = BEZNE_M, k: { aktivne: Record<string, string> } = DYNAMICKY_01) => bezneVymeryKroku(bezne, r, k).map((b) => b.kod)

describe('bežné výmery kroku 2 iba pre konfigurátory, ktoré ich potrebujú (kolo k8)', () => {
  it('iba 01 Stavba – práca (dynamický): žiadna bežná výmera, žiadne pole', () => {
    const r = zapnute(prazdny, ['stavba-praca'])
    expect(bezneVymeryKroku(BEZNE_M, r, DYNAMICKY_01)).toEqual([])
    expect(polia(r, bezneVymeryKroku(BEZNE_M, r, DYNAMICKY_01))).toEqual([])
  })

  it('01 + Podlaha: jediné pole „Podlaha – laminát“; jeho vyplnenie nezaloží nič navyše (dlažbu ani Podlahy spolu)', () => {
    const r = zapnute(prazdny, ['stavba-praca', 'podlaha'])
    const bezne = bezneVymeryKroku(BEZNE_M, r, DYNAMICKY_01)
    expect(bezne.map((b) => b.kod)).toEqual(['podlaha_laminat'])
    expect(polia(r, bezne).map((p) => [p.nazov, p.mj, p.hodnota, p.bezna?.kod])).toEqual([['Podlaha – laminát', 'm²', '', 'podlaha_laminat']])
    expect(navrhBeznejVymery(r, bezne[0]!, '30,24', bezne)).toEqual({
      ok: true,
      operacie: [{ typ: 'vymera.pridaj', vymera: { kod: 'podlaha_laminat', nazov: 'Podlaha – laminát', mj: 'm2', hodnota: '30.24', vyraz: null }, za: null }],
    })
    // s celým zoznamom by vznikla aj Dlažba 60 × 60 = 0 a odvodené Podlahy spolu (to, čo majiteľ nechcel)
    expect(navrhBeznejVymery(r, bezne[0]!, '30,24', BEZNE_M)).toMatchObject({ ok: true, operacie: { length: 3 } })
  })

  it('vypnutý konfigurátor sa neráta; konfigurátor bez definície potrebuje svoje výmery', () => {
    expect(kodyKroku(zapnute(prazdny, ['podlaha']))).toEqual(['podlaha_laminat'])
    expect(kodyKroku(zapnute(prazdny, ['okna', 'dvere']))).toEqual([])
    expect(kodyKroku(zapnute(prazdny, []))).toEqual([])
    // 01 bez definície (klasický konfigurátor): všetky jeho výmery v pôvodnom poradí, aj odvodené
    expect(kodyKroku(zapnute(prazdny, ['stavba-praca']), BEZNE_M, BEZ_KONFIGURATOROV)).toEqual(BEZNE.map((b) => b.kod))
    // bežná výmera bez `moduly` (nikto ju nepotrebuje) sa neponúka
    expect(kodyKroku(zapnute(prazdny, ['stavba-praca']), BEZNE, BEZ_KONFIGURATOROV)).toEqual([])
  })

  it('modul s pripnutou definíciou (voľby) je dynamický aj bez aktívnej definície v Správe', () => {
    const konfig = { definiciaId: 'definicia-01' } as KonfigModulu
    const r = zapnute(prazdny, ['stavba-praca'])
    const sVolbami = { ...r, moduly: r.moduly.map((m) => (m.kod === 'stavba-praca' ? { ...m, konfig } : m)) }
    expect(kodyKroku(sVolbami, BEZNE_M, BEZ_KONFIGURATOROV)).toEqual([])
    expect(kodyKroku(r, BEZNE_M, BEZ_KONFIGURATOROV)).toHaveLength(BEZNE.length)
  })

  it('potrebná odvodená výmera prinesie svoje operandy (aj cez inú odvodenú); operand mimo bežných sa ignoruje', () => {
    const bezne: BeznaVymera[] = [
      { kod: 'a', nazov: 'A', mj: 'm2' },
      { kod: 'b', nazov: 'B', mj: 'm2' },
      { kod: 'ab', nazov: 'A + B', mj: 'm2', vyraz: 'a + b' },
      { kod: 'c', nazov: 'C', mj: 'm2' },
      { kod: 'nepotrebna', nazov: 'Nepotrebná', mj: 'm2', moduly: ['dvere'] },
      { kod: 'abc', nazov: 'AB + C', mj: 'm2', vyraz: 'ab + c - mimo', moduly: ['okna'] },
    ]
    const r = zapnute(prazdny, ['okna'])
    expect(kodyKroku(r, bezne)).toEqual(['a', 'b', 'ab', 'c', 'abc'])
    // polia iba zadaných; prvý operand založí ostatné s nulou a obe odvodené v jednej dávke
    const kroku = bezneVymeryKroku(bezne, r, DYNAMICKY_01)
    expect(polia(r, kroku).map((p) => p.kod)).toEqual(['a', 'b', 'c'])
    const z = navrhBeznejVymery(r, bezne[0]!, '5', kroku)
    expect(z.ok && z.operacie.map((o) => (o.typ === 'vymera.pridaj' ? o.vymera.kod : o.typ))).toEqual(['a', 'b', 'ab'])
  })

  it('výmery, ktoré zákazka už má, ostávajú (aj nepotrebné) – existujúce dáta vyzerajú ako doteraz', () => {
    const steny = po(prazdny, [{ typ: 'vymera.pridaj', vymera: { kod: 'steny', nazov: 'Plocha stien', mj: 'm2', hodnota: '50', vyraz: null } }])
    // iba 01: pole so stenami (vyplnené), žiadne prázdne
    let r = zapnute(steny, ['stavba-praca'])
    expect(polia(r, bezneVymeryKroku(BEZNE_M, r, DYNAMICKY_01)).map((p) => [p.kod, p.hodnota, p.bezna === null])).toEqual([['steny', '50,00', true]])
    // 01 + Podlaha: steny a prázdny laminát (poradie bežných výmer)
    r = zapnute(steny, ['stavba-praca', 'podlaha'])
    expect(polia(r, bezneVymeryKroku(BEZNE_M, r, DYNAMICKY_01)).map((p) => [p.kod, p.hodnota, p.bezna === null])).toEqual([
      ['steny', '50,00', true],
      ['podlaha_laminat', '', false],
    ])
    // vzorová zákazka (všetky konfigurátory zapnuté, 01 dynamický): tých istých 7 polí ako s celým zoznamom
    const vzorKroku = bezneVymeryKroku(BEZNE_M, vzor, DYNAMICKY_01)
    expect(vzorKroku.map((b) => b.kod)).toEqual(BEZNE.map((b) => b.kod))
    expect(polia(vzor, vzorKroku)).toEqual(polia(vzor))
    // vlastná výmera mimo bežných: iba vlastné polia ako doteraz
    const vlastna = zapnute(po(prazdny, [{ typ: 'vymera.pridaj', vymera: { kod: 'kuchyna', nazov: 'Plocha kuchyne', mj: 'm2', hodnota: '12', vyraz: null } }]), ['podlaha'])
    expect(polia(vlastna, bezneVymeryKroku(BEZNE_M, vlastna, DYNAMICKY_01)).map((p) => p.kod)).toEqual(['kuchyna'])
  })
})

describe('premenovanie výmery', () => {
  it('nový názov, rovnaký názov, prázdny, dlhý, duplicitný, neznáma výmera', () => {
    expect(navrhPremenovania(vzor, 'steny', ' Steny bytu ')).toEqual({ ok: true, operacie: [{ typ: 'vymera.uprav', kod: 'steny', zmeny: { nazov: 'Steny bytu' } }] })
    expect(navrhPremenovania(vzor, 'steny', 'Plocha stien')).toEqual({ ok: true, operacie: [] })
    expect(navrhPremenovania(vzor, 'steny', '  ')).toMatchObject({ ok: false, pole: 'nazov' })
    expect(navrhPremenovania(vzor, 'steny', 'x'.repeat(201))).toMatchObject({ ok: false, pole: 'nazov' })
    expect(navrhPremenovania(vzor, 'steny', 'plocha STROPOV')).toEqual({ ok: false, chyba: 'Výmera „plocha STROPOV“ už v zákazke je.', pole: 'nazov' })
    expect(navrhPremenovania(vzor, 'neznama', 'A')).toMatchObject({ ok: false, pole: 'vymera' })
    // kód aj väzby ostanú
    const r = po(vzor, [{ typ: 'vymera.uprav', kod: 'steny', zmeny: { nazov: 'Steny bytu' } }])
    expect(r.vymery.find((v) => v.kod === 'steny')?.nazov).toBe('Steny bytu')
  })
})

describe('návrat do konfigurátora z adresy', () => {
  it('adresa z konfigurátora: s jednotkou novej výmery rozbalené „Viac výmer a úpravy“; späť sa z nej prečíta', () => {
    const adresa = TRASY.vymeryZKonfiguratora('okna', { polozka: 'p1', mj: 'bm' })
    expect(adresa).toBe('/vymery?z=okna&polozka=p1&mj=bm&vsetky=1')
    expect(TRASY.vymeryZKonfiguratora('okna', { zostava: 'z1' })).toBe('/vymery?z=okna&zostava=z1')
    expect(navratZAdresy(new URL(adresa, 'http://x').searchParams)).toMatchObject({ kod: 'okna', polozka: 'p1', mj: 'bm' })
  })

  it('modul, položka, zostava a jednotka; neznámy modul alebo jednotka', () => {
    const p = new URLSearchParams({ z: 'baterie-sanita-obklad-dlazba-radiatory', polozka: 'abc', mj: 'bm' })
    expect(navratZAdresy(p)).toEqual({
      kod: 'baterie-sanita-obklad-dlazba-radiatory',
      nazov: 'Batérie / sanita / obklad / dlažba / radiátory',
      cislo: 9,
      polozka: 'abc',
      zostava: null,
      mj: 'bm',
    })
    expect(navratZAdresy(new URLSearchParams({ z: 'okna', mj: 'ks', zostava: 'z1' }))).toMatchObject({ zostava: 'z1', polozka: null, mj: undefined })
    expect(navratZAdresy(new URLSearchParams({ z: 'neexistuje' }))).toBeNull()
    expect(navratZAdresy(new URLSearchParams())).toBeNull()
    expect(navratZAdresy(null)).toBeNull()
  })

  it('text bloku: k položke (názov z rozpočtu), k zostave, bez dovetku', () => {
    const m = vzor.moduly.find((x) => x.kod === 'stavba-praca')!
    const p = m.polozky[0]!
    const n = navratZAdresy(new URLSearchParams({ z: 'stavba-praca', polozka: p.id }))!
    expect(textNavratu(n, vzor)).toBe(`Späť do konfigurátora 01 Stavba – práca – k položke ${p.predmet}`)
    expect(textNavratu({ ...n, polozka: 'neznama' }, vzor)).toBe('Späť do konfigurátora 01 Stavba – práca')
    expect(textNavratu({ ...n, polozka: null, zostava: 'z1' }, vzor)).toBe('Späť do konfigurátora 01 Stavba – práca – k zostave')
    expect(textNavratu({ ...n, polozka: null }, vzor)).toBe('Späť do konfigurátora 01 Stavba – práca')
  })

  it('veta pri verzii alebo role iba na čítanie', () => {
    expect(vetaIbaNaCitanieVymer('uprava')).toBeNull()
    expect(vetaIbaNaCitanieVymer('zamknute')).toMatch(/odoslaná \(uzamknutá\)/)
    expect(vetaIbaNaCitanieVymer('stara')).toMatch(/staršiu verziu/)
    expect(vetaIbaNaCitanieVymer('iba-citanie')).toBe('Máte prístup iba na čítanie – výmery nemôžete meniť.')
  })

  it('kolo k22 A2: s novšou verziou odoslaná neposiela robiť ďalšiu; Čitateľ v staršej verzii bez zmien', () => {
    expect(vetaIbaNaCitanieVymer('zamknute', false, true)).toBe('Táto verzia je odoslaná (uzamknutá), preto sa výmery nedajú meniť. Zmeny sa robia v najnovšej verzii.')
    expect(vetaIbaNaCitanieVymer('zamknute', true, true)).toBe('Táto verzia je odoslaná. Máte prístup iba na čítanie – výmery nemôžete meniť.')
    expect(vetaIbaNaCitanieVymer('stara', false, true)).toBe('Prezeráte staršiu verziu zákazky – výmery sa dajú meniť iba v poslednej verzii.')
    expect(vetaIbaNaCitanieVymer('stara', true)).toBe('Prezeráte staršiu verziu zákazky. Máte prístup iba na čítanie – výmery nemôžete meniť.')
  })
})
