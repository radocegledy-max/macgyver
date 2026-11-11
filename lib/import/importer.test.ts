import Decimal from 'decimal.js'
import { beforeAll, describe, expect, it } from 'vitest'

import type { Cislo, Polozka, Rozpocet } from '@/lib/kalkulacia'
import { NB, vypocitajPolozku, vypocitajZakazku } from '@/lib/kalkulacia'
import { importujExcel, idPolozky, idSekcie, nacitajZositExcel } from '@/lib/import'
import type { VysledokImportu, Zosit } from '@/lib/import'
import type { PolozkaMapovania } from '@/lib/testy/data'
import { citajSubor, mapovanieImportu, seedStavby, zlateSucty } from '@/lib/testy/data'

const OPRAVENY = 'docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'
const POVODNY = 'docs/zdroj/ROZPOCET_VZOR.xlsx'
const POPISNE = ['cislo', 'blok', 'popis', 'miestnost', 'vyrobca', 'rozmer', 'kodProduktu', 'typ', 'orientacia', 'profesia'] as const

/** desatinné číslo v normálnom tvare (bez núl na konci), null zostane null */
const n = (x: Cislo | null | undefined): string | null => (x === null || x === undefined ? null : new Decimal(x).toFixed())
const blizko = (a: Cislo, b: Cislo, tolerancia: string) => new Decimal(a).minus(b).abs().lte(tolerancia)

let opraveny: VysledokImportu
let povodny: VysledokImportu
let zosit: Zosit

beforeAll(async () => {
  zosit = await nacitajZositExcel(citajSubor(OPRAVENY))
  opraveny = await importujExcel(citajSubor(OPRAVENY))
  povodny = await importujExcel(citajSubor(POVODNY))
})

function polozkaImportu(r: Rozpocet, kod: string, riadok: number): Polozka {
  const p = r.moduly.find((m) => m.kod === kod)?.polozky.find((x) => x.id === idPolozky(kod, riadok))
  if (!p) throw new Error(`chýba ${kod} r${riadok}`)
  return p
}

/** očakávané polia položky podľa excel-mapovanie.json */
function ocakavane(kod: string, p: PolozkaMapovania) {
  const udaje: Record<string, string> = {}
  for (const k of POPISNE) if (p[k] !== undefined) udaje[k] = p[k] as string
  for (const k of ['mnozstvoVyraz', 'nakupVyraz', 'predajVyraz'] as const) {
    const v = p[k]
    if (v?.startsWith('=')) udaje[k] = v
  }
  return {
    id: idPolozky(kod, p.riadok),
    sekciaId: idSekcie(kod, p.sekcia + 1),
    predmet: p.predmet ?? '',
    mnozstvo: n(p.mnozstvo),
    mj: p.mj ?? '',
    vykres: p.vykres ?? '',
    dodavatel: p.dodavatel ?? '',
    rezim: p.rezim,
    nakupMj: n(p.nakupMj),
    vlastnaPrirazka: n(p.vlastnaPrirazka),
    pevnaCena: n(p.pevnaCena),
    cennikovaCena: n(p.cennikovaCena),
    rabat: n(p.rabat),
    zapocitana: !p.mimoSuctuExcelu,
    vazba: null,
    udaje,
  }
}

function skutocne(x: Polozka) {
  return {
    id: x.id,
    sekciaId: x.sekciaId,
    predmet: x.predmet,
    mnozstvo: n(x.mnozstvo),
    mj: x.mj,
    vykres: x.vykres,
    dodavatel: x.dodavatel,
    rezim: x.rezim,
    nakupMj: n(x.nakupMj),
    vlastnaPrirazka: n(x.vlastnaPrirazka),
    pevnaCena: n(x.pevnaCena),
    cennikovaCena: n(x.cennikovaCena),
    rabat: n(x.rabat),
    zapocitana: x.zapocitana,
    vazba: x.vazba,
    udaje: x.udaje,
  }
}

describe('import ROZPOCET_VZOR_opraveny.xlsx', () => {
  it('má 18 modulov v poradí Zhrnutia a 365 položiek', () => {
    const r = opraveny.rozpocet
    expect(r.moduly.map((m) => m.kod)).toEqual(mapovanieImportu().harky.map((h) => h.kod))
    expect(r.moduly.reduce((s, m) => s + m.polozky.length, 0)).toBe(365)
    expect(r.sadzbaDph).toBe('0.23')
    expect(r.prenesenieDanovejPovinnosti).toBe(false)
    expect(Object.keys(opraveny.zdroj)).toHaveLength(365)
  })

  it.each(mapovanieImportu().harky.map((h) => [h.harok, h] as const))('hárok „%s“: každá položka = mapovanie', (_, h) => {
    const modul = opraveny.rozpocet.moduly.find((m) => m.kod === h.kod)
    expect(modul).toBeDefined()
    if (!modul) return
    expect(modul.nazov).toBe(h.nazov)
    expect(modul.skupina).toBe(h.skupina)
    expect(modul.zapnuty).toBe(true)
    expect(modul.prirazka).toBe(h.rezimCeny.prirazkaModulu ?? '0.2')
    expect(modul.sekcie.map((s) => s.nazov)).toEqual(h.sekcie.map((s) => s.nazov))
    expect(modul.polozky).toHaveLength(h.polozky.length)
    expect(modul.poznamky).toEqual((h.poznamky?.riadky ?? []).map((x) => x.text))
    expect(modul.platby).toEqual((h.platby?.riadky ?? []).map((x) => ({ podiel: x.podiel, udalost: x.udalost })))
    const text = h.termin?.text ?? null
    expect(modul.termin).toEqual({ rezim: 'dohoda', od: null, do: null, text: text === null || /dohod/i.test(text) ? '' : text })

    const pocty: Record<string, number> = {}
    for (const p of h.polozky) {
      const x = polozkaImportu(opraveny.rozpocet, h.kod, p.riadok)
      expect(skutocne(x), `${h.harok} r${p.riadok}`).toEqual(ocakavane(h.kod, p))
      expect(opraveny.zdroj[x.id]).toEqual({ harok: h.harok, riadok: p.riadok })
      pocty[x.rezim] = (pocty[x.rezim] ?? 0) + 1

      // interná poznámka: Excel + pri oprave chybného vzorca (E2) vysvetlenie
      if (p.excelRezimZoVzorca) {
        expect(x.internaPoznamka, `${h.harok} r${p.riadok}`).toMatch(/^Chyba vzorca v Exceli: I29 =H29\*C30 odkazuje na riadok 30\./)
      } else {
        expect(x.internaPoznamka, `${h.harok} r${p.riadok}`).toBe(p.poznamkaInterna ?? '')
      }

      // engine nad importovanou položkou = uložené hodnoty Excelu
      const v = vypocitajPolozku(x, { prirazkaModulu: modul.prirazka, vymery: null })
      expect(v.bezCeny, `${h.harok} r${p.riadok} bez ceny`).toBe(p.bezCeny)
      expect(v.bezMnozstva, `${h.harok} r${p.riadok} bez množstva`).toBe(p.bezMnozstva)
      expect(v.mimoSuctu).toBe(!!p.mimoSuctuExcelu)
      const ex = p.excelHodnoty
      if (!v.bezCeny && !p.excelRezimZoVzorca) {
        expect(blizko(v.predajMj as Cislo, ex.predajMj as Cislo, '1e-9'), `${h.harok} r${p.riadok} predaj MJ`).toBe(true)
        expect(blizko(v.nakupMj as Cislo, ex.nakupMj ?? '0', '1e-9'), `${h.harok} r${p.riadok} nákup MJ`).toBe(true)
      }
      if (v.nakup !== null && v.predaj !== null) {
        expect(blizko(v.nakup, ex.nakupCelkom as Cislo, '1e-6'), `${h.harok} r${p.riadok} nákup celkom`).toBe(true)
        expect(blizko(v.predaj, ex.predajCelkom as Cislo, '1e-6'), `${h.harok} r${p.riadok} predaj celkom`).toBe(true)
      }
    }
    expect(pocty).toEqual(h.rezimCeny.pocty)
  })

  it('súčty každého modulu = Zhrnutie (excel-sucty.json) na cent', () => {
    const z = vypocitajZakazku(opraveny.rozpocet)
    for (const m of zlateSucty().moduly) {
      const v = z.moduly[m.kod]
      expect(v, m.kod).toBeDefined()
      expect([v?.naklad.zaokruhlene, v?.predaj.zaokruhlene, v?.zisk.zaokruhlene], m.kod).toEqual([m.naklad, m.predaj, m.zisk])
      expect([v?.naklad.presne, v?.predaj.presne], m.kod).toEqual([n(m.nakladNezaokruhleny), n(m.predajNezaokruhleny)])
      expect([v?.bezCeny, v?.bezMnozstva, v?.mimoSuctu], m.kod).toEqual([m.bezCeny, m.bezMnozstva, m.mimoSuctuExcelu.length])
    }
  })

  it('súčty modulov a zákazky = uložené hodnoty priamo v hárku Zhrnutie (C predaj, D náklad, E zisk; C30–C32, E30)', () => {
    const zhrnutie = zosit.harok('Zhrnutie')
    if (!zhrnutie) throw new Error('chýba Zhrnutie')
    const bunka = (stlpec: string, riadok: number) => {
      const v = zhrnutie.bunka(stlpec, riadok).hodnota
      if (typeof v !== 'number') throw new Error(`Zhrnutie!${stlpec}${riadok} nie je číslo`)
      return new Decimal(String(v)).toFixed(2, Decimal.ROUND_HALF_UP)
    }
    const z = vypocitajZakazku(opraveny.rozpocet)
    for (const m of zlateSucty().moduly) {
      const v = z.moduly[m.kod]
      const r = (m as { zhrnutieRiadok?: number }).zhrnutieRiadok as number
      expect([v?.predaj.zaokruhlene, v?.naklad.zaokruhlene, v?.zisk.zaokruhlene], `${m.kod} (Zhrnutie riadok ${r})`).toEqual([
        bunka('C', r),
        bunka('D', r),
        bunka('E', r),
      ])
    }
    expect([z.predaj.zaokruhlene, z.dph.dph, z.dph.sDph, z.zisk.zaokruhlene, z.naklad.zaokruhlene]).toEqual([
      bunka('C', 30),
      bunka('C', 31),
      bunka('C', 32),
      bunka('E', 30),
      bunka('D', 30),
    ])
    expect(z.bezRezie.predaj.zaokruhlene).toBe(bunka('C', 23))
  })

  it('súčty zákazky = Zhrnutie (66 131,21 / 15 210,18 / 81 341,39 €, zisk 10 659,20 €)', () => {
    const z = vypocitajZakazku(opraveny.rozpocet)
    const g = zlateSucty().zakazka
    expect(z.predaj.zaokruhlene).toBe(g.bezDph)
    expect(z.dph.dph).toBe(g.dph)
    expect(z.dph.sDph).toBe(g.sDph)
    expect(z.zisk.zaokruhlene).toBe(g.zisk)
    expect(z.naklad.zaokruhlene).toBe(g.naklad)
    expect(z.rezia.predaj.zaokruhlene).toBe(g.rezia.predaj)
    expect(z.bezRezie.predaj.zaokruhlene).toBe(g.bezRezie.bezDph)
  })

  it('problémy: žiadna chyba, presne očakávané varovania (E1 mimo súčtu, E2 vzorec, nezaradené texty)', () => {
    const p = opraveny.problemy
    expect(p.filter((x) => x.zavaznost === 'chyba')).toEqual([])
    const varovania = p.filter((x) => x.zavaznost === 'varovanie').map((x) => `${x.harok}!${x.bunka} ${x.kod}`)
    expect(varovania).toEqual([
      'Elektroinštalácia!I29 chybnyVzorecRiadka',
      'Elektroinštalácia!B104 nezaradenyText',
      'Elektroinštalácia!B105 nezaradenyText',
      'Bateria_sanita_dlažba!B35 mimoSuctu',
      'Bateria_sanita_dlažba!B41 mimoSuctu',
      'Bateria_sanita_dlažba!B42 mimoSuctu',
      'Bateria_sanita_dlažba!B43 mimoSuctu',
      'Bateria_sanita_dlažba!B44 mimoSuctu',
      'Bateria_sanita_dlažba!B45 mimoSuctu',
    ])
    const baterie = (bunka: string) => p.find((x) => x.harok === 'Bateria_sanita_dlažba' && x.bunka === bunka)
    expect(baterie('B41')?.text).toContain('súčet sekcie „Vaňa / Batéria“ K37 chýba v K76 =SUM(K3+K15+K26+K47+K58+K69)')
    expect(baterie('B35')?.text).toContain('riadok 35 nie je v súčte sekcie K26 =SUM(K30:K34)')
    // informácie
    const info = (kod: string) => p.filter((x) => x.zavaznost === 'info' && x.kod === kod)
    expect(info('nulovaCena')).toHaveLength(45)
    expect(info('chybaMj').map((x) => `${x.harok}!${x.bunka}`)).toHaveLength(46)
    expect(info('odkazNaInyRiadok').map((x) => x.bunka)).toEqual(['I28', 'I38'])
    expect(info('prirazkaZParametra').map((x) => x.harok)).toEqual(['Podlaha', 'Čalúnenie'])
    expect(info('nezaradenyText').map((x) => x.text)).toEqual([
      'Text v hárku Zhrnutie sa neimportuje (nie je pri ňom cena): „upratovanie“.',
      'Text v hárku Zhrnutie sa neimportuje (nie je pri ňom cena): „dovoz materiálu“.',
      'Text v hárku Zhrnutie sa neimportuje (nie je pri ňom cena): „vynáška“.',
      'Text v hárku Zhrnutie sa neimportuje (nie je pri ňom cena): „kľúče - výroba“.',
    ])
    expect(info('nepouzityHarok').map((x) => x.harok)).toEqual(['Opravy'])
    expect(info('skryteRiadky')).toEqual([
      expect.objectContaining({ harok: 'Stavba_materiál', text: 'Riadky 15–48, 54–57, 63, 69–74 sú v Exceli skryté – položky sa importovali.' }),
    ])
    expect(info('dvojitySucet').map((x) => `${x.harok}!${x.bunka}`)).toEqual(['Stavba_materiál!G76'])
    expect(info('bezTerminu').map((x) => `${x.harok}!${x.bunka}`)).toEqual(['Stavba_materiál!B83'])
    expect(p.filter((x) => x.kod === 'rozdielRiadku' || x.kod === 'rozdielSuctu')).toEqual([])
  })

  it('prehľad hárkov pre náhľad', () => {
    expect(opraveny.prehlad).toHaveLength(18)
    expect(opraveny.prehlad.find((x) => x.kod === 'svietidla')).toMatchObject({ harok: 'Svietidlá ', pocetPoloziek: 11 })
  })

  it('Stavba = stavba.seed.json (51 položiek, 9 sekcií, predmet orezaný, ceny, dodávateľ, poznámka)', () => {
    const seed = seedStavby()
    const stavba = opraveny.rozpocet.moduly.find((m) => m.kod === 'stavba-praca')
    expect(stavba?.sekcie.map((s) => s.nazov)).toEqual(seed.sekcie.map((s) => s.nazov))
    const zoSeedu = seed.sekcie.flatMap((s, i) =>
      s.polozky.map((p) => ({
        id: idPolozky('stavba-praca', p.riadok),
        sekciaId: idSekcie('stavba-praca', i + 1),
        predmet: p.predmet,
        mnozstvo: n(String(p.mnozstvo)),
        mj: p.mj,
        vykres: p.vykres ?? '',
        nakupMj: p.nakup_cena_mj === null ? null : n(String(p.nakup_cena_mj)),
        dodavatel: p.dodavatel ?? '',
        internaPoznamka: p.poznamka ?? '',
        rezim: 'inherit',
      })),
    )
    const zImportu = (stavba?.polozky ?? []).map((p) => ({
      id: p.id,
      sekciaId: p.sekciaId,
      predmet: p.predmet,
      mnozstvo: n(p.mnozstvo),
      mj: p.mj,
      vykres: p.vykres,
      nakupMj: n(p.nakupMj),
      dodavatel: p.dodavatel,
      internaPoznamka: p.internaPoznamka,
      rezim: p.rezim,
    }))
    expect(zImportu).toEqual(zoSeedu)
    expect(stavba?.platby).toEqual(seed.platobne_podmienky.map((p) => ({ podiel: String(p.podiel), udalost: p.udalost })))
    expect(stavba?.prirazka).toBe('0.2')
  })
})

describe('import pôvodného ROZPOCET_VZOR.xlsx', () => {
  it('nahlási „text v číselnom poli“ v Mobiliári (C23 „3,426 2,934“) a položku nechá bez množstva', () => {
    const chyby = povodny.problemy.filter((x) => x.zavaznost === 'chyba')
    expect(chyby).toEqual([
      {
        harok: 'Mobiliár',
        bunka: 'C23',
        zavaznost: 'chyba',
        kod: 'textVCiselnomPoli',
        text: expect.stringMatching(/^Text v číselnom poli \(množstvo\): „3,426\s+2,934“/),
        polozkaId: 'mobiliar-r23',
      },
    ])
    expect(polozkaImportu(povodny.rozpocet, 'mobiliar', 23).mnozstvo).toBeNull()
  })

  it('bez sadzby DPH v Zhrnutí použije 23 % a upozorní; rozdiely voči Excelu sú v problémoch', () => {
    expect(povodny.rozpocet.sadzbaDph).toBe('0.23')
    expect(povodny.problemy.find((x) => x.kod === 'sadzbaDph')?.text).toBe(
      `Sadzba DPH v Zhrnutie!H3 chýba alebo nie je číslo od 0 do 1 – použitá sadzba 23,0${NB}%.`,
    )
    expect(povodny.problemy.filter((x) => x.kod === 'rozdielSuctu').map((x) => `${x.harok}!${x.bunka}`)).toEqual([
      'Mobiliár!K30',
      'Mobiliár!M30',
    ])
    expect(povodny.problemy.some((x) => x.harok === 'Opravy')).toBe(false)
  })
})
