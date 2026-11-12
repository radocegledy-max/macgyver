import { describe, expect, it } from 'vitest'

import type { Rozpocet, VysledokModulu } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { Operacia } from '@/lib/operacie'
import { aplikujDavku, upravPolozku, vratVazbu, zapisBunku } from '@/lib/operacie'
import { vytvorObchod } from '@/lib/store'
import { malyRozpocet, vzorovaZakazka } from '@/lib/testy/operacie'
import { simulovanyServer, verzieRozpoctu } from '@/lib/testy/server'

import { nazvyRegionovSekcii, polozkyModulovVPalete, polozkySUpozornenim, predvoleneOtvoreneSekcie } from './modul'
import { stitkyRiadku } from './riadok'
import { maVazbyNaVymery, pocetVazieb, zvyraznenyRiadok } from './vymery'

const VZOR = vzorovaZakazka()
const VYSLEDOK = vypocitajZakazku(VZOR)

function vm(r: Rozpocet, kod: string): VysledokModulu {
  const v = vypocitajZakazku(r).moduly[kod]
  if (!v) throw new Error(`chýba modul ${kod}`)
  return v
}

function aplikuj(r: Rozpocet, operacie: Operacia[]): Rozpocet {
  expect(operacie.length).toBeGreaterThan(0)
  const v = aplikujDavku(r, operacie)
  if (!v.ok) throw new Error(v.chyba.dovod)
  return v.rozpocet
}

const nazvySekcii = (r: Rozpocet, kod: string, ids: ReadonlySet<string>) =>
  r.moduly.find((m) => m.kod === kod)?.sekcie.filter((s) => ids.has(s.id)).map((s) => s.nazov)

describe('predvolene otvorené sekcie (R51)', () => {
  it('Stavba: sekcie s položkou bez ceny – ako doteraz', () => {
    expect(nazvySekcii(VZOR, 'stavba-praca', predvoleneOtvoreneSekcie(vm(VZOR, 'stavba-praca')))).toEqual(['Práce murárske', 'Montáž dverí'])
  })

  it('Klimatizácie (bez množstva) a Batérie (mimo súčtu) – sekcie s upozornením enginu', () => {
    const klima = VYSLEDOK.moduly['klimatizacie']!
    expect(predvoleneOtvoreneSekcie(klima).size).toBe(klima.sekcie.length)
    const baterie = VYSLEDOK.moduly['baterie-sanita-obklad-dlazba-radiatory']!
    const otvorene = predvoleneOtvoreneSekcie(baterie)
    const sUpozornenim = baterie.sekcie.filter((s) => s.bezCeny > 0 || s.mimoSuctu > 0).map((s) => s.sekciaId)
    expect([...otvorene].sort()).toEqual([...sUpozornenim].sort())
    expect(otvorene.size).toBeGreaterThan(0)
  })

  it('modul bez upozornenia otvorí prvú sekciu; bez sekcií nič', () => {
    const dvere = VYSLEDOK.moduly['dvere']!
    expect(dvere.upozornenia).toEqual([])
    expect([...predvoleneOtvoreneSekcie(dvere)]).toEqual([dvere.sekcie[0]!.sekciaId])
    // upozornenie modulu (súčet splátok) sa netýka žiadnej sekcie
    const splatky = { kod: 'sucetSplatok', zavaznost: 'chyba', sprava: 'Súčet splátok je 90 %, musí byť 100 %.' } as const
    expect([...predvoleneOtvoreneSekcie({ ...dvere, upozornenia: [splatky] })]).toEqual([dvere.sekcie[0]!.sekciaId])
    expect(predvoleneOtvoreneSekcie({ ...dvere, sekcie: [] }).size).toBe(0)
  })
})

describe('prístupné názvy sekcií', () => {
  it('Dvere: dve „Interiérové dvere“ s poradovým číslom, ostatné bez zmeny; Stavba bez zmeny', () => {
    const dvere = VYSLEDOK.moduly['dvere']!
    expect([...nazvyRegionovSekcii(dvere.sekcie).values()]).toEqual([
      'Vstupné dvere bezpečnostné',
      'Bezobložkové stavebné púzdro',
      '03 Interiérové dvere',
      '04 Interiérové dvere',
      'Interiérové dvere posuvné do púzdra',
      'Kovanie',
    ])
    const stavba = VYSLEDOK.moduly['stavba-praca']!
    expect([...nazvyRegionovSekcii(stavba.sekcie).values()]).toEqual(stavba.sekcie.map((s) => s.nazov))
  })
})

describe('položky s upozornením (R52)', () => {
  it('Stavba: štyri položky bez ceny → focus do Nákup / MJ', () => {
    const zoznam = polozkySUpozornenim(VYSLEDOK.moduly['stavba-praca']!)
    expect(zoznam).toHaveLength(4)
    expect(new Set(zoznam.map((x) => x.pole))).toEqual(new Set(['nakup']))
  })

  it('Klimatizácie: všetkých 36 bez množstva → focus do Množstva (aj pri položke bez ceny)', () => {
    const klima = VYSLEDOK.moduly['klimatizacie']!
    const zoznam = polozkySUpozornenim(klima)
    expect(zoznam.map((x) => x.id)).toEqual(klima.poradiePoloziek)
    expect(new Set(zoznam.map((x) => x.pole))).toEqual(new Set(['mnozstvo']))
  })

  it('modul bez upozornenia: prázdny zoznam; mimo súčtu sa nepočíta', () => {
    expect(polozkySUpozornenim(VYSLEDOK.moduly['dvere']!)).toEqual([])
    const baterie = VYSLEDOK.moduly['baterie-sanita-obklad-dlazba-radiatory']!
    expect(polozkySUpozornenim(baterie)).toHaveLength(baterie.bezCeny)
  })

  it('id bez výsledku položky sa preskočí', () => {
    const m = VYSLEDOK.moduly['stavba-praca']!
    expect(polozkySUpozornenim({ ...m, poradiePoloziek: ['nie-je', ...m.poradiePoloziek] })).toHaveLength(4)
  })
})

describe('položky modulov v palete Ctrl K (R52)', () => {
  const zoznam = polozkyModulovVPalete(VZOR, VYSLEDOK)

  it('všetkých 365 položiek, moduly v poradí čísel, druh a farba podľa modulu', () => {
    expect(zoznam).toHaveLength(365)
    const cisla = zoznam.map((p) => p.cislo)
    expect(cisla).toEqual([...cisla].sort((a, b) => a - b))
    expect(new Set(cisla).size).toBe(18)
    expect(zoznam[0]).toMatchObject({ kod: 'stavba-praca', cislo: 1, druh: 'Položka · Stavba – práca', skupina: 'stavba' })
    const dvere = zoznam.filter((p) => p.kod === 'dvere')
    expect(dvere).toHaveLength(14)
    expect(dvere[0]).toMatchObject({ cislo: 11, druh: 'Položka · Dvere', skupina: 'povrchy' })
    expect(dvere.map((p) => p.id)).toEqual(VYSLEDOK.moduly['dvere']!.poradiePoloziek)
  })

  it('nová položka bez názvu; modul mimo katalógu alebo bez výsledku sa vynechá', () => {
    const r = aplikuj(VZOR, upravPolozku(VZOR, 'dvere', VYSLEDOK.moduly['dvere']!.poradiePoloziek[0]!, { predmet: '' }))
    expect(polozkyModulovVPalete(r, vypocitajZakazku(r)).find((p) => p.kod === 'dvere')?.nazov).toBe('Nová položka')
    const m = malyRozpocet()
    expect(polozkyModulovVPalete(m, vypocitajZakazku(m))).toEqual([])
    expect(polozkyModulovVPalete(VZOR, { moduly: {} })).toEqual([])
  })
})

describe('väzba na výmeru v module mimo Stavby (Podlaha)', () => {
  const KOD = 'podlaha'
  const ID = 'podlaha-r7' // Podlaha laminátová, 33,155 m², bez väzby
  const nazovVymery = (kod: string) => VZOR.vymery.find((v) => v.kod === kod)?.nazov ?? kod
  const polozka = (r: Rozpocet) => r.moduly.find((m) => m.kod === KOD)!.polozky.find((p) => p.id === ID)!
  const polozky = (r: Rozpocet) => r.moduly.find((m) => m.kod === KOD)!.polozky
  const stitky = (r: Rozpocet) =>
    stitkyRiadku(polozka(r), vm(r, KOD).polozky[ID]!, nazovVymery, true).map((s) => (s.tlacidlo ? `[${s.text}]` : s.text))

  it('väzba, čip, zvýraznenie, prerušenie prepísaním množstva, vrátiť väzbu, zmena výmery a zrušenie väzby', () => {
    expect(maVazbyNaVymery(polozky(VZOR))).toBe(false)
    expect(polozka(VZOR).mnozstvo).toBe('33.155')

    // väzba (operácia) → množstvo z výmery, štítok ↔, čip „1 položka“, zvýraznenie riadku, pás výmer sa ukáže
    const naviazana = aplikuj(VZOR, upravPolozku(VZOR, KOD, ID, { vazba: 'podlaha_laminat' }))
    expect(maVazbyNaVymery(polozky(naviazana))).toBe(true)
    expect(vm(naviazana, KOD).polozky[ID]).toMatchObject({ naviazana: true, mnozstvo: '30.24' })
    expect(stitky(naviazana)[0]).toBe('↔ Podlaha – laminát')
    expect(pocetVazieb(polozky(naviazana), 'podlaha_laminat')).toEqual({ aktivne: 1, prerusene: 0 })
    const vymery = vypocitajZakazku(naviazana).vymery
    expect(zvyraznenyRiadok(polozka(naviazana), 'podlaha_laminat', vymery)).toBe(true)
    expect(zvyraznenyRiadok(polozka(naviazana), 'steny', vymery)).toBe(false)

    // zmena výmery prepočíta položku aj v inom module než Stavba
    const inaVymera = aplikuj(naviazana, zapisBunku(naviazana, KOD, 'v:podlaha_laminat', '40'))
    expect(vm(inaVymera, KOD).polozky[ID]?.mnozstvo).toBe('40')

    // prepísanie množstva väzbu preruší („ručne prepísané“, „vrátiť väzbu“), riadok sa už nezvýrazní
    const prepisana = aplikuj(naviazana, zapisBunku(naviazana, KOD, `q:${ID}`, '25'))
    expect(polozka(prepisana)).toMatchObject({ vazba: 'podlaha_laminat', vazbaPrerusena: true, mnozstvo: '25' })
    expect(stitky(prepisana)).toEqual(['ručne prepísané', '[vrátiť väzbu ↔ Podlaha – laminát]', 'pevná predajná cena'])
    expect(pocetVazieb(polozky(prepisana), 'podlaha_laminat')).toEqual({ aktivne: 0, prerusene: 1 })
    expect(zvyraznenyRiadok(polozka(prepisana), 'podlaha_laminat', vymery)).toBe(false)
    expect(maVazbyNaVymery(polozky(prepisana))).toBe(true)

    // vrátiť väzbu → znova množstvo z výmery
    const vratena = aplikuj(prepisana, vratVazbu(prepisana, KOD, ID))
    expect(vm(vratena, KOD).polozky[ID]).toMatchObject({ naviazana: true, mnozstvo: '30.24' })

    // posledná väzba zanikne → pás výmer zmizne
    const bez = aplikuj(vratena, upravPolozku(vratena, KOD, ID, { vazba: null }))
    expect(maVazbyNaVymery(polozky(bez))).toBe(false)
  })

  it('v obchode sa pás objaví s prvou väzbou a po Späť zmizne (bez obnovenia stránky)', () => {
    const server = simulovanyServer(VZOR)
    const o = vytvorObchod({ rozpocet: VZOR, verziaRozpoctuId: 'v1', verzie: verzieRozpoctu(VZOR) }, { ulozit: server.ulozit })
    const pas = () => maVazbyNaVymery(polozky(o.stav().rozpocet))
    expect(pas()).toBe(false)
    expect(o.vykonaj(upravPolozku(o.stav().rozpocet, KOD, ID, { vazba: 'podlaha_laminat' })).ok).toBe(true)
    expect(pas()).toBe(true)
    expect(o.stav().vysledok.moduly[KOD]?.polozky[ID]?.naviazana).toBe(true)
    expect(o.spat().ok).toBe(true)
    expect(pas()).toBe(false)
  })
})
