import { describe, expect, it } from 'vitest'
import { definicia01, prazdnyKonfig } from '@/lib/testy/konfigurator'
import {
  hodnotaParametra,
  hodnotyVyskytu,
  jeParameterSVolbami,
  jeViditelny,
  platiPodmienkaStavu,
  platiPodmienkaVyskytu,
  predvolenaHodnota,
  volbyParametra,
  zvolenaVolba,
} from './podmienky'
import type { Dlazdica, Parameter } from './typy'
import { najdiDlazdicu } from './volby'

const def = definicia01()
const malba = najdiDlazdicu(def, 'malba') as Dlazdica
const omietka = najdiDlazdicu(def, 'omietka') as Dlazdica
const param = (dl: Dlazdica, id: string) => dl.parametre.find((p) => p.id === id) as Parameter

describe('hodnoty parametrov', () => {
  it('predvolené hodnoty podľa typu', () => {
    expect(malba.parametre.map(predvolenaHodnota)).toEqual(['biela', 'cela', 'oboje', '', '#8DB580', '4'])
    expect(predvolenaHodnota(param(omietka, 'stropy'))).toBe(false)
    const bezVolieb: Parameter = { typ: 'info', id: 'x', nazov: 'X', podmienka: null, predvolena: null, volby: [] }
    expect(predvolenaHodnota(bezVolieb)).toBeNull()
  })

  it('chýbajúce a neplatné hodnoty: predvolené; neznáma voľba = null', () => {
    const k = prazdnyKonfig()
    const h = hodnotyVyskytu(k, malba, { parametre: { farba: 'far', stena: '5,2', vzorka: 'zelená', odtien: 7 as unknown as string } })
    expect(h.farba).toEqual({ typ: 'volba', volba: expect.objectContaining({ id: 'far' }), vlastna: false })
    expect(h.stena).toEqual({ typ: 'cislo', hodnota: '4' })
    expect(h.vzorka).toEqual({ typ: 'farba', hodnota: '#8DB580' })
    expect(h.odtien).toEqual({ typ: 'text', hodnota: '' })
    expect(hodnotaParametra(k, 'malba', param(malba, 'stena'), { parametre: { stena: '5.2' } })).toEqual({ typ: 'cislo', hodnota: '5.2' })
    expect(hodnotaParametra(k, 'malba', param(malba, 'vzorka'), { parametre: { vzorka: '#AABBCC' } })).toEqual({ typ: 'farba', hodnota: '#AABBCC' })
    expect(hodnotaParametra(k, 'malba', param(malba, 'farba'), { parametre: { farba: 'nie-je' } })).toEqual({ typ: 'volba', volba: null, vlastna: false })
    expect(hodnotaParametra(k, 'malba', param(malba, 'farba'), { parametre: { farba: true } })).toEqual({ typ: 'volba', volba: null, vlastna: false })
    expect(hodnotaParametra(k, 'omietka', param(omietka, 'stropy'), { parametre: { stropy: 'ano' } })).toEqual({ typ: 'prepinac', hodnota: false })
    expect(hodnotaParametra(k, 'omietka', param(omietka, 'stropy'), { parametre: { stropy: true } })).toEqual({ typ: 'prepinac', hodnota: true })
  })

  it('vlastné voľby zákazky sú za voľbami definície a označené ako vlastné', () => {
    const vlastna = { id: 'x-1', nazov: 'Umývateľná', kratko: null, nazovVRiadku: null, neutralna: false, znacky: ['farebna'], katalog: null, rozmer: null }
    const k = prazdnyKonfig({ vlastneVolby: { 'malba.farba': [vlastna] } })
    const p = param(malba, 'farba')
    expect(jeParameterSVolbami(p) && volbyParametra(k, 'malba', p).map((o) => o.id)).toEqual(['biela', 'far', 'x-1'])
    expect(hodnotaParametra(k, 'malba', p, { parametre: { farba: 'x-1' } })).toEqual({ typ: 'volba', volba: vlastna, vlastna: true })
    expect(jeParameterSVolbami(param(malba, 'odtien'))).toBe(false)
  })
})

describe('podmienky', () => {
  const k = prazdnyKonfig()
  const h = (parametre: Record<string, string | boolean>) => hodnotyVyskytu(k, malba, { parametre })

  it('je, značka, prepínač, nie, všetky, niektorá; skrytý parameter sa číta', () => {
    const farebnaStena = h({ farba: 'far', rozsah: 'stena' })
    expect(platiPodmienkaVyskytu({ parameter: 'farba', je: ['far'] }, farebnaStena)).toBe(true)
    expect(platiPodmienkaVyskytu({ parameter: 'farba', znacka: 'farebna' }, farebnaStena)).toBe(true)
    expect(platiPodmienkaVyskytu({ parameter: 'farba', znacka: 'farebna' }, h({}))).toBe(false)
    expect(platiPodmienkaVyskytu({ nie: { parameter: 'rozsah', je: ['stena'] } }, farebnaStena)).toBe(false)
    expect(platiPodmienkaVyskytu({ vsetky: [{ parameter: 'farba', je: ['far'] }, { parameter: 'rozsah', je: ['stena'] }] }, farebnaStena)).toBe(true)
    expect(platiPodmienkaVyskytu({ niektora: [{ parameter: 'farba', je: ['biela'] }, { parameter: 'co', je: ['x'] }] }, farebnaStena)).toBe(false)
    // rozsah je pri bielej skrytý, ale hodnota platí (ako v.p v ukážke)
    expect(platiPodmienkaVyskytu({ parameter: 'rozsah', je: ['stena'] }, h({ rozsah: 'stena' }))).toBe(true)
    // neznámy parameter alebo neznáma voľba: podmienka neplatí
    expect(platiPodmienkaVyskytu({ parameter: 'nie-je', je: ['x'] }, farebnaStena)).toBe(false)
    expect(platiPodmienkaVyskytu({ parameter: 'farba', je: ['zla'] }, h({ farba: 'zla' }))).toBe(false)
    const ho = hodnotyVyskytu(k, omietka, { parametre: { stropy: true } })
    expect(platiPodmienkaVyskytu({ parameter: 'stropy', zapnuty: true }, ho)).toBe(true)
    expect(platiPodmienkaVyskytu({ parameter: 'stropy', zapnuty: false }, ho)).toBe(false)
    expect(platiPodmienkaVyskytu({ parameter: 'nie-je', zapnuty: false }, ho)).toBe(true)
    expect(zvolenaVolba(ho, 'stropy')).toBeNull()
  })

  it('viditeľnosť parametra', () => {
    expect(jeViditelny(param(malba, 'farba'), h({}))).toBe(true)
    expect(jeViditelny(param(malba, 'rozsah'), h({}))).toBe(false)
    expect(jeViditelny(param(malba, 'rozsah'), h({ farba: 'far' }))).toBe(true)
    expect(jeViditelny(param(malba, 'co'), h({ farba: 'far', rozsah: 'stena' }))).toBe(false)
  })

  it('podmienka stavu: dlaždica, krok, nie, všetky, niektorá', () => {
    const ma = (id: string) => id === 'malba'
    const krok = (id: string) => id === 'malovanie'
    expect(platiPodmienkaStavu({ dlazdica: 'malba' }, ma, krok)).toBe(true)
    expect(platiPodmienkaStavu({ krok: 'buranie' }, ma, krok)).toBe(false)
    expect(platiPodmienkaStavu({ vsetky: [{ dlazdica: 'malba' }, { nie: { dlazdica: 'zakryvanie' } }] }, ma, krok)).toBe(true)
    expect(platiPodmienkaStavu({ niektora: [{ dlazdica: 'dlazba' }, { krok: 'malovanie' }] }, ma, krok)).toBe(true)
  })
})
