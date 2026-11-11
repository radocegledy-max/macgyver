/**
 * Spätný výpočet prirážky modulu pre cieľový predaj alebo zisk (Handoff: príkaz „zaokrúhli predaj na X“):
 *   nová prirážka = (X − predaj položiek s vlastnou cenou) / náklad zdedených položiek − 1.
 * Cieľový zisk Z sa prevedie na predaj X = Z + náklad modulu (náklad od prirážky nezávisí).
 * Prirážka sa vracia na 10 desatinných miest (ANALYZA §3), aby predaj vyšiel presne na cent.
 */
import type { Desatinne } from './desatinne'
import { cislo, d, D, JEDNA, NULA, suma } from './desatinne'
import { eur, pct2 } from './format'
import { vypocet } from './polozka'
import type { Cislo, Modul, Suma, VyhodnoteneVymery } from './typy'

export type Ciel = { typ: 'predaj' | 'zisk'; hodnota: Cislo }

export type VysledokCiela =
  | {
      ok: true
      /** nová prirážka modulu (10 desatinných miest) */
      prirazka: Cislo
      /** predaj a zisk modulu s novou prirážkou */
      predaj: Suma
      zisk: Suma
      /** cieľový predaj (pri cieli zisku = zisk + náklad) */
      cielovyPredaj: Cislo
      nakladZdedenych: Cislo
      predajOstatnych: Cislo
      /** počet položiek s vlastnou cenou (own, fixed, list), ktoré sa nemenia */
      pocetOstatnych: number
    }
  | { ok: false; chyba: { kod: 'ziadneZdedene' | 'zapornaPrirazka'; sprava: string } }

export function prirazkaPreCiel(modul: Modul, ciel: Ciel, kontext: { vymery: VyhodnoteneVymery | null }): VysledokCiela {
  const prirazka = d(modul.prirazka)
  let zdedene: Desatinne = NULA
  let ostatne: Desatinne = NULA
  let naklad: Desatinne = NULA
  let pocetOstatnych = 0
  for (const p of modul.polozky) {
    const { riadok } = vypocet(p, prirazka, kontext.vymery)
    if (!riadok) continue
    naklad = naklad.plus(riadok.nakup)
    if (p.rezim === 'inherit') {
      zdedene = zdedene.plus(riadok.nakup)
    } else {
      ostatne = ostatne.plus(riadok.predaj)
      pocetOstatnych++
    }
  }
  const x = ciel.typ === 'predaj' ? d(ciel.hodnota) : d(ciel.hodnota).plus(naklad)
  if (zdedene.lte(0)) {
    return {
      ok: false,
      chyba: {
        kod: 'ziadneZdedene',
        sprava: 'V module nie je žiadna nacenená položka so zdedenou prirážkou – cieľ sa nedá dosiahnuť zmenou prirážky.',
      },
    }
  }
  const nova = x.minus(ostatne).div(zdedene).minus(JEDNA)
  if (nova.lt(0)) {
    return {
      ok: false,
      chyba: {
        kod: 'zapornaPrirazka',
        sprava: `Cieľ by vyžadoval zápornú prirážku (${pct2(nova)}). Pri nulovej prirážke je predaj modulu ${eur(zdedene.plus(ostatne))}.`,
      },
    }
  }
  const nova10 = nova.toDecimalPlaces(10, D.ROUND_HALF_UP)
  const predaj = zdedene.times(JEDNA.plus(nova10)).plus(ostatne)
  return {
    ok: true,
    prirazka: cislo(nova10),
    predaj: suma(predaj),
    zisk: suma(predaj.minus(naklad)),
    cielovyPredaj: cislo(x),
    nakladZdedenych: cislo(zdedene),
    predajOstatnych: cislo(ostatne),
    pocetOstatnych,
  }
}
