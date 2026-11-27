/**
 * Akcie konfigurátora 05 Podlaha (docs/KONFIGURATOR-PODLAHA.md §4.2, §9.1): karta je jedinečná (jedna voľba = najviac
 * jeden výskyt), vlastná karta, „Naraz:“ s presunom z inej podlahy, pás návrhu z 01 jednou dávkou, vypnutý hlavný
 * riadok, vynechanie miestnosti v lištách, vlastná rezerva, číslo pravidla s výberom poľa a ✕ hlavnej súčasti.
 */
import { describe, expect, it } from 'vitest'
import { generujModul } from '@/lib/kalkulacia/konfigurator'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia04, konfig04, vec04 } from '@/lib/testy/elektroinstalacia'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definicia05, doplnok05, ine01, konfig05, miestnosti05, podlaha05, prazdnyKonfig05, PRIRAZKA_05, sDoplnkami05, vstup05 } from '@/lib/testy/podlaha'
import {
  nastavCisloSucasti,
  odoberRiadok,
  prepniHlavnyRiadok,
  prepniVynechanu,
  pridajKartu,
  pridajMiestnosti,
  pridajPodlaPrepojenia,
  pridajVlastnuKartu,
  rychlyStart,
  zvolRezervu,
  type KontextAkcie,
} from './akcie'

const def = definicia05()
const M = miestnosti05()
const k = (x: Partial<KontextAkcie> = {}): KontextAkcie => ({ definicia: def, miestnosti: M, vypocet: V, noveId: idVyskytov('n'), ...x })
const vyskyty = (konfig: KonfigModulu) => konfig.dlazdice.podlaha?.vyskyty.map((v) => [v.id, v.parametre.vyrobok, v.miestnosti]) ?? []
const zaklad = { snimka: undefined, prirazka: PRIRAZKA_05 }
/** Výskyt plávajúcej podlahy 01 (typ pokládky a miestnosti) pre prepojenie. */
const pl = (id: string, typ: string, miestnosti: string[]) => ({ id, parametre: { typ }, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {} })

describe('pridajKartu – jedna voľba najviac v jednom výskyte', () => {
  it('karta bez výskytu pridá výskyt s voľbou bez miestností; karta s výskytom ho iba otvorí; ďalšia karta = ďalší výskyt', () => {
    const r = pridajKartu(k(), prazdnyKonfig05(), 'podlaha', 'laminat')
    expect(r).toMatchObject({ vyskyt: 'n01', novy: true })
    expect(r.konfig.dlazdice.podlaha).toEqual({ zapnuta: true, vyskyty: [expect.objectContaining({ id: 'n01', parametre: { vyrobok: 'laminat', rezerva: 'r5' }, miestnosti: [] })] })
    const znova = pridajKartu(k(), r.konfig, 'podlaha', 'laminat')
    expect(znova).toEqual({ konfig: r.konfig, vyskyt: 'n01', novy: false })
    const druha = pridajKartu(k({ noveId: idVyskytov('m') }), r.konfig, 'podlaha', 'vinyl')
    expect(vyskyty(druha.konfig)).toEqual([
      ['n01', 'laminat', []],
      ['m01', 'vinyl', []],
    ])
  })

  it('vypnutá dlaždica: zapamätaný výskyt tej voľby sa zapne s ním, inej voľby nahradí nový; neznáma voľba a dlaždica bez kariet = bez zmeny', () => {
    const vypnuta: KonfigModulu = { ...prazdnyKonfig05(), dlazdice: { podlaha: { zapnuta: false, vyskyty: [podlaha05('p1', 'laminat', ['m1']), podlaha05('p2', 'vinyl', ['m2'])] } } }
    const r = pridajKartu(k(), vypnuta, 'podlaha', 'vinyl')
    expect(r).toMatchObject({ vyskyt: 'p2', novy: false })
    expect(r.konfig.dlazdice.podlaha).toEqual({ zapnuta: true, vyskyty: [podlaha05('p2', 'vinyl', ['m2'])] })
    const ina = pridajKartu(k(), vypnuta, 'podlaha', 'drevena')
    expect(vyskyty(ina.konfig)).toEqual([['n01', 'drevena', []]])
    expect(pridajKartu(k(), vypnuta, 'podlaha', 'neznama')).toEqual({ konfig: vypnuta, vyskyt: null, novy: false })
    expect(pridajKartu(k(), vypnuta, 'sokel', 'laminat').vyskyt).toBeNull()
    expect(pridajKartu(k(), vypnuta, 'nie', 'laminat').vyskyt).toBeNull()
    // výskyt bez hodnoty parametra má predvolenú voľbu (laminát)
    const bezHodnoty = konfig05({ podlaha: [{ ...podlaha05('p1', 'laminat', ['m1']), parametre: {} }] })
    expect(pridajKartu(k(), bezHodnoty, 'podlaha', 'laminat')).toMatchObject({ vyskyt: 'p1', novy: false })
  })

  it('pridajVlastnuKartu: „+ Iná podlaha“ Korok 35 € – vlastná voľba so značkou podložky, výskyt a prepis ceny jednou zmenou; chyby formulára', () => {
    const r = pridajVlastnuKartu(k(), konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1'])] }), 'podlaha', { nazov: 'Korok', a: null, b: null, cena: '35', percento: null, vyska: null }, zaklad)
    if (!r.ok) throw new Error(r.chyba)
    expect(r.vyskyt).toBe('n02')
    expect(r.konfig.vlastneVolby['podlaha.vyrobok']).toEqual([{ id: 'x-n01', nazov: 'Korok', kratko: null, nazovVRiadku: null, neutralna: false, znacky: ['podlozka'], katalog: null, rozmer: null }])
    expect(vyskyty(r.konfig)).toEqual([
      ['p1', 'laminat', ['m1']],
      ['n02', 'x-n01', []],
    ])
    expect(r.konfig.prepisyCien['podlaha.vyrobok.x-n01']).toEqual({ predajMj: '35', nakupMj: '29.1667' })
    // prvý výskyt dlaždice (vypnutá / bez výskytu)
    const prvy = pridajVlastnuKartu(k(), prazdnyKonfig05(), 'podlaha', { nazov: 'Korok', a: null, b: null, cena: '35', percento: null, vyska: null }, zaklad)
    expect(prvy.ok && vyskyty(prvy.konfig)).toEqual([['n02', 'x-n01', []]])
    expect(pridajVlastnuKartu(k(), prazdnyKonfig05(), 'podlaha', { nazov: ' ', a: null, b: null, cena: '35', percento: null, vyska: null }, zaklad)).toEqual({ ok: false, pole: 'nazov', chyba: 'Doplňte názov.' })
    expect(pridajVlastnuKartu(k(), prazdnyKonfig05(), 'podlaha', { nazov: 'Korok', a: null, b: null, cena: null, percento: null, vyska: null }, zaklad)).toEqual({ ok: false, pole: 'cena', chyba: 'Doplňte cenu.' })
    expect(pridajVlastnuKartu(k(), prazdnyKonfig05(), 'sokel', { nazov: 'Korok', a: null, b: null, cena: '1', percento: null, vyska: null }, zaklad)).toMatchObject({ ok: false, pole: 'nazov' })
    const bezVlastnej = definicia05()
    ;(bezVlastnej.kroky[0]!.dlazdice[0]!.parametre[0] as { vlastna: unknown }).vlastna = null
    expect(pridajVlastnuKartu(k({ definicia: bezVlastnej }), prazdnyKonfig05(), 'podlaha', { nazov: 'Korok', a: null, b: null, cena: '1', percento: null, vyska: null }, zaklad)).toMatchObject({ ok: false })
  })
})

describe('„Naraz:“, pás návrhu a prepojenie', () => {
  it('pridajMiestnosti: pridá chýbajúce (iba pridáva), presunie miestnosť z inej podlahy, zruší vlastné množstvo', () => {
    const s = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m3']), podlaha05('p2', 'vinyl', ['m1', 'm2'])] })
    const r = pridajMiestnosti(def, s, 'podlaha', 'p1', ['m1', 'm3', 'm4', 'm4'])
    expect(vyskyty(r.konfig)).toEqual([
      ['p1', 'laminat', ['m3', 'm1', 'm4']],
      ['p2', 'vinyl', ['m2']],
    ])
    expect(r.presunute).toEqual([{ kod: 'm1', z: { dlazdica: 'podlaha', vyskyt: 'p2' } }])
    expect(pridajMiestnosti(def, r.konfig, 'podlaha', 'p1', ['m1'])).toEqual({ konfig: r.konfig, presunute: [] })
    expect(pridajMiestnosti(def, s, 'podlaha', 'nie', ['m1']).konfig).toBe(s)
    const vlastne = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1'], { vlastne: '12' })] })
    expect(pridajMiestnosti(def, vlastne, 'podlaha', 'p1', ['m1']).konfig.dlazdice.podlaha?.vyskyty[0]).toMatchObject({ vlastne: null, miestnosti: ['m1'] })
    // dlaždica bez skupiny miestností: nič sa nepresúva
    const bezSkupiny = definicia05()
    bezSkupiny.kroky[0]!.dlazdice[0]!.skupinaMiestnosti = null
    expect(pridajMiestnosti(bezSkupiny, s, 'podlaha', 'p1', ['m1']).presunute).toEqual([])
  })

  it('pridajPodlaPrepojenia: laminát z 01 do Obývačky, Spálne, Detskej izby a Chodby jednou zmenou; miestnosti s podlahou sa preskočia; lam + vin = dve karty', () => {
    const r = pridajPodlaPrepojenia(k({ ine: ine01() }), prazdnyKonfig05(), 'podlaha')
    expect(r.pridane).toEqual([{ volba: 'laminat', vyskyt: 'n01', kody: ['m1', 'm3', 'm4', 'm7'] }])
    expect(vyskyty(r.konfig)).toEqual([['n01', 'laminat', ['m1', 'm3', 'm4', 'm7']]])
    expect(generujModul(vstup05(r.konfig)).riadky[0]?.mnozstvo).toBe('55.9')
    // Chodba už má vinyl – laminát iba do zvyšných, existujúci laminát dostane miestnosti
    const s = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1']), podlaha05('p2', 'vinyl', ['m7'])] })
    const zvysok = pridajPodlaPrepojenia(k(), s, 'podlaha', ine01())
    expect(zvysok.pridane).toEqual([{ volba: 'laminat', vyskyt: 'p1', kody: ['m3', 'm4'] }])
    expect(vyskyty(zvysok.konfig)).toEqual([
      ['p1', 'laminat', ['m1', 'm3', 'm4']],
      ['p2', 'vinyl', ['m7']],
    ])
    const dve = pridajPodlaPrepojenia(k(), prazdnyKonfig05(), 'podlaha', ine01([pl('a', 'lam', ['m1', 'm3']), pl('b', 'vin', ['m2'])]))
    expect(dve.pridane.map((p) => [p.volba, p.kody])).toEqual([
      ['laminat', ['m1', 'm3']],
      ['vinyl', ['m2']],
    ])
    expect(pridajPodlaPrepojenia(k(), prazdnyKonfig05(), 'podlaha')).toEqual({ konfig: prazdnyKonfig05(), pridane: [] })
    expect(pridajPodlaPrepojenia(k(), prazdnyKonfig05(), 'nie', ine01()).pridane).toEqual([])
    // voľba, ktorú parameter kariet nemá (zmenená definícia), sa preskočí
    const bezVinylu = definicia05()
    const par = bezVinylu.kroky[0]!.dlazdice[0]!.parametre[0] as { volby: { id: string }[] }
    par.volby = par.volby.filter((o) => o.id !== 'laminat')
    expect(pridajPodlaPrepojenia(k({ definicia: bezVinylu }), prazdnyKonfig05(), 'podlaha', ine01()).pridane).toEqual([])
  })

  it('rýchly štart s prepojením z kontextu (`KontextAkcie.ine`)', () => {
    const r = rychlyStart(k({ ine: ine01() }), prazdnyKonfig05(), 'pokladka')
    expect(vyskyty(r)).toEqual([['n01', 'laminat', ['m1', 'm3', 'm4', 'm7']]])
    expect(Object.keys(r.dlazdice).sort()).toEqual(['podlaha', 'podlozka', 'prechod', 'sokel'])
  })
})

describe('hlavný riadok, vynechané miestnosti, rezerva, číslo pravidla, ✕ hlavnej súčasti', () => {
  it('prepniHlavnyRiadok vypne a zapne riadok podlahy', () => {
    const s = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1'])] })
    const vyp = prepniHlavnyRiadok(s, 'podlaha', 'p1')
    expect(vyp.dlazdice.podlaha?.vyskyty[0]?.hlavnyVypnuty).toBe(true)
    expect(prepniHlavnyRiadok(vyp, 'podlaha', 'p1').dlazdice.podlaha?.vyskyty[0]).toEqual(podlaha05('p1', 'laminat', ['m1']))
  })

  it('prepniVynechanu: kód do / z vynechaných (zoradené), prázdne pole zanikne', () => {
    const s = sDoplnkami05([podlaha05('p1', 'laminat', ['m1', 'm7'])])
    const a = prepniVynechanu(s, 'sokel', 'd2', 'm7')
    const b = prepniVynechanu(a, 'sokel', 'd2', 'm1')
    expect(b.dlazdice.sokel?.vyskyty[0]?.vynechane).toEqual(['m1', 'm7'])
    const c = prepniVynechanu(prepniVynechanu(b, 'sokel', 'd2', 'm7'), 'sokel', 'd2', 'm1')
    expect(c.dlazdice.sokel?.vyskyty[0]).toEqual(doplnok05('d2'))
  })

  it('zvolRezervu: vlastné percento kanonicky (8, 8,5), null = predvolená, neplatné bez zmeny', () => {
    const s = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1'])] })
    expect(zvolRezervu(s, 'podlaha', 'p1', 'rezerva', '8').dlazdice.podlaha?.vyskyty[0]?.parametre.rezerva).toBe('8')
    expect(zvolRezervu(s, 'podlaha', 'p1', 'rezerva', '8.50').dlazdice.podlaha?.vyskyty[0]?.parametre.rezerva).toBe('8.5')
    expect(zvolRezervu(s, 'podlaha', 'p1', 'rezerva', null).dlazdice.podlaha?.vyskyty[0]?.parametre).toEqual({ vyrobok: 'laminat' })
    expect(zvolRezervu(s, 'podlaha', 'p1', 'rezerva', '101')).toBe(s)
    expect(zvolRezervu(s, 'podlaha', 'p1', 'rezerva', '-1')).toBe(s)
  })

  it('nastavCisloSucasti s poľom: lišty rezerva a dĺžka (desatinná), podložka m² v balení (desatinné), pôvodné hodnoty prepis zrušia, neplatné bez zmeny', () => {
    const s = sDoplnkami05([podlaha05('p1', 'laminat', ['m1'])])
    const stav = (x: KonfigModulu, id: string) => x.dlazdice[id]?.vyskyty[0]?.sucasti
    const r = nastavCisloSucasti(k(), s, 'sokel', 'd2', 'lista', '10', 'rezerva')
    const dl = nastavCisloSucasti(k(), r, 'sokel', 'd2', 'lista', '2.50', 'delitel')
    expect(stav(dl, 'sokel')).toEqual({ lista: { rezerva: '10', delitel: '2.5' } })
    expect(stav(nastavCisloSucasti(k(), nastavCisloSucasti(k(), dl, 'sokel', 'd2', 'lista', '5', 'rezerva'), 'sokel', 'd2', 'lista', null, 'delitel'), 'sokel')).toEqual({})
    for (const [h, pole] of [['101', 'rezerva'], ['0', 'delitel'], ['1000', 'delitel'], ['x', 'rezerva'], ['3', 'krat']] as const) {
      expect(nastavCisloSucasti(k(), s, 'sokel', 'd2', 'lista', h, pole)).toBe(s)
    }
    // bez poľa: pravidlo bez `krat` a bez deliteľa kusov – nič
    expect(nastavCisloSucasti(k(), s, 'sokel', 'd2', 'lista', '3')).toBe(s)
    // podložka: deliteľ plochy desatinný (12,5 m² v balení); deliteľ kusov ostáva celé číslo (04)
    expect(stav(nastavCisloSucasti(k(), s, 'podlozka', 'd1', 'podlozka', '12.5'), 'podlozka')).toEqual({ podlozka: { delitel: '12.5' } })
    const d4 = definicia04()
    const r4 = nastavCisloSucasti({ definicia: d4 }, konfig04({ rozvadzac: [vec04('r', {})] }), 'rozvadzac', 'r', 'b16', '2.6', 'delitel')
    expect(r4.dlazdice.rozvadzac?.vyskyty[0]?.sucasti).toEqual({ b16: { delitel: '3' } })
  })

  it('odoberRiadok s definíciou: ✕ hlavnej súčasti odoberie výskyt (podložka sa vypne), hlavný riadok podlahy odoberie podlahu; bez definície súčasť iba vypne', () => {
    const s = sDoplnkami05([podlaha05('p1', 'laminat', ['m1'])])
    const r = odoberRiadok(s, 'd1:podlozka', undefined, def)
    expect(r).toMatchObject({ dlazdica: 'podlozka', sucast: 'podlozka' })
    expect(r.konfig.dlazdice.podlozka).toEqual({ zapnuta: false, vyskyty: [doplnok05('d1')] })
    expect(odoberRiadok(s, 'd1:podlozka').konfig.dlazdice.podlozka?.vyskyty[0]?.sucasti).toEqual({ podlozka: { zapnuta: false } })
    expect(odoberRiadok(s, 'p1:hl', undefined, def).konfig.dlazdice.podlaha?.zapnuta).toBe(false)
    // súčasť, ktorá nie je hlavná (zmenená definícia), sa iba vypne
    const bez = definicia05()
    delete bez.kroky[1]!.dlazdice[1]!.sucasti[0]!.hlavna
    expect(odoberRiadok(s, 'd2:lista', undefined, bez).konfig.dlazdice.sokel?.vyskyty[0]?.sucasti).toEqual({ lista: { zapnuta: false } })
  })
})
