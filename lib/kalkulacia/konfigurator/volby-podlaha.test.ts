/**
 * Voľby konfigurátora 05 Podlaha (docs/KONFIGURATOR-PODLAHA.md §3.1, §4.2, §3.6 body 6 – 7): výber izieb `okrem`,
 * výskyty z prepojenia na 01 (vypnutý modul, vypnutá dlaždica, laminát + vinyl = dve skupiny, vlastný typ = `inak`),
 * návrh pásu bez miestností s podlahou, voľba karty a rýchle štarty – stíšené („nemá kam“), dve podlahy z 01 a karty,
 * ktoré sa do pridanej podlahy zlúčia (iba pridávajú).
 */
import { describe, expect, it } from 'vitest'
import { definicia01, idVyskytov, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia05, doplnok05, ine01, konfig05, miestnosti05, podlaha05, prazdnyKonfig05 } from '@/lib/testy/podlaha'
import type { Miestnost } from '../typy'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import type { Dlazdica, KonfigModulu, RychlyStart, Vyskyt, ZdrojPrac } from './typy'
import { konfigZRychlehoStartu, navrhPrepojenia, parameterKariet, pridajZoStartu, volbaKarty, vyberMiestnosti, vyskytySPrepojenia } from './volby'

const def = definicia05()
const M = miestnosti05()
const podlaha = (d = def) => d.kroky[0]!.dlazdice[0]!
const pl = (id: string, typ: string, miestnosti: string[], x: Partial<Vyskyt> = {}): Vyskyt => ({ id, parametre: { typ }, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x })
const start = (s: RychlyStart | string, k: KonfigModulu = prazdnyKonfig05(), m: Miestnost[] = M, ine: Record<string, ZdrojPrac> | undefined = ine01(), d = def) =>
  pridajZoStartu(d, typeof s === 'string' ? d.rychleStarty.find((x) => x.id === s)! : s, k, m, V, idVyskytov('s'), undefined, ine)
const vyskyty = (konfig: KonfigModulu) => konfig.dlazdice.podlaha?.vyskyty.map((v) => [v.parametre.vyrobok, v.miestnosti]) ?? []
const vlastnyStart = (vyskyty: RychlyStart['vyskyty'], bezMiesta?: string): RychlyStart => ({ id: 'x', nazov: 'X', ikona: 'x', vyskyty, ...(bezMiesta ? { bezMiesta } : {}) })

describe('výber miestností `soZnackou.okrem`', () => {
  it('izby = izba okrem mokra a kuchyna (Obývačka, Spálňa, Detská izba); staršia zákazka – WC bez `wc` vylúči `mokra`', () => {
    expect(vyberMiestnosti({ druh: 'soZnackou', znacky: ['izba'], okrem: ['mokra', 'kuchyna'] }, M)).toEqual(['m1', 'm3', 'm4'])
    const starsie = M.map((m) => ({ ...m, znacky: m.znacky.filter((z) => z !== 'wc') }))
    expect(vyberMiestnosti({ druh: 'soZnackou', znacky: ['izba'], okrem: ['mokra'] }, starsie)).toEqual(['m1', 'm2', 'm3', 'm4'])
    expect(vyberMiestnosti({ druh: 'soZnackou', znacky: ['izba'] }, M)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5', 'm6'])
  })
})

describe('vyskytySPrepojenia a navrhPrepojenia', () => {
  it('laminát + vinyl z 01 = dve skupiny v poradí volieb tu; výskyt s vlastným množstvom, zaniknutá miestnosť a vlastný typ 01 (`inak: null`) sa nenavrhnú', () => {
    const ine = ine01([pl('a', 'vin', ['m7', 'm2']), pl('b', 'lam', ['m3', 'm1']), pl('c', 'lam', ['m4', 'm99']), pl('d', 'lam', [], { vlastne: '20' }), pl('e', 'x-kor', ['m5']), pl('f', 'lam', ['m99'])])
    expect(vyskytySPrepojenia(podlaha(), ine, M)).toEqual([
      { volba: 'laminat', kody: ['m1', 'm3', 'm4'] },
      { volba: 'vinyl', kody: ['m2', 'm7'] },
    ])
    // vlastný typ s `inak` → tá voľba; voľba, ktorú parameter tu nemá, ide na koniec
    const inak = { ...podlaha(), prepojenie: { ...podlaha().prepojenie!, inak: 'drevena', volby: { lam: 'iny', vin: 'vinyl' } } }
    expect(vyskytySPrepojenia(inak, ine, M)).toEqual([
      { volba: 'vinyl', kody: ['m2', 'm7'] },
      { volba: 'drevena', kody: ['m5'] },
      { volba: 'iny', kody: ['m1', 'm3', 'm4'] },
    ])
    // parameter tu neexistuje: poradie prvého výskytu
    expect(vyskytySPrepojenia({ ...podlaha(), parametre: [] }, ine, M).map((g) => g.volba)).toEqual(['vinyl', 'laminat'])
  })

  it('nič: bez prepojenia, bez stavu 01, 01 vypnutý alebo bez volieb, dlaždica tam neexistuje alebo je vypnutá', () => {
    expect(vyskytySPrepojenia({ parametre: [] }, ine01(), M)).toEqual([])
    expect(vyskytySPrepojenia(podlaha(), undefined, M)).toEqual([])
    expect(vyskytySPrepojenia(podlaha(), {}, M)).toEqual([])
    expect(vyskytySPrepojenia(podlaha(), ine01(undefined, false), M)).toEqual([])
    expect(vyskytySPrepojenia(podlaha(), { 'stavba-praca': { zapnuty: true, definicia: null, konfig: null } }, M)).toEqual([])
    expect(vyskytySPrepojenia(podlaha(), { 'stavba-praca': { zapnuty: true, definicia: definicia01(), konfig: null } }, M)).toEqual([])
    expect(vyskytySPrepojenia({ ...podlaha(), prepojenie: { ...podlaha().prepojenie!, dlazdica: 'nie' } }, ine01(), M)).toEqual([])
    const vypnuta = ine01()
    const s = vypnuta['stavba-praca']!
    vypnuta['stavba-praca'] = { ...s, konfig: { ...s.konfig!, dlazdice: { plavajuca: { ...s.konfig!.dlazdice.plavajuca!, zapnuta: false } } } }
    expect(vyskytySPrepojenia(podlaha(), vypnuta, M)).toEqual([])
  })

  it('navrhPrepojenia: bez miestností, ktoré už podlahu majú (aj inú); bez skupiny miestností iba výskyty tejto dlaždice', () => {
    const k = konfig05({ podlaha: [podlaha05('p1', 'vinyl', ['m7']), podlaha05('p2', 'laminat', ['m1'])] })
    expect(navrhPrepojenia(def, k, podlaha(), ine01(), M)).toEqual([{ volba: 'laminat', kody: ['m3', 'm4'] }])
    const vsetky = konfig05({ podlaha: [podlaha05('p1', 'vinyl', ['m1', 'm3', 'm4', 'm7'])] })
    expect(navrhPrepojenia(def, vsetky, podlaha(), ine01(), M)).toEqual([])
    const bezSkupiny = { ...podlaha(), skupinaMiestnosti: null }
    expect(navrhPrepojenia(def, konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1']), podlaha05('p2', 'laminat', ['m3'], { vlastne: '4' })] }), bezSkupiny, ine01(), M)).toEqual([{ volba: 'laminat', kody: ['m3', 'm4', 'm7'] }])
    expect(navrhPrepojenia(def, { dlazdice: { podlaha: { zapnuta: false, vyskyty: [podlaha05('p1', 'laminat', ['m1'])] } } }, bezSkupiny, ine01(), M)).toEqual([{ volba: 'laminat', kody: ['m1', 'm3', 'm4', 'm7'] }])
    expect(navrhPrepojenia(def, prazdnyKonfig05(), bezSkupiny, ine01(), M)).toHaveLength(1)
  })
})

describe('voľba karty a parameter kariet', () => {
  it('voľba výskytu (aj predvolená, vlastná, neznáma); dlaždica bez kariet alebo s parametrom bez volieb = null', () => {
    const k = prazdnyKonfig05({ vlastneVolby: { 'podlaha.vyrobok': [{ id: 'x-kor', nazov: 'Korok', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }] } })
    expect(volbaKarty(k, podlaha(), { parametre: { vyrobok: 'vinyl' } })).toBe('vinyl')
    expect(volbaKarty(k, podlaha(), { parametre: {} })).toBe('laminat')
    expect(volbaKarty(k, podlaha(), { parametre: { vyrobok: 'x-kor' } })).toBe('x-kor')
    expect(volbaKarty(k, podlaha(), { parametre: { vyrobok: 'nie' } })).toBe('nie')
    expect(volbaKarty(k, podlaha(), { parametre: { vyrobok: true } })).toBeNull()
    expect(volbaKarty(k, { ...podlaha(), kartyVolieb: { parameter: 'nie', nadpis: 'x' } }, { parametre: {} })).toBeNull()
    const bez: Dlazdica = { ...podlaha() }
    delete bez.kartyVolieb
    expect(volbaKarty(k, bez, { parametre: {} })).toBeNull()
    expect(parameterKariet(bez)).toBeNull()
    expect(parameterKariet(podlaha())?.id).toBe('vyrobok')
    expect(parameterKariet({ parametre: [{ typ: 'prepinac', id: 'p', nazov: 'P', kratko: 'p', podmienka: null }], kartyVolieb: { parameter: 'p', nadpis: 'x' } })).toBeNull()
  })
})

describe('rýchle štarty 05 (§7.4)', () => {
  it('stíšené: zákazka bez izieb, bez 01 alebo bez miestností – podlaha ani doplnky sa nevložia (dôvod `bezMiesta`)', () => {
    const bezIzieb = M.filter((m) => !['m1', 'm3', 'm4'].includes(m.kod))
    for (const [s, m, ine] of [
      ['izby', bezIzieb, ine01()],
      ['pokladka', M, {}],
      ['pokladka', M, ine01(undefined, false)],
      ['byt', [], ine01()],
    ] as const) {
      const p = start(s, prazdnyKonfig05(), [...m], ine)
      expect(p.pridane).toEqual([])
      expect(p.konfig).toEqual(prazdnyKonfig05())
      expect(p.preskocene.map((x) => [x.dlazdica.id, x.dovod, 'miesto' in x ? x.miesto : null])).toEqual([['podlaha', 'bezMiesta', 'vhodna']])
    }
    // štart bez vety „nemá kam“ vloží podlahu bez miestností (ako 01 – 04)
    const bezVety = start(vlastnyStart([{ dlazdica: 'podlaha', miestnosti: { druh: 'soZnackou', znacky: ['nie'] }, parametre: {}, mnozstvo: null }]))
    expect(vyskyty(bezVety.konfig)).toEqual([['laminat', []]])
  })

  it('ako pokládka: laminát a vinyl z 01 = dve podlahy s ich miestnosťami; výskyt podľa prepojenia pri dlaždici bez prepojenia alebo neznámej dlaždici nič', () => {
    const p = start('pokladka', prazdnyKonfig05(), M, ine01([pl('a', 'lam', ['m1', 'm3']), pl('b', 'vin', ['m2', 'm7'])]))
    expect(vyskyty(p.konfig)).toEqual([
      ['laminat', ['m1', 'm3']],
      ['vinyl', ['m2', 'm7']],
    ])
    expect(p.pridane).toEqual([
      { dlazdica: 'podlaha', vyskyty: 2 },
      { dlazdica: 'podlozka', vyskyty: 1 },
      { dlazdica: 'sokel', vyskyty: 1 },
      { dlazdica: 'prechod', vyskyty: 1 },
    ])
    const bez = definicia05()
    delete bez.kroky[0]!.dlazdice[0]!.prepojenie
    expect(konfigZRychlehoStartu(bez, bez.rychleStarty[2]!, prazdnyKonfig05(), M, V, idVyskytov('s'), undefined, ine01()).dlazdice).toEqual({})
    expect(konfigZRychlehoStartu(def, vlastnyStart([{ dlazdica: 'nie', miestnosti: null, parametre: {}, mnozstvo: null, podlaPrepojenia: true }]), prazdnyKonfig05(), M, V, idVyskytov('s')).dlazdice).toEqual({})
  })

  it('karty v štarte: dva výskyty tej istej voľby sa zlúčia, miestnosť obsadená inou podlahou štartu sa vynechá', () => {
    const s = vlastnyStart([
      { dlazdica: 'podlaha', miestnosti: { druh: 'soZnackou', znacky: ['obyvacka'] }, parametre: { vyrobok: 'laminat' }, mnozstvo: null },
      { dlazdica: 'podlaha', miestnosti: { druh: 'soZnackou', znacky: ['kuchyna'] }, parametre: { vyrobok: 'vinyl' }, mnozstvo: null },
      { dlazdica: 'podlaha', miestnosti: { druh: 'soZnackou', znacky: ['kuchyna', 'mokra'] }, parametre: { vyrobok: 'laminat' }, mnozstvo: null },
    ])
    expect(vyskyty(konfigZRychlehoStartu(def, s, prazdnyKonfig05(), M, V, idVyskytov('s')))).toEqual([
      ['laminat', ['m1', 'm5', 'm6']],
      ['vinyl', ['m2']],
    ])
  })

  it('karty v pridanej podlahe: tá istá voľba dostane voľné miestnosti (nič sa nepresúva), nová voľba = nový výskyt, bez voľnej miestnosti nič; doplnky sa pridajú', () => {
    const k = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1']), podlaha05('p2', 'vinyl', ['m3'])] })
    const p = start('izby', k)
    expect(vyskyty(p.konfig)).toEqual([
      ['laminat', ['m1', 'm4']],
      ['vinyl', ['m3']],
    ])
    expect(p.pridane.map((x) => [x.dlazdica, x.vyskyty])).toEqual([
      ['podlaha', 2],
      ['podlozka', 1],
      ['sokel', 1],
      ['prechod', 1],
    ])
    expect(p.preskocene).toEqual([])
    // vlastné množstvo existujúceho výskytu ustúpi miestnostiam
    const vlastne = start('izby', konfig05({ podlaha: [podlaha05('p1', 'laminat', [], { vlastne: '9' })] }))
    expect(vlastne.konfig.dlazdice.podlaha?.vyskyty[0]).toMatchObject({ vlastne: null, miestnosti: ['m1', 'm3', 'm4'] })
    // nová voľba do pridanej podlahy
    const drevena = start(vlastnyStart([{ dlazdica: 'podlaha', miestnosti: { druh: 'soZnackou', znacky: ['kuchyna'] }, parametre: { vyrobok: 'drevena' }, mnozstvo: null }]), k)
    expect(vyskyty(drevena.konfig)).toEqual([
      ['laminat', ['m1']],
      ['vinyl', ['m3']],
      ['drevena', ['m2']],
    ])
    // všetky miestnosti štartu už podlahu majú: podlaha sa nemení, doplnky áno
    const plna = konfig05({ podlaha: [podlaha05('p1', 'vinyl', ['m1', 'm3', 'm4'])] })
    const nic = start('izby', plna)
    expect(nic.konfig.dlazdice.podlaha).toBe(plna.dlazdice.podlaha)
    expect(nic.pridane.map((x) => x.dlazdica)).toEqual(['podlozka', 'sokel', 'prechod'])
    const ziadna = start(vlastnyStart([{ dlazdica: 'podlaha', miestnosti: { druh: 'soZnackou', znacky: ['izba'], okrem: ['mokra', 'kuchyna'] }, parametre: { vyrobok: 'drevena' }, mnozstvo: null }]), plna)
    expect(ziadna).toEqual({ konfig: plna, pridane: [], preskocene: [] })
    // tá istá voľba bez voľnej miestnosti – podlaha sa nemení
    const obsadene = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1']), podlaha05('p2', 'vinyl', ['m3', 'm4'])] })
    expect(start('izby', obsadene).konfig.dlazdice.podlaha).toBe(obsadene.dlazdice.podlaha)
    // dlaždica s kartami bez skupiny miestností: miestnosti sa neobsadzujú
    const bezSkupiny = definicia05()
    bezSkupiny.kroky[0]!.dlazdice[0]!.skupinaMiestnosti = null
    expect(vyskyty(start('izby', obsadene, M, ine01(), bezSkupiny).konfig)).toEqual([
      ['laminat', ['m1', 'm3', 'm4']],
      ['vinyl', ['m3', 'm4']],
    ])
    // skrytá dlaždica s kartami sa nezlučuje – ostáva, ako je
    const skryta = definicia05()
    skryta.kroky[0]!.dlazdice[0]!.skryta = true
    expect(start('izby', k, M, ine01(), skryta).preskocene.map((x) => [x.dlazdica.id, x.dovod])).toEqual([['podlaha', 'zapnuta']])
  })

  it('doplnky štartu iba pri podlahe (`ak`); zapnutý doplnok sa preskočí', () => {
    const p = start('izby', konfig05({ sokel: [doplnok05('d2')] }))
    expect(Object.keys(p.konfig.dlazdice).sort()).toEqual(['podlaha', 'podlozka', 'prechod', 'sokel'])
    expect(p.preskocene.map((x) => [x.dlazdica.id, x.dovod])).toEqual([['sokel', 'zapnuta']])
    expect(miestnostiVzoru()).toHaveLength(7)
  })
})
