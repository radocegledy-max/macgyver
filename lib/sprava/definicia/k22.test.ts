import { describe, expect, it } from 'vitest'
import type { DefiniciaKonfiguratora, Dlazdica, Parameter, ParameterCeny } from '@/lib/kalkulacia/konfigurator/typy'
import { predvolenaHodnota } from '@/lib/kalkulacia/konfigurator'
import { overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { definicia01 } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { CHYBA_DLAZDICE_ODPOCTU, CHYBA_SEKCIE_KROKU, chybyDefinicie, textChyby } from './chyby'
import { dlazdicaK17, maPoliaK17 } from './k17'
import { nahladNazvu } from './sablona'
import { vetaNazvuRiadku } from './texty'
import {
  bezDlazdiceOdpoctu,
  miestoDlazdice,
  NAZOV_NOVEJ_DLAZDICE,
  nahradDlazdicu,
  nazovRiadkuIdeZaDlazdicou,
  novaDlazdica,
  novyKrok,
  novyOdpocet,
  novyParameter,
  pridajDlazdicu,
  pridajKrok,
  popisOdpoctu,
  premenujDlazdicu,
  premenujKrok,
  zmenDlazdicuOdpoctu,
  zmenTypParametra,
} from './upravy'

/**
 * Editor definície – kolo k22 (balík B2, R7: editor nenechá predvolený text ani predoznačenie): A4 názov riadku novej
 * dlaždice ide za názvom dlaždice, B4 popis odpočtu za odpočítanou dlaždicou, C5 nový krok bez sekcie, nový parameter
 * s cenou bez predvolenej voľby, nový odpočet bez dlaždice. Existujúce dlaždice v definícii sa nemenia.
 */

const def = definicia01()
const dl = (d: DefiniciaKonfiguratora, id: string) => miestoDlazdice(d, id)?.dlazdica as Dlazdica
const krokSDlazdicou = (d: DefiniciaKonfiguratora, id: string) => miestoDlazdice(d, id)!.krok.id

describe('A4 – názov riadku ide za názvom dlaždice, kým ho Admin nezmení', () => {
  it('nová dlaždica „Nová práca“: premenovanie zmení prvý text šablóny, ostatné časti ostanú', () => {
    // dlaždica z miestností (ako po „+ Miestnosti“ v P4) – ukážka „… – Kúpeľňa, WC“
    const nova = { ...novaDlazdica(def, NAZOV_NOVEJ_DLAZDICE), mnozstvo: dl(def, 'malba').mnozstvo, nazovRiadku: [NAZOV_NOVEJ_DLAZDICE, { miestnosti: true as const }] }
    expect(nazovRiadkuIdeZaDlazdicou(nova)).toBe(true)
    // písanie po písmenách – text ide stále za názvom
    let x: Dlazdica = nova
    for (const n of ['Z', 'Zá', 'Záverečné', 'Záverečné upratovanie']) x = premenujDlazdicu(x, n)
    expect(x.nazov).toBe('Záverečné upratovanie')
    expect(x.nazovRiadku).toEqual(['Záverečné upratovanie', { miestnosti: true }])
    // ukážka riadku (hlavička panelu „Riadok v rozpočte: …“) ide za ním
    expect(nahladNazvu(x.nazovRiadku, x, def.texty, {})).toMatch(/^Záverečné upratovanie – /)
    expect(nahladNazvu(x.nazovRiadku, x, def.texty, {})).not.toContain(NAZOV_NOVEJ_DLAZDICE)
  })

  it('dlaždica premenovaná pred opravou (názov iný, šablóna ešte „Nová práca“) pri ďalšom premenovaní text dostane', () => {
    const stara = { ...novaDlazdica(def, 'Záverečné upratovanie'), nazovRiadku: [NAZOV_NOVEJ_DLAZDICE] }
    expect(premenujDlazdicu(stara, 'Upratovanie').nazovRiadku).toEqual(['Upratovanie'])
  })

  it('zmenený text šablóny sa pri premenovaní nemení; medzery na okrajoch ostanú', () => {
    const vlastny = { ...novaDlazdica(def, 'Upratovanie'), nazovRiadku: ['Záverečné čistenie bytu', { miestnosti: true as const }] }
    expect(nazovRiadkuIdeZaDlazdicou(vlastny)).toBe(false)
    expect(premenujDlazdicu(vlastny, 'Upratovanie po stavbe')).toEqual({ ...vlastny, nazov: 'Upratovanie po stavbe' })
    // šablóna, ktorá sa nezačína textom (voľba parametra), ostáva
    const sVolbou = { ...novaDlazdica(def, 'X'), nazovRiadku: [{ parameter: 'p', tvar: 'nazov' as const, predpona: '', vynechatNeutralnu: false }] }
    expect(premenujDlazdicu(sVolbou, 'Y').nazovRiadku).toBe(sVolbou.nazovRiadku)
    const sMedzerou = { ...novaDlazdica(def, 'Maľba'), nazovRiadku: ['Maľba ', { miestnosti: true as const }] }
    expect(premenujDlazdicu(sMedzerou, ' Maľovanie ').nazovRiadku).toEqual(['Maľovanie ', { miestnosti: true }])
  })

  it('existujúce dlaždice definície: text rovný názvu ide za ním, vlastný text nie; definícia ostane platná', () => {
    for (const { dlazdica } of def.kroky.flatMap((k) => k.dlazdice.map((dlazdica) => ({ dlazdica })))) {
      const p = premenujDlazdicu(dlazdica, `${dlazdica.nazov} K22`)
      // medzera na konci textu („Stierkovanie “ + voľba) ostáva
      if (nazovRiadkuIdeZaDlazdicou(dlazdica)) expect((p.nazovRiadku[0] as string).trim()).toBe(`${dlazdica.nazov} K22`)
      else expect(p.nazovRiadku).toBe(dlazdica.nazovRiadku)
      expect(overDefiniciu(nahradDlazdicu(def, p)).ok).toBe(true)
    }
    // pôvodná definícia sa nezmenila
    expect(definicia01()).toEqual(def)
  })

  it('pomocná veta záložky Názov hovorí, čo platí', () => {
    const nova = novaDlazdica(def, NAZOV_NOVEJ_DLAZDICE)
    expect(vetaNazvuRiadku(nova)).toBe('Prvý text ide za názvom dlaždice, kým ho nezmeníte. Agent podľa názvu riadku hľadá súvislosti – je dobré, keď sa začína ako položka cenníka („Pokládka dlažby …“).')
    expect(vetaNazvuRiadku({ ...nova, nazovRiadku: ['Pokládka dlažby '] })).toBe('Agent podľa názvu riadku hľadá súvislosti – je dobré, keď sa začína ako položka cenníka („Pokládka dlažby …“).')
    expect(vetaNazvuRiadku(nova)).not.toContain('Názov sa začína ako položka cenníka')
  })

  it('krok: otázka ide za názvom, kým ju Admin neprepíše', () => {
    const k = novyKrok(def, 'Nový krok', '')
    expect(k.otazka).toBe('Nový krok?')
    const u = premenujKrok(premenujKrok(k, 'Upratovanie'), 'Upratovanie po stavbe')
    expect(u).toMatchObject({ nazov: 'Upratovanie po stavbe', otazka: 'Upratovanie po stavbe?' })
    const vlastna = { ...u, otazka: 'Aké upratovanie bude po stavbe?' }
    expect(premenujKrok(vlastna, 'Čistenie')).toMatchObject({ nazov: 'Čistenie', otazka: 'Aké upratovanie bude po stavbe?' })
  })
})

describe('B4 – popis odpočtu ide za odpočítanou dlaždicou, kým ho Admin neprepíše', () => {
  const malba = dl(def, 'malba')
  const dlazba = dl(def, 'dlazba')
  const omietka = dl(def, 'omietka')

  it('zmena dlaždice zmení popis a prvú veličinu, podmienka výskytov preč', () => {
    const o = zmenDlazdicuOdpoctu(novyOdpocet(malba), omietka, undefined)
    expect(o).toMatchObject({ popis: 'stará omietka', odcitaj: { dlazdica: 'omietka', ak: null, cleny: ['steny'] } })
    const na = zmenDlazdicuOdpoctu({ ...o, odcitaj: { ...o.odcitaj, ak: { parameter: 'x', je: ['y'] } } }, dlazba, omietka)
    expect(na.popis).toBe('dlažba')
    expect(na.odcitaj).toEqual({ dlazdica: 'dlazba', ak: null, cleny: [dlazba.mnozstvo.druh === 'miestnosti' ? dlazba.mnozstvo.cleny[0]!.id : 'plocha'] })
  })

  it('popis, ktorý Admin prepísal, ostane', () => {
    const o = { ...zmenDlazdicuOdpoctu(novyOdpocet(malba), omietka, undefined), popis: 'stará omietka v kúpeľni' }
    expect(zmenDlazdicuOdpoctu(o, dlazba, omietka).popis).toBe('stará omietka v kúpeľni')
  })

  it('popis malým začiatočným písmenom, skratka ostáva', () => {
    expect(popisOdpoctu({ nazov: 'Stará omietka' })).toBe('stará omietka')
    expect(popisOdpoctu({ nazov: 'SDK strop' })).toBe('SDK strop')
  })
})

describe('C5 – nič predoznačené v editore', () => {
  it('nový krok bez sekcie: ľudská chyba pri kroku, technická hláška nie; so sekciou sa uloží', () => {
    const k = novyKrok(def, 'Nový krok', '')
    expect(k.sekcia).toBe('')
    const bez = pridajKrok(def, k)
    const chyby = chybyDefinicie(bez, def)
    expect(chyby.map(textChyby)).toEqual([`Nový krok: ${CHYBA_SEKCIE_KROKU}`])
    expect(chyby[0]).toMatchObject({ krok: k.id, dlazdica: null })
    expect(chybyDefinicie(pridajKrok(def, { ...k, sekcia: 'Ostatné práce' }), def)).toEqual([])
  })

  it('nový parameter „Voľby s cenou“ bez predvolenej voľby – v zákazke nič vybrané; materiál k práci ako doteraz', () => {
    const malba = dl(def, 'malba')
    const p = novyParameter(malba, 'cena', 'Odtieň') as ParameterCeny
    expect(p).toMatchObject({ predvolena: null, bezPredvolenej: true })
    expect(predvolenaHodnota(p)).toBeNull()
    expect(chybyDefinicie(nahradDlazdicu(def, { ...malba, parametre: [...malba.parametre, p] }))).toEqual([])
    // bez predvolenej voľby nie je pole k17 – 01 ostáva bez nových polí
    expect(dlazdicaK17({ ...malba, parametre: [...malba.parametre, p] })).toBe(false)
    expect(maPoliaK17(nahradDlazdicu(def, { ...malba, parametre: [...malba.parametre, p] }))).toBe(false)
    const d02 = definicia02()
    const skupina = d02.kroky.flatMap((k) => k.dlazdice).find((x) => x.mnozstvo.druh === 'zPrace')!
    expect(novyParameter(skupina, 'cena', 'Lepidlo')).toMatchObject({ predvolena: 'a' })
    expect(novyParameter(skupina, 'cena', 'Lepidlo')).not.toHaveProperty('bezPredvolenej')
  })

  it('zmena typu na „Voľby s cenou“: s predvolenou voľbou bez „bez predvolenej“, bez nej s ňou', () => {
    const malba = dl(def, 'malba')
    const info: Parameter = { id: 'r', nazov: 'Rozsah', podmienka: null, typ: 'info', volby: [{ id: 'a', nazov: 'A', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [] }], predvolena: 'a' }
    const s = zmenTypParametra(info, 'cena', { ...malba, parametre: [info] })
    expect(s).toMatchObject({ typ: 'cena', predvolena: 'a' })
    expect(s).not.toHaveProperty('bezPredvolenej')
    expect(zmenTypParametra({ ...info, predvolena: null }, 'cena', { ...malba, parametre: [info] })).toMatchObject({ typ: 'cena', predvolena: null, bezPredvolenej: true })
  })

  it('nový odpočet bez dlaždice: ľudská chyba pri odpočte, po výbere dlaždice sa uloží', () => {
    const malba = dl(def, 'malba')
    const o = novyOdpocet(malba)
    expect(bezDlazdiceOdpoctu(o)).toBe(true)
    expect(o).toMatchObject({ popis: '', odcitaj: { dlazdica: '', cleny: [] } })
    const bez = nahradDlazdicu(def, { ...malba, odpocty: [...malba.odpocty, o] })
    const chyby = chybyDefinicie(bez, def)
    expect(chyby.map(textChyby)).toEqual([`${miestoDlazdice(def, 'malba')!.krok.nazov} › Maľba › odpočty: ${CHYBA_DLAZDICE_ODPOCTU}`])
    expect(chyby[0]).toMatchObject({ dlazdica: 'malba', cast: 'odpocty' })
    const s = nahradDlazdicu(def, { ...malba, odpocty: [...malba.odpocty, zmenDlazdicuOdpoctu(o, dl(def, 'dlazba'), undefined)] })
    expect(chybyDefinicie(s, def)).toEqual([])
  })

  it('odpočet bez dlaždice v detailoch kroku tiež povie ľudsky', () => {
    const malba = dl(def, 'malba')
    const krokId = krokSDlazdicou(def, 'malba')
    const v = { ...novaDlazdica(def, 'Detail'), mnozstvo: malba.mnozstvo, odpocty: [novyOdpocet(malba)] }
    const d = pridajDlazdicu(def, krokId, 'detaily', v)
    expect(chybyDefinicie(d, def).map((c) => c.sprava)).toContain(CHYBA_DLAZDICE_ODPOCTU)
  })
})
