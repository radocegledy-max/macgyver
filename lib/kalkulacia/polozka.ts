/**
 * Výpočet jednej položky (Handoff sekcia 2, ANALYZA R7):
 * - množstvo = hodnota výmery pri aktívnej väzbe, inak vlastné množstvo;
 * - predaj / MJ: inherit = nákup × (1 + prirážka modulu) · own = nákup × (1 + vlastná prirážka) ·
 *   fixed = pevná cena · list = cenníková cena, nákup = cenník × (1 − rabat);
 * - riadok = množstvo × cena bez zaokrúhlenia;
 * - bez ceny (chýba nákup alebo predaj) a mimo súčtu do súčtov nevstupuje.
 */
import type { Desatinne } from './desatinne'
import { cisloN, d, dn, JEDNA, podiel } from './desatinne'
import type { ChybaVazby, Cislo, Polozka, VyhodnoteneVymery, VysledokPolozky } from './typy'

export type KontextPolozky = {
  /** prirážka modulu pre režim inherit */
  prirazkaModulu: Cislo
  /** vyhodnotené výmery zákazky (`vyhodnotVymery`); bez výmer `null` */
  vymery: VyhodnoteneVymery | null
}

type Ceny = { nakupMj: Desatinne | null; predajMj: Desatinne | null; pouzitaPrirazka: Desatinne | null }

function ceny(p: Polozka, prirazkaModulu: Desatinne): Ceny {
  const nakup = dn(p.nakupMj)
  switch (p.rezim) {
    case 'inherit':
      return { nakupMj: nakup, predajMj: nakup && nakup.times(JEDNA.plus(prirazkaModulu)), pouzitaPrirazka: prirazkaModulu }
    case 'own': {
      const vlastna = dn(p.vlastnaPrirazka)
      return { nakupMj: nakup, predajMj: nakup && vlastna && nakup.times(JEDNA.plus(vlastna)), pouzitaPrirazka: vlastna }
    }
    case 'fixed':
      return { nakupMj: nakup, predajMj: dn(p.pevnaCena), pouzitaPrirazka: null }
    case 'list': {
      const cennik = dn(p.cennikovaCena)
      const rabat = d(p.rabat ?? '0')
      return { nakupMj: cennik && cennik.times(JEDNA.minus(rabat)), predajMj: cennik, pouzitaPrirazka: null }
    }
  }
}

function mnozstvo(p: Polozka, vymery: VyhodnoteneVymery | null): { q: Desatinne | null; chybaVazby: ChybaVazby | null } {
  if (p.vazba === null || p.vazbaPrerusena) return { q: dn(p.mnozstvo), chybaVazby: null }
  const kod = p.vazba
  const v = vymery?.vymery[kod]
  if (!v) {
    return { q: null, chybaVazby: { kod: 'vazbaNeexistuje', vymera: kod, sprava: `Väzba na neexistujúcu výmeru „${kod}“.` } }
  }
  if (v.chyba) {
    const sprava = `Výmera „${kod}“, na ktorú je množstvo naviazané, sa nedá vyhodnotiť: ${v.chyba.sprava}`
    return { q: null, chybaVazby: { kod: 'chybaVymery', vymera: kod, sprava } }
  }
  return { q: dn(v.hodnota), chybaVazby: null }
}

/** Interný výpočet: výsledok položky a riadok v Decimal pre súčty (null, ak do súčtov nevstupuje). */
export function vypocet(
  polozka: Polozka,
  prirazkaModulu: Desatinne,
  vymery: VyhodnoteneVymery | null,
): { vysledok: VysledokPolozky; riadok: { nakup: Desatinne; predaj: Desatinne } | null } {
  const { q, chybaVazby } = mnozstvo(polozka, vymery)
  const c = ceny(polozka, prirazkaModulu)
  const nakup = c.nakupMj && q && q.times(c.nakupMj)
  const predaj = c.predajMj && q && q.times(c.predajMj)
  const rozdielMj = c.nakupMj && c.predajMj && c.predajMj.minus(c.nakupMj)
  const bezCeny = rozdielMj === null
  const vSucte = nakup !== null && predaj !== null && polozka.zapocitana
  const vysledok: VysledokPolozky = {
    id: polozka.id,
    mnozstvo: cisloN(q),
    naviazana: polozka.vazba !== null && !polozka.vazbaPrerusena,
    chybaVazby,
    nakupMj: cisloN(c.nakupMj),
    predajMj: cisloN(c.predajMj),
    pouzitaPrirazka: cisloN(c.pouzitaPrirazka),
    nakup: cisloN(nakup),
    predaj: cisloN(predaj),
    zisk: cisloN(nakup && predaj && predaj.minus(nakup)),
    prirazka: rozdielMj && podiel(rozdielMj, c.nakupMj as Desatinne),
    marza: rozdielMj && podiel(rozdielMj, c.predajMj as Desatinne),
    bezCeny,
    bezMnozstva: q === null,
    mimoSuctu: !polozka.zapocitana,
    vSucte,
  }
  return { vysledok, riadok: vSucte ? { nakup: nakup as Desatinne, predaj: predaj as Desatinne } : null }
}

/** Výsledok jednej položky (množstvo, ceny MJ, riadok bez zaokrúhlenia, zisk, efektívna prirážka a stavy). */
export function vypocitajPolozku(polozka: Polozka, kontext: KontextPolozky): VysledokPolozky {
  return vypocet(polozka, d(kontext.prirazkaModulu), kontext.vymery).vysledok
}
