/**
 * Testovacie podklady (iba pre testy): zlaté hodnoty, mapovanie importu, seed Stavby a pomocné úpravy rozpočtu.
 *
 * `rozpocetZMapovania()` zostaví rozpočet priamo z očakávaného výsledku importu v docs/analyza/excel-mapovanie.json,
 * nezávisle od importéra – zlaté testy enginu tak netestujú importér a test importéra porovnáva s tým istým JSON.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import type { Cislo, Modul, Polozka, RezimCeny, Rozpocet, Skupina } from '@/lib/kalkulacia'
import { idPolozky, idSekcie } from '@/lib/import/typy'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'

const KOREN = fileURLToPath(new URL('../../', import.meta.url))

export function cestaVRepozitari(relativna: string): string {
  return KOREN + relativna
}

export function citajSubor(relativna: string): Uint8Array {
  return new Uint8Array(readFileSync(cestaVRepozitari(relativna)))
}

function citajJson<T>(relativna: string): T {
  return JSON.parse(readFileSync(cestaVRepozitari(relativna), 'utf8')) as T
}

// ---------------------------------------------------------------------------------------------------------------
// excel-sucty.json
// ---------------------------------------------------------------------------------------------------------------

export type ModulSuctov = {
  poradie: number
  kod: string
  nazov: string
  harok: string
  skupina: Skupina
  prirazkaModulu: Cislo | null
  naklad: Cislo
  predaj: Cislo
  zisk: Cislo
  pocetPoloziek: number
  bezCeny: number
  bezMnozstva: number
  mimoSuctuExcelu: number[]
  nakladNezaokruhleny: Cislo
  predajNezaokruhleny: Cislo
  prirazkaEfektivna: Cislo | null
  dph: Cislo
  sDph: Cislo
  pocetPodlaRezimu: Partial<Record<RezimCeny, number>>
}

type ZakazkaAlternativy = { bezDph: Cislo; dph: Cislo; sDph: Cislo; zisk: Cislo }

export type SuctyJson = {
  sadzbaDph: Cislo
  moduly: ModulSuctov[]
  zakazka: {
    bezDph: Cislo
    dph: Cislo
    sDph: Cislo
    zisk: Cislo
    naklad: Cislo
    sadzba: Cislo
    bezDphNezaokruhlene: Cislo
    nakladNezaokruhleny: Cislo
    bezRezie: { bezDph: Cislo; naklad: Cislo; zisk: Cislo }
    rezia: { predaj: Cislo; naklad: Cislo; zisk: Cislo }
    prirazka: Cislo
  }
  stavba: {
    sekcie: { poradie: number; nazov: string; riadok: number; naklad: Cislo; predaj: Cislo; pocetPoloziek: number }[]
    sDph: Cislo
    dph: Cislo
    splatky: Cislo[]
    ciel9000: { prirazka: Cislo; prirazkaZobrazena: Cislo; predaj: Cislo }
  }
  alternativy: Record<
    'baterieVsetkyPolozky' | 'elektroR29PodlaVzorca' | 'oboje',
    { popis: string; modul: { naklad: Cislo; predaj: Cislo; zisk: Cislo } | null; zakazka: ZakazkaAlternativy }
  >
}

// ---------------------------------------------------------------------------------------------------------------
// excel-mapovanie.json
// ---------------------------------------------------------------------------------------------------------------

export type PolozkaMapovania = {
  riadok: number
  sekcia: number
  blok?: string
  cislo?: string
  predmet: string | null
  mnozstvo: Cislo | null
  mnozstvoVyraz?: string
  mj: string | null
  vykres?: string
  popis?: string
  miestnost?: string
  vyrobca?: string
  rozmer?: string
  kodProduktu?: string
  typ?: string
  orientacia?: string
  profesia?: string
  dodavatel?: string
  poznamkaInterna?: string
  rezim: RezimCeny
  nakupMj: Cislo | null
  nakupVyraz?: string
  vlastnaPrirazka?: Cislo
  pevnaCena?: Cislo
  predajVyraz?: string
  cennikovaCena?: Cislo
  rabat?: Cislo
  bezCeny: boolean
  bezMnozstva: boolean
  skryty?: boolean
  mimoSuctuExcelu?: boolean
  excelRezimZoVzorca?: RezimCeny
  excelHodnoty: Partial<Record<'nakupMj' | 'predajMj' | 'nakupCelkom' | 'predajCelkom', Cislo>>
  anomalie?: string[]
}

export type HarokMapovania = {
  poradie: number
  kod: string
  nazov: string
  harok: string
  skupina: Skupina
  sekcie: { riadok?: number; nazov: string; dodavatel?: string }[]
  poznamky: { riadky: { bunka: string; text: string }[] } | null
  termin: { text: string | null; rezim: string | null } | null
  platby: { riadky: { podiel: Cislo; udalost: string }[] } | null
  nezaradeneTexty: { bunka: string; text: string }[] | null
  rezimCeny: { prirazkaModulu: Cislo | null; pocty: Partial<Record<RezimCeny, number>> }
  polozky: PolozkaMapovania[]
}

export type MapovanieJson = {
  zhrnutie: { sadzbaDphHodnota: Cislo; nezaradeneTexty: { bunka: string; text: string }[] }
  harky: HarokMapovania[]
}

// ---------------------------------------------------------------------------------------------------------------
// stavba.seed.json
// ---------------------------------------------------------------------------------------------------------------

export type SeedJson = {
  poznamky: string[]
  termin_realizacie: string
  platobne_podmienky: { podiel: number; udalost: string }[]
  sekcie: {
    nazov: string
    polozky: {
      riadok: number
      predmet: string
      mnozstvo: number
      mj: string
      vykres: string | null
      nakup_cena_mj: number | null
      dodavatel: string | null
      poznamka: string | null
    }[]
  }[]
}

let sucty: SuctyJson | undefined
let mapovanie: MapovanieJson | undefined

export function zlateSucty(): SuctyJson {
  sucty ??= citajJson<SuctyJson>('docs/analyza/excel-sucty.json')
  return sucty
}

export function mapovanieImportu(): MapovanieJson {
  mapovanie ??= citajJson<MapovanieJson>('docs/analyza/excel-mapovanie.json')
  return mapovanie
}

export function seedStavby(): SeedJson {
  return citajJson<SeedJson>('docs/zdroj/stavba.seed.json')
}

// ---------------------------------------------------------------------------------------------------------------
// Rozpočet z mapovania (bez importéra)
// ---------------------------------------------------------------------------------------------------------------

const POPISNE = ['cislo', 'blok', 'popis', 'miestnost', 'vyrobca', 'rozmer', 'kodProduktu', 'typ', 'orientacia', 'profesia'] as const

export function polozkaZMapovania(kod: string, p: PolozkaMapovania, index: number): Polozka {
  const udaje: Record<string, string> = {}
  for (const k of POPISNE) {
    const v = p[k]
    if (v !== undefined) udaje[k] = v
  }
  return {
    id: idPolozky(kod, p.riadok),
    sekciaId: idSekcie(kod, p.sekcia + 1),
    poradie: index + 1,
    predmet: p.predmet ?? '',
    mj: p.mj ?? '',
    vykres: p.vykres ?? '',
    dodavatel: p.dodavatel ?? '',
    poznamka: '',
    internaPoznamka: p.poznamkaInterna ?? '',
    mnozstvo: p.mnozstvo,
    vazba: null,
    vazbaPrerusena: false,
    nakupMj: p.nakupMj,
    rezim: p.rezim,
    vlastnaPrirazka: p.vlastnaPrirazka ?? null,
    pevnaCena: p.pevnaCena ?? null,
    cennikovaCena: p.cennikovaCena ?? null,
    rabat: p.rabat ?? null,
    zapocitana: !p.mimoSuctuExcelu,
    udaje,
    katalogPolozkaId: null,
    konfigKluc: null,
  }
}

export function modulZMapovania(h: HarokMapovania, predvolenaPrirazka = '0.2'): Modul {
  return {
    kod: h.kod,
    poradie: h.poradie,
    nazov: h.nazov,
    skupina: h.skupina,
    zapnuty: true,
    prirazka: h.rezimCeny.prirazkaModulu ?? predvolenaPrirazka,
    sekcie: h.sekcie.map((s, i) => ({ id: idSekcie(h.kod, i + 1), nazov: s.nazov, poradie: i + 1 })),
    polozky: h.polozky.map((p, i) => polozkaZMapovania(h.kod, p, i)),
    poznamky: (h.poznamky?.riadky ?? []).map((r) => r.text),
    termin: { rezim: 'dohoda', od: null, do: null, text: '' },
    platby: (h.platby?.riadky ?? []).map((r) => ({ podiel: r.podiel, udalost: r.udalost })),
    konfig: null,
  }
}

export function rozpocetZMapovania(): Rozpocet {
  const m = mapovanieImportu()
  return {
    sadzbaDph: m.zhrnutie.sadzbaDphHodnota,
    prenesenieDanovejPovinnosti: false,
    vymery: [],
    miestnosti: [],
    vypocetMiestnosti: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
    moduly: m.harky.map((h) => modulZMapovania(h)),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Úpravy rozpočtu v testoch (bez mutácie vstupu)
// ---------------------------------------------------------------------------------------------------------------

export function modul(r: Rozpocet, kod: string): Modul {
  const m = r.moduly.find((x) => x.kod === kod)
  if (!m) throw new Error(`modul ${kod} neexistuje`)
  return m
}

export function polozka(r: Rozpocet, kod: string, riadok: number): Polozka {
  const p = modul(r, kod).polozky.find((x) => x.id === idPolozky(kod, riadok))
  if (!p) throw new Error(`položka ${kod} r${riadok} neexistuje`)
  return p
}

export function upravModul(r: Rozpocet, kod: string, zmena: (m: Modul) => Partial<Modul>): Rozpocet {
  modul(r, kod)
  return { ...r, moduly: r.moduly.map((m) => (m.kod === kod ? { ...m, ...zmena(m) } : m)) }
}

export function upravPolozku(r: Rozpocet, kod: string, riadok: number, zmena: Partial<Polozka>): Rozpocet {
  polozka(r, kod, riadok)
  const id = idPolozky(kod, riadok)
  return upravModul(r, kod, (m) => ({ polozky: m.polozky.map((p) => (p.id === id ? { ...p, ...zmena } : p)) }))
}

export function upravVymeru(r: Rozpocet, kod: string, hodnota: Cislo): Rozpocet {
  return { ...r, vymery: r.vymery.map((v) => (v.kod === kod ? { ...v, hodnota } : v)) }
}

/**
 * Ukážkové stavy prototypu (Main.dc.html, docs/analyza/dizajn.md §4.4): r25 prerušená väzba, r42 pevná cena 75 €,
 * r94 vlastná prirážka 20 %. Iba testovacia fixtúra – vzorová zákazka ich nemá (ANALYZA R1).
 */
export function fixturaPrototypu(vzor: Rozpocet): Rozpocet {
  let r = upravPolozku(vzor, 'stavba-praca', 25, { vazbaPrerusena: true })
  r = upravPolozku(r, 'stavba-praca', 42, { rezim: 'fixed', pevnaCena: '75' })
  return upravPolozku(r, 'stavba-praca', 94, { rezim: 'own', vlastnaPrirazka: '0.2' })
}
