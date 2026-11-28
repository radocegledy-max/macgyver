/**
 * Hraničné prípady schopností jadra kola k17 (docs/KOLO-K17.md U1, U4, U7, U10, U11): výskyty bez rozmiestnenia či
 * plôch, zdroj na vypínač a nulové kusy, mapovanie „nenavrhovať“ pri plochách, štart do kariet veci a plôch, voľba
 * podľa plochy bez pásma, väzba, ktorá neplatí. Dopĺňajú `jadro-k17.test.ts` a testy akcií.
 */
import { describe, expect, it } from 'vitest'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, ParameterCeny, RychlyStart, Vyskyt, ZdrojPrac } from './typy'
import { generujModul } from './generuj'
import { parameterPodlaPlochy, skupinyPodlaPlochy, volbaPodlaPlochy } from './kusy'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from './miestnosti'
import { konfigZRychlehoStartu, nastavPodlaPlochy, navrhPrepojenia, plochyPreKartu, pridajZoStartu, vyskytySPrepojenia } from './volby'
import { dlazdiceNaDoplnenie } from './zakazka'
import { definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { definicia04, konfig04, vec04 } from '@/lib/testy/elektroinstalacia'
import { BEZ_01, definiciaK17, konfigK17, vecK17, vstupK17, vyskytK17 } from '@/lib/testy/jadro-k17'

const M = miestnostiVzoru()
const V = VYCHODZI_VYPOCET_MIESTNOSTI
const dl = (d: DefiniciaKonfiguratora, id: string) => d.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).find((x) => x.id === id) as Dlazdica
const k01 = (dlazdice: KonfigModulu['dlazdice']): Record<string, ZdrojPrac> => ({ 'stavba-praca': { zapnuty: true, definicia: definicia01(), konfig: prazdnyKonfig({ dlazdice }) } })
const plochy01 = () =>
  k01({
    dlazba: { zapnuta: true, vyskyty: [vyskytK17('pl1', { miestnosti: ['m5', 'm6'] })] },
    obklad: { zapnuta: true, vyskyty: [vyskytK17('ob1', { miestnosti: ['m5'] }), vyskytK17('ob2', { parametre: { format: 'moz' }, vlastne: '2.5' })] },
  })

describe('prepojenie – hraničné prípady', () => {
  it('vec ← vypínač tam = 1 kus; kusy tam predvolené; 0 kusov a výskyt veci bez rozmiestnenia nič', () => {
    const d01 = definicia01()
    const vesiak = dl(d01, 'vesiak')
    const src = (mnozstvo: Dlazdica['mnozstvo'], v: Vyskyt): Record<string, ZdrojPrac> => {
      const d = structuredClone(d01)
      dl(d, 'vesiak').mnozstvo = mnozstvo
      return { 'stavba-praca': { zapnuty: true, definicia: d, konfig: prazdnyKonfig({ dlazdice: { vesiak: { zapnuta: true, vyskyty: [v] } } }) } }
    }
    const tu = dl(definiciaK17(), 'vesiak')
    expect(vyskytySPrepojenia(tu, src({ druh: 'vypinac' }, vyskytK17('p1')), M)[0]?.rozmiestnenie).toEqual({ miestnosti: { m5: '1' }, inde: '0' })
    expect(vyskytySPrepojenia(tu, src(vesiak.mnozstvo, vyskytK17('p1')), M)[0]?.rozmiestnenie).toEqual({ miestnosti: { m5: '1' }, inde: '0' })
    expect(vyskytySPrepojenia(tu, src(vesiak.mnozstvo, vyskytK17('p1', { kusy: '0' })), M)).toEqual([])
    const ine04 = { elektroinstalacia: { zapnuty: true, definicia: definicia04(), konfig: konfig04({ svetla: [vec04('s1', { m1: 1 }), vyskytK17('s2')] }) } }
    expect(vyskytySPrepojenia(dl(definiciaK17(), 'svietidlo'), ine04, M).map((g) => g.kody)).toEqual([['m1']])
  })

  it('plochy: voľba s mapovaním na null sa nenavrhne; návrh vynechá plochy kariet (aj karta bez plôch), kódy plôch v poradí', () => {
    const d = definiciaK17()
    dl(d, 'obklad').prepojenie!.volby = { moz: null }
    expect(vyskytySPrepojenia(dl(d, 'obklad'), plochy01(), M)).toEqual([{ volba: 'o120', kody: ['m5'], plochy: ['ob1'] }])
    const k = konfigK17({ obklad: [vyskytK17('o1', { parametre: { vyrobok: 'o120' } }), vyskytK17('o2', { parametre: { vyrobok: 'moz' }, plochy: ['ob2'] })] })
    expect(navrhPrepojenia(definiciaK17(), k, dl(definiciaK17(), 'obklad'), plochy01(), M)).toEqual([{ volba: 'o120', kody: ['m5'], plochy: ['ob1'] }])
    expect(navrhPrepojenia(definiciaK17(), konfigK17(), dl(definiciaK17(), 'dlazba'), plochy01(), M)).toEqual([{ volba: 'd60', kody: ['m5', 'm6'], plochy: ['pl1'] }])
  })

  it('vec: „Inde“ z prepojenia sa nenavrhne, keď vec tu už má kus „Inde“; výskyt tu bez rozmiestnenia nič neobsadí', () => {
    const d01 = definicia01()
    const ine = { 'stavba-praca': { zapnuty: true, definicia: d01, konfig: prazdnyKonfig({ dlazdice: { vesiak: { zapnuta: true, vyskyty: [vyskytK17('p1', { kusy: '2' })] } } }) } }
    const bezKupelne = M.filter((x) => x.kod !== 'm5')
    const tu = dl(definiciaK17(), 'vesiak')
    expect(navrhPrepojenia(definiciaK17(), konfigK17({ vesiak: [vyskytK17('v1')] }), tu, ine, bezKupelne)).toEqual([{ volba: '', kody: [], rozmiestnenie: { miestnosti: {}, inde: '2' } }])
    expect(navrhPrepojenia(definiciaK17(), konfigK17({ vesiak: [vecK17('v1', {}, 1)] }), tu, ine, bezKupelne)).toEqual([])
  })

  it('štart „podľa prepojenia“ veci bez parametra tu (vešiak ← 01)', () => {
    const ine = { 'stavba-praca': { zapnuty: true, definicia: definicia01(), konfig: prazdnyKonfig({ dlazdice: { vesiak: { zapnuta: true, vyskyty: [vyskytK17('p1', { kusy: '2' })] } } }) } }
    const s: RychlyStart = { id: 's', nazov: 'S', ikona: 'i', vyskyty: [{ dlazdica: 'vesiak', miestnosti: null, parametre: {}, mnozstvo: null, podlaPrepojenia: true }] }
    expect(konfigZRychlehoStartu(definiciaK17(), s, konfigK17(), M, V, idVyskytov(), undefined, ine).dlazdice.vesiak?.vyskyty.map((v) => [v.parametre, v.rozmiestnenie])).toEqual([[{}, { miestnosti: { m5: '2' }, inde: '0' }]])
  })

  it('štart „podľa prepojenia“ karty veci bez pevných parametrov', () => {
    const d = definiciaK17()
    const start: RychlyStart = { id: 's', nazov: 'S', ikona: 'i', vyskyty: [{ dlazdica: 'svietidlo', miestnosti: null, parametre: {}, mnozstvo: null, podlaPrepojenia: true }] }
    const ine04 = { elektroinstalacia: { zapnuty: true, definicia: definicia04(), konfig: konfig04({ svetla: [vec04('s1', { m1: 2, m5: 1 })] }) } }
    const k = konfigZRychlehoStartu(d, start, konfigK17(), M, V, idVyskytov(), undefined, ine04)
    expect(k.dlazdice.svietidlo?.vyskyty.map((v) => [v.parametre.typ, v.rozmiestnenie])).toEqual([
      ['plafon', { miestnosti: { m1: '2' }, inde: '0' }],
      ['nastenne', { miestnosti: { m5: '1' }, inde: '0' }],
    ])
  })
})

describe('štart do kariet veci a plôch – zlučovanie', () => {
  const start = (vyskyty: RychlyStart['vyskyty']): RychlyStart => ({ id: 's', nazov: 'S', ikona: 'i', vyskyty })
  const plafon = (miestnosti: RychlyStart['vyskyty'][number]['miestnosti']) => ({ dlazdica: 'svietidlo', miestnosti, parametre: { typ: 'plafon' }, mnozstvo: null })

  it('tá istá voľba: iba „Inde“ pribudne, keď ho karta nemá; iná karta ostane; karta bez rozmiestnenia dostane kusy', () => {
    const d = definiciaK17()
    const k = konfigK17({ svietidlo: [vecK17('a', { m1: 1 }, 0, { parametre: { typ: 'plafon' } }), vecK17('b', { m5: 1 }, 0, { parametre: { typ: 'nastenne' } })] })
    const r = pridajZoStartu(d, start([plafon({ druh: 'soZnackou', znacky: ['obyvacka'] }), plafon(null)]), k, M, V, idVyskytov())
    expect(r.konfig.dlazdice.svietidlo?.vyskyty.map((v) => v.rozmiestnenie)).toEqual([
      { miestnosti: { m1: '1' }, inde: '1' },
      { miestnosti: { m5: '1' }, inde: '0' },
    ])
    // karta už má „Inde“ – ostane jej počet
    const inde = konfigK17({ svietidlo: [vecK17('a', { m1: 1 }, 2, { parametre: { typ: 'plafon' } })] })
    expect(pridajZoStartu(d, start([plafon(null)]), inde, M, V, idVyskytov()).konfig).toBe(inde)
    const bez = konfigK17({ svietidlo: [vyskytK17('a', { parametre: { typ: 'plafon' } })] })
    expect(pridajZoStartu(d, start([plafon({ druh: 'soZnackou', znacky: ['obyvacka'] })]), bez, M, V, idVyskytov()).konfig.dlazdice.svietidlo?.vyskyty[0]?.rozmiestnenie).toEqual({
      miestnosti: { m1: '1' },
      inde: '0',
    })
  })

  it('plochy: tá istá voľba dostane voľné plochy, iná karta ostane; karta bez plôch; bez voľby karty a bez skupiny nič', () => {
    const d = definiciaK17()
    const s = start([{ dlazdica: 'obklad', miestnosti: null, parametre: {}, mnozstvo: null, podlaPrepojenia: true }])
    const k = konfigK17({ obklad: [vyskytK17('o1', { parametre: { vyrobok: 'o120' } }), vyskytK17('o2', { parametre: { vyrobok: 'moz' }, plochy: ['ob2'] })] })
    expect(pridajZoStartu(d, s, k, M, V, idVyskytov(), plochy01(), plochy01()).konfig.dlazdice.obklad?.vyskyty.map((v) => v.plochy)).toEqual([['ob1'], ['ob2']])
    const bezVolby = definiciaK17()
    const par = dl(bezVolby, 'dlazba').parametre[0] as ParameterCeny
    par.predvolena = null
    par.bezPredvolenej = true
    const r = konfigZRychlehoStartu(bezVolby, start([{ dlazdica: 'dlazba', miestnosti: null, parametre: {}, mnozstvo: null }]), konfigK17(), M, V, idVyskytov(), undefined, plochy01())
    expect(r.dlazdice.dlazba?.vyskyty[0]?.plochy).toBeUndefined()
    expect(plochyPreKartu(dl(d, 'obklad'), 'nic', plochy01(), M, V)).toEqual([])
  })
})

describe('voľba podľa plochy – hraničné prípady', () => {
  const klima = () => dl(definiciaK17(), 'klima')

  it('dlaždica bez veci nemá parameter podľa plochy; pásmo bez „nad“ dá pri väčšej ploche null; zadaný výkon = jedna skupina', () => {
    const d = definiciaK17()
    const dlazba = dl(d, 'dlazba')
    ;(dlazba.parametre[0] as ParameterCeny).podlaPlochy = { velicina: 'podlaha', pasma: [{ do: null, volba: 'd60' }] }
    expect(parameterPodlaPlochy(dlazba)).toBeNull()
    expect(volbaPodlaPlochy({ velicina: 'podlaha', pasma: [{ do: '10', volba: 'a' }] }, M[0], V)).toBeNull()
    expect(skupinyPodlaPlochy(klima(), [['m1', 1]], M, V, { vykon: 'k50' })).toEqual([{ volby: {}, miesta: [['m1', 1]] }])
  })

  it('miestnosť bez rozmeru, „Inde“ a ďalší výskyt s parametrom v `novyVyskyt` voľbu nezmenia', () => {
    const v = vecK17('k1', {})
    const bez = M.map((x) => ({ ...x, dlzka: null }))
    nastavPodlaPlochy(klima(), v, 'm1', bez, V)
    nastavPodlaPlochy(klima(), v, null, M, V)
    nastavPodlaPlochy({ ...klima(), novyVyskyt: { vykon: 'k35' } }, v, 'm1', M, V, false)
    expect(v.parametre).toEqual({})
    nastavPodlaPlochy(klima(), v, 'm1', M, V, false)
    expect(v.parametre).toEqual({ vykon: 'k25' })
  })

  it('štart so zadaným výkonom sa nerozpadne; dlhšia strana z prvej miestnosti s kusom (Spálňa)', () => {
    const d = definiciaK17()
    const s: RychlyStart = {
      id: 's',
      nazov: 'S',
      ikona: 'i',
      vyskyty: [{ dlazdica: 'klima', miestnosti: { druh: 'soZnackou', znacky: ['izba'], okrem: ['obyvacka', 'kuchyna', 'mokra'] }, parametre: { vykon: 'k50', trasa: { z: 'dlhsiaStranaMiestnosti' } }, mnozstvo: null }],
    }
    const k = konfigZRychlehoStartu(d, s, konfigK17(), M, V, idVyskytov())
    expect(k.dlazdice.klima?.vyskyty.map((v) => [v.parametre.vykon, v.parametre.trasa, v.rozmiestnenie?.miestnosti])).toEqual([['k50', '4', { m3: '1', m4: '1' }]])
  })
})

describe('plochy v generátore, väzba a štart „Podľa zákazky“ – hraničné prípady', () => {
  it('karta bez plôch = 0 m²; plochy bez rezervy iba celé balenia', () => {
    const g = generujModul(vstupK17(konfigK17({ dlazba: [vyskytK17('d1', { parametre: { vyrobok: 'd60' } })] }), plochy01()))
    expect([g.vyskyty.d1?.mnozstvo, g.riadky.length]).toEqual(['0', 0])
    const d = definiciaK17()
    dl(d, 'dlazba').parametre.splice(1, 1)
    const b = generujModul(vstupK17(konfigK17({ dlazba: [vyskytK17('d1', { parametre: { vyrobok: 'd60' }, plochy: ['pl1'] })] }), plochy01(), d))
    // 5,67 → 6 balení po 1,08 = 6,48 (bez rezervy)
    expect([b.vyskyty.d1?.mnozstvo, b.vyskyty.d1?.rezerva]).toEqual(['6.48', undefined])
  })

  it('väzba, ktorá neplatí, sa nedoplní; štart „Podľa zákazky“ s výskytom dlaždice bez väzby a dve dlaždice s tým istým obsahom', () => {
    const d = definiciaK17()
    expect(dlazdiceNaDoplnenie(d, konfigK17(), {}).map((x) => x.id)).toEqual(['koordinacia'])
    const k = d.kroky[3]!
    k.dlazdice.push({ ...k.dlazdice[0]!, id: 'dohlad2', nazov: 'Dohľad 2' })
    const start: RychlyStart = { ...d.rychleStarty[1]!, vyskyty: [{ dlazdica: 'jolly', miestnosti: null, parametre: {}, mnozstvo: null }] }
    k.dlazdice.push({ ...k.dlazdice[1]!, id: 'jolly', nazov: 'Jolly', kZakazke: undefined })
    delete k.dlazdice.at(-1)!.kZakazke
    const r = pridajZoStartu(d, start, konfigK17(), M, V, idVyskytov(), BEZ_01, undefined, { okna: { nazov: 'Okná', polozky: [{ predmet: 'Okno', sekcia: '' }] } })
    expect(r.pridane.map((x) => x.dlazdica)).toEqual(['jolly', 'dohlad', 'koordinacia', 'dohlad2'])
    expect(r.zdroje).toEqual([{ modul: 'okna', co: 'okná' }])
  })
})
