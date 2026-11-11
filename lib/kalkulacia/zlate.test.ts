/**
 * Zlaté testy na cent (pôvodné zadanie bod 4, 04_stavba bod 6, ANALYZA §3 a §4).
 * Očakávané hodnoty sú z docs/analyza/excel-sucty.json, vstupné dáta z docs/analyza/excel-mapovanie.json
 * (očakávaný výsledok importu, nezávisle od importéra).
 */
import Decimal from 'decimal.js'
import { describe, expect, it } from 'vitest'

import { idPolozky, vytvorVzorovuZakazku } from '@/lib/import'
import type { Rozpocet, VysledokZakazky } from '@/lib/kalkulacia'
import {
  fixturaPrototypu,
  modul,
  polozka,
  rozpocetZMapovania,
  upravModul,
  upravPolozku,
  upravVymeru,
  zlateSucty,
} from '@/lib/testy/data'

import { prirazkaPreCiel } from './ciel'
import { NB, pct2 } from './format'
import { vypocitajModul } from './modul'
import { vypocitajZakazku } from './zakazka'
import { vyhodnotVymery } from './vymery'

const G = zlateSucty()
const ZAKLAD = rozpocetZMapovania()
const VZOR = vytvorVzorovuZakazku(ZAKLAD)
const FIXTURA = fixturaPrototypu(VZOR)
const STAVBA = 'stavba-praca'

const normalne = (x: string) => new Decimal(x).toFixed()
const rozdiel = (a: string, b: string) => new Decimal(a).minus(b).toFixed(2)

function vysledokModulu(z: VysledokZakazky, kod: string) {
  const v = z.moduly[kod]
  if (!v) throw new Error(`chýba výsledok modulu ${kod}`)
  return v
}

/** id položiek (vo všetkých moduloch), ktorým sa zmenilo množstvo alebo predaj */
function zmenenePolozky(pred: VysledokZakazky, po: VysledokZakazky): string[] {
  const zmenene: string[] = []
  for (const kod of pred.poradieModulov) {
    const a = vysledokModulu(pred, kod)
    const b = vysledokModulu(po, kod)
    for (const id of a.poradiePoloziek) {
      const x = a.polozky[id]
      const y = b.polozky[id]
      if (x?.mnozstvo !== y?.mnozstvo || x?.predaj !== y?.predaj) zmenene.push(id)
    }
  }
  return zmenene
}

const stavbaR = (...riadky: number[]) => riadky.map((r) => idPolozky(STAVBA, r))

describe('18 modulov = Zhrnutie (excel-sucty.json)', () => {
  const z = vypocitajZakazku(ZAKLAD)

  it.each(G.moduly.map((m) => [m.poradie, m.nazov, m] as const))('%i %s', (_, __, m) => {
    const v = vysledokModulu(z, m.kod)
    expect([v.naklad.zaokruhlene, v.predaj.zaokruhlene, v.zisk.zaokruhlene]).toEqual([m.naklad, m.predaj, m.zisk])
    expect([v.naklad.presne, v.predaj.presne]).toEqual([normalne(m.nakladNezaokruhleny), normalne(m.predajNezaokruhleny)])
    expect([v.pocetPoloziek, v.bezCeny, v.bezMnozstva, v.mimoSuctu]).toEqual([
      m.pocetPoloziek,
      m.bezCeny,
      m.bezMnozstva,
      m.mimoSuctuExcelu.length,
    ])
    if (m.prirazkaEfektivna === null) expect(v.prirazka).toBeNull()
    else expect(new Decimal(v.prirazka as string).toDecimalPlaces(40).eq(new Decimal(m.prirazkaEfektivna).toDecimalPlaces(40))).toBe(true)
    // suma s DPH z nezaokrúhleného predaja; DPH = s DPH − základ (ANALYZA R4)
    expect(v.dph.sDph).toBe(m.sDph)
    expect(v.dph.dph).toBe(rozdiel(m.sDph, m.predaj))
  })
})

describe('Stavba – práca', () => {
  const z = vypocitajZakazku(ZAKLAD)
  const v = vysledokModulu(z, STAVBA)

  it('9 sekcií na cent (04_stavba bod 6)', () => {
    expect(v.sekcie.map((s) => [s.nazov, s.naklad.zaokruhlene, s.predaj.zaokruhlene, s.pocetPoloziek])).toEqual(
      G.stavba.sekcie.map((s) => [s.nazov, s.naklad, s.predaj, s.pocetPoloziek]),
    )
    // súčet zaokrúhlených sekcií by dal náklad 7 411,33 € – modul sa preto sčíta z riadkov
    const zoSekcii = v.sekcie.reduce((a, s) => a.plus(s.naklad.zaokruhlene), new Decimal(0)).toFixed(2)
    expect([zoSekcii, v.naklad.zaokruhlene]).toEqual(['7411.33', '7411.32'])
  })

  it('náklad 7 411,32 €, predaj 8 893,58 €, zisk 1 482,26 €, prirážka 20 %, 4 bez ceny', () => {
    expect([v.naklad.zaokruhlene, v.predaj.zaokruhlene, v.zisk.zaokruhlene]).toEqual(['7411.32', '8893.58', '1482.26'])
    expect(v.prirazka).toBe('0.2')
    expect(v.bezCeny).toBe(4)
    expect(v.stav.text).toBe(`4${NB}bez ceny`)
  })

  it('s DPH 23 % 10 939,11 €, DPH 2 045,53 € (R4), splátky 5 469,55 € + 5 469,56 €', () => {
    expect(v.dph.sDph).toBe(G.stavba.sDph)
    expect(v.dph.sDph).toBe('10939.11')
    expect(v.dph.dph).toBe('2045.53')
    expect(v.splatky.splatky.map((s) => s.suma)).toEqual(G.stavba.splatky)
    expect(v.splatky.ok).toBe(true)
  })

  it('cieľ 9 000,00 € → prirážka 21,44 % a predaj presne 9 000,00 €', () => {
    const c = prirazkaPreCiel(modul(ZAKLAD, STAVBA), { typ: 'predaj', hodnota: '9000' }, { vymery: null })
    if (!c.ok) throw new Error(c.chyba.sprava)
    expect(c.prirazka).toBe(G.stavba.ciel9000.prirazka)
    expect(pct2(c.prirazka)).toBe(`${G.stavba.ciel9000.prirazkaZobrazena.replace('.', ',')}${NB}%`)
    expect(c.predaj.zaokruhlene).toBe(G.stavba.ciel9000.predaj)
    expect(c.pocetOstatnych).toBe(0)
    // po prijatí: modul s novou prirážkou dá presne 9 000,00 €
    const prijate = upravModul(ZAKLAD, STAVBA, () => ({ prirazka: c.prirazka }))
    expect(vypocitajModul(modul(prijate, STAVBA), { vymery: null, sadzbaDph: '0.23' }).predaj.zaokruhlene).toBe('9000.00')
  })

  it('zmena prirážky modulu nezmení položky s vlastnou prirážkou, pevnou ani cenníkovou cenou', () => {
    for (const [r, kod] of [
      [FIXTURA, STAVBA],
      [ZAKLAD, 'dvere'],
    ] as const) {
      const pred = vypocitajZakazku(r)
      const po = vypocitajZakazku(upravModul(r, kod, () => ({ prirazka: '0.4' })))
      const m = modul(r, kod)
      const nededia = m.polozky.filter((p) => p.rezim !== 'inherit')
      expect(nededia.length).toBeGreaterThan(0)
      for (const p of m.polozky) {
        const a = vysledokModulu(pred, kod).polozky[p.id]
        const b = vysledokModulu(po, kod).polozky[p.id]
        if (p.rezim === 'inherit' && !a?.bezCeny) expect(b?.predajMj, p.id).not.toBe(a?.predajMj)
        else expect(b?.predajMj, p.id).toBe(a?.predajMj)
      }
    }
    expect(new Set(modul(ZAKLAD, 'dvere').polozky.map((p) => p.rezim))).toEqual(new Set(['inherit', 'own', 'fixed', 'list']))
  })
})

describe('zákazka', () => {
  const z = vypocitajZakazku(ZAKLAD)

  it('bez DPH 66 131,21 €, DPH 15 210,18 €, s DPH 81 341,39 €, zisk 10 659,20 €, náklad 55 472,01 €', () => {
    expect(z.predaj.zaokruhlene).toBe(G.zakazka.bezDph)
    expect(z.dph.zaklad).toBe(G.zakazka.bezDph)
    expect(z.dph.dph).toBe(G.zakazka.dph)
    expect(z.dph.sDph).toBe(G.zakazka.sDph)
    expect(z.zisk.zaokruhlene).toBe(G.zakazka.zisk)
    expect(z.naklad.zaokruhlene).toBe(G.zakazka.naklad)
    expect([z.predaj.presne, z.naklad.presne]).toEqual([normalne(G.zakazka.bezDphNezaokruhlene), normalne(G.zakazka.nakladNezaokruhleny)])
    expect(new Decimal(z.prirazka as string).toDecimalPlaces(6).toFixed()).toBe(G.zakazka.prirazka)
    expect([G.zakazka.bezDph, G.zakazka.dph, G.zakazka.sDph]).toEqual(['66131.21', '15210.18', '81341.39'])
  })

  it('réžia zvlášť (1 820,00 / 910,00 €) aj v celku; bez réžie 64 311,21 €', () => {
    expect([z.rezia.predaj.zaokruhlene, z.rezia.naklad.zaokruhlene, z.rezia.zisk.zaokruhlene]).toEqual([
      G.zakazka.rezia.predaj,
      G.zakazka.rezia.naklad,
      G.zakazka.rezia.zisk,
    ])
    expect([z.bezRezie.predaj.zaokruhlene, z.bezRezie.naklad.zaokruhlene, z.bezRezie.zisk.zaokruhlene]).toEqual([
      G.zakazka.bezRezie.bezDph,
      G.zakazka.bezRezie.naklad,
      G.zakazka.bezRezie.zisk,
    ])
    const skupiny = Object.values(z.skupiny).reduce((a, s) => a.plus(s.predaj.presne), new Decimal(0))
    expect(skupiny.toFixed()).toBe(z.predaj.presne)
    expect(Object.values(z.podielyModulov).reduce((a: Decimal, p) => a.plus(p ?? 0), new Decimal(0)).toDecimalPlaces(40).toFixed()).toBe('1')
  })

  it('počet modulov bez upozornenia (R8, R33 – počíta engine z dát)', () => {
    const s = upozornenim(z)
    expect(s).toEqual(['stavba-praca', 'stavba-material', 'elektroinstalacia', 'baterie-sanita-obklad-dlazba-radiatory', 'svietidla', 'vstavany-nabytok', 'klimatizacie'])
    expect([z.pocetZapnutych, z.pocetModulovBezUpozornenia, z.pocetModulovSUpozornenim]).toEqual([18, 11, 7])
  })
})

function upozornenim(z: VysledokZakazky): string[] {
  return z.poradieModulov.filter((k) => vysledokModulu(z, k).upozornenia.length > 0)
}

describe('alternatívy z excel-sucty.json (ak sa chyby Excelu opravia v dátach)', () => {
  const overZakazku = (r: Rozpocet, ocak: { bezDph: string; sDph: string; zisk: string }) => {
    const z = vypocitajZakazku(r)
    expect([z.predaj.zaokruhlene, z.dph.sDph, z.zisk.zaokruhlene]).toEqual([ocak.bezDph, ocak.sDph, ocak.zisk])
    // DPH = s DPH − základ (R4)
    expect(z.dph.dph).toBe(rozdiel(ocak.sDph, ocak.bezDph))
    return z
  }
  const vsetkyBaterie = upravModul(ZAKLAD, 'baterie-sanita-obklad-dlazba-radiatory', (m) => ({
    polozky: m.polozky.map((p) => ({ ...p, zapocitana: true })),
  }))
  const r29 = (r: Rozpocet) => upravPolozku(r, 'elektroinstalacia', 29, { rezim: 'inherit', pevnaCena: null })

  it('započítanie položiek Batérií mimo súčtu → 66 984,72 € bez DPH', () => {
    const a = G.alternativy.baterieVsetkyPolozky
    const z = overZakazku(vsetkyBaterie, a.zakazka)
    const v = vysledokModulu(z, 'baterie-sanita-obklad-dlazba-radiatory')
    expect([v.naklad.zaokruhlene, v.predaj.zaokruhlene, v.zisk.zaokruhlene]).toEqual([a.modul?.naklad, a.modul?.predaj, a.modul?.zisk])
    expect(z.predaj.zaokruhlene).toBe('66984.72')
  })

  it('Elektro R29 podľa vzorca (15,40 €) a obe opravy', () => {
    const a = G.alternativy.elektroR29PodlaVzorca
    const z = overZakazku(r29(ZAKLAD), a.zakazka)
    const v = vysledokModulu(z, 'elektroinstalacia')
    expect([v.naklad.zaokruhlene, v.predaj.zaokruhlene, v.zisk.zaokruhlene]).toEqual([a.modul?.naklad, a.modul?.predaj, a.modul?.zisk])
    overZakazku(r29(vsetkyBaterie), G.alternativy.oboje.zakazka)
  })
})

describe('vzorová zákazka – výmery a väzby', () => {
  it('väzby nemenia súčty a množstvá sú presne tie z Excelu', () => {
    const a = vypocitajZakazku(ZAKLAD)
    const b = vypocitajZakazku(VZOR)
    expect(zmenenePolozky(a, b)).toEqual([])
    expect(b.predaj.zaokruhlene).toBe(G.zakazka.bezDph)
    expect(vyhodnotVymery(VZOR.vymery).hodnoty).toMatchObject({ podlahy_spolu: '36.64', malba_biela: '95.6' })
    expect(modul(VZOR, STAVBA).polozky.filter((p) => p.vazba !== null)).toHaveLength(17)
    expect(polozka(VZOR, STAVBA, 25)).toMatchObject({ vazba: 'steny', vazbaPrerusena: false, rezim: 'inherit' })
  })

  it('zmena „steny“ na 80 zmení presne 5 položiek a bielu maľbu', () => {
    const pred = vypocitajZakazku(VZOR)
    const po = vypocitajZakazku(upravVymeru(VZOR, 'steny', '80'))
    expect(zmenenePolozky(pred, po)).toEqual(stavbaR(10, 25, 26, 27, 70, 72))
    expect(vysledokModulu(po, STAVBA).polozky[idPolozky(STAVBA, 72)]?.mnozstvo).toBe('102.8')
    expect(po.vymery.hodnoty.malba_biela).toBe('102.8')
  })
})

describe('fixtúra s ukážkovými stavmi prototypu (r25 prerušená, r42 pevná 75 €, r94 vlastná 20 %)', () => {
  it('súčty sú rovnaké ako vo vzore', () => {
    expect(vysledokModulu(vypocitajZakazku(FIXTURA), STAVBA).predaj.zaokruhlene).toBe('8893.58')
  })

  it('cieľ 9 000 € dá 21,48 % (zhoda s prototypom, dizajn §5.2)', () => {
    const c = prirazkaPreCiel(modul(FIXTURA, STAVBA), { typ: 'predaj', hodnota: '9000' }, { vymery: vyhodnotVymery(FIXTURA.vymery) })
    if (!c.ok) throw new Error(c.chyba.sprava)
    expect(pct2(c.prirazka)).toBe(`21,48${NB}%`)
    expect([c.predaj.zaokruhlene, c.pocetOstatnych, c.predajOstatnych, new Decimal(c.nakladZdedenych).toFixed(2)]).toEqual([
      '9000.00',
      2,
      '267',
      '7188.82',
    ])
  })

  it('zmena stien na 80 zmení 4 položky a bielu maľbu, predaj Stavby 9 127,13 €', () => {
    const pred = vypocitajZakazku(FIXTURA)
    const po = vypocitajZakazku(upravVymeru(FIXTURA, 'steny', '80'))
    expect(zmenenePolozky(pred, po)).toEqual(stavbaR(10, 26, 27, 70, 72))
    expect(vysledokModulu(po, STAVBA).predaj.zaokruhlene).toBe('9127.13')
  })
})
