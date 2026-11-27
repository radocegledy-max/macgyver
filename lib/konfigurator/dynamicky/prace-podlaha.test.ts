/**
 * Práce z príkazu AI pri kartách 05 Podlaha (kolo k16 B3, docs/KONFIGURATOR-PODLAHA.md §8.1): karta, ktorá v zákazke
 * už je, dostane miestnosti (nie druhý laminát); nová karta ako klik na kartu; miestnosti sú povinné (chyba pre model
 * s tým, čo zadať); miestnosť inej podlahy AI nepresúva (veta), všetky obsadené = chyba; rezerva voľbou alebo číslom;
 * karta návrhu „Podlaha – … · navyše“; dávka prejde strážcom. Schéma nástroja sa nemení (test kontextu).
 */
import { describe, expect, it } from 'vitest'

import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { aplikujDavku } from '@/lib/operacie'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { DEFINICIA_05_ID, definicia05, konfig05, miestnosti05, podlaha05, prazdnyKonfig05, rozpocet05, snimka05 } from '@/lib/testy/podlaha'
import type { KontextAkcie } from './akcie'
import { chybaStrazcu } from './overenie'
import { ChybaPrace, popisVyskytu, praceNavrhu, pridajPrace } from './prace'
import { operacieKonfiguratora } from './zosuladenie'

const DEF = definicia05()
const M = miestnosti05()
const k = (x: Partial<KontextAkcie> = {}): KontextAkcie => ({ definicia: DEF, miestnosti: M, vypocet: V, noveId: idVyskytov('n'), ...x })
const podlahy = (c: KonfigModulu) => c.dlazdice.podlaha?.vyskyty.map((v) => [v.parametre.vyrobok, v.miestnosti, v.parametre.rezerva]) ?? []
const bezMedzier = (s: string) => s.replace(/[  ]/g, ' ')

describe('pridajPrace – karty volieb (05)', () => {
  it('nová karta s miestnosťami (voľba id aj presný názov); tá istá karta znova = miestnosti do nej, nie druhý laminát', () => {
    const r = pridajPrace(k(), prazdnyKonfig05(), [
      { dlazdica: 'podlaha', miestnosti: ['Obývačka', 'Spálňa'], volby: { vyrobok: 'laminat' } },
      { dlazdica: 'podlaha', miestnosti: ['m2'], volby: { vyrobok: 'Vinyl SPC, klik' } },
      { dlazdica: 'podlaha', miestnosti: ['Detská izba'], volby: { vyrobok: 'laminat' } },
    ])
    expect(podlahy(r.konfig)).toEqual([
      ['laminat', ['m1', 'm3', 'm4'], 'r5'],
      ['vinyl', ['m2'], 'r5'],
    ])
    expect(r.pridane.map((p) => [p.dlazdica, p.novy])).toEqual([
      ['podlaha', true],
      ['podlaha', true],
      ['podlaha', false],
    ])
    // rezerva ostala predvolená – povie to veta
    expect(r.ponechane.map(bezMedzier)).toEqual(['Podlaha: Rezerva na prerez – 5 % · rovné kladenie', 'Podlaha: Rezerva na prerez – 5 % · rovné kladenie'])
    expect(r.vynechane).toEqual([])
  })

  it('bez voľby karty = predvolená (veta ju povie); miestnosti povinné – bez nich chyba s miestnosťami zákazky', () => {
    const r = pridajPrace(k(), prazdnyKonfig05(), [{ dlazdica: 'podlaha', miestnosti: 'vsetky' }])
    expect(podlahy(r.konfig)).toEqual([['laminat', ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'], 'r5']])
    expect(bezMedzier(r.ponechane[0] as string)).toBe('Podlaha: Podlaha – Laminát HOME Classic, Rezerva na prerez – 5 % · rovné kladenie')
    expect(() => pridajPrace(k(), prazdnyKonfig05(), [{ dlazdica: 'podlaha', volby: { vyrobok: 'laminat' } }])).toThrow(
      new ChybaPrace('„Podlaha“ potrebuje miestnosti – zadaj ich (kódy alebo názvy miestností zákazky, alebo „vsetky“); bez miestností sa nenavrhuje. Miestnosti zákazky: Obývačka, Kuchyňa, Spálňa, Detská izba, Kúpeľňa, WC, Chodba.'),
    )
    expect(() => pridajPrace(k(), prazdnyKonfig05(), [{ dlazdica: 'podlaha', miestnosti: 'predvolene' }])).toThrow(ChybaPrace)
    expect(() => pridajPrace(k(), prazdnyKonfig05(), [{ dlazdica: 'podlaha', miestnosti: ['m1'], mnozstvo: '20' }])).toThrow(/ráta z plochy miestností/)
    expect(() => pridajPrace(k(), prazdnyKonfig05(), [{ dlazdica: 'podlaha', miestnosti: ['m1'], volby: { vyrobok: 'korok' } }])).toThrow(/nemá voľbu „korok“. Na výber: laminat \(Laminát HOME Classic\), vinyl/)
  })

  it('miestnosť inej podlahy AI nepresúva (veta); všetky zadané obsadené = chyba; karta, ktorá miestnosti už má = veta', () => {
    const c = konfig05({ podlaha: [podlaha05('p1', 'vinyl', ['m2', 'm7'])] })
    const r = pridajPrace(k(), c, [{ dlazdica: 'podlaha', miestnosti: ['m1', 'm2'], volby: { vyrobok: 'laminat' } }])
    expect(podlahy(r.konfig)).toEqual([
      ['vinyl', ['m2', 'm7'], 'r5'],
      ['laminat', ['m1'], 'r5'],
    ])
    expect(r.vynechane).toEqual(['Kuchyňa už má inú podlahu (Vinyl SPC, klik) – do „Laminát HOME Classic“ sa nepridala (presun treba spraviť v konfigurátore).'])
    expect(() => pridajPrace(k(), c, [{ dlazdica: 'podlaha', miestnosti: ['Kuchyňa', 'Chodba'], volby: { vyrobok: 'laminat' } }])).toThrow(/všetky zadané miestnosti už majú inú podlahu/)
    const znova = pridajPrace(k(), c, [{ dlazdica: 'podlaha', miestnosti: ['m2'], volby: { vyrobok: 'vinyl' } }])
    expect(znova.konfig).toBe(c)
    expect(znova.pridane).toEqual([])
    expect(znova.vynechane).toEqual(['„Vinyl SPC, klik“ už je v zadaných miestnostiach – nič sa nemení.'])
  })

  it('rezerva voľbou alebo číslom v % (vlastná); iná rezerva pri existujúcej karte = chyba; nad 100 % = chyba s ponukou', () => {
    const r = pridajPrace(k(), prazdnyKonfig05(), [
      { dlazdica: 'podlaha', miestnosti: ['m1'], volby: { vyrobok: 'laminat', rezerva: 'r10' } },
      { dlazdica: 'podlaha', miestnosti: ['m2'], volby: { vyrobok: 'vinyl', rezerva: 8 } },
      { dlazdica: 'podlaha', miestnosti: ['m4'], volby: { vyrobok: 'drevena', rezerva: '7,5 %' } },
    ])
    expect(podlahy(r.konfig)).toEqual([
      ['laminat', ['m1'], 'r10'],
      ['vinyl', ['m2'], '8'],
      ['drevena', ['m4'], '7.5'],
    ])
    expect(r.ponechane).toEqual([])
    expect(() => pridajPrace(k(), r.konfig, [{ dlazdica: 'podlaha', miestnosti: ['m3'], volby: { vyrobok: 'laminat', rezerva: 'r5' } }])).toThrow(/už v zákazke je s inou voľbou „Rezerva na prerez“/)
    // tá istá rezerva pri existujúcej karte prejde
    expect(podlahy(pridajPrace(k(), r.konfig, [{ dlazdica: 'podlaha', miestnosti: ['m3'], volby: { vyrobok: 'laminat', rezerva: 'r10' } }]).konfig)[0]).toEqual(['laminat', ['m1', 'm3'], 'r10'])
    expect(() => pridajPrace(k(), prazdnyKonfig05(), [{ dlazdica: 'podlaha', miestnosti: ['m1'], volby: { rezerva: '120' } }])).toThrow(/alebo číslo v % \(0 – 100\)/)
  })

  it('vypnutá podlaha so zapamätanými voľbami = chyba; doplnky zapne ako klik; karta návrhu a strážca', () => {
    const vypnuta: KonfigModulu = { ...konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1'])] }), dlazdice: { podlaha: { zapnuta: false, vyskyty: [podlaha05('p1', 'laminat', ['m1'])] } } }
    expect(() => pridajPrace(k(), vypnuta, [{ dlazdica: 'podlaha', miestnosti: ['m3'] }])).toThrow(/je vypnutá a pamätá si predošlé voľby/)

    const pred = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1'])] })
    const r = pridajPrace(k(), pred, [{ dlazdica: 'podlaha', miestnosti: ['m3', 'm4'], volby: { vyrobok: 'laminat' } }, { dlazdica: 'podlozka' }, { dlazdica: 'sokel' }, { dlazdica: 'prechod' }])
    expect(Object.keys(r.konfig.dlazdice)).toEqual(['podlaha', 'podlozka', 'sokel', 'prechod'])
    const r0 = rozpocet05(null)
    const z = aplikujDavku(r0, operacieKonfiguratora(r0, { [DEFINICIA_05_ID]: DEF }, { modul: 'podlaha', konfig: pred }, idVyskytov('p'), { ceny: snimka05() }))
    expect(z.ok).toBe(true)
    if (!z.ok) return
    const operacie = operacieKonfiguratora(z.rozpocet, { [DEFINICIA_05_ID]: DEF }, { modul: 'podlaha', konfig: r.konfig }, idVyskytov('q'), { ceny: snimka05() })
    // karta návrhu: existujúca podlaha dostala miestnosti („· navyše“), doplnky sú nové
    expect(praceNavrhu(z.rozpocet, { [DEFINICIA_05_ID]: DEF }, operacie).prace.map(bezMedzier)).toEqual(['Podlaha – Spálňa, Detská izba · laminát · navyše', 'Podložka pod podlahu', 'Soklové lišty', 'Prechodové lišty'])
    const a = aplikujDavku(z.rozpocet, operacie)
    expect(a.ok).toBe(true)
    if (a.ok) expect(chybaStrazcu(z.rozpocet, a.rozpocet, { [DEFINICIA_05_ID]: DEF }, { podlaha: DEFINICIA_05_ID })).toBeNull()
  })

  it('popis výskytu (stav prác pre AI): karta krátko, rezerva mimo predvolenej, vypnutý riadok „neráta sa“', () => {
    const c = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1', 'm3']), podlaha05('p2', 'vinyl', ['m2'], { parametre: { vyrobok: 'vinyl', rezerva: '8' }, hlavnyVypnuty: true })] })
    expect(popisVyskytu(DEF, c, 'podlaha', c.dlazdice.podlaha!.vyskyty[0]!, M)).toBe('Podlaha – Obývačka, Spálňa · laminát')
    expect(bezMedzier(popisVyskytu(DEF, c, 'podlaha', c.dlazdice.podlaha!.vyskyty[1]!, M))).toBe('Podlaha – Kuchyňa · vinyl, 8 %, neráta sa')
  })
})
