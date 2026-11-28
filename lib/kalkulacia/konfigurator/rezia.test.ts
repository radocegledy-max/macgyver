/**
 * Konfigurátor 18 Režijné náklady (docs/KONFIGURATOR-REZIA.md §2.4): definícia (21 činností, 5 krokov, väzby, overenie,
 * zod round-trip), zlatá sada na cent – štart „Celá rekonštrukcia ako vo vzore“ (= Excel hárok „Režijne náklady“
 * po riadkoch, 52 hod · 1 820,00 €; pri prirážke 0,8 1 638,00 €), väzby „Podľa zákazky“ nad riadkami skutočného
 * generátora 01, 03, 04, 05 (zákazky C a D) a nad ručnými položkami (zariadenie bytu, prázdna zákazka, doplnenie Okien,
 * úpravy hodín) – a hraničné prípady (vypnutý modul, položka mimo súčtu, bez množstva, položka bez ceny).
 */
import { describe, expect, it } from 'vitest'
import { CINNOSTI_18, definiciaRezia } from '@/lib/data/jadro/definicie/rezia'
import { definiciaSchema, katalogyDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { konfigTestu, vyskytTestu } from '@/lib/testy/cennik-modulu'
import { definicia04, prazdnyKonfig04 } from '@/lib/testy/elektroinstalacia'
import { definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { definicia05, prazdnyKonfig05 } from '@/lib/testy/podlaha'
import { CENNIK_18, definicia18, modulSPolozkami, prazdnyKonfig18, PRIRAZKA_18, rozpocetZModulov, type RucnaPolozka } from '@/lib/testy/rezia'
import { definicia03, prazdnyKonfig03 } from '@/lib/testy/zdravotechnika'
import { d } from '../desatinne'
import type { Rozpocet } from '../typy'
import { generujModul } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { DefiniciaKonfiguratora, KonfigModulu } from './typy'
import { konfigZRychlehoStartu, pridajZoStartu } from './volby'
import { doplnPodlaZakazky, nastavKusy, odoberVyskyt } from '@/lib/konfigurator/dynamicky/akcie'
import { modulyVazieb, obsahZakazky, platiVazba } from './zakazka'

const def = definicia18()
const odhad = (k: KonfigModulu, prirazka = PRIRAZKA_18) => odhadVolieb({ definicia: def, konfig: k, miestnosti: [], vypocet: { ...V }, zdroje: {}, prirazka, sadzbaDph: '0.23' })
const hodiny = (k: KonfigModulu) => odhad(k).generovanie.riadky.reduce((s, r) => s.plus(d(r.mnozstvo)), d('0')).toString()
const vsetky = CINNOSTI_18.flatMap((x) => x.cinnosti)

/** Hodiny hárku „Režijne náklady“ Excelu (D7 – D27) podľa položky = množstvá vzorovej zákazky. */
const EXCEL_18: Readonly<Record<string, string>> = {
  'Koordinácia prác a dohľad pri demontáži elektro zariadení': '1',
  'Koordinácia prác a dohľad pri demontáži vodoinštalačného zariadenia': '1',
  'Koordinácia prác a dohľad pri búracích a demontážnych prácach': '1',
  'Koordinácia a kontrola stavby, etapa murárske práce': '4',
  'Koordinácia prác a dohľad pri osádzaní okien': '2',
  'Vymeranie a zakreslenie vývodov vody, odpadu a koordinácia prác': '1',
  'Vymeranie a zakreslenie elektroinštalačných vývodov a koordinácia prác': '4',
  'Koordinácia a kontrola stavby (povrchy)': '2',
  'Koordinácia a kontrola pri príprave povrchu podlahy a zameranie (nivelizácia)': '2',
  'Koordinácia a kontrola pri kladení dlažby': '3',
  'Koordinácia a kontrola pri kladení podlahy': '3',
  'Dohľad pri zameraní nábytku': '3',
  'Koordinácia prác a dohľad pri osádzaní bezpečnostných dverí': '3',
  'Koordinácia prác a dohľad pri osádzaní stavebného púzdra': '1',
  'Dohľad pri finalizovaní stavby a ukončovacích prácach': '5',
  'Dohľad pri finalizovaní stavby a ukončovacích prácach (vypínače, svietidlá)': '2',
  'Dohľad pri montáži nábytku': '7',
  'Dohľad pri montáži elektriky v nábytku a spustení spotrebičov do prevádzky': '1',
  'Tieniaca technika zameranie a inštalácia': '2',
  'Mobiliár dodanie a inštalácia': '3',
  'Odovzdanie stavby, preberacie protokoly a revízne správy': '1',
}

/** Riadky štartu definície nad miestnosťami vzoru (skutočný generátor). */
function riadkyStartu(definicia: DefiniciaKonfiguratora, prazdny: KonfigModulu, start: string) {
  const k = konfigZRychlehoStartu(definicia, definicia.rychleStarty.find((s) => s.id === start)!, prazdny, miestnostiVzoru(), V, idVyskytov(start))
  const g = generujModul({ definicia, konfig: k, miestnosti: miestnostiVzoru(), vypocet: { ...V }, zdroje: {} })
  expect(g.chyby).toEqual([])
  return g.riadky
}

/** Zákazka C (§2.4): 01 Kompletná rekonštrukcia, 03 Kompletná zdravotechnika, 04 Kompletná elektroinštalácia, 05 Laminát do izieb. */
function zakazkaC(): Rozpocet['moduly'] {
  return [
    modulSPolozkami('stavba-praca', riadkyStartu(definicia01(), prazdnyKonfig(), 'kompletna')),
    modulSPolozkami('zdravotechnika', riadkyStartu(definicia03(), prazdnyKonfig03(), 'kompletna')),
    modulSPolozkami('elektroinstalacia', riadkyStartu(definicia04(), prazdnyKonfig04(), 'kompletna')),
    modulSPolozkami('podlaha', riadkyStartu(definicia05(), prazdnyKonfig05(), 'izby')),
  ]
}

/** Dlaždice, ktorých väzba nad obsahom zákazky platí (poradie krokov) – čo pridá štart „Podľa zákazky“. */
function podlaZakazky(moduly: Rozpocet['moduly']) {
  const obsah = obsahZakazky(rozpocetZModulov(moduly), modulyVazieb(def))
  return def.kroky.flatMap((k) => k.dlazdice).filter((dl) => dl.kZakazke !== undefined && platiVazba(dl.kZakazke, obsah).plati)
}

/** Voľby 18 so zapnutými dlaždicami (predvolené hodiny; `hodiny` = vlastné). */
function konfig18(ids: readonly string[], hodinyDlazdic: Record<string, string> = {}) {
  return konfigTestu(prazdnyKonfig18(), Object.fromEntries(ids.map((id) => [id, [vyskytTestu(`v-${id}`, { kusy: hodinyDlazdic[id] ?? null })]])))
}

describe('definícia 18', () => {
  it('prejde overením bez chýb aj upozornení; zod round-trip; 21 činností v 5 krokoch, každá s väzbou a frázami', () => {
    expect(overDefiniciu(def)).toEqual({ ok: true, definicia: def })
    expect(definiciaSchema.parse(JSON.parse(JSON.stringify(def)))).toEqual(def)
    expect(katalogyDefinicie(def)).toHaveLength(21)
    expect(def.kroky.map((k) => [k.id, k.dlazdice.length, k.sekcia, k.vlastnaPraca])).toEqual([
      ['rozvody', 5, 'Práca', true],
      ['stavba', 5, 'Práca', true],
      ['oknaDvere', 3, 'Práca', true],
      ['nabytok', 5, 'Práca', true],
      ['odovzdanie', 3, 'Práca', true],
    ])
    expect(def.kroky.flatMap((k) => k.dlazdice).every((dl) => dl.kZakazke !== undefined && dl.mj === 'hod' && (dl.frazy?.length ?? 0) > 0)).toBe(true)
    expect(modulyVazieb(def)).toEqual([
      'elektroinstalacia',
      'zdravotechnika',
      'baterie-sanita-obklad-dlazba-radiatory',
      'stavba-praca',
      'podlaha',
      'okna',
      'dvere',
      'vstavany-nabytok',
      'elektrospotrebice',
      'mobiliar',
      'calunenie',
      'svietidla',
    ])
  })
})

describe('zlatá sada 18 (§2.4)', () => {
  it('A „Celá rekonštrukcia ako vo vzore“: 21 riadkov · 52 hod · 1 820,00 € = Excel po riadkoch; kroky 280 / 490 / 210 / 560 / 280 €; profesia v údajoch', () => {
    const p = pridajZoStartu(def, def.rychleStarty.find((s) => s.id === 'vzor')!, prazdnyKonfig18(), [], V, idVyskytov('a'))
    expect(p.preskocene).toEqual([])
    const o = odhad(p.konfig)
    expect([o.pocetRiadkov, o.bezCeny, hodiny(p.konfig), o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([21, 0, '52', '1820.00', '910.00'])
    expect(o.generovanie.riadky.map((r) => [r.predmet, r.mnozstvo]).sort()).toEqual(Object.entries(EXCEL_18).sort())
    expect(o.generovanie.riadky.every((r) => r.rezim === 'inherit' && r.mj === 'hod' && r.sekcia === 'Práca')).toBe(true)
    expect(Object.fromEntries(Object.entries(o.kroky).map(([k, s]) => [k, s.zaokruhlene]))).toEqual({ rozvody: '280.00', stavba: '490.00', oknaDvere: '210.00', nabytok: '560.00', odovzdanie: '280.00' })
    expect(o.generovanie.riadky[0]).toMatchObject({ predmet: 'Koordinácia prác a dohľad pri demontáži elektro zariadení', udaje: { profesia: 'elektrikári' } })
    expect(o.generovanie.riadky.find((r) => r.dlazdica === 'tienenie')?.udaje).toBeUndefined()
  })

  it('A2 pri prirážke zákazky 0,8: 52 × 17,50 × 1,8 = 1 638,00 €; žiadna vlastná prirážka (17,50 × 2 = 35,00)', () => {
    const k = konfig18(vsetky.map((c) => c.id))
    expect(odhad(k, '0.8').predaj.zaokruhlene).toBe('1638.00')
    expect(vsetky.map((c) => CENNIK_18.vlastnaPrirazka(c.polozka)).every((x) => x === null)).toBe(true)
  })

  it('C „Podľa zákazky“ – 01 Kompletná + 03 + 04 + 05 Laminát do izieb: 14 činností · 33 hod · 1 155,00 €', () => {
    const dl = podlaZakazky(zakazkaC())
    expect(dl.map((x) => x.id)).toEqual([
      'demElektro',
      'demVoda',
      'buranie',
      'vyvodyVoda',
      'vyvodyElektro',
      'murovanie',
      'povrchy',
      'nivelizacia',
      'dlazba',
      'podlaha',
      'bezpDvere',
      'finalizacia',
      'finalElektro',
      'odovzdanie',
    ])
    const k = konfig18(dl.map((x) => x.id))
    expect([odhad(k).pocetRiadkov, hodiny(k), odhad(k).predaj.zaokruhlene]).toEqual([14, '33', '1155.00'])
    expect(Object.fromEntries(Object.entries(odhad(k).kroky).map(([kr, s]) => [kr, s.zaokruhlene]))).toEqual({ rozvody: '280.00', stavba: '490.00', oknaDvere: '105.00', odovzdanie: '280.00' })
    // H: Murárske práce 6 hod, Bezpečnostné dvere odobraté → 13 · 32 hod · 1 120,00 €
    const h = konfig18(
      dl.map((x) => x.id).filter((id) => id !== 'bezpDvere'),
      { murovanie: '6' },
    )
    expect([odhad(h).pocetRiadkov, hodiny(h), odhad(h).predaj.zaokruhlene]).toEqual([13, '32', '1120.00'])
  })

  it('D „Podľa zákazky“ – 01 Kúpeľňa + 03 Iba kúpeľňa a WC: 5 činností · 11 hod · 385,00 €', () => {
    const dl = podlaZakazky([
      modulSPolozkami('stavba-praca', riadkyStartu(definicia01(), prazdnyKonfig(), 'kupelna')),
      modulSPolozkami('zdravotechnika', riadkyStartu(definicia03(), prazdnyKonfig03(), 'kupelna')),
    ])
    expect(dl.map((x) => x.id)).toEqual(['demVoda', 'vyvodyVoda', 'dlazba', 'finalizacia', 'odovzdanie'])
    const k = konfig18(dl.map((x) => x.id))
    expect([odhad(k).pocetRiadkov, hodiny(k), odhad(k).predaj.zaokruhlene]).toEqual([5, '11', '385.00'])
  })

  it('E zariadenie (10, 12 – 16 zo vzoru): krok 4 celý + Vypínače a svietidlá + Odovzdanie = 7 · 19 hod · 665,00 €; F prázdna zákazka = Odovzdanie 1 hod · 35,00 €', () => {
    const r = (sekcia: string, ...predmety: string[]): RucnaPolozka[] => predmety.map((predmet) => ({ predmet, sekcia }))
    const dl = podlaZakazky([
      modulSPolozkami('svietidla', [], r('Svietidlá', 'Prisadené stropné – LARISA R 12')),
      modulSPolozkami('drez-bateria-a-vybavenie-kuchyne', [], r('Drez, batéria a vybavenie kuchyne', 'Drez s vaničkou vľavo')),
      modulSPolozkami('vstavany-nabytok', [], r('Stolárske výrobky_výroba, dodanie, montáž', '01_CHODBOVÁ SKRINKA S VEŠANÍM A SEDENÍM', 'Montáž, vynáška a doprava')),
      modulSPolozkami('elektrospotrebice', [], r('Elektrospotrebiče', 'Vstavaná umývačka riadu 45 – Electrolux EEG62310L')),
      modulSPolozkami('calunenie', [], r('Čalúnenie', 'ČALÚNENÉ PANELY - POSTEĽ')),
      modulSPolozkami('mobiliar', [], r('Mobiliár', 'Jedálenský stôl - podnož – Schickeria / Invitation Ø60cm', 'Koľajnice – Kovová koľajnica Giada 2 exkluziv')),
    ])
    expect(dl.map((x) => x.id)).toEqual(['zameranie', 'montazNabytku', 'spotrebice', 'tienenie', 'mobiliar', 'finalElektro', 'odovzdanie'])
    const k = konfig18(dl.map((x) => x.id))
    expect([odhad(k).pocetRiadkov, hodiny(k), odhad(k).predaj.zaokruhlene]).toEqual([7, '19', '665.00'])
    const f = podlaZakazky([])
    expect(f.map((x) => x.id)).toEqual(['odovzdanie'])
    expect(odhad(konfig18(['odovzdanie'])).predaj.zaokruhlene).toBe('35.00')
  })

  it('G doplnenie po pridaní Okien: C + Osádzanie okien = 15 · 35 hod · 1 225,00 € (pribudne iba okná – 2 hod · 70 €)', () => {
    const c = podlaZakazky(zakazkaC()).map((x) => x.id)
    const g = podlaZakazky([...zakazkaC(), modulSPolozkami('okna', [], [{ predmet: 'Plastové okno 3-dielne DESIGN – 6 komorové s trojskolm', sekcia: 'Materiál a montáž', mnozstvo: '2' }])]).map((x) => x.id)
    expect(g.filter((id) => !c.includes(id))).toEqual(['okna'])
    const k = konfig18(g)
    expect([odhad(k).pocetRiadkov, hodiny(k), odhad(k).predaj.zaokruhlene]).toEqual([15, '35', '1225.00'])
    expect(odhad(konfig18(['okna'])).predaj.zaokruhlene).toBe('70.00')
  })
})

describe('štart „Podľa zákazky“ a doplnenie (J-N6-2, J-N6-3)', () => {
  const zakazka = def.rychleStarty.find((s) => s.id === 'zakazka')!
  const obsahZ = (moduly: Rozpocet['moduly']) => obsahZakazky(rozpocetZModulov(moduly), modulyVazieb(def))
  const start = (moduly: Rozpocet['moduly'], k = prazdnyKonfig18()) => pridajZoStartu(def, zakazka, k, [], V, idVyskytov('z'), undefined, undefined, obsahZ(moduly))

  it('C nad 01 Kompletná + 03 + 04 + 05: štart pridá tých istých 14 činností = 33 hod · 1 155,00 €; zdroje „Podľa: …“ v poradí modulov', () => {
    const c = start(zakazkaC())
    expect(c.preskocene).toEqual([])
    expect(Object.keys(c.konfig.dlazdice)).toEqual(podlaZakazky(zakazkaC()).map((x) => x.id))
    expect([odhad(c.konfig).pocetRiadkov, hodiny(c.konfig), odhad(c.konfig).predaj.zaokruhlene]).toEqual([14, '33', '1155.00'])
    expect([...new Set((c.zdroje ?? []).map((z) => z.modul))]).toEqual(['elektroinstalacia', 'zdravotechnika', 'stavba-praca', 'podlaha'])
  })

  it('D 385,00 € · F prázdna zákazka iba Odovzdanie stavby 35,00 € · bez obsahu nepridá nič', () => {
    const d01 = modulSPolozkami('stavba-praca', riadkyStartu(definicia01(), prazdnyKonfig(), 'kupelna'))
    const d03 = modulSPolozkami('zdravotechnika', riadkyStartu(definicia03(), prazdnyKonfig03(), 'kupelna'))
    expect(odhad(start([d01, d03]).konfig).predaj.zaokruhlene).toBe('385.00')
    expect(Object.keys(start([]).konfig.dlazdice)).toEqual(['odovzdanie'])
    expect(odhad(start([]).konfig).predaj.zaokruhlene).toBe('35.00')
    expect(Object.keys(pridajZoStartu(def, zakazka, prazdnyKonfig18(), [], V, idVyskytov('z')).konfig.dlazdice)).toEqual([])
  })

  it('iba pridáva: zapnutá činnosť s vlastnými hodinami ostane (Murárske 6 hod) – H po štarte 13 · 32 hod · 1 120,00 €', () => {
    const k = { definicia: def, miestnosti: [], vypocet: V, noveId: idVyskytov('h'), obsah: obsahZ(zakazkaC()) }
    const c = start(zakazkaC()).konfig
    const mur = c.dlazdice.murovanie!.vyskyty[0]!.id
    let h = nastavKusy(c, 'murovanie', mur, '6')
    h = odoberVyskyt(h, 'bezpDvere', h.dlazdice.bezpDvere!.vyskyty[0]!.id)
    expect([odhad(h).pocetRiadkov, hodiny(h), odhad(h).predaj.zaokruhlene]).toEqual([13, '32', '1120.00'])
    // doplnenie odobratú činnosť nevráti (má stav); štart znova nič nezdvojí, murárske ostanú 6 hod – vráti iba
    // odobraté Bezpečnostné dvere (štart pridá, čo v module nie je)
    expect(doplnPodlaZakazky(k, h).pridane).toEqual([])
    const znova = pridajZoStartu(def, zakazka, h, [], V, idVyskytov('y'), undefined, undefined, k.obsah).konfig
    expect([znova.dlazdice.murovanie?.vyskyty.map((v) => v.kusy), hodiny(znova), odhad(znova).predaj.zaokruhlene]).toEqual([['6'], '35', '1225.00'])
  })

  it('G doplnenie po pridaní Okien: pribudne iba Osádzanie okien (2 hod · 70 €) → 15 · 35 hod · 1 225,00 €', () => {
    const c = start(zakazkaC()).konfig
    const obsah = obsahZ([...zakazkaC(), modulSPolozkami('okna', [], [{ predmet: 'Plastové okno 3-dielne DESIGN – 6 komorové s trojskolm', sekcia: 'Materiál a montáž', mnozstvo: '2' }])])
    const g = doplnPodlaZakazky({ definicia: def, miestnosti: [], vypocet: V, noveId: idVyskytov('g'), obsah }, c)
    expect(g.pridane).toEqual(['okna'])
    expect([odhad(g.konfig).pocetRiadkov, hodiny(g.konfig), odhad(g.konfig).predaj.zaokruhlene]).toEqual([15, '35', '1225.00'])
    expect(doplnPodlaZakazky({ definicia: def, miestnosti: [], vypocet: V, noveId: idVyskytov('g') }, c).pridane).toEqual([])
  })
})

describe('väzby 18 – hraničné prípady (§2.3)', () => {
  const oknaS = (x: Partial<RucnaPolozka> & { zapnuty?: boolean } = {}) =>
    podlaZakazky([modulSPolozkami('okna', [], [{ predmet: 'Plastové okno', sekcia: 'Materiál a montáž', ...x }], x.zapnuty ?? true)]).map((dl) => dl.id)
  it('modul vypnutý, položka mimo súčtu, bez množstva alebo s nulou sa neráta; ručná položka áno', () => {
    expect(oknaS()).toEqual(['okna', 'odovzdanie'])
    expect(oknaS({ zapnuty: false })).toEqual(['odovzdanie'])
    expect(oknaS({ zapocitana: false })).toEqual(['odovzdanie'])
    expect(oknaS({ mnozstvo: null })).toEqual(['odovzdanie'])
    expect(oknaS({ mnozstvo: '0' })).toEqual(['odovzdanie'])
  })

  it('slová väzby: začiatok slova bez diakritiky („Pokládka dlažby“ ↔ dlazb), „okrem“ (demontáž dlažby nie), sekcia (Práce búracie)', () => {
    const z01 = (predmet: string, sekcia = 'Montáž podláh') => podlaZakazky([modulSPolozkami('stavba-praca', [], [{ predmet, sekcia }])]).map((x) => x.id)
    expect(z01('Pokládka dlažby 60 x 60cm')).toEqual(['dlazba', 'finalizacia', 'odovzdanie'])
    expect(z01('Demontáž starej dlažby')).toEqual(['buranie', 'finalizacia', 'odovzdanie'])
    expect(z01('Čokoľvek', 'Práce búracie')).toEqual(['buranie', 'finalizacia', 'odovzdanie'])
    expect(z01('Montáž garniže')).toEqual(['tienenie', 'finalizacia', 'odovzdanie'])
    expect(z01('Montáž stavebného púzdra')).toEqual(['puzdro', 'finalizacia', 'odovzdanie'])
  })

  it('položka bez ceny (iná firma bez položky v cenníku) = dlaždica bez ceny, riadok bez ceny', () => {
    const bez = definiciaRezia18BezPolozky()
    expect(bez.kroky[0]!.dlazdice[0]!.cena).toEqual({ druh: 'ziadna' })
    const o = odhadVolieb({ definicia: bez, konfig: konfigTestu(prazdnyKonfig18(), { demElektro: [vyskytTestu('v')] }), miestnosti: [], vypocet: { ...V }, zdroje: {}, prirazka: '1' })
    expect([o.pocetRiadkov, o.bezCeny, o.generovanie.riadky[0]?.predmet]).toEqual([1, 1, 'Demontáž elektroinštalácie'])
  })
})

/** Definícia 18 nad cenníkom, ktorý nemá položku demontáže elektro. */
function definiciaRezia18BezPolozky(): DefiniciaKonfiguratora {
  const k = CENNIK_18.odkazy()
  return definiciaRezia({ ...k, kat: (nazov, modul) => (nazov === CINNOSTI_18[0]!.cinnosti[0]!.polozka ? null : k.kat(nazov, modul)) })
}
