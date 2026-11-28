/**
 * Práce z príkazu AI (`navrhni_prace` → `pridajPrace`) pri nových tvaroch kola k17 (docs/KOLO-K17.md U27): karta veci
 * (kusy do karty s voľbou, predvolená karta), plochy práce iného konfigurátora (miestnosti vyberú plochy, bez nich všetky
 * voľné; existujúca karta dostane plochy navyše; plocha inej karty sa nepresúva) a číselný parameter veci. Schéma
 * nástroja sa nemení (`kontext.test.ts`).
 */
import { describe, expect, it } from 'vitest'

import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { Vyskyt, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import { definiciaK17, konfigK17, vecK17, vyskytK17 } from '@/lib/testy/jadro-k17'
import { definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import type { KontextAkcie } from './akcie'
import { ChybaPrace, pridajPrace } from './prace'

const M = miestnostiVzoru()
const pokladka = (id: string, miestnosti: string[]): Vyskyt => ({ id, parametre: {}, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {} })
/** 01: dlažba v Kuchyni (d1), v Kúpeľni a WC (d2); obklad v Kúpeľni (o1). */
const ZDROJE: Record<string, ZdrojPrac> = {
  'stavba-praca': {
    zapnuty: true,
    definicia: definicia01(),
    konfig: prazdnyKonfig({ dlazdice: { dlazba: { zapnuta: true, vyskyty: [pokladka('d1', ['m2']), pokladka('d2', ['m5', 'm6'])] }, obklad: { zapnuta: true, vyskyty: [pokladka('o1', ['m5'])] } } }),
  },
}
const k = (x: Partial<KontextAkcie> = {}): KontextAkcie => ({ definicia: definiciaK17(), miestnosti: M, vypocet: V, noveId: idVyskytov('n'), zdroje: ZDROJE, ...x })

describe('navrhni_prace – karta veci (U10)', () => {
  it('voľba karty = karta s kusmi; nepovedaná = predvolená karta; tá istá voľba = kusy do nej', () => {
    const r = pridajPrace(k(), konfigK17(), [{ dlazdica: 'svietidlo', miestnosti: ['m2'], volby: { typ: 'nastenne' }, kusy: '3' }])
    expect(r.konfig.dlazdice.svietidlo?.vyskyty.map((v) => [v.parametre.typ, v.rozmiestnenie?.miestnosti])).toEqual([['nastenne', { m2: '3' }]])
    expect(r.pridane[0]).toMatchObject({ dlazdica: 'svietidlo', novy: true, kusy: [{ kod: 'm2', kusy: '3' }] })
    const p = pridajPrace(k({ noveId: idVyskytov('p') }), r.konfig, [{ dlazdica: 'svietidlo', miestnosti: ['m1'] }, { dlazdica: 'svietidlo', miestnosti: ['m6'], volby: { typ: 'nastenne' } }])
    expect(p.konfig.dlazdice.svietidlo?.vyskyty.map((v) => [v.parametre.typ, v.rozmiestnenie?.miestnosti])).toEqual([
      ['nastenne', { m2: '3', m6: '1' }],
      ['plafon', { m1: '1' }],
    ])
  })
})

describe('navrhni_prace – plochy práce iného konfigurátora (U1)', () => {
  it('miestnosti vyberú plochy, ktoré ich majú; bez miestností všetky voľné; kusy ani množstvo nie', () => {
    const r = pridajPrace(k(), konfigK17(), [{ dlazdica: 'dlazba', miestnosti: ['m5'] }])
    expect(r.konfig.dlazdice.dlazba?.vyskyty.map((v) => [v.parametre.vyrobok, v.plochy])).toEqual([['d60', ['d2']]])
    expect(r.pridane[0]).toMatchObject({ dlazdica: 'dlazba', novy: true })
    // existujúca karta dostane voľné plochy navyše
    const vsetky = pridajPrace(k({ noveId: idVyskytov('p') }), r.konfig, [{ dlazdica: 'dlazba' }])
    expect(vsetky.konfig.dlazdice.dlazba?.vyskyty.map((v) => v.plochy)).toEqual([['d1', 'd2']])
    expect(vsetky.pridane[0]).toMatchObject({ novy: false })
    // nič voľné v zadaných miestnostiach – veta, nič sa nemení
    const znova = pridajPrace(k(), vsetky.konfig, [{ dlazdica: 'dlazba', miestnosti: ['m2'] }])
    expect(znova.konfig).toBe(vsetky.konfig)
    expect(znova.vynechane).toEqual(['„Dlažba 60 × 60“ už má plochy v zadaných miestnostiach – nič sa nemení.'])
    expect(() => pridajPrace(k(), konfigK17(), [{ dlazdica: 'dlazba', kusy: '2' }])).toThrow(ChybaPrace)
    // miestnosť bez pokládky v 01 – chyba pre model
    expect(() => pridajPrace(k(), konfigK17(), [{ dlazdica: 'dlazba', miestnosti: ['m3'] }])).toThrow(/nemá voľnú plochu v zadaných miestnostiach/)
    // bez zdroja (01 nie je) – nič voľné
    expect(() => pridajPrace(k({ zdroje: {} }), konfigK17(), [{ dlazdica: 'dlazba' }])).toThrow(/nemá voľnú plochu/)
  })

  it('plocha inej karty sa nepresúva – veta; mozaika podľa mapovania prepojenia', () => {
    const c = konfigK17({ obklad: [vyskytK17('ob', { parametre: { vyrobok: 'moz' }, plochy: ['o1'] })] })
    expect(() => pridajPrace(k(), c, [{ dlazdica: 'obklad', miestnosti: ['m5'] }])).toThrow(ChybaPrace)
  })
})

describe('navrhni_prace – číselný parameter veci a karta bez predvolenej voľby', () => {
  it('„trasa“ ako číslo v m (ako „3,6 m“ v pravidle bez AI); karta veci bez predvolenej voľby potrebuje voľbu', () => {
    const r = pridajPrace(k(), konfigK17(), [{ dlazdica: 'klima', miestnosti: ['m3'], volby: { trasa: '8' } }])
    expect(r.konfig.dlazdice.klima?.vyskyty[0]?.parametre).toMatchObject({ trasa: '8' })
    const def = definiciaK17()
    const bez = { ...def, kroky: def.kroky.map((x) => ({ ...x, dlazdice: x.dlazdice.map((d) => (d.id === 'svietidlo' ? { ...d, parametre: d.parametre.map((p) => (p.id === 'typ' && p.typ === 'cena' ? { ...p, predvolena: null, bezPredvolenej: true as const } : p)) } : d)) })) }
    expect(() => pridajPrace(k({ definicia: bez }), konfigK17(), [{ dlazdica: 'svietidlo', miestnosti: ['m1'] }])).toThrow(/zadaj, ktorú voľbu „Svietidlo“/)
    expect(vecK17).toBeTypeOf('function')
  })
})
