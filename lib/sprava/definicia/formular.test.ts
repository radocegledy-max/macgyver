import { describe, expect, it } from 'vitest'
import { overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import type { DefiniciaKonfiguratora, Dlazdica, Sucast, ZakladSpotreby } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01 } from '@/lib/testy/konfigurator'
import { definicia02, idKatalogu02 } from '@/lib/testy/material'
import {
  kodZakladu,
  nastavHodnotuNasobku,
  noveOdporucanie,
  novyNasobok,
  odoberNasobok,
  odoberOdporucanie,
  pridajOdporucanie,
  zmenOdporucanie,
  parametrePrace,
  pravidloRiadku,
  prepniHmotu,
  pridajNasobok,
  variantySkupiny,
  zakladyPrePracu,
  zakladZKodu,
  zmenBalenie,
  zmenJednotku,
  zmenNasobok,
  zmenPravidlo,
  zmenVariant,
  zmenVyberMiestnosti,
  zmenZaklad,
  type RiadokSpotreby,
} from './formular'
import { miestoDlazdice, nahradDlazdicu, novaSpotreba } from './upravy'

const def01 = definicia01()
const praca = (id: string) => miestoDlazdice(def01, id)!.dlazdica
const skupina = (id: string) => miestoDlazdice(definicia02(), id)!.dlazdica
const riadok = (dl: Dlazdica, id: string) => dl.sucasti.find((s) => s.id === id) as RiadokSpotreby
const zdroje = { 'stavba-praca': def01 }

/** Definícia 02 so zmeneným riadkom skupiny prejde overením so zdrojom 01. */
function platna(dl: Dlazdica, s: Sucast): DefiniciaKonfiguratora {
  const def = nahradDlazdicu(definicia02(), { ...dl, sucasti: dl.sucasti.map((x) => (x.id === s.id ? s : x)) })
  const v = overDefiniciu(def, { zdroje })
  if (!v.ok) throw new Error(JSON.stringify(v.chyby))
  return def
}

describe('na čom sa meria spotreba', () => {
  it('kód základu ↔ základ; pri miestnostiach ostane výber značiek', () => {
    expect(kodZakladu({ druh: 'mnozstvo' })).toBe('mnozstvo')
    expect(kodZakladu({ druh: 'miestnosti', velicina: 'obvod', vyber: null })).toBe('m:obvod')
    const mokre: ZakladSpotreby = { druh: 'miestnosti', velicina: 'podlaha', vyber: { druh: 'soZnackou', znacky: ['mokra'] } }
    expect(zakladZKodu('m:obvod', mokre)).toEqual({ druh: 'miestnosti', velicina: 'obvod', vyber: { druh: 'soZnackou', znacky: ['mokra'] } })
    expect(zakladZKodu('m:steny', { druh: 'mnozstvo' })).toEqual({ druh: 'miestnosti', velicina: 'steny', vyber: null })
    expect(zakladZKodu('dlzka', mokre)).toEqual({ druh: 'dlzka' })
  })

  it('ponuka podľa práce: dĺžka iba pri „dĺžka × výška“, miestnosti (aj raster – kolo k25) iba pri práci z miestností; aktuálny ostane', () => {
    expect(zakladyPrePracu(praca('obklad'), { druh: 'mnozstvo' }).map((z) => z.kod)).toEqual(['mnozstvo', 'm:podlaha', 'm:strop', 'm:steny', 'm:obvod', 'm:obvodBezDveri', 'r:dlzka', 'r:rady', 'r:body'])
    expect(zakladyPrePracu(praca('novePriecky'), { druh: 'mnozstvo' }).map((z) => z.kod)).toEqual(['mnozstvo', 'dlzka'])
    expect(zakladyPrePracu(praca('drazky'), { druh: 'dlzka' }).map((z) => z.kod)).toEqual(['mnozstvo', 'dlzka'])
    expect(zakladyPrePracu(null, { druh: 'mnozstvo' }).map((z) => z.kod)).toEqual(['mnozstvo'])
  })

  it('zmena základu a výberu miestností (hydroizolácia: podlaha mokrých → obvod všetkých)', () => {
    const dl = skupina('matObklad')
    const s = riadok(dl, 'hydro')
    const obvod = zmenZaklad(s, 'm:obvod')
    expect(obvod.mnozstvo.zaklad).toEqual({ druh: 'miestnosti', velicina: 'obvod', vyber: { druh: 'soZnackou', znacky: ['mokra'] } })
    const vsetky = zmenVyberMiestnosti(obvod, 'vsetky', [])
    expect(vsetky.mnozstvo.zaklad).toMatchObject({ vyber: null })
    expect(zmenVyberMiestnosti(vsetky, 'bezZnaciek', []).mnozstvo.zaklad).toMatchObject({ vyber: { druh: 'bezZnaciek', znacky: ['mokra'] } })
    expect(zmenVyberMiestnosti(zmenZaklad(s, 'mnozstvo'), 'vsetky', [])).toEqual(zmenZaklad(s, 'mnozstvo'))
    platna(dl, vsetky)
  })
})

describe('jednotka, balenie, rezerva', () => {
  it('bez balenia je MJ riadku jednotka spotreby; balenie dá MJ balenia', () => {
    const dl = skupina('matObklad')
    const s = riadok(dl, 'pen')
    const bez = zmenBalenie(s, null)
    expect(bez).toMatchObject({ mj: 'l', mnozstvo: { balenie: null } })
    expect(zmenJednotku(bez, 'kg')).toMatchObject({ mj: 'kg', mnozstvo: { jednotka: 'kg' } })
    // s balením sa MJ riadku jednotkou nemení
    expect(zmenJednotku(s, 'kg')).toMatchObject({ mj: 'kanister', mnozstvo: { jednotka: 'kg', balenie: '5' } })
    expect(zmenBalenie(bez, '10', 'vedro')).toMatchObject({ mj: 'vedro', mnozstvo: { balenie: '10' } })
    expect(zmenBalenie(bez, '10')).toMatchObject({ mj: 'bal' })
    expect(zmenBalenie(s, '20')).toMatchObject({ mj: 'kanister', mnozstvo: { balenie: '20' } })
    platna(dl, zmenBalenie(bez, '10', 'vedro'))
  })

  it('spôsob „vystačí na“, navyše, celé za prácu, rezerva', () => {
    const s = riadok(skupina('matObklad'), 'pen')
    expect(zmenPravidlo(s, { delit: true, spotreba: '6', navyse: '1', zaVyskyt: true, rezerva: false }).mnozstvo).toMatchObject({ delit: true, spotreba: '6', navyse: '1', zaVyskyt: true, rezerva: false })
  })
})

describe('variant a násobky', () => {
  it('spotreba podľa variantu prepne cenu na „podľa voľby“; bez variantu zmiznú odporúčania', () => {
    const dl = skupina('matObklad')
    expect(variantySkupiny(dl).map((p) => p.id)).toEqual(['lepidlo'])
    const lep = riadok(dl, 'lepidlo')
    const bez = zmenVariant(lep, null)
    expect(bez.mnozstvo).toMatchObject({ variant: null, odporucane: [] })
    expect(bez.cena).toEqual(lep.cena)
    // penetrácia s pevnou položkou si ju nechá
    const pen = zmenVariant(riadok(dl, 'pen'), 'lepidlo')
    expect(pen.cena).toEqual({ druh: 'katalog', katalog: idKatalogu02('Penetrácia hĺbková') })
    // riadok bez ceny dostane cenu podľa variantu
    const bezCeny = zmenVariant({ ...riadok(dl, 'paska'), cena: { druh: 'ziadna' } }, 'lepidlo')
    expect(bezCeny.cena).toEqual({ druh: 'podlaParametra', parameter: 'lepidlo', volby: {}, pravidlo: null, inak: null })
    // ten istý variant ponechá odporúčania
    expect(zmenVariant(lep, 'lepidlo').mnozstvo.odporucane).toEqual(lep.mnozstvo.odporucane)
    platna(dl, pen)
  })

  it('násobok: pevné číslo, podľa voľby práce (čísla pri voľbách), odobratie', () => {
    const dl = skupina('matNivelizacia')
    expect(parametrePrace(praca('nivelizacia')).map((p) => p.id)).toEqual(['hr'])
    expect(parametrePrace(null)).toEqual([])
    expect(novyNasobok('volbaPrace', praca('omietka'))).toBeNull()
    const n = novyNasobok('volbaPrace', praca('nivelizacia'))
    expect(n).toEqual({ druh: 'volbaPrace', parameter: 'hr', hodnoty: {}, inak: null, jednotka: '' })
    const s = riadok(dl, 'hmota')
    const s2 = zmenNasobok(s, 0, nastavHodnotuNasobku(nastavHodnotuNasobku(n as Extract<typeof n, { druh: 'volbaPrace' }>, 'h3', '3'), 'h5', '5'))
    expect(s2.mnozstvo.nasobky[0]).toMatchObject({ hodnoty: { h3: '3', h5: '5' } })
    const bezH5 = nastavHodnotuNasobku(s2.mnozstvo.nasobky[0] as Extract<typeof n, { druh: 'volbaPrace' }>, 'h5', null)
    expect(bezH5.hodnoty).toEqual({ h3: '3' })
    const s3 = pridajNasobok(s2, novyNasobok('cislo', null)!)
    expect(s3.mnozstvo.nasobky.map((x) => x.druh)).toEqual(['volbaPrace', 'cislo'])
    expect(odoberNasobok(s3, 0).mnozstvo.nasobky).toEqual([{ druh: 'cislo', hodnota: '2', popis: 'strany' }])
    platna(dl, s3)
  })
})

describe('odporúčané varianty', () => {
  it('nové odporúčanie: voľba bez odporúčania, podmienka nad prvou voľbou práce; úprava a odobratie', () => {
    const dl = skupina('matObklad')
    const lep = riadok(dl, 'lepidlo')
    const p = variantySkupiny(dl)[0]!
    expect(lep.mnozstvo.odporucane.map((o) => o.volba)).toEqual(['flex', 'flex'])
    const n = noveOdporucanie(lep, p, praca('obklad'))
    expect(n).toEqual({ volba: 'stan', ak: { parameter: 'format', je: ['f30x60'] }, text: 'odporúčané' })
    const s2 = pridajOdporucanie(lep, n!)
    expect(s2.mnozstvo.odporucane).toHaveLength(3)
    const s3 = zmenOdporucanie(s2, 2, { ...n!, text: 'odporúčané pre malý formát' })
    expect(s3.mnozstvo.odporucane[2]?.text).toBe('odporúčané pre malý formát')
    expect(odoberOdporucanie(s3, 0).mnozstvo.odporucane.map((o) => o.text)).toEqual(['odporúčané pre mozaiku', 'odporúčané pre malý formát'])
    platna(dl, s3)
    // práca bez volieb so súčasťou: podmienka nad súčasťou; bez volieb aj súčastí nič
    expect(noveOdporucanie(lep, p, praca('stierkovanie'))?.ak).toEqual({ sucast: 'pen', zapnuta: true })
    expect(noveOdporucanie(lep, p, praca('zakryvanie'))).toBeNull()
    expect(noveOdporucanie(lep, { volby: [] }, praca('obklad'))).toBeNull()
  })
})

describe('riadok materiálu', () => {
  it('značka „lepidlá, hmoty a farby“ zapnúť / vypnúť (iné značky ostanú)', () => {
    const s = riadok(skupina('matObklad'), 'paska')
    expect(prepniHmotu(s, true).znacky).toEqual(['hmota'])
    expect(prepniHmotu(prepniHmotu(s, true), false)).not.toHaveProperty('znacky')
    expect(prepniHmotu({ ...s, znacky: ['ina', 'hmota'] }, false).znacky).toEqual(['ina'])
  })

  it('zmena pravidla riadku: spotreba (MJ podľa balenia), pevný počet, ako práca', () => {
    const dl = skupina('matObklad')
    const s = riadok(dl, 'paska')
    expect(pravidloRiadku('pevne', s, novaSpotreba(dl)).mnozstvo).toEqual({ druh: 'pevne', mnozstvo: '1' })
    expect(pravidloRiadku('hlavne', s, novaSpotreba(dl)).mnozstvo).toEqual({ druh: 'hlavne' })
    const sp = pravidloRiadku('spotreba', { ...s, mnozstvo: { druh: 'pevne', mnozstvo: '1' } }, novaSpotreba(dl))
    expect(sp).toMatchObject({ mj: 'ks', mnozstvo: { druh: 'spotreba', jednotka: 'ks', balenie: null, rezerva: true } })
    expect(pravidloRiadku('spotreba', { ...s, mj: null }, { ...novaSpotreba(dl), balenie: '5' }).mj).toBe('bal')
    platna(dl, sp)
  })
})
