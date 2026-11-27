/**
 * Skripty a karty 05 Podlaha (kolo k16 B3, docs/KONFIGURATOR-PODLAHA.md §8.1): „Uložiť zákazku ako skript“ – podlaha
 * s voľbou a rezervou; miestnosti „ako pokládka“, keď sa presne zhodujú s 01, inak návrh „Naraz:“ alebo výber podľa
 * značiek s vylúčením (izby = izba okrem mokra, kuchyna); vlastná podlaha sa nezaradí a veta to povie; vlastný počet
 * prechodových líšt ako pevné množstvo; vynechané miestnosti líšt a upravené čísla pravidiel pomenované. Skript pustený
 * v zákazke s inými miestnosťami rozmiestni podlahy podľa jej značiek a jej Stavby – práca; strážca dávku prijme.
 */
import { describe, expect, it } from 'vitest'

import { vetaNezahrnutych } from '@/components/agent/UlozenieSkriptu'
import type { Miestnost, Rozpocet } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { nastavCisloSucasti, prepniHlavnyRiadok, prepniVynechanu, pridajVlastnuKartu, rychlyStart, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { chybaStrazcu } from '@/lib/konfigurator/dynamicky/overenie'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, idVyskytov, prazdnyKonfig, rozpocet01, snimka01 } from '@/lib/testy/konfigurator'
import { DEFINICIA_05_ID, definicia05, doplnok05, konfig05, miestnosti05, podlaha05, POKLADKA_01, PRIRAZKA_05, rozpocet05, snimka05 } from '@/lib/testy/podlaha'

import type { KrokSkriptu } from './kroky'
import { spustiSkript, type KontextSpustenia } from './spustenie'
import { vetyVysledku } from './texty'
import { skriptZoZakazky } from './zo-zakazky'

const D1 = definicia01()
const D5 = definicia05()
const DEFINICIE = { [DEFINICIA_01_ID]: D1, [DEFINICIA_05_ID]: D5 }
const AKTIVNE = { 'stavba-praca': DEFINICIA_01_ID, podlaha: DEFINICIA_05_ID }
const ZO_ZAKAZKY = { cenniky: {}, predvolene: {}, definicie: DEFINICIE }
const ka = (miestnosti: Miestnost[] = miestnosti05()): KontextAkcie => ({ definicia: D5, miestnosti, vypocet: V, noveId: idVyskytov('k') })

function aplikuj(r: Rozpocet, ops: readonly Operacia[]): Rozpocet {
  const v = aplikujDavku(r, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

/** Plávajúca podlaha 01 (laminát) v miestnostiach `kody`. */
const plavajuca = (kody: string[]): KonfigModulu =>
  prazdnyKonfig({ definiciaId: DEFINICIA_01_ID, dlazdice: { plavajuca: { zapnuta: true, vyskyty: [{ id: 'pl1', parametre: { typ: 'lam' }, miestnosti: kody, vlastne: null, kusy: null, rozmer: null, sucasti: {} }] } } })

/** Zákazka s 01 (plávajúca podlaha v `pokladka`, prázdne = 01 bez volieb) a 05 so zosúladenými riadkami volieb `konfig`. */
function zakazka(konfig: KonfigModulu | null, miestnosti: Miestnost[] = miestnosti05(), pokladka: string[] | null = POKLADKA_01): Rozpocet {
  const m01 = rozpocet01(null).moduly[0]!
  const m05 = rozpocet05(null).moduly[0]!
  let r: Rozpocet = { ...rozpocet05(null, miestnosti), moduly: [{ ...m01, zapnuty: pokladka !== null }, m05] }
  if (pokladka !== null) r = aplikuj(r, operacieKonfiguratora(r, DEFINICIE, { modul: 'stavba-praca', konfig: plavajuca(pokladka) }, idVyskytov('y'), { ceny: snimka01() }))
  return konfig ? aplikuj(r, operacieKonfiguratora(r, DEFINICIE, { modul: 'podlaha', konfig }, idVyskytov('z'), { ceny: snimka05() })) : r
}

function kontext(): KontextSpustenia {
  return { cenniky: {}, zostavy: {}, archivovane: new Set(), definicie: DEFINICIE, aktivneDefinicie: AKTIVNE, cenyDefinicii: { podlaha: snimka05(), 'stavba-praca': snimka01() }, bezneVymery: [], noveId: idVyskytov('s') }
}

/** Iný byt: dve izby, kuchyňa, kúpeľňa, chodba bez značky, pracovňa (izba) – iné kódy a iný počet miestností. */
const INY_BYT: Miestnost[] = [
  { kod: 'b1', nazov: 'Izba', poradie: 1, dlzka: '4', sirka: '4', vyska: null, dvere: 1, okna: 2, znacky: ['izba'] },
  { kod: 'b2', nazov: 'Kuchyňa', poradie: 2, dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['kuchyna', 'izba'] },
  { kod: 'b3', nazov: 'Kúpeľňa', poradie: 3, dlzka: '2', sirka: '2', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna', 'izba'] },
  { kod: 'b4', nazov: 'Chodba', poradie: 4, dlzka: '3', sirka: '1', vyska: null, dvere: 3, okna: 0, znacky: [] },
  { kod: 'b5', nazov: 'Pracovňa', poradie: 5, dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['izba'] },
]

const vyskytyStartu = (kroky: KrokSkriptu[], modul = 'podlaha') => {
  const k = kroky.find((x) => x.druh === 'rychlyStart' && x.modul === modul) as Extract<KrokSkriptu, { druh: 'rychlyStart' }> | undefined
  return k?.start.druh === 'vyskyty' ? k.start.vyskyty : []
}
const podlahy = (r: Rozpocet) => r.moduly.find((m) => m.kod === 'podlaha')?.konfig?.dlazdice.podlaha?.vyskyty.map((v) => [v.parametre.vyrobok, v.miestnosti, v.parametre.rezerva]) ?? []
const zapnute = (r: Rozpocet) => Object.entries(r.moduly.find((m) => m.kod === 'podlaha')?.konfig?.dlazdice ?? {}).flatMap(([id, s]) => (s.zapnuta ? [id] : []))
const bezNb = (s: string | null | undefined) => s?.replace(/[  ]/g, ' ') ?? null

describe('Uložiť zákazku ako skript – podlahy (05)', () => {
  it('laminát do izieb (10 %) + doplnky: návrh „Izby“ bez kódov, rezerva, doplnky iba s podlahou; v inom byte podľa jeho značiek', () => {
    const c = sDoplnkami([podlaha05('p1', 'laminat', ['m1', 'm3', 'm4'], { parametre: { vyrobok: 'laminat', rezerva: 'r10' } })])
    const s = skriptZoZakazky(zakazka(c), ZO_ZAKAZKY)
    expect(s.nezahrnute).toEqual([])
    const v = vyskytyStartu(s.kroky)
    expect(v.map((x) => [x.dlazdica, x.miestnosti, x.parametre, x.mnozstvo, x.ak ?? null])).toEqual([
      ['podlaha', { druh: 'soZnackou', znacky: ['izba'], okrem: ['mokra', 'kuchyna'] }, { vyrobok: 'laminat', rezerva: 'r10' }, null, null],
      ['podlozka', null, {}, null, { dlazdica: 'podlaha' }],
      ['prechod', null, {}, null, { dlazdica: 'podlaha' }],
      ['sokel', null, {}, null, { dlazdica: 'podlaha' }],
    ])
    expect(JSON.stringify(s.kroky)).not.toMatch(/"m\d"/)
    // iný byt: izby = Izba a Pracovňa (bez kuchyne a kúpeľne), doplnky pribudnú; strážca dávku prijme
    const ciel = zakazka(null, INY_BYT, null)
    const sp = spustiSkript(ciel, s.kroky, kontext())
    const po = aplikuj(ciel, sp.operacie)
    expect(chybaStrazcu(ciel, po, DEFINICIE, AKTIVNE)).toBeNull()
    expect(podlahy(po)).toEqual([['laminat', ['b1', 'b5'], 'r10']])
    expect(zapnute(po)).toEqual(['podlaha', 'podlozka', 'prechod', 'sokel'])
  })

  it('„ako pokládka“: podlaha presne v miestnostiach plávajúcej podlahy 01 → výskyt podľa prepojenia; v inom byte podľa jeho 01', () => {
    const c = sDoplnkami([podlaha05('p1', 'laminat', [...POKLADKA_01])])
    const s = skriptZoZakazky(zakazka(c), ZO_ZAKAZKY)
    expect(s.nezahrnute).toEqual([])
    expect(vyskytyStartu(s.kroky)[0]).toEqual({ dlazdica: 'podlaha', miestnosti: null, parametre: { rezerva: 'r5' }, mnozstvo: null, podlaPrepojenia: true })
    // iný byt s pokládkou v Izbe a Chodbe: skript dá 01 aj podlahu do tých istých miestností
    const ciel = zakazka(null, INY_BYT, ['b1', 'b4'])
    const po = aplikuj(ciel, spustiSkript(ciel, s.kroky.filter((x) => x.druh !== 'rychlyStart' || x.modul === 'podlaha'), kontext()).operacie)
    expect(podlahy(po)).toEqual([['laminat', ['b1', 'b4'], 'r5']])
    // bez pokládky v 01: podlaha sa nepridá (ani doplnky) a veta povie prečo
    const bez = zakazka(null, INY_BYT, null)
    const v = spustiSkript(bez, s.kroky.filter((x) => x.druh !== 'rychlyStart' || x.modul === 'podlaha'), kontext())
    expect(podlahy(aplikuj(bez, v.operacie))).toEqual([])
    expect(v.bezMiesta).toEqual([{ nazov: 'Podlaha', modul: 'podlaha', miesto: 'vhodna', veta: 'V Stavbe – práca sa podlaha nekladie.' }])
    const vv = vetyVysledku(v, (k) => (k === 'podlaha' ? 'Podlaha' : 'Stavba – práca'), null)
    expect([vv.hlavna, ...vv.dalsie]).toContain('Nepridané: Podlaha – v Stavbe – práca sa podlaha nekladie.')
  })

  it('dve podlahy (laminát izby, vinyl kuchyňa a chodba): vinyl sa značkami nevymedzí (Chodba bez značky) – ručná úprava; celý byt = návrh „Naraz:“', () => {
    const c = sDoplnkami([podlaha05('p1', 'laminat', ['m1', 'm3', 'm4']), podlaha05('p2', 'vinyl', ['m2', 'm7'])])
    const s = skriptZoZakazky(zakazka(c), ZO_ZAKAZKY)
    expect(vyskytyStartu(s.kroky).filter((x) => x.dlazdica === 'podlaha').map((x) => [x.parametre.vyrobok, x.miestnosti])).toEqual([
      ['laminat', { druh: 'soZnackou', znacky: ['izba'], okrem: ['mokra', 'kuchyna'] }],
      ['vinyl', null],
    ])
    expect(s.nezahrnute).toEqual([{ modul: 'podlaha', mimoCennika: 0, opakovane: 0, vlastne: 0, upravy: 1 }])
    // celý byt okrem kúpeľne a WC = návrh „Naraz:“ definície
    const byt = skriptZoZakazky(zakazka(sDoplnkami([podlaha05('p1', 'drevena', ['m1', 'm2', 'm3', 'm4', 'm7'])])), ZO_ZAKAZKY)
    expect(vyskytyStartu(byt.kroky)[0]?.miestnosti).toEqual({ druh: 'bezZnaciek', znacky: ['mokra'] })
    expect(byt.nezahrnute).toEqual([])
  })

  it('vlastná podlaha sa nezaradí („uložte ju do Správy“); vlastný počet prechodových líšt = pevné → v inom byte „upravené“', () => {
    const z = { snimka: undefined, prirazka: PRIRAZKA_05 }
    const korok = pridajVlastnuKartu(ka(), sDoplnkami([podlaha05('p1', 'laminat', ['m1', 'm3', 'm4'])]), 'podlaha', { nazov: 'Korok', a: null, b: null, cena: '35', percento: null, vyska: null }, z)
    if (!korok.ok) throw new Error(korok.chyba)
    let c: KonfigModulu = { ...korok.konfig, dlazdice: { ...korok.konfig.dlazdice, podlaha: { zapnuta: true, vyskyty: korok.konfig.dlazdice.podlaha!.vyskyty.map((v): Vyskyt => (v.id === korok.vyskyt ? { ...v, miestnosti: ['m7'] } : v)) } } }
    c = { ...c, dlazdice: { ...c.dlazdice, prechod: { zapnuta: true, vyskyty: [{ ...doplnok05('d3'), vlastne: '5' }] } } }
    const s = skriptZoZakazky(zakazka(c), ZO_ZAKAZKY)
    expect(vyskytyStartu(s.kroky).map((x) => [x.dlazdica, x.parametre.vyrobok ?? null, x.mnozstvo])).toEqual([
      ['podlaha', 'laminat', null],
      ['podlozka', null, null],
      ['prechod', null, { druh: 'pevne', hodnota: '5' }],
      ['sokel', null, null],
    ])
    expect(s.nezahrnute).toEqual([{ modul: 'podlaha', mimoCennika: 0, opakovane: 0, vlastne: 0, upravy: 0, vlastneKarty: ['Korok'] }])
    expect(bezNb(vetaNezahrnutych(s.nezahrnute, () => 'Podlaha'))).toBe('Do skriptu sa nedostanú vlastná karta „Korok“ (uložte ju do Správy – potom ju skript pridá).')
    const ciel = zakazka(null, INY_BYT, null)
    const po = aplikuj(ciel, spustiSkript(ciel, s.kroky, kontext()).operacie)
    expect(po.moduly.find((m) => m.kod === 'podlaha')?.konfig?.dlazdice.prechod?.vyskyty.map((v) => [v.vlastne, v.kusy])).toEqual([['5', null]])
    expect(chybaStrazcu(ciel, po, DEFINICIE, AKTIVNE)).toBeNull()
  })

  it('vynechané miestnosti líšt, upravené čísla a vypnutý riadok: pomenované úpravy vo vete (skript ich spraví podľa definície)', () => {
    let c = sDoplnkami([podlaha05('p1', 'laminat', ['m1', 'm3', 'm4', 'm7'])])
    c = prepniVynechanu(c, 'sokel', 'd2', 'm7')
    c = nastavCisloSucasti(ka(), c, 'sokel', 'd2', 'lista', '2.5', 'delitel')
    c = nastavCisloSucasti(ka(), c, 'podlozka', 'd1', 'podlozka', '12', 'delitel')
    c = prepniHlavnyRiadok(c, 'podlaha', 'p1')
    const s = skriptZoZakazky(zakazka(c), ZO_ZAKAZKY)
    expect(s.nezahrnute).toEqual([
      { modul: 'podlaha', mimoCennika: 0, opakovane: 0, vlastne: 0, upravy: 3, upravyPomenovane: ['Podlaha – vypnutý riadok', 'Podložka pod podlahu – upravené čísla', 'Soklové lišty – vynechané miestnosti a upravené čísla'] },
    ])
    expect(bezNb(vetaNezahrnutych(s.nezahrnute, () => 'Podlaha'))).toBe(
      'Do skriptu sa nedostanú úpravy, ktoré skript spraví podľa definície: Podlaha – vypnutý riadok, Podložka pod podlahu – upravené čísla a Soklové lišty – vynechané miestnosti a upravené čísla.',
    )
  })

  it('štart „Laminát do izieb“ (definícia) v skripte: v inom byte cez jeho izby; zákazka bez izieb = veta, nič sa nepridá', () => {
    const kroky: KrokSkriptu[] = [{ druh: 'rychlyStart', modul: 'podlaha', nazov: 'Podlaha', start: { druh: 'definicia', id: 'izby' } }]
    const ciel = zakazka(null, INY_BYT, null)
    expect(podlahy(aplikuj(ciel, spustiSkript(ciel, kroky, kontext()).operacie))).toEqual([['laminat', ['b1', 'b5'], 'r5']])
    const mokre = zakazka(null, INY_BYT.filter((m) => m.znacky.includes('mokra')), null)
    const v = spustiSkript(mokre, kroky, kontext())
    expect(v.operacie).toEqual([])
    expect(v.bezMiesta).toEqual([{ nazov: 'Podlaha', modul: 'podlaha', miesto: 'vhodna' }])
  })
})

/** Podlahy a tri doplnky (podložka d1, sokel d2, prechod d3) ako po „Pridať všetky tri“. */
function sDoplnkami(podlahy: Vyskyt[]): KonfigModulu {
  return konfig05({ podlaha: podlahy, podlozka: [doplnok05('d1')], sokel: [doplnok05('d2')], prechod: [doplnok05('d3')] })
}

describe('rýchly štart 05 bez skriptu – bez zmeny', () => {
  it('štart „Laminát do izieb“ nad zákazkou vzoru dá 4 dlaždice (kontrola prostredia testu)', () => {
    expect(Object.keys(rychlyStart(ka(), konfig05({}), 'izby').dlazdice)).toEqual(['podlaha', 'podlozka', 'sokel', 'prechod'])
  })
})
