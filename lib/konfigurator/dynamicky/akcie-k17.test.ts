/**
 * Akcie kola k17 (docs/KOLO-K17.md U1, U4, U5, U7, U10, U11) nad malou testovacou definíciou `lib/testy/jadro-k17.ts`.
 */
import { describe, expect, it } from 'vitest'
import { BEZ_VOLBY, navrhPodlaPlochy, navrhPrepojenia, pridajZoStartu, volbaPodlaPlochy, VYCHODZI_VYPOCET_MIESTNOSTI, vyskytySPrepojenia } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, ObsahZakazky, RychlyStart, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import { konfig04, vec04, definicia04 } from '@/lib/testy/elektroinstalacia'
import { definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { definicia03, konfig03, vec } from '@/lib/testy/zdravotechnika'
import { definiciaK17, konfigK17, vecK17 } from '@/lib/testy/jadro-k17'
import type { KontextAkcie } from './akcie'
import {
  doplnPodlaZakazky,
  nastavKusyVMiestnosti,
  odoberRiadok,
  odoberVyskyt,
  pridajKartu,
  pridajKus,
  pridajKusy,
  pridajPodlaPrepojenia,
  pridajPodlaPrepojeniaKroku,
  pridajVyskyt,
  rozmiestniPodlaNavrhu,
  rychlyStart,
  uberKus,
  vyplnZvycajne,
  zapniDlazdicu,
  zmenPodlaPlochy,
} from './akcie'

const dl = (d: DefiniciaKonfiguratora, id: string) => d.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === id) as Dlazdica

describe('U5 – hlavná súčasť pri veci', () => {
  it('✕ riadku hlavnej súčasti veci odoberie vec (posledný výskyt dlaždicu vypne); ✕ inej súčasti ju iba vypne', () => {
    const d = definiciaK17()
    const k = konfigK17({ umyvadlo: [vecK17('u1', { m5: 1 }), vecK17('u2', { m6: 1 })] })
    const jeden = odoberRiadok(k, 'u1:umyvadlo', undefined, d)
    expect(jeden.konfig.dlazdice.umyvadlo?.vyskyty.map((v) => v.id)).toEqual(['u2'])
    expect(jeden).toMatchObject({ dlazdica: 'umyvadlo', sucast: 'umyvadlo' })
    const posledny = odoberRiadok(jeden.konfig, 'u2:umyvadlo', undefined, d)
    expect(posledny.konfig.dlazdice.umyvadlo).toMatchObject({ zapnuta: false, vyskyty: [{ id: 'u2' }] })
    const bateria = odoberRiadok(k, 'u1:bateria', undefined, d)
    expect(bateria.konfig.dlazdice.umyvadlo?.vyskyty[0]?.sucasti).toEqual({ bateria: { zapnuta: false } })
    expect(bateria.konfig.dlazdice.umyvadlo?.vyskyty).toHaveLength(2)
  })
})

const kontext = (zmena: Partial<KontextAkcie> = {}): KontextAkcie => ({ definicia: definiciaK17(), miestnosti: miestnostiVzoru(), vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, noveId: idVyskytov('n'), ...zmena })

describe('U10 – karty veci', () => {
  it('karta bez miesta prvého kusu je pridaná bez kusu; „−“ na 0 a počet 0 ju nechajú, ✕ ju odoberie', () => {
    const k = kontext()
    const r = pridajKartu(k, konfigK17(), 'svietidlo', 'plafon')
    expect(r).toMatchObject({ vyskyt: 'n01', novy: true })
    expect(r.konfig.dlazdice.svietidlo?.vyskyty[0]).toMatchObject({ parametre: { typ: 'plafon' }, rozmiestnenie: { miestnosti: {}, inde: '0' } })
    const s = pridajKus(k, r.konfig, 'svietidlo', 'n01', 'm1')
    const bez = uberKus(k, s, 'svietidlo', 'n01', 'm1')
    expect(bez.odobrate).toBeNull()
    expect(bez.konfig.dlazdice.svietidlo).toMatchObject({ zapnuta: true, vyskyty: [{ id: 'n01', rozmiestnenie: { miestnosti: {}, inde: '0' } }] })
    const nula = nastavKusyVMiestnosti(k, s, 'svietidlo', 'n01', 'm1', 0)
    expect(nula).toMatchObject({ vyskyt: 'n01', odobrate: null })
    expect(nula.konfig.dlazdice.svietidlo?.vyskyty).toHaveLength(1)
    expect(odoberVyskyt(nula.konfig, 'svietidlo', 'n01').dlazdice.svietidlo?.zapnuta).toBe(false)
  })

  it('karta veci s miestom prvého kusu dá prvý kus ako vec (03); vec bez kariet pri poslednom „−“ vypne dlaždicu ako doteraz', () => {
    const d = definiciaK17()
    ;(dl(d, 'svietidlo').mnozstvo as { predvolene: unknown[] }).predvolene = [{ znacka: 'kupelna' }]
    const k = kontext({ definicia: d })
    expect(pridajKartu(k, konfigK17(), 'svietidlo', 'nastenne').konfig.dlazdice.svietidlo?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m5: '1' }, inde: '0' })
    const vec = uberKus(k, konfigK17({ umyvadlo: [vecK17('u1', { m5: 1 })] }), 'umyvadlo', 'u1', 'm5')
    expect(vec.odobrate).toBe('dlazdica')
  })

  it('štart do kariet veci: tá istá voľba sa zlúči (iba miestnosti bez kusu), nová voľba = nový výskyt, výskyt bez kusu nič', () => {
    const k = kontext()
    const start: RychlyStart = {
      id: 's',
      nazov: 'S',
      ikona: 'i',
      vyskyty: [
        { dlazdica: 'svietidlo', miestnosti: { druh: 'soZnackou', znacky: ['izba'], okrem: ['mokra'] }, parametre: { typ: 'plafon' }, mnozstvo: null },
        { dlazdica: 'svietidlo', miestnosti: { druh: 'soZnackou', znacky: ['mokra'] }, parametre: { typ: 'plafon' }, mnozstvo: { druh: 'pevne', hodnota: '2' } },
        { dlazdica: 'svietidlo', miestnosti: { druh: 'prvaSoZnackou', znacka: 'nikde' }, parametre: { typ: 'zavesne' }, mnozstvo: null },
      ],
    }
    const prvy = pridajZoStartu(k.definicia, start, konfigK17(), k.miestnosti, k.vypocet, k.noveId)
    expect(prvy.konfig.dlazdice.svietidlo?.vyskyty.map((v) => [v.parametre.typ, v.rozmiestnenie])).toEqual([
      ['plafon', { miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1', m5: '2', m6: '2' }, inde: '0' }],
    ])
    // druhý štart do pridanej karty: plafón iba do Chodby (ostatné už majú kus), nástenné nový výskyt
    const druhy: RychlyStart = {
      ...start,
      vyskyty: [
        { dlazdica: 'svietidlo', miestnosti: { druh: 'vsetky' }, parametre: { typ: 'plafon' }, mnozstvo: { druh: 'pevne', hodnota: '3' } },
        { dlazdica: 'svietidlo', miestnosti: { druh: 'soZnackou', znacky: ['kupelna'] }, parametre: { typ: 'nastenne' }, mnozstvo: null },
      ],
    }
    const po = pridajZoStartu(k.definicia, druhy, prvy.konfig, k.miestnosti, k.vypocet, k.noveId)
    expect(po.konfig.dlazdice.svietidlo?.vyskyty.map((v) => [v.parametre.typ, v.rozmiestnenie])).toEqual([
      ['plafon', { miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1', m5: '2', m6: '2', m7: '3' }, inde: '0' }],
      ['nastenne', { miestnosti: { m5: '1' }, inde: '0' }],
    ])
    expect(pridajZoStartu(k.definicia, druhy, po.konfig, k.miestnosti, k.vypocet, k.noveId).konfig).toBe(po.konfig)
  })
})

describe('U4 – prepojenie pre veci', () => {
  const m = miestnostiVzoru()
  /** 04: stropné v Obývačke 2, Kuchyni 3, Kúpeľni 1, WC 1 a „Inde“ 1 (+ zaniknutá m9); závesné v Kuchyni; iba vývod na Chodbe. */
  const ine04 = (zapnuty = true): Record<string, ZdrojPrac> => ({
    elektroinstalacia: {
      zapnuty,
      definicia: definicia04(),
      konfig: konfig04({ svetla: [vec04('s1', { m1: 2, m2: 3, m5: 1, m6: 1, m9: 4 }, 1), vec04('s2', { m2: 1 }, 0, { parametre: { svietidlo: 'zaves' } }), vec04('s3', { m7: 2 }, 0, { parametre: { svietidlo: 'bez' } })] }),
    },
  })
  const ine03: Record<string, ZdrojPrac> = {
    zdravotechnika: {
      zapnuty: true,
      definicia: definicia03(),
      konfig: konfig03({ umyvadlo: [vec('z1', { m5: 1, m6: 1 }), vec('z2', { m5: 1 }, 0, { parametre: { bat: 'podom' } }), vec('z3', { m2: 1 }, 0, { parametre: { bat: 'bez' } })] }),
    },
  }
  const ine01 = (kusy = '2'): Record<string, ZdrojPrac> => ({
    'stavba-praca': { zapnuty: true, definicia: definicia01(), konfig: prazdnyKonfig({ dlazdice: { vesiak: { zapnuta: true, vyskyty: [{ id: 'p1', parametre: {}, miestnosti: [], vlastne: null, kusy, rozmer: null, sucasti: {} }] } } }) },
  })
  const d = definiciaK17()

  it('vec ↔ vec: kusy po miestnostiach, voľba z mapovania (null = nič), inak podľa značky, inak „inak“; „Inde“ a zaniknuté nie', () => {
    expect(vyskytySPrepojenia(dl(d, 'svietidlo'), ine04(), m)).toEqual([
      { volba: 'plafon', kody: ['m1', 'm2'], rozmiestnenie: { miestnosti: { m1: '2', m2: '3' }, inde: '0' } },
      { volba: 'nastenne', kody: ['m5', 'm6'], rozmiestnenie: { miestnosti: { m5: '1', m6: '1' }, inde: '0' } },
      { volba: 'zavesne', kody: ['m2'], rozmiestnenie: { miestnosti: { m2: '1' }, inde: '0' } },
    ])
    expect(vyskytySPrepojenia(dl(d, 'svietidlo'), ine04(false), m)).toEqual([])
    expect(vyskytySPrepojenia(dl(d, 'umyvadlo'), ine03, m)).toEqual([
      { volba: 'stoj', kody: ['m5', 'm6'], rozmiestnenie: { miestnosti: { m5: '1', m6: '1' }, inde: '0' } },
      { volba: 'podom', kody: ['m5'], rozmiestnenie: { miestnosti: { m5: '1' }, inde: '0' } },
    ])
  })

  it('vec ← kusy tam (bez parametra): počet na predvolené miesto tu, bez takej miestnosti „Inde“', () => {
    expect(vyskytySPrepojenia(dl(d, 'vesiak'), ine01(), m)).toEqual([{ volba: BEZ_VOLBY, kody: ['m5'], rozmiestnenie: { miestnosti: { m5: '2' }, inde: '0' } }])
    expect(vyskytySPrepojenia(dl(d, 'vesiak'), ine01(), m.filter((x) => x.kod !== 'm5'))).toEqual([{ volba: BEZ_VOLBY, kody: [], rozmiestnenie: { miestnosti: {}, inde: '2' } }])
  })

  it('návrh vynechá miestnosti, kde vec tu už má kus (iba pridáva); pás pridá karty veci s kusmi jednou zmenou', () => {
    const k = kontext({ ine: ine04() })
    const uz = konfigK17({ svietidlo: [vecK17('t1', { m5: 1 }, 0, { parametre: { typ: 'plafon' } })] })
    expect(navrhPrepojenia(d, uz, dl(d, 'svietidlo'), ine04(), m).map((g) => [g.volba, g.rozmiestnenie])).toEqual([
      ['plafon', { miestnosti: { m1: '2', m2: '3' }, inde: '0' }],
      ['nastenne', { miestnosti: { m6: '1' }, inde: '0' }],
      ['zavesne', { miestnosti: { m2: '1' }, inde: '0' }],
    ])
    const r = pridajPodlaPrepojenia(k, uz, 'svietidlo')
    expect(r.konfig.dlazdice.svietidlo?.vyskyty.map((v) => [v.parametre.typ, v.rozmiestnenie])).toEqual([
      ['plafon', { miestnosti: { m1: '2', m2: '3', m5: '1' }, inde: '0' }],
      ['nastenne', { miestnosti: { m6: '1' }, inde: '0' }],
      ['zavesne', { miestnosti: { m2: '1' }, inde: '0' }],
    ])
    expect(r.pridane.map((p) => p.volba)).toEqual(['plafon', 'nastenne', 'zavesne'])
    expect(pridajPodlaPrepojenia(k, r.konfig, 'svietidlo')).toEqual({ konfig: r.konfig, pridane: [] })
  })

  it('vec bez kariet: dve voľby = dva výskyty s pevnými parametrami; zhodný výskyt dostane kusy; bez opakovania s inou voľbou nič', () => {
    const k = kontext({ ine: ine03 })
    const r = pridajPodlaPrepojenia(k, konfigK17(), 'umyvadlo')
    expect(r.konfig.dlazdice.umyvadlo?.vyskyty.map((v) => [v.parametre.typ, v.parametre.bat, v.rozmiestnenie])).toEqual([
      ['zavesne', 'stoj', { miestnosti: { m5: '1', m6: '1' }, inde: '0' }],
      ['zavesne', 'podom', { miestnosti: { m5: '1' }, inde: '0' }],
    ])
    const zhodny = pridajPodlaPrepojenia(k, konfigK17({ umyvadlo: [vecK17('u1', { m2: 1 }, 0, { parametre: { typ: 'zavesne', bat: 'stoj' } })] }), 'umyvadlo')
    expect(zhodny.konfig.dlazdice.umyvadlo?.vyskyty.map((v) => v.rozmiestnenie)).toEqual([{ miestnosti: { m2: '1', m5: '1', m6: '1' }, inde: '0' }, { miestnosti: { m5: '1' }, inde: '0' }])
    const bez = definiciaK17()
    dl(bez, 'umyvadlo').opakovanie = null
    const jeden = pridajPodlaPrepojenia(kontext({ definicia: bez, ine: ine03 }), konfigK17({ umyvadlo: [vecK17('u1', { m2: 1 }, 0, { parametre: { typ: 'doska' } })] }), 'umyvadlo')
    expect(jeden.pridane).toEqual([])
  })

  it('štart „podľa prepojenia“ pri veci: výskyt za voľbu s kusmi skupiny a pevnými parametrami; pás za krok jednou zmenou', () => {
    const start: RychlyStart = { id: 's', nazov: 'S', ikona: 'i', vyskyty: [{ dlazdica: 'umyvadlo', miestnosti: null, parametre: {}, mnozstvo: null, podlaPrepojenia: true }] }
    const s = pridajZoStartu(d, start, konfigK17(), m, VYCHODZI_VYPOCET_MIESTNOSTI, idVyskytov(), undefined, ine03)
    expect(s.konfig.dlazdice.umyvadlo?.vyskyty.map((v) => [v.parametre, v.rozmiestnenie])).toEqual([
      [{ typ: 'zavesne', bat: 'stoj', dekor: '' }, { miestnosti: { m5: '1', m6: '1' }, inde: '0' }],
      [{ typ: 'zavesne', bat: 'podom', dekor: '' }, { miestnosti: { m5: '1' }, inde: '0' }],
    ])
    const k = kontext({ ine: { ...ine03, ...ine04(), ...ine01('1') } })
    const krok = pridajPodlaPrepojeniaKroku(k, konfigK17(), 'veci')
    expect(krok.pridane.map((p) => [p.dlazdica, p.pridane.length])).toEqual([
      ['umyvadlo', 2],
      ['vesiak', 1],
      ['svietidlo', 3],
    ])
    expect(krok.konfig.dlazdice.vesiak?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m5: '1' }, inde: '0' })
    expect(pridajPodlaPrepojeniaKroku(k, krok.konfig, 'veci')).toEqual({ konfig: krok.konfig, pridane: [] })
    expect(pridajPodlaPrepojeniaKroku(k, konfigK17(), 'nic').pridane).toEqual([])
  })
})

describe('U7 – voľba podľa plochy miestnosti', () => {
  /** Obývačka 42 m² (5,0 kW), Spálňa 30 m² (3,5 kW), Detská izba 10,8 m² (2,5 kW), Kuchyňa bez rozmeru. */
  const m = miestnostiVzoru().map((x) => (x.kod === 'm1' ? { ...x, dlzka: '6', sirka: '7' } : x.kod === 'm3' ? { ...x, dlzka: '5', sirka: '6' } : x.kod === 'm2' ? { ...x, dlzka: null } : x))
  const k = (zmena: Partial<KontextAkcie> = {}) => kontext({ miestnosti: m, ...zmena })
  const pravidlo = (dl(definiciaK17(), 'klima').parametre[0] as Extract<Dlazdica['parametre'][number], { typ: 'cena' }>).podlaPlochy!
  const vykony = (konfig: KonfigModulu) => konfig.dlazdice.klima?.vyskyty.map((v) => [v.parametre.vykon, v.rozmiestnenie?.miestnosti])

  it('pásmo podľa plochy podlahy (≤ hranica vrátane); bez rozmeru a „Inde“ null', () => {
    const miestnost = (dlzka: string, sirka: string) => ({ ...m[0]!, dlzka, sirka })
    expect(volbaPodlaPlochy(pravidlo, miestnost('5', '5'), VYCHODZI_VYPOCET_MIESTNOSTI)).toBe('k25')
    expect(volbaPodlaPlochy(pravidlo, miestnost('5.01', '5'), VYCHODZI_VYPOCET_MIESTNOSTI)).toBe('k35')
    expect(volbaPodlaPlochy(pravidlo, miestnost('5', '7'), VYCHODZI_VYPOCET_MIESTNOSTI)).toBe('k35')
    expect(volbaPodlaPlochy(pravidlo, miestnost('6', '7'), VYCHODZI_VYPOCET_MIESTNOSTI)).toBe('k50')
    expect(volbaPodlaPlochy(pravidlo, m[1], VYCHODZI_VYPOCET_MIESTNOSTI)).toBeNull()
    expect(volbaPodlaPlochy(pravidlo, undefined, VYCHODZI_VYPOCET_MIESTNOSTI)).toBeNull()
  })

  it('ťuk na dlaždicu a „+ ďalšiu“: voľba podľa miestnosti prvého kusu', () => {
    const z = zapniDlazdicu(k(), konfigK17(), 'klima')
    expect(vykony(z.konfig)).toEqual([['k50', { m1: '1' }]])
    expect(vykony(pridajVyskyt(k(), z.konfig, 'klima').konfig)).toEqual([
      ['k50', { m1: '1' }],
      ['k35', { m3: '1' }],
    ])
  })

  it('pridajKusy: tri miestnosti z troch pásiem = tri výskyty (ďalšie v `dalsie`); zadaný výkon = bez rozdelenia; jedna zmena', () => {
    const r = pridajKusy(k(), konfigK17(), 'klima', { miestnosti: ['m4', 'm1', 'm3'] })
    expect(r.ok && vykony(r.konfig)).toEqual([
      ['k50', { m1: '1' }],
      ['k35', { m3: '1' }],
      ['k25', { m4: '1' }],
    ])
    expect(r.ok && [r.vyskyt, r.dalsie?.map((x) => [x.vyskyt, x.novyVyskyt, x.pridane])]).toEqual(['n01', [['n02', true, [{ kod: 'm3', kusy: '1' }]], ['n03', true, [{ kod: 'm4', kusy: '1' }]]]])
    const zadany = pridajKusy(k(), konfigK17(), 'klima', { miestnosti: ['m1', 'm3'], volby: { vykon: 'k35' } })
    expect(zadany.ok && vykony(zadany.konfig)).toEqual([['k35', { m1: '1', m3: '1' }]])
    expect(zadany.ok && zadany.dalsie).toBeUndefined()
    // zhodný výskyt s doplnenou voľbou dostane kusy, miestnosť bez rozmeru ide s prvou skupinou
    const druhy = pridajKusy(k(), (r as { konfig: KonfigModulu }).konfig, 'klima', { miestnosti: ['m3', 'm2'] })
    expect(druhy.ok && vykony(druhy.konfig)).toEqual([
      ['k50', { m1: '1' }],
      ['k35', { m2: '1', m3: '2' }],
      ['k25', { m4: '1' }],
    ])
    expect(pridajKusy(k(), konfigK17(), 'klima', { miestnosti: 'navrh' }).ok).toBe(true)
  })

  it('štart „Do každej izby“ sa rozpadne na výskyty podľa pásiem; návrh do výskytu dá iné pásma do ich výskytov', () => {
    const d = definiciaK17({ rychleStarty: [{ id: 's', nazov: 'S', ikona: 'i', vyskyty: [{ dlazdica: 'klima', miestnosti: null, parametre: {}, mnozstvo: { druh: 'navrh' } }] }] })
    const s = pridajZoStartu(d, d.rychleStarty[0]!, konfigK17(), m, VYCHODZI_VYPOCET_MIESTNOSTI, idVyskytov())
    expect(vykony(s.konfig)).toEqual([
      ['k50', { m1: '1' }],
      ['k35', { m3: '1' }],
      ['k25', { m4: '1' }],
    ])
    const jeden = konfigK17({ klima: [vecK17('k1', { m1: 1 }, 0, { parametre: { vykon: 'k50' }, sucasti: { rura: { zapnuta: false } } })] })
    const navrh = rozmiestniPodlaNavrhu(k(), jeden, 'klima', 'k1')
    expect(vykony(navrh)).toEqual([
      ['k50', { m1: '1' }],
      ['k35', { m3: '1' }],
      ['k25', { m4: '1' }],
    ])
    expect(navrh.dlazdice.klima?.vyskyty[1]?.sucasti).toEqual({ rura: { zapnuta: false } })
    // bez konštánt výpočtu v kontexte (starší volajúci) všetko do výskytu
    expect(vykony(rozmiestniPodlaNavrhu({ definicia: definiciaK17(), miestnosti: m }, jeden, 'klima', 'k1'))).toEqual([['k50', { m1: '1', m3: '1', m4: '1' }]])
  })

  it('nový výskyt z počtu a zvyčajných počtov dostane voľbu miestnosti', () => {
    expect(vykony(nastavKusyVMiestnosti(k(), konfigK17(), 'klima', null, 'm3', 2).konfig)).toEqual([['k35', { m3: '2' }]])
    const d = definiciaK17()
    dl(d, 'klima').zvycajne = { pravidla: [{ znacka: 'obyvacka', pocet: '1' }], inak: '0' }
    expect(vykony(vyplnZvycajne(k({ definicia: d }), konfigK17(), 'veci').konfig)).toEqual([['k50', { m1: '1' }]])
  })

  it('veta „Zmeniť na …“ iba keď všetky miestnosti s kusom patria do jedného iného pásma', () => {
    const dk = dl(definiciaK17(), 'klima')
    const v = vecK17('k1', { m1: 1 }, 0, { parametre: { vykon: 'k35' } })
    expect(navrhPodlaPlochy(dk, v, m, VYCHODZI_VYPOCET_MIESTNOSTI)).toEqual({ parameter: 'vykon', aktualna: 'k35', volba: 'k50', miestnosti: [{ kod: 'm1', nazov: 'Obývačka', plocha: '42' }] })
    expect(navrhPodlaPlochy(dk, vecK17('k1', { m1: 1, m3: 1 }), m, VYCHODZI_VYPOCET_MIESTNOSTI)).toBeNull()
    expect(navrhPodlaPlochy(dk, vecK17('k1', { m3: 1 }), m, VYCHODZI_VYPOCET_MIESTNOSTI)).toBeNull()
    expect(navrhPodlaPlochy(dk, vecK17('k1', {}, 2), m, VYCHODZI_VYPOCET_MIESTNOSTI)).toBeNull()
    expect(navrhPodlaPlochy(dk, vecK17('k1', { m2: 1 }), m, VYCHODZI_VYPOCET_MIESTNOSTI)).toBeNull()
    expect(navrhPodlaPlochy(dl(definiciaK17(), 'umyvadlo'), v, m, VYCHODZI_VYPOCET_MIESTNOSTI)).toBeNull()
    const konfig = konfigK17({ klima: [v] })
    expect(zmenPodlaPlochy(k(), konfig, 'klima', 'k1').dlazdice.klima?.vyskyty[0]?.parametre.vykon).toBe('k50')
    expect(zmenPodlaPlochy(k(), konfig, 'klima', 'nic')).toBe(konfig)
  })
})

describe('U11 – väzba na obsah zákazky v akciách', () => {
  const obsah: ObsahZakazky = { okna: { nazov: 'Okná', polozky: [{ predmet: 'Okno', sekcia: 'Okná' }] } }

  it('rýchly štart „Podľa zákazky“ s obsahom v kontexte; bez obsahu nič', () => {
    expect(Object.keys(rychlyStart(kontext({ obsah }), konfigK17(), 'zakazka').dlazdice)).toEqual(['dohlad', 'koordinacia'])
    expect(rychlyStart(kontext(), konfigK17(), 'zakazka').dlazdice).toEqual({})
  })

  it('doplnenie pridá iba chýbajúce dlaždice s platnou väzbou jednou zmenou; bez obsahu alebo bez čoho doplniť nič', () => {
    const uz = konfigK17({ koordinacia: [vecK17('r1', {})] })
    const r = doplnPodlaZakazky(kontext({ obsah }), uz)
    expect(r.pridane).toEqual(['dohlad'])
    expect(r.konfig.dlazdice.koordinacia).toBe(uz.dlazdice.koordinacia)
    expect(doplnPodlaZakazky(kontext({ obsah }), r.konfig)).toEqual({ konfig: r.konfig, pridane: [] })
    expect(doplnPodlaZakazky(kontext(), uz)).toEqual({ konfig: uz, pridane: [] })
  })
})
