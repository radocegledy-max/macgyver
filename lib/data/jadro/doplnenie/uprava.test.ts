/**
 * Uplatnenie plánu doplnenia (kolo k25, `uprava.ts`) nad seed definíciou 01 s pevnými id: pridanie podľa id a miesta,
 * prvok, ktorý už je, zmazaný správcom (stopa), rovnaký názov pod iným id, chýbajúci rodič, zmeny hodnôt iba z pôvodnej,
 * odobratie, spracovaný konfigurátor a vynechanie toho, čo neprejde overením.
 */
import { describe, expect, it } from 'vitest'
import type { Dlazdica, Krok, Sucast } from '@/lib/kalkulacia/konfigurator/typy'
import { overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { definicia01 } from '@/lib/testy/konfigurator'
import type { PlanDoplnenia, Pridanie, Zmena } from './typy'
import { ChybaDoplnenia, idPridania, kanonicky, upravDefiniciu, upravSOverenim } from './uprava'

const NIC = { stopa: '', spracovany: false }
const kusy = (id: string, nazov: string): Dlazdica => ({
  id,
  nazov,
  ikona: 'nastroj',
  mj: 'ks',
  sekcia: null,
  nazovHlavnej: 'Práca',
  mnozstvo: { druh: 'kusy', predvolene: '1' },
  cena: { druh: 'ziadna' },
  parametre: [],
  sucasti: [],
  nazovRiadku: [nazov],
  opakovanie: null,
  skupinaMiestnosti: null,
  odpocty: [],
  navrhMnozstva: null,
  novyVyskyt: {},
})
const sucast = (id: string, nazov: string): Sucast => ({ id, nazov, nazovRiadku: [nazov], mj: 'ks', sekcia: null, cena: { druh: 'ziadna' }, mnozstvo: { druh: 'hlavne' }, zapnuta: false, upravitelna: false })
const plan = (pridania: Pridanie[], zmeny: Zmena[] = []): PlanDoplnenia => ({ pridania, zmeny })
const idDlazdic = (d: ReturnType<typeof definicia01>, krok: string) => (d.kroky.find((k) => k.id === krok) as Krok).dlazdice.map((x) => x.id)

describe('pridanie podľa id a miesta', () => {
  it('dlaždica pred, za a na koniec kroku; vstup sa nemení', () => {
    const vstup = definicia01()
    const pred = JSON.stringify(vstup)
    const v = upravDefiniciu(
      vstup,
      plan([
        { druh: 'dlazdica', krok: 'murovanie', dlazdica: kusy('k25-a', 'Prvá'), miesto: { pred: 'nivelizacia' } },
        { druh: 'dlazdica', krok: 'murovanie', dlazdica: kusy('k25-b', 'Druhá'), miesto: { za: 'novePriecky' } },
        { druh: 'dlazdica', krok: 'murovanie', dlazdica: kusy('k25-c', 'Tretia'), miesto: { za: 'neexistuje' } },
        { druh: 'dlazdica', krok: 'murovanie', dlazdica: kusy('k25-d', 'Štvrtá'), miesto: null },
      ]),
      NIC,
    )
    expect(JSON.stringify(vstup)).toBe(pred)
    expect(idDlazdic(v.definicia, 'murovanie')).toEqual(['novePriecky', 'k25-b', 'sdkStrop', 'stierkovanie', 'k25-a', 'nivelizacia', 'otvorDv', 'spalety', 'drazky', 'vzt', 'k25-c', 'k25-d'])
    expect(v.pridane).toEqual([
      { id: 'k25-a', druh: 'dlazdica' },
      { id: 'k25-b', druh: 'dlazdica' },
      { id: 'k25-c', druh: 'dlazdica' },
      { id: 'k25-d', druh: 'dlazdica' },
    ])
    expect([v.zmazane, v.vynechane, v.nechane, v.zmenene]).toEqual([[], [], [], []])
  })

  it('čo už je (aj presunuté), nepridá ani neprepíše; zmazané správcom (stopa) nevráti; rovnaký názov pod iným id nepridá', () => {
    const d = definicia01()
    ;(d.kroky.find((k) => k.id === 'zaver') as Krok).dlazdice.push({ ...kusy('k25-a', 'Presunutá správcom'), mj: 'hod' })
    const v = upravDefiniciu(
      d,
      plan([
        { druh: 'dlazdica', krok: 'murovanie', dlazdica: kusy('k25-a', 'Prvá'), miesto: null },
        { druh: 'dlazdica', krok: 'murovanie', dlazdica: kusy('k25-z', 'Zmazaná'), miesto: null },
        { druh: 'dlazdica', krok: 'murovanie', dlazdica: kusy('k25-n', ' nivelizácia '), miesto: null },
        { druh: 'dlazdica', krok: 'neexistuje', dlazdica: kusy('k25-x', 'Bez kroku'), miesto: null },
        { druh: 'dlazdica', krok: 'neexistuje', dlazdica: kusy('k25-z', 'Zmazaná bez kroku'), miesto: null },
      ]),
      { stopa: 'stará revízia: {"id":"k25-z"}', spracovany: false },
    )
    expect(v.pridane).toEqual([])
    expect(v.definicia.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === 'k25-a')?.mj).toBe('hod')
    expect(v.zmazane).toEqual(['Zmazaná'])
    expect(v.vynechane).toEqual(['„ nivelizácia “ už je (pridal ho správca) – nepridané', '„Bez kroku“ – krok „neexistuje“ nie je – nepridané'])
  })

  it('krok, parameter, voľba, súčasť a pole definície; chýbajúci rodič', () => {
    const krok: Krok = { id: 'k25-krok', nazov: 'Nový krok', otazka: 'Čo?', sekcia: 'Ostatné práce', dlazdice: [kusy('k25-v', 'Vnútri')], detaily: null, odporucania: [], vlastnaPraca: false }
    const v = upravDefiniciu(
      definicia01(),
      plan([
        { druh: 'krok', krok, miesto: { za: 'buranie' } },
        { druh: 'krok', krok: { ...krok, id: 'k25-krok2', nazov: 'Podlahy' }, miesto: null },
        { druh: 'parameter', dlazdica: 'nivelizacia', parameter: { typ: 'prepinac', id: 'k25-p', nazov: 'Prepínač', kratko: 'aj', podmienka: null }, miesto: { pred: 'hr' } },
        { druh: 'parameter', dlazdica: 'neexistuje', parameter: { typ: 'prepinac', id: 'k25-q', nazov: 'Iný', kratko: 'aj', podmienka: null }, miesto: null },
        { druh: 'volba', dlazdica: 'nivelizacia', parameter: 'hr', volba: { id: 'k25-h7', nazov: 'do 7 mm', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }, miesto: { za: 'h5' } },
        { druh: 'volba', dlazdica: 'nivelizacia', parameter: 'neexistuje', volba: { id: 'k25-h8', nazov: 'x', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }, miesto: null },
        { druh: 'volba', dlazdica: 'nivelizacia', parameter: 'hr', volba: { id: 'k25-h9', nazov: 'DO 3 MM', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }, miesto: null },
        { druh: 'sucast', dlazdica: 'stierkovanie', sucast: sucast('k25-s', 'Nová súčasť'), miesto: { pred: 'siet' } },
        { druh: 'sucast', dlazdica: 'stierkovanie', sucast: sucast('k25-t', 'Sieťka'), miesto: null },
        { druh: 'sucast', dlazdica: 'neexistuje', sucast: sucast('k25-u', 'Bez dlaždice'), miesto: null },
        { druh: 'pole', pole: 'cennikAkoNakup', hodnota: true },
      ]),
      NIC,
    )
    const d = v.definicia
    expect(d.kroky.map((k) => k.id)).toEqual(['buranie', 'k25-krok', 'murovanie', 'dvere', 'podlahy', 'obklady', 'malovanie', 'zaver'])
    const niv = d.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === 'nivelizacia') as Dlazdica
    expect(niv.parametre.map((p) => p.id)).toEqual(['k25-p', 'hr'])
    expect((niv.parametre[1] as { volby: { id: string }[] }).volby.map((x) => x.id)).toEqual(['h3', 'h5', 'k25-h7', 'h10'])
    expect(d.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === 'stierkovanie')?.sucasti.map((s) => s.id)).toEqual(['pen', 'k25-s', 'siet'])
    expect(d.cennikAkoNakup).toBe(true)
    expect(v.pridane.map((x) => x.id)).toEqual(['k25-krok', 'k25-p', 'k25-h7', 'k25-s', 'cennikAkoNakup'])
    expect(v.vynechane).toEqual([
      '„Podlahy“ (krok) už je (pridal ho správca) – nepridané',
      '„Iný“ – dlaždica „neexistuje“ nie je – nepridané',
      'voľba „x“ – parameter „neexistuje“ dlaždice „nivelizacia“ nie je – nepridané',
      '„DO 3 MM“ (Nivelizácia – Hrúbka) už je (pridal ho správca) – nepridané',
      '„Sieťka“ (Stierkovanie) už je (pridal ho správca) – nepridané',
      '„Bez dlaždice“ – dlaždica „neexistuje“ nie je – nepridané',
    ])
    // pole, ktoré už je, a pole zmazané správcom (stopa)
    const znova = upravDefiniciu(d, plan([{ druh: 'pole', pole: 'cennikAkoNakup', hodnota: true }]), NIC)
    expect(znova.pridane).toEqual([])
    const zmazane = upravDefiniciu(definicia01(), plan([{ druh: 'pole', pole: 'cennikAkoNakup', hodnota: true }]), { stopa: '{"cennikAkoNakup":true}', spracovany: false })
    expect([zmazane.pridane, zmazane.zmazane]).toEqual([[], ['cennikAkoNakup']])
    // chýbajúci rodič, ktorý je v stope (zmazal ho správca) – bez vety
    const tichy = upravDefiniciu(definicia01(), plan([{ druh: 'sucast', dlazdica: 'neexistuje', sucast: sucast('k25-u', 'Bez dlaždice'), miesto: null }]), { stopa: '"k25-u"', spracovany: false })
    expect([tichy.vynechane, tichy.zmazane]).toEqual([[], []])
  })

  it('id pridania podľa druhu', () => {
    expect(idPridania({ druh: 'pole', pole: 'vykonNaM3', hodnota: { predvolene: '40' } })).toBe('vykonNaM3')
    expect(idPridania({ druh: 'krok', krok: { id: 'k25-k' } as Krok, miesto: null })).toBe('k25-k')
  })
})

describe('zmeny hodnôt zo zoznamu', () => {
  const zmena = (x: Partial<Zmena> = {}): Zmena => ({ popis: 'hrúbka 3 mm → 4 mm', dlazdica: 'nivelizacia', ciel: { parameter: 'hr' }, pole: ['volby', '0', 'nazov'], povodna: 'do 3 mm', nova: 'do 4 mm', ...x }) as Zmena

  it('zmení iba pôvodnú hodnotu; nová = nič; iná = nechaná; spracovaný konfigurátor potichu', () => {
    const v = upravDefiniciu(definicia01(), plan([], [zmena()]), NIC)
    expect(v.zmenene).toEqual(['hrúbka 3 mm → 4 mm'])
    const niv = (x: typeof v) => x.definicia.kroky.flatMap((k) => k.dlazdice).find((y) => y.id === 'nivelizacia') as Dlazdica
    expect((niv(v).parametre[0] as { volby: { nazov: string }[] }).volby[0]?.nazov).toBe('do 4 mm')
    expect(upravDefiniciu(v.definicia, plan([], [zmena()]), NIC).zmenene).toEqual([])
    const ina = upravDefiniciu(definicia01(), plan([], [zmena({ povodna: 'do 2 mm' })]), NIC)
    expect([ina.zmenene, ina.nechane]).toEqual([[], ['hrúbka 3 mm → 4 mm']])
    const spracovany = upravDefiniciu(definicia01(), plan([], [zmena()]), { stopa: '', spracovany: true })
    expect([spracovany.zmenene, spracovany.nechane]).toEqual([[], []])
    // nové pole (chýbalo) a jeho zmazanie (nová hodnota undefined)
    const pridane = upravDefiniciu(definicia01(), plan([], [zmena({ pole: ['podlaPlochy'], povodna: undefined, nova: { velicina: 'podlaha', pasma: [] } })]), NIC)
    expect(pridane.zmenene).toHaveLength(1)
    const zmazane = upravDefiniciu(pridane.definicia, plan([], [zmena({ pole: ['podlaPlochy'], povodna: { velicina: 'podlaha', pasma: [] }, nova: undefined })]), NIC)
    expect('podlaPlochy' in (niv(zmazane).parametre[0] as object)).toBe(false)
    const hlboko = upravDefiniciu(definicia01(), plan([], [zmena({ pole: ['x', 'y'], povodna: undefined, nova: 1 })]), NIC)
    expect((niv(hlboko).parametre[0] as unknown as { x: { y: number } }).x.y).toBe(1)
  })

  it('celý prvok, odobratie, chýbajúci prvok', () => {
    const d = definicia01()
    const stierkovanie = d.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === 'stierkovanie') as Dlazdica
    const pen = stierkovanie.sucasti[0] as Sucast
    const novy = { ...pen, nazov: 'Penetrácia hĺbková' }
    const v = upravDefiniciu(d, plan([], [{ popis: 'penetrácia', dlazdica: 'stierkovanie', ciel: { sucast: 'pen' }, pole: [], povodna: pen, nova: novy }]), NIC)
    expect(v.definicia.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === 'stierkovanie')?.sucasti[0]?.nazov).toBe('Penetrácia hĺbková')
    const odober = (povodna: unknown): Zmena => ({ popis: 'bez sieťky', dlazdica: 'stierkovanie', ciel: { sucast: 'siet' }, pole: [], povodna, odober: true }) as Zmena
    const siet = stierkovanie.sucasti[1] as Sucast
    const bez = upravDefiniciu(d, plan([], [odober(siet)]), NIC)
    expect([bez.zmenene, bez.definicia.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === 'stierkovanie')?.sucasti.map((s) => s.id)]).toEqual([['bez sieťky'], ['pen']])
    expect(upravDefiniciu(bez.definicia, plan([], [odober(siet)]), NIC).zmenene).toEqual([])
    expect(upravDefiniciu(d, plan([], [odober({ ...siet, nazov: 'iná' })]), NIC).nechane).toEqual(['bez sieťky'])
    expect(upravDefiniciu(d, plan([], [odober(siet)]), { stopa: '', spracovany: true }).zmenene).toEqual([])
    const chyba = { popis: 'nič', dlazdica: 'neexistuje', ciel: { sucast: 'x' }, pole: ['a'], povodna: 1, nova: 2 } as Zmena
    expect(upravDefiniciu(d, plan([], [chyba]), NIC).nechane).toEqual(['nič'])
    expect(upravDefiniciu(d, plan([], [chyba]), { stopa: '', spracovany: true }).nechane).toEqual([])
  })

  it('kanonický zápis: poradie kľúčov a chýbajúce pole', () => {
    expect(kanonicky({ b: 1, a: [{ d: 2, c: undefined }] })).toBe(kanonicky({ a: [{ d: 2 }], b: 1 }))
    expect(kanonicky(undefined)).toBe('undefined')
    expect(kanonicky(null)).toBe('null')
  })
})

describe('overenie výsledku', () => {
  const over = (d: ReturnType<typeof definicia01>) => {
    const v = overDefiniciu(d)
    return v.ok ? [] : v.chyby
  }

  it('pridanie aj zmenu, ktoré neprejdú, vynechá a povie prečo', () => {
    const zla: Sucast = { ...sucast('k25-zla', 'Zlá'), podmienka: { parameter: 'neexistuje', je: ['x'] } }
    const v = upravSOverenim(
      definicia01(),
      plan(
        [
          { druh: 'sucast', dlazdica: 'stierkovanie', sucast: zla, miesto: null },
          { druh: 'sucast', dlazdica: 'stierkovanie', sucast: sucast('k25-ok', 'Dobrá'), miesto: null },
        ],
        [{ popis: 'zlá podmienka hrúbky', dlazdica: 'novePriecky', ciel: { parameter: 'hr' }, pole: ['podmienka'], povodna: { parameter: 'mat', je: ['mur'] }, nova: { parameter: 'neexistuje', je: ['x'] } }],
      ),
      NIC,
      over,
    )
    expect(v.pridane.map((x) => x.id)).toEqual(['k25-ok'])
    expect(v.zmenene).toEqual([])
    expect(v.vynechane).toHaveLength(2)
    expect(v.vynechane).toEqual(expect.arrayContaining([expect.stringMatching(/^„Zlá“ – nepridané: /), expect.stringMatching(/^zlá podmienka hrúbky – nezmenené: Podmienka odkazuje/)]))
  })

  it('chyba mimo doplneného = výnimka; nekonečné chyby sa zastavia', () => {
    const d = definicia01()
    ;(d.kroky[0] as Krok).dlazdice.push(kusy('nivelizacia', 'Druhá s rovnakým id'))
    expect(() => upravSOverenim(d, plan([]), NIC, over)).toThrow(ChybaDoplnenia)
    let n = 0
    const vzdy = (x: ReturnType<typeof definicia01>) => {
      n++
      return [{ cesta: `kroky.0.dlazdice.${(x.kroky[0] as Krok).dlazdice.length - 1}`, sprava: 'vždy zle' }]
    }
    const pridania: Pridanie[] = Array.from({ length: 12 }, (_, i) => ({ druh: 'dlazdica', krok: 'buranie', dlazdica: kusy(`k25-${i}`, `D${i}`), miesto: null }))
    expect(() => upravSOverenim(definicia01(), plan(pridania), NIC, vzdy)).toThrow('Doplnenie sa nepodarilo overiť ani po vynechaní chybných častí.')
    expect(n).toBe(10)
  })
})
