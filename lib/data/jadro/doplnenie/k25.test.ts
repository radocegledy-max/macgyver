/**
 * Obsah doplnenia k25 (`k25.ts`) nad seed definíciami 01, 02, 03 a 09 s pevnými id: plán prejde overením so zdrojmi,
 * druhé uplatnenie nič nezmení, nič nie je predoznačené a čísla zadávateľa sedia v generátore (poter 20 m² × 5 cm →
 * 88 vriec, lepidlo na sieťku 40 m² → 9 vriec, podlahové kúrenie, žľab 80 cm, radiátor bez voľby ako doteraz).
 *
 * Nad jadrom kola k25 (B1): raster SDK stropu 5 × 4 m (kontrolný príklad rozboru §3), riadok v jednotke spotreby,
 * pásma výkonu radiátora z W na m³.
 */
import { describe, expect, it } from 'vitest'
import { generujModul, type VstupGenerovania } from '@/lib/kalkulacia/konfigurator/generuj'
import { hodnotaPasma, volbaPodlaPlochy, vykonNaM3Modulu } from '@/lib/kalkulacia/konfigurator/kusy'
import { novyVyskyt } from '@/lib/kalkulacia/konfigurator/volby'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, Parameter, ParameterCeny, Uuid, VolbaPodlaPlochy, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import type { Miestnost, Rozpocet } from '@/lib/kalkulacia/typy'
import { overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { suvislostiPoznamok } from '@/lib/konfigurator/dynamicky/suvislosti'
import { doplnenaK25, doplnenieK25, idPolozkyK25, KODY_K25, odkazyK25, seedK25, snimkaK25 } from '@/lib/testy/doplnenie-k25'
import { obyvackaK25 } from '@/lib/testy/jadro-k25'
import { idKatalogu01, prazdnyKonfig, rozpocet01 } from '@/lib/testy/konfigurator'
import { idKatalogu02, prazdnyKonfig02, vyskyt } from '@/lib/testy/material'
import { idKatalogu09, ine09, prazdnyKonfig09 } from '@/lib/testy/sanita'
import { idKatalogu03, prazdnyKonfig03 } from '@/lib/testy/zdravotechnika'
import { popisCenyZadavatela } from './ceny'
import { PASMA_RADIATORA, tvarovky } from './k25'
import { upravDefiniciu } from './uprava'

const [K01, K02, K03, K09] = KODY_K25 as [string, string, string, string]
const OBYV = (): Miestnost => obyvackaK25()
const KUP: Miestnost = { kod: 'kup', nazov: 'Kúpeľňa', poradie: 2, dlzka: '2.4', sirka: '1.8', vyska: '2.6', dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'] }

/** Zdroje overenia pre konfigurátor `kod`: doplnené ostatné konfigurátory (02 počíta z 01). */
function zdroje(kod: string): Record<string, DefiniciaKonfiguratora> {
  return Object.fromEntries(KODY_K25.filter((x) => x !== kod).map((x) => [x, doplnenaK25(x)]))
}

function uplatni(kod: string, k = { stopa: '', spracovany: false }) {
  return upravDefiniciu(seedK25(kod), doplnenieK25(kod).plan(odkazyK25(kod)), k)
}

const vsetkyDlazdice = (d: DefiniciaKonfiguratora): Dlazdica[] => d.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])])
const dlazdica = (d: DefiniciaKonfiguratora, id: string) => vsetkyDlazdice(d).find((x) => x.id === id) as Dlazdica

describe('plán doplnenia nad seedom', () => {
  it('každý konfigurátor: očakávané pridania a zmeny, nič nechané ani vynechané, overenie so zdrojmi prejde', () => {
    const pocty: Record<string, Record<string, number>> = {}
    for (const kod of KODY_K25) {
      const v = uplatni(kod)
      expect([v.nechane, v.zmazane, v.vynechane]).toEqual([[], [], []])
      const o = overDefiniciu(v.definicia, { zdroje: zdroje(kod) })
      expect(o.ok ? [] : o.chyby).toEqual([])
      const p: Record<string, number> = { zmeny: v.zmenene.length }
      for (const x of v.pridane) p[x.druh] = (p[x.druh] ?? 0) + 1
      pocty[kod] = p
    }
    expect(pocty).toEqual({
      [K01]: { dlazdica: 2, volba: 3, zmeny: 1 },
      [K02]: { dlazdica: 2, sucast: 16, parameter: 1, pole: 1, zmeny: 12 },
      [K03]: { pole: 1, volba: 5, parameter: 2, sucast: 6, dlazdica: 4, krok: 1, zmeny: 6 },
      [K09]: { parameter: 1, sucast: 2, zmeny: 2 },
    })
  })

  it('druhé uplatnenie nad výsledkom nič nezmení; seed definície sa nemenia', () => {
    for (const kod of KODY_K25) {
      const seed = JSON.stringify(seedK25(kod))
      const prve = uplatni(kod)
      expect(JSON.stringify(seedK25(kod))).toBe(seed)
      const druhe = upravDefiniciu(prve.definicia, doplnenieK25(kod).plan(odkazyK25(kod)), { stopa: JSON.stringify(prve.definicia), spracovany: true })
      expect([druhe.pridane, druhe.zmenene, druhe.nechane, druhe.zmazane, druhe.vynechane]).toEqual([[], [], [], [], []])
      expect(druhe.definicia).toEqual(prve.definicia)
    }
  })

  it('nič predoznačené: nové parametre s voľbami bez predvolenej, nové dlaždice nie sú v rýchlych štartoch, id s predponou k25-', () => {
    for (const kod of KODY_K25) {
      const plan = doplnenieK25(kod).plan(odkazyK25(kod))
      const parametre: Parameter[] = plan.pridania.flatMap((p) => (p.druh === 'parameter' ? [p.parameter] : p.druh === 'dlazdica' ? p.dlazdica.parametre : p.druh === 'krok' ? p.krok.dlazdice.flatMap((x) => x.parametre) : []))
      for (const p of parametre) {
        // rezerva skupiny materiálu má predvolených 10 % ako každá skupina seedu 02 (zadávateľ: „rezerva 10 %“)
        if (!('volby' in p) || p.typ === 'rezerva') continue
        expect([p.id, p.predvolena, p.typ === 'cena' && p.bezPredvolenej === true]).toEqual([p.id, null, true])
      }
      for (const p of plan.pridania) {
        const id = p.druh === 'pole' ? null : p.druh === 'krok' ? p.krok.id : p.druh === 'dlazdica' ? p.dlazdica.id : p.druh === 'parameter' ? p.parameter.id : p.druh === 'volba' ? p.volba.id : p.sucast.id
        if (id !== null) expect(id).toMatch(/^k25-/)
      }
      const d = doplnenaK25(kod)
      const noveDlazdice = new Set(plan.pridania.flatMap((p) => (p.druh === 'dlazdica' ? [p.dlazdica.id] : p.druh === 'krok' ? p.krok.dlazdice.map((x) => x.id) : [])))
      expect(d.rychleStarty.flatMap((r) => r.vyskyty.map((x) => x.dlazdica)).filter((x) => noveDlazdice.has(x))).toEqual([])
    }
  })

  it('cenník: ceny zadávateľa s DPH bez DPH (÷ 1,23, cenaBezDph), tvarovky HT 32 / 40 / 50 a KG 110 / 125 bez ceny', () => {
    expect(popisCenyZadavatela('4.1')).toBe('Cenník zadávateľa 4,10 € s DPH (pripomienky 1. 12. 2026)')
    expect(Object.values(snimkaK25(K02)).filter((c) => c.cennikovaCena !== null).map((c) => [c.nazov, c.cennikovaCena, c.rabat])).toEqual([
      ['Baumit Estrich – poter', '3.3333', '0'],
      ['Baumit StarContact – lepidlo', '5.8537', '0'],
      ['Sieťka Vertex – rolka 50 m²', '43.4959', '0'],
    ])
    const t = tvarovky()
    expect(t).toHaveLength(73)
    expect(new Set(t.map((p) => p.nazov)).size).toBe(73)
    expect(t.every((p) => p.cena.druh === 'bez' && p.mj === 'ks' && p.sekcia === 'Kanalizácia – tvarovky')).toBe(true)
    expect(t.map((p) => p.nazov)).toEqual(expect.arrayContaining(['HT 32 koleno 87°', 'HT 50 odbočka Y 45°', 'KG 125 rúra 200 cm', 'HT redukcia 50/40', 'HT manžeta 50/32', 'Prechod KG 110 / HT 50']))
    expect(t.some((p) => p.nazov.startsWith('HT 30'))).toBe(false)
    // tvarovky nie sú v žiadnej definícii (bez automatických sád)
    const doplnena03 = JSON.stringify(doplnenaK25(K03))
    expect(t.some((p) => doplnena03.includes(idPolozkyK25(K03, p.nazov)))).toBe(false)
  })
})

// ---------------------------------------------------------------------------------------------------------------
// Generátor nad doplnenými definíciami
// ---------------------------------------------------------------------------------------------------------------

const D01 = () => doplnenaK25(K01)
const D02 = () => doplnenaK25(K02)
const sCenami = (k: KonfigModulu, kod: string): KonfigModulu => ({ ...k, ceny: { ...k.ceny, ...snimkaK25(kod) } })
const zapnute = (z: KonfigModulu, dl: Record<string, Vyskyt[]>): KonfigModulu => ({ ...z, dlazdice: Object.fromEntries(Object.entries(dl).map(([id, v]) => [id, { zapnuta: true, vyskyty: v }])) })
const konfig01 = (dl: Record<string, Vyskyt[]>) => sCenami(zapnute(prazdnyKonfig(), dl), K01)
const konfig02 = (dl: Record<string, Vyskyt[]>) => sCenami(zapnute(prazdnyKonfig02(), dl), K02)
const konfig03 = (dl: Record<string, Vyskyt[]>) => sCenami(zapnute(prazdnyKonfig03(), dl), K03)
const konfig09 = (dl: Record<string, Vyskyt[]>) => sCenami(zapnute(prazdnyKonfig09(), dl), K09)

function material(k01: KonfigModulu, k02: KonfigModulu, miestnosti: Miestnost[] = [OBYV()], d02 = D02()) {
  const vstup: VstupGenerovania = { definicia: d02, konfig: k02, miestnosti, vypocet: { ...V }, zdroje: { [K01]: { zapnuty: true, definicia: D01(), konfig: k01 } } }
  return generujModul(vstup)
}
const tabulka = (g: ReturnType<typeof generujModul>) => g.riadky.map((r) => [r.konfigKluc, r.predmet, r.mnozstvo, r.mj, r.katalogPolozkaId])
const v01 = (id: string, x: Partial<Vyskyt>) => vyskyt(id, { miestnosti: ['obyv'], ...x })

describe('02 Stavba – materiál z doplnených prác 01', () => {
  it('poter 20 m² × 20 kg × 5 cm = 2 000 kg + 10 % → 88 vriec Baumit Estrich; hrúbka 6 cm → 106 vriec', () => {
    const g = material(konfig01({ 'k25-poter': [v01('p1', { parametre: { hrubka: '5' } })] }), konfig02({ 'k25-mat-poter': [vyskyt('g1')] }))
    expect(g.chyby).toEqual([])
    expect(tabulka(g)).toEqual([['g1:estrich', 'Baumit Estrich – poter – poter', '88', 'vrece', idPolozkyK25(K02, 'Baumit Estrich – poter')]])
    expect(g.vyskyty.g1?.sucasti[0]?.vypocet).toMatchObject({ potreba: '2000', mnozstvo: '88' })
    const sest = material(konfig01({ 'k25-poter': [v01('p1', { parametre: { hrubka: '6' } })] }), konfig02({ 'k25-mat-poter': [vyskyt('g1')] }))
    expect(sest.riadky[0]?.mnozstvo).toBe('106')
    // bez zadanej hrúbky = predvolená 5 cm
    expect(material(konfig01({ 'k25-poter': [v01('p1', {})] }), konfig02({ 'k25-mat-poter': [vyskyt('g1')] })).riadky[0]?.mnozstvo).toBe('88')
  })

  it('jadrová omietka 42,8 m² stien × 1,4 kg × 15 mm + 10 % → 40 vriec', () => {
    const g = material(konfig01({ 'k25-omietka': [v01('o1', { vlastne: '42.8', miestnosti: [] })] }), konfig02({ 'k25-mat-omietka': [vyskyt('g1')] }))
    // 42,8 × 1,4 × 15 = 898,8 kg × 1,1 = 988,68 ÷ 25 = 39,55 → 40
    expect(tabulka(g)).toEqual([['g1:omietka', 'Omietka jadrová jednovrstvová – jadrová omietka', '40', 'vrece', idPolozkyK25(K02, 'Omietka jadrová jednovrstvová')]])
  })

  it('lepidlo na sieťku 40 m² × 5 kg + 10 % → 9 vriec, iba so zapnutou sieťkou; sieťka bez výberu ako doteraz, s Vertexom jeho položka', () => {
    const k01 = (x: Partial<Vyskyt> = {}) => konfig01({ stierkovanie: [vyskyt('s1', { vlastne: '40', parametre: { stropy: false }, ...x })] })
    const g = material(k01(), konfig02({ matStierkovanie: [vyskyt('g1')] }))
    expect(tabulka(g)).toEqual([
      ['g1:stierka', 'Omietka sádrová – stierkovanie', '2', 'vrece', idKatalogu02('Omietka sádrová')],
      ['g1:pen', 'Penetrácia hĺbková – stierkovanie', '2', 'kanister', idKatalogu02('Penetrácia hĺbková')],
      ['g1:siet', 'Sklotextilná sieťka – stierkovanie', '1', 'rol', idKatalogu02('Sklotextilná sieťka')],
      ['g1:k25-lepidlo-sietka', 'Baumit StarContact – lepidlo – stierkovanie', '9', 'vrece', idPolozkyK25(K02, 'Baumit StarContact – lepidlo')],
    ])
    const bez = material(k01({ sucasti: { siet: { zapnuta: false } } }), konfig02({ matStierkovanie: [vyskyt('g1')] }))
    expect(bez.riadky.map((r) => r.konfigKluc)).toEqual(['g1:stierka', 'g1:pen'])
    const vertex = material(k01(), konfig02({ matStierkovanie: [vyskyt('g1', { parametre: { 'k25-sietka': 'k25-vertex' } })] }))
    expect(vertex.riadky.find((r) => r.konfigKluc === 'g1:siet')).toMatchObject({ predmet: 'Sieťka Vertex – rolka 50 m² – stierkovanie', mnozstvo: '1', katalogPolozkaId: idPolozkyK25(K02, 'Sieťka Vertex – rolka 50 m²') })
  })

  it('priečky: Porfix 10 cm 8 ks na m² a lepidlo 2 kg na m²; YTONG 30 cm a lepidlo 4,5 kg na m²; nivelačka 1,7 kg', () => {
    const priecka = (x: Record<string, string>) => vyskyt('n1', { parametre: x, rozmer: { dlzka: '3.5', vyska: '2.6' } })
    // 9,1 m² × 8 = 72,8 × 1,1 = 80,08 → 81; lepidlo 9,1 × 2 = 18,2 × 1,1 = 20,02 ÷ 25 → 1
    expect(tabulka(material(konfig01({ novePriecky: [priecka({ mat: 'k25-porfix', hr: 'h10' })] }), konfig02({ matPriecky: [vyskyt('g1')] })))).toEqual([
      ['g1:k25-porfix100', 'PORFIX 100 – nové priečky', '81', 'ks', idPolozkyK25(K02, 'PORFIX 100')],
      ['g1:k25-lepidlo-porfix', 'Lepidlo PORFIX – nové priečky', '1', 'vrece', idPolozkyK25(K02, 'Lepidlo PORFIX')],
    ])
    // 9,1 × 4,5 = 40,95 × 1,1 = 45,045 ÷ 25 → 2
    expect(tabulka(material(konfig01({ novePriecky: [priecka({ mat: 'mur', hr: 'k25-h30' })] }), konfig02({ matPriecky: [vyskyt('g1')] })))).toEqual([
      ['g1:k25-ytong300', 'YTONG 300 – nové priečky', '81', 'ks', idPolozkyK25(K02, 'YTONG 300')],
      ['g1:lepidlo', 'Lepidlo YTONG – nové priečky', '2', 'vrece', idKatalogu02('Lepidlo YTONG')],
    ])
    expect(tabulka(material(konfig01({ novePriecky: [priecka({ mat: 'mur', hr: 'h10' })] }), konfig02({ matPriecky: [vyskyt('g1')] })))[0]).toEqual([
      'g1:ytong100',
      'YTONG 100 – nové priečky',
      '81',
      'ks',
      idKatalogu02('YTONG 100'),
    ])
    // 20 m² × 1,7 × 3 mm = 102 kg + 10 % = 112,2 ÷ 25 → 5 vriec
    const niv = material(konfig01({ nivelizacia: [v01('v1', { parametre: { hr: 'h3' } })] }), konfig02({ matNivelizacia: [vyskyt('g1')] }))
    expect(niv.riadky.find((r) => r.konfigKluc === 'g1:hmota')?.mnozstvo).toBe('5')
  })

  it('SDK strop: nosné profily „plocha × 3,2 m“ v novej revízii nie sú; UD z obvodu a nové riadky rastra sú', () => {
    const sdk = dlazdica(D02(), 'matSdkStrop')
    expect(sdk.sucasti.map((s) => s.id)).toEqual(['platneB', 'platneZ', 'ud30', 'k25-paska', 'k25-cd-hlavne', 'k25-cd-priecne', 'k25-zavesy', 'tmel', 'paska', 'spoj'])
    expect(sdk.sucasti.find((s) => s.id === 'ud30')).toMatchObject({ mj: 'bm', cena: { katalog: idPolozkyK25(K02, 'UD profil') }, mnozstvo: { zaklad: { druh: 'miestnosti', velicina: 'obvod' }, spotreba: '1', balenie: '3', riadokV: 'jednotke' } })
  })
})

describe('SDK strop 5 × 4 m – kontrolný príklad rozboru §3 (jadro B1: raster, riadok v jednotke spotreby)', () => {
  it('UD 18 bm (6 profilov po 3 m), páska 1 rolka, CD hlavné 9 radov × 5 m → 48 bm, priečne 7 × 4 m → 28 bm, 42 závesov, 10 platní', () => {
    const g = material(konfig01({ sdkStrop: [v01('s1', {})] }), konfig02({ matSdkStrop: [vyskyt('g1')] }))
    expect(g.chyby).toEqual([])
    expect(g.riadky.map((r) => [r.konfigKluc, r.mnozstvo, r.mj])).toEqual(
      expect.arrayContaining([
        ['g1:ud30', '18', 'bm'],
        ['g1:k25-paska', '1', 'rol'],
        ['g1:k25-cd-hlavne', '48', 'bm'],
        ['g1:k25-cd-priecne', '28', 'bm'],
        ['g1:k25-zavesy', '42', 'ks'],
        ['g1:platneB', '10', 'platňa'],
      ]),
    )
    expect(g.riadky.some((r) => r.konfigKluc === 'g1:cd60')).toBe(false)
  })
})

describe('03 Zdravotechnika – kúrenie', () => {
  const D03 = () => doplnenaK25(K03)
  const vec = (id: string, kusy: Record<string, string>, parametre: Record<string, string> = {}): Vyskyt => ({ ...vyskyt(id, { parametre }), rozmiestnenie: { miestnosti: kusy, inde: '0' } })
  const gen = (k: KonfigModulu, d = D03(), miestnosti: Miestnost[] = [OBYV()]) => generujModul({ definicia: d, konfig: k, miestnosti, vypocet: { ...V }, zdroje: {} })

  it('radiátor bez voľby pripojenia a ventilu = dnešné riadky (termostatický ventil, spiatočka, hlavica) aj predmety ako v seede', () => {
    const k = konfig03({ radiator: [vec('r1', { obyv: '1' })] })
    const dnes = gen(k, seedK25(K03))
    const potom = gen(k)
    expect(potom.chyby).toEqual([])
    expect(tabulka(potom)).toEqual(tabulka(dnes))
    expect(potom.riadky.map((r) => r.konfigKluc)).toEqual(['r1:dem', 'r1:mont', 'r1:teleso', 'r1:tvMont', 'r1:tv', 'r1:spiat', 'r1:hlavMont', 'r1:hlav'])
  })

  it('ventil priamy: priamy ventil namiesto termostatického a hlavice; spodné pripojenie pridá H-šrúbenie; nový typ radiátora má svoju položku', () => {
    const k = konfig03({ radiator: [vec('r1', { obyv: '1' }, { 'k25-ventil': 'k25-priamy', 'k25-pripojenie': 'k25-spodne', typ: 'k25-d22-1400' })] })
    const g = gen(k)
    expect(g.riadky.map((r) => r.konfigKluc)).toEqual(['r1:dem', 'r1:mont', 'r1:teleso', 'r1:spiat', 'r1:k25-hsrub-mont', 'r1:k25-hsrub', 'r1:k25-pv-mont', 'r1:k25-pv'])
    expect(g.riadky.find((r) => r.konfigKluc === 'r1:teleso')).toMatchObject({ predmet: 'Radiátor Doskový typ 22, 600 × 1400 – Obývačka', katalogPolozkaId: idPolozkyK25(K03, 'Teleso vykurovacie doskové typ 22 600x1400') })
    const termo = gen(konfig03({ radiator: [vec('r1', { obyv: '1' }, { 'k25-ventil': 'k25-termo' })] }))
    expect(termo.riadky.map((r) => r.konfigKluc)).toContain('r1:hlav')
  })

  it('pásma výkonu (jadro B1): nový radiátor v obývačke 52 m³ × 40 W = 2 080 W → Doskový typ 22, 600 × 1400; 25 W → × 1000', () => {
    const d = D03()
    const dl = dlazdica(d, 'radiator')
    const typ = dl.parametre.find((p) => p.id === 'typ') as ParameterCeny
    expect(typ).toMatchObject({ predvolena: 'd21', podlaPlochy: { velicina: 'vykon', pasma: PASMA_RADIATORA } })
    expect(d.vykonNaM3).toEqual({ predvolene: '40', navrhy: [{ hodnota: '25', popis: 'novostavba' }, { hodnota: '35', popis: 'zateplený' }, { hodnota: '45', popis: 'nezateplený' }] })
    expect(hodnotaPasma('vykon', OBYV(), V, vykonNaM3Modulu(d, null))).toMatchObject({ hodnota: '2080', objem: '52' })
    // novostavba 25 · zateplený 35 · nezateplený 45 · predvolené 40
    expect(['25', '35', '40', '45', '80'].map((w) => volbaPodlaPlochy(typ.podlaPlochy as VolbaPodlaPlochy, OBYV(), V, w))).toEqual(['k25-d22-1000', 'k25-d22-1400', 'k25-d22-1400', 'k25-d22-1400', 'k25-d22-2000'])
    // kladenie kusu: typ podľa výkonu z hodnoty zákazky, inak z definície; miestnosť bez rozmeru = predvolený typ 21
    const novy = (k: KonfigModulu, m: Miestnost[] = [OBYV()]) => novyVyskyt(d, dl, k, m, V, { id: 'r1', prvy: true }).parametre.typ
    expect(novy(konfig03({}))).toBe('k25-d22-1400')
    expect(novy({ ...konfig03({}), vykonNaM3: '25' })).toBe('k25-d22-1000')
    expect(novy(konfig03({}), [{ ...OBYV(), dlzka: null, sirka: null }])).toBe('d21')
    expect(PASMA_RADIATORA.at(-1)).toEqual({ do: null, volba: 'k25-d22-2000' })
  })

  it('podlahové kúrenie v obývačke 20 m²: montáž, rúra 6,7 m na m² + 10 %, doska + 10 %, páska z obvodu, termostat, 2 lisovania, rozdeľovač', () => {
    const k = konfig03({ 'k25-podlahove-kurenie': [vyskyt('p1', { miestnosti: ['obyv'], parametre: { rura: 'a16' } })] })
    const g = gen(k)
    expect(g.chyby).toEqual([])
    expect(tabulka(g)).toEqual([
      ['p1:hl', 'Montáž podlahového kúrenia – Obývačka', '20', 'm²', idPolozkyK25(K03, 'Montáž podlahového kúrenia')],
      ['p1:rura', 'Rúra AL-PEX – ALPEX 16 – Obývačka', '147.4', 'bm', idPolozkyK25(K03, 'Rúra AL-PEX 16 × 2 mm')],
      ['p1:doska', 'Systémová doska pre podlahové kúrenie – Obývačka', '22', 'm²', idPolozkyK25(K03, 'Systémová doska pre podlahové kúrenie')],
      ['p1:paska', 'Okrajová dilatačná páska – Obývačka', '18', 'bm', idPolozkyK25(K03, 'Okrajová dilatačná páska')],
      ['p1:termostat', 'Priestorový termostat – osadenie a zapojenie – Obývačka', '1', 'ks', idPolozkyK25(K03, 'Priestorový termostat – osadenie a zapojenie')],
      ['p1:lisovanie', 'Lisovanie spojov AL-PEX – Obývačka', '2', 'ks', idPolozkyK25(K03, 'Lisovanie spoja AL-PEX')],
      ['p1:rozvadzac', 'Osadenie rozdeľovača a zapojenie termoregulácie', '1', 'ks', idPolozkyK25(K03, 'Osadenie rozdeľovača a zapojenie termoregulácie')],
    ])
    // bez voľby rúry riadok rúry nemá položku (nič predoznačené)
    const bez = gen(konfig03({ 'k25-podlahove-kurenie': [vyskyt('p1', { miestnosti: ['obyv'] })] }))
    expect(bez.riadky.find((r) => r.konfigKluc === 'p1:rura')?.katalogPolozkaId).toBeNull()
  })

  it('úprava stupačky 1/2" s cenou podľa dimenzie, záložný zdroj s odkazom na Elektroinštaláciu', () => {
    const g = gen(konfig03({ 'k25-stupacka': [vyskyt('s1', { kusy: '2', parametre: { dimenzia: 'd12' } })], 'k25-zalozny': [vyskyt('z1')] }))
    expect(tabulka(g)).toEqual([
      ['s1:hl', 'Úprava stupačky – rezanie, závit a pretesnenie 1/2"', '2', 'ks', idPolozkyK25(K03, 'Úprava stupačky 1/2" – rezanie, závit, pretesnenie')],
      ['z1:hl', 'Záložný zdroj pre obehové čerpadlo kotla', '1', 'ks', idPolozkyK25(K03, 'Záložný zdroj pre obehové čerpadlo kotla')],
    ])
    expect(dlazdica(D03(), 'k25-zalozny').poznamky).toEqual([{ text: expect.stringContaining('Elektroinštalácii') as string, odkaz: { modul: 'elektroinstalacia', text: 'Otvoriť' } }])
    expect(D03().kroky.map((k) => k.id)).toEqual(['rozvody', 'kupelna', 'kuchyna', 'kurenie', 'k25-podlahove', 'zaver'])
  })
})

describe('súvislosť na Elektroinštaláciu („elektrika!“)', () => {
  it('podlahové kúrenie a záložný zdroj bez prívodu v 04: súvislosť s „Otvoriť konfigurátor Elektroinštalácia“; s prívodom mlčí', () => {
    const d03 = doplnenaK25(K03)
    const k03 = konfig03({ 'k25-podlahove-kurenie': [vyskyt('p1', { miestnosti: ['m1'] })], 'k25-zalozny': [vyskyt('z1')] })
    const r = rozpocet01(null)
    const zaklad = r.moduly[0] as Rozpocet['moduly'][number]
    const m04 = (polozky: Rozpocet['moduly'][number]['polozky']) => ({ ...zaklad, kod: 'elektroinstalacia', poradie: 4, nazov: 'Elektroinštalácia', konfig: null, polozky })
    const rozpocet = (polozky: Rozpocet['moduly'][number]['polozky']): Rozpocet => ({ ...r, moduly: [{ ...zaklad, kod: K03, poradie: 3, nazov: 'Zdravotechnika', konfig: k03 }, m04(polozky)] })
    const s = suvislostiPoznamok(rozpocet([]), { [k03.definiciaId]: d03 }, K03)
    expect(s.map((x) => [x.text, x.cin])).toEqual([
      [
        'V miestnosti Obývačka sú záložný zdroj ku kotlu a podlahové kúrenie, ale v konfigurátore Elektroinštalácia sa elektrický prívod neráta.',
        { druh: 'odkaz', href: '/modul/elektroinstalacia', text: 'Otvoriť konfigurátor Elektroinštalácia' },
      ],
    ])
    const privod = (predmet: string) => ({ id: predmet, predmet, zapocitana: true }) as unknown as Rozpocet['moduly'][number]['polozky'][number]
    const s2 = suvislostiPoznamok(rozpocet([privod('Prívod pre podlahové kúrenie'), privod('Zásuvka pre záložný zdroj kotla')]), { [k03.definiciaId]: d03 }, K03)
    expect(s2).toEqual([])
  })
})

describe('09 Sanita – sprchový žľab', () => {
  const D09 = () => doplnenaK25(K09)
  const sprcha = (parametre: Record<string, string>) => konfig09({ sprcha: [{ ...vyskyt('s1', { parametre }), rozmiestnenie: { miestnosti: { kup: '1' }, inde: '0' } }] })
  const gen = (k: KonfigModulu, d = D09()) => generujModul({ definicia: d, konfig: k, miestnosti: [KUP], vypocet: { ...V }, zdroje: ine09(null) })

  it('bez dĺžky žľabu dnešný žľab a rošt; 80 cm = žľab a rošt 80 cm', () => {
    expect(tabulka(gen(sprcha({})))).toEqual(tabulka(gen(sprcha({}), seedK25(K09))))
    const g = gen(sprcha({ 'k25-dlzka-zlabu': 'k25-z80' }))
    expect(g.chyby).toEqual([])
    const zlab = g.riadky.filter((r) => /žľab|Rošt/.test(r.predmet)).map((r) => [r.konfigKluc, r.predmet, r.katalogPolozkaId])
    expect(zlab).toEqual([
      ['s1:k25-zlab', 'Podlahový žľab 80 cm – Kúpeľňa', idPolozkyK25(K09, 'Podlahový žľab 80 cm')],
      ['s1:k25-rost', 'Rošt pre podlahový žľab 80 cm – Kúpeľňa', idPolozkyK25(K09, 'Rošt pre podlahový žľab 80 cm')],
    ])
    expect(g.riadky.some((r) => r.katalogPolozkaId === idKatalogu09('Podlahový žľab'))).toBe(false)
    // vanička: žiadny žľab ani dĺžka
    expect(gen(sprcha({ odtok: 'vanicka', 'k25-dlzka-zlabu': 'k25-z80' })).riadky.some((r) => /žľab/.test(r.predmet))).toBe(false)
  })
})

describe('odkazy na cenník firmy', () => {
  it('existujúca položka podľa testovacieho id, nová podľa poradia v pláne', () => {
    expect(odkazyK25(K01).kat('Murovanie do hrúbky 100 mm')).toBe(idKatalogu01('Murovanie do hrúbky 100 mm'))
    expect(odkazyK25(K03).kat('Montáž vykurovacieho telesa')).toBe(idKatalogu03('Montáž vykurovacieho telesa'))
    expect(odkazyK25(K01).kat('Zhotovenie cementového poteru')).toBe('00000000-0000-4000-8101-000000000001' satisfies Uuid)
    expect(() => idPolozkyK25(K01, 'neexistuje')).toThrow()
  })
})
