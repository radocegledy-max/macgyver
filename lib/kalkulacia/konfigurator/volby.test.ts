import { describe, expect, it } from 'vitest'
import { definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import type { Dlazdica, RychlyStart } from './typy'
import { konfigZRychlehoStartu, najdiDlazdicu, navrhMnozstva, novyVyskyt, obsadeneMiestnosti, vyberMiestnosti } from './volby'

const def = definicia01()
const mi = miestnostiVzoru()
const dl = (id: string) => najdiDlazdicu(def, id) as Dlazdica

describe('výber miestností a návrh množstva', () => {
  it('všetky, žiadne, so značkou, bez značiek, prvá so značkou', () => {
    expect(vyberMiestnosti({ druh: 'vsetky' }, [...mi].reverse())).toEqual(['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'])
    expect(vyberMiestnosti({ druh: 'ziadne' }, mi)).toEqual([])
    expect(vyberMiestnosti({ druh: 'soZnackou', znacky: ['mokra', 'kuchyna'] }, mi)).toEqual(['m2', 'm5', 'm6'])
    expect(vyberMiestnosti({ druh: 'bezZnaciek', znacky: ['mokra', 'kuchyna', 'vonkajsia'] }, mi)).toEqual(['m1', 'm3', 'm4', 'm7'])
    expect(vyberMiestnosti({ druh: 'prvaSoZnackou', znacka: 'izba' }, mi)).toEqual(['m1'])
    expect(vyberMiestnosti({ druh: 'prvaSoZnackou', znacka: 'garaz' }, mi)).toEqual([])
  })

  it('podľa okien, dverí, miestností so značkou (bez značky všetky)', () => {
    expect(navrhMnozstva({ text: '', velicina: 'okna', znacka: null }, mi)).toBe(4)
    expect(navrhMnozstva({ text: '', velicina: 'dvere', znacka: null }, mi)).toBe(12)
    expect(navrhMnozstva({ text: '', velicina: 'miestnostiSoZnackou', znacka: 'izba' }, mi)).toBe(6)
    expect(navrhMnozstva({ text: '', velicina: 'miestnostiSoZnackou', znacka: null }, mi)).toBe(7)
  })
})

describe('nový výskyt', () => {
  it('prvý výskyt: predvolené parametre a miestnosti; ďalší: parametre nového výskytu, bez miestností', () => {
    const k = prazdnyKonfig()
    expect(novyVyskyt(def, dl('malba'), k, mi, V, { id: 'a', prvy: true })).toEqual({
      id: 'a',
      parametre: { farba: 'biela', rozsah: 'cela', co: 'oboje', odtien: '', vzorka: '#8DB580', stena: '4' },
      miestnosti: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'],
      vlastne: null,
      kusy: null,
      rozmer: null,
      sucasti: {},
    })
    expect(novyVyskyt(def, dl('malba'), k, mi, V, { id: 'b', prvy: false })).toMatchObject({ parametre: { farba: 'far', rozsah: 'stena' }, miestnosti: [] })
    expect(novyVyskyt(def, dl('priecky'), k, [], V, { id: 'p', prvy: true }).rozmer).toEqual({ dlzka: '3', vyska: '2.6' })
    expect(novyVyskyt(def, dl('omietka'), k, mi, V, { id: 'o', prvy: true }).parametre).toEqual({ stropy: false })
    const bezVolieb: Dlazdica = { ...dl('omietka'), parametre: [{ typ: 'info', id: 'i', nazov: 'I', podmienka: null, predvolena: null, volby: [] }] }
    expect(novyVyskyt(def, bezVolieb, k, mi, V, { id: 'o', prvy: true }).parametre).toEqual({})
  })

  it('skupina miestností: obsadené miestnosti inej podlahy sa vynechajú (okrem vlastného množstva a vypnutej dlaždice)', () => {
    const k = prazdnyKonfig({
      dlazdice: {
        plavajuca: { zapnuta: true, vyskyty: [{ id: 'p', parametre: {}, miestnosti: ['m5', 'm1'], vlastne: null, kusy: null, rozmer: null, sucasti: {} }] },
        dlazba: { zapnuta: false, vyskyty: [{ id: 'd', parametre: {}, miestnosti: ['m6'], vlastne: null, kusy: null, rozmer: null, sucasti: {} }] },
      },
    })
    expect([...obsadeneMiestnosti(def, k, 'podlaha')]).toEqual(['m5', 'm1'])
    expect([...obsadeneMiestnosti(def, k, 'podlaha', 'p')]).toEqual([])
    expect(novyVyskyt(def, dl('dlazba'), k, mi, V, { id: 'n', prvy: true }).miestnosti).toEqual(['m6'])
    expect(najdiDlazdicu(def, 'silikon')?.id).toBe('silikon')
    expect(najdiDlazdicu(def, 'nie-je')).toBeNull()
  })
})

describe('rýchly štart', () => {
  it('Kompletná rekonštrukcia: obývačka na farebnú stenu (dĺžka steny = dlhšia strana), návrhy kusov, prepisy ostávajú', () => {
    const k0 = prazdnyKonfig({ prepisyCien: { zakryvanie: { predajMj: '1', nakupMj: null } }, dlazdice: { garniza: { zapnuta: true, vyskyty: [] } } })
    const k = konfigZRychlehoStartu(def, def.rychleStarty[0]!, k0, mi, V, idVyskytov())
    expect(k.prepisyCien).toEqual(k0.prepisyCien)
    expect(Object.keys(k.dlazdice)).not.toContain('garniza')
    expect(k.dlazdice.malba?.vyskyty[1]).toMatchObject({ miestnosti: ['m1'], parametre: { farba: 'far', rozsah: 'stena', stena: '5.2', odtien: 'DULUX K 5.07.77' } })
    expect(k.dlazdice.parapety?.vyskyty[0]?.kusy).toBe('4')
    expect(k.dlazdice.intDvere?.vyskyty[0]?.kusy).toBe('6')
    expect(k.dlazdice.vchodDem?.vyskyty[0]?.kusy).toBe('1')
    expect(k.dlazdice.zakryvanie?.vyskyty[0]?.kusy).toBeNull()
    expect(k.dlazdice.dlazba?.vyskyty[0]?.miestnosti).toEqual(['m2', 'm5', 'm6'])
  })

  it('bez obývačky farebná stena nie je; neznáma dlaždica a návrh bez návrhu sa vynechajú; chýbajúci rozmer', () => {
    const bezObyvacky = mi.filter((m) => m.kod !== 'm1')
    const k = konfigZRychlehoStartu(def, def.rychleStarty[0]!, prazdnyKonfig(), bezObyvacky, V, idVyskytov())
    expect(k.dlazdice.malba?.vyskyty).toHaveLength(1)
    const start: RychlyStart = {
      id: 't',
      nazov: 'T',
      ikona: 'x',
      vyskyty: [
        { dlazdica: 'nie-je', miestnosti: null, parametre: {}, mnozstvo: null },
        { dlazdica: 'zakryvanie', miestnosti: null, parametre: {}, mnozstvo: { druh: 'navrh' } },
        { dlazdica: 'malba', miestnosti: { druh: 'prvaSoZnackou', znacka: 'izba' }, parametre: { farba: 'far', stena: { z: 'dlhsiaStranaMiestnosti' } }, mnozstvo: null },
      ],
    }
    const bezRozmeru = mi.map((m) => ({ ...m, sirka: null }))
    const t = konfigZRychlehoStartu(def, start, prazdnyKonfig(), bezRozmeru, V, idVyskytov('t'))
    expect(Object.keys(t.dlazdice)).toEqual(['zakryvanie', 'malba'])
    expect(t.dlazdice.zakryvanie?.vyskyty[0]?.kusy).toBeNull()
    expect(t.dlazdice.malba?.vyskyty[0]?.parametre.stena).toBe('4')
    const bezDlzky = konfigZRychlehoStartu(def, start, prazdnyKonfig(), mi.map((m) => ({ ...m, dlzka: null })), V, idVyskytov('t'))
    expect(bezDlzky.dlazdice.malba?.vyskyty[0]?.parametre.stena).toBe('4')
  })

  it('skrytá dlaždica (Správa) sa rýchlym štartom nezapne, ostatné áno', () => {
    const skryty = { ...def, kroky: def.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((x) => (x.id === 'kontajner' ? { ...x, skryta: true } : x)) })) }
    const k = konfigZRychlehoStartu(skryty, skryty.rychleStarty[0]!, prazdnyKonfig(), mi, V, idVyskytov())
    expect(Object.keys(k.dlazdice)).not.toContain('kontajner')
    expect(Object.keys(k.dlazdice)).toContain('vynaska')
    expect(Object.keys(konfigZRychlehoStartu(def, def.rychleStarty[0]!, prazdnyKonfig(), mi, V, idVyskytov()).dlazdice)).toContain('kontajner')
  })
})
