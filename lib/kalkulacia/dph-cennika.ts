/**
 * Cenníková cena zadaná s DPH (kolo k25, R1).
 *
 * Cenník aplikácie je bez DPH – DPH pridá až ponuka a všetky výpočty rátajú s cenou bez DPH. Kto má cenník dodávateľa
 * s DPH („Baumit Estrich 4,10 € s DPH“), zadá cenu s DPH a uloží sa cena ÷ (1 + sadzba DPH z Nastavení) na presnosť
 * cenníka (4 desatinné miesta, ROUND_HALF_UP – ako stĺpce cien v DB): 4,10 € pri 23 % = 3,3333 €. Pri zmene sadzby sa
 * uložené ceny neprepočítavajú – uložená je cena bez DPH.
 */
import { cislo, d, D, JEDNA } from './desatinne'
import type { CisloVstup } from './desatinne'
import type { Cislo } from './typy'

/** Desatinné miesta ceny v cenníku (`numeric(14, 4)`, rovnako ako `PRAVIDLA_CISEL.cena` v lib/operacie). */
export const MIEST_CENY_CENNIKA = 4

/** Deliteľ ceny s DPH: 1 + sadzba („0.23“ → „1.23“) – aj na zobrazenie („÷ 1,23“). */
export function delitelDph(sadzbaDph: CisloVstup): Cislo {
  return cislo(JEDNA.plus(d(sadzbaDph)))
}

/** Cena bez DPH z ceny s DPH: cena ÷ (1 + sadzba), zaokrúhlená na presnosť cenníka. Sadzba je podiel („0.23“). */
export function cenaBezDph(cenaSDph: CisloVstup, sadzbaDph: CisloVstup): Cislo {
  return cislo(d(cenaSDph).div(delitelDph(sadzbaDph)).toDecimalPlaces(MIEST_CENY_CENNIKA, D.ROUND_HALF_UP))
}

/** To isté pre voliteľnú cenu: bez ceny (null) ostane null. */
export function cenaBezDphN(cenaSDph: Cislo | null, sadzbaDph: CisloVstup): Cislo | null {
  return cenaSDph === null ? null : cenaBezDph(cenaSDph, sadzbaDph)
}
