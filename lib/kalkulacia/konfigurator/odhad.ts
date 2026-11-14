/**
 * Odhad ceny hypotetických volieb (odporúčanie „K búraniu sa hodí kontajner · 230,40 €“, cena rýchleho štartu,
 * „od 42,00 € / m²“, náhľad v Správe): generátor → položky → engine (`vypocitajModul`) s prirážkou modulu.
 * Rozhranie ani generátor tak nepočítajú peniaze samy.
 */
import { vypocitajModul, sucetRiadkov } from '../modul'
import type { Cislo, Modul, Suma, VysledokModulu } from '../typy'
import { generujModul, polozkaZRiadku, type VstupGenerovania } from './generuj'
import type { VysledokGenerovania } from './typy'

export type OdhadVolieb = {
  generovanie: VysledokGenerovania
  /** výsledok enginu nad generovanými riadkami (id položky = `konfigKluc`) */
  modul: VysledokModulu
  /** suma modulu bez DPH */
  predaj: Suma
  naklad: Suma
  pocetRiadkov: number
  bezCeny: number
  /** suma riadkov dlaždice */
  dlazdice: Record<string, Suma>
  /** suma riadkov výskytu */
  vyskyty: Record<string, Suma>
  /** suma riadkov kroku */
  kroky: Record<string, Suma>
}

/** Modul z generovaných riadkov (id = `konfigKluc`, jedna sekcia, poradie generátora). */
export function modulZGenerovania(generovanie: VysledokGenerovania, prirazka: Cislo, kod = 'odhad'): Modul {
  return {
    kod,
    poradie: 1,
    nazov: kod,
    skupina: 'stavba',
    zapnuty: true,
    prirazka,
    sekcie: [{ id: 's', nazov: '', poradie: 1 }],
    polozky: generovanie.riadky.map((r, i) => polozkaZRiadku(r, { id: r.konfigKluc, sekciaId: 's', poradie: i + 1 })),
    poznamky: [],
    termin: { rezim: 'dohoda', od: null, do: null, text: '' },
    platby: [],
    konfig: null,
  }
}

/** Odhad sumy volieb pri prirážke modulu (generátor + engine). */
export function odhadVolieb(vstup: VstupGenerovania & { prirazka: Cislo; sadzbaDph?: Cislo }): OdhadVolieb {
  const generovanie = generujModul(vstup)
  const modul = vypocitajModul(modulZGenerovania(generovanie, vstup.prirazka), { vymery: null, sadzbaDph: vstup.sadzbaDph ?? '0' })
  const skupiny = (kluc: (r: VysledokGenerovania['riadky'][number]) => string) => {
    const ids = new Map<string, string[]>()
    for (const r of generovanie.riadky) ids.set(kluc(r), [...(ids.get(kluc(r)) ?? []), r.konfigKluc])
    return Object.fromEntries([...ids].map(([k, v]) => [k, sucetRiadkov(v, modul)]))
  }
  return {
    generovanie,
    modul,
    predaj: modul.predaj,
    naklad: modul.naklad,
    pocetRiadkov: modul.pocetPoloziek,
    bezCeny: modul.bezCeny,
    dlazdice: skupiny((r) => r.dlazdica),
    vyskyty: skupiny((r) => r.vyskyt),
    kroky: skupiny((r) => r.krok),
  }
}
