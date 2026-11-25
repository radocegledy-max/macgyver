import { describe, expect, it } from 'vitest'
import { definicia01, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { kdeVyskytu, kratkyPopis, nazovZoSablony, textMiestnosti, textRozmeru, type KontextNazvu } from './nazov'
import { hodnotyVyskytu } from './podmienky'
import type { Dlazdica } from './typy'
import { najdiDlazdicu } from './volby'

const def = definicia01()
const T = def.texty

describe('miestnosti v názve', () => {
  it('celý byt, do troch mien, „A, B a N ďalšie / ďalších“, prázdne', () => {
    expect(textMiestnosti([], 7, T)).toBe('')
    expect(textMiestnosti(['Kúpeľňa'], 1, T)).toBe('Kúpeľňa')
    expect(textMiestnosti(['Kúpeľňa', 'WC'], 2, T)).toBe('celý byt')
    expect(textMiestnosti(['Kúpeľňa', 'WC'], 7, T)).toBe('Kúpeľňa, WC')
    expect(textMiestnosti(['A', 'B', 'C', 'D', 'E'], 7, T)).toBe('A, B a 3 ďalšie')
    expect(textMiestnosti(['A', 'B', 'C', 'D', 'E', 'F', 'G'], 8, T)).toBe('A, B a 5 ďalších')
    expect(kdeVyskytu({ nazvy: ['A'], pocetVsetkych: 3, vlastne: true }, T)).toBe('vlastné množstvo')
    expect(kdeVyskytu({ nazvy: [], pocetVsetkych: 3, vlastne: false }, T)).toBe('bez miestnosti')
    expect(textRozmeru({ dlzka: '5.2', vyska: '2.6' })).toBe('5,20 × 2,60 m')
  })
})

describe('šablóny názvov z ukážky', () => {
  const kontext = (id: string, parametre: Record<string, string | boolean>, x: Partial<KontextNazvu> = {}): KontextNazvu => {
    const dlazdica = najdiDlazdicu(def, id) as Dlazdica
    return { dlazdica, hodnoty: hodnotyVyskytu(prazdnyKonfig(), dlazdica, { parametre }), texty: T, miestnosti: null, rozmer: null, ...x }
  }
  const nazov = (id: string, parametre: Record<string, string | boolean>, x: Partial<KontextNazvu> = {}) =>
    nazovZoSablony(kontext(id, parametre, x).dlazdica.nazovRiadku, kontext(id, parametre, x))
  const mi = (nazvy: string[], pocetVsetkych = 7) => ({ miestnosti: { nazvy, pocetVsetkych, vlastne: false } })

  it('dlažba: neutrálne kladenie sa vynechá, iné malými písmenami', () => {
    expect(nazov('dlazba', {}, mi(['Kúpeľňa', 'WC']))).toBe('Pokládka dlažby 60 × 60 cm – Kúpeľňa, WC')
    expect(nazov('dlazba', { klad: 'diag', format: 'f30x30' }, mi(['Kuchyňa']))).toBe('Pokládka dlažby 30 × 30 cm, diagonálne – Kuchyňa')
  })

  it('obklad: mozaika (text v riadku), výška malými', () => {
    expect(nazov('obklad', { format: 'moz', vyska: 'h120' }, mi(['Kúpeľňa']))).toBe('Montáž obkladu mozaika 30 × 30 cm, 1,20 m – Kúpeľňa')
    expect(nazov('obklad', {}, mi(['Kúpeľňa']))).toBe('Montáž obkladu 120 × 60 cm, po strop – Kúpeľňa')
  })

  it('maľba: celý byt, farebná s odtieňom a jednou stenou, len stropy', () => {
    expect(nazov('malba', {}, mi(['A', 'B'], 2))).toBe('Maľovanie – biela, steny a stropy – celý byt')
    expect(nazov('malba', { farba: 'far', rozsah: 'stena', odtien: ' DULUX K 5.07.77 ' }, mi(['Obývačka']))).toBe(
      'Maľovanie – farebná, DULUX K 5.07.77 – Obývačka, 1 stena',
    )
    expect(nazov('malba', { co: 'stropy' }, { miestnosti: { nazvy: [], pocetVsetkych: 7, vlastne: true } })).toBe('Maľovanie – biela, stropy – vlastné množstvo')
  })

  it('priečky s rozmerom, nové priečky (murovaná, sadrokartón, vlastný materiál), omietka so stropmi', () => {
    expect(nazov('priecky', {}, { rozmer: { dlzka: '3', vyska: '2.6' } })).toBe('Demontáž nenosnej priečky do 10 cm, 3,00 × 2,60 m')
    expect(nazov('novePriecky', { hr: 'h125' }, { rozmer: { dlzka: '4.5', vyska: '2.6' } })).toBe('Murovanie priečky 12,5 cm, 4,50 × 2,60 m')
    expect(nazov('novePriecky', { mat: 'sdk' }, { rozmer: { dlzka: '3', vyska: '2.6' } })).toBe('Montáž sádrokartónovej priečky, 3,00 × 2,60 m')
    expect(nazov('omietka', { stropy: true }, mi(['A']))).toBe('Odstránenie starej omietky – steny a stropy – A')
    expect(nazov('omietka', {}, mi(['A']))).toBe('Odstránenie starej omietky – steny – A')
    // miestnosti a rozmer chýbajú v kontexte → nič
    expect(nazov('priecky', {})).toBe('Demontáž nenosnej priečky do 10 cm')
  })

  it('parameter v šablóne: prepínač (krátky text), číslo, neznámy alebo skrytý = nič, neznáma voľba = nič', () => {
    const dlazdica = najdiDlazdicu(def, 'malba') as Dlazdica
    const k = (parametre: Record<string, string | boolean>) => ({ ...kontext('malba', parametre) })
    const sablona = [
      { parameter: 'stena', tvar: 'nazov' as const, predpona: 'stena ', vynechatNeutralnu: false },
      { parameter: 'nie-je', tvar: 'nazov' as const, predpona: '!', vynechatNeutralnu: false },
      { parameter: 'farba', tvar: 'male' as const, predpona: ' ', vynechatNeutralnu: false },
      { parameter: 'vzorka', tvar: 'nazov' as const, predpona: '#', vynechatNeutralnu: false },
    ]
    expect(nazovZoSablony(sablona, k({ farba: 'far', rozsah: 'stena', stena: '5.2' }))).toBe('stena 5,2 farebná')
    expect(nazovZoSablony(sablona, k({ farba: 'zla' }))).toBe('')
    const omietka = kontext('omietka', { stropy: true })
    expect(nazovZoSablony([{ parameter: 'stropy', tvar: 'nazov', predpona: '+', vynechatNeutralnu: false }], omietka)).toBe('+aj stropy')
    expect(nazovZoSablony([{ parameter: 'stropy', tvar: 'nazov', predpona: '+', vynechatNeutralnu: false }], kontext('omietka', {}))).toBe('')
    expect(dlazdica.id).toBe('malba')
  })
})

describe('krátky popis výskytu', () => {
  const kontext = (id: string, parametre: Record<string, string | boolean>, x: Partial<KontextNazvu> = {}): KontextNazvu => {
    const dlazdica = najdiDlazdicu(def, id) as Dlazdica
    return { dlazdica, hodnoty: hodnotyVyskytu(prazdnyKonfig(), dlazdica, { parametre }), texty: T, miestnosti: null, rozmer: null, ...x }
  }
  it('nie neutrálne voľby, prepínače, texty, rozmer, miestnosti; inak názov dlaždice', () => {
    expect(kratkyPopis(kontext('dlazba', {}, { miestnosti: { nazvy: ['Kúpeľňa', 'WC'], pocetVsetkych: 7, vlastne: false } }))).toBe('60 × 60 · Kúpeľňa, WC')
    expect(kratkyPopis(kontext('malba', { farba: 'far', rozsah: 'stena', odtien: 'DULUX' }, { miestnosti: { nazvy: ['Obývačka'], pocetVsetkych: 7, vlastne: false } }))).toBe(
      'Farebná · 1 stena · DULUX · Obývačka',
    )
    expect(kratkyPopis(kontext('omietka', { stropy: true }))).toBe('aj stropy')
    expect(kratkyPopis(kontext('omietka', {}))).toBe('Stará omietka')
    expect(kratkyPopis(kontext('novePriecky', {}, { rozmer: { dlzka: '3', vyska: '2.6' } }))).toBe('Murovaná · 10 cm · 3,00 × 2,60 m')
    expect(kratkyPopis(kontext('malba', { farba: 'zla' }))).toBe('Maľba')
    expect(kratkyPopis(kontext('malba', { farba: 'far', odtien: '  ' }))).toBe('Farebná')
  })
})

describe('názov materiálu', () => {
  it('{ material: true } = názov z kontextu (bez neho prázdne)', () => {
    const dlazdica = najdiDlazdicu(def, 'dlazba') as Dlazdica
    const k: KontextNazvu = { dlazdica, hodnoty: hodnotyVyskytu(prazdnyKonfig(), dlazdica, { parametre: {} }), texty: T, miestnosti: null, rozmer: null }
    expect(nazovZoSablony([{ material: true }, ' – obklad stien'], { ...k, material: 'Lepidlo S-line LFLEX20 flex' })).toBe('Lepidlo S-line LFLEX20 flex – obklad stien')
    expect(nazovZoSablony([{ material: true }, ' – obklad stien'], k)).toBe(' – obklad stien')
  })
})
