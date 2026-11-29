/**
 * Odhad sumy s rozptylom (plán sprievodcu nového rozpočtu): stred zo súčtu úvodných položiek pri odhadnutých
 * výmerách, spodok a vrch pri výmerách × 0,9 a × 1,15, rozšírené na najmenší rozptyl (položky s pevným množstvom sú
 * tiež iba odhad). Počíta sa z častí po konfigurátoroch (nezaokrúhlené predaje bez DPH z `vypocitajZakazku`) – zákazka
 * je súčet zapnutých konfigurátorov, takže odhad pre iný výber konfigurátorov je súčet ich častí (kolo k20 B1:
 * vypnutie konfigurátora v pláne odhad zmení hneď, bez nového výpočtu rozpočtu).
 */
import { centy, cislo, d, JEDNA, NULA, STO } from './desatinne'
import { vypocitajDph } from './dph'
import type { Cislo } from './typy'

/** Nezaokrúhlený predaj bez DPH jedného konfigurátora pri odhadnutých, menších (× 0,9) a väčších (× 1,15) výmerách. */
export type CastOdhadu = { stred: Cislo; spodok: Cislo; vrch: Cislo }

export type OdhadSumy = {
  /** stred bez DPH (na centy) */
  bezDph: Cislo
  /** stred s DPH (na centy) */
  sDph: Cislo
  /** ± v percentách na jedno desatinné miesto („12.5“) */
  rozptylPercent: Cislo
  min: Cislo
  max: Cislo
}

/**
 * Odhad zo súčtu častí: stred = základ a suma s DPH súčtu (`vypocitajDph` – ako zákazka), spodok a vrch na centy,
 * rozšírené na `minRozptylPercent` okolo stredu; rozptyl = polovica rozpätia voči stredu. Bez častí (alebo so
 * stredom 0) nulový odhad bez rozptylu.
 */
export function odhadZCasti(casti: readonly CastOdhadu[], sadzbaDph: Cislo, minRozptylPercent: Cislo): OdhadSumy {
  const sucet = (k: keyof CastOdhadu) => casti.reduce((s, c) => s.plus(d(c[k])), NULA)
  const stred = vypocitajDph(sucet('stred'), sadzbaDph)
  const s = d(stred.zaklad)
  let min = d(centy(sucet('spodok')))
  let max = d(centy(sucet('vrch')))
  const minimalny = d(minRozptylPercent).div(STO)
  if (s.gt(0)) {
    if (min.gt(s.times(JEDNA.minus(minimalny)))) min = s.times(JEDNA.minus(minimalny))
    if (max.lt(s.times(JEDNA.plus(minimalny)))) max = s.times(JEDNA.plus(minimalny))
  }
  const rozptyl = s.gt(0) ? max.minus(min).div(2).div(s).times(STO).toDecimalPlaces(1) : NULA
  return {
    bezDph: stred.zaklad,
    sDph: stred.sDph,
    rozptylPercent: cislo(rozptyl),
    min: cislo(min.toDecimalPlaces(2)),
    max: cislo(max.toDecimalPlaces(2)),
  }
}

/** Odhad s DPH voči rozpočtu klienta: nad (o viac ako 5 %), pod (o viac ako 15 %), inak v rozpočte; bez rozpočtu null. */
export function porovnanieSRozpoctom(sDph: Cislo, rozpocetKlienta: Cislo | null): 'nad' | 'v-rozpocte' | 'pod' | null {
  if (rozpocetKlienta === null) return null
  const s = d(sDph)
  const r = d(rozpocetKlienta)
  if (s.gt(r.times('1.05'))) return 'nad'
  return s.lt(r.times('0.85')) ? 'pod' : 'v-rozpocte'
}
