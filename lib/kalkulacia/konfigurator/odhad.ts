/**
 * Odhad ceny hypotetických volieb (odporúčanie „K búraniu sa hodí kontajner · 230,40 €“, cena rýchleho štartu,
 * „od 42,00 € / m²“, náhľad v Správe): generátor → položky → engine (`vypocitajModul`) s prirážkou modulu.
 * Rozhranie ani generátor tak nepočítajú peniaze samy.
 *
 * Zlúčené riadky (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.4): suma modulu a počet položiek sú zo zlúčených riadkov,
 * sumy dlaždíc, výskytov a krokov z ich častí (`castiRiadkov` – druhý výpočet enginu nad časťami).
 */
import { vypocitajModul, sucetRiadkov } from '../modul'
import type { Cislo, Modul, Suma, VysledokModulu } from '../typy'
import { generujModul, polozkaZRiadku, type VstupGenerovania } from './generuj'
import type { GenerovanyRiadok, VysledokGenerovania } from './typy'
import { castiRiadkov } from './zlucenie'

export type OdhadVolieb = {
  generovanie: VysledokGenerovania
  /** výsledok enginu nad generovanými riadkami (id položky = `konfigKluc`) */
  modul: VysledokModulu
  /** suma modulu bez DPH */
  predaj: Suma
  naklad: Suma
  pocetRiadkov: number
  bezCeny: number
  /** suma riadkov dlaždice (pri zlúčených riadkoch z ich častí) */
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
  const kontext = { vymery: null, sadzbaDph: vstup.sadzbaDph ?? '0' }
  const modul = vypocitajModul(modulZGenerovania(generovanie, vstup.prirazka), kontext)
  // sumy vecí a krokov z častí zlúčených riadkov (bez zlúčenia tie isté riadky a ten istý výsledok enginu)
  const zlucene = generovanie.riadky.some((r) => r.zlozenie !== undefined)
  const casti: GenerovanyRiadok[] = zlucene ? castiRiadkov(generovanie) : generovanie.riadky
  const modulCasti = zlucene ? vypocitajModul(modulZGenerovania({ ...generovanie, riadky: casti }, vstup.prirazka), kontext) : modul
  const skupiny = (kluc: (r: GenerovanyRiadok) => string) => {
    const ids = new Map<string, string[]>()
    for (const r of casti) ids.set(kluc(r), [...(ids.get(kluc(r)) ?? []), r.konfigKluc])
    return Object.fromEntries([...ids].map(([k, v]) => [k, sucetRiadkov(v, modulCasti)]))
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
