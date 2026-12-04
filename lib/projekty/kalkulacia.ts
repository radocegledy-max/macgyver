/**
 * Deterministický výpočtový engine pre Rozsiahle projekty (decimal.js, presnosť 60 číslic).
 *
 * Komponenty UI ani AI agent nikdy nepočítajú sumy ručne — všetky medzisúčty etáp, rozpis podľa zdroja cien
 * (Cenník MacGyver / Subdodávateľ / Orientačný odhad), rozpis podľa istoty výmery, stavebnú rezervu, DPH a ukazovateľ
 * € / m² podlahovej plochy počíta výhradne tento modul.
 */
import { centy, cislo, D, d, JEDNA, NULA, STO, zaokruhli, type Desatinne } from '@/lib/kalkulacia/desatinne'
import type {
  EtapaRozpoctuProjektu,
  IstotaVymery,
  PolozkaRozpoctuProjektu,
  RozpocetProjektu,
  ZdrojCenyProjektu,
} from './typy'

export type VypocetPolozkyProjektu = {
  id: string
  nakupMj: string
  predajMj: string
  nakladBezDph: string
  predajBezDph: string
  ziskBezDph: string
}

export type VypocetEtapyProjektu = {
  id: string
  kod: string
  cislo: string
  nazov: string
  zapnuta: boolean
  pocetPoloziek: number
  nakladBezDph: string
  predajBezDph: string
  ziskBezDph: string
  podielPredajaPct: number
  polozky: Record<string, VypocetPolozkyProjektu>
}

export type RozpisSkupinySum = {
  nakladBezDph: string
  predajBezDph: string
  pocetPoloziek: number
  podielPredajaPct: number
}

export type VysledokKalkulacieProjektu = {
  etapy: Record<string, VypocetEtapyProjektu>
  medzisucetNakladBezDph: string
  medzisucetPredajBezDph: string
  rezervaNakladBezDph: string
  rezervaPredajBezDph: string
  celkomNakladBezDph: string
  celkomPredajBezDph: string
  celkomZiskBezDph: string
  marzaPct: string
  prirazkaPriemerPct: string
  sumaDph: string
  celkomPredajSDph: string
  nakladNaM2BezDph: string
  predajNaM2BezDph: string
  predajNaM2SDph: string
  celkomZapocitanychPoloziek: number
  podlaZdrojaCeny: Record<ZdrojCenyProjektu, RozpisSkupinySum>
  podlaIstotyVymery: Record<IstotaVymery, RozpisSkupinySum>
  podlaPodlazia: Record<string, { nakladBezDph: string; predajBezDph: string; pocetPoloziek: number }>
}

/** Vypočíta jednu položku rozpočtu projektu. */
export function vypocitajPolozkuProjektu(p: PolozkaRozpoctuProjektu): VypocetPolozkyProjektu {
  const mn = d(p.mnozstvo)
  const nakup = d(p.nakupMj)
  const prir = d(p.prirazka)
  const predajMjPresne = nakup.mul(JEDNA.plus(prir))
  const predajMjZaokr = zaokruhli(predajMjPresne)

  if (!p.zapocitana || mn.lte(NULA)) {
    return {
      id: p.id,
      nakupMj: centy(nakup),
      predajMj: centy(predajMjZaokr),
      nakladBezDph: '0.00',
      predajBezDph: '0.00',
      ziskBezDph: '0.00',
    }
  }

  const naklad = zaokruhli(mn.mul(nakup))
  const predaj = zaokruhli(mn.mul(predajMjZaokr))
  const zisk = predaj.minus(naklad)

  return {
    id: p.id,
    nakupMj: centy(nakup),
    predajMj: centy(predajMjZaokr),
    nakladBezDph: centy(naklad),
    predajBezDph: centy(predaj),
    ziskBezDph: centy(zisk),
  }
}

/** Kompletný deterministický výpočet celého rozpočtu rozsiahleho projektu. */
export function vypocitajRozpocetProjektu(
  rozpocet: RozpocetProjektu,
  celkovaPlochaM2: number,
): VysledokKalkulacieProjektu {
  let medziNaklad = NULA
  let medziPredaj = NULA
  let pocetZapocitanych = 0

  const zdrojNaklad: Record<ZdrojCenyProjektu, Desatinne> = {
    macgyver_cennik: NULA,
    subdodavatel: NULA,
    trhovy_odhad: NULA,
  }
  const zdrojPredaj: Record<ZdrojCenyProjektu, Desatinne> = {
    macgyver_cennik: NULA,
    subdodavatel: NULA,
    trhovy_odhad: NULA,
  }
  const zdrojPocet: Record<ZdrojCenyProjektu, number> = {
    macgyver_cennik: 0,
    subdodavatel: 0,
    trhovy_odhad: 0,
  }

  const istotaNaklad: Record<IstotaVymery, Desatinne> = {
    overena_projektom: NULA,
    odvodena_z_3d_modelu: NULA,
    odhad_podla_typu: NULA,
  }
  const istotaPredaj: Record<IstotaVymery, Desatinne> = {
    overena_projektom: NULA,
    odvodena_z_3d_modelu: NULA,
    odhad_podla_typu: NULA,
  }
  const istotaPocet: Record<IstotaVymery, number> = {
    overena_projektom: 0,
    odvodena_z_3d_modelu: 0,
    odhad_podla_typu: 0,
  }

  const podlazieAkum = new Map<string, { naklad: Desatinne; predaj: Desatinne; pocet: number }>()

  const suroveEtapy: {
    etapa: EtapaRozpoctuProjektu
    naklad: Desatinne
    predaj: Desatinne
    pocet: number
    polozky: Record<string, VypocetPolozkyProjektu>
  }[] = []

  for (const e of rozpocet.etapy) {
    let eNaklad = NULA
    let ePredaj = NULA
    let ePocet = 0
    const mapaPoloziek: Record<string, VypocetPolozkyProjektu> = {}

    for (const p of e.polozky) {
      const vp = vypocitajPolozkuProjektu(p)
      mapaPoloziek[p.id] = vp
      if (!e.zapnuta || !p.zapocitana || d(p.mnozstvo).lte(NULA)) continue

      const pNak = d(vp.nakladBezDph)
      const pPre = d(vp.predajBezDph)
      eNaklad = eNaklad.plus(pNak)
      ePredaj = ePredaj.plus(pPre)
      ePocet += 1
      pocetZapocitanych += 1

      zdrojNaklad[p.zdrojCeny] = zdrojNaklad[p.zdrojCeny].plus(pNak)
      zdrojPredaj[p.zdrojCeny] = zdrojPredaj[p.zdrojCeny].plus(pPre)
      zdrojPocet[p.zdrojCeny] += 1

      istotaNaklad[p.istotaVymery] = istotaNaklad[p.istotaVymery].plus(pNak)
      istotaPredaj[p.istotaVymery] = istotaPredaj[p.istotaVymery].plus(pPre)
      istotaPocet[p.istotaVymery] += 1

      const klucPodl = p.podlazieId ?? 'cela_budova'
      const exist = podlazieAkum.get(klucPodl) ?? { naklad: NULA, predaj: NULA, pocet: 0 }
      exist.naklad = exist.naklad.plus(pNak)
      exist.predaj = exist.predaj.plus(pPre)
      exist.pocet += 1
      podlazieAkum.set(klucPodl, exist)
    }

    if (e.zapnuta) {
      medziNaklad = medziNaklad.plus(eNaklad)
      medziPredaj = medziPredaj.plus(ePredaj)
    }

    suroveEtapy.push({ etapa: e, naklad: eNaklad, predaj: ePredaj, pocet: ePocet, polozky: mapaPoloziek })
  }

  const rezervaPodiel = d(rozpocet.rezervaPodiel)
  const rezervaNaklad = rezervaPodiel.gt(NULA) ? zaokruhli(medziNaklad.mul(rezervaPodiel)) : NULA
  const rezervaPredaj = rezervaPodiel.gt(NULA) ? zaokruhli(medziPredaj.mul(rezervaPodiel)) : NULA

  const celkomNaklad = medziNaklad.plus(rezervaNaklad)
  const celkomPredaj = medziPredaj.plus(rezervaPredaj)
  const celkomZisk = celkomPredaj.minus(celkomNaklad)

  const marzaPct = celkomPredaj.gt(NULA)
    ? celkomZisk.div(celkomPredaj).mul(STO).toDecimalPlaces(1, D.ROUND_HALF_UP).toFixed(1)
    : '0.0'
  const prirazkaPriemerPct = celkomNaklad.gt(NULA)
    ? celkomZisk.div(celkomNaklad).mul(STO).toDecimalPlaces(1, D.ROUND_HALF_UP).toFixed(1)
    : '0.0'

  const sadzbaDph = d(rozpocet.sadzbaDph)
  const sumaDph = zaokruhli(celkomPredaj.mul(sadzbaDph))
  const celkomPredajSDph = celkomPredaj.plus(sumaDph)

  const plocha = celkovaPlochaM2 > 0 ? d(String(celkovaPlochaM2)) : NULA
  const nakladNaM2 = plocha.gt(NULA) ? centy(celkomNaklad.div(plocha)) : '0.00'
  const predajNaM2 = plocha.gt(NULA) ? centy(celkomPredaj.div(plocha)) : '0.00'
  const predajNaM2SDph = plocha.gt(NULA) ? centy(celkomPredajSDph.div(plocha)) : '0.00'

  const pctZMedziPredaja = (hodnota: Desatinne): number => {
    if (medziPredaj.lte(NULA)) return 0
    return hodnota.div(medziPredaj).mul(STO).toDecimalPlaces(1, D.ROUND_HALF_UP).toNumber()
  }

  const etapy: Record<string, VypocetEtapyProjektu> = {}
  for (const s of suroveEtapy) {
    const zisk = s.predaj.minus(s.naklad)
    etapy[s.etapa.id] = {
      id: s.etapa.id,
      kod: s.etapa.kod,
      cislo: s.etapa.cislo,
      nazov: s.etapa.nazov,
      zapnuta: s.etapa.zapnuta,
      pocetPoloziek: s.pocet,
      nakladBezDph: centy(s.naklad),
      predajBezDph: centy(s.predaj),
      ziskBezDph: centy(zisk),
      podielPredajaPct: s.etapa.zapnuta ? pctZMedziPredaja(s.predaj) : 0,
      polozky: s.polozky,
    }
  }

  const zostavSkupinu = (nak: Desatinne, pre: Desatinne, poc: number): RozpisSkupinySum => ({
    nakladBezDph: centy(nak),
    predajBezDph: centy(pre),
    pocetPoloziek: poc,
    podielPredajaPct: pctZMedziPredaja(pre),
  })

  const podlaPodlazia: Record<string, { nakladBezDph: string; predajBezDph: string; pocetPoloziek: number }> = {}
  for (const [kluc, hodn] of podlazieAkum.entries()) {
    podlaPodlazia[kluc] = {
      nakladBezDph: centy(hodn.naklad),
      predajBezDph: centy(hodn.predaj),
      pocetPoloziek: hodn.pocet,
    }
  }

  return {
    etapy,
    medzisucetNakladBezDph: centy(medziNaklad),
    medzisucetPredajBezDph: centy(medziPredaj),
    rezervaNakladBezDph: centy(rezervaNaklad),
    rezervaPredajBezDph: centy(rezervaPredaj),
    celkomNakladBezDph: centy(celkomNaklad),
    celkomPredajBezDph: centy(celkomPredaj),
    celkomZiskBezDph: centy(celkomZisk),
    marzaPct,
    prirazkaPriemerPct,
    sumaDph: centy(sumaDph),
    celkomPredajSDph: centy(celkomPredajSDph),
    nakladNaM2BezDph: nakladNaM2,
    predajNaM2BezDph: predajNaM2,
    predajNaM2SDph,
    celkomZapocitanychPoloziek: pocetZapocitanych,
    podlaZdrojaCeny: {
      macgyver_cennik: zostavSkupinu(zdrojNaklad.macgyver_cennik, zdrojPredaj.macgyver_cennik, zdrojPocet.macgyver_cennik),
      subdodavatel: zostavSkupinu(zdrojNaklad.subdodavatel, zdrojPredaj.subdodavatel, zdrojPocet.subdodavatel),
      trhovy_odhad: zostavSkupinu(zdrojNaklad.trhovy_odhad, zdrojPredaj.trhovy_odhad, zdrojPocet.trhovy_odhad),
    },
    podlaIstotyVymery: {
      overena_projektom: zostavSkupinu(istotaNaklad.overena_projektom, istotaPredaj.overena_projektom, istotaPocet.overena_projektom),
      odvodena_z_3d_modelu: zostavSkupinu(istotaNaklad.odvodena_z_3d_modelu, istotaPredaj.odvodena_z_3d_modelu, istotaPocet.odvodena_z_3d_modelu),
      odhad_podla_typu: zostavSkupinu(istotaNaklad.odhad_podla_typu, istotaPredaj.odhad_podla_typu, istotaPocet.odhad_podla_typu),
    },
    podlaPodlazia,
  }
}

/** Očistená klientská snímka rozpočtu projektu (bez nákupnej ceny, marže, dodávateľa a interných poznámok). */
export type KlientskaPolozkaProjektu = {
  kod: string
  predmet: string
  popis: string
  podlazieId: string | null
  mj: string
  mnozstvo: string
  predajMj: string
  predajBezDph: string
}

export type KlientskaEtapaProjektu = {
  cislo: string
  nazov: string
  predajBezDph: string
  polozky: KlientskaPolozkaProjektu[]
}

export type KlientskyRozpocetProjektu = {
  etapy: KlientskaEtapaProjektu[]
  medzisucetPredajBezDph: string
  rezervaPodielPct: string
  rezervaPredajBezDph: string
  celkomPredajBezDph: string
  sadzbaDphPct: string
  sumaDph: string
  celkomPredajSDph: string
  predajNaM2BezDph: string
  poznamkyPreKlienta: string[]
  terminRealizacie: string
  platobnePodmienky: string
}

/** Zostaví striktne očistený klientsky rozpočet projektu — žiadny nákup, prirážka, zisk ani dodávateľ neprejde. */
export function zostavKlientskyRozpocetProjektu(
  rozpocet: RozpocetProjektu,
  celkovaPlochaM2: number,
): KlientskyRozpocetProjektu {
  const vys = vypocitajRozpocetProjektu(rozpocet, celkovaPlochaM2)
  const etapy: KlientskaEtapaProjektu[] = []

  for (const e of rozpocet.etapy) {
    if (!e.zapnuta) continue
    const ve = vys.etapy[e.id]
    if (!ve || ve.pocetPoloziek === 0) continue

    const polozky: KlientskaPolozkaProjektu[] = []
    for (const p of e.polozky) {
      if (!p.zapocitana || d(p.mnozstvo).lte(NULA)) continue
      const vp = ve.polozky[p.id]
      if (!vp) continue
      polozky.push({
        kod: p.kod,
        predmet: p.predmet,
        popis: p.popis,
        podlazieId: p.podlazieId,
        mj: p.mj,
        mnozstvo: cislo(d(p.mnozstvo)),
        predajMj: vp.predajMj,
        predajBezDph: vp.predajBezDph,
      })
    }

    if (polozky.length > 0) {
      etapy.push({
        cislo: e.cislo,
        nazov: e.nazov,
        predajBezDph: ve.predajBezDph,
        polozky,
      })
    }
  }

  return {
    etapy,
    medzisucetPredajBezDph: vys.medzisucetPredajBezDph,
    rezervaPodielPct: cislo(d(rozpocet.rezervaPodiel).mul(STO).toDecimalPlaces(1, D.ROUND_HALF_UP)),
    rezervaPredajBezDph: vys.rezervaPredajBezDph,
    celkomPredajBezDph: vys.celkomPredajBezDph,
    sadzbaDphPct: cislo(d(rozpocet.sadzbaDph).mul(STO).toDecimalPlaces(1, D.ROUND_HALF_UP)),
    sumaDph: vys.sumaDph,
    celkomPredajSDph: vys.celkomPredajSDph,
    predajNaM2BezDph: vys.predajNaM2BezDph,
    poznamkyPreKlienta: [...rozpocet.poznamkyPreKlienta],
    terminRealizacie: rozpocet.terminRealizacie,
    platobnePodmienky: rozpocet.platobnePodmienky,
  }
}
