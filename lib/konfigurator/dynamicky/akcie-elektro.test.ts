/**
 * Akcie mriežky konfigurátora 04 (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §4.2, §4.3): počet na mieste presne (aj stĺpec
 * bez výskytu), „−“ v mriežke výskyt nezruší, nový stĺpec bez kusu, voľba v stĺpci bez výskytu, „Vyplniť zvyčajné
 * počty“ a „Navrhnúť“, číslo pravidla v zákazke (na kus, deliteľ) a ✕ zlúčeného riadku jednou zmenou volieb. Mimo
 * mriežky (03, Spotrebiče 04) platí doterajšie správanie.
 */
import { describe, expect, it } from 'vitest'
import { generujModul } from '@/lib/kalkulacia/konfigurator'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definicia04, idKatalogu04, konfig04, miestnostiSablony04, prazdnyKonfig04, vec04, vstup04, vypinac04 } from '@/lib/testy/elektroinstalacia'
import { nastavCisloSucasti, nastavKusyVMiestnosti, odoberRiadok, odoberVyskyt, pridajVyskyt, uberKus, vyplnZvycajne, zvolParameterStlpca, type KontextAkcie } from './akcie'

const def = definicia04()
const M = miestnostiSablony04()
const k = (x: Partial<KontextAkcie> = {}): KontextAkcie => ({ definicia: def, miestnosti: M, vypocet: V, noveId: idVyskytov('n'), ...x })
const rozm = (konfig: KonfigModulu, id: string) => konfig.dlazdice[id]?.vyskyty.map((v) => v.rozmiestnenie)

describe('nastavKusyVMiestnosti', () => {
  it('stĺpec bez výskytu: zapne vec s novým výskytom (zapamätaný výskyt vypnutej veci nahradí); 0 tam nič nemení', () => {
    const r = nastavKusyVMiestnosti(k(), prazdnyKonfig04(), 'zasuvky', null, 'm2', 10)
    expect(r).toMatchObject({ vyskyt: 'n01', odobrate: null })
    expect(r.konfig.dlazdice.zasuvky).toEqual({ zapnuta: true, vyskyty: [expect.objectContaining({ id: 'n01', parametre: { co: 'novy', stena: 'bet' }, rozmiestnenie: { miestnosti: { m2: '10' }, inde: '0' } })] })
    const vypnuta = { ...prazdnyKonfig04(), dlazdice: { zasuvky: { zapnuta: false, vyskyty: [vec04('stary', { m1: 3 })] } } }
    expect(rozm(nastavKusyVMiestnosti(k(), vypnuta, 'zasuvky', null, null, 2).konfig, 'zasuvky')).toEqual([{ miestnosti: {}, inde: '2' }])
    const nula = nastavKusyVMiestnosti(k(), prazdnyKonfig04(), 'zasuvky', null, 'm1', 0)
    expect(nula.konfig).toEqual(prazdnyKonfig04())
    expect(nula.vyskyt).toBeNull()
  })

  it('existujúci stĺpec: presný počet (zaokrúhlený, 0 – 9 999), zaniknuté kódy do „Inde“; v mriežke pri 0 výskyt ostane', () => {
    const s = konfig04({ zasuvky: [vec04('z', { m1: 6, m99: 2 })] })
    expect(rozm(nastavKusyVMiestnosti(k(), s, 'zasuvky', 'z', 'm1', 3.4).konfig, 'zasuvky')).toEqual([{ miestnosti: { m1: '3' }, inde: '2' }])
    expect(rozm(nastavKusyVMiestnosti(k(), s, 'zasuvky', 'z', null, 20000).konfig, 'zasuvky')).toEqual([{ miestnosti: { m1: '6' }, inde: '9999' }])
    const nula = nastavKusyVMiestnosti(k(), konfig04({ zasuvky: [vec04('z', { m1: 6 })] }), 'zasuvky', 'z', 'm1', 0)
    expect(nula).toMatchObject({ vyskyt: 'z', odobrate: null })
    expect(rozm(nula.konfig, 'zasuvky')).toEqual([{ miestnosti: {}, inde: '0' }])
    expect(nula.konfig.dlazdice.zasuvky?.zapnuta).toBe(true)
  })

  it('mimo mriežky (TV zásuvka): klesnutie na 0 ako „−“ pri poslednom kuse; neplatné vstupy bez zmeny', () => {
    const tv = konfig04({ tv: [vec04('t', { m1: 2 })] })
    const r = nastavKusyVMiestnosti(k(), tv, 'tv', 't', 'm1', 0)
    expect(r).toMatchObject({ vyskyt: 't', odobrate: 'dlazdica' })
    expect(r.konfig.dlazdice.tv).toEqual({ zapnuta: false, vyskyty: [vec04('t', { m1: 2 })] })
    const dva = konfig04({ tv: [vec04('t', { m1: 2 }), vec04('u', { m2: 1 })] })
    expect(nastavKusyVMiestnosti(k(), dva, 'tv', 'u', 'm2', 0)).toMatchObject({ vyskyt: null, odobrate: 'vyskyt' })
    for (const [id, vy, kod, n] of [
      ['rozvadzac', null, 'm1', 1],
      ['zasuvky', null, 'm42', 1],
      ['zasuvky', null, 'm1', Number.NaN],
      ['nie', null, 'm1', 1],
    ] as const) {
      expect(nastavKusyVMiestnosti(k(), tv, id, vy, kod, n).konfig).toBe(tv)
    }
    expect(nastavKusyVMiestnosti(k(), tv, 'tv', 'iny', 'm1', 1).konfig).toBe(tv)
  })
})

describe('stĺpce mriežky', () => {
  it('„−“ v mriežke posledný kus výskyt nezruší; mimo mriežky vypne vec ako v 03', () => {
    const s = konfig04({ zasuvky: [vec04('z', { m1: 1 })], tv: [vec04('t', { m1: 1 })] })
    const z = uberKus(k(), s, 'zasuvky', 'z', 'm1')
    expect(z.odobrate).toBeNull()
    expect(z.konfig.dlazdice.zasuvky).toEqual({ zapnuta: true, vyskyty: [{ ...vec04('z', {}), rozmiestnenie: { miestnosti: {}, inde: '0' } }] })
    expect(uberKus(k(), s, 'tv', 't', 'm1').odobrate).toBe('dlazdica')
  })

  it('„+ Pridať ďalšie …“ v mriežke: nový stĺpec bez kusu; stĺpec bez výskytu sa najprv stane prázdnym výskytom', () => {
    const s = konfig04({ zasuvky: [vec04('z', { m1: 3 })] })
    const r = pridajVyskyt(k(), s, 'zasuvky')
    expect(r.vyskyt).toBe('n01')
    expect(rozm(r.konfig, 'zasuvky')).toEqual([{ miestnosti: { m1: '3' }, inde: '0' }, { miestnosti: {}, inde: '0' }])
    const bez = pridajVyskyt(k(), prazdnyKonfig04(), 'vypinace')
    expect(bez.konfig.dlazdice.vypinace?.vyskyty.map((v) => [v.id, v.rozmiestnenie])).toEqual([
      ['n01', { miestnosti: {}, inde: '0' }],
      ['n02', { miestnosti: {}, inde: '0' }],
    ])
    expect(bez.vyskyt).toBe('n02')
    // ✕ v hlavičke stĺpca: posledný výskyt vec vypne (bez zmeny)
    expect(odoberVyskyt(s, 'zasuvky', 'z').dlazdice.zasuvky?.zapnuta).toBe(false)
  })

  it('voľba v stĺpci bez výskytu založí prázdny výskyt (kus nepribudne); v existujúcom ako zvolParameter', () => {
    const r = zvolParameterStlpca(k(), prazdnyKonfig04(), 'zasuvky', null, 'stena', 'sdk')
    expect(r.vyskyt).toBe('n01')
    expect(r.konfig.dlazdice.zasuvky?.vyskyty).toEqual([expect.objectContaining({ parametre: { co: 'novy', stena: 'sdk' }, rozmiestnenie: { miestnosti: {}, inde: '0' } })])
    const s = konfig04({ zasuvky: [vec04('z', { m1: 3 })] })
    expect(zvolParameterStlpca(k(), s, 'zasuvky', 'z', 'co', 'vymena').konfig.dlazdice.zasuvky?.vyskyty[0]?.parametre).toEqual({ co: 'vymena' })
    expect(zvolParameterStlpca(k(), s, 'zasuvky', null, 'co', 'vymena')).toMatchObject({ vyskyt: 'z' })
    expect(zvolParameterStlpca(k(), s, 'rozvadzac', null, 'co', 'vymena')).toEqual({ konfig: s, vyskyt: null })
  })
})

describe('vyplnZvycajne („Vyplniť zvyčajné počty“, „Navrhnúť“)', () => {
  it('prázdna mriežka: 25 zásuviek, 12 vypínačov, 16 svetiel, 3 internet; nič na vyplnenie = tie isté voľby', () => {
    const r = vyplnZvycajne(k(), prazdnyKonfig04(), 'miestnosti')
    expect(r.pridane.map((x) => [x.dlazdica, x.kusy])).toEqual([
      ['zasuvky', '25'],
      ['vypinace', '12'],
      ['svetla', '16'],
      ['internet', '3'],
    ])
    expect(rozm(r.konfig, 'internet')).toEqual([{ miestnosti: { m1: '1', m3: '1', m4: '1' }, inde: '0' }])
    const znova = vyplnZvycajne(k(), r.konfig, 'miestnosti')
    expect(znova).toEqual({ konfig: r.konfig, pridane: [] })
    expect(vyplnZvycajne(k(), prazdnyKonfig04(), 'nie')).toEqual({ konfig: prazdnyKonfig04(), pridane: [] })
    expect(vyplnZvycajne(k(), prazdnyKonfig04(), 'spotrebice').pridane).toEqual([])
  })

  it('vyplní iba prázdne riadky do prvého výskytu; „Navrhnúť“ jednu miestnosť; vypnutá vec dostane nový výskyt; skrytá iba zapnutá', () => {
    const s = konfig04({ zasuvky: [vec04('z', { m2: 10 }), vec04('z2', { m3: 1 })], svetla: [vec04('s', { m1: 1 })] })
    const r = vyplnZvycajne(k(), s, 'miestnosti')
    // prázdne riadky: m4, m5, m6, m7 (Obývačka má svetlo, Kuchyňa a Spálňa zásuvky)
    expect(rozm(r.konfig, 'zasuvky')).toEqual([{ miestnosti: { m2: '10', m4: '4', m5: '2', m7: '2' }, inde: '0' }, { miestnosti: { m3: '1' }, inde: '0' }])
    expect(r.pridane.find((x) => x.dlazdica === 'zasuvky')).toEqual({ dlazdica: 'zasuvky', vyskyt: 'z', kusy: '8' })
    const navrh = vyplnZvycajne(k(), s, 'miestnosti', ['m1'])
    expect(rozm(navrh.konfig, 'zasuvky')?.[0]).toEqual({ miestnosti: { m1: '6', m2: '10' }, inde: '0' })
    const vypnuta = { ...prazdnyKonfig04(), dlazdice: { internet: { zapnuta: false, vyskyty: [vec04('i', { m1: 5 })] } } }
    expect(rozm(vyplnZvycajne(k(), vypnuta, 'miestnosti').konfig, 'internet')).toEqual([{ miestnosti: { m1: '1', m3: '1', m4: '1' }, inde: '0' }])
    const skryta = definicia04()
    skryta.kroky[0]!.dlazdice = skryta.kroky[0]!.dlazdice.map((dl) => (dl.id === 'internet' ? { ...dl, skryta: true } : dl))
    expect(vyplnZvycajne(k({ definicia: skryta }), prazdnyKonfig04(), 'miestnosti').pridane.map((x) => x.dlazdica)).toEqual(['zasuvky', 'vypinace', 'svetla'])
    expect(vyplnZvycajne(k({ definicia: skryta }), konfig04({ internet: [vec04('i', {})] }), 'miestnosti').pridane.map((x) => x.dlazdica)).toContain('internet')
  })
})

describe('nastavCisloSucasti („4 m na kus“, „1 na každé [5]“)', () => {
  it('na kus a deliteľ upraviteľnej súčasti; hodnota z definície alebo null = pôvodné; neplatné a neupraviteľné bez zmeny', () => {
    const s = konfig04({ zasuvky: [vec04('z', { m1: 1 })], rozvadzac: [vypinac04('r')] })
    const kabel = nastavCisloSucasti(k(), s, 'zasuvky', 'z', 'kabel', '5.5')
    expect(kabel.dlazdice.zasuvky?.vyskyty[0]?.sucasti).toEqual({ kabel: { krat: '5.5' } })
    expect(nastavCisloSucasti(k(), kabel, 'zasuvky', 'z', 'kabel', '4').dlazdice.zasuvky?.vyskyty[0]?.sucasti).toEqual({})
    expect(nastavCisloSucasti(k(), kabel, 'zasuvky', 'z', 'kabel', null).dlazdice.zasuvky?.vyskyty[0]?.sucasti).toEqual({})
    const b16 = nastavCisloSucasti(k(), s, 'rozvadzac', 'r', 'b16', '5.4')
    expect(b16.dlazdice.rozvadzac?.vyskyty[0]?.sucasti).toEqual({ b16: { delitel: '5' } })
    // ostatné stavy súčasti ostávajú
    const zap = nastavCisloSucasti(k(), { ...s, dlazdice: { ...s.dlazdice, rozvadzac: { zapnuta: true, vyskyty: [vypinac04('r', { sucasti: { b16: { zapnuta: true } } })] } } }, 'rozvadzac', 'r', 'b16', '6')
    expect(zap.dlazdice.rozvadzac?.vyskyty[0]?.sucasti).toEqual({ b16: { zapnuta: true, delitel: '6' } })
    for (const [id, vy, su, h] of [
      ['zasuvky', 'z', 'kabel', '0'],
      ['zasuvky', 'z', 'kabel', 'x'],
      ['rozvadzac', 'r', 'b16', '0'],
      ['rozvadzac', 'r', 'b16', '1000'],
      ['rozvadzac', 'r', 'b16', 'x'],
      ['rozvadzac', 'r', 'nzb', '3'],
      ['rozvadzac', 'r', 'skrina', '3'],
      ['zasuvky', 'z', 'nie', '3'],
    ] as const) {
      expect(nastavCisloSucasti(k(), s, id, vy, su, h)).toBe(s)
    }
    // generátor: deliteľ 5 pri 29 zásuvkách = 6 ističov
    const g = generujModul(vstup04(nastavCisloSucasti(k(), konfig04({ zasuvky: [vec04('z', { m1: 29 })], rozvadzac: [vypinac04('r')] }), 'rozvadzac', 'r', 'b16', '5')))
    expect(g.riadky.find((r) => r.predmet === 'B16')?.mnozstvo).toBe('6')
  })
})

describe('✕ zlúčeného riadku (UKS 7)', () => {
  it('vypne súčasť vo všetkých častiach jednou zmenou volieb; hlavný riadok odoberie výskyt; bez zloženia nič', () => {
    const s = konfig04({ zasuvky: [vec04('z', { m1: 2 })], vypinace: [vec04('v', { m1: 1 })], skrinka: [vypinac04('sk')], drazkovanie: [vypinac04('d')] })
    const g = generujModul(vstup04(s))
    const krabice = g.riadky.find((r) => r.katalogPolozkaId === idKatalogu04('krabičky univerzálne'))!
    const r = odoberRiadok(s, krabice.konfigKluc, krabice.zlozenie)
    expect(r).toMatchObject({ dlazdica: 'zasuvky', sucast: 'krabica', casti: [{ dlazdica: 'zasuvky', sucast: 'krabica' }, { dlazdica: 'vypinace', sucast: 'krabica' }] })
    expect([r.konfig.dlazdice.zasuvky?.vyskyty[0]?.sucasti, r.konfig.dlazdice.vypinace?.vyskyty[0]?.sucasti]).toEqual([{ krabica: { zapnuta: false } }, { krabica: { zapnuta: false } }])
    expect(generujModul(vstup04(r.konfig)).riadky.some((x) => x.katalogPolozkaId === krabice.katalogPolozkaId)).toBe(false)
    const skrinka = g.riadky.find((x) => x.dlazdica === 'skrinka')!
    expect(odoberRiadok(s, skrinka.konfigKluc, skrinka.zlozenie).konfig.dlazdice.skrinka?.zapnuta).toBe(false)
    expect(odoberRiadok(s, krabice.konfigKluc)).toEqual({ konfig: s, dlazdica: null, sucast: null })
    expect(odoberRiadok(s, krabice.konfigKluc, [{ kluc: 'nie:krabica', vyskyt: 'nie', dlazdica: 'zasuvky', krok: 'miestnosti', sucast: 'krabica', mnozstvo: '1' }])).toEqual({ konfig: s, dlazdica: null, sucast: null, casti: [] })
  })
})
