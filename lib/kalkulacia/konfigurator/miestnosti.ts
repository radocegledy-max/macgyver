/**
 * Veličiny miestností (docs/KONFIGURATOR-DYNAMICKY.md §3.2): podlaha, strop, obvod, steny, obvod bez dverí, obklad
 * stien a jedna stena. Každá veličina jednej miestnosti sa zaokrúhli na 2 desatinné miesta ROUND_HALF_UP (ako `r2`
 * v ukážke); odvodené veličiny počítajú zo zaokrúhleného obvodu. Miestnosť bez dĺžky alebo šírky prispeje nulou.
 */
import type { Desatinne } from '../desatinne'
import { cislo, d, D, NULA } from '../desatinne'
import type { Cislo, Miestnost, VypocetMiestnosti } from '../typy'
import type { VelicinaMiestnosti, VelicinyMiestnosti } from './typy'

/** Predvolené konštanty výpočtu plôch (rovnaké ako predvolená hodnota stĺpcov `vypocet_miestnosti`, migrácia 0013). */
export const VYCHODZI_VYPOCET_MIESTNOSTI: VypocetMiestnosti = {
  plochaDveri: '1.6',
  plochaOkna: '1.8',
  sirkaDveri: '0.8',
  vyskaDveri: '2',
  vyskaMiestnosti: '2.6',
}

/** Zaokrúhlenie na 2 desatinné miesta ROUND_HALF_UP (veličiny miestností, ručné množstvá). */
export function r2(x: Desatinne): Desatinne {
  return x.toDecimalPlaces(2, D.ROUND_HALF_UP)
}

const max0 = (x: Desatinne) => (x.isNeg() ? NULA : x)

/** Výška miestnosti: vlastná, inak predvolená z konštánt verzie. */
export function vyskaMiestnosti(m: Pick<Miestnost, 'vyska'>, vypocet: VypocetMiestnosti): Cislo {
  return cislo(d(m.vyska ?? vypocet.vyskaMiestnosti))
}

/** Veličiny jednej miestnosti (každá na 2 desatinné miesta). */
export function velicinyMiestnosti(m: Miestnost, vypocet: VypocetMiestnosti): VelicinyMiestnosti {
  const vyska = d(vyskaMiestnosti(m, vypocet))
  const zaklad = { kod: m.kod, nazov: m.nazov, vyska: cislo(vyska), dvere: m.dvere, okna: m.okna, znacky: [...m.znacky] }
  if (m.dlzka === null || m.sirka === null) {
    return { ...zaklad, chybaRozmer: true, podlaha: '0', strop: '0', obvod: '0', steny: '0', obvodBezDveri: '0' }
  }
  const dl = d(m.dlzka)
  const si = d(m.sirka)
  const podlaha = r2(dl.times(si))
  const obvod = r2(dl.plus(si).times(2))
  const steny = r2(max0(obvod.times(vyska).minus(d(vypocet.plochaDveri).times(m.dvere)).minus(d(vypocet.plochaOkna).times(m.okna))))
  const obvodBezDveri = r2(max0(obvod.minus(d(vypocet.sirkaDveri).times(m.dvere))))
  return {
    ...zaklad,
    chybaRozmer: false,
    podlaha: cislo(podlaha),
    strop: cislo(podlaha),
    obvod: cislo(obvod),
    steny: cislo(steny),
    obvodBezDveri: cislo(obvodBezDveri),
  }
}

/** Doplňujúce vstupy veličín obkladStien (výška obkladu; null = po strop) a jednaStena (dĺžka steny). */
export type VstupVeliciny = { vyskaObkladu?: Cislo | null; dlzkaSteny?: Cislo | null }

/** Hodnota veličiny jednej miestnosti (2 desatinné miesta). */
export function hodnotaVeliciny(
  v: VelicinyMiestnosti,
  velicina: VelicinaMiestnosti,
  vypocet: VypocetMiestnosti,
  vstup: VstupVeliciny = {},
): Desatinne {
  switch (velicina) {
    case 'podlaha':
    case 'strop':
    case 'obvod':
    case 'steny':
    case 'obvodBezDveri':
      return d(v[velicina])
    case 'obkladStien': {
      if (v.chybaRozmer) return NULA
      const h = d(vstup.vyskaObkladu ?? v.vyska)
      const hDveri = D.min(h, d(vypocet.vyskaDveri))
      return r2(max0(d(v.obvod).times(h).minus(d(vypocet.sirkaDveri).times(hDveri).times(v.dvere))))
    }
    case 'jednaStena': {
      if (v.chybaRozmer) return NULA
      const stena = r2(d(vstup.dlzkaSteny ?? '0').times(d(v.vyska)))
      return D.min(d(v.steny), stena)
    }
  }
}

/**
 * Kódy miestností odvodeného množstva (docs/KONFIGURATOR-PODLAHA.md §3.1): zjednotenie kódov výskytov v poradí
 * miestností verzie (`poradie` – kód mimo verzie sa vynechá), bez duplicít a bez vynechaných kódov (`Vyskyt.vynechane`).
 */
export function kodyOdvodene(vyskyty: readonly { kody: readonly string[] }[], poradie: ReadonlyMap<string, number>, vynechane: readonly string[] = []): string[] {
  const out: string[] = []
  const bez = new Set(vynechane)
  for (const v of vyskyty) for (const kod of v.kody) if (poradie.has(kod) && !bez.has(kod) && !out.includes(kod)) out.push(kod)
  return out.sort((a, b) => (poradie.get(a) as number) - (poradie.get(b) as number))
}

/**
 * Najčastejšia výška miestností (predvolená výška priečky). Pri zhode vyhrá výška, ktorá sa objavila skôr;
 * bez miestností predvolená výška z konštánt.
 */
export function najcastejsiaVyska(miestnosti: readonly Miestnost[], vypocet: VypocetMiestnosti): Cislo {
  const pocty = new Map<string, number>()
  for (const m of miestnosti) {
    const h = vyskaMiestnosti(m, vypocet)
    pocty.set(h, (pocty.get(h) ?? 0) + 1)
  }
  let najlepsia: string | null = null
  let pocet = 0
  for (const [h, n] of pocty) {
    if (n > pocet) {
      najlepsia = h
      pocet = n
    }
  }
  return najlepsia ?? cislo(d(vypocet.vyskaMiestnosti))
}

/** Súčty veličín cez miestnosti (podlaha, steny, strop, obvod) – tichý výpočet v kroku 2. */
export function suctyMiestnosti(
  miestnosti: readonly Miestnost[],
  vypocet: VypocetMiestnosti,
): { podlaha: Cislo; steny: Cislo; strop: Cislo; obvod: Cislo; okna: number; dvere: number } {
  let podlaha = NULA
  let steny = NULA
  let obvod = NULA
  let okna = 0
  let dvere = 0
  for (const m of miestnosti) {
    const v = velicinyMiestnosti(m, vypocet)
    podlaha = podlaha.plus(v.podlaha)
    steny = steny.plus(v.steny)
    obvod = obvod.plus(v.obvod)
    okna += m.okna
    dvere += m.dvere
  }
  return { podlaha: cislo(podlaha), steny: cislo(steny), strop: cislo(podlaha), obvod: cislo(obvod), okna, dvere }
}
