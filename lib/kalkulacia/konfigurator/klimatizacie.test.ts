/**
 * Generátor nad definíciou 17 Klimatizácie (docs/KONFIGURATOR-KLIMATIZACIE.md §2.3, §2.4): zlatá sada na cent nad
 * `MIESTNOSTI_VZORU_01` so značkou `spalna` pri Spálni (plochy Obývačka 21,84 · Spálňa 13,60 · Detská izba 10,80 m² –
 * pásmo do 25 m² → 2,5 kW) – rýchle štarty, rozpis jednej jednotky po riadkoch (náhrada kontroly Excelu – hárok nemá
 * množstvá ani ceny prác), typické zostavenia (dve trasy, drážka a čerpadielko, kazetová pod strop, na zem, veľká
 * Obývačka 5 kW vo vlastnom výskyte), zákazka bez miestností; hraničné prípady (trasa 0 a desatinná, miestnosť bez
 * rozmerov, zaniknutá miestnosť, vypnutý riadok, staršia zákazka bez `spalna`, zlúčenie dvoch dlaždíc).
 * Čísla = `…/podklady/k17/n2/sumy.mjs` (nezávislý výpočet).
 */
import { describe, expect, it } from 'vitest'
import { d } from '@/lib/kalkulacia/desatinne'
import { idVyskytov, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia17, konfig17, miestnosti17, odkazy17, prazdnyKonfig17, PRIRAZKA_17, vstup17 } from '@/lib/testy/klimatizacie'
import { definiciaKlimatizacie, POLOZKY_17, SEKCIE_17 } from '@/lib/data/jadro/definicie/klimatizacie'
import { pridajKusy, rozmiestniPodlaNavrhu, zmenPodlaPlochy, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { navrhPodlaPlochy } from './kusy'
import { sucetRiadkov } from '../modul'
import type { Miestnost } from '../typy'
import { generujModul, platiStav } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { HodnotaParametra, KonfigModulu, Vyskyt } from './typy'
import { novyVyskyt, pridajZoStartu, startZOdporucania } from './volby'

const def = definicia17()
const odhad = (k: KonfigModulu, m: Miestnost[] = miestnosti17()) => odhadVolieb({ ...vstup17(k, m, def), prirazka: PRIRAZKA_17, sadzbaDph: '0.23' })
const start = (id: string, k: KonfigModulu = prazdnyKonfig17(), m: Miestnost[] = miestnosti17()) =>
  pridajZoStartu(def, def.rychleStarty.find((s) => s.id === id)!, k, m, V, idVyskytov('v'))
/** Súhrn odhadu: počet riadkov, spolu na cent a sumy sekcií materiálu a prác. */
const suhrn = (k: KonfigModulu, m: Miestnost[] = miestnosti17()) => {
  const o = odhad(k, m)
  expect(o.generovanie.chyby).toEqual([])
  const sekcia = (s: string) => sucetRiadkov(o.generovanie.riadky.filter((r) => r.sekcia === s).map((r) => r.konfigKluc), o.modul).zaokruhlene
  return { riadkov: o.pocetRiadkov, bezCeny: o.bezCeny, spolu: o.predaj.zaokruhlene, material: sekcia(SEKCIE_17.material), prace: sekcia(SEKCIE_17.prace) }
}
/** Riadky odhadu: predmet, množstvo, MJ a predaj / MJ na 4 miesta. */
const riadky = (k: KonfigModulu, m: Miestnost[] = miestnosti17()) => {
  const o = odhad(k, m)
  return o.generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.mj, d(o.modul.polozky[r.konfigKluc]!.predajMj!).toFixed(4)])
}
const ZAKLAD = { vykon: 'k25', vonku: 'stena', trasa: '5', vedenie: 'zlab', kondenzat: 'spad' }
const jednotka = (id: string, kusy: Record<string, number>, parametre: Record<string, HodnotaParametra> = {}, x: Partial<Vyskyt> = {}): Vyskyt => ({
  id,
  parametre: { ...ZAKLAD, ...parametre },
  miestnosti: [],
  vlastne: null,
  kusy: null,
  rozmer: null,
  sucasti: {},
  rozmiestnenie: { miestnosti: Object.fromEntries(Object.entries(kusy).map(([kod, n]) => [kod, String(n)])), inde: '0' },
  ...x,
})
const naZaver = { cestovne: [{ id: 'c1', parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {} }], sut: [{ id: 's1', parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {} }] }

describe('zlatá sada 17 – rýchle štarty nad miestnosťami vzoru (§2.4)', () => {
  it('A Obývačka a spálňa: 1 výskyt 2,5 kW (2 ks) + cestovné + suť = 2 254,35 € / 22 (materiál 1 534,29 · práce 720,06)', () => {
    const p = start('obyvackaSpalna')
    expect(p.preskocene).toEqual([])
    expect(p.konfig.dlazdice.klima!.vyskyty.map((v) => [v.parametre.vykon, v.rozmiestnenie])).toEqual([['k25', { miestnosti: { m1: '1', m3: '1' }, inde: '0' }]])
    expect(suhrn(p.konfig)).toEqual({ riadkov: 22, bezCeny: 0, spolu: '2254.35', material: '1534.29', prace: '720.06' })
    expect(odhad(p.konfig).predaj.presne).toBe('2254.351')
    expect(riadky(p.konfig)).toEqual([
      [POLOZKY_17.n25, '2', 'ks', '616.0000'],
      [POLOZKY_17.rura14, '10', 'm', '3.1900'],
      [POLOZKY_17.rura38, '10', 'm', '4.5100'],
      [POLOZKY_17.kladenie, '10', 'm', '13.2000'],
      [POLOZKY_17.hadica16, '10', 'm', '1.0780'],
      [POLOZKY_17.montazKond, '2', 'ks', '16.5000'],
      [POLOZKY_17.zlab, '5', 'ks', '17.1930'],
      [POLOZKY_17.prechod, '2', 'ks', '4.7630'],
      [POLOZKY_17.kryt, '2', 'ks', '2.7500'],
      [POLOZKY_17.koleno, '2', 'ks', '4.4000'],
      [POLOZKY_17.kut, '2', 'ks', '2.7500'],
      [POLOZKY_17.spojka, '4', 'ks', '1.4300'],
      [POLOZKY_17.montazZlabov, '10', 'm', '8.8000'],
      [POLOZKY_17.stena35, '2', 'ks', '19.2500'],
      [POLOZKY_17.hmozdinka, '8', 'ks', '5.5000'],
      [POLOZKY_17.silentbloky, '2', 'bal', '5.5000'],
      [POLOZKY_17.montazVonk, '2', 'ks', '66.0000'],
      [POLOZKY_17.montazVnut, '2', 'ks', '66.0000'],
      [POLOZKY_17.prieraz, '2', 'ks', '9.6800'],
      [POLOZKY_17.tlakova, '2', 'ks', '55.0000'],
      [POLOZKY_17.cestovne, '1', 'ks', '7.7000'],
      [POLOZKY_17.sut, '1', 'ks', '66.0000'],
    ])
    const o = odhad(p.konfig)
    expect([o.dlazdice.klima?.zaokruhlene, o.kroky.zaver?.zaokruhlene]).toEqual(['2180.65', '73.70'])
  })

  it('B Do každej izby (Obývačka, Spálňa, Detská izba – bez kuchyne a mokrých): 3 353,27 € / 22; C Jedna do obývačky: 1 172,62 € / 22', () => {
    const b = start('izby')
    expect(Object.keys(b.konfig.dlazdice.klima!.vyskyty[0]!.rozmiestnenie!.miestnosti)).toEqual(['m1', 'm3', 'm4'])
    expect(suhrn(b.konfig)).toEqual({ riadkov: 22, bezCeny: 0, spolu: '3353.27', material: '2310.03', prace: '1043.24' })
    const c = start('obyvacka')
    expect(suhrn(c.konfig)).toEqual({ riadkov: 22, bezCeny: 0, spolu: '1172.62', material: '775.74', prace: '396.88' })
  })

  it('odhady na kartách „22 položiek · 2 254 € / 3 353 € / 1 173 €“; odporúčanie „Pridať oboje · 73,70 €“ iba s klimatizáciou bez Na záver', () => {
    expect(def.rychleStarty.map((s) => { const o = odhad(start(s.id).konfig); return [o.pocetRiadkov, Math.round(Number(o.predaj.zaokruhlene))] })).toEqual([
      [22, 2254],
      [22, 3353],
      [22, 1173],
    ])
    const o = def.kroky[1]!.odporucania[0]!
    const k = konfig17({ klima: [jednotka('j1', { m1: 1 })] })
    expect(platiStav(def, prazdnyKonfig17(), o.podmienka)).toBe(false)
    expect(platiStav(def, k, o.podmienka)).toBe(true)
    expect(platiStav(def, konfig17({ kazeta: [jednotka('j1', { m1: 1 }, { vykon: 'k35', vedenie: 'podhlad' })] }), o.podmienka)).toBe(true)
    const s = odhad(pridajZoStartu(def, startZOdporucania(o), k, miestnosti17(), V, idVyskytov('o')).konfig)
    expect(s.kroky.zaver?.zaokruhlene).toBe('73.70')
    expect(platiStav(def, konfig17({ klima: [jednotka('j1', { m1: 1 })], ...naZaver }), o.podmienka)).toBe(false)
  })
})

describe('zlatá sada 17 – rozpis jednotky a typické zostavenia (§2.4)', () => {
  it('rozpis 1 jednotky (2,5 kW, na stenu, trasa 5 m, v žľabe, samospádom) po riadkoch: 20 riadkov 1 098,92 € (materiál 775,74 · práce 323,18)', () => {
    const k = konfig17({ klima: [jednotka('j1', { m1: 1 })] })
    expect(suhrn(k)).toEqual({ riadkov: 20, bezCeny: 0, spolu: '1098.92', material: '775.74', prace: '323.18' })
    const g = generujModul(vstup17(k))
    expect(Object.fromEntries(g.riadky.map((r) => [r.predmet, r.mnozstvo]))).toEqual({
      [POLOZKY_17.n25]: '1',
      [POLOZKY_17.rura14]: '5',
      [POLOZKY_17.rura38]: '5',
      [POLOZKY_17.kladenie]: '5',
      [POLOZKY_17.hadica16]: '5',
      [POLOZKY_17.montazKond]: '1',
      [POLOZKY_17.zlab]: '3',
      [POLOZKY_17.prechod]: '1',
      [POLOZKY_17.kryt]: '1',
      [POLOZKY_17.koleno]: '1',
      [POLOZKY_17.kut]: '1',
      [POLOZKY_17.spojka]: '2',
      [POLOZKY_17.montazZlabov]: '5',
      [POLOZKY_17.stena35]: '1',
      [POLOZKY_17.hmozdinka]: '4',
      [POLOZKY_17.silentbloky]: '1',
      [POLOZKY_17.montazVonk]: '1',
      [POLOZKY_17.montazVnut]: '1',
      [POLOZKY_17.prieraz]: '1',
      [POLOZKY_17.tlakova]: '1',
    })
    // násobok parametrom vo výsledku súčasti (veta „5 m – 1 ks × 5 m trasy“)
    expect(g.vyskyty.j1?.sucasti.find((s) => s.id === 'rura14')?.zParametra).toEqual({ parameter: 'trasa', nazov: 'Dĺžka trasy', hodnota: '5', jednotka: 'm' })
  })

  it('T1 Obývačka 3,5 kW trasa 3 m + Spálňa 2,5 kW trasa 8 m v drážke s čerpadielkom + Na záver: 2 303,08 € / 27', () => {
    const k = konfig17({ klima: [jednotka('j1', { m1: 1 }, { vykon: 'k35', trasa: '3' }), jednotka('j2', { m3: 1 }, { trasa: '8', vedenie: 'drazka', kondenzat: 'cerpadlo' })], ...naZaver })
    expect(suhrn(k)).toEqual({ riadkov: 27, bezCeny: 0, spolu: '2303.08', material: '1621.74', prace: '681.34' })
  })

  it('T2 kazetová 3,5 kW Obývačka (nad podhľadom, pod strop, trasa 6 m) + nástenná 2,5 kW Spálňa na zem + Na záver: 2 926,24 € / 24', () => {
    const k = konfig17({
      kazeta: [jednotka('k1', { m1: 1 }, { vykon: 'k35', vonku: 'strop', trasa: '6', vedenie: 'podhlad' })],
      klima: [jednotka('j1', { m3: 1 }, { vonku: 'zem' })],
      ...naZaver,
    })
    expect(suhrn(k)).toEqual({ riadkov: 24, bezCeny: 0, spolu: '2926.24', material: '2236.98', prace: '689.26' })
    // rúra 1/4 a práce oboch dlaždíc sú jeden zlúčený riadok s dvoma časťami
    const g = generujModul(vstup17(k))
    expect(g.riadky.find((r) => r.predmet === POLOZKY_17.rura14)).toMatchObject({ mnozstvo: '11' })
    expect(g.riadky.find((r) => r.predmet === POLOZKY_17.rura14)?.zlozenie?.map((c) => [c.dlazdica, c.mnozstvo])).toEqual([
      ['klima', '5'],
      ['kazeta', '6'],
    ])
  })

  it('T3 štart „Do každej izby“ s Obývačkou 7 × 6 m (42 m² → 5 kW): výskyty 5 kW {Obývačka} a 2,5 kW {Spálňa, Detská izba} – 3 758,40 € / 25', () => {
    const m = miestnosti17().map((x) => (x.kod === 'm1' ? { ...x, dlzka: '7', sirka: '6' } : x))
    const p = start('izby', prazdnyKonfig17(), m)
    expect(
      p.konfig.dlazdice.klima!.vyskyty.map((v) => [v.parametre.vykon, Object.keys(v.rozmiestnenie!.miestnosti)]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    ).toEqual([
      ['k25', ['m3', 'm4']],
      ['k5', ['m1']],
    ])
    expect(suhrn(p.konfig, m)).toEqual({ riadkov: 25, bezCeny: 0, spolu: '3758.40', material: '2715.16', prace: '1043.24' })
  })

  it('Z0 zákazka bez miestností: ťuk na Klimatizáciu = 1 kus „Inde“ s predvoleným výkonom 3,5 kW – 1 186,92 € / 20; štarty nepridajú nič (vety)', () => {
    const dl = def.kroky[0]!.dlazdice[0]!
    const v = novyVyskyt(def, dl, prazdnyKonfig17(), [], V, { id: 'n1', prvy: true })
    expect(v).toMatchObject({ parametre: { vykon: 'k35', vonku: 'stena', trasa: '5', vedenie: 'zlab', kondenzat: 'spad' }, rozmiestnenie: { miestnosti: {}, inde: '1' } })
    expect(suhrn(konfig17({ klima: [v] }), [])).toMatchObject({ riadkov: 20, spolu: '1186.92', material: '863.74', prace: '323.18' })
    for (const s of def.rychleStarty) expect(start(s.id, prazdnyKonfig17(), []).pridane).toEqual([])
    expect(def.rychleStarty.map((s) => s.bezMiesta)).toEqual(['Zákazka nemá obývačku ani spálňu.', 'Zákazka nemá izby.', 'Zákazka nemá obývačku.'])
  })

  it('ceny čipov výkonu = predaj súpravy: nástenná 616 · 704 · 1 012 €, kazetová 1 375 · 1 705 €; kazetová pri predvolených voľbách 1 745,76 € / 13', () => {
    const predaj = (k: KonfigModulu, polozka: string) => {
      const o = odhad(k)
      const r = o.generovanie.riadky.find((x) => x.predmet === polozka)!
      return d(o.modul.polozky[r.konfigKluc]!.predajMj!).toFixed(2)
    }
    expect([
      predaj(konfig17({ klima: [jednotka('j', { m1: 1 }, { vykon: 'k25' })] }), POLOZKY_17.n25),
      predaj(konfig17({ klima: [jednotka('j', { m1: 1 }, { vykon: 'k35' })] }), POLOZKY_17.n35),
      predaj(konfig17({ klima: [jednotka('j', { m1: 1 }, { vykon: 'k5' })] }), POLOZKY_17.n50),
      predaj(konfig17({ kazeta: [jednotka('j', { m1: 1 }, { vykon: 'k35', vedenie: 'podhlad' })] }), POLOZKY_17.k35),
      predaj(konfig17({ kazeta: [jednotka('j', { m1: 1 }, { vykon: 'k5', vedenie: 'podhlad' })] }), POLOZKY_17.k50),
    ]).toEqual(['616.00', '704.00', '1012.00', '1375.00', '1705.00'])
    const kaz = novyVyskyt(def, def.kroky[0]!.dlazdice[1]!, prazdnyKonfig17(), miestnosti17(), V, { id: 'k', prvy: true })
    expect(kaz).toMatchObject({ parametre: { vykon: 'k35', vonku: 'stena', trasa: '5', vedenie: 'podhlad' }, rozmiestnenie: { miestnosti: { m1: '1' }, inde: '0' } })
    expect(suhrn(konfig17({ kazeta: [kaz] }))).toMatchObject({ riadkov: 13, spolu: '1745.76', material: '1466.58', prace: '279.18' })
  })
})

describe('hraničné prípady 17 (§2.3)', () => {
  it('výkon podľa plochy pri ťuku: Obývačka 21,84 m² → 2,5 kW, 6 × 5,5 = 33 m² → 3,5 kW (hranica vrátane), 42 m² → 5 kW, bez rozmerov → predvolený 3,5 kW', () => {
    const dl = def.kroky[0]!.dlazdice[0]!
    const vykon = (m: Miestnost[]) => novyVyskyt(def, dl, prazdnyKonfig17(), m, V, { id: 'n', prvy: true }).parametre.vykon
    const s = (dlzka: string | null, sirka: string | null) => miestnosti17().map((x) => (x.kod === 'm1' ? { ...x, dlzka, sirka } : x))
    expect([vykon(miestnosti17()), vykon(s('6', '5.5')), vykon(s('7', '6')), vykon(s(null, null))]).toEqual(['k25', 'k35', 'k5', 'k35'])
  })

  it('miesto prvého kusu: Obývačka → Spálňa (`spalna`) → izba bez kuchyne a mokrých → „Inde“; kazetová obývačka → izba bez mokrých', () => {
    const [klima, kazeta] = def.kroky[0]!.dlazdice as [(typeof def.kroky)[0]['dlazdice'][0], (typeof def.kroky)[0]['dlazdice'][0]]
    const miesto = (dl: typeof klima, m: Miestnost[]) => novyVyskyt(def, dl, prazdnyKonfig17(), m, V, { id: 'n', prvy: true }).rozmiestnenie
    const bez = (...nazvy: string[]) => miestnosti17().filter((x) => !nazvy.includes(x.nazov))
    expect(miesto(klima, bez('Obývačka'))?.miestnosti).toEqual({ m3: '1' })
    expect(miesto(klima, bez('Obývačka', 'Spálňa'))?.miestnosti).toEqual({ m4: '1' })
    expect(miesto(klima, bez('Obývačka', 'Spálňa', 'Detská izba'))).toEqual({ miestnosti: {}, inde: '1' })
    expect(miesto(kazeta, bez('Obývačka'))?.miestnosti).toEqual({ m2: '1' })
  })

  it('staršia zákazka (Spálňa bez `spalna`): štart „Obývačka a spálňa“ dá iba Obývačku', () => {
    const p = start('obyvackaSpalna', prazdnyKonfig17(), miestnostiVzoru())
    expect(Object.keys(p.konfig.dlazdice.klima!.vyskyty[0]!.rozmiestnenie!.miestnosti)).toEqual(['m1'])
  })

  it('trasa 0 = žiadne rúry, kladenie, hadica, žľaby ani montáž žľabov; trasa 5,5 m pri 2 ks = 11 m a ⌈11 ÷ 2⌉ = 6 žľabov', () => {
    const nula = generujModul(vstup17(konfig17({ klima: [jednotka('j', { m1: 1 }, { trasa: '0' })] }))).riadky.map((r) => r.predmet)
    for (const p of [POLOZKY_17.rura14, POLOZKY_17.rura38, POLOZKY_17.kladenie, POLOZKY_17.hadica16, POLOZKY_17.zlab, POLOZKY_17.montazZlabov]) expect(nula).not.toContain(p)
    expect(nula).toHaveLength(14)
    const g = generujModul(vstup17(konfig17({ klima: [jednotka('j', { m1: 1, m3: 1 }, { trasa: '5.5' })] })))
    const q = (p: string) => g.riadky.find((r) => r.predmet === p)?.mnozstvo
    expect([q(POLOZKY_17.rura14), q(POLOZKY_17.zlab), q(POLOZKY_17.spojka)]).toEqual(['11', '6', '4'])
  })

  it('zaniknutá miestnosť: kusy pod „Inde“, suma sa nemení; vypnutá jednotka (klient si ju kupuje): riadok súpravy nevznikne, ostatné áno', () => {
    const k = konfig17({ klima: [jednotka('j', { m99: 1 })] })
    expect(suhrn(k).spolu).toBe('1098.92')
    const bez = konfig17({ klima: [jednotka('j', { m1: 1 }, {}, { sucasti: { jednotka: { zapnuta: false } } })] })
    expect(suhrn(bez)).toMatchObject({ riadkov: 19, spolu: '482.92' })
  })

  it('položka bez ceny (seed ju nenašiel): riadok bez ceny, ostatné ceny ostávajú', () => {
    const bez = definiciaKlimatizacie(odkazy17([POLOZKY_17.kladenie]))
    const o = odhadVolieb({ ...vstup17(konfig17({ klima: [jednotka('j', { m1: 1 })] }), miestnosti17(), bez), prirazka: PRIRAZKA_17 })
    expect([o.pocetRiadkov, o.bezCeny]).toEqual([20, 1])
    expect(o.generovanie.riadky.find((r) => r.katalogPolozkaId === null)).toMatchObject({ predmet: POLOZKY_17.kladenie, mnozstvo: '5', nakupMj: null })
  })

  it('„Ešte sa hodí“: vonkajší roh a uhly žľabu sa zapnú ako súčasti; pri drážke sa neuplatnia (žľab nie je)', () => {
    const k = konfig17({ klima: [jednotka('j', { m1: 1 }, {}, { sucasti: { roh: { zapnuta: true }, uholL: { zapnuta: true } } })] })
    expect(riadky(k).map((r) => r[0])).toEqual(expect.arrayContaining([POLOZKY_17.roh, POLOZKY_17.uholL]))
    const g = generujModul(vstup17(konfig17({ klima: [jednotka('j', { m1: 1 }, { vedenie: 'drazka' })] })))
    expect(g.vyskyty.j?.sucasti.filter((s) => ['roh', 'uholL', 'uholP'].includes(s.id)).map((s) => s.uplatnena)).toEqual([false, false, false])
  })
})

describe('výkon podľa plochy v akciách nad definíciou 17 (J-N2-2, J-N2-5 zúžené – K9)', () => {
  const velka = () => miestnosti17().map((x) => (x.kod === 'm1' ? { ...x, dlzka: '7', sirka: '6' } : x))
  const kontext = (m: Miestnost[] = miestnosti17()): KontextAkcie => ({ definicia: def, miestnosti: m, vypocet: V, noveId: idVyskytov('a') })
  const vykony = (k: KonfigModulu) => k.dlazdice.klima!.vyskyty.map((v) => [v.parametre.vykon, Object.keys(v.rozmiestnenie!.miestnosti)])

  it('návrh „Do každej izby · 3“ z kusu v Obývačke pridá Spálňu a Detskú izbu (nie kuchyňu ani mokré); pri 42 m² Obývačke ide 2,5 kW do vlastného výskytu', () => {
    const k = konfig17({ klima: [jednotka('j1', { m1: 1 })] })
    expect(vykony(rozmiestniPodlaNavrhu(kontext(), k, 'klima', 'j1'))).toEqual([['k25', ['m1', 'm3', 'm4']]])
    const k5 = konfig17({ klima: [jednotka('j1', { m1: 1 }, { vykon: 'k5' })] })
    expect(vykony(rozmiestniPodlaNavrhu(kontext(velka()), k5, 'klima', 'j1'))).toEqual([
      ['k5', ['m1']],
      ['k25', ['m3', 'm4']],
    ])
  })

  it('„pridaj klimatizáciu“ do 3 miestností z 2 pásiem = 2 výskyty; so zadaným výkonom bez rozdelenia', () => {
    const r = pridajKusy(kontext(velka()), prazdnyKonfig17(), 'klima', { miestnosti: ['m1', 'm3', 'm4'] })
    expect(r.ok && vykony(r.konfig).sort((a, b) => String(a[0]).localeCompare(String(b[0])))).toEqual([
      ['k25', ['m3', 'm4']],
      ['k5', ['m1']],
    ])
    const z = pridajKusy(kontext(velka()), prazdnyKonfig17(), 'klima', { miestnosti: ['m1', 'm3'], volby: { vykon: 'k35' } })
    expect(z.ok && vykony(z.konfig)).toEqual([['k35', ['m1', 'm3']]])
  })

  it('nesúlad s plochou: veta a čip „Zmeniť na do 5 kW“ (všetky miestnosti výskytu v jednom inom pásme); zmiešané pásma bez čipu', () => {
    const k = konfig17({ klima: [jednotka('j1', { m1: 1 })] })
    const dl = def.kroky[0]!.dlazdice[0]!
    expect(navrhPodlaPlochy(dl, k.dlazdice.klima!.vyskyty[0]!, velka(), V)).toEqual({ parameter: 'vykon', aktualna: 'k25', volba: 'k5', miestnosti: [{ kod: 'm1', nazov: 'Obývačka', plocha: '42' }] })
    expect(vykony(zmenPodlaPlochy(kontext(velka()), k, 'klima', 'j1'))).toEqual([['k5', ['m1']]])
    expect(navrhPodlaPlochy(dl, k.dlazdice.klima!.vyskyty[0]!, miestnosti17(), V)).toBeNull()
    expect(navrhPodlaPlochy(dl, jednotka('j2', { m1: 1, m3: 1 }), velka(), V)).toBeNull()
  })
})
