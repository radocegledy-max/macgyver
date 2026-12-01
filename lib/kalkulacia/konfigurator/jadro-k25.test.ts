/**
 * Jadro kola k25 (docs/KOLO-K25.md R3 – R7) na číslach zadávateľa (K25 ukážka, vypocty.txt): spotreba × číslo pri
 * práci s rozsahom, riadok v jednotke spotreby z celých balení, raster SDK stropu z rozmerov miestnosti, cena z cenníka
 * dodávateľa ako nákup, „vychádza X € na m²“, pásma objemu a výkonu (objem × W na m³).
 */
import { describe, expect, it } from 'vitest'
import { vypocitajPolozku } from '@/lib/kalkulacia'
import type { Miestnost } from '@/lib/kalkulacia/typy'
import {
  DEFINICIA_K25_01_ID,
  DEFINICIA_K25_02_ID,
  DEFINICIA_K25_03_ID,
  definiciaK25Kurenie,
  definiciaK25Material,
  definiciaK25Prace,
  KATALOG_K25,
  konfigK25,
  obyvackaK25,
  snimkaK25,
  spotrebaK25,
  vstupK25Kurenie,
  vstupK25Material,
  vyskytK25,
} from '@/lib/testy/jadro-k25'
import { cenaZCennika, nasaCena, poliaCeny } from './ceny'
import { hodnotaPasma, navrhPodlaPlochy, skupinyPodlaPlochy, volbaPodlaPlochy, vykonNaM3Modulu } from './kusy'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V, velicinyMiestnosti } from './miestnosti'
import { generujModul, polozkaZRiadku } from './generuj'
import { rasterMiestnosti, sumaNaJednotku, sumaSkupinyNaJednotku, vypocetSpotreby, zakladSpotreby } from './praca'
import { cislaMimoRozsahu, mimoRozsahu } from './rozsah'
import { hodnotyVyskytu } from './podmienky'
import { d } from '../desatinne'
import type { GenerovanyRiadok, KonfigModulu, ParameterCeny, PravidloSpotreby, VolbaPodlaPlochy, Vyskyt, VyskytPrace, ZakladSpotreby } from './typy'
import { novyVyskyt } from './volby'

const PRIRAZKA = '0.1'
const prace01 = (x: Partial<Record<'poter' | 'nivelacia' | 'sdk', Vyskyt[]>>) => konfigK25(DEFINICIA_K25_01_ID, x)
const obyv = (id: string, parametre: Record<string, string> = {}, x: Partial<Vyskyt> = {}) => vyskytK25(id, { miestnosti: ['obyv'], parametre, ...x })
const material = (k01: KonfigModulu, miestnosti: Miestnost[] = [obyvackaK25()], definicia = definiciaK25Material()) =>
  generujModul(vstupK25Material(konfigK25(DEFINICIA_K25_02_ID, { 'mat-poter': [vyskytK25('g1')], 'mat-nivelacia': [vyskytK25('g2')], 'mat-sdk': [vyskytK25('g3')] }), k01, miestnosti, definicia))
const riadok = (rr: readonly GenerovanyRiadok[], kluc: string) => rr.find((r) => r.konfigKluc === kluc) as GenerovanyRiadok
/** Engine nad riadkom (predaj / MJ, riadok, náklad) pri prirážke 10 %. */
const engine = (r: GenerovanyRiadok, prirazka = PRIRAZKA) => vypocitajPolozku(polozkaZRiadku(r, { id: 'p', sekciaId: 's', poradie: 0 }), { prirazkaModulu: prirazka, vymery: null })

describe('spotreba × číslo pri práci (R5)', () => {
  it('poter 20 m² × 20 kg × 5 cm = 2 000 kg + 10 % → 88 vriec; nivelačka 20 m² × 1,7 kg × 3 mm → 5 vriec', () => {
    const g = material(prace01({ poter: [obyv('p1', { hrubka: '5' })], nivelacia: [obyv('n1')] }))
    expect(g.chyby).toEqual([])
    expect([riadok(g.riadky, 'g1:estrich').mnozstvo, riadok(g.riadky, 'g1:estrich').mj, riadok(g.riadky, 'g1:estrich').predmet]).toEqual(['88', 'vrece', 'Baumit Estrich – poter'])
    const v = g.vyskyty.g1!.sucasti[0]!.vypocet!
    expect([v.potreba, v.rezerva, v.sRezervou, v.balenie, v.mnozstvo]).toEqual(['2000', '10', '2200', '25', '88'])
    expect(v.prispevky[0]).toMatchObject({ zaklad: '20', jednotkaZakladu: 'm²', nasobky: [{ hodnota: '5', popis: 'cm' }], potreba: '2000', poznamka: null })
    expect('mimoRozsahu' in v.prispevky[0]!.nasobky[0]!).toBe(false)
    expect('balenia' in v).toBe(false)
    // nivelačka: predvolená hrúbka 3 mm (102 kg + 10 % = 112,2 kg → 5 vriec)
    expect(g.vyskyty.g2!.sucasti[0]!.vypocet).toMatchObject({ potreba: '102', sRezervou: '112.2', mnozstvo: '5' })
  })

  it('iná hrúbka: 6 cm → 106 vriec, 4,5 cm → 80 vriec; mimo rozsahu 10 cm sa ráta (176 vriec) s príznakom', () => {
    const pocet = (h: string) => riadok(material(prace01({ poter: [obyv('p1', { hrubka: h })] })).riadky, 'g1:estrich').mnozstvo
    expect([pocet('6'), pocet('4.5'), pocet('10')]).toEqual(['106', '80', '176'])
    const mimo = material(prace01({ poter: [obyv('p1', { hrubka: '10' })] })).vyskyty.g1!.sucasti[0]!.vypocet!.prispevky[0]!
    expect(mimo.nasobky).toEqual([{ hodnota: '10', popis: 'cm', mimoRozsahu: true }])
    expect(mimo.poznamka).toBeNull()
  })

  it('výskyt práce bez číselného parametra = príspevok 0 a poznámka bezHodnoty', () => {
    const def = definiciaK25Material()
    const p = def.kroky[0]!.dlazdice[0]!.sucasti[0]!.mnozstvo as PravidloSpotreby
    p.nasobky = [{ druh: 'cisloPrace', parameter: 'neexistuje', jednotka: 'cm' }]
    const g = material(prace01({ poter: [obyv('p1')] }), [obyvackaK25()], def)
    expect(g.vyskyty.g1!.sucasti[0]!.vypocet!.prispevky[0]).toMatchObject({ potreba: '0', nasobky: [], poznamka: 'bezHodnoty' })
    expect(g.riadky.some((r) => r.konfigKluc === 'g1:estrich')).toBe(false)
  })

  it('práca pozná čísla mimo rozsahu (VyskytPrace.mimoRozsahu iba keď nejaké je)', () => {
    const dl = definiciaK25Prace().kroky[0]!.dlazdice[0]!
    const k = prace01({})
    expect(cislaMimoRozsahu(dl, hodnotyVyskytu(k, dl, { parametre: { hrubka: '10' } }))).toEqual([{ parameter: 'hrubka', nazov: 'Hrúbka', hodnota: '10', jednotka: 'cm', min: '3', max: '8' }])
    expect(cislaMimoRozsahu(dl, hodnotyVyskytu(k, dl, { parametre: { hrubka: '8' } }))).toEqual([])
  })
})

describe('rozsah čísla', () => {
  it('pod najmenej, nad najviac, bez rozsahu nikdy', () => {
    expect(mimoRozsahu({ min: '3', max: '8' }, '2.9')).toBe(true)
    expect(mimoRozsahu({ min: '3', max: '8' }, '8.01')).toBe(true)
    expect(mimoRozsahu({ min: '3', max: '8' }, '3')).toBe(false)
    expect(mimoRozsahu({ min: '3' }, '300')).toBe(false)
    expect(mimoRozsahu({ max: '8' }, '0')).toBe(false)
    expect(mimoRozsahu({}, '1000')).toBe(false)
  })

  it('iba viditeľný číselný parameter s rozsahom a s hodnotou', () => {
    const dl = {
      parametre: [
        { typ: 'prepinac' as const, id: 'aj', nazov: 'Aj', podmienka: null, kratko: 'aj' },
        { typ: 'cislo' as const, id: 'a', nazov: 'A', podmienka: { parameter: 'aj', zapnuty: true }, jednotka: 'cm', predvolene: '5', popis: '', min: '3', max: '8' },
        { typ: 'cislo' as const, id: 'b', nazov: 'B', podmienka: null, jednotka: 'mm', predvolene: '5', popis: '' },
        { typ: 'cislo' as const, id: 'c', nazov: 'C', podmienka: null, jednotka: 'mm', predvolene: '5', popis: '', max: '8' },
      ],
    }
    const h = (aj: boolean) => ({ aj: { typ: 'prepinac' as const, hodnota: aj }, a: { typ: 'cislo' as const, hodnota: '10' }, b: { typ: 'cislo' as const, hodnota: '99' } })
    // skrytý parameter a sa neráta, b nemá rozsah, c nemá hodnotu
    expect(cislaMimoRozsahu(dl, h(false))).toEqual([])
    expect(cislaMimoRozsahu(dl, h(true)).map((x) => [x.parameter, x.min, x.max])).toEqual([['a', '3', '8']])
    expect(cislaMimoRozsahu({ parametre: [dl.parametre[3]!] }, { c: { typ: 'cislo', hodnota: '9' } })).toEqual([{ parameter: 'c', nazov: 'C', hodnota: '9', jednotka: 'mm', min: null, max: '8' }])
    const iba = { ...dl.parametre[3]!, max: undefined, min: '3' }
    expect(cislaMimoRozsahu({ parametre: [iba] }, { c: { typ: 'cislo', hodnota: '1' } })).toEqual([{ parameter: 'c', nazov: 'C', hodnota: '1', jednotka: 'mm', min: '3', max: null }])
  })
})

describe('SDK strop: raster a riadok v jednotke spotreby (R4, R6)', () => {
  it('5 × 4 m: UD 18 bm = 6 profilov, páska 1 rolka, hlavné CD 48 bm, priečne 28 bm, závesy 42 ks, platne 10', () => {
    const g = material(prace01({ sdk: [obyv('s1')] }))
    expect(g.chyby).toEqual([])
    expect(g.riadky.filter((r) => r.vyskyt === 'g3').map((r) => [r.sucast, r.mnozstvo, r.mj])).toEqual([
      ['ud', '18', 'bm'],
      ['paska', '1', 'rol'],
      ['cd-hlavne', '48', 'bm'],
      ['cd-priecne', '28', 'bm'],
      ['zavesy', '42', 'ks'],
      ['platne', '10', 'platňa'],
    ])
    const s = (id: string) => g.vyskyty.g3!.sucasti.find((x) => x.id === id)!.vypocet!
    expect([s('ud').balenia, s('ud').mnozstvo, s('cd-hlavne').balenia, s('cd-priecne').balenia]).toEqual(['6', '18', '12', '7'])
    expect('balenia' in s('paska')).toBe(false)
    expect(s('cd-hlavne').prispevky[0]!.raster).toEqual([{ kod: 'obyv', nazov: 'Obývačka', bezRozmeru: false, pozdlz: '5', cez: '4', rady: '9', dlzka: '45', naRad: null, body: null, hodnota: '45' }])
    expect(s('cd-priecne').prispevky[0]!.raster![0]).toMatchObject({ pozdlz: '4', cez: '5', rady: '7', dlzka: '28' })
    expect(s('zavesy').prispevky[0]!).toMatchObject({ zaklad: '42', jednotkaZakladu: 'ks', raster: [{ rady: '7', naRad: '6', body: '42', hodnota: '42' }] })
    expect('raster' in s('ud').prispevky[0]!).toBe(false)
  })

  it('pozdĺž kratšej strany: hlavné 11 radov × 4 m = 44 m → 11 profilov; priečne 6 × 5 m = 30 m → 32 bm; závesy 42', () => {
    const z = (smer: 'dlhsia' | 'kratsia', rozostup: string, meria: 'dlzka' | 'rady' | 'body' = 'dlzka') =>
      ({ druh: 'raster', smer, rozostup, odSteny: '0.1', meria, ...(meria === 'body' ? { rozostupBodov: '0.8' } : {}) }) as Extract<ZakladSpotreby, { druh: 'raster' }>
    const k = { miestnosti: new Map([['obyv', obyvackaK25()]]), veliciny: new Map() }
    expect(rasterMiestnosti(z('kratsia', '0.5'), 'obyv', k)).toMatchObject({ rady: '11', dlzka: '44', hodnota: '44' })
    expect(rasterMiestnosti(z('dlhsia', '0.8'), 'obyv', k)).toMatchObject({ rady: '6', dlzka: '30' })
    expect(rasterMiestnosti(z('dlhsia', '0.8', 'body'), 'obyv', k)).toMatchObject({ rady: '6', body: '42' })
    expect(rasterMiestnosti(z('dlhsia', '0.5', 'rady'), 'obyv', k)).toMatchObject({ rady: '9', hodnota: '9', body: null })
  })

  it('štvorcová miestnosť: smer je jedno; malá miestnosť má aspoň 1 rad a 1 bod na rad', () => {
    const z = (smer: 'dlhsia' | 'kratsia') => ({ druh: 'raster', smer, rozostup: '0.5', odSteny: '0.1', meria: 'body', rozostupBodov: '0.8' }) as const
    const stvorec = { miestnosti: new Map([['m', obyvackaK25({ kod: 'm', dlzka: '4', sirka: '4' })]]), veliciny: new Map() }
    expect(rasterMiestnosti(z('dlhsia'), 'm', stvorec)).toEqual(rasterMiestnosti(z('kratsia'), 'm', stvorec))
    expect(rasterMiestnosti(z('dlhsia'), 'm', stvorec)).toMatchObject({ rady: '9', body: '54' })
    const mala = { miestnosti: new Map([['m', obyvackaK25({ kod: 'm', dlzka: '0.1', sirka: '0.05' })]]), veliciny: new Map() }
    expect(rasterMiestnosti(z('dlhsia'), 'm', mala)).toMatchObject({ rady: '1', body: '1' })
  })

  it('miestnosť bez rozmeru, neznáma miestnosť, chýbajúce rozmery v kontexte = 0 a poznámka; vlastné množstvo práce', () => {
    const bez = material(prace01({ sdk: [obyv('s1')] }), [obyvackaK25({ dlzka: null })]).vyskyty.g3!.sucasti.find((x) => x.id === 'cd-hlavne')!
    expect(bez.vypocet!.prispevky[0]).toMatchObject({ zaklad: '0', poznamka: 'bezRozmeru', raster: [{ bezRozmeru: true, rady: '0', hodnota: '0', body: null }] })
    expect(bez.mnozstvo).toBe('0')
    const z = { druh: 'raster', smer: 'dlhsia', rozostup: '0.8', odSteny: '0.1', meria: 'body', rozostupBodov: '0.8' } as const
    expect(rasterMiestnosti(z, 'iny', { veliciny: new Map() })).toMatchObject({ nazov: 'iny', bezRozmeru: true, body: '0' })
    expect(rasterMiestnosti(z, 'obyv', { veliciny: new Map([['obyv', velicinyMiestnosti(obyvackaK25(), V)]]) })).toMatchObject({ nazov: 'Obývačka', bezRozmeru: true })
    const vlastne = material(prace01({ sdk: [obyv('s1', {}, { miestnosti: [], vlastne: '30' })] })).vyskyty.g3!.sucasti.find((x) => x.id === 'zavesy')!
    expect(vlastne.vypocet!.prispevky[0]).toMatchObject({ zaklad: '0', poznamka: 'bezMiestnosti', raster: [] })
  })

  it('dve miestnosti sa sčítajú; jedna bez rozmeru nevadí (poznámka iba keď sú všetky bez rozmeru)', () => {
    const spalna = obyvackaK25({ kod: 'spal', nazov: 'Spálňa', poradie: 2, dlzka: '4', sirka: '3' })
    const kuchyna = obyvackaK25({ kod: 'kuch', nazov: 'Kuchyňa', poradie: 3, dlzka: null })
    const g = material(prace01({ sdk: [obyv('s1', {}, { miestnosti: ['obyv', 'spal', 'kuch'] })] }), [obyvackaK25(), spalna, kuchyna])
    const p = g.vyskyty.g3!.sucasti.find((x) => x.id === 'cd-hlavne')!.vypocet!
    // spálňa: (3 − 0,2) ÷ 0,5 = 5,6 → 6 + 1 = 7 radov × 4 m = 28 m; spolu 45 + 28 = 73 m → 19 profilov = 76 bm
    expect([p.prispevky[0]!.zaklad, p.prispevky[0]!.poznamka, p.balenia, p.mnozstvo]).toEqual(['73', null, '19', '76'])
    expect(p.prispevky[0]!.raster!.map((x) => [x.nazov, x.rady, x.hodnota, x.bezRozmeru])).toEqual([
      ['Obývačka', '9', '45', false],
      ['Spálňa', '7', '28', false],
      ['Kuchyňa', '0', '0', true],
    ])
  })

  it('riadok v jednotke: za každý výskyt (zaVyskyt) aj bez rezervy; bez balenia zostáva v jednotke', () => {
    const k = { veliciny: new Map([['obyv', velicinyMiestnosti(obyvackaK25(), V)]]), vypocet: V, rezerva: '10', variant: null, prepis: null, mj: 'bm' }
    const v = (id: string): VyskytPrace => ({ vyskyt: id, mnozstvo: '20', mj: 'm²', kratko: id, dlzka: null, miestnosti: ['obyv'], vlastne: false, hodnoty: {}, sucasti: new Set() })
    const p = spotrebaK25({ zaklad: { druh: 'miestnosti', velicina: 'obvod', vyber: null }, spotreba: '1', jednotka: 'm', balenie: '4', riadokV: 'jednotke', zaVyskyt: true, rezerva: true })
    // 18 m + 10 % = 19,8 → 5 profilov za výskyt, 2 výskyty = 10 profilov = 40 bm
    expect(vypocetSpotreby(p, [v('a'), v('b')], k)).toMatchObject({ balenia: '10', mnozstvo: '40' })
    // bez balenia `riadokV` neráta (overDefiniciu ho nepustí) – množstvo v jednotke
    expect(vypocetSpotreby({ ...p, balenie: null, zaVyskyt: false }, [v('a')], k)).toMatchObject({ mnozstvo: '19.8' })
    expect('balenia' in vypocetSpotreby({ ...p, balenie: null, zaVyskyt: false }, [v('a')], k)).toBe(false)
  })
})

describe('cena z cenníka dodávateľa ako nákup (R3)', () => {
  it('poter: cenník 3,3333 − 10 % = naša 3,0000, predaj 3,30 € (+ 10 %), 88 vriec = 290,40 €', () => {
    const g = material(prace01({ poter: [obyv('p1', { hrubka: '5' })], nivelacia: [obyv('n1')] }))
    const r = riadok(g.riadky, 'g1:estrich')
    expect([r.rezim, r.nakupMj, r.cennikovaCena, r.rabat]).toEqual(['inherit', '3', null, null])
    const e = engine(r)
    expect([e.predajMj, e.predaj, e.nakup, e.zisk]).toEqual(['3.3', '290.4', '264', '26.4'])
    // nivelačka 11,5366 − 10 % = 10,3829 → predaj 11,42119; 5 vriec = 57,10595
    const n = engine(riadok(g.riadky, 'g2:nivelacka'))
    expect([riadok(g.riadky, 'g2:nivelacka').nakupMj, n.predajMj, n.predaj]).toEqual(['10.3829', '11.42119', '57.10595'])
    // prirážka 20 %: 3,60 €, 88 × = 316,80 €
    expect(engine(r, '0.2').predaj).toBe('316.8')
  })

  it('bez poľa ostáva režim list (predaj = cenník, zisk = rabat); položka bez cenníkovej ceny ako doteraz', () => {
    const def = definiciaK25Material()
    delete def.cennikAkoNakup
    const g = material(prace01({ poter: [obyv('p1')], sdk: [obyv('s1')] }), [obyvackaK25()], def)
    const r = riadok(g.riadky, 'g1:estrich')
    expect([r.rezim, r.nakupMj, r.cennikovaCena, r.rabat]).toEqual(['list', null, '3.3333', '0.1'])
    expect(riadok(g.riadky, 'g3:ud')).toMatchObject({ rezim: 'inherit', nakupMj: '1', cennikovaCena: null })
    expect(riadok(material(prace01({ sdk: [obyv('s1')] })).riadky, 'g3:ud')).toMatchObject({ rezim: 'inherit', nakupMj: '1' })
  })

  it('cenaZCennika, nasaCena, poliaCeny s koeficientom a prepisom', () => {
    const s = snimkaK25()[KATALOG_K25.estrich]
    expect(cenaZCennika(s, null, { cennikAkoNakup: true })).toEqual({ cennik: '3.3333', rabat: '0.1', nasa: '3' })
    expect(cenaZCennika(s, null, true)).toBeNull()
    expect(cenaZCennika(s, null, {})).toBeNull()
    expect(cenaZCennika(s, { predajMj: '5', nakupMj: null }, { cennikAkoNakup: true })).toBeNull()
    expect(cenaZCennika(snimkaK25()[KATALOG_K25.ud], null, { cennikAkoNakup: true })).toBeNull()
    expect(cenaZCennika(undefined, null, { cennikAkoNakup: true })).toBeNull()
    expect(cenaZCennika({ ...s!, rabat: null }, null, { cennikAkoNakup: true })).toEqual({ cennik: '3.3333', rabat: '0', nasa: '3.3333' })
    expect(nasaCena('4.10', null)).toBe('4.1')
    expect(nasaCena('4.10', '0.1')).toBe('3.69')
    const ceny = { ceny: snimkaK25() }
    expect(poliaCeny(KATALOG_K25.estrich, null, ceny, d('1.2'), { cennikAkoNakup: true })).toEqual({ rezim: 'inherit', nakupMj: '3.6', pevnaCena: null, cennikovaCena: null, rabat: null })
    expect(poliaCeny(KATALOG_K25.estrich, { predajMj: '5', nakupMj: null }, ceny, d('1'), { cennikAkoNakup: true })).toMatchObject({ rezim: 'fixed', pevnaCena: '5', nakupMj: '3' })
    expect(poliaCeny(KATALOG_K25.estrich, null, ceny, d('1'), { predajZCennika: true })).toMatchObject({ rezim: 'list' })
  })
})

describe('vychádza X € na m²', () => {
  it('suma riadku ÷ súčet základu; skupina ÷ množstvo práce; základ 0 nič', () => {
    const g = material(prace01({ poter: [obyv('p1', { hrubka: '5' })] }))
    const v = g.vyskyty.g1!.sucasti[0]!.vypocet!
    expect(zakladSpotreby(v)).toBe('20')
    expect(sumaNaJednotku(engine(riadok(g.riadky, 'g1:estrich')).predaj as string, zakladSpotreby(v))).toBe('14.52')
    expect(sumaNaJednotku('98.4961', '42.8')).toBe(d('98.4961').div('42.8').toString())
    expect(sumaNaJednotku('10', '0')).toBeNull()
    // skupina: 57,9513 + 40,5448 = 98,4961 ÷ 42,8 m²
    expect(sumaSkupinyNaJednotku(['57.9513', '40.5448'], '42.8')).toBe(sumaNaJednotku('98.4961', '42.8'))
    expect(sumaSkupinyNaJednotku([], '42.8')).toBeNull()
    expect(zakladSpotreby({ prispevky: [] })).toBe('0')
  })
})

describe('pásma objemu a výkonu (R7)', () => {
  const pravidlo = (velicina: VolbaPodlaPlochy['velicina']) => ({ ...((definiciaK25Kurenie().kroky[0]!.dlazdice[0]!.parametre[0] as ParameterCeny).podlaPlochy as VolbaPodlaPlochy), velicina })

  it('obývačka 5 × 4 × 2,6 m: podlaha 20 m², objem 52 m³, výkon 52 × 40 = 2 080 W', () => {
    const m = obyvackaK25()
    expect(hodnotaPasma('podlaha', m, V)).toEqual({ hodnota: '20', podlaha: '20', objem: null, wNaM3: null })
    expect(hodnotaPasma('objem', m, V)).toEqual({ hodnota: '52', podlaha: '20', objem: '52', wNaM3: null })
    expect(hodnotaPasma('vykon', m, V, '40')).toEqual({ hodnota: '2080', podlaha: '20', objem: '52', wNaM3: '40' })
    expect(hodnotaPasma('vykon', m, V)).toBeNull()
    expect(hodnotaPasma('objem', obyvackaK25({ dlzka: null }), V)).toBeNull()
    expect(hodnotaPasma('objem', undefined, V)).toBeNull()
    // výška z Nastavení (2,6), keď miestnosť nemá vlastnú
    expect(hodnotaPasma('objem', obyvackaK25({ vyska: null }), { ...V, vyskaMiestnosti: '3' })?.objem).toBe('60')
  })

  it('pásmo výkonu: 40 W → × 1400, novostavba 25 → × 1000, zateplený 35 → × 1400, nezateplený 45 → × 2000', () => {
    const m = obyvackaK25()
    expect(['40', '25', '35', '45'].map((w) => volbaPodlaPlochy(pravidlo('vykon'), m, V, w))).toEqual(['r1400', 'r1000', 'r1400', 'r2000'])
    expect(volbaPodlaPlochy(pravidlo('vykon'), m, V)).toBeNull()
    // pásma objemu nad tými istými hranicami (52 m³ → prvé pásmo)
    expect(volbaPodlaPlochy(pravidlo('objem'), m, V)).toBe('r700')
  })

  it('W na m³ zákazky má prednosť pred definíciou; konfigurátor bez W na m³ výkon nepozná', () => {
    const def = definiciaK25Kurenie()
    expect(vykonNaM3Modulu(def, konfigK25(DEFINICIA_K25_03_ID))).toBe('40')
    expect(vykonNaM3Modulu(def, konfigK25(DEFINICIA_K25_03_ID, {}, { vykonNaM3: '25' }))).toBe('25')
    expect(vykonNaM3Modulu(def, null)).toBe('40')
    expect(vykonNaM3Modulu({}, konfigK25(DEFINICIA_K25_03_ID, {}, { vykonNaM3: '25' }))).toBeNull()
  })

  it('nový radiátor v obývačke dostane typ podľa výkonu (hodnota zákazky), skupiny a návrh tiež', () => {
    const def = definiciaK25Kurenie()
    const dl = def.kroky[0]!.dlazdice[0]!
    const m = [obyvackaK25()]
    const typ = (k: KonfigModulu) => novyVyskyt(def, dl, k, m, V, { id: 'r1', prvy: true }).parametre.typ
    expect(typ(konfigK25(DEFINICIA_K25_03_ID))).toBe('r1400')
    expect(typ(konfigK25(DEFINICIA_K25_03_ID, {}, { vykonNaM3: '25' }))).toBe('r1000')
    expect(skupinyPodlaPlochy(dl, [['obyv', 1]], m, V, {}, '45')).toEqual([{ volby: { typ: 'r2000' }, miesta: [['obyv', 1]] }])
    const v = vyskytK25('r1', { parametre: { typ: 'r1000' }, rozmiestnenie: { miestnosti: { obyv: '1' }, inde: '0' } })
    expect(navrhPodlaPlochy(dl, v, m, V, '40')).toMatchObject({ aktualna: 'r1000', volba: 'r1400' })
    expect(navrhPodlaPlochy(dl, v, m, V)).toBeNull()
    // generátor ráta riadok radiátora z voľby výskytu
    const g = generujModul(vstupK25Kurenie(konfigK25(DEFINICIA_K25_03_ID, { radiator: [{ ...v, parametre: { typ: 'r1400' } }] })))
    expect(g.riadky.map((r) => [r.predmet, r.mnozstvo, r.katalogPolozkaId])).toEqual([['Doskový 22 600 × 1400', '1', KATALOG_K25.r1400]])
  })
})
